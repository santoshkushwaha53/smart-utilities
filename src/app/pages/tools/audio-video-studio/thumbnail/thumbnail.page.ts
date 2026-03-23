import { CommonModule } from "@angular/common";
import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
} from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterModule } from "@angular/router";

type OutputPresetKey = "original" | "youtube" | "square" | "portrait" | "story";
type FitMode = "cover" | "contain";
type ExportFormat = "png" | "jpg";
type HeadlinePosition = "top" | "bottom";

@Component({
  standalone: true,
  selector: "app-thumbnail-maker",
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: "./thumbnail.page.html",
  styleUrls: ["./thumbnail.page.scss"],
})
export class ThumbnailPage implements AfterViewInit, OnDestroy {
  @ViewChild("videoEl") videoEl?: ElementRef<HTMLVideoElement>;
  @ViewChild("canvasEl") canvasEl?: ElementRef<HTMLCanvasElement>;

  readonly presets: Array<{
    key: OutputPresetKey;
    label: string;
    size: string;
    width: number | null;
    height: number | null;
  }> = [
    {
      key: "original",
      label: "Original",
      size: "Source size",
      width: null,
      height: null,
    },
    {
      key: "youtube",
      label: "YouTube",
      size: "1280 × 720",
      width: 1280,
      height: 720,
    },
    {
      key: "square",
      label: "Square",
      size: "1080 × 1080",
      width: 1080,
      height: 1080,
    },
    {
      key: "portrait",
      label: "Portrait",
      size: "1080 × 1350",
      width: 1080,
      height: 1350,
    },
    {
      key: "story",
      label: "Story / Reel",
      size: "1080 × 1920",
      width: 1080,
      height: 1920,
    },
  ];

  file: File | null = null;
  objectUrl: string | null = null;
  error = "";

  isDragging = false;
  isReady = false;
  isSeeking = false;
  frameReady = false;

  duration = 0;
  currentTime = 0;
  naturalWidth = 0;
  naturalHeight = 0;

  aspectPreset: OutputPresetKey = "youtube";
  fitMode: FitMode = "cover";
  exportFormat: ExportFormat = "png";
  jpgQuality = 92;

  brightness = 100;
  contrast = 100;
  saturation = 100;
  blur = 0;

  headline = "";
  showGradient = true;
  headlinePosition: HeadlinePosition = "bottom";
  headlineScale = 78;

  autoPresetNote = "";

  showExportModal = false;
  exportPreparing = false;
  exportReady = false;
  exportProgress = 0;
  exportFileName = "";
  preparedDownloadUrl: string | null = null;

  private exportRunId = 0;
  private exportIntervalId: number | null = null;

  ngAfterViewInit(): void {
    // no-op
  }

  ngOnDestroy(): void {
    this.revokeObjectUrl();
    this.revokePreparedDownloadUrl();
    this.clearExportInterval();
  }

  get hasVideo(): boolean {
    return !!this.objectUrl && !!this.file;
  }

  get selectedPreset() {
    return this.presets.find((p) => p.key === this.aspectPreset) ?? this.presets[1];
  }

  get outputSizeLabel(): string {
    const video = this.videoEl?.nativeElement;
    if (!video) return this.selectedPreset.size;
    const { width, height } = this.getOutputSize(video);
    return `${width} × ${height}`;
  }

  get canExport(): boolean {
    return this.isReady && this.frameReady;
  }

  onFileChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    if (file) {
      this.loadFile(file);
      input.value = "";
    }
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.isDragging = true;
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.isDragging = false;
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.isDragging = false;
    const file = event.dataTransfer?.files?.[0] ?? null;
    if (file) {
      this.loadFile(file);
    }
  }

  private loadFile(file: File): void {
    this.error = "";
    this.frameReady = false;
    this.isReady = false;
    this.currentTime = 0;
    this.duration = 0;
    this.naturalWidth = 0;
    this.naturalHeight = 0;
    this.autoPresetNote = "";
    this.closeExportModal();

    if (!file.type.startsWith("video/")) {
      this.error = "Please choose a valid video file.";
      return;
    }

    this.revokeObjectUrl();

    this.file = file;
    this.objectUrl = URL.createObjectURL(file);

    setTimeout(() => {
      const video = this.videoEl?.nativeElement;
      if (video) {
        video.load();
      }
    });
  }

  onLoadedMetadata(): void {
    const video = this.videoEl?.nativeElement;
    if (!video) return;

    this.naturalWidth = video.videoWidth || 0;
    this.naturalHeight = video.videoHeight || 0;
    this.duration = Number.isFinite(video.duration) ? video.duration : 0;

    this.applyAutoPresetFromSource(this.naturalWidth, this.naturalHeight);

    const firstFrameAt =
      this.duration > 1 ? Math.min(this.duration * 0.15, 3) : 0;

    this.isReady = true;
    void this.seekTo(firstFrameAt);
  }

  onVideoError(): void {
    this.error = "Unable to read the video. Try another file.";
    this.isReady = false;
    this.frameReady = false;
  }

  async seekTo(seconds: number): Promise<void> {
    const video = this.videoEl?.nativeElement;
    if (!video || !this.isReady) return;

    const max = Math.max(0, (this.duration || 0) - 0.05);
    const target = Math.max(0, Math.min(seconds, max));
    this.currentTime = target;

    if (Math.abs(video.currentTime - target) < 0.03) {
      this.drawFrame();
      return;
    }

    this.isSeeking = true;

    await new Promise<void>((resolve) => {
      const done = () => resolve();
      video.addEventListener("seeked", done, { once: true });
      video.currentTime = target;
    });

    this.isSeeking = false;
    this.drawFrame();
  }

  onTimelineInput(value: number | string): void {
    const t = Number(value) || 0;
    void this.seekTo(t);
  }

  jump(seconds: number): void {
    void this.seekTo(this.currentTime + seconds);
  }

  refreshPreview(): void {
    if (!this.isReady) return;
    this.drawFrame();
  }

  resetAdjustments(): void {
    this.brightness = 100;
    this.contrast = 100;
    this.saturation = 100;
    this.blur = 0;
    this.showGradient = true;
    this.headline = "";
    this.headlinePosition = "bottom";
    this.headlineScale = 78;
    this.refreshPreview();
  }

  async openExportModal(): Promise<void> {
    if (!this.canExport) return;

    this.error = "";
    this.revokePreparedDownloadUrl();

    const canvas = this.canvasEl?.nativeElement;
    if (!canvas) {
      this.error = "Preview canvas is not available.";
      return;
    }

    this.drawFrame();

    const runId = ++this.exportRunId;
    this.showExportModal = true;
    this.exportPreparing = true;
    this.exportReady = false;
    this.exportProgress = 0;
    this.exportFileName = this.buildExportFileName();

    const mime = this.exportFormat === "png" ? "image/png" : "image/jpeg";
    const quality =
      this.exportFormat === "jpg" ? this.jpgQuality / 100 : undefined;

    const progressPromise = this.runMinimumProgress(2000, runId);
    const blobPromise = new Promise<Blob | null>((resolve) => {
      canvas.toBlob((blob) => resolve(blob), mime, quality);
    });

    const [blob] = await Promise.all([blobPromise, progressPromise]);

    if (runId !== this.exportRunId) return;

    if (!blob) {
      this.exportPreparing = false;
      this.exportReady = false;
      this.exportProgress = 0;
      this.error = "Could not prepare the thumbnail.";
      return;
    }

    this.preparedDownloadUrl = URL.createObjectURL(blob);
    this.exportPreparing = false;
    this.exportReady = true;
    this.exportProgress = 100;
  }

  downloadPreparedFile(): void {
    if (!this.preparedDownloadUrl || !this.exportReady) return;

    const link = document.createElement("a");
    link.href = this.preparedDownloadUrl;
    link.download = this.exportFileName;
    link.click();

    setTimeout(() => {
      this.closeExportModal();
    }, 250);
  }

  closeExportModal(): void {
    this.exportRunId += 1;
    this.clearExportInterval();
    this.showExportModal = false;
    this.exportPreparing = false;
    this.exportReady = false;
    this.exportProgress = 0;
    this.exportFileName = "";
    this.revokePreparedDownloadUrl();
  }

  drawFrame(): void {
    const video = this.videoEl?.nativeElement;
    const canvas = this.canvasEl?.nativeElement;
    if (!video || !canvas || !video.videoWidth || !video.videoHeight) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { width, height } = this.getOutputSize(video);

    canvas.width = width;
    canvas.height = height;

    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = "#091120";
    ctx.fillRect(0, 0, width, height);

    const sourceW = video.videoWidth;
    const sourceH = video.videoHeight;
    const sourceRatio = sourceW / sourceH;
    const targetRatio = width / height;

    let drawW = width;
    let drawH = height;
    let dx = 0;
    let dy = 0;

    if (this.fitMode === "cover") {
      if (sourceRatio > targetRatio) {
        drawH = height;
        drawW = height * sourceRatio;
        dx = (width - drawW) / 2;
      } else {
        drawW = width;
        drawH = width / sourceRatio;
        dy = (height - drawH) / 2;
      }
    } else {
      if (sourceRatio > targetRatio) {
        drawW = width;
        drawH = width / sourceRatio;
        dy = (height - drawH) / 2;
      } else {
        drawH = height;
        drawW = height * sourceRatio;
        dx = (width - drawW) / 2;
      }
    }

    ctx.save();
    ctx.filter = `brightness(${this.brightness}%) contrast(${this.contrast}%) saturate(${this.saturation}%) blur(${this.blur}px)`;
    ctx.drawImage(video, dx, dy, drawW, drawH);
    ctx.restore();

    if (this.showGradient || this.headline.trim()) {
      const gradient = ctx.createLinearGradient(0, height * 0.35, 0, height);
      gradient.addColorStop(0, "rgba(0,0,0,0)");
      gradient.addColorStop(1, "rgba(0,0,0,0.72)");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);
    }

    if (this.headline.trim()) {
      this.drawHeadline(ctx, width, height);
    }

    this.frameReady = true;
  }

  private drawHeadline(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number
  ): void {
    const text = this.headline.trim();
    if (!text) return;

    const margin = Math.max(28, Math.round(width * 0.05));
    const fontSize = Math.max(
      28,
      Math.round((this.headlineScale / 100) * (width / 12))
    );
    const maxWidth = width - margin * 2;
    const maxLines = 3;
    const lineHeight = Math.round(fontSize * 1.04);

    ctx.font = `900 ${fontSize}px Inter, Arial, sans-serif`;

    const lines = this.wrapText(ctx, text.toUpperCase(), maxWidth, maxLines);

    let startY =
      this.headlinePosition === "bottom"
        ? height - margin - lineHeight * (lines.length - 1)
        : margin + fontSize;

    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.lineJoin = "round";
    ctx.lineWidth = Math.max(5, Math.round(fontSize * 0.14));
    ctx.strokeStyle = "rgba(0,0,0,0.55)";
    ctx.fillStyle = "#ffffff";

    lines.forEach((line, index) => {
      const y = startY + index * lineHeight;
      ctx.strokeText(line, margin, y);
      ctx.fillText(line, margin, y);
    });
  }

  private wrapText(
    ctx: CanvasRenderingContext2D,
    text: string,
    maxWidth: number,
    maxLines: number
  ): string[] {
    const words = text.split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let current = "";

    for (const word of words) {
      const next = current ? `${current} ${word}` : word;
      const width = ctx.measureText(next).width;

      if (width <= maxWidth) {
        current = next;
      } else {
        if (current) lines.push(current);
        current = word;

        if (lines.length === maxLines - 1) {
          break;
        }
      }
    }

    if (current) lines.push(current);

    if (lines.length > maxLines) {
      lines.length = maxLines;
    }

    if (lines.length === maxLines) {
      lines[maxLines - 1] = `${lines[maxLines - 1]}…`;
    }

    return lines;
  }

  private getOutputSize(video: HTMLVideoElement): { width: number; height: number } {
    if (this.aspectPreset === "original") {
      return {
        width: video.videoWidth || 1280,
        height: video.videoHeight || 720,
      };
    }

    return {
      width: this.selectedPreset.width || 1280,
      height: this.selectedPreset.height || 720,
    };
  }

  private applyAutoPresetFromSource(width: number, height: number): void {
    if (!width || !height) return;

    const ratio = width / height;
    let preset: OutputPresetKey = "youtube";

    if (ratio >= 1.2) {
      preset = "youtube";
    } else if (ratio >= 0.92 && ratio <= 1.08) {
      preset = "square";
    } else if (ratio < 0.68) {
      preset = "story";
    } else if (ratio < 1) {
      preset = "portrait";
    } else {
      preset = "youtube";
    }

    this.aspectPreset = preset;
    const label = this.presets.find((p) => p.key === preset)?.label ?? "Auto";
    this.autoPresetNote = `${width} × ${height} → ${label} selected automatically`;
  }

  private async runMinimumProgress(durationMs: number, runId: number): Promise<void> {
    this.clearExportInterval();

    return new Promise<void>((resolve) => {
      const start = performance.now();

      this.exportIntervalId = window.setInterval(() => {
        if (runId !== this.exportRunId) {
          this.clearExportInterval();
          resolve();
          return;
        }

        const elapsed = performance.now() - start;
        const ratio = Math.min(1, elapsed / durationMs);
        this.exportProgress = Math.min(96, Math.max(6, Math.round(ratio * 96)));

        if (elapsed >= durationMs) {
          this.clearExportInterval();
          resolve();
        }
      }, 40);
    });
  }

  private buildExportFileName(): string {
    const ext = this.exportFormat === "png" ? "png" : "jpg";
    const base = this.getBaseFileName();
    const stamp = this.formatTimeForFile(this.currentTime);
    return `${base}-thumbnail-${stamp}.${ext}`;
  }

  private getBaseFileName(): string {
    const original = this.file?.name ?? "thumbnail";
    const lastDot = original.lastIndexOf(".");
    return lastDot > 0 ? original.slice(0, lastDot) : original;
  }

  private formatTimeForFile(seconds: number): string {
    const total = Math.max(0, Math.floor(seconds));
    const hh = Math.floor(total / 3600);
    const mm = Math.floor((total % 3600) / 60);
    const ss = total % 60;

    if (hh > 0) {
      return `${this.pad(hh)}-${this.pad(mm)}-${this.pad(ss)}`;
    }

    return `${this.pad(mm)}-${this.pad(ss)}`;
  }

  formatTime(seconds: number): string {
    const total = Math.max(0, Math.floor(seconds || 0));
    const hh = Math.floor(total / 3600);
    const mm = Math.floor((total % 3600) / 60);
    const ss = total % 60;

    if (hh > 0) {
      return `${hh}:${this.pad(mm)}:${this.pad(ss)}`;
    }

    return `${mm}:${this.pad(ss)}`;
  }

  formatBytes(bytes: number): string {
    if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
    const units = ["B", "KB", "MB", "GB"];
    let value = bytes;
    let unitIndex = 0;

    while (value >= 1024 && unitIndex < units.length - 1) {
      value /= 1024;
      unitIndex += 1;
    }

    return `${value.toFixed(value >= 100 ? 0 : value >= 10 ? 1 : 2)} ${units[unitIndex]}`;
  }

  private pad(value: number): string {
    return String(value).padStart(2, "0");
  }

  private clearExportInterval(): void {
    if (this.exportIntervalId !== null) {
      window.clearInterval(this.exportIntervalId);
      this.exportIntervalId = null;
    }
  }

  private revokeObjectUrl(): void {
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
  }

  private revokePreparedDownloadUrl(): void {
    if (this.preparedDownloadUrl) {
      URL.revokeObjectURL(this.preparedDownloadUrl);
      this.preparedDownloadUrl = null;
    }
  }
}