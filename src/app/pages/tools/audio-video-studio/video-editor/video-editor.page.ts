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
import { FFmpeg } from "@ffmpeg/ffmpeg";
import { fetchFile } from "@ffmpeg/util";

type ExportFormat = "mp4" | "webm" | "gif" | "audio";
type AudioMode = "mix" | "replace" | "video-only";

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

  private ffmpeg = new FFmpeg();
  private ffmpegReadyBound = false;
  private downloadTimer: ReturnType<typeof setInterval> | null = null;

  dragging = signal(false);
  exportBusy = signal(false);

  ffmpegLoaded = signal(false);
  ffmpegLoading = signal(false);
  ffmpegStatus = signal("FFmpeg engine not loaded");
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
  exportQuality = signal("high");
  exportResolution = signal("1080p");

  lastExportUrl = signal<string | null>(null);
  lastExportName = signal("");

  downloadModalOpen = signal(false);
  downloadProgress = signal(0);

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
    if (this.ffmpegLoading()) return "Loading Engine...";
    if (this.ffmpegLoaded()) return "Engine Ready";
    return "Load FFmpeg Engine";
  });

  exportButtonLabel = computed(() => {
    if (this.exportBusy()) return "Rendering...";
    return this.fallbackMode() ? "Export Final Video (Fallback WEBM)" : "Export Final Video";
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
    format: this.fallbackMode() ? "WEBM" : this.exportFormat().toUpperCase(),
    resolution: this.exportResolution(),
    quality: this.exportQuality(),
    audioMode: this.audioModeLabel(),
    music: this.hasMusic() ? this.musicName() : "No added audio",
    trim: `${this.trimStart()}% → ${this.trimEnd()}%`,
  }));

  ngOnDestroy(): void {
    this.closeDownloadModal();
    this.revokeLastExport();
    this.releaseUrls();
  }

  private releaseUrls(): void {
    const p = this.previewUrl();
    if (p) URL.revokeObjectURL(p);

    const m = this.musicUrl();
    if (m) URL.revokeObjectURL(m);
  }

  private async verifyAsset(url: string): Promise<void> {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) {
      throw new Error(`Asset not found: ${url} (${res.status})`);
    }
  }

  async loadEngine(): Promise<void> {
    if (this.ffmpegLoaded() || this.ffmpegLoading()) return;

    this.ffmpegLoading.set(true);
    this.ffmpegError.set("");
    this.ffmpegStatus.set("Loading FFmpeg engine...");
    this.fallbackMode.set(false);

    try {
      if (!this.ffmpegReadyBound) {
        this.ffmpeg.on("log", ({ message }) => {
          this.ffmpegStatus.set(message || "Working...");
        });
        this.ffmpegReadyBound = true;
      }

      const coreURL = "/assets/ffmpeg/ffmpeg-core.js";
      const wasmURL = "/assets/ffmpeg/ffmpeg-core.wasm";

      await this.verifyAsset(coreURL);
      await this.verifyAsset(wasmURL);

      await this.ffmpeg.load({
        coreURL,
        wasmURL,
      });

      this.ffmpegLoaded.set(true);
      this.ffmpegStatus.set("FFmpeg engine loaded");
      this.fallbackMode.set(false);
    } catch (err: any) {
      console.error("FFmpeg load error:", err);
      this.ffmpegError.set(err?.message || String(err) || "Failed to load FFmpeg engine.");
      this.ffmpegStatus.set("Engine load failed");
      this.fallbackMode.set(true);
      this.fallbackStatus.set("FFmpeg unavailable, fallback export will be used");
    } finally {
      this.ffmpegLoading.set(false);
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
      el.play();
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
      music.play().catch(() => {});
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
      music.play().catch(() => {});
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

  private buildVideoFilter(): string | null {
    const filters: string[] = [];

    const normalizedRotation = ((this.rotation() % 360) + 360) % 360;
    if (normalizedRotation === 90) filters.push("transpose=1");
    if (normalizedRotation === 180) filters.push("transpose=1,transpose=1");
    if (normalizedRotation === 270) filters.push("transpose=2");

    if (this.flipH()) filters.push("hflip");
    if (this.flipV()) filters.push("vflip");

    const speed = this.speed();
    if (speed !== 1) {
      filters.push(`setpts=${(1 / speed).toFixed(5)}*PTS`);
    }

    return filters.length ? filters.join(",") : null;
  }

  private buildATempoChain(speed: number): string {
    if (speed === 1) return "atempo=1";

    const parts: string[] = [];
    let remaining = speed;

    while (remaining > 2) {
      parts.push("atempo=2");
      remaining /= 2;
    }

    while (remaining < 0.5) {
      parts.push("atempo=0.5");
      remaining /= 0.5;
    }

    parts.push(`atempo=${remaining.toFixed(5)}`);
    return parts.join(",");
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

  private getVideoExtension(name: string): string {
    return name.split(".").pop()?.toLowerCase() || "mp4";
  }

  private getAudioExtension(name: string): string {
    return name.split(".").pop()?.toLowerCase() || "mp3";
  }

  async exportWithFFmpeg(): Promise<void> {
    if (!this.file()) {
      alert("Please upload a video first.");
      return;
    }

    await this.loadEngine();

    if (!this.ffmpegLoaded()) {
      await this.exportWithFallback();
      return;
    }

    this.exportBusy.set(true);
    this.ffmpegError.set("");
    this.revokeLastExport();

    try {
      const inputVideoName = "input-video";
      const inputAudioName = "input-audio";
      const outputExt =
        this.exportFormat() === "mp4"
          ? "mp4"
          : this.exportFormat() === "webm"
            ? "webm"
            : this.exportFormat() === "gif"
              ? "gif"
              : "wav";
      const outputName = `output.${outputExt}`;

      const startSec = Math.max(0, (this.duration() * this.trimStart()) / 100);
      const endSec = Math.max(startSec + 0.1, (this.duration() * this.trimEnd()) / 100);
      const clipDuration = Math.max(0.1, endSec - startSec);

      this.ffmpegStatus.set("Writing input files...");
      await this.ffmpeg.writeFile(
        `${inputVideoName}.${this.getVideoExtension(this.fileName())}`,
        await fetchFile(this.file()!)
      );

      if (this.hasMusic() && this.musicFile()) {
        await this.ffmpeg.writeFile(
          `${inputAudioName}.${this.getAudioExtension(this.musicName())}`,
          await fetchFile(this.musicFile()!)
        );
      }

      const inputVideoFs = `${inputVideoName}.${this.getVideoExtension(this.fileName())}`;
      const inputAudioFs = `${inputAudioName}.${this.getAudioExtension(this.musicName())}`;

      const args: string[] = [];
      args.push("-ss", `${startSec}`, "-t", `${clipDuration}`, "-i", inputVideoFs);

      if (this.hasMusic()) {
        args.push("-i", inputAudioFs);
      }

      const vFilter = this.buildVideoFilter();
      const aTempo = this.buildATempoChain(this.speed());

      if (this.exportFormat() === "gif") {
        if (vFilter) args.push("-vf", `${vFilter},fps=12,scale=960:-1:flags=lanczos`);
        else args.push("-vf", "fps=12,scale=960:-1:flags=lanczos");
        args.push("-an", outputName);
      } else if (this.exportFormat() === "audio") {
        if (this.hasMusic() && this.audioMode() !== "video-only") {
          const ms = Math.max(0, Math.round(this.musicStartOffset() * 1000));
          const fadeIn = this.fadeInSec() > 0 ? `,afade=t=in:st=0:d=${this.fadeInSec()}` : "";
          const fadeOut =
            this.fadeOutSec() > 0
              ? `,afade=t=out:st=${Math.max(0, clipDuration - this.fadeOutSec())}:d=${this.fadeOutSec()}`
              : "";

          if (this.audioMode() === "replace") {
            args.push(
              "-filter_complex",
              `[1:a]adelay=${ms}|${ms},volume=${(this.musicVolume() / 100).toFixed(3)}${fadeIn}${fadeOut},${aTempo}[aout]`,
              "-map", "[aout]", "-c:a", "pcm_s16le", outputName
            );
          } else {
            args.push(
              "-filter_complex",
              `[0:a]volume=${(this.videoMuted() ? 0 : this.videoVolume() / 100).toFixed(3)},${aTempo}[a0];` +
              `[1:a]adelay=${ms}|${ms},volume=${(this.musicMuted() ? 0 : this.musicVolume() / 100).toFixed(3)}${fadeIn}${fadeOut},${aTempo}[a1];` +
              `[a0][a1]amix=inputs=2:duration=first:dropout_transition=0[aout]`,
              "-map", "[aout]", "-c:a", "pcm_s16le", outputName
            );
          }
        } else {
          args.push("-map", "0:a?", "-filter:a", aTempo, "-c:a", "pcm_s16le", outputName);
        }
      } else {
        if (this.hasMusic() && this.audioMode() !== "video-only") {
          const ms = Math.max(0, Math.round(this.musicStartOffset() * 1000));
          const fadeIn = this.fadeInSec() > 0 ? `,afade=t=in:st=0:d=${this.fadeInSec()}` : "";
          const fadeOut =
            this.fadeOutSec() > 0
              ? `,afade=t=out:st=${Math.max(0, clipDuration - this.fadeOutSec())}:d=${this.fadeOutSec()}`
              : "";

          if (this.audioMode() === "replace") {
            const filterComplex =
              `${vFilter ? `[0:v]${vFilter}[vout];` : ""}` +
              `[1:a]adelay=${ms}|${ms},volume=${(this.musicMuted() ? 0 : this.musicVolume() / 100).toFixed(3)}${fadeIn}${fadeOut},${aTempo}[aout]`;

            args.push("-filter_complex", filterComplex);
            args.push("-map", vFilter ? "[vout]" : "0:v");
            args.push("-map", "[aout]");
          } else {
            const filterComplex =
              `${vFilter ? `[0:v]${vFilter}[vout];` : ""}` +
              `[0:a]volume=${(this.videoMuted() ? 0 : this.videoVolume() / 100).toFixed(3)},${aTempo}[a0];` +
              `[1:a]adelay=${ms}|${ms},volume=${(this.musicMuted() ? 0 : this.musicVolume() / 100).toFixed(3)}${fadeIn}${fadeOut},${aTempo}[a1];` +
              `[a0][a1]amix=inputs=2:duration=first:dropout_transition=0[aout]`;

            args.push("-filter_complex", filterComplex);
            args.push("-map", vFilter ? "[vout]" : "0:v");
            args.push("-map", "[aout]");
          }
        } else {
          if (vFilter) args.push("-vf", vFilter);
          args.push("-map", "0:v");

          if (this.audioMode() === "video-only") {
            args.push("-an");
          } else {
            args.push(
              "-map", "0:a?",
              "-filter:a", `${aTempo},volume=${(this.videoMuted() ? 0 : this.videoVolume() / 100).toFixed(3)}`
            );
          }
        }

        if (this.exportFormat() === "mp4") {
          args.push("-c:v", "libx264", "-pix_fmt", "yuv420p");
          if (this.audioMode() !== "video-only") args.push("-c:a", "aac");
        } else {
          args.push("-c:v", "libvpx-vp9");
          if (this.audioMode() !== "video-only") args.push("-c:a", "libopus");
        }

        args.push(outputName);
      }

      this.ffmpegStatus.set("Rendering export...");
      await this.ffmpeg.exec(args);

      this.ffmpegStatus.set("Reading output...");
      const data = await this.ffmpeg.readFile(outputName);

      const mime =
        this.exportFormat() === "mp4"
          ? "video/mp4"
          : this.exportFormat() === "webm"
            ? "video/webm"
            : this.exportFormat() === "gif"
              ? "image/gif"
              : "audio/wav";

      const blob = new Blob([(data as Uint8Array).buffer], { type: mime });
      const url = URL.createObjectURL(blob);

      this.lastExportUrl.set(url);
      this.lastExportName.set(this.buildOutputName(outputExt));
      this.ffmpegStatus.set("Export completed");
    } catch (err: any) {
      console.error("FFmpeg export error:", err);
      this.ffmpegError.set(err?.message || "Export failed.");
      this.ffmpegStatus.set("FFmpeg export failed, using fallback...");
      await this.exportWithFallback();
    } finally {
      this.exportBusy.set(false);
    }
  }

  async exportWithFallback(): Promise<void> {
    if (!this.file()) {
      alert("Please upload a video first.");
      return;
    }

    if (this.exportFormat() === "gif" || this.exportFormat() === "audio") {
      alert("Fallback export currently supports WEBM video only. Please choose WEBM.");
      this.exportFormat.set("webm");
    }

    this.exportBusy.set(true);
    this.fallbackMode.set(true);
    this.fallbackStatus.set("Starting fallback export...");
    this.revokeLastExport();

    try {
      const sourceVideo = document.createElement("video");
      sourceVideo.src = this.previewUrl()!;
      sourceVideo.crossOrigin = "anonymous";
      sourceVideo.muted = true;
      sourceVideo.playsInline = true;

      await new Promise<void>((resolve, reject) => {
        sourceVideo.onloadedmetadata = () => resolve();
        sourceVideo.onerror = () => reject(new Error("Unable to load source video for fallback export."));
      });

      const startSec = Math.max(0, (sourceVideo.duration * this.trimStart()) / 100);
      const endSec = Math.max(startSec + 0.1, (sourceVideo.duration * this.trimEnd()) / 100);
      const clipDuration = Math.max(0.1, endSec - startSec);

      const targetHeight = this.exportResolution() === "4k" ? 2160
        : this.exportResolution() === "1080p" ? 1080
        : this.exportResolution() === "720p" ? 720
        : 480;

      const aspect = (sourceVideo.videoWidth || 1280) / (sourceVideo.videoHeight || 720);
      const canvasWidth = Math.round(targetHeight * aspect);
      const canvasHeight = targetHeight;

      const canvas = document.createElement("canvas");
      canvas.width = canvasWidth;
      canvas.height = canvasHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas context not available.");

      const canvasStream = canvas.captureStream(30);

      const audioContext = new AudioContext();
      const destination = audioContext.createMediaStreamDestination();

      const videoAudioEl = document.createElement("video");
      videoAudioEl.src = this.previewUrl()!;
      videoAudioEl.crossOrigin = "anonymous";
      videoAudioEl.playsInline = true;
      videoAudioEl.muted = true;

      await new Promise<void>((resolve, reject) => {
        videoAudioEl.onloadedmetadata = () => resolve();
        videoAudioEl.onerror = () => reject(new Error("Unable to load video audio source."));
      });

      let videoSource: MediaElementAudioSourceNode | null = null;
      let musicSource: MediaElementAudioSourceNode | null = null;
      let musicEl: HTMLAudioElement | null = null;
      let videoGain: GainNode | null = null;
      let musicGain: GainNode | null = null;

      if (this.audioMode() !== "video-only") {
        if (this.audioMode() === "mix") {
          videoGain = audioContext.createGain();
          videoGain.gain.value = this.videoMuted() ? 0 : this.videoVolume() / 100;
          videoSource = audioContext.createMediaElementSource(videoAudioEl);
          videoSource.connect(videoGain).connect(destination);
        }

        if (this.hasMusic()) {
          musicEl = document.createElement("audio");
          musicEl.src = this.musicUrl()!;
          musicEl.crossOrigin = "anonymous";
          musicEl.preload = "auto";

          await new Promise<void>((resolve, reject) => {
            musicEl!.onloadedmetadata = () => resolve();
            musicEl!.onerror = () => reject(new Error("Unable to load added audio source."));
          });

          musicGain = audioContext.createGain();
          musicGain.gain.value = this.musicMuted() ? 0 : this.musicVolume() / 100;
          musicSource = audioContext.createMediaElementSource(musicEl);
          musicSource.connect(musicGain).connect(destination);
        }
      }

      const mixedStream = new MediaStream();
      canvasStream.getVideoTracks().forEach((t) => mixedStream.addTrack(t));
      destination.stream.getAudioTracks().forEach((t) => mixedStream.addTrack(t));

      const mimeType =
        MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
          ? "video/webm;codecs=vp9,opus"
          : "video/webm";

      const recorder = new MediaRecorder(mixedStream, {
        mimeType,
        videoBitsPerSecond:
          this.exportQuality() === "ultra" ? 10_000_000 :
          this.exportQuality() === "high" ? 7_000_000 :
          this.exportQuality() === "balanced" ? 4_500_000 :
          2_000_000,
      });

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      const exportDone = new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          resolve(new Blob(chunks, { type: mimeType }));
        };
      });

      await audioContext.resume();

      sourceVideo.currentTime = startSec;
      videoAudioEl.currentTime = startSec;
      sourceVideo.playbackRate = this.speed();
      videoAudioEl.playbackRate = this.speed();

      let musicStarted = false;
      const offset = this.musicStartOffset();

      const drawFrame = () => {
        ctx.save();
        ctx.clearRect(0, 0, canvasWidth, canvasHeight);
        ctx.fillStyle = "#000";
        ctx.fillRect(0, 0, canvasWidth, canvasHeight);

        ctx.translate(canvasWidth / 2, canvasHeight / 2);
        ctx.rotate((this.rotation() * Math.PI) / 180);
        ctx.scale(this.flipH() ? -1 : 1, this.flipV() ? -1 : 1);

        const drawW = canvasWidth;
        const drawH = canvasHeight;
        ctx.drawImage(sourceVideo, -drawW / 2, -drawH / 2, drawW, drawH);
        ctx.restore();
      };

      const step = async () => {
        drawFrame();

        const elapsed = sourceVideo.currentTime - startSec;
        this.fallbackStatus.set(`Fallback rendering ${Math.min(100, Math.round((elapsed / clipDuration) * 100))}%`);

        if (this.hasMusic() && musicEl && this.audioMode() !== "video-only") {
          const effective = elapsed - offset;
          if (effective >= 0 && !musicStarted) {
            musicStarted = true;
            try {
              musicEl.currentTime = 0;
            } catch {}
            await musicEl.play().catch(() => {});
          }
        }

        if (sourceVideo.currentTime >= endSec || sourceVideo.ended) {
          recorder.stop();
          sourceVideo.pause();
          videoAudioEl.pause();
          if (musicEl) musicEl.pause();
          return;
        }

        requestAnimationFrame(() => {
          void step();
        });
      };

      recorder.start(250);

      await sourceVideo.play();
      if (this.audioMode() === "mix") {
        await videoAudioEl.play().catch(() => {});
      }

      await step();

      const blob = await exportDone;
      const url = URL.createObjectURL(blob);
      this.lastExportUrl.set(url);
      this.lastExportName.set(this.buildOutputName("webm"));
      this.fallbackStatus.set("Fallback export completed");
    } catch (err: any) {
      console.error("Fallback export error:", err);
      alert(err?.message || "Fallback export failed.");
    } finally {
      this.exportBusy.set(false);
    }
  }

  openDownloadModal(): void {
    this.downloadModalOpen.set(true);
    this.downloadProgress.set(0);

    if (this.downloadTimer) {
      clearInterval(this.downloadTimer);
      this.downloadTimer = null;
    }

    this.downloadTimer = setInterval(() => {
      const current = this.downloadProgress();

      if (current >= 100) {
        if (this.downloadTimer) {
          clearInterval(this.downloadTimer);
          this.downloadTimer = null;
        }
        return;
      }

      const next = Math.min(100, current + (current < 70 ? 8 : current < 90 ? 4 : 2));
      this.downloadProgress.set(next);
    }, 180);
  }

  closeDownloadModal(): void {
    this.downloadModalOpen.set(false);

    if (this.downloadTimer) {
      clearInterval(this.downloadTimer);
      this.downloadTimer = null;
    }
  }

  downloadLastExport(): void {
    const url = this.lastExportUrl();
    const name = this.lastExportName();
    if (!url || !name) return;

    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();

    this.closeDownloadModal();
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
    this.closeDownloadModal();
  }
}