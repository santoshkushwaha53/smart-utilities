/// <reference lib="dom" />

import { CommonModule } from "@angular/common";
import {
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
  computed,
  signal,
} from "@angular/core";
import { DomSanitizer, SafeResourceUrl } from "@angular/platform-browser";
import { RouterModule } from "@angular/router";
import { encodeAudio } from "../../../../services/media/media-encode";

type ToastKind = "ok" | "warn" | "bad";
type InputMode = "upload" | "url" | "embed";
type ExportFormat = "mp3" | "m4a" | "wav" | "webm";
type ExportQuality = "low" | "medium" | "high";
type ChannelMode = "mono" | "stereo";
type SampleRateOption = 22050 | 44100 | 48000;
type ProgressModalState = "progress" | "done" | "error";

@Component({
  standalone: true,
  selector: "app-extract-audio-page",
  imports: [CommonModule, RouterModule],
  templateUrl: "./extract-audio.page.html",
  styleUrls: ["./extract-audio.page.scss"],
})
export class ExtractAudioPage implements OnDestroy {
  @ViewChild("fileInput") fileInput?: ElementRef<HTMLInputElement>;

  private lastVideoUrl: string | null = null;
  private lastAudioUrl: string | null = null;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly MIN_MODAL_MS = 2000;
  private readonly RECOMMENDED_MOBILE_BYTES = 250 * 1024 * 1024;
  private readonly RECOMMENDED_DESKTOP_BYTES = 700 * 1024 * 1024;
  private readonly HARD_MAX_UPLOAD_BYTES = 1024 * 1024 * 1024;

  constructor(private sanitizer: DomSanitizer) {}

  readonly activeMode = signal<InputMode>("upload");

  readonly isDragging = signal(false);
  readonly isBusy = signal(false);
  readonly progress = signal(0);
  readonly progressText = signal("Preparing...");
  readonly showProgressModal = signal(false);
  readonly modalState = signal<ProgressModalState>("progress");

  readonly sourceFile = signal<File | null>(null);
  readonly sourceVideoUrl = signal<string | null>(null);
  readonly outputAudioUrl = signal<string | null>(null);
  readonly outputFileName = signal<string>("");

  readonly sourceUrlInput = signal("");
  readonly safeEmbedUrl = signal<SafeResourceUrl | null>(null);
  readonly embedOriginalUrl = signal("");

  readonly selectedFormat = signal<ExportFormat>("mp3");
  readonly selectedQuality = signal<ExportQuality>("medium");
  readonly selectedChannels = signal<ChannelMode>("stereo");
  readonly selectedSampleRate = signal<SampleRateOption>(44100);

  readonly trimEnabled = signal(false);
  readonly trimStart = signal("00:00:00");
  readonly trimEnd = signal("");
  readonly trimStartSec = signal(0);
  readonly trimEndSec = signal(0);

  readonly videoDurationSec = signal<number>(0);
  readonly videoWidth = signal<number>(0);
  readonly videoHeight = signal<number>(0);

  readonly toast = signal<{ kind: ToastKind; msg: string } | null>(null);

  readonly sourceSizeText = computed(() =>
    this.formatBytes(this.sourceFile()?.size ?? 0)
  );

  readonly canExtract = computed(
    () => !!this.sourceVideoUrl() && !this.isBusy() && !this.safeEmbedUrl()
  );

  readonly formatLabel = computed(() =>
    this.selectedFormat().toUpperCase()
  );

  readonly estimatedOutputText = computed(() => {
    const duration = this.trimEnabled()
      ? Math.max(0, this.trimEndSec() - this.trimStartSec())
      : this.videoDurationSec();

    if (!duration || duration <= 0) return "—";

    if (this.selectedFormat() === "wav") {
      const channels = this.selectedChannels() === "mono" ? 1 : 2;
      const bytesPerSecond = this.selectedSampleRate() * channels * 2;
      return this.formatBytes(bytesPerSecond * duration);
    }

    const bitrate = this.getWebmBitrate();
    const bytesPerSecond = bitrate / 8;
    return this.formatBytes(bytesPerSecond * duration);
  });

  readonly trimRangeStyle = computed(() => {
    const duration = Math.max(1, this.videoDurationSec());
    const start = Math.max(0, Math.min(this.trimStartSec(), duration));
    const end = Math.max(
      start,
      Math.min(this.trimEndSec() || duration, duration)
    );
    const startPct = (start / duration) * 100;
    const endPct = (end / duration) * 100;

    return {
      left: `${startPct}%`,
      width: `${Math.max(0, endPct - startPct)}%`,
    };
  });

  readonly recommendedUploadInfo = computed(() => ({
    mobile: this.formatBytes(this.RECOMMENDED_MOBILE_BYTES),
    desktop: this.formatBytes(this.RECOMMENDED_DESKTOP_BYTES),
    hard: this.formatBytes(this.HARD_MAX_UPLOAD_BYTES),
  }));

  readonly blockedDomains = [
    "youtube.com",
    "www.youtube.com",
    "youtu.be",
    "facebook.com",
    "www.facebook.com",
    "instagram.com",
    "www.instagram.com",
    "tiktok.com",
    "www.tiktok.com",
    "twitter.com",
    "x.com",
  ];

  ngOnDestroy(): void {
    this.cleanupUrls();

    if (this.toastTimer) {
      clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
  }

  setMode(mode: InputMode): void {
    this.activeMode.set(mode);

    if (mode === "embed") {
      this.clearLoadedMediaOnly();
    } else {
      this.safeEmbedUrl.set(null);
      this.embedOriginalUrl.set("");
    }
  }

  triggerBrowse(): void {
    this.fileInput?.nativeElement.click();
  }

  async onFilePicked(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    if (!file) return;
    await this.loadFile(file);
  }

  async onDrop(event: DragEvent): Promise<void> {
    event.preventDefault();
    this.isDragging.set(false);

    const file = event.dataTransfer?.files?.[0] ?? null;
    if (!file) return;

    await this.loadFile(file);
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.isDragging.set(true);
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.isDragging.set(false);
  }

  async loadFile(file: File): Promise<void> {
    if (!file.type.startsWith("video/")) {
      this.pushToast("bad", "Please choose a valid video file.");
      return;
    }

    if (file.size > this.HARD_MAX_UPLOAD_BYTES) {
      this.pushToast(
        "bad",
        `This file is too large for browser extraction. Please keep uploads under ${this.formatBytes(this.HARD_MAX_UPLOAD_BYTES)}.`
      );
      return;
    }

    this.resetProgressModalState();
    this.setMode("upload");
    this.clearOutput();
    this.safeEmbedUrl.set(null);
    this.embedOriginalUrl.set("");

    if (this.lastVideoUrl) {
      URL.revokeObjectURL(this.lastVideoUrl);
      this.lastVideoUrl = null;
    }

    const objectUrl = URL.createObjectURL(file);
    this.lastVideoUrl = objectUrl;

    this.sourceFile.set(file);
    this.sourceVideoUrl.set(objectUrl);
    this.refreshOutputName();

    await this.readVideoMeta(objectUrl);

    const recommended = this.getRecommendedBytesForDevice();
    if (file.size > recommended) {
      this.pushToast(
        "warn",
        `Video loaded. Large files may be slower on this device. Best results are around ${this.formatBytes(recommended)} or less.`
      );
    } else {
      this.pushToast("ok", "Video loaded successfully.");
    }
  }

  async loadDirectUrl(): Promise<void> {
    const raw = this.sourceUrlInput().trim();
    if (!raw) {
      this.pushToast("warn", "Please paste a media file URL.");
      return;
    }

    let parsed: URL;
    try {
      parsed = new URL(raw);
    } catch {
      this.pushToast("bad", "Please enter a valid URL.");
      return;
    }

    const host = parsed.hostname.toLowerCase();
    if (this.blockedDomains.some((d) => host === d || host.endsWith(`.${d}`))) {
      this.pushToast(
        "bad",
        "This tool supports your own files and direct media file URLs only."
      );
      return;
    }

    if (!this.isDirectMediaUrl(raw)) {
      this.pushToast(
        "bad",
        "Please paste a direct media file URL ending in .mp4, .webm, .mov, .m4v, .mp3, .wav, or .ogg."
      );
      return;
    }

    this.resetProgressModalState();
    this.setMode("url");
    this.clearOutput();
    this.safeEmbedUrl.set(null);
    this.embedOriginalUrl.set("");
    this.sourceFile.set(null);

    if (this.lastVideoUrl) {
      URL.revokeObjectURL(this.lastVideoUrl);
      this.lastVideoUrl = null;
    }

    this.sourceVideoUrl.set(raw);
    this.refreshOutputName();

    try {
      await this.readVideoMeta(raw);
      this.pushToast(
        "ok",
        "Direct media URL loaded. Extraction works if the source allows browser access."
      );
    } catch {
      this.pushToast(
        "warn",
        "Preview may fail if the remote server blocks browser access or CORS."
      );
    }
  }

  loadEmbedPreview(): void {
    const raw = this.sourceUrlInput().trim();
    if (!raw) {
      this.pushToast("warn", "Please paste a YouTube URL.");
      return;
    }

    const ytId = this.extractYouTubeId(raw);
    if (!ytId) {
      this.pushToast("bad", "Please paste a valid YouTube URL.");
      return;
    }

    this.resetProgressModalState();
    this.setMode("embed");
    this.clearLoadedMediaOnly();

    const embed = `https://www.youtube.com/embed/${ytId}`;
    this.safeEmbedUrl.set(this.sanitizer.bypassSecurityTrustResourceUrl(embed));
    this.embedOriginalUrl.set(raw);

    this.pushToast(
      "ok",
      "Embed preview loaded. Audio extraction is not supported for embeds."
    );
  }

  onFormatChange(format: ExportFormat): void {
    this.selectedFormat.set(format);
    this.refreshOutputName();
  }

  onQualityChange(quality: ExportQuality): void {
    this.selectedQuality.set(quality);
  }

  onChannelsChange(mode: ChannelMode): void {
    this.selectedChannels.set(mode);
  }

  onSampleRateChange(rate: SampleRateOption): void {
    this.selectedSampleRate.set(rate);
  }

  async readVideoMeta(url: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const video = document.createElement("video");
      video.preload = "metadata";
      video.crossOrigin = "anonymous";
      video.src = url;

      video.onloadedmetadata = () => {
        const duration = Number.isFinite(video.duration) ? video.duration : 0;

        this.videoDurationSec.set(duration);
        this.videoWidth.set(video.videoWidth || 0);
        this.videoHeight.set(video.videoHeight || 0);

        this.trimStartSec.set(0);
        this.trimEndSec.set(Math.floor(duration));
        this.trimStart.set(this.formatTimeHms(0));
        this.trimEnd.set(
          duration > 0 ? this.formatTimeHms(Math.floor(duration)) : ""
        );

        resolve();
      };

      video.onerror = () => reject(new Error("Could not load video metadata."));
    });
  }

  onTrimStartInput(event: Event): void {
    const value = Number((event.target as HTMLInputElement).value || 0);
    const duration = Math.floor(this.videoDurationSec());
    const next = Math.max(0, Math.min(value, duration));
    const end = Math.max(next, this.trimEndSec());

    this.trimStartSec.set(next);
    this.trimEndSec.set(end);
    this.trimStart.set(this.formatTimeHms(next));
    this.trimEnd.set(this.formatTimeHms(end));
  }

  onTrimEndInput(event: Event): void {
    const value = Number((event.target as HTMLInputElement).value || 0);
    const duration = Math.floor(this.videoDurationSec());
    const next = Math.max(0, Math.min(value, duration));
    const start = Math.min(this.trimStartSec(), next);

    this.trimStartSec.set(start);
    this.trimEndSec.set(next);
    this.trimStart.set(this.formatTimeHms(start));
    this.trimEnd.set(this.formatTimeHms(next));
  }

  onTrimStartTextInput(value: string): void {
    this.trimStart.set(value);

    try {
      const sec = this.parseTimeToSeconds(value.trim());
      const duration = Math.floor(this.videoDurationSec());
      const next = Math.max(0, Math.min(sec, duration));
      const end = Math.max(next, this.trimEndSec());

      this.trimStartSec.set(next);
      this.trimEndSec.set(end);
      this.trimEnd.set(this.formatTimeHms(end));
    } catch {}
  }

  onTrimEndTextInput(value: string): void {
    this.trimEnd.set(value);

    try {
      const sec = this.parseTimeToSeconds(value.trim());
      const duration = Math.floor(this.videoDurationSec());
      const next = Math.max(0, Math.min(sec, duration));
      const start = Math.min(this.trimStartSec(), next);

      this.trimStartSec.set(start);
      this.trimEndSec.set(next);
      this.trimStart.set(this.formatTimeHms(start));
    } catch {}
  }

  async extractAudio(): Promise<void> {
    const sourceFile = this.sourceFile();
    const url = this.sourceVideoUrl();

    if (!sourceFile && !url) {
      this.pushToast(
        "warn",
        "Please upload a video or load a direct media URL first."
      );
      return;
    }

    const startedAt = performance.now();

    this.showProgressModal.set(true);
    this.modalState.set("progress");
    this.isBusy.set(true);
    this.progress.set(5);
    this.progressText.set("Preparing extraction...");

    let audioContext: AudioContext | null = null;

    try {
      this.progress.set(12);
      this.progressText.set("Loading source media...");

      let arrayBuffer: ArrayBuffer;

      if (sourceFile) {
        arrayBuffer = await sourceFile.arrayBuffer();
      } else {
        const res = await fetch(url!);
        if (!res.ok) {
          throw new Error("Could not fetch media source.");
        }
        arrayBuffer = await res.arrayBuffer();
      }

      this.progress.set(30);
      this.progressText.set("Decoding audio track...");

      audioContext = new AudioContext();
      const audioBuffer = await audioContext.decodeAudioData(arrayBuffer.slice(0));

      let startSec = 0;
      let endSec = audioBuffer.duration;

      if (this.trimEnabled()) {
        startSec = this.trimStartSec();
        endSec = this.trimEndSec() || Math.floor(audioBuffer.duration);

        if (endSec <= startSec) {
          throw new Error("Trim end time must be greater than start time.");
        }
      }

      this.progress.set(56);
      this.progressText.set("Preparing audio segment...");

      const processed = await this.renderProcessedAudioBuffer(
        audioBuffer,
        startSec,
        endSec
      );

      this.progress.set(78);
      this.progressText.set("Encoding output file...");

      let outputBlob: Blob;
      if (this.selectedFormat() === "wav") {
        outputBlob = this.audioBufferToWav(processed);
      } else if (this.selectedFormat() === "webm") {
        outputBlob = await this.audioBufferToWebm(processed);
      } else {
        outputBlob = await encodeAudio(processed, this.selectedFormat() as "mp3" | "m4a", this.getWebmBitrate());
      }

      if (this.lastAudioUrl) {
        URL.revokeObjectURL(this.lastAudioUrl);
      }

      this.lastAudioUrl = URL.createObjectURL(outputBlob);
      this.outputAudioUrl.set(this.lastAudioUrl);

      const baseName = this.sourceFile()
        ? this.getBaseName(this.sourceFile()!.name)
        : this.getUrlBaseName(url!);

      this.outputFileName.set(
        `${baseName}.${this.selectedFormat()}`
      );

      this.progress.set(100);
      this.progressText.set("Audio extraction complete.");

      await this.ensureMinimumProgressTime(startedAt);

      this.modalState.set("done");
      this.pushToast("ok", "Audio extracted successfully.");
    } catch (error: any) {
      console.error(error);

      this.progressText.set(
        error?.message ||
          "This media source could not be decoded by your browser. Remote URLs may fail if the host blocks access."
      );

      this.progress.set(Math.max(this.progress(), 100));
      await this.ensureMinimumProgressTime(startedAt);

      this.modalState.set("error");
      this.pushToast(
        "bad",
        error?.message ||
          "This media source could not be decoded by your browser. Remote URLs may fail if the host blocks access."
      );
    } finally {
      if (audioContext) {
        try {
          await audioContext.close();
        } catch {}
      }

      this.isBusy.set(false);
    }
  }

  downloadOutput(): void {
    const url = this.outputAudioUrl();
    if (!url) {
      this.pushToast("warn", "No extracted audio available yet.");
      return;
    }

    const a = document.createElement("a");
    a.href = url;
    a.download = this.outputFileName();
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  downloadOutputFromModal(): void {
    this.downloadOutput();
    setTimeout(() => this.closeProgressModal(), 150);
  }

  closeProgressModal(): void {
    if (this.isBusy()) return;
    this.showProgressModal.set(false);
  }

  onModalScrimClick(): void {
    if (!this.isBusy()) {
      this.closeProgressModal();
    }
  }

  resetAll(): void {
    this.sourceFile.set(null);
    this.sourceVideoUrl.set(null);
    this.videoDurationSec.set(0);
    this.videoWidth.set(0);
    this.videoHeight.set(0);
    this.trimEnabled.set(false);
    this.trimStart.set("00:00:00");
    this.trimEnd.set("");
    this.trimStartSec.set(0);
    this.trimEndSec.set(0);
    this.selectedFormat.set("mp3");
    this.selectedQuality.set("medium");
    this.selectedChannels.set("stereo");
    this.selectedSampleRate.set(44100);
    this.sourceUrlInput.set("");
    this.safeEmbedUrl.set(null);
    this.embedOriginalUrl.set("");
    this.clearOutput();
    this.resetProgressModalState();

    if (this.fileInput?.nativeElement) {
      this.fileInput.nativeElement.value = "";
    }

    if (this.lastVideoUrl) {
      URL.revokeObjectURL(this.lastVideoUrl);
      this.lastVideoUrl = null;
    }
  }

  private clearLoadedMediaOnly(): void {
    this.sourceFile.set(null);
    this.sourceVideoUrl.set(null);
    this.videoDurationSec.set(0);
    this.videoWidth.set(0);
    this.videoHeight.set(0);
    this.trimStartSec.set(0);
    this.trimEndSec.set(0);
    this.resetProgressModalState();

    if (this.fileInput?.nativeElement) {
      this.fileInput.nativeElement.value = "";
    }

    if (this.lastVideoUrl) {
      URL.revokeObjectURL(this.lastVideoUrl);
      this.lastVideoUrl = null;
    }

    this.clearOutput();
  }

  clearOutput(): void {
    this.outputAudioUrl.set(null);

    if (this.lastAudioUrl) {
      URL.revokeObjectURL(this.lastAudioUrl);
      this.lastAudioUrl = null;
    }

    this.refreshOutputName();
  }

  closeToast(): void {
    this.toast.set(null);

    if (this.toastTimer) {
      clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
  }

  formatDuration(totalSec: number): string {
    if (!Number.isFinite(totalSec) || totalSec <= 0) return "—";

    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = Math.floor(totalSec % 60);

    return hrs > 0
      ? `${this.pad(hrs)}:${this.pad(mins)}:${this.pad(secs)}`
      : `${this.pad(mins)}:${this.pad(secs)}`;
  }

  formatBytes(bytes: number): string {
    if (!bytes) return "0 B";

    const units = ["B", "KB", "MB", "GB"];
    let value = bytes;
    let index = 0;

    while (value >= 1024 && index < units.length - 1) {
      value /= 1024;
      index++;
    }

    return `${value.toFixed(value >= 100 || index === 0 ? 0 : 1)} ${units[index]}`;
  }

  private getWebmBitrate(): number {
    switch (this.selectedQuality()) {
      case "low":
        return 64000;
      case "medium":
        return 128000;
      case "high":
        return 192000;
      default:
        return 128000;
    }
  }

  private async renderProcessedAudioBuffer(
    source: AudioBuffer,
    startSec: number,
    endSec: number
  ): Promise<AudioBuffer> {
    const channels =
      this.selectedChannels() === "mono"
        ? 1
        : Math.min(2, source.numberOfChannels);

    const sampleRate = this.selectedSampleRate();

    const srcStart = Math.max(0, Math.floor(startSec * source.sampleRate));
    const srcEnd = Math.min(source.length, Math.floor(endSec * source.sampleRate));
    const srcFrames = Math.max(1, srcEnd - srcStart);
    const targetFrames = Math.max(
      1,
      Math.floor((srcFrames / source.sampleRate) * sampleRate)
    );

    const offline = new OfflineAudioContext(channels, targetFrames, sampleRate);
    const bufferSource = offline.createBufferSource();

    const sliced = new AudioBuffer({
      length: srcFrames,
      numberOfChannels: source.numberOfChannels,
      sampleRate: source.sampleRate,
    });

    for (let ch = 0; ch < source.numberOfChannels; ch++) {
      sliced
        .getChannelData(ch)
        .set(source.getChannelData(ch).subarray(srcStart, srcEnd));
    }

    bufferSource.buffer = sliced;
    bufferSource.connect(offline.destination);
    bufferSource.start(0);

    return await offline.startRendering();
  }

  private audioBufferToWav(buffer: AudioBuffer): Blob {
    const numberOfChannels = buffer.numberOfChannels;
    const sampleRate = buffer.sampleRate;
    const bitDepth = 16;
    const bytesPerSample = bitDepth / 8;
    const blockAlign = numberOfChannels * bytesPerSample;
    const dataLength = buffer.length * blockAlign;
    const bufferLength = 44 + dataLength;

    const arrayBuffer = new ArrayBuffer(bufferLength);
    const view = new DataView(arrayBuffer);

    this.writeString(view, 0, "RIFF");
    view.setUint32(4, 36 + dataLength, true);
    this.writeString(view, 8, "WAVE");
    this.writeString(view, 12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, numberOfChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * blockAlign, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, bitDepth, true);
    this.writeString(view, 36, "data");
    view.setUint32(40, dataLength, true);

    let offset = 44;
    const channels: Float32Array[] = [];

    for (let ch = 0; ch < numberOfChannels; ch++) {
      channels.push(buffer.getChannelData(ch));
    }

    for (let i = 0; i < buffer.length; i++) {
      for (let ch = 0; ch < numberOfChannels; ch++) {
        let sample = channels[ch][i];
        sample = Math.max(-1, Math.min(1, sample));
        const intSample = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
        view.setInt16(offset, intSample, true);
        offset += 2;
      }
    }

    return new Blob([view], { type: "audio/wav" });
  }

  private async audioBufferToWebm(buffer: AudioBuffer): Promise<Blob> {
    const ctx = new AudioContext({ sampleRate: buffer.sampleRate });
    const destination = new MediaStreamAudioDestinationNode(ctx);
    const source = ctx.createBufferSource();

    source.buffer = buffer;
    source.connect(destination);

    const mimeTypes = ["audio/webm;codecs=opus", "audio/webm"];
    const mimeType = mimeTypes.find((m) => MediaRecorder.isTypeSupported(m));

    if (!mimeType) {
      await ctx.close();
      throw new Error("WEBM export is not supported in this browser.");
    }

    const recorder = new MediaRecorder(destination.stream, {
      mimeType,
      audioBitsPerSecond: this.getWebmBitrate(),
    });

    const chunks: BlobPart[] = [];

    const blob = await new Promise<Blob>((resolve, reject) => {
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      recorder.onerror = () => reject(new Error("Failed to encode WEBM audio."));
      recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));

      recorder.start();
      source.start(0);

      const durationMs = Math.ceil((buffer.duration + 0.15) * 1000);
      setTimeout(() => {
        try {
          recorder.stop();
        } catch {}
      }, durationMs);
    });

    await ctx.close();
    return blob;
  }

  private writeString(view: DataView, offset: number, text: string): void {
    for (let i = 0; i < text.length; i++) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  }

  private parseTimeToSeconds(input: string): number {
    if (!input) return 0;

    const parts = input.split(":").map((p) => Number(p.trim()));

    if (parts.some((n) => Number.isNaN(n) || n < 0)) {
      throw new Error("Invalid time format. Use HH:MM:SS or MM:SS.");
    }

    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 1) return parts[0];

    throw new Error("Invalid time format.");
  }

  private formatTimeHms(totalSec: number): string {
    const sec = Math.max(0, Math.floor(totalSec));
    const hrs = Math.floor(sec / 3600);
    const mins = Math.floor((sec % 3600) / 60);
    const secs = Math.floor(sec % 60);
    return `${this.pad(hrs)}:${this.pad(mins)}:${this.pad(secs)}`;
  }

  private isDirectMediaUrl(url: string): boolean {
    return /^https?:\/\/.+\.(mp4|webm|mov|m4v|mp3|wav|ogg)(\?.*)?$/i.test(url);
  }

  private extractYouTubeId(url: string): string | null {
    try {
      const u = new URL(url);

      if (u.hostname.includes("youtu.be")) {
        return u.pathname.replace("/", "") || null;
      }

      if (u.hostname.includes("youtube.com")) {
        if (u.pathname === "/watch") {
          return u.searchParams.get("v");
        }

        const match = u.pathname.match(/\/embed\/([^/?]+)/);
        if (match) return match[1];
      }

      return null;
    } catch {
      return null;
    }
  }

  private getRecommendedBytesForDevice(): number {
    if (typeof window !== "undefined" && window.innerWidth <= 768) {
      return this.RECOMMENDED_MOBILE_BYTES;
    }
    return this.RECOMMENDED_DESKTOP_BYTES;
  }

  private async ensureMinimumProgressTime(startedAt: number): Promise<void> {
    const elapsed = performance.now() - startedAt;
    const remaining = this.MIN_MODAL_MS - elapsed;

    if (remaining > 0) {
      await this.sleep(remaining);
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  private refreshOutputName(): void {
    const ext = this.selectedFormat();

    if (this.sourceFile()) {
      this.outputFileName.set(`${this.getBaseName(this.sourceFile()!.name)}.${ext}`);
    } else if (this.sourceVideoUrl()) {
      this.outputFileName.set(`${this.getUrlBaseName(this.sourceVideoUrl()!)}.${ext}`);
    } else {
      this.outputFileName.set("");
    }
  }

  private resetProgressModalState(): void {
    this.showProgressModal.set(false);
    this.modalState.set("progress");
    this.progress.set(0);
    this.progressText.set("Preparing...");
  }

  private cleanupUrls(): void {
    if (this.lastVideoUrl) {
      URL.revokeObjectURL(this.lastVideoUrl);
      this.lastVideoUrl = null;
    }

    if (this.lastAudioUrl) {
      URL.revokeObjectURL(this.lastAudioUrl);
      this.lastAudioUrl = null;
    }
  }

  private pushToast(kind: ToastKind, msg: string): void {
    this.toast.set({ kind, msg });

    if (this.toastTimer) {
      clearTimeout(this.toastTimer);
    }

    this.toastTimer = setTimeout(() => {
      if (this.toast()?.msg === msg) {
        this.toast.set(null);
      }
      this.toastTimer = null;
    }, 3200);
  }

  private getBaseName(fileName: string): string {
    const i = fileName.lastIndexOf(".");
    return i > 0 ? fileName.slice(0, i) : fileName;
  }

  private getUrlBaseName(url: string): string {
    try {
      const u = new URL(url);
      const last = u.pathname.split("/").pop() || "audio-extract";
      return this.getBaseName(last);
    } catch {
      return "audio-extract";
    }
  }

  private pad(v: number): string {
    return String(v).padStart(2, "0");
  }
}