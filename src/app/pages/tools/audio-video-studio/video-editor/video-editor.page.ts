import { CommonModule } from "@angular/common";
import {
  Component,
  ElementRef,
  ViewChild,
  computed,
  signal,
  OnDestroy,
} from "@angular/core";
import { RouterLink } from "@angular/router";

type ExportFormat = "mp4" | "webm" | "gif" | "audio";
type AudioMode = "mix" | "replace" | "video-only";

import { ensureAacEncoder } from "../../../../services/media/media-encode";

type MediaBunnyModule = typeof import("mediabunny");

type RenderedWebM = {
  blob: Blob;
  mimeType: string;
  extension: "webm";
};

@Component({
  standalone: true,
  selector: "app-video-editor-page",
  imports: [CommonModule, RouterLink],
  templateUrl: "./video-editor.page.html",
  styleUrls: ["./video-editor.page.scss"],
})
export class VideoEditorPage implements OnDestroy {
  @ViewChild("videoEl") videoEl?: ElementRef<HTMLVideoElement>;
  @ViewChild("fileInput") fileInput?: ElementRef<HTMLInputElement>;
  @ViewChild("audioInput") audioInput?: ElementRef<HTMLInputElement>;
  @ViewChild("musicEl") musicEl?: ElementRef<HTMLAudioElement>;

  private mediaBunnyModule: MediaBunnyModule | null = null;
  private downloadTimer: ReturnType<typeof setInterval> | null = null;

  dragging = signal(false);
  exportBusy = signal(false);

  // kept same names so existing UI can stay unchanged
  ffmpegLoaded = signal(false);
  ffmpegLoading = signal(false);
  ffmpegStatus = signal("Media engine not loaded");
  ffmpegError = signal("");

  fallbackMode = signal(false);
  fallbackStatus = signal("Ready");

  file = signal<File | null>(null);
  previewUrl = signal<string | null>(null);
  fileName = signal("");
  fileSize = signal(0);
  duration = signal(0);
  currentTime = signal(0);

  trimStart = signal(0);
  trimEnd = signal(100);

  speed = signal(1);
  rotation = signal(0);
  flipH = signal(false);
  flipV = signal(false);

  videoVolume = signal(100);
  videoMuted = signal(false);

  musicFile = signal<File | null>(null);
  musicUrl = signal<string | null>(null);
  musicName = signal("");
  musicVolume = signal(80);
  musicMuted = signal(false);
  musicStartOffset = signal(0);
  fadeInSec = signal(0);
  fadeOutSec = signal(0);
  audioMode = signal<AudioMode>("mix");

  exportFormat = signal<ExportFormat>("mp4");
  exportQuality = signal("balanced");
  exportResolution = signal("1080p");

  lastExportUrl = signal<string | null>(null);
  lastExportName = signal("");

  downloadModalOpen = signal(false);
  downloadProgress = signal(0);
  downloadReady = signal(false);
  downloadMessage = signal("Preparing export...");

  quickTools = [
    { icon: "✂️", title: "Trim", desc: "Cut unwanted sections with timeline controls." },
    { icon: "🎵", title: "Mix Audio", desc: "Add background music and blend with video sound." },
    { icon: "🔁", title: "Replace Audio", desc: "Swap original sound with a new track." },
    { icon: "⚡", title: "Speed", desc: "Adjust playback speed for short-form content." },
    { icon: "🔄", title: "Rotate", desc: "Fix orientation and flip frames instantly." },
    { icon: "📤", title: "Export", desc: "Choose output type, resolution, and quality." },
  ];

  hasVideo = computed(() => !!this.file() && !!this.previewUrl());
  hasMusic = computed(() => !!this.musicFile() && !!this.musicUrl());

  prettySize = computed(() => {
    const size = this.fileSize();
    if (!size) return "0 MB";
    const mb = size / (1024 * 1024);
    return `${mb.toFixed(mb < 100 ? 2 : 1)} MB`;
  });

  prettyDuration = computed(() => {
    const total = Math.floor(this.duration() || 0);
    const min = Math.floor(total / 60).toString().padStart(2, "0");
    const sec = Math.floor(total % 60).toString().padStart(2, "0");
    return `${min}:${sec}`;
  });

  progressPercent = computed(() => {
    const d = this.duration();
    if (!d) return 0;
    return (this.currentTime() / d) * 100;
  });

  modalStatusText = computed(() => {
    if (this.downloadReady()) {
      return this.lastExportName() || "Edited video is ready to download.";
    }

    if (this.fallbackMode()) {
      return this.fallbackStatus() || this.downloadMessage();
    }

    return this.downloadMessage() || this.ffmpegStatus() || "Rendering export...";
  });

  transformStyle = computed(() => {
    const rotate = `rotate(${this.rotation()}deg)`;
    const scaleX = this.flipH() ? -1 : 1;
    const scaleY = this.flipV() ? -1 : 1;
    return `transform:${rotate} scale(${scaleX}, ${scaleY});`;
  });

  audioModeLabel = computed(() => {
    switch (this.audioMode()) {
      case "mix":
        return "Mix original + added audio";
      case "replace":
        return "Replace original audio";
      case "video-only":
        return "Video only / muted output";
      default:
        return "Mix";
    }
  });

  engineButtonLabel = computed(() => {
    if (this.ffmpegLoading()) return "Loading MediaBunny...";
    if (this.ffmpegLoaded()) return "MediaBunny Ready";
    return "Load MediaBunny";
  });

  exportButtonLabel = computed(() => {
    if (this.exportBusy()) return "Rendering...";
    return this.exportFormat() === "audio" ? "Export Audio" : "Export Final Video";
  });

  videoMuteButtonLabel = computed(() =>
    this.videoMuted() ? "🔈 Unmute Original" : "🔇 Mute Original"
  );

  musicMuteButtonLabel = computed(() =>
    this.musicMuted() ? "🎵 Unmute Added Audio" : "🎵 Mute Added Audio"
  );

  flipHButtonLabel = computed(() =>
    this.flipH() ? "↔ Undo Flip H" : "↔ Flip H"
  );

  flipVButtonLabel = computed(() =>
    this.flipV() ? "↕ Undo Flip V" : "↕ Flip V"
  );

  exportSummary = computed(() => ({
    format: this.exportFormat() === "audio" ? "WAV" : this.exportFormat().toUpperCase(),
    resolution: this.exportResolution(),
    quality: this.exportQuality(),
    audioMode: this.audioModeLabel(),
    music: this.hasMusic() ? this.musicName() : "No added audio",
    trim: `${this.trimStart()}% → ${this.trimEnd()}%`,
  }));

  ngOnDestroy(): void {
    this.forceCloseModal();
    this.revokeLastExport();
    this.releaseUrls();
  }

  private async ensureMediaBunny(): Promise<MediaBunnyModule> {
    if (!this.mediaBunnyModule) {
      this.mediaBunnyModule = await import("mediabunny");
    }
    return this.mediaBunnyModule;
  }

  private async ensureGifLib(): Promise<any> {
    const mod: any = await import("gif.js.optimized");
    return mod.default ?? mod;
  }

  private releaseUrls(): void {
    const p = this.previewUrl();
    if (p) URL.revokeObjectURL(p);

    const m = this.musicUrl();
    if (m) URL.revokeObjectURL(m);
  }

  async loadEngine(): Promise<void> {
    if (this.ffmpegLoaded() || this.ffmpegLoading()) return;

    this.ffmpegLoading.set(true);
    this.ffmpegError.set("");
    this.ffmpegStatus.set("Loading MediaBunny...");
    this.downloadMessage.set("Loading MediaBunny...");

    try {
      await this.ensureMediaBunny();
      this.ffmpegLoaded.set(true);
      this.ffmpegStatus.set("MediaBunny engine loaded");
      this.downloadMessage.set("Media engine ready");
      this.fallbackMode.set(false);
    } catch (err: any) {
      console.error("MediaBunny load error:", err);
      this.ffmpegError.set(err?.message || "Failed to load MediaBunny.");
      this.ffmpegStatus.set("Engine load failed");
      this.downloadMessage.set(err?.message || "Failed to load MediaBunny.");
    } finally {
      this.ffmpegLoading.set(false);
    }
  }

  private startExportProgress(): void {
    if (this.downloadTimer) {
      clearInterval(this.downloadTimer);
      this.downloadTimer = null;
    }

    this.downloadTimer = setInterval(() => {
      if (this.downloadReady()) {
        if (this.downloadTimer) {
          clearInterval(this.downloadTimer);
          this.downloadTimer = null;
        }
        return;
      }

      const current = this.downloadProgress();
      const next =
        current < 20 ? current + 6 :
        current < 45 ? current + 4 :
        current < 70 ? current + 3 :
        current < 90 ? current + 1 :
        current;

      this.downloadProgress.set(Math.min(92, next));
    }, 220);
  }

  private finishExportProgress(): void {
    if (this.downloadTimer) {
      clearInterval(this.downloadTimer);
      this.downloadTimer = null;
    }

    this.downloadProgress.set(100);
    this.downloadReady.set(true);
    this.downloadMessage.set("Your export is ready.");
  }

  async startExportFlow(): Promise<void> {
    if (!this.file()) {
      alert("Please upload a video first.");
      return;
    }

    if (this.exportBusy()) return;

    this.revokeLastExport();
    this.downloadModalOpen.set(true);
    this.downloadReady.set(false);
    this.downloadProgress.set(6);
    this.downloadMessage.set("Preparing export...");
    this.startExportProgress();

    try {
      await this.exportWithMediaBunny();

      if (!this.lastExportUrl()) {
        throw new Error("Export finished, but no output file was created.");
      }

      this.finishExportProgress();

      setTimeout(() => {
        if (this.lastExportUrl()) {
          this.downloadLastExport(false);
        }
      }, 500);
    } catch (err: any) {
      if (this.downloadTimer) {
        clearInterval(this.downloadTimer);
        this.downloadTimer = null;
      }

      this.downloadReady.set(false);
      this.downloadProgress.set(0);
      this.downloadMessage.set(err?.message || this.ffmpegError() || "Export failed.");
      alert(err?.message || this.ffmpegError() || "Export failed.");
    }
  }

  triggerBrowse(): void {
    this.fileInput?.nativeElement.click();
  }

  triggerAudioBrowse(): void {
    this.audioInput?.nativeElement.click();
  }

  onDragOver(ev: DragEvent): void {
    ev.preventDefault();
    this.dragging.set(true);
  }

  onDragLeave(ev: DragEvent): void {
    ev.preventDefault();
    this.dragging.set(false);
  }

  onDrop(ev: DragEvent): void {
    ev.preventDefault();
    this.dragging.set(false);
    const dropped = ev.dataTransfer?.files?.[0];
    if (dropped) this.loadFile(dropped);
  }

  onFilePicked(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    const picked = input.files?.[0];
    if (picked) this.loadFile(picked);
  }

  onAudioPicked(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    const picked = input.files?.[0];
    if (picked) this.loadMusic(picked);
  }

  loadFile(file: File): void {
    if (!file.type.startsWith("video/")) {
      alert("Please select a valid video file.");
      return;
    }

    const old = this.previewUrl();
    if (old) URL.revokeObjectURL(old);

    const url = URL.createObjectURL(file);

    this.file.set(file);
    this.previewUrl.set(url);
    this.fileName.set(file.name);
    this.fileSize.set(file.size);
    this.currentTime.set(0);
    this.duration.set(0);

    this.trimStart.set(0);
    this.trimEnd.set(100);
    this.speed.set(1);
    this.rotation.set(0);
    this.flipH.set(false);
    this.flipV.set(false);
    this.videoVolume.set(100);
    this.videoMuted.set(false);

    this.revokeLastExport();
    this.downloadReady.set(false);
    this.downloadMessage.set("Video selected");
  }

  loadMusic(file: File): void {
    if (!file.type.startsWith("audio/")) {
      alert("Please select a valid audio file.");
      return;
    }

    const old = this.musicUrl();
    if (old) URL.revokeObjectURL(old);

    const url = URL.createObjectURL(file);

    this.musicFile.set(file);
    this.musicUrl.set(url);
    this.musicName.set(file.name);
    this.musicMuted.set(false);
    this.musicVolume.set(80);

    if (this.audioMode() === "video-only") {
      this.audioMode.set("mix");
    }

    const music = this.musicEl?.nativeElement;
    if (music) {
      music.volume = this.musicVolume() / 100;
    }
  }

  onLoadedMetadata(): void {
    const el = this.videoEl?.nativeElement;
    if (!el) return;
    this.duration.set(el.duration || 0);
    el.playbackRate = this.speed();
    this.applyAudioState();
  }

  onTimeUpdate(): void {
    const el = this.videoEl?.nativeElement;
    if (!el) return;
    this.currentTime.set(el.currentTime || 0);
    this.syncMusicToVideo();
  }

  seekPercent(percent: number): void {
    const el = this.videoEl?.nativeElement;
    if (!el || !this.duration()) return;

    const next = (percent / 100) * this.duration();
    el.currentTime = next;
    this.currentTime.set(next);
    this.syncMusicToVideo(true);
  }

  togglePlay(): void {
    const el = this.videoEl?.nativeElement;
    if (!el) return;

    if (el.paused) {
      void el.play();
      this.playMusicWithVideo();
    } else {
      el.pause();
      this.pauseMusic();
    }
  }

  rewind(seconds = 5): void {
    const el = this.videoEl?.nativeElement;
    if (!el) return;
    el.currentTime = Math.max(0, el.currentTime - seconds);
    this.syncMusicToVideo(true);
  }

  forward(seconds = 5): void {
    const el = this.videoEl?.nativeElement;
    if (!el) return;
    el.currentTime = Math.min(el.duration || 0, el.currentTime + seconds);
    this.syncMusicToVideo(true);
  }

  updateSpeed(value: number): void {
    this.speed.set(value);
    const el = this.videoEl?.nativeElement;
    if (el) el.playbackRate = value;
  }

  rotateLeft(): void {
    this.rotation.update((v) => v - 90);
  }

  rotateRight(): void {
    this.rotation.update((v) => v + 90);
  }

  updateVideoVolume(value: number): void {
    this.videoVolume.set(value);
    this.applyAudioState();
  }

  toggleVideoMute(): void {
    this.videoMuted.update((v) => !v);
    this.applyAudioState();
  }

  updateMusicVolume(value: number): void {
    this.musicVolume.set(value);
    const music = this.musicEl?.nativeElement;
    if (!music) return;
    music.volume = this.musicMuted() ? 0 : value / 100;
  }

  toggleMusicMute(): void {
    this.musicMuted.update((v) => !v);
    const music = this.musicEl?.nativeElement;
    if (!music) return;
    music.volume = this.musicMuted() ? 0 : this.musicVolume() / 100;
  }

  setAudioMode(mode: AudioMode): void {
    this.audioMode.set(mode);
    this.applyAudioState();

    if (mode === "video-only") {
      this.pauseMusic();
    } else {
      this.syncMusicToVideo(true);
    }
  }

  removeMusic(): void {
    const old = this.musicUrl();
    if (old) URL.revokeObjectURL(old);

    this.musicFile.set(null);
    this.musicUrl.set(null);
    this.musicName.set("");
    this.pauseMusic();

    if (this.audioMode() === "replace") {
      this.audioMode.set("mix");
    }
  }

  resetAdjustments(): void {
    this.trimStart.set(0);
    this.trimEnd.set(100);
    this.speed.set(1);
    this.rotation.set(0);
    this.flipH.set(false);
    this.flipV.set(false);

    this.videoVolume.set(100);
    this.videoMuted.set(false);

    this.musicVolume.set(80);
    this.musicMuted.set(false);
    this.musicStartOffset.set(0);
    this.fadeInSec.set(0);
    this.fadeOutSec.set(0);

    const video = this.videoEl?.nativeElement;
    if (video) {
      video.playbackRate = 1;
      video.currentTime = 0;
    }

    const music = this.musicEl?.nativeElement;
    if (music) {
      music.pause();
      music.currentTime = 0;
      music.volume = this.musicVolume() / 100;
    }

    this.applyAudioState();
  }

  setFormat(format: ExportFormat): void {
    this.exportFormat.set(format);
  }

  playMusicWithVideo(): void {
    if (!this.hasMusic() || this.audioMode() === "video-only") return;

    const video = this.videoEl?.nativeElement;
    const music = this.musicEl?.nativeElement;
    if (!video || !music) return;

    const effectiveTime = video.currentTime - this.musicStartOffset();

    if (effectiveTime >= 0) {
      try {
        music.currentTime = effectiveTime;
      } catch {}
      void music.play().catch(() => {});
    } else {
      music.pause();
      music.currentTime = 0;
    }
  }

  pauseMusic(): void {
    const music = this.musicEl?.nativeElement;
    if (!music) return;
    music.pause();
  }

  syncMusicToVideo(forceSeek = false): void {
    if (!this.hasMusic() || this.audioMode() === "video-only") return;

    const video = this.videoEl?.nativeElement;
    const music = this.musicEl?.nativeElement;
    if (!video || !music) return;

    const effectiveTime = video.currentTime - this.musicStartOffset();

    if (effectiveTime < 0) {
      if (!music.paused) music.pause();
      if (forceSeek) {
        try {
          music.currentTime = 0;
        } catch {}
      }
      return;
    }

    const drift = Math.abs((music.currentTime || 0) - effectiveTime);

    if (forceSeek || drift > 0.35) {
      try {
        music.currentTime = Math.max(0, effectiveTime);
      } catch {}
    }

    if (!video.paused && music.paused) {
      void music.play().catch(() => {});
    }
  }

  applyAudioState(): void {
    const video = this.videoEl?.nativeElement;
    if (video) {
      if (this.audioMode() === "mix") {
        video.volume = this.videoMuted() ? 0 : this.videoVolume() / 100;
      } else {
        video.volume = 0;
      }
      video.muted = false;
    }

    const music = this.musicEl?.nativeElement;
    if (music) {
      music.volume =
        this.musicMuted() || this.audioMode() === "video-only"
          ? 0
          : this.musicVolume() / 100;
    }
  }

  private getTargetHeight(): number {
    switch (this.exportResolution()) {
      case "4k":
        return 2160;
      case "1080p":
        return 1080;
      case "720p":
        return 720;
      default:
        return 480;
    }
  }

  private getRenderSize(videoWidth: number, videoHeight: number): { width: number; height: number } {
    // "1080p" means the SHORT side. Sizing by height turned portrait clips into
    // 608x1080, far below the 1080x1920 that Reels and Shorts expect.
    const shortSide = this.getTargetHeight();
    const quarterTurn = this.getRotationClockwise() % 180 !== 0;
    const srcW = Math.max(1, videoWidth || 1280);
    const srcH = Math.max(1, videoHeight || 720);
    const safeW = quarterTurn ? srcH : srcW;
    const safeH = quarterTurn ? srcW : srcH;
    const scale = shortSide / Math.min(safeW, safeH);
    const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
    const evenWidth = even(safeW * scale);
    const evenHeight = even(safeH * scale);

    return { width: evenWidth, height: evenHeight };
  }

  private getVideoBitrate(): number {
    const byQuality: Record<string, number> = {
      ultra: 16_000_000,
      high: 10_000_000,
      balanced: 6_000_000,
      small: 3_000_000,
    };

    const resolutionFactor =
      this.exportResolution() === "4k"
        ? 2.2
        : this.exportResolution() === "1080p"
          ? 1
          : this.exportResolution() === "720p"
            ? 0.7
            : 0.45;

    return Math.round((byQuality[this.exportQuality()] ?? 10_000_000) * resolutionFactor);
  }

  private getAudioBitrate(): number {
    const byQuality: Record<string, number> = {
      ultra: 320_000,
      high: 192_000,
      balanced: 128_000,
      small: 96_000,
    };

    return byQuality[this.exportQuality()] ?? 192_000;
  }

  private getGifWidth(videoWidth: number, videoHeight: number): { width: number; height: number } {
    const base = this.getRenderSize(videoWidth, videoHeight);
    const ratio = Math.min(1, 720 / Math.max(base.width, base.height));
    const even = (n: number) => Math.max(2, Math.round((n * ratio) / 2) * 2);
    return { width: even(base.width), height: even(base.height) };
  }

  private getRotationClockwise(): 0 | 90 | 180 | 270 {
    const normalized = ((this.rotation() % 360) + 360) % 360;
    if (normalized === 90) return 90;
    if (normalized === 180) return 180;
    if (normalized === 270) return 270;
    return 0;
  }

  private buildOutputName(ext: string): string {
    const base = (this.fileName() || "video")
      .replace(/\.[^.]+$/, "")
      .replace(/\s+/g, "-")
      .toLowerCase();

    return `${base}-edited.${ext}`;
  }

  private revokeLastExport(): void {
    const old = this.lastExportUrl();
    if (old) URL.revokeObjectURL(old);
    this.lastExportUrl.set(null);
    this.lastExportName.set("");
  }

  private async waitForLoadedMetadata(el: HTMLMediaElement): Promise<void> {
    if (el.readyState >= 1) return;

    await new Promise<void>((resolve, reject) => {
      const onLoaded = () => {
        cleanup();
        resolve();
      };
      const onError = () => {
        cleanup();
        reject(new Error("Unable to load media metadata."));
      };
      const cleanup = () => {
        el.removeEventListener("loadedmetadata", onLoaded);
        el.removeEventListener("error", onError);
      };

      el.addEventListener("loadedmetadata", onLoaded, { once: true });
      el.addEventListener("error", onError, { once: true });
    });
  }

  private async waitForSeeked(el: HTMLMediaElement): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      const onSeeked = () => {
        cleanup();
        resolve();
      };
      const onError = () => {
        cleanup();
        reject(new Error("Failed while seeking video frame."));
      };
      const cleanup = () => {
        el.removeEventListener("seeked", onSeeked);
        el.removeEventListener("error", onError);
      };

      el.addEventListener("seeked", onSeeked, { once: true });
      el.addEventListener("error", onError, { once: true });
    });
  }

  private drawVideoFrame(
    ctx: CanvasRenderingContext2D,
    canvasWidth: number,
    canvasHeight: number,
    sourceVideo: HTMLVideoElement
  ): void {
    const srcW = Math.max(1, sourceVideo.videoWidth || canvasWidth);
    const srcH = Math.max(1, sourceVideo.videoHeight || canvasHeight);
    const rotation = this.getRotationClockwise();

    ctx.clearRect(0, 0, canvasWidth, canvasHeight);
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);

    ctx.save();
    ctx.translate(canvasWidth / 2, canvasHeight / 2);

    if (rotation !== 0) {
      ctx.rotate((rotation * Math.PI) / 180);
    }

    ctx.scale(this.flipH() ? -1 : 1, this.flipV() ? -1 : 1);

    const rotatedW = rotation === 90 || rotation === 270 ? srcH : srcW;
    const rotatedH = rotation === 90 || rotation === 270 ? srcW : srcH;
    const scale = Math.min(canvasWidth / rotatedW, canvasHeight / rotatedH);

    const drawW = srcW * scale;
    const drawH = srcH * scale;

    ctx.drawImage(sourceVideo, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  }

  private async renderEditedWebM(): Promise<RenderedWebM> {
    if (!this.file() || !this.previewUrl()) {
      throw new Error("Please upload a video first.");
    }

    if (this.audioMode() === "replace" && !this.hasMusic()) {
      throw new Error("Replace mode needs an added audio track.");
    }

    if (this.exportFormat() === "audio" && this.audioMode() === "video-only" && !this.hasMusic()) {
      throw new Error("There is no audio to export.");
    }

    const sourceVideo = document.createElement("video");
    sourceVideo.src = this.previewUrl()!;
    sourceVideo.preload = "auto";
    sourceVideo.muted = true;
    sourceVideo.playsInline = true;
    sourceVideo.crossOrigin = "anonymous";

    await this.waitForLoadedMetadata(sourceVideo);

    const startSec = Math.max(0, (sourceVideo.duration * this.trimStart()) / 100);
    const endSec = Math.max(startSec + 0.1, (sourceVideo.duration * this.trimEnd()) / 100);
    const speed = Math.max(0.25, this.speed());
    const clipInputDuration = Math.max(0.1, endSec - startSec);
    const outputDuration = clipInputDuration / speed;

    const { width, height } = this.getRenderSize(sourceVideo.videoWidth, sourceVideo.videoHeight);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas context not available.");
    }

    if (typeof canvas.captureStream !== "function") {
      throw new Error("This browser does not support canvas capture.");
    }

    const stream = canvas.captureStream(30);

    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) {
      throw new Error("This browser does not support Web Audio.");
    }

    const audioContext = new AudioCtx();
    const destination = audioContext.createMediaStreamDestination();

    const mixedStream = new MediaStream();
    stream.getVideoTracks().forEach((track) => mixedStream.addTrack(track));

    const videoAudioEl = document.createElement("video");
    videoAudioEl.src = this.previewUrl()!;
    videoAudioEl.preload = "auto";
    // Must stay unmuted: a muted element feeds silence into Web Audio, which made
    // every export silent. Nothing is audible, it is routed only to the recorder.
    videoAudioEl.muted = this.audioMode() !== "mix";
    videoAudioEl.playsInline = true;
    videoAudioEl.crossOrigin = "anonymous";

    await this.waitForLoadedMetadata(videoAudioEl);

    let videoSourceNode: MediaElementAudioSourceNode | null = null;
    let videoGainNode: GainNode | null = null;

    let addedMusicEl: HTMLAudioElement | null = null;
    let musicSourceNode: MediaElementAudioSourceNode | null = null;
    let musicGainNode: GainNode | null = null;

    if (this.audioMode() === "mix") {
      videoSourceNode = audioContext.createMediaElementSource(videoAudioEl);
      videoGainNode = audioContext.createGain();
      videoGainNode.gain.value = this.videoMuted() ? 0 : this.videoVolume() / 100;
      videoSourceNode.connect(videoGainNode).connect(destination);
    }

    if (this.hasMusic() && this.musicUrl()) {
      addedMusicEl = document.createElement("audio");
      addedMusicEl.src = this.musicUrl()!;
      addedMusicEl.preload = "auto";
      addedMusicEl.crossOrigin = "anonymous";

      await this.waitForLoadedMetadata(addedMusicEl);

      musicSourceNode = audioContext.createMediaElementSource(addedMusicEl);
      musicGainNode = audioContext.createGain();
      musicGainNode.gain.value = 0;
      musicSourceNode.connect(musicGainNode).connect(destination);
    }

    destination.stream.getAudioTracks().forEach((track) => mixedStream.addTrack(track));

    const preferredMimeType =
      MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
        ? "video/webm;codecs=vp9,opus"
        : MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")
          ? "video/webm;codecs=vp8,opus"
          : "video/webm";

    const recorder = new MediaRecorder(mixedStream, {
      mimeType: preferredMimeType,
      videoBitsPerSecond: this.getVideoBitrate(),
      audioBitsPerSecond: this.getAudioBitrate(),
    });

    const chunks: BlobPart[] = [];

    const renderDone = new Promise<Blob>((resolve, reject) => {
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size) {
          chunks.push(event.data);
        }
      };

      recorder.onerror = () => reject(new Error("Media recording failed."));
      recorder.onstop = () => resolve(new Blob(chunks, { type: preferredMimeType }));
    });

    await audioContext.resume();

    sourceVideo.playbackRate = speed;
    sourceVideo.currentTime = startSec;

    videoAudioEl.playbackRate = speed;
    videoAudioEl.currentTime = startSec;

    if (addedMusicEl) {
      addedMusicEl.playbackRate = speed;
      addedMusicEl.currentTime = 0;
    }

    const exportStartedAt = performance.now();
    let stopped = false;
    let musicStarted = false;

    const scheduleMusicEnvelope = () => {
      if (!musicGainNode) return;

      const now = audioContext.currentTime;
      const targetVolume = this.musicMuted() ? 0 : this.musicVolume() / 100;
      const offset = Math.max(0, this.musicStartOffset());
      const fadeIn = Math.max(0, this.fadeInSec());
      const fadeOut = Math.max(0, this.fadeOutSec());
      const playableWindow = Math.max(0, outputDuration - offset);

      musicGainNode.gain.cancelScheduledValues(now);
      musicGainNode.gain.setValueAtTime(0, now);
      musicGainNode.gain.setValueAtTime(0, now + offset);

      if (fadeIn > 0) {
        musicGainNode.gain.linearRampToValueAtTime(targetVolume, now + offset + fadeIn);
      } else {
        musicGainNode.gain.setValueAtTime(targetVolume, now + offset);
      }

      if (fadeOut > 0 && playableWindow > 0) {
        const fadeOutStart = Math.max(offset, outputDuration - fadeOut);
        musicGainNode.gain.setValueAtTime(targetVolume, now + fadeOutStart);
        musicGainNode.gain.linearRampToValueAtTime(0, now + outputDuration);
      }
    };

    scheduleMusicEnvelope();

    recorder.start(250);
    await sourceVideo.play();

    if (this.audioMode() === "mix") {
      await videoAudioEl.play().catch(() => {});
    }

    const loop = async () => {
      if (stopped) return;

      this.drawVideoFrame(ctx, width, height, sourceVideo);

      const outputElapsed = Math.max(0, (performance.now() - exportStartedAt) / 1000);
      const progress = Math.min(0.99, outputElapsed / Math.max(0.1, outputDuration));
      const percent = Math.round(progress * 100);

      this.ffmpegStatus.set(`Rendering ${percent}%`);
      this.downloadMessage.set(`Rendering ${percent}%`);

      if (this.audioMode() === "mix") {
        const drift = Math.abs(videoAudioEl.currentTime - sourceVideo.currentTime);
        if (drift > 0.2) {
          try {
            videoAudioEl.currentTime = sourceVideo.currentTime;
          } catch {}
        }
        if (videoAudioEl.paused) {
          await videoAudioEl.play().catch(() => {});
        }
      }

      if (addedMusicEl && musicGainNode) {
        const shouldPlayMusic = outputElapsed >= this.musicStartOffset();

        if (shouldPlayMusic) {
          const targetMusicTime = Math.max(0, (outputElapsed - this.musicStartOffset()) * speed);
          const drift = Math.abs((addedMusicEl.currentTime || 0) - targetMusicTime);

          if (!musicStarted || drift > 0.35) {
            try {
              addedMusicEl.currentTime = targetMusicTime;
            } catch {}
          }

          if (addedMusicEl.paused) {
            await addedMusicEl.play().catch(() => {});
          }

          musicStarted = true;
        } else {
          if (!addedMusicEl.paused) {
            addedMusicEl.pause();
          }
          try {
            addedMusicEl.currentTime = 0;
          } catch {}
        }
      }

      if (sourceVideo.currentTime >= endSec || sourceVideo.ended) {
        stopped = true;
        recorder.stop();

        sourceVideo.pause();
        videoAudioEl.pause();
        if (addedMusicEl) addedMusicEl.pause();

        return;
      }

      requestAnimationFrame(() => {
        void loop();
      });
    };

    requestAnimationFrame(() => {
      void loop();
    });

    try {
      const blob = await renderDone;
      return {
        blob,
        mimeType: preferredMimeType,
        extension: "webm",
      };
    } finally {
      try {
        sourceVideo.pause();
        videoAudioEl.pause();
        if (addedMusicEl) addedMusicEl.pause();
      } catch {}

      mixedStream.getTracks().forEach((track) => track.stop());
      destination.stream.getTracks().forEach((track) => track.stop());

      if (videoSourceNode) videoSourceNode.disconnect();
      if (videoGainNode) videoGainNode.disconnect();
      if (musicSourceNode) musicSourceNode.disconnect();
      if (musicGainNode) musicGainNode.disconnect();

      try {
        await audioContext.close();
      } catch {}
    }
  }

  private async convertWithMediaBunny(inputBlob: Blob): Promise<{ blob: Blob; extension: string }> {
    const mb = await this.ensureMediaBunny();
    if (this.exportFormat() !== "audio") await ensureAacEncoder();

    const {
      Input,
      Output,
      BufferTarget,
      BlobSource,
      ALL_FORMATS,
      Conversion,
      Mp4OutputFormat,
      WavOutputFormat,
    } = mb as any;

    const isAudio = this.exportFormat() === "audio";

    // Compatibility mode for an MP4 export:
    //   "full"       — transcode video to H.264 and audio to AAC. Without
    //                  this, Mediabunny just remuxes the recorder's VP9/Opus
    //                  streams into an .mp4 container — technically valid,
    //                  but most non-Chromium players, phones and devices
    //                  refuse to open it, which is why it never looked like
    //                  a real "MP4" to users.
    //   "video-only" — transcode video to H.264 only, leave audio as-is.
    //                  Used when this browser has no AAC encoder, so we
    //                  don't silently drop the audio track entirely.
    //   "none"       — plain remux of both tracks (last-resort fallback).
    type CompatMode = "full" | "video-only" | "none";

    const runConversion = async (mode: CompatMode): Promise<Blob> => {
      const input = new Input({
        source: new BlobSource(inputBlob),
        formats: ALL_FORMATS,
      });

      const format = isAudio ? new WavOutputFormat() : new Mp4OutputFormat();

      const output = new Output({
        format,
        target: new BufferTarget(),
      });

      const conversionOptions: any = { input, output };

      if (isAudio) {
        conversionOptions.video = { discard: true };
      } else if (mode === "full" || mode === "video-only") {
        conversionOptions.video = {
          codec: "avc",
          frameRate: 30,
          bitrate: this.getVideoBitrate(),
        };
        if (mode === "full") {
          conversionOptions.audio = {
            codec: "aac",
            bitrate: this.getAudioBitrate(),
          };
        }
      }

      const conversion = await Conversion.init(conversionOptions);

      if (!conversion.isValid) {
        const reasons = Array.isArray(conversion.discardedTracks)
          ? conversion.discardedTracks.map((x: any) => x.reason).join(", ")
          : "unsupported conversion";

        throw new Error(`This browser cannot create the requested output: ${reasons}`);
      }

      const audioDiscarded =
        !isAudio &&
        Array.isArray(conversion.discardedTracks) &&
        conversion.discardedTracks.some((x: any) => x.track?.type === "audio");

      if (audioDiscarded && mode === "full") {
        // The browser accepted the conversion but silently dropped the audio
        // track (no AAC encoder available) — retry keeping the original audio
        // instead of shipping a silent video.
        throw Object.assign(new Error("Audio track could not be encoded to AAC."), {
          audioEncodeUnsupported: true,
        });
      }

      conversion.onProgress = (progress: number) => {
        const percent = Math.round(progress * 100);
        this.ffmpegStatus.set(`Converting ${percent}%`);
        this.downloadMessage.set(`Converting ${percent}%`);
      };

      await conversion.execute();

      return new Blob([output.target.buffer], {
        type: await output.getMimeType().catch(() => format.mimeType),
      });
    };

    let outBlob: Blob;

    try {
      outBlob = await runConversion("full");
    } catch (err: any) {
      if (isAudio) throw err;

      if (err?.audioEncodeUnsupported) {
        console.warn("AAC audio encode unavailable, keeping original audio track:", err);
        this.downloadMessage.set("Audio re-encoding unavailable here, keeping original audio...");
        try {
          outBlob = await runConversion("video-only");
        } catch (err2) {
          console.warn("Video-only transcode failed too, falling back to remux:", err2);
          this.downloadMessage.set("Re-encoding unavailable here, using compatibility mode...");
          outBlob = await runConversion("none");
        }
      } else {
        // This browser likely has no H.264 encoder available at all (e.g. some
        // Linux Chrome builds, or Firefox without hardware encode support).
        // Fall back to a plain remux so the export still completes.
        console.warn("MP4 H.264/AAC transcode failed, falling back to remux:", err);
        this.downloadMessage.set("Re-encoding unavailable here, using compatibility mode...");
        outBlob = await runConversion("none");
      }
    }

    return {
      blob: outBlob,
      extension: isAudio ? "wav" : "mp4",
    };
  }

  private async exportGif(): Promise<void> {
    if (!this.previewUrl() || !this.file()) {
      throw new Error("Please upload a video first.");
    }

    const GIF = await this.ensureGifLib();

    const sourceVideo = document.createElement("video");
    sourceVideo.src = this.previewUrl()!;
    sourceVideo.preload = "auto";
    sourceVideo.muted = true;
    sourceVideo.playsInline = true;
    sourceVideo.crossOrigin = "anonymous";

    await this.waitForLoadedMetadata(sourceVideo);

    const startSec = Math.max(0, (sourceVideo.duration * this.trimStart()) / 100);
    const endSec = Math.max(startSec + 0.1, (sourceVideo.duration * this.trimEnd()) / 100);
    const speed = Math.max(0.25, this.speed());

    const { width, height } = this.getGifWidth(sourceVideo.videoWidth, sourceVideo.videoHeight);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas context not available.");
    }

    const fps =
      this.exportQuality() === "ultra"
        ? 15
        : this.exportQuality() === "high"
          ? 12
          : this.exportQuality() === "balanced"
            ? 10
            : 8;

    const frameDelay = Math.round(1000 / fps);
    const sourceStep = speed / fps;

    const gif = new GIF({
      workers: 2,
      quality:
        this.exportQuality() === "ultra"
          ? 6
          : this.exportQuality() === "high"
            ? 8
            : this.exportQuality() === "balanced"
              ? 10
              : 14,
      width,
      height,
      workerScript: new URL("assets/gif/gif.worker.js", document.baseURI).toString(),
    });

    let frameCount = 0;
    const estimatedFrames = Math.max(1, Math.ceil((endSec - startSec) / sourceStep));

    for (let t = startSec; t < endSec; t += sourceStep) {
      sourceVideo.currentTime = Math.min(endSec, t);
      await this.waitForSeeked(sourceVideo);
      this.drawVideoFrame(ctx, width, height, sourceVideo);

      gif.addFrame(canvas, {
        copy: true,
        delay: frameDelay,
      });

      frameCount += 1;
      const percent = Math.min(99, Math.round((frameCount / estimatedFrames) * 100));
      this.ffmpegStatus.set(`Preparing GIF ${percent}%`);
      this.downloadMessage.set(`Preparing GIF ${percent}%`);
    }

    const gifBlob = await new Promise<Blob>((resolve, reject) => {
      gif.on("progress", (p: number) => {
        const percent = Math.round(p * 100);
        this.ffmpegStatus.set(`Encoding GIF ${percent}%`);
        this.downloadMessage.set(`Encoding GIF ${percent}%`);
      });

      gif.on("finished", (blob: Blob) => resolve(blob));
      gif.on("abort", () => reject(new Error("GIF export aborted.")));

      try {
        gif.render();
      } catch (err) {
        reject(err);
      }
    });

    const url = URL.createObjectURL(gifBlob);
    this.lastExportUrl.set(url);
    this.lastExportName.set(this.buildOutputName("gif"));
    this.ffmpegStatus.set("GIF export completed");
    this.downloadMessage.set("GIF export completed");
  }

  async exportWithMediaBunny(): Promise<void> {
    if (!this.file()) {
      alert("Please upload a video first.");
      return;
    }

    if (this.exportBusy()) return;

    this.exportBusy.set(true);
    this.ffmpegError.set("");
    this.ffmpegStatus.set("Preparing export...");
    this.downloadMessage.set("Preparing export...");
    this.revokeLastExport();

    try {
      await this.loadEngine();

      if (!this.ffmpegLoaded()) {
        throw new Error("Media engine is not ready.");
      }

      if (this.exportFormat() === "gif") {
        await this.exportGif();
        return;
      }

      const rendered = await this.renderEditedWebM();

      if (this.exportFormat() === "webm") {
        const url = URL.createObjectURL(rendered.blob);
        this.lastExportUrl.set(url);
        this.lastExportName.set(this.buildOutputName("webm"));
        this.ffmpegStatus.set("WEBM export completed");
        this.downloadMessage.set("WEBM export completed");
        return;
      }

      const converted = await this.convertWithMediaBunny(rendered.blob);
      const url = URL.createObjectURL(converted.blob);

      this.lastExportUrl.set(url);
      this.lastExportName.set(this.buildOutputName(converted.extension));
      this.ffmpegStatus.set("Export completed");
      this.downloadMessage.set("Export completed");
    } catch (err: any) {
      console.error("MediaBunny export error:", err);
      this.ffmpegError.set(err?.message || "Export failed.");
      this.ffmpegStatus.set("Export failed");
      this.downloadMessage.set(err?.message || "Export failed.");
      throw err;
    } finally {
      this.exportBusy.set(false);
    }
  }

  openDownloadModal(): void {
    if (!this.lastExportUrl()) return;
    this.downloadModalOpen.set(true);
  }

  closeDownloadModal(): void {
    if (this.exportBusy()) return;
    this.forceCloseModal();
  }

  private forceCloseModal(): void {
    this.downloadModalOpen.set(false);

    if (this.downloadTimer) {
      clearInterval(this.downloadTimer);
      this.downloadTimer = null;
    }
  }

  downloadLastExport(closeAfterDownload = true): void {
    const url = this.lastExportUrl();
    const name = this.lastExportName();
    if (!url || !name) return;

    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();

    if (closeAfterDownload) {
      this.forceCloseModal();
    }
  }

  removeVideo(): void {
    const oldPreview = this.previewUrl();
    if (oldPreview) {
      URL.revokeObjectURL(oldPreview);
    }

    this.file.set(null);
    this.previewUrl.set(null);
    this.fileName.set("");
    this.fileSize.set(0);
    this.duration.set(0);
    this.currentTime.set(0);

    const video = this.videoEl?.nativeElement;
    if (video) {
      video.pause();
      video.removeAttribute("src");
      video.load();
    }

    this.pauseMusic();

    this.trimStart.set(0);
    this.trimEnd.set(100);
    this.speed.set(1);
    this.rotation.set(0);
    this.flipH.set(false);
    this.flipV.set(false);
    this.videoVolume.set(100);
    this.videoMuted.set(false);

    this.revokeLastExport();
    this.downloadReady.set(false);
    this.downloadMessage.set("Ready");
    this.forceCloseModal();
  }
}