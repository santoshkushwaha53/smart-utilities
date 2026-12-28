import { CommonModule } from "@angular/common";
import { Component, ElementRef, OnDestroy, ViewChild } from "@angular/core";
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
  WebMOutputFormat,
} from "mediabunny";
import { ensureAacEncoder } from "../../../../services/media/media-encode";

type Mode = "trim" | "splitParts" | "splitEvery";
type ExportFormat = "mp4" | "webm";
type StatusType = "ok" | "warn" | "bad" | "info";

type OutputItem = {
  name: string;
  url: string;
  blob: Blob;
  size: number;
  duration: number;
  mimeType: string;
  format: ExportFormat;
};

@Component({
  standalone: true,
  selector: "app-video-trim-split-page",
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: "./video-trim-split.page.html",
  styleUrls: ["./video-trim-split.page.scss"],
})
export class VideoTrimSplitPage implements OnDestroy {
  @ViewChild("fileInput") fileInput?: ElementRef<HTMLInputElement>;
  @ViewChild("player") playerRef?: ElementRef<HTMLVideoElement>;

  mode: Mode = "trim";
  exportFormat: ExportFormat = "mp4";

  selectedFile: File | null = null;
  inputObjectUrl = "";
  isDragOver = false;

  videoDuration = 0;
  videoWidth = 0;
  videoHeight = 0;
  hasAudio = false;

  trimStart = 0;
  trimEnd = 0;

  splitParts = 3;
  splitEverySeconds = 30;

  outputs: OutputItem[] = [];

  processing = false;
  progress = 0;
  processingText = "";
  currentFileSize = 0;

  statusMessage = "";
  statusType: StatusType = "info";

  private activeConversion: Conversion | null = null;
  private cancelRequested = false;
  private totalJobs = 1;
  private currentJobIndex = 0;

  get hasFile(): boolean {
    return !!this.selectedFile;
  }

  get canTrim(): boolean {
    const start = this.toNum(this.trimStart);
    const end = this.toNum(this.trimEnd);
    return !!this.selectedFile && this.videoDuration > 0 && end > start;
  }

  get canProcess(): boolean {
    if (!this.selectedFile || this.processing) return false;
    if (this.mode === "trim") return this.canTrim;
    return this.videoDuration > 0;
  }

  get expectedSegments(): number {
    if (!this.videoDuration) return 0;

    if (this.mode === "splitParts") {
      return Math.max(2, Math.floor(this.toNum(this.splitParts)));
    }

    const every = Math.max(1, Math.floor(this.toNum(this.splitEverySeconds)));
    return Math.max(1, Math.ceil(this.videoDuration / every));
  }

  get outputFormatLabel(): string {
    return this.exportFormat.toUpperCase();
  }

  get outputFormatDescription(): string {
    return this.exportFormat === "mp4"
      ? "Best for sharing, uploads and wide compatibility"
      : "Great fallback when MP4 encoding is not available in this browser";
  }

  openPicker(): void {
    this.fileInput?.nativeElement.click();
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    if (file) {
      void this.loadFile(file);
    }
    input.value = "";
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.isDragOver = true;
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.isDragOver = false;
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.isDragOver = false;
    const file = event.dataTransfer?.files?.[0] ?? null;
    if (file) {
      void this.loadFile(file);
    }
  }

  async loadFile(file: File): Promise<void> {
    if (!file.type.startsWith("video/")) {
      this.showStatus("Please choose a valid video file.", "warn");
      return;
    }

    this.resetOutputsOnly();

    if (this.inputObjectUrl) {
      URL.revokeObjectURL(this.inputObjectUrl);
    }

    this.selectedFile = file;
    this.inputObjectUrl = URL.createObjectURL(file);

    this.videoDuration = 0;
    this.videoWidth = 0;
    this.videoHeight = 0;
    this.hasAudio = false;
    this.trimStart = 0;
    this.trimEnd = 0;

    this.showStatus("Reading video details…", "info");

    try {
      const input = this.createInput(file);

      try {
        const duration = await input.computeDuration();
        const videoTrack = await input.getPrimaryVideoTrack();
        const audioTrack = await input.getPrimaryAudioTrack();

        this.videoDuration = Number.isFinite(duration) ? duration : 0;
        this.videoWidth = videoTrack?.displayWidth || 0;
        this.videoHeight = videoTrack?.displayHeight || 0;
        this.hasAudio = !!audioTrack;
        this.trimStart = 0;
        this.trimEnd = this.videoDuration || 0;

        this.showStatus("Video loaded. Choose trim or split mode.", "ok");
      } finally {
        input.dispose();
      }
    } catch (error) {
      console.error(error);
      this.showStatus("Could not read this video. Please try MP4, MOV or WebM.", "bad");
    }
  }

  onPreviewLoaded(event: Event): void {
    const video = event.target as HTMLVideoElement;

    if (!this.videoDuration && Number.isFinite(video.duration)) {
      this.videoDuration = video.duration;
      this.trimEnd = video.duration;
    }

    if (!this.videoWidth) this.videoWidth = video.videoWidth || 0;
    if (!this.videoHeight) this.videoHeight = video.videoHeight || 0;
  }

  setMode(mode: Mode): void {
    this.mode = mode;
  }

  setExportFormat(format: ExportFormat): void {
    this.exportFormat = format;
  }

  clampTrim(): void {
    if (!this.videoDuration) return;

    this.trimStart = this.toNum(this.trimStart);
    this.trimEnd = this.toNum(this.trimEnd);

    this.trimStart = Math.max(0, Math.min(this.trimStart, this.videoDuration));
    this.trimEnd = Math.max(0, Math.min(this.trimEnd, this.videoDuration));

    if (this.trimEnd <= this.trimStart) {
      this.trimEnd = Math.min(this.videoDuration, this.trimStart + 0.25);
    }
  }

  setTrimFromCurrent(kind: "start" | "end"): void {
    const player = this.playerRef?.nativeElement;
    if (!player || !this.videoDuration) return;

    const t = Math.max(0, Math.min(player.currentTime || 0, this.videoDuration));

    if (kind === "start") {
      this.trimStart = t;
    } else {
      this.trimEnd = t;
    }

    this.clampTrim();
  }

  jumpTo(seconds: number): void {
    const player = this.playerRef?.nativeElement;
    if (!player || !this.videoDuration) return;

    player.currentTime = Math.max(0, Math.min(this.toNum(seconds), this.videoDuration));
    player.play().catch(() => {});
  }

  async process(): Promise<void> {
    if (!this.selectedFile) {
      this.showStatus("Please upload a video first.", "warn");
      return;
    }

    if (this.mode === "trim") {
      this.clampTrim();
      if (!this.canTrim) {
        this.showStatus("Please choose a valid trim range.", "warn");
        return;
      }
    }

    this.cancelRequested = false;
    this.resetOutputsOnly();

    if (this.mode === "trim") {
      await this.runTrim();
    } else {
      await this.runSplit();
    }
  }

  async cancelProcessing(): Promise<void> {
    if (!this.processing || !this.activeConversion) return;

    this.cancelRequested = true;
    this.processingText = "Canceling…";

    try {
      await this.activeConversion.cancel();
    } catch {
      // ignore
    }
  }

  private createInput(file: File): Input {
    return new Input({
      formats: ALL_FORMATS,
      source: new BlobSource(file),
    });
  }

  private createOutput(format: ExportFormat): Output<Mp4OutputFormat | WebMOutputFormat, BufferTarget> {
    return new Output({
      format:
        format === "mp4"
          ? new Mp4OutputFormat({ fastStart: "in-memory" })
          : new WebMOutputFormat(),
      target: new BufferTarget(),
    });
  }

  private getOutputMimeType(format: ExportFormat): string {
    return format === "mp4" ? "video/mp4" : "video/webm";
  }

  private getOutputExtension(format: ExportFormat): string {
    return format === "mp4" ? "mp4" : "webm";
  }

  private buildOutputName(baseName: string, suffix: string, format: ExportFormat): string {
    return `${this.safeFileName(baseName)}-${suffix}.${this.getOutputExtension(format)}`;
  }

  private async runTrim(): Promise<void> {
    if (!this.selectedFile) return;

    const start = this.toNum(this.trimStart);
    const end = this.toNum(this.trimEnd);
    const duration = Math.max(0.05, end - start);

    this.processing = true;
    this.progress = 4;
    this.processingText = "Preparing trim…";
    this.currentFileSize = 0;
    this.totalJobs = 1;
    this.currentJobIndex = 0;

    const input = this.createInput(this.selectedFile);
    const output = this.createOutput(this.exportFormat);

    try {
      output.target.onwrite = (_start, finish) => {
        this.currentFileSize = Math.max(this.currentFileSize, finish);
      };

      const conversion = await Conversion.init({
        input,
        output,
        trim: { start, end },
        ...(await this.codecOptions()),
      });

      if (!conversion.isValid) {
        throw new Error(this.buildInvalidConversionMessage());
      }

      this.activeConversion = conversion;
      conversion.onProgress = (segmentProgress: number) => {
        this.progress = Math.max(6, Math.min(99, Math.round(segmentProgress * 100)));
        this.processingText = `Trimming video • ${this.outputFormatLabel}`;
      };

      await conversion.execute();

      const buffer = output.target.buffer;
      if (!buffer) {
        throw new Error("No output was generated.");
      }

      const blob = new Blob([buffer], { type: this.getOutputMimeType(this.exportFormat) });
      const url = URL.createObjectURL(blob);
      const outputName = this.buildOutputName(this.baseFileName(this.selectedFile.name), "trimmed", this.exportFormat);

      this.outputs = [
        {
          name: outputName,
          url,
          blob,
          size: blob.size,
          duration,
          mimeType: this.getOutputMimeType(this.exportFormat),
          format: this.exportFormat,
        },
      ];

      this.progress = 100;
      this.processingText = "Trim completed.";
      this.showStatus(`Trim complete. Your ${this.outputFormatLabel} file is ready.`, "ok");
    } catch (error) {
      console.error(error);

      if (this.cancelRequested) {
        this.showStatus("Processing canceled.", "warn");
      } else {
        this.showStatus(
          (error as Error)?.message || "Trim failed. Try switching export format or using a shorter clip.",
          "bad"
        );
      }
    } finally {
      this.activeConversion = null;
      this.processing = false;
      input.dispose();
    }
  }

  private async runSplit(): Promise<void> {
    if (!this.selectedFile || !this.videoDuration) return;

    const segments = this.buildSegments();
    if (!segments.length) {
      this.showStatus("No valid split segments were created.", "warn");
      return;
    }

    this.processing = true;
    this.progress = 2;
    this.processingText = "Preparing split…";
    this.currentFileSize = 0;
    this.totalJobs = segments.length;
    this.currentJobIndex = 0;

    const input = this.createInput(this.selectedFile);

    try {
      for (let i = 0; i < segments.length; i++) {
        if (this.cancelRequested) {
          throw new Error("Processing canceled.");
        }

        const segment = segments[i];
        const output = this.createOutput(this.exportFormat);

        output.target.onwrite = (_start, finish) => {
          this.currentFileSize = Math.max(this.currentFileSize, finish);
        };

        const conversion = await Conversion.init({
          input,
          output,
          trim: { start: segment.start, end: segment.start + segment.duration },
          ...(await this.codecOptions()),
        });

        if (!conversion.isValid) {
          throw new Error(this.buildInvalidConversionMessage());
        }

        this.currentJobIndex = i;
        this.activeConversion = conversion;

        conversion.onProgress = (segmentProgress: number) => {
          const overall = ((i + segmentProgress) / segments.length) * 100;
          this.progress = Math.max(3, Math.min(99, Math.round(overall)));
          this.processingText = `Creating part ${i + 1} of ${segments.length} • ${this.outputFormatLabel}`;
        };

        await conversion.execute();

        const buffer = output.target.buffer;
        if (!buffer) {
          throw new Error(`Part ${i + 1} could not be generated.`);
        }

        const blob = new Blob([buffer], { type: this.getOutputMimeType(this.exportFormat) });
        const url = URL.createObjectURL(blob);

        this.outputs.push({
          name: segment.name,
          url,
          blob,
          size: blob.size,
          duration: segment.duration,
          mimeType: this.getOutputMimeType(this.exportFormat),
          format: this.exportFormat,
        });

        this.activeConversion = null;
      }

      this.progress = 100;
      this.processingText = "Split completed.";
      this.showStatus(`Created ${segments.length} ${this.outputFormatLabel} file(s).`, "ok");
    } catch (error) {
      console.error(error);

      if (this.cancelRequested) {
        this.showStatus("Processing canceled.", "warn");
      } else {
        this.showStatus(
          (error as Error)?.message || "Split failed. Try another output format or smaller segments.",
          "bad"
        );
      }
    } finally {
      this.activeConversion = null;
      this.processing = false;
      input.dispose();
    }
  }

  private buildSegments(): Array<{ start: number; duration: number; name: string }> {
    const items: Array<{ start: number; duration: number; name: string }> = [];
    const base = this.baseFileName(this.selectedFile?.name || "video");

    if (this.mode === "splitParts") {
      const parts = Math.max(2, Math.floor(this.toNum(this.splitParts)));
      const each = this.videoDuration / parts;

      for (let i = 0; i < parts; i++) {
        const start = i * each;
        const duration = i === parts - 1 ? this.videoDuration - start : each;

        if (duration > 0.05) {
          items.push({
            start,
            duration,
            name: this.buildOutputName(base, `part-${String(i + 1).padStart(2, "0")}`, this.exportFormat),
          });
        }
      }

      return items;
    }

    const every = Math.max(1, Math.floor(this.toNum(this.splitEverySeconds)));
    const count = Math.ceil(this.videoDuration / every);

    for (let i = 0; i < count; i++) {
      const start = i * every;
      const duration = Math.min(every, this.videoDuration - start);

      if (duration > 0.05) {
        items.push({
          start,
          duration,
          name: this.buildOutputName(base, `chunk-${String(i + 1).padStart(2, "0")}`, this.exportFormat),
        });
      }
    }

    return items;
  }

  /** MP4 must be H.264 + AAC to play on phones and upload to Instagram. */
  private async codecOptions(): Promise<{ video?: { codec: "avc" }; audio?: { codec: "aac" } }> {
    if (this.exportFormat !== "mp4") return {};
    await ensureAacEncoder();
    return { video: { codec: "avc" }, audio: { codec: "aac" } };
  }

  private buildInvalidConversionMessage(): string {
    return this.exportFormat === "mp4"
      ? "This browser cannot create MP4 for this source. Switch Export Format to WebM or try Chrome/Edge with a standard MP4/MOV input."
      : "This browser cannot create WebM for this source. Try MP4 export instead.";
  }

  private showStatus(message: string, type: StatusType = "info"): void {
    this.statusMessage = message;
    this.statusType = type;
  }

  private toNum(value: unknown): number {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }

  private baseFileName(name: string): string {
    const dot = name.lastIndexOf(".");
    return dot > 0 ? name.slice(0, dot) : name;
  }

  private safeFileName(name: string): string {
    return name.replace(/[^\w.-]+/g, "_");
  }

  downloadOutput(item: OutputItem): void {
    this.triggerDownload(item.url, item.name);
  }

  async downloadAll(): Promise<void> {
    if (!this.outputs.length) return;

    if (this.outputs.length === 1) {
      this.downloadOutput(this.outputs[0]);
      return;
    }

    try {
      const { default: JSZip } = await import("jszip");
      const zip = new JSZip();

      for (const item of this.outputs) {
        zip.file(item.name, item.blob);
      }

      const zipBlob = await zip.generateAsync({ type: "blob" });
      const url = URL.createObjectURL(zipBlob);

      this.triggerDownload(
        url,
        `${this.safeFileName(this.baseFileName(this.selectedFile?.name || "video"))}-${this.exportFormat}-outputs.zip`
      );

      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (error) {
      console.error(error);
      this.showStatus("ZIP creation failed. Please download files one by one.", "warn");
    }
  }

  triggerDownload(url: string, name: string): void {
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  resetAll(): void {
    this.cancelRequested = false;
    this.resetOutputsOnly();

    if (this.inputObjectUrl) {
      URL.revokeObjectURL(this.inputObjectUrl);
      this.inputObjectUrl = "";
    }

    this.selectedFile = null;
    this.videoDuration = 0;
    this.videoWidth = 0;
    this.videoHeight = 0;
    this.hasAudio = false;
    this.trimStart = 0;
    this.trimEnd = 0;
    this.progress = 0;
    this.currentFileSize = 0;
    this.processingText = "";

    this.showStatus("Video reset.", "info");
  }

  resetOutputsOnly(): void {
    for (const item of this.outputs) {
      URL.revokeObjectURL(item.url);
    }
    this.outputs = [];
  }

  formatTime(seconds: number): string {
    if (!Number.isFinite(seconds) || seconds < 0) return "00:00";

    const total = Math.floor(seconds);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;

    if (h > 0) {
      return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
    }

    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  formatBytes(bytes: number): string {
    if (!bytes) return "0 B";

    const units = ["B", "KB", "MB", "GB"];
    let value = bytes;
    let unit = 0;

    while (value >= 1024 && unit < units.length - 1) {
      value /= 1024;
      unit++;
    }

    const digits = value >= 10 || unit === 0 ? 0 : 1;
    return `${value.toFixed(digits)} ${units[unit]}`;
  }

  ngOnDestroy(): void {
    if (this.inputObjectUrl) {
      URL.revokeObjectURL(this.inputObjectUrl);
    }

    this.resetOutputsOnly();
    void this.cancelProcessing();
    this.activeConversion = null;
  }
}