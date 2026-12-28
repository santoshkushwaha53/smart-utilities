import { Injectable } from "@angular/core";
import { LocalMergeResult } from "./audio-merge-local.service";
import { toShareableMp4 } from "./media-encode";

interface VideoAsset {
  file: File;
  url: string;
  video: HTMLVideoElement;
  duration: number;
  width: number;
  height: number;
  gain: GainNode;
  source: MediaElementAudioSourceNode;
}

export interface VideoMergeOptions {
  fps: number;
  transitionSec: number;
  width?: number;
  height?: number;
  /** "cover" crops to fill, "contain" keeps the whole clip over a blurred copy. */
  fit?: "cover" | "contain";
  onProgress?: (percent: number, label: string) => void;
}

@Injectable({ providedIn: "root" })
export class VideoMergeLocalService {
  private fit: "cover" | "contain" = "cover";
  private tiny: HTMLCanvasElement | null = null;

  async merge(files: File[], options: VideoMergeOptions): Promise<LocalMergeResult> {
    this.fit = options.fit ?? "cover";
    if (!files.length) {
      throw new Error("Please add video files first.");
    }

    if (!("MediaRecorder" in window)) {
      throw new Error("This browser does not support browser-side video export.");
    }

    const fps = Math.max(20, Math.min(30, options.fps || 24));
    const requestedTransition = Math.max(0, options.transitionSec || 0);

    const audioContext = new AudioContext();
    const audioDestination = audioContext.createMediaStreamDestination();

    const assets: VideoAsset[] = [];
    const cleanupUrls: string[] = [];
    const cleanupElements: HTMLVideoElement[] = [];
    const cleanupTracks: MediaStreamTrack[] = [];

    try {
      options.onProgress?.(5, "Preparing video clips...");

      for (let i = 0; i < files.length; i++) {
        options.onProgress?.(
          6 + Math.round((i / Math.max(1, files.length)) * 12),
          `Loading clip ${i + 1} of ${files.length}...`
        );

        const asset = await this.createVideoAsset(files[i], audioContext, audioDestination);
        assets.push(asset);
        cleanupUrls.push(asset.url);
        cleanupElements.push(asset.video);
      }

      const outputWidth = this.getEvenNumber(
        options.width || Math.max(...assets.map((x) => x.width), 854)
      );
      const outputHeight = this.getEvenNumber(
        options.height || Math.max(...assets.map((x) => x.height), 480)
      );

      const safeTransition = this.getSafeTransition(assets, requestedTransition);
      const totalDuration = this.getOutputDuration(assets, safeTransition);

      if (!Number.isFinite(totalDuration) || totalDuration <= 0) {
        throw new Error("Could not detect valid video durations for merging.");
      }

      const canvas = document.createElement("canvas");
      canvas.width = outputWidth;
      canvas.height = outputHeight;

      const ctx = canvas.getContext("2d", { alpha: false });
      if (!ctx) {
        throw new Error("Canvas 2D context could not be created.");
      }

      options.onProgress?.(20, "Creating browser recording stream...");

      const canvasStream = canvas.captureStream(fps);
      cleanupTracks.push(...canvasStream.getTracks());

      const mixedStream = new MediaStream();
      canvasStream.getVideoTracks().forEach((track) => mixedStream.addTrack(track));
      audioDestination.stream.getAudioTracks().forEach((track) => mixedStream.addTrack(track));

      if (mixedStream.getAudioTracks().length === 0) {
        throw new Error("No audio track was available from the selected videos.");
      }

      const mimeType = this.pickVideoMimeType();
      if (!mimeType) {
        throw new Error("This browser does not support a recordable video format for this tool.");
      }

      const chunks: BlobPart[] = [];
      const recorder = new MediaRecorder(mixedStream, {
        mimeType,
        videoBitsPerSecond: 10_000_000,
        audioBitsPerSecond: 160_000,
      });

      const stopPromise = new Promise<Blob>((resolve, reject) => {
        recorder.ondataavailable = (event: BlobEvent) => {
          if (event.data && event.data.size > 0) {
            chunks.push(event.data);
          }
        };

        recorder.onerror = () => {
          reject(new Error("Video recording failed while exporting."));
        };

        recorder.onstop = () => {
          resolve(new Blob(chunks, { type: mimeType }));
        };
      });

      await audioContext.resume();

      assets.forEach((asset, index) => {
        asset.gain.gain.value = index === 0 ? 1 : 0;
      });

      options.onProgress?.(
        24,
        `Starting render • 0:00 / ${this.formatTime(totalDuration)}`
      );

      recorder.start(1000);
      await this.safePlay(assets[0].video);

      await this.renderSequence({
        assets,
        audioContext,
        ctx,
        canvas,
        fps,
        transitionSec: safeTransition,
        totalDuration,
        onProgress: options.onProgress,
      });

      await this.wait(250);

      if (recorder.state !== "inactive") {
        recorder.stop();
      }

      const recorded = await stopPromise;
      let blob = recorded;
      let extension = mimeType.includes("mp4") ? "mp4" : "webm";
      try {
        blob = await toShareableMp4(recorded, {
          fps,
          onProgress: (p) => options.onProgress?.(95 + Math.round(p * 4), `Saving MP4... ${Math.round(p * 100)}%`),
        });
        extension = "mp4";
      } catch (error) {
        console.warn("MP4 encoding unavailable, keeping the recorded file:", error);
      }
      const url = URL.createObjectURL(blob);

      return {
        blob,
        url,
        fileName: `merged-video.${extension}`,
        mimeType: blob.type || mimeType,
      };
    } finally {
      cleanupElements.forEach((video) => {
        try {
          video.pause();
          video.removeAttribute("src");
          video.load();
        } catch {}
      });

      cleanupUrls.forEach((url) => URL.revokeObjectURL(url));
      cleanupTracks.forEach((track) => track.stop());

      if (audioContext.state !== "closed") {
        await audioContext.close();
      }
    }
  }

  private async renderSequence(params: {
    assets: VideoAsset[];
    audioContext: AudioContext;
    ctx: CanvasRenderingContext2D;
    canvas: HTMLCanvasElement;
    fps: number;
    transitionSec: number;
    totalDuration: number;
    onProgress?: (percent: number, label: string) => void;
  }): Promise<void> {
    const { assets, audioContext, ctx, canvas, fps, transitionSec, totalDuration, onProgress } =
      params;

    let index = 0;
    let nextIndex = -1;
    let doneSeconds = 0;
    let rafId = 0;

    let lastMediaTime = 0;
    let lastAdvanceAt = performance.now();
    let retriedPlay = false;

    const tolerance = 1 / Math.max(10, fps);

    return await new Promise<void>((resolve, reject) => {
      const loop = () => {
        try {
          const currentAsset = assets[index];
          if (!currentAsset) {
            resolve();
            return;
          }

          const currentVideo = currentAsset.video;
          const currentDuration = currentAsset.duration;
          const currentTime = Math.max(
            0,
            Math.min(currentDuration, Number(currentVideo.currentTime) || 0)
          );

          if (currentTime > lastMediaTime + 0.02) {
            lastMediaTime = currentTime;
            lastAdvanceAt = performance.now();
            retriedPlay = false;
          } else {
            const stalledMs = performance.now() - lastAdvanceAt;

            if (stalledMs > 2500 && !retriedPlay) {
              retriedPlay = true;
              this.safePlay(currentVideo).catch(() => {});
              lastAdvanceAt = performance.now();
            } else if (stalledMs > 6000) {
              reject(
                new Error(
                  "Video rendering stalled in the browser. Try shorter clips, disable smooth transition, or use lower-quality clips."
                )
              );
              return;
            }
          }

          const canBlend = transitionSec > 0 && index < assets.length - 1;

          if (canBlend) {
            const triggerAt = Math.max(0, currentDuration - transitionSec);

            if (nextIndex === -1 && currentTime >= triggerAt - tolerance) {
              const upcomingIndex = index + 1;
              const nextAsset = assets[upcomingIndex];
              nextIndex = upcomingIndex;

              const now = audioContext.currentTime;

              currentAsset.gain.gain.cancelScheduledValues(now);
              currentAsset.gain.gain.setValueAtTime(1, now);
              currentAsset.gain.gain.linearRampToValueAtTime(0, now + transitionSec);

              nextAsset.gain.gain.cancelScheduledValues(now);
              nextAsset.gain.gain.setValueAtTime(0, now);
              nextAsset.gain.gain.linearRampToValueAtTime(1, now + transitionSec);

              nextAsset.video.currentTime = 0;
              this.safePlay(nextAsset.video).catch((error) => reject(error));
            }
          }

          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.fillStyle = "#000";
          ctx.fillRect(0, 0, canvas.width, canvas.height);

          let blendRatio = 0;

          if (nextIndex !== -1) {
            const triggerAt = Math.max(0, currentDuration - transitionSec);
            blendRatio =
              transitionSec > 0
                ? Math.max(0, Math.min(1, (currentTime - triggerAt) / transitionSec))
                : 1;
          }

          this.drawVideoCover(
            ctx,
            currentVideo,
            canvas.width,
            canvas.height,
            nextIndex !== -1 ? 1 - blendRatio : 1
          );

          if (nextIndex !== -1) {
            this.drawVideoCover(
              ctx,
              assets[nextIndex].video,
              canvas.width,
              canvas.height,
              blendRatio
            );
          }

          const renderedTime =
            nextIndex !== -1
              ? doneSeconds + Math.max(0, currentDuration - transitionSec) + blendRatio * transitionSec
              : doneSeconds + currentTime;

          const ratio = totalDuration > 0 ? Math.min(1, renderedTime / totalDuration) : 0;
          const progress = 28 + Math.round(ratio * 66);

          onProgress?.(
            progress,
            `Rendering clip ${Math.min(index + 1, assets.length)}/${assets.length} • ${this.formatTime(
              renderedTime
            )} / ${this.formatTime(totalDuration)}`
          );

          if (
            nextIndex !== -1 &&
            (blendRatio >= 1 || currentTime >= currentDuration - tolerance)
          ) {
            currentVideo.pause();
            doneSeconds += Math.max(0, currentDuration - transitionSec);
            index = nextIndex;
            nextIndex = -1;
            lastMediaTime = 0;
            lastAdvanceAt = performance.now();
            retriedPlay = false;
            rafId = window.requestAnimationFrame(loop);
            return;
          }

          if (nextIndex === -1 && (currentVideo.ended || currentTime >= currentDuration - tolerance)) {
            currentVideo.pause();
            doneSeconds += currentDuration;
            index += 1;

            if (index >= assets.length) {
              resolve();
              return;
            }

            const nextAsset = assets[index];
            const now = audioContext.currentTime;

            nextAsset.gain.gain.cancelScheduledValues(now);
            nextAsset.gain.gain.setValueAtTime(1, now);
            nextAsset.video.currentTime = 0;

            this.safePlay(nextAsset.video).catch((error) => reject(error));

            lastMediaTime = 0;
            lastAdvanceAt = performance.now();
            retriedPlay = false;
          }

          rafId = window.requestAnimationFrame(loop);
        } catch (error) {
          reject(error);
        }
      };

      rafId = window.requestAnimationFrame(loop);
    }).finally(() => {
      window.cancelAnimationFrame(rafId);
      assets.forEach((asset) => {
        try {
          asset.video.pause();
        } catch {}
      });
    });
  }

  private drawVideoCover(
    ctx: CanvasRenderingContext2D,
    video: HTMLVideoElement,
    targetWidth: number,
    targetHeight: number,
    alpha: number
  ): void {
    if (!Number.isFinite(alpha) || alpha <= 0) return;
    if (!video.videoWidth || !video.videoHeight) return;

    const sourceWidth = video.videoWidth;
    const sourceHeight = video.videoHeight;
    const cover = Math.max(targetWidth / sourceWidth, targetHeight / sourceHeight);
    const contain = Math.min(targetWidth / sourceWidth, targetHeight / sourceHeight);
    const scale = this.fit === "contain" ? contain : cover;
    const drawWidth = sourceWidth * scale;
    const drawHeight = sourceHeight * scale;
    const x = (targetWidth - drawWidth) / 2;
    const y = (targetHeight - drawHeight) / 2;

    ctx.save();
    ctx.globalAlpha = alpha;
    if (this.fit === "contain" && contain < cover * 0.99) {
      // Cheap blur that also works in Safari: shrink to a few pixels, scale back up.
      const tiny = (this.tiny ??= document.createElement("canvas"));
      tiny.width = 24;
      tiny.height = Math.max(2, Math.round((24 * targetHeight) / targetWidth));
      const k = Math.max(tiny.width / sourceWidth, tiny.height / sourceHeight);
      tiny
        .getContext("2d")!
        .drawImage(video, (tiny.width - sourceWidth * k) / 2, (tiny.height - sourceHeight * k) / 2, sourceWidth * k, sourceHeight * k);
      ctx.drawImage(tiny, 0, 0, targetWidth, targetHeight);
    }
    ctx.drawImage(video, x, y, drawWidth, drawHeight);
    ctx.restore();
  }

  private async createVideoAsset(
    file: File,
    audioContext: AudioContext,
    audioDestination: MediaStreamAudioDestinationNode
  ): Promise<VideoAsset> {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");

    video.preload = "auto";
    video.src = url;
    video.playsInline = true;

    // Keep source audio enabled so it gets recorded into the merge output.
    video.defaultMuted = false;
    video.muted = false;
    video.volume = 1;

    video.crossOrigin = "anonymous";
    video.loop = false;

    await this.waitForVideoReady(video);
    const duration = await this.resolveFiniteVideoDuration(video);

    if (!Number.isFinite(duration) || duration <= 0) {
      throw new Error(`Could not detect a valid duration for ${file.name}.`);
    }

    video.currentTime = 0;

    const source = audioContext.createMediaElementSource(video);
    const gain = audioContext.createGain();

    // Route only into the recording destination.
    source.connect(gain);
    gain.connect(audioDestination);

    return {
      file,
      url,
      video,
      duration,
      width: video.videoWidth || 854,
      height: video.videoHeight || 480,
      gain,
      source,
    };
  }

  private waitForVideoReady(video: HTMLVideoElement): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      let timeoutId: number | undefined;

      const cleanup = () => {
        if (timeoutId) window.clearTimeout(timeoutId);
        video.onloadedmetadata = null;
        video.onloadeddata = null;
        video.onerror = null;
      };

      const success = () => {
        cleanup();
        resolve();
      };

      video.onloadedmetadata = () => {
        if (video.readyState >= 1) {
          success();
        }
      };

      video.onloadeddata = () => {
        success();
      };

      video.onerror = () => {
        cleanup();
        reject(new Error(`Could not load video metadata for ${video.currentSrc || "clip"}.`));
      };

      timeoutId = window.setTimeout(() => {
        cleanup();
        reject(new Error("A video file took too long to load."));
      }, 15000);
    });
  }

  private async resolveFiniteVideoDuration(video: HTMLVideoElement): Promise<number> {
    const direct = Number(video.duration);
    if (Number.isFinite(direct) && direct > 0) {
      return direct;
    }

    return await new Promise<number>((resolve, reject) => {
      let finished = false;
      let timeoutId: number | undefined;

      const cleanup = () => {
        if (finished) return;
        finished = true;
        if (timeoutId) window.clearTimeout(timeoutId);
        video.ondurationchange = null;
        video.onseeked = null;
        video.onerror = null;
      };

      const resolveIfValid = () => {
        const value = Number(video.duration);
        if (Number.isFinite(value) && value > 0) {
          cleanup();
          resolve(value);
          return true;
        }
        return false;
      };

      video.ondurationchange = () => {
        if (resolveIfValid()) return;
      };

      video.onseeked = () => {
        if (resolveIfValid()) return;

        const current = Number(video.currentTime);
        if (Number.isFinite(current) && current > 0) {
          cleanup();
          resolve(current);
          return;
        }

        cleanup();
        reject(new Error("Metadata read failed"));
      };

      video.onerror = () => {
        cleanup();
        reject(new Error("Metadata read failed"));
      };

      timeoutId = window.setTimeout(() => {
        cleanup();
        reject(new Error("Metadata read timeout"));
      }, 10000);

      try {
        video.currentTime = 999999;
      } catch {
        cleanup();
        reject(new Error("Metadata read failed"));
      }
    });
  }

  private async safePlay(video: HTMLVideoElement): Promise<void> {
    video.playsInline = true;

    // Do not mute, otherwise the recorded output will be silent.
    video.defaultMuted = false;
    video.muted = false;
    video.volume = 1;

    const playResult = video.play();
    if (playResult instanceof Promise) {
      await playResult;
    }
  }

  private getOutputDuration(assets: VideoAsset[], transitionSec: number): number {
    return assets.reduce((sum, asset, index) => {
      const duration = Number.isFinite(asset.duration) && asset.duration > 0 ? asset.duration : 0;
      sum += duration;
      if (index > 0) sum -= transitionSec;
      return sum;
    }, 0);
  }

  private getSafeTransition(assets: VideoAsset[], requested: number): number {
    if (requested <= 0 || assets.length < 2) return 0;

    const validDurations = assets
      .map((a) => a.duration)
      .filter((d) => Number.isFinite(d) && d > 0);

    const minDuration = Math.min(...validDurations);
    if (!Number.isFinite(minDuration)) return 0;

    return Number(Math.min(requested, 0.8, minDuration / 3).toFixed(2));
  }

  private getEvenNumber(value: number): number {
    const rounded = Math.max(2, Math.round(value));
    return rounded % 2 === 0 ? rounded : rounded + 1;
  }

  private pickVideoMimeType(): string {
    const candidates = [
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm",
      "video/mp4",
    ];

    for (const type of candidates) {
      if (MediaRecorder.isTypeSupported(type)) {
        return type;
      }
    }

    return "";
  }

  private formatTime(seconds: number): string {
    if (!Number.isFinite(seconds) || seconds < 0) {
      return "--:--";
    }

    const total = Math.max(0, Math.round(seconds));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;

    if (h > 0) {
      return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
    }

    return `${m}:${String(s).padStart(2, "0")}`;
  }

  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => window.setTimeout(resolve, ms));
  }
}