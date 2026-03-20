import { CommonModule } from "@angular/common";
import {
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
} from "@angular/core";
import { RouterModule } from "@angular/router";

type PaintStyleId =
  | "balanced"
  | "sketch"
  | "oil"
  | "watercolor"
  | "acrylic"
  | "gallery";

type PaintPreset = {
  id: PaintStyleId;
  label: string;
  emoji: string;
  sub: string;
  brushStrength: number;
  softness: number;
  colorBoost: number;
  edgeFocus: number;
  warmth: number;
  vignette: number;
  grain: number;
  brightness: number;
  contrast: number;
  texture: number;
  sepia: number;
};

type AspectRatioId = "original" | "square" | "portrait45" | "story916";

type AspectOption = {
  id: AspectRatioId;
  label: string;
  sub: string;
};

@Component({
  standalone: true,
  selector: "app-photo-to-painting-page",
  imports: [CommonModule, RouterModule],
  templateUrl: "./photo-to-painting.page.html",
  styleUrls: ["./photo-to-painting.page.scss"],
})
export class PhotoToPaintingPage implements OnDestroy {
  @ViewChild("fileInput") fileInput?: ElementRef<HTMLInputElement>;
  @ViewChild("sourceCanvas") sourceCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild("paintCanvas") paintCanvas?: ElementRef<HTMLCanvasElement>;

  readonly presets: PaintPreset[] = [
    {
      id: "balanced",
      label: "Balanced Portrait",
      emoji: "✨",
      sub: "Best default • one-click clean portrait",
      brushStrength: 58,
      softness: 28,
      colorBoost: 16,
      edgeFocus: 18,
      warmth: 8,
      vignette: 10,
      grain: 6,
      brightness: 102,
      contrast: 110,
      texture: 18,
      sepia: 3,
    },
    {
      id: "sketch",
      label: "Clear Sketch",
      emoji: "✏️",
      sub: "Sharper lines • cleaner pencil detail",
      brushStrength: 44,
      softness: 24,
      colorBoost: 0,
      edgeFocus: 58,
      warmth: 3,
      vignette: 10,
      grain: 12,
      brightness: 108,
      contrast: 136,
      texture: 22,
      sepia: 2,
    },
    {
      id: "oil",
      label: "Oil Portrait",
      emoji: "🖌️",
      sub: "Classic painted portrait look",
      brushStrength: 70,
      softness: 34,
      colorBoost: 24,
      edgeFocus: 24,
      warmth: 10,
      vignette: 16,
      grain: 10,
      brightness: 101,
      contrast: 114,
      texture: 32,
      sepia: 4,
    },
    {
      id: "watercolor",
      label: "Watercolor",
      emoji: "💧",
      sub: "Soft wash • airy portrait feel",
      brushStrength: 52,
      softness: 62,
      colorBoost: 14,
      edgeFocus: 8,
      warmth: 7,
      vignette: 8,
      grain: 6,
      brightness: 104,
      contrast: 101,
      texture: 16,
      sepia: 3,
    },
    {
      id: "acrylic",
      label: "Acrylic Pop",
      emoji: "🎨",
      sub: "Bold colors • stronger visual punch",
      brushStrength: 72,
      softness: 22,
      colorBoost: 32,
      edgeFocus: 34,
      warmth: 6,
      vignette: 14,
      grain: 11,
      brightness: 100,
      contrast: 124,
      texture: 24,
      sepia: 1,
    },
    {
      id: "gallery",
      label: "Gallery Glow",
      emoji: "🌟",
      sub: "Premium polished portrait finish",
      brushStrength: 60,
      softness: 26,
      colorBoost: 18,
      edgeFocus: 18,
      warmth: 10,
      vignette: 18,
      grain: 5,
      brightness: 103,
      contrast: 114,
      texture: 20,
      sepia: 4,
    },
  ];

  readonly aspectOptions: AspectOption[] = [
    { id: "original", label: "Original", sub: "Keep original photo crop" },
    { id: "square", label: "1:1", sub: "Profile / avatar / DP" },
    { id: "portrait45", label: "4:5", sub: "Instagram portrait" },
    { id: "story916", label: "9:16", sub: "Story / reel cover" },
  ];

  selectedStyle: PaintStyleId = "balanced";
  selectedAspect: AspectRatioId = "original";

  brushStrength = 58;
  softness = 28;
  colorBoost = 16;
  edgeFocus = 18;
  warmth = 8;
  vignette = 10;
  grain = 6;
  brightness = 102;
  contrast = 110;
  texture = 18;
  sepia = 3;

  quality: "preview" | "hd" | "full" = "hd";

  comparePct = 58;
  sourcePreviewUrl = "";
  resultPreviewUrl = "";

  isDragging = false;
  busy = false;
  hasRendered = false;
  statusText = "Upload a photo to create a polished painting-style portrait.";
  statusTone: "neutral" | "ok" | "warn" | "bad" = "neutral";

  private sourceImage: HTMLImageElement | null = null;
  private sourceFileName = "portrait";
  private renderTimer: number | null = null;

  get hasImage(): boolean {
    return !!this.sourceImage;
  }

  constructor() {
    this.applyPreset("balanced", false);
  }

  ngOnDestroy(): void {
    if (this.renderTimer !== null) {
      window.clearTimeout(this.renderTimer);
    }
  }

  triggerBrowse(): void {
    this.fileInput?.nativeElement.click();
  }

  onFileChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) this.loadFile(file);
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
    const file = event.dataTransfer?.files?.[0];
    if (file) this.loadFile(file);
  }

  resetAll(): void {
    this.sourceImage = null;
    this.hasRendered = false;
    this.statusText = "Upload a photo to create a polished painting-style portrait.";
    this.statusTone = "neutral";
    this.sourcePreviewUrl = "";
    this.resultPreviewUrl = "";
    this.comparePct = 58;
    this.selectedAspect = "original";

    if (this.fileInput?.nativeElement) {
      this.fileInput.nativeElement.value = "";
    }

    const srcCanvas = this.sourceCanvas?.nativeElement;
    const outCanvas = this.paintCanvas?.nativeElement;

    if (srcCanvas) {
      const ctx = srcCanvas.getContext("2d");
      if (ctx) ctx.clearRect(0, 0, srcCanvas.width, srcCanvas.height);
    }

    if (outCanvas) {
      const ctx = outCanvas.getContext("2d");
      if (ctx) ctx.clearRect(0, 0, outCanvas.width, outCanvas.height);
    }

    this.applyPreset("balanced", false);
  }

  applyPreset(id: PaintStyleId, rerender = true): void {
    const preset = this.presets.find((p) => p.id === id);
    if (!preset) return;

    this.selectedStyle = preset.id;
    this.brushStrength = preset.brushStrength;
    this.softness = preset.softness;
    this.colorBoost = preset.colorBoost;
    this.edgeFocus = preset.edgeFocus;
    this.warmth = preset.warmth;
    this.vignette = preset.vignette;
    this.grain = preset.grain;
    this.brightness = preset.brightness;
    this.contrast = preset.contrast;
    this.texture = preset.texture;
    this.sepia = preset.sepia;

    if (rerender) this.scheduleRender(60);
  }

  setAspect(id: AspectRatioId): void {
    this.selectedAspect = id;
    this.scheduleRender(30);
  }

  onCompareInput(value: string | number): void {
    this.comparePct = Number(value);
  }

  onSliderInput(key: string, value: string | number): void {
    const num = Number(value);

    switch (key) {
      case "brushStrength":
        this.brushStrength = num;
        break;
      case "softness":
        this.softness = num;
        break;
      case "colorBoost":
        this.colorBoost = num;
        break;
      case "edgeFocus":
        this.edgeFocus = num;
        break;
      case "warmth":
        this.warmth = num;
        break;
      case "vignette":
        this.vignette = num;
        break;
      case "grain":
        this.grain = num;
        break;
      case "brightness":
        this.brightness = num;
        break;
      case "contrast":
        this.contrast = num;
        break;
      case "texture":
        this.texture = num;
        break;
      case "sepia":
        this.sepia = num;
        break;
      default:
        return;
    }

    this.scheduleRender(40);
  }

  onQualityChange(value: string): void {
    if (value === "preview" || value === "hd" || value === "full") {
      this.quality = value;
      this.scheduleRender(40);
    }
  }

  getAspectRatioCss(): string {
    if (this.selectedAspect === "square") return "1 / 1";
    if (this.selectedAspect === "portrait45") return "4 / 5";
    if (this.selectedAspect === "story916") return "9 / 16";

    const canvas = this.sourceCanvas?.nativeElement;
    if (canvas?.width && canvas?.height) {
      return `${canvas.width} / ${canvas.height}`;
    }

    return "4 / 5";
  }

  rerenderNow(): void {
    this.renderPainting();
  }

  downloadPng(): void {
    this.downloadResult("png");
  }

  downloadJpg(): void {
    this.downloadResult("jpg");
  }

  private loadFile(file: File): void {
    if (!file.type.startsWith("image/")) {
      this.statusText = "Please choose a valid image file.";
      this.statusTone = "bad";
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        this.sourceImage = img;
        this.sourceFileName = (file.name || "portrait").replace(/\.[^/.]+$/, "");
        this.statusText =
          "Photo loaded. Balanced Portrait is applied by default for a strong one-click result.";
        this.statusTone = "ok";
        this.hasRendered = false;

        window.setTimeout(() => this.renderPainting(), 0);
      };
      img.onerror = () => {
        this.statusText = "Unable to load this image. Please try another file.";
        this.statusTone = "bad";
      };
      img.src = String(reader.result);
    };

    reader.onerror = () => {
      this.statusText = "File could not be read.";
      this.statusTone = "bad";
    };

    reader.readAsDataURL(file);
  }

  private scheduleRender(delay = 60): void {
    if (!this.sourceImage) return;

    if (this.renderTimer !== null) {
      window.clearTimeout(this.renderTimer);
    }

    this.renderTimer = window.setTimeout(() => {
      this.renderPainting();
    }, delay);
  }

  private renderPainting(): void {
    if (!this.sourceImage || !this.sourceCanvas || !this.paintCanvas) return;

    const srcCanvas = this.sourceCanvas.nativeElement;
    const outCanvas = this.paintCanvas.nativeElement;

    const srcCtx = srcCanvas.getContext("2d");
    const outCtx = outCanvas.getContext("2d");

    if (!srcCtx || !outCtx) return;

    this.busy = true;
    this.statusText = "Rendering portrait...";
    this.statusTone = "neutral";

    try {
      const naturalW = this.sourceImage.naturalWidth || this.sourceImage.width;
      const naturalH = this.sourceImage.naturalHeight || this.sourceImage.height;

      const crop = this.computeCropRect(naturalW, naturalH);
      const size = this.getTargetSize(crop.sw, crop.sh);

      srcCanvas.width = size.width;
      srcCanvas.height = size.height;
      outCanvas.width = size.width;
      outCanvas.height = size.height;

      const inputCanvas = document.createElement("canvas");
      inputCanvas.width = size.width;
      inputCanvas.height = size.height;
      const inputCtx = inputCanvas.getContext("2d");

      if (!inputCtx) {
        throw new Error("Canvas context not available");
      }

      inputCtx.clearRect(0, 0, size.width, size.height);
      inputCtx.drawImage(
        this.sourceImage,
        crop.sx,
        crop.sy,
        crop.sw,
        crop.sh,
        0,
        0,
        size.width,
        size.height
      );

      srcCtx.clearRect(0, 0, size.width, size.height);
      srcCtx.drawImage(inputCanvas, 0, 0);

      const work = document.createElement("canvas");
      work.width = size.width;
      work.height = size.height;

      const workCtx = work.getContext("2d", { willReadFrequently: true });
      if (!workCtx) {
        throw new Error("Canvas context not available");
      }

      workCtx.clearRect(0, 0, size.width, size.height);

      if (this.selectedStyle === "sketch") {
        this.renderClearSketch(workCtx, size.width, size.height, inputCanvas);
      } else {
        this.renderPaintStyle(workCtx, size.width, size.height, inputCanvas);
      }

      outCtx.clearRect(0, 0, size.width, size.height);
      outCtx.drawImage(work, 0, 0);

      this.sourcePreviewUrl = srcCanvas.toDataURL("image/png");
      this.resultPreviewUrl = outCanvas.toDataURL("image/png");

      this.hasRendered = true;
      this.statusText =
        this.selectedStyle === "balanced"
          ? "Balanced portrait ready. One-click default is looking good."
          : this.selectedStyle === "sketch"
          ? "Clear sketch ready. Compare before and after below."
          : "Portrait ready. Fine-tune, compare, or download now.";
      this.statusTone = "ok";
    } catch {
      this.statusText = "Something went wrong while rendering the portrait.";
      this.statusTone = "bad";
    } finally {
      this.busy = false;
    }
  }

  private renderPaintStyle(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    inputCanvas: HTMLCanvasElement
  ): void {
    ctx.filter = this.buildPaintBaseFilter();
    ctx.drawImage(inputCanvas, 0, 0, width, height);
    ctx.filter = "none";

    if (this.selectedStyle === "watercolor") {
      this.addSoftWashLayer(ctx, width, height);
    }

    if (this.selectedStyle === "gallery") {
      this.addSoftGlow(ctx, width, height);
    }

    const imageData = ctx.getImageData(0, 0, width, height);
    const data = imageData.data;

    this.applySaturationBoost(data, 1 + this.colorBoost / 100);
    this.applyContrastAndBrightness(
      data,
      this.contrast / 100,
      this.brightness / 100
    );
    this.posterize(data, this.getPosterizeLevels());
    this.applyWarmth(data, this.warmth);
    this.applyEdgeDefinition(data, width, height, this.edgeFocus);
    this.applyVignette(data, width, height, this.vignette);
    this.applyGrain(data, this.grain);

    ctx.putImageData(imageData, 0, 0);
    this.addTextureOverlay(ctx, width, height, this.texture, this.selectedStyle);

    if (this.selectedStyle === "gallery" || this.selectedStyle === "balanced") {
      this.addSoftGlow(ctx, width, height);
    }
  }

  private renderClearSketch(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    inputCanvas: HTMLCanvasElement
  ): void {
    const baseCanvas = document.createElement("canvas");
    baseCanvas.width = width;
    baseCanvas.height = height;
    const baseCtx = baseCanvas.getContext("2d", { willReadFrequently: true });

    if (!baseCtx) return;

    baseCtx.filter = `contrast(${this.contrast}%) brightness(${this.brightness}%) saturate(100%)`;
    baseCtx.drawImage(inputCanvas, 0, 0, width, height);
    baseCtx.filter = "none";

    const baseImage = baseCtx.getImageData(0, 0, width, height);

    const grayImage = new ImageData(
      new Uint8ClampedArray(baseImage.data),
      width,
      height
    );

    const gray = grayImage.data;

    for (let i = 0; i < gray.length; i += 4) {
      const lum =
        gray[i] * 0.299 +
        gray[i + 1] * 0.587 +
        gray[i + 2] * 0.114;

      gray[i] = lum;
      gray[i + 1] = lum;
      gray[i + 2] = lum;
      gray[i + 3] = 255;
    }

    const invertedCanvas = document.createElement("canvas");
    invertedCanvas.width = width;
    invertedCanvas.height = height;
    const invertedCtx = invertedCanvas.getContext("2d", { willReadFrequently: true });

    if (!invertedCtx) return;

    const inverted = new ImageData(
      new Uint8ClampedArray(grayImage.data),
      width,
      height
    );

    const inv = inverted.data;

    for (let i = 0; i < inv.length; i += 4) {
      inv[i] = 255 - inv[i];
      inv[i + 1] = 255 - inv[i + 1];
      inv[i + 2] = 255 - inv[i + 2];
      inv[i + 3] = 255;
    }

    invertedCtx.putImageData(inverted, 0, 0);

    const blurredCanvas = document.createElement("canvas");
    blurredCanvas.width = width;
    blurredCanvas.height = height;
    const blurredCtx = blurredCanvas.getContext("2d", { willReadFrequently: true });

    if (!blurredCtx) return;

    const blurPx = Math.max(4, Math.round(this.softness / 8) + 4);

    blurredCtx.filter = `blur(${blurPx}px)`;
    blurredCtx.drawImage(invertedCanvas, 0, 0);
    blurredCtx.filter = "none";

    const blurredData = blurredCtx.getImageData(0, 0, width, height).data;
    const result = new ImageData(width, height);
    const out = result.data;

    const edgeStrength = 0.4 + this.edgeFocus / 110;
    const brushFactor = 0.8 + this.brushStrength / 180;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;

        const base = gray[i];
        const blend = blurredData[i];

        const dodge = this.clamp(
          Math.min(255, (base * 255) / Math.max(1, 255 - blend)),
          0,
          255
        );

        const right = x < width - 1 ? i + 4 : i;
        const down = y < height - 1 ? i + width * 4 : i;

        const edge = Math.min(
          255,
          Math.abs(gray[i] - gray[right]) + Math.abs(gray[i] - gray[down])
        );

        let pencil = dodge;
        pencil -= edge * edgeStrength;
        pencil -= (255 - base) * 0.07 * brushFactor;
        pencil = this.clamp(pencil, 0, 255);

        const paperLift = 6;
        const warm = this.sepia * 0.65 + this.warmth * 0.2;

        out[i] = this.clamp(pencil + paperLift + warm, 0, 255);
        out[i + 1] = this.clamp(pencil + 3 + warm * 0.35, 0, 255);
        out[i + 2] = this.clamp(pencil - 1 - this.sepia * 0.25, 0, 255);
        out[i + 3] = 255;
      }
    }

    this.applyContrastAndBrightness(
      out,
      1 + (this.contrast - 100) / 120,
      this.brightness / 100
    );
    this.applyVignette(out, width, height, this.vignette);
    this.applyGrain(out, this.grain + 2);

    ctx.putImageData(result, 0, 0);
    this.addSketchPaperOverlay(ctx, width, height, this.texture);
  }

  private buildPaintBaseFilter(): string {
    const blur =
      this.selectedStyle === "watercolor"
        ? 1.6 + this.softness / 40
        : this.selectedStyle === "oil"
        ? 0.8 + this.softness / 55
        : this.selectedStyle === "gallery"
        ? 0.55 + this.softness / 80
        : this.selectedStyle === "balanced"
        ? 0.6 + this.softness / 70
        : 0.45 + this.softness / 75;

    const saturate =
      this.selectedStyle === "acrylic"
        ? 112 + this.colorBoost * 1.8
        : this.selectedStyle === "balanced"
        ? 104 + this.colorBoost * 1.1
        : 100 + this.colorBoost * 1.4;

    return `blur(${blur}px) saturate(${saturate}%) contrast(${this.contrast}%) brightness(${this.brightness}%) sepia(${this.sepia}%)`;
  }

  private getPosterizeLevels(): number {
    if (this.selectedStyle === "balanced") return 18;
    if (this.selectedStyle === "gallery") return 16;
    if (this.selectedStyle === "watercolor") return 14;
    if (this.selectedStyle === "oil") return 11;
    if (this.selectedStyle === "acrylic") return 9;
    return 20;
  }

  private getTargetSize(srcW: number, srcH: number): { width: number; height: number } {
    const maxSide =
      this.quality === "preview"
        ? 960
        : this.quality === "hd"
        ? 1500
        : 2100;

    const longest = Math.max(srcW, srcH);
    const ratio = longest > maxSide ? maxSide / longest : 1;

    return {
      width: Math.max(1, Math.round(srcW * ratio)),
      height: Math.max(1, Math.round(srcH * ratio)),
    };
  }

  private getTargetAspectRatio(): number | null {
    if (this.selectedAspect === "square") return 1;
    if (this.selectedAspect === "portrait45") return 4 / 5;
    if (this.selectedAspect === "story916") return 9 / 16;
    return null;
  }

  private computeCropRect(
    srcW: number,
    srcH: number
  ): { sx: number; sy: number; sw: number; sh: number } {
    const target = this.getTargetAspectRatio();

    if (!target) {
      return { sx: 0, sy: 0, sw: srcW, sh: srcH };
    }

    const srcRatio = srcW / srcH;

    let sx = 0;
    let sy = 0;
    let sw = srcW;
    let sh = srcH;

    if (srcRatio > target) {
      sw = Math.max(1, Math.round(srcH * target));
      sx = Math.max(0, Math.round((srcW - sw) / 2));
    } else {
      sh = Math.max(1, Math.round(srcW / target));
      sy = Math.max(0, Math.round((srcH - sh) / 2));
    }

    return { sx, sy, sw, sh };
  }

  private applyContrastAndBrightness(
    data: Uint8ClampedArray,
    contrast: number,
    brightness: number
  ): void {
    const intercept = 128 * (1 - contrast);

    for (let i = 0; i < data.length; i += 4) {
      data[i] = this.clamp(
        data[i] * contrast + intercept + (brightness - 1) * 18,
        0,
        255
      );
      data[i + 1] = this.clamp(
        data[i + 1] * contrast + intercept + (brightness - 1) * 18,
        0,
        255
      );
      data[i + 2] = this.clamp(
        data[i + 2] * contrast + intercept + (brightness - 1) * 18,
        0,
        255
      );
    }
  }

  private applySaturationBoost(data: Uint8ClampedArray, factor: number): void {
    for (let i = 0; i < data.length; i += 4) {
      const avg = (data[i] + data[i + 1] + data[i + 2]) / 3;
      data[i] = this.clamp(avg + (data[i] - avg) * factor, 0, 255);
      data[i + 1] = this.clamp(avg + (data[i + 1] - avg) * factor, 0, 255);
      data[i + 2] = this.clamp(avg + (data[i + 2] - avg) * factor, 0, 255);
    }
  }

  private posterize(data: Uint8ClampedArray, levels: number): void {
    const step = 255 / Math.max(2, levels - 1);

    for (let i = 0; i < data.length; i += 4) {
      data[i] = this.clamp(Math.round(data[i] / step) * step, 0, 255);
      data[i + 1] = this.clamp(Math.round(data[i + 1] / step) * step, 0, 255);
      data[i + 2] = this.clamp(Math.round(data[i + 2] / step) * step, 0, 255);
    }
  }

  private applyWarmth(data: Uint8ClampedArray, warmth: number): void {
    for (let i = 0; i < data.length; i += 4) {
      data[i] = this.clamp(data[i] + warmth * 1.4, 0, 255);
      data[i + 1] = this.clamp(data[i + 1] + warmth * 0.2, 0, 255);
      data[i + 2] = this.clamp(data[i + 2] - warmth * 1.05, 0, 255);
    }
  }

  private applyEdgeDefinition(
    data: Uint8ClampedArray,
    width: number,
    height: number,
    edgeFocus: number
  ): void {
    const copy = new Uint8ClampedArray(data);
    const factor = edgeFocus / 100;

    for (let y = 0; y < height - 1; y++) {
      for (let x = 0; x < width - 1; x++) {
        const i = (y * width + x) * 4;
        const ir = (y * width + (x + 1)) * 4;
        const ib = ((y + 1) * width + x) * 4;

        const lum =
          copy[i] * 0.2126 + copy[i + 1] * 0.7152 + copy[i + 2] * 0.0722;
        const lumR =
          copy[ir] * 0.2126 + copy[ir + 1] * 0.7152 + copy[ir + 2] * 0.0722;
        const lumB =
          copy[ib] * 0.2126 + copy[ib + 1] * 0.7152 + copy[ib + 2] * 0.0722;

        const edge = Math.min(255, Math.abs(lum - lumR) + Math.abs(lum - lumB));
        const shade = edge * (0.08 + factor * 0.28);

        data[i] = this.clamp(data[i] - shade, 0, 255);
        data[i + 1] = this.clamp(data[i + 1] - shade * 0.92, 0, 255);
        data[i + 2] = this.clamp(data[i + 2] - shade * 0.88, 0, 255);
      }
    }
  }

  private applyGrain(data: Uint8ClampedArray, grain: number): void {
    const power = grain / 100;
    if (power <= 0) return;

    for (let i = 0; i < data.length; i += 4) {
      const noise = (Math.random() - 0.5) * 255 * power * 0.22;
      data[i] = this.clamp(data[i] + noise, 0, 255);
      data[i + 1] = this.clamp(data[i + 1] + noise, 0, 255);
      data[i + 2] = this.clamp(data[i + 2] + noise, 0, 255);
    }
  }

  private applyVignette(
    data: Uint8ClampedArray,
    width: number,
    height: number,
    vignette: number
  ): void {
    if (vignette <= 0) return;

    const cx = width / 2;
    const cy = height / 2;
    const maxDist = Math.sqrt(cx * cx + cy * cy);
    const strength = vignette / 100;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        const dx = x - cx;
        const dy = y - cy;
        const dist = Math.sqrt(dx * dx + dy * dy) / maxDist;
        const fade = 1 - Math.pow(dist, 1.85) * strength * 0.78;

        data[i] = this.clamp(data[i] * fade, 0, 255);
        data[i + 1] = this.clamp(data[i + 1] * fade, 0, 255);
        data[i + 2] = this.clamp(data[i + 2] * fade, 0, 255);
      }
    }
  }

  private addSoftWashLayer(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number
  ): void {
    const soft = document.createElement("canvas");
    soft.width = width;
    soft.height = height;
    const sctx = soft.getContext("2d");

    if (!sctx) return;

    sctx.filter = `blur(${Math.max(2, Math.round(this.softness / 6))}px)`;
    sctx.drawImage(ctx.canvas, 0, 0);
    sctx.filter = "none";

    ctx.save();
    ctx.globalAlpha = 0.2;
    ctx.globalCompositeOperation = "screen";
    ctx.drawImage(soft, 0, 0);
    ctx.restore();
  }

  private addSoftGlow(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number
  ): void {
    const temp = document.createElement("canvas");
    temp.width = width;
    temp.height = height;
    const tctx = temp.getContext("2d");

    if (!tctx) return;

    tctx.filter = "blur(8px)";
    tctx.drawImage(ctx.canvas, 0, 0);

    ctx.save();
    ctx.globalAlpha = 0.12;
    ctx.globalCompositeOperation = "screen";
    ctx.drawImage(temp, 0, 0);
    ctx.restore();
  }

  private addTextureOverlay(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    texture: number,
    style: PaintStyleId
  ): void {
    const strength = texture / 100;
    if (strength <= 0) return;

    const tex = document.createElement("canvas");
    tex.width = 180;
    tex.height = 180;
    const tctx = tex.getContext("2d");

    if (!tctx) return;

    tctx.clearRect(0, 0, tex.width, tex.height);

    const strokeCount =
      style === "watercolor" ? 120 : style === "balanced" ? 120 : 200;

    for (let i = 0; i < strokeCount; i++) {
      const x = Math.random() * tex.width;
      const y = Math.random() * tex.height;
      const angle = Math.random() * Math.PI;
      const len = style === "watercolor" ? 7 + Math.random() * 18 : 6 + Math.random() * 14;
      const alpha = 0.01 + Math.random() * 0.04;

      tctx.beginPath();
      tctx.lineWidth = 0.4 + Math.random() * 1.1;
      tctx.strokeStyle = `rgba(255,255,255,${alpha})`;
      tctx.moveTo(x, y);
      tctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
      tctx.stroke();
    }

    for (let i = 0; i < 900; i++) {
      const x = Math.random() * tex.width;
      const y = Math.random() * tex.height;
      const a = 0.008 + Math.random() * 0.03;
      tctx.fillStyle = `rgba(255,255,255,${a})`;
      tctx.fillRect(x, y, 1, 1);
    }

    const pattern = ctx.createPattern(tex, "repeat");
    if (!pattern) return;

    ctx.save();
    ctx.globalAlpha = 0.34 + strength * 0.28;
    ctx.globalCompositeOperation = "overlay";
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  private addSketchPaperOverlay(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    texture: number
  ): void {
    const paper = document.createElement("canvas");
    paper.width = 180;
    paper.height = 180;
    const pctx = paper.getContext("2d");

    if (!pctx) return;

    pctx.fillStyle = "rgba(248,245,238,1)";
    pctx.fillRect(0, 0, paper.width, paper.height);

    for (let i = 0; i < 1200; i++) {
      const x = Math.random() * paper.width;
      const y = Math.random() * paper.height;
      const alpha = 0.018 + Math.random() * 0.05;
      pctx.fillStyle = `rgba(120,110,100,${alpha})`;
      pctx.fillRect(x, y, 1, 1);
    }

    for (let i = 0; i < 120; i++) {
      const x = Math.random() * paper.width;
      const y = Math.random() * paper.height;
      const len = 8 + Math.random() * 20;
      pctx.beginPath();
      pctx.lineWidth = 0.35 + Math.random() * 0.8;
      pctx.strokeStyle = `rgba(110,100,90,${0.018 + Math.random() * 0.04})`;
      pctx.moveTo(x, y);
      pctx.lineTo(x + len, y + len * 0.22);
      pctx.stroke();
    }

    const pattern = ctx.createPattern(paper, "repeat");
    if (!pattern) return;

    ctx.save();
    ctx.globalAlpha = 0.12 + texture / 220;
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  private downloadResult(format: "png" | "jpg"): void {
    if (!this.hasRendered || !this.paintCanvas) {
      this.statusText = "Create the portrait first before downloading.";
      this.statusTone = "warn";
      return;
    }

    const outCanvas = this.paintCanvas.nativeElement;
    const fileBase = `${this.sourceFileName || "portrait"}-${this.selectedStyle}-portrait`;

    if (format === "png") {
      outCanvas.toBlob((blob) => {
        if (!blob) return;
        this.saveBlob(blob, `${fileBase}.png`);
      }, "image/png");
      return;
    }

    const exportCanvas = document.createElement("canvas");
    exportCanvas.width = outCanvas.width;
    exportCanvas.height = outCanvas.height;

    const ectx = exportCanvas.getContext("2d");
    if (!ectx) return;

    ectx.fillStyle = "#ffffff";
    ectx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
    ectx.drawImage(outCanvas, 0, 0);

    exportCanvas.toBlob((blob) => {
      if (!blob) return;
      this.saveBlob(blob, `${fileBase}.jpg`);
    }, "image/jpeg", 0.95);
  }

  private saveBlob(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();

    window.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 500);
  }

  private clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, Math.round(value)));
  }
}