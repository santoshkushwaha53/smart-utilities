import { CommonModule } from "@angular/common";
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnDestroy,
  inject,
} from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterModule } from "@angular/router";
import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  Conversion,
  Input,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
  QUALITY_LOW,
  QUALITY_MEDIUM,
  WebMOutputFormat,
} from "mediabunny";
import { ensureAacEncoder } from "../../../../services/media/media-encode";

type OutputFormat = "mp4" | "webm";
type QualityMode = "low" | "balanced" | "high";
type ResolutionMode = "original" | "1080" | "720" | "480";
type StatusType = "idle" | "info" | "ok" | "error";

@Component({
  standalone: true,
  selector: "app-video-converter-page",
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: "./video-converter.page.html",
  styleUrls: ["./video-converter.page.scss"],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VideoConverterPage implements OnDestroy {
  private readonly cdr = inject(ChangeDetectorRef);
  private activeConversion: Conversion | null = null;

  file: File | null = null;
  inputObjectUrl = "";
  outputObjectUrl = "";

  inputWidth = 0;
  inputHeight = 0;
  inputDurationSec = 0;

  dragActive = false;
  engineReady = false;
  busy = false;
  progress = 0;
  showConvertModal = false;

  outputFormat: OutputFormat = "mp4";
  quality: QualityMode = "balanced";
  resolution: ResolutionMode = "original";
  fps = 30;
  trimStart = 0;
  trimEnd = 0;
  muteAudio = false;

  outputFileName = "";
  outputSize = "";
  outputMime = "";

  statusText = "Upload a video to start converting locally in your browser.";
  statusType: StatusType = "info";

  readonly acceptedTypes =
    "video/*,.mp4,.mov,.m4v,.webm,.mkv,.avi,.wmv,.flv,.mpeg,.mpg";

  get hasInput(): boolean {
    return !!this.file;
  }

  get hasOutput(): boolean {
    return !!this.outputObjectUrl;
  }

  get inputName(): string {
    return this.file?.name ?? "";
  }

  get inputSize(): string {
    return this.file ? this.formatBytes(this.file.size) : "—";
  }

  get inputDurationLabel(): string {
    return this.inputDurationSec ? this.formatDuration(this.inputDurationSec) : "—";
  }

  get inputResolutionLabel(): string {
    return this.inputWidth && this.inputHeight
      ? `${this.inputWidth} × ${this.inputHeight}`
      : "—";
  }

  get canConvert(): boolean {
    return !!this.file && !this.busy;
  }

  get modalReady(): boolean {
    return this.showConvertModal && !this.busy && this.hasOutput && this.statusType === "ok";
  }

  get modalError(): boolean {
    return this.showConvertModal && !this.busy && this.statusType === "error";
  }

  async onFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const picked = input.files?.[0] ?? null;
    if (!picked) return;
    this.useFile(picked);
    input.value = "";
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragActive = true;
    this.cdr.markForCheck();
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.dragActive = false;
    this.cdr.markForCheck();
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragActive = false;

    const dropped = event.dataTransfer?.files?.[0] ?? null;
    if (!dropped) return;
    this.useFile(dropped);
  }

  onVideoMetaLoaded(event: Event): void {
    const video = event.target as HTMLVideoElement;
    this.inputWidth = video.videoWidth || 0;
    this.inputHeight = video.videoHeight || 0;
    this.inputDurationSec = Number.isFinite(video.duration) ? video.duration : 0;

    if (this.trimEnd <= 0 && this.inputDurationSec > 0) {
      this.trimEnd = Math.floor(this.inputDurationSec);
    }

    this.cdr.markForCheck();
  }

  resetAll(): void {
    this.file = null;
    this.inputWidth = 0;
    this.inputHeight = 0;
    this.inputDurationSec = 0;
    this.trimStart = 0;
    this.trimEnd = 0;
    this.progress = 0;
    this.showConvertModal = false;
    this.outputFileName = "";
    this.outputSize = "";
    this.outputMime = "";
    this.engineReady = false;
    this.revokeInputUrl();
    this.revokeOutputUrl();
    this.statusType = "info";
    this.statusText = "Upload a video to start converting locally in your browser.";
    this.cdr.markForCheck();
  }

  async convertVideo(): Promise<void> {
    if (!this.file || this.busy) return;

    if (this.trimEnd > 0 && this.trimEnd <= this.trimStart) {
      this.statusType = "error";
      this.statusText = "Trim end must be greater than trim start.";
      this.showConvertModal = true;
      this.cdr.markForCheck();
      return;
    }

    this.busy = true;
    this.progress = 1;
    this.showConvertModal = true;
    this.revokeOutputUrl();
    this.statusType = "info";
    this.statusText = "Preparing fast browser conversion...";
    this.cdr.markForCheck();

    let input: Input | null = null;

    try {
      await this.ensureEngine();

      input = new Input({
        formats: ALL_FORMATS,
        source: new BlobSource(this.file),
      });

      const output = new Output({
        format: this.createOutputFormat(),
        target: new BufferTarget(),
      });

      output.target.onwrite = (_start, end) => {
        if (!this.busy) return;
        this.outputSize = this.formatBytes(end);
        this.cdr.markForCheck();
      };

      if (this.outputFormat === "mp4") await ensureAacEncoder();

      const conversion = await Conversion.init({
        input,
        output,
        trim: this.getTrimOptions(),
        video: (track) => {
          const resize = this.getResizeOptions(track.displayWidth, track.displayHeight);
          const shouldSetBitrate = this.shouldControlOutputBitrate();

          return {
            discard: track.number > 1,
            // Without a codec the source stream is only copied, so a WebM became
            // an "MP4" phones and Instagram cannot play.
            codec: this.outputFormat === "mp4" ? "avc" : undefined,
            width: resize.width,
            height: resize.height,
            frameRate: this.fps !== 30 ? this.fps : undefined,
            bitrate: shouldSetBitrate ? this.getVideoBitrateQuality() : undefined,
          };
        },
        audio: (track) => ({
          discard: this.muteAudio || track.number > 1,
          codec: this.outputFormat === "mp4" ? "aac" : undefined,
          bitrate: !this.muteAudio && this.shouldControlOutputBitrate()
            ? this.getAudioBitrateQuality()
            : undefined,
        }),
        tags: {},
      });

      this.activeConversion = conversion;

      if (!conversion.isValid) {
        throw new Error(
          "This browser cannot encode the selected output for this file. Try MP4, WEBM, or a smaller clip."
        );
      }

      conversion.onProgress = (progressValue: number) => {
        const safePercent = Math.max(1, Math.min(99, Math.round(progressValue * 100)));
        this.progress = safePercent;
        this.statusText = `Converting locally... ${safePercent}%`;
        this.cdr.markForCheck();
      };

      this.statusText = "Converting video locally with Mediabunny...";
      this.cdr.markForCheck();

      await conversion.execute();

      const buffer = output.target.buffer;
      if (!buffer) {
        throw new Error("The converter finished without producing an output file.");
      }

      const blob = new Blob([buffer], { type: output.format.mimeType || this.getMimeByFormat() });
      const extension = output.format.fileExtension || `.${this.outputFormat}`;

      this.outputObjectUrl = URL.createObjectURL(blob);
      this.outputFileName = this.buildOutputName(this.file.name, extension);
      this.outputSize = this.formatBytes(blob.size);
      this.outputMime = output.format.mimeType || this.getMimeByFormat();
      this.progress = 100;
      this.statusType = "ok";
      this.statusText = "Conversion complete. Your file is ready to download.";
    } catch (error) {
      console.error(error);
      this.progress = 0;
      this.statusType = "error";
      this.statusText =
        error instanceof Error && error.message
          ? error.message
          : "Conversion failed. Try MP4 or WEBM, shorten the trim range, or use a smaller file.";
    } finally {
      this.busy = false;
      this.activeConversion = null;
      input?.dispose();
      this.cdr.markForCheck();
    }
  }

  async cancelConversion(): Promise<void> {
    if (!this.activeConversion) return;

    try {
      await this.activeConversion.cancel();
      this.statusType = "info";
      this.statusText = "Conversion canceled.";
      this.progress = 0;
      this.showConvertModal = false;
    } catch (error) {
      console.error(error);
      this.statusType = "error";
      this.statusText = "Could not cancel the active conversion cleanly.";
    } finally {
      this.busy = false;
      this.activeConversion = null;
      this.cdr.markForCheck();
    }
  }

  closeConvertModal(): void {
    if (this.busy) return;
    this.showConvertModal = false;
    this.cdr.markForCheck();
  }

  downloadOutput(closeAfter = true): void {
    if (!this.outputObjectUrl || !this.outputFileName) return;

    const a = document.createElement("a");
    a.href = this.outputObjectUrl;
    a.download = this.outputFileName;
    document.body.appendChild(a);
    a.click();
    a.remove();

    if (closeAfter) {
      this.showConvertModal = false;
      this.cdr.markForCheck();
    }
  }

  async preloadEngine(): Promise<void> {
    if (this.busy) return;

    try {
      await this.ensureEngine();
      this.statusType = "ok";
      this.statusText = "Browser media engine is ready. MP4 and WEBM conversion can start.";
    } catch (error) {
      console.error(error);
      this.statusType = "error";
      this.statusText =
        error instanceof Error
          ? error.message
          : "This browser does not support the local media conversion pipeline.";
    }

    this.cdr.markForCheck();
  }

  ngOnDestroy(): void {
    this.revokeInputUrl();
    this.revokeOutputUrl();
    if (this.activeConversion) {
      void this.activeConversion.cancel().catch(() => undefined);
    }
  }

  private useFile(file: File): void {
    if (!file.type.startsWith("video/") && !this.looksLikeVideo(file.name)) {
      this.statusType = "error";
      this.statusText = "Please choose a valid video file.";
      this.cdr.markForCheck();
      return;
    }

    this.file = file;
    this.showConvertModal = false;
    this.revokeInputUrl();
    this.revokeOutputUrl();

    this.inputObjectUrl = URL.createObjectURL(file);
    this.outputFileName = "";
    this.outputSize = "";
    this.outputMime = "";
    this.progress = 0;
    this.inputWidth = 0;
    this.inputHeight = 0;
    this.inputDurationSec = 0;
    this.trimStart = 0;
    this.trimEnd = 0;

    this.outputFormat = this.suggestOutputFormat(file.name);
    this.statusType = "info";
    this.statusText = "Video loaded. Adjust settings and start conversion.";
    this.cdr.markForCheck();
  }

  private async ensureEngine(): Promise<void> {
    if (this.engineReady) return;

    const hasVideoEncoder = typeof window !== "undefined" && "VideoEncoder" in window;
    const hasVideoDecoder = typeof window !== "undefined" && "VideoDecoder" in window;

    if (!hasVideoEncoder || !hasVideoDecoder) {
      throw new Error(
        "Your current browser does not expose the WebCodecs features needed for this fast local converter. Use recent Chrome or Edge locally."
      );
    }

    this.engineReady = true;
    this.cdr.markForCheck();
  }

  private createOutputFormat(): Mp4OutputFormat | WebMOutputFormat {
    if (this.outputFormat === "webm") {
      return new WebMOutputFormat();
    }

    return new Mp4OutputFormat({
      fastStart: false,
    });
  }

  private getTrimOptions(): { start: number; end: number } | undefined {
    if (this.trimEnd > 0 && this.trimEnd > this.trimStart) {
      return {
        start: this.trimStart,
        end: this.trimEnd,
      };
    }

    return undefined;
  }

  private getResizeOptions(sourceWidth: number, sourceHeight: number): {
    width?: number;
    height?: number;
  } {
    const target = this.getTargetResolution();
    if (!target || !sourceWidth || !sourceHeight) return {};

    if (sourceWidth >= sourceHeight) {
      return { height: target };
    }

    return { width: target };
  }

  private getTargetResolution(): number | null {
    switch (this.resolution) {
      case "1080":
        return 1080;
      case "720":
        return 720;
      case "480":
        return 480;
      default:
        return null;
    }
  }

  private shouldControlOutputBitrate(): boolean {
    if (!this.file) return false;

    const hasTrim = this.trimStart > 0 || (this.trimEnd > 0 && this.trimEnd < this.inputDurationSec);
    const inputContainer = this.detectFormatFromName(this.file.name);

    return (
      this.quality !== "balanced" ||
      this.resolution !== "original" ||
      this.fps !== 30 ||
      this.muteAudio ||
      hasTrim ||
      inputContainer !== this.outputFormat
    );
  }

  private getVideoBitrateQuality() {
    switch (this.quality) {
      case "low":
        return QUALITY_LOW;
      case "high":
        return QUALITY_HIGH;
      default:
        return QUALITY_MEDIUM;
    }
  }

  private getAudioBitrateQuality() {
    switch (this.quality) {
      case "low":
        return QUALITY_LOW;
      case "high":
        return QUALITY_HIGH;
      default:
        return QUALITY_MEDIUM;
    }
  }

  private buildOutputName(originalName: string, extension: string): string {
    const ext = extension.startsWith(".") ? extension : `.${extension}`;
    const base = originalName.replace(/\.[^.]+$/, "") || "smartutilitiesai-video";
    return `${base}-converted${ext}`;
  }

  private suggestOutputFormat(fileName: string): OutputFormat {
    const detected = this.detectFormatFromName(fileName);
    if (detected === "webm") return "mp4";
    return "webm";
  }

  private detectFormatFromName(fileName: string): OutputFormat | "unknown" {
    const ext = this.getSafeExtension(fileName);
    if (ext === ".webm") return "webm";
    if ([".mp4", ".m4v", ".mov"].includes(ext)) return "mp4";
    return "unknown";
  }

  private getSafeExtension(fileName: string): string {
    const idx = fileName.lastIndexOf(".");
    if (idx < 0) return ".mp4";
    return fileName.slice(idx).toLowerCase();
  }

  private getMimeByFormat(): string {
    return this.outputFormat === "webm" ? "video/webm" : "video/mp4";
  }

  private looksLikeVideo(name: string): boolean {
    return /\.(mp4|mov|m4v|webm|mkv|avi|wmv|flv|mpeg|mpg)$/i.test(name);
  }

  private revokeInputUrl(): void {
    if (this.inputObjectUrl) {
      URL.revokeObjectURL(this.inputObjectUrl);
      this.inputObjectUrl = "";
    }
  }

  private revokeOutputUrl(): void {
    if (this.outputObjectUrl) {
      URL.revokeObjectURL(this.outputObjectUrl);
      this.outputObjectUrl = "";
    }
  }

  private formatBytes(bytes: number): string {
    if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
    const sizes = ["B", "KB", "MB", "GB"];
    const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), sizes.length - 1);
    const value = bytes / Math.pow(1024, index);
    return `${value.toFixed(value >= 100 || index === 0 ? 0 : 1)} ${sizes[index]}`;
  }

  private formatDuration(totalSeconds: number): string {
    const sec = Math.max(0, Math.floor(totalSeconds));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;

    if (h > 0) {
      return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
    }
    return `${m}:${String(s).padStart(2, "0")}`;
  }
}
