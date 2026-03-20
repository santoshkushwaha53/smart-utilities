import { CommonModule } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
} from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterModule } from "@angular/router";
import { FFmpeg } from "@ffmpeg/ffmpeg";
import { fetchFile, toBlobURL } from "@ffmpeg/util";

type OutputFormat = "mp4" | "webm" | "gif";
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
  private ffmpeg: FFmpeg | null = null;
  private ffmpegLoaded = false;
  private ffmpegHooksAttached = false;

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

  get isGifOutput(): boolean {
    return this.outputFormat === "gif";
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
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.dragActive = false;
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
  }

  resetAll(): void {
    this.file = null;
    this.inputWidth = 0;
    this.inputHeight = 0;
    this.inputDurationSec = 0;
    this.trimStart = 0;
    this.trimEnd = 0;
    this.progress = 0;
    this.outputFileName = "";
    this.outputSize = "";
    this.outputMime = "";
    this.revokeInputUrl();
    this.revokeOutputUrl();
    this.statusType = "info";
    this.statusText = "Upload a video to start converting locally in your browser.";
  }

  async convertVideo(): Promise<void> {
    if (!this.file || this.busy) return;

    if (this.trimEnd > 0 && this.trimEnd <= this.trimStart) {
      this.statusType = "error";
      this.statusText = "Trim end must be greater than trim start.";
      return;
    }

    this.busy = true;
    this.progress = 0;
    this.revokeOutputUrl();

    try {
      await this.ensureEngine();

      const ffmpeg = this.ffmpeg!;
      const inputExt = this.getSafeExtension(this.file.name);
      const inputName = `input${inputExt}`;
      const outputName = `smartutilitiesai-converted-${Date.now()}.${this.outputFormat}`;

      this.statusType = "info";
      this.statusText = "Preparing video for conversion...";

      await ffmpeg.writeFile(inputName, await fetchFile(this.file));

      const args = this.buildFfmpegArgs(inputName, outputName);

      this.statusText = "Converting video locally...";
      await ffmpeg.exec(args);

      const data = await ffmpeg.readFile(outputName);
      const bytes = data instanceof Uint8Array ? data : new Uint8Array();

      const mime = this.getMimeByFormat(this.outputFormat);
      const blob = new Blob([bytes], { type: mime });

      this.outputObjectUrl = URL.createObjectURL(blob);
      this.outputFileName = outputName;
      this.outputSize = this.formatBytes(blob.size);
      this.outputMime = mime;

      this.progress = 100;
      this.statusType = "ok";
      this.statusText = "Conversion complete. Your file is ready to download.";

      try {
        await ffmpeg.deleteFile(inputName);
      } catch {}
      try {
        await ffmpeg.deleteFile(outputName);
      } catch {}
    } catch (error) {
      console.error(error);
      this.statusType = "error";
      this.statusText =
        "Conversion failed. Try a smaller file, shorter clip, or switch format/quality.";
    } finally {
      this.busy = false;
    }
  }

  downloadOutput(): void {
    if (!this.outputObjectUrl || !this.outputFileName) return;

    const a = document.createElement("a");
    a.href = this.outputObjectUrl;
    a.download = this.outputFileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async preloadEngine(): Promise<void> {
    if (this.engineReady || this.busy) return;
    try {
      await this.ensureEngine();
      this.statusType = "ok";
      this.statusText = "Converter engine loaded. You can now process videos faster.";
    } catch (error) {
      console.error(error);
      this.statusType = "error";
      this.statusText = "Could not load the browser converter engine.";
    }
  }

  ngOnDestroy(): void {
    this.revokeInputUrl();
    this.revokeOutputUrl();
    try {
      this.ffmpeg?.terminate();
    } catch {}
  }

  private useFile(file: File): void {
    if (!file.type.startsWith("video/") && !this.looksLikeVideo(file.name)) {
      this.statusType = "error";
      this.statusText = "Please choose a valid video file.";
      return;
    }

    this.file = file;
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
  }

  private async ensureEngine(): Promise<void> {
    if (this.ffmpegLoaded && this.ffmpeg) {
      this.engineReady = true;
      return;
    }

    if (!this.ffmpeg) {
      this.ffmpeg = new FFmpeg();
    }

    if (!this.ffmpegHooksAttached) {
      this.ffmpeg.on("progress", ({ progress }) => {
        this.progress = Math.max(1, Math.min(99, Math.round(progress * 100)));
      });

      this.ffmpeg.on("log", ({ message }) => {
        if (message?.toLowerCase().includes("error")) {
          console.log("FFmpeg:", message);
        }
      });

      this.ffmpegHooksAttached = true;
    }

    const baseURL = "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd";

    await this.ffmpeg.load({
      coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, "text/javascript"),
      wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, "application/wasm"),
      workerURL: await toBlobURL(`${baseURL}/ffmpeg-core.worker.js`, "text/javascript"),
    });

    this.ffmpegLoaded = true;
    this.engineReady = true;
  }

  private buildFfmpegArgs(inputName: string, outputName: string): string[] {
    const args: string[] = [];

    if (this.trimStart > 0) {
      args.push("-ss", String(this.trimStart));
    }

    args.push("-i", inputName);

    if (this.trimEnd > 0 && this.trimEnd > this.trimStart) {
      const duration = this.trimEnd - this.trimStart;
      args.push("-t", String(duration));
    }

    const vfParts: string[] = [];

    if (this.outputFormat === "gif") {
      vfParts.push(`fps=${this.fps || 12}`);
    }

    if (this.resolution !== "original") {
      vfParts.push(`scale=-2:${this.resolution}`);
    }

    if (vfParts.length) {
      args.push("-vf", vfParts.join(","));
    }

    if (this.outputFormat === "gif" || this.muteAudio) {
      args.push("-an");
    }

    switch (this.outputFormat) {
      case "mp4":
        args.push(
          "-c:v",
          "libx264",
          "-preset",
          this.quality === "high" ? "slow" : this.quality === "low" ? "veryfast" : "medium",
          "-crf",
          this.quality === "high" ? "21" : this.quality === "low" ? "32" : "27",
          "-pix_fmt",
          "yuv420p",
          "-movflags",
          "+faststart"
        );
        if (!this.muteAudio) {
          args.push("-c:a", "aac", "-b:a", "128k");
        }
        break;

      case "webm":
        args.push(
          "-c:v",
          "libvpx-vp9",
          "-b:v",
          "0",
          "-crf",
          this.quality === "high" ? "28" : this.quality === "low" ? "42" : "34"
        );
        if (!this.muteAudio) {
          args.push("-c:a", "libopus", "-b:a", "96k");
        }
        break;

      case "gif":
        args.push("-loop", "0");
        break;
    }

    args.push(outputName);
    return args;
  }

  private getSafeExtension(fileName: string): string {
    const idx = fileName.lastIndexOf(".");
    if (idx < 0) return ".mp4";
    return fileName.slice(idx).toLowerCase();
  }

  private suggestOutputFormat(fileName: string): OutputFormat {
    const ext = this.getSafeExtension(fileName);
    if (ext === ".webm") return "mp4";
    if (ext === ".gif") return "mp4";
    return "webm";
  }

  private getMimeByFormat(format: OutputFormat): string {
    switch (format) {
      case "mp4":
        return "video/mp4";
      case "webm":
        return "video/webm";
      case "gif":
        return "image/gif";
      default:
        return "application/octet-stream";
    }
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