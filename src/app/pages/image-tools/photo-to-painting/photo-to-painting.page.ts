import { CommonModule } from "@angular/common";
import {
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
} from "@angular/core";
import { RouterModule } from "@angular/router";

type PaintStyleId = "balanced" | "sketch" | "oil" | "watercolor" | "acrylic" | "gallery";
type MobileTab = "style" | "adjust" | "output";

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
type AspectOption = { id: AspectRatioId; label: string; sub: string };

type FileInfo = { name: string; size: string; w: number; h: number };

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
      brushStrength: 58, softness: 28, colorBoost: 16, edgeFocus: 18,
      warmth: 8, vignette: 10, grain: 6, brightness: 102, contrast: 110, texture: 18, sepia: 3,
    },
    {
      id: "sketch",
      label: "Clear Sketch",
      emoji: "✏️",
      sub: "Sharper lines • cleaner pencil detail",
      brushStrength: 44, softness: 24, colorBoost: 0, edgeFocus: 58,
      warmth: 3, vignette: 10, grain: 12, brightness: 108, contrast: 136, texture: 22, sepia: 2,
    },
    {
      id: "oil",
      label: "Oil Portrait",
      emoji: "🖌️",
      sub: "Classic painted portrait look",
      brushStrength: 70, softness: 34, colorBoost: 24, edgeFocus: 24,
      warmth: 10, vignette: 16, grain: 10, brightness: 101, contrast: 114, texture: 32, sepia: 4,
    },
    {
      id: "watercolor",
      label: "Watercolor",
      emoji: "💧",
      sub: "Soft wash • airy portrait feel",
      brushStrength: 52, softness: 62, colorBoost: 14, edgeFocus: 8,
      warmth: 7, vignette: 8, grain: 6, brightness: 104, contrast: 101, texture: 16, sepia: 3,
    },
    {
      id: "acrylic",
      label: "Acrylic Pop",
      emoji: "🎨",
      sub: "Bold colors • stronger visual punch",
      brushStrength: 72, softness: 22, colorBoost: 32, edgeFocus: 34,
      warmth: 6, vignette: 14, grain: 11, brightness: 100, contrast: 124, texture: 24, sepia: 1,
    },
    {
      id: "gallery",
      label: "Gallery Glow",
      emoji: "🌟",
      sub: "Premium polished portrait finish",
      brushStrength: 60, softness: 26, colorBoost: 18, edgeFocus: 18,
      warmth: 10, vignette: 18, grain: 5, brightness: 103, contrast: 114, texture: 20, sepia: 4,
    },
  ];

  readonly aspectOptions: AspectOption[] = [
    { id: "original", label: "Original", sub: "Keep original ratio" },
    { id: "square", label: "1:1", sub: "Avatar / DP" },
    { id: "portrait45", label: "4:5", sub: "Instagram portrait" },
    { id: "story916", label: "9:16", sub: "Story / reel" },
  ];

  // Style & settings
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

  // Compare
  comparePct = 58;
  sourcePreviewUrl = "";
  resultPreviewUrl = "";
  private isDragCompareActive = false;

  // UI state
  isDragging = false;
  busy = false;
  hasRendered = false;
  mobileTab: MobileTab = "style";
  progressPct = 0;
  copyDone = false;
  statusText = "Upload a photo to create a polished painting-style portrait.";
  statusTone: "neutral" | "ok" | "warn" | "bad" = "neutral";
  fileInfo: FileInfo | null = null;

  private sourceImage: HTMLImageElement | null = null;
  private sourceFileName = "portrait";
  private renderTimer: number | null = null;
  private progressTimer: number | null = null;

  get hasImage(): boolean { return !!this.sourceImage; }
  get activePresetLabel(): string { return this.presets.find(p => p.id === this.selectedStyle)?.label ?? 'Portrait'; }

  constructor() { this.applyPreset("balanced", false); }

  ngOnDestroy(): void {
    if (this.renderTimer !== null) window.clearTimeout(this.renderTimer);
    if (this.progressTimer !== null) window.clearInterval(this.progressTimer);
  }

  triggerBrowse(): void { this.fileInput?.nativeElement.click(); }

  onFileChange(ev: Event): void {
    const f = (ev.target as HTMLInputElement).files?.[0];
    (ev.target as HTMLInputElement).value = "";
    if (f) this.loadFile(f);
  }

  onDragOver(ev: DragEvent): void { ev.preventDefault(); this.isDragging = true; }
  onDragLeave(ev: DragEvent): void { ev.preventDefault(); this.isDragging = false; }
  onDrop(ev: DragEvent): void {
    ev.preventDefault();
    this.isDragging = false;
    const f = ev.dataTransfer?.files?.[0];
    if (f) this.loadFile(f);
  }

  setMobileTab(tab: MobileTab): void { this.mobileTab = tab; }

  applyPreset(id: PaintStyleId, rerender = true): void {
    const p = this.presets.find(x => x.id === id);
    if (!p) return;
    this.selectedStyle = p.id;
    this.brushStrength = p.brushStrength;
    this.softness = p.softness;
    this.colorBoost = p.colorBoost;
    this.edgeFocus = p.edgeFocus;
    this.warmth = p.warmth;
    this.vignette = p.vignette;
    this.grain = p.grain;
    this.brightness = p.brightness;
    this.contrast = p.contrast;
    this.texture = p.texture;
    this.sepia = p.sepia;
    if (rerender) this.scheduleRender(60);
  }

  resetSliders(): void {
    const p = this.presets.find(x => x.id === this.selectedStyle);
    if (p) this.applyPreset(p.id, true);
  }

  setAspect(id: AspectRatioId): void { this.selectedAspect = id; this.scheduleRender(30); }

  onCompareInput(value: string | number): void { this.comparePct = Number(value); }

  onSliderInput(key: string, value: string | number): void {
    const num = Number(value);
    switch (key) {
      case "brushStrength": this.brushStrength = num; break;
      case "softness": this.softness = num; break;
      case "colorBoost": this.colorBoost = num; break;
      case "edgeFocus": this.edgeFocus = num; break;
      case "warmth": this.warmth = num; break;
      case "vignette": this.vignette = num; break;
      case "grain": this.grain = num; break;
      case "brightness": this.brightness = num; break;
      case "contrast": this.contrast = num; break;
      case "texture": this.texture = num; break;
      case "sepia": this.sepia = num; break;
      default: return;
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
    const c = this.sourceCanvas?.nativeElement;
    if (c?.width && c?.height) return `${c.width} / ${c.height}`;
    return "4 / 5";
  }

  rerenderNow(): void { this.renderPainting(); }
  downloadPng(): void { this.downloadResult("png"); }
  downloadJpg(): void { this.downloadResult("jpg"); }

  downloadWebp(): void {
    if (!this.hasRendered || !this.paintCanvas) return;
    const c = this.paintCanvas.nativeElement;
    c.toBlob(blob => {
      if (!blob) return;
      const base = `${this.sourceFileName || "portrait"}-${this.selectedStyle}-portrait`;
      this.saveBlob(blob, `${base}.webp`);
    }, "image/webp", 0.92);
  }

  async copyToClipboard(): Promise<void> {
    if (!this.hasRendered || !this.paintCanvas) return;
    try {
      const c = this.paintCanvas.nativeElement;
      const blob = await new Promise<Blob | null>(res => c.toBlob(res, "image/png"));
      if (!blob) return;
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      this.copyDone = true;
      window.setTimeout(() => (this.copyDone = false), 2200);
    } catch {
      this.statusText = "Clipboard copy not supported in this browser.";
      this.statusTone = "warn";
    }
  }

  // ── Compare drag (pointer events on compare stage) ──────────────────────
  startDragCompare(ev: PointerEvent): void {
    this.isDragCompareActive = true;
    (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);
    this.updateCompareFromPointer(ev);
  }

  moveDragCompare(ev: PointerEvent): void {
    if (!this.isDragCompareActive) return;
    this.updateCompareFromPointer(ev);
  }

  endDragCompare(): void { this.isDragCompareActive = false; }

  private updateCompareFromPointer(ev: PointerEvent): void {
    const rect = (ev.currentTarget as HTMLElement).getBoundingClientRect();
    const pct = Math.round(((ev.clientX - rect.left) / rect.width) * 100);
    this.comparePct = Math.max(0, Math.min(100, pct));
  }

  // ── File loading ─────────────────────────────────────────────────────────
  resetAll(): void {
    this.sourceImage = null;
    this.hasRendered = false;
    this.fileInfo = null;
    this.statusText = "Upload a photo to create a polished painting-style portrait.";
    this.statusTone = "neutral";
    this.sourcePreviewUrl = "";
    this.resultPreviewUrl = "";
    this.comparePct = 58;
    this.selectedAspect = "original";
    this.progressPct = 0;
    this.copyDone = false;
    if (this.fileInput?.nativeElement) this.fileInput.nativeElement.value = "";
    const srcCtx = this.sourceCanvas?.nativeElement.getContext("2d");
    const outCtx = this.paintCanvas?.nativeElement.getContext("2d");
    const s = this.sourceCanvas?.nativeElement;
    const o = this.paintCanvas?.nativeElement;
    if (srcCtx && s) srcCtx.clearRect(0, 0, s.width, s.height);
    if (outCtx && o) outCtx.clearRect(0, 0, o.width, o.height);
    this.applyPreset("balanced", false);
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
        this.fileInfo = {
          name: file.name,
          size: this.prettyBytes(file.size),
          w: img.naturalWidth,
          h: img.naturalHeight,
        };
        this.statusText = "Photo loaded — applying Balanced Portrait…";
        this.statusTone = "ok";
        this.hasRendered = false;
        this.mobileTab = "style";
        window.setTimeout(() => this.renderPainting(), 0);
      };
      img.onerror = () => { this.statusText = "Unable to load this image."; this.statusTone = "bad"; };
      img.src = String(reader.result);
    };
    reader.onerror = () => { this.statusText = "File could not be read."; this.statusTone = "bad"; };
    reader.readAsDataURL(file);
  }

  private prettyBytes(b: number): string {
    if (b < 1024) return b + " B";
    if (b < 1048576) return (b / 1024).toFixed(1) + " KB";
    return (b / 1048576).toFixed(1) + " MB";
  }

  // ── Scheduling ───────────────────────────────────────────────────────────
  private scheduleRender(delay = 60): void {
    if (!this.sourceImage) return;
    if (this.renderTimer !== null) window.clearTimeout(this.renderTimer);
    this.renderTimer = window.setTimeout(() => this.renderPainting(), delay);
  }

  // ── Progress animation ───────────────────────────────────────────────────
  private startProgress(): void {
    if (this.progressTimer !== null) window.clearInterval(this.progressTimer);
    this.progressPct = 4;
    this.progressTimer = window.setInterval(() => {
      if (!this.busy) {
        if (this.progressTimer !== null) window.clearInterval(this.progressTimer);
        return;
      }
      if (this.progressPct < 85) {
        this.progressPct = Math.min(85, this.progressPct + (85 - this.progressPct) * 0.15 + 1.2);
      }
    }, 80);
  }

  private stopProgress(): void {
    if (this.progressTimer !== null) { window.clearInterval(this.progressTimer); this.progressTimer = null; }
    this.progressPct = 100;
    window.setTimeout(() => { if (!this.busy) this.progressPct = 0; }, 600);
  }

  // ── Core render ──────────────────────────────────────────────────────────
  private renderPainting(): void {
    if (!this.sourceImage || !this.sourceCanvas || !this.paintCanvas) return;

    const srcCanvas = this.sourceCanvas.nativeElement;
    const outCanvas = this.paintCanvas.nativeElement;
    const srcCtx = srcCanvas.getContext("2d");
    const outCtx = outCanvas.getContext("2d");
    if (!srcCtx || !outCtx) return;

    this.busy = true;
    this.statusText = "Rendering portrait…";
    this.statusTone = "neutral";
    this.startProgress();

    try {
      const nw = this.sourceImage.naturalWidth || this.sourceImage.width;
      const nh = this.sourceImage.naturalHeight || this.sourceImage.height;
      const crop = this.computeCropRect(nw, nh);
      const size = this.getTargetSize(crop.sw, crop.sh);

      srcCanvas.width = size.width;
      srcCanvas.height = size.height;
      outCanvas.width = size.width;
      outCanvas.height = size.height;

      const inputCanvas = document.createElement("canvas");
      inputCanvas.width = size.width;
      inputCanvas.height = size.height;
      const inputCtx = inputCanvas.getContext("2d");
      if (!inputCtx) throw new Error("Canvas context unavailable");

      inputCtx.clearRect(0, 0, size.width, size.height);
      inputCtx.drawImage(this.sourceImage, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, size.width, size.height);

      srcCtx.clearRect(0, 0, size.width, size.height);
      srcCtx.drawImage(inputCanvas, 0, 0);

      const work = document.createElement("canvas");
      work.width = size.width;
      work.height = size.height;
      const workCtx = work.getContext("2d", { willReadFrequently: true });
      if (!workCtx) throw new Error("Canvas context unavailable");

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
        this.selectedStyle === "balanced" ? "Balanced portrait ready." :
        this.selectedStyle === "sketch"   ? "Clear sketch ready — compare below." :
                                            "Portrait ready. Fine-tune, compare, or download.";
      this.statusTone = "ok";
    } catch {
      this.statusText = "Something went wrong while rendering the portrait.";
      this.statusTone = "bad";
    } finally {
      this.busy = false;
      this.stopProgress();
    }
  }

  // ── Paint style renderers ────────────────────────────────────────────────
  private renderPaintStyle(ctx: CanvasRenderingContext2D, w: number, h: number, src: HTMLCanvasElement): void {
    ctx.filter = this.buildPaintBaseFilter();
    ctx.drawImage(src, 0, 0, w, h);
    ctx.filter = "none";

    if (this.selectedStyle === "watercolor") this.addSoftWashLayer(ctx, w, h);
    if (this.selectedStyle === "gallery") this.addSoftGlow(ctx, w, h);

    const id = ctx.getImageData(0, 0, w, h);
    const d = id.data;
    this.applySaturationBoost(d, 1 + this.colorBoost / 100);
    this.applyContrastAndBrightness(d, this.contrast / 100, this.brightness / 100);
    this.posterize(d, this.getPosterizeLevels());
    this.applyWarmth(d, this.warmth);
    this.applyEdgeDefinition(d, w, h, this.edgeFocus);
    this.applyVignette(d, w, h, this.vignette);
    this.applyGrain(d, this.grain);
    ctx.putImageData(id, 0, 0);

    this.addTextureOverlay(ctx, w, h, this.texture, this.selectedStyle);
    if (this.selectedStyle === "gallery" || this.selectedStyle === "balanced") this.addSoftGlow(ctx, w, h);
  }

  private renderClearSketch(ctx: CanvasRenderingContext2D, w: number, h: number, src: HTMLCanvasElement): void {
    const baseCanvas = document.createElement("canvas");
    baseCanvas.width = w; baseCanvas.height = h;
    const bCtx = baseCanvas.getContext("2d", { willReadFrequently: true });
    if (!bCtx) return;

    bCtx.filter = `contrast(${this.contrast}%) brightness(${this.brightness}%) saturate(100%)`;
    bCtx.drawImage(src, 0, 0, w, h);
    bCtx.filter = "none";

    const base = bCtx.getImageData(0, 0, w, h);
    const gray = new Uint8ClampedArray(base.data);
    for (let i = 0; i < gray.length; i += 4) {
      const lum = gray[i] * 0.299 + gray[i + 1] * 0.587 + gray[i + 2] * 0.114;
      gray[i] = gray[i + 1] = gray[i + 2] = lum;
      gray[i + 3] = 255;
    }

    const invCanvas = document.createElement("canvas");
    invCanvas.width = w; invCanvas.height = h;
    const invCtx = invCanvas.getContext("2d", { willReadFrequently: true });
    if (!invCtx) return;
    const inv = new Uint8ClampedArray(gray);
    for (let i = 0; i < inv.length; i += 4) { inv[i] = 255 - inv[i]; inv[i + 1] = 255 - inv[i + 1]; inv[i + 2] = 255 - inv[i + 2]; inv[i + 3] = 255; }
    invCtx.putImageData(new ImageData(inv, w, h), 0, 0);

    const blurCanvas = document.createElement("canvas");
    blurCanvas.width = w; blurCanvas.height = h;
    const blurCtx = blurCanvas.getContext("2d", { willReadFrequently: true });
    if (!blurCtx) return;
    blurCtx.filter = `blur(${Math.max(4, Math.round(this.softness / 8) + 4)}px)`;
    blurCtx.drawImage(invCanvas, 0, 0);
    blurCtx.filter = "none";
    const blurred = blurCtx.getImageData(0, 0, w, h).data;

    const result = new ImageData(w, h);
    const out = result.data;
    const edgeFactor = 0.4 + this.edgeFocus / 110;
    const brushFactor = 0.8 + this.brushStrength / 180;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const base = gray[i];
        const blend = blurred[i];
        const dodge = this.clamp(Math.min(255, (base * 255) / Math.max(1, 255 - blend)), 0, 255);
        const right = x < w - 1 ? i + 4 : i;
        const down  = y < h - 1 ? i + w * 4 : i;
        const edge = Math.min(255, Math.abs(gray[i] - gray[right]) + Math.abs(gray[i] - gray[down]));
        let pencil = this.clamp(dodge - edge * edgeFactor - (255 - base) * 0.07 * brushFactor, 0, 255);
        const warm = this.sepia * 0.65 + this.warmth * 0.2;
        out[i]     = this.clamp(pencil + 6 + warm, 0, 255);
        out[i + 1] = this.clamp(pencil + 3 + warm * 0.35, 0, 255);
        out[i + 2] = this.clamp(pencil - 1 - this.sepia * 0.25, 0, 255);
        out[i + 3] = 255;
      }
    }

    this.applyContrastAndBrightness(out, 1 + (this.contrast - 100) / 120, this.brightness / 100);
    this.applyVignette(out, w, h, this.vignette);
    this.applyGrain(out, this.grain + 2);
    ctx.putImageData(result, 0, 0);
    this.addSketchPaperOverlay(ctx, w, h, this.texture);
  }

  // ── Filter / pixel helpers ───────────────────────────────────────────────
  private buildPaintBaseFilter(): string {
    const blur =
      this.selectedStyle === "watercolor" ? 1.6 + this.softness / 40 :
      this.selectedStyle === "oil"        ? 0.8 + this.softness / 55 :
      this.selectedStyle === "gallery"    ? 0.55 + this.softness / 80 :
      this.selectedStyle === "balanced"   ? 0.6 + this.softness / 70 :
                                            0.45 + this.softness / 75;
    const sat =
      this.selectedStyle === "acrylic"  ? 112 + this.colorBoost * 1.8 :
      this.selectedStyle === "balanced" ? 104 + this.colorBoost * 1.1 :
                                          100 + this.colorBoost * 1.4;
    return `blur(${blur}px) saturate(${sat}%) contrast(${this.contrast}%) brightness(${this.brightness}%) sepia(${this.sepia}%)`;
  }

  private getPosterizeLevels(): number {
    return this.selectedStyle === "balanced"   ? 18 :
           this.selectedStyle === "gallery"    ? 16 :
           this.selectedStyle === "watercolor" ? 14 :
           this.selectedStyle === "oil"        ? 11 :
           this.selectedStyle === "acrylic"    ? 9  : 20;
  }

  private getTargetSize(srcW: number, srcH: number): { width: number; height: number } {
    const maxSide = this.quality === "preview" ? 960 : this.quality === "hd" ? 1500 : 2100;
    const longest = Math.max(srcW, srcH);
    const ratio = longest > maxSide ? maxSide / longest : 1;
    return { width: Math.max(1, Math.round(srcW * ratio)), height: Math.max(1, Math.round(srcH * ratio)) };
  }

  private computeCropRect(srcW: number, srcH: number): { sx: number; sy: number; sw: number; sh: number } {
    const target =
      this.selectedAspect === "square"     ? 1 :
      this.selectedAspect === "portrait45" ? 4 / 5 :
      this.selectedAspect === "story916"   ? 9 / 16 : null;

    if (!target) return { sx: 0, sy: 0, sw: srcW, sh: srcH };

    const srcRatio = srcW / srcH;
    let sw = srcW, sh = srcH, sx = 0, sy = 0;

    if (srcRatio > target) { sw = Math.max(1, Math.round(srcH * target)); sx = Math.max(0, Math.round((srcW - sw) / 2)); }
    else                   { sh = Math.max(1, Math.round(srcW / target)); sy = Math.max(0, Math.round((srcH - sh) / 2)); }

    return { sx, sy, sw, sh };
  }

  private applyContrastAndBrightness(data: Uint8ClampedArray, contrast: number, brightness: number): void {
    const intercept = 128 * (1 - contrast);
    for (let i = 0; i < data.length; i += 4) {
      const b = (brightness - 1) * 18;
      data[i]     = this.clamp(data[i]     * contrast + intercept + b, 0, 255);
      data[i + 1] = this.clamp(data[i + 1] * contrast + intercept + b, 0, 255);
      data[i + 2] = this.clamp(data[i + 2] * contrast + intercept + b, 0, 255);
    }
  }

  private applySaturationBoost(data: Uint8ClampedArray, factor: number): void {
    for (let i = 0; i < data.length; i += 4) {
      const avg = (data[i] + data[i + 1] + data[i + 2]) / 3;
      data[i]     = this.clamp(avg + (data[i]     - avg) * factor, 0, 255);
      data[i + 1] = this.clamp(avg + (data[i + 1] - avg) * factor, 0, 255);
      data[i + 2] = this.clamp(avg + (data[i + 2] - avg) * factor, 0, 255);
    }
  }

  private posterize(data: Uint8ClampedArray, levels: number): void {
    const step = 255 / Math.max(2, levels - 1);
    for (let i = 0; i < data.length; i += 4) {
      data[i]     = this.clamp(Math.round(data[i]     / step) * step, 0, 255);
      data[i + 1] = this.clamp(Math.round(data[i + 1] / step) * step, 0, 255);
      data[i + 2] = this.clamp(Math.round(data[i + 2] / step) * step, 0, 255);
    }
  }

  private applyWarmth(data: Uint8ClampedArray, warmth: number): void {
    for (let i = 0; i < data.length; i += 4) {
      data[i]     = this.clamp(data[i]     + warmth * 1.4, 0, 255);
      data[i + 1] = this.clamp(data[i + 1] + warmth * 0.2, 0, 255);
      data[i + 2] = this.clamp(data[i + 2] - warmth * 1.05, 0, 255);
    }
  }

  private applyEdgeDefinition(data: Uint8ClampedArray, w: number, h: number, edgeFocus: number): void {
    const copy = new Uint8ClampedArray(data);
    const factor = edgeFocus / 100;
    for (let y = 0; y < h - 1; y++) {
      for (let x = 0; x < w - 1; x++) {
        const i  = (y * w + x) * 4;
        const ir = (y * w + (x + 1)) * 4;
        const ib = ((y + 1) * w + x) * 4;
        const lum  = copy[i]  * 0.2126 + copy[i + 1]  * 0.7152 + copy[i + 2]  * 0.0722;
        const lumR = copy[ir] * 0.2126 + copy[ir + 1] * 0.7152 + copy[ir + 2] * 0.0722;
        const lumB = copy[ib] * 0.2126 + copy[ib + 1] * 0.7152 + copy[ib + 2] * 0.0722;
        const edge = Math.min(255, Math.abs(lum - lumR) + Math.abs(lum - lumB));
        const shade = edge * (0.08 + factor * 0.28);
        data[i]     = this.clamp(data[i]     - shade, 0, 255);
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
      data[i]     = this.clamp(data[i]     + noise, 0, 255);
      data[i + 1] = this.clamp(data[i + 1] + noise, 0, 255);
      data[i + 2] = this.clamp(data[i + 2] + noise, 0, 255);
    }
  }

  private applyVignette(data: Uint8ClampedArray, w: number, h: number, vignette: number): void {
    if (vignette <= 0) return;
    const cx = w / 2, cy = h / 2;
    const maxDist = Math.sqrt(cx * cx + cy * cy);
    const strength = vignette / 100;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const dist = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2) / maxDist;
        const fade = 1 - Math.pow(dist, 1.85) * strength * 0.78;
        data[i]     = this.clamp(data[i]     * fade, 0, 255);
        data[i + 1] = this.clamp(data[i + 1] * fade, 0, 255);
        data[i + 2] = this.clamp(data[i + 2] * fade, 0, 255);
      }
    }
  }

  private addSoftWashLayer(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const soft = document.createElement("canvas");
    soft.width = w; soft.height = h;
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

  private addSoftGlow(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const temp = document.createElement("canvas");
    temp.width = w; temp.height = h;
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

  private addTextureOverlay(ctx: CanvasRenderingContext2D, w: number, h: number, texture: number, style: PaintStyleId): void {
    const strength = texture / 100;
    if (strength <= 0) return;
    const tex = document.createElement("canvas");
    tex.width = 180; tex.height = 180;
    const tctx = tex.getContext("2d");
    if (!tctx) return;
    tctx.clearRect(0, 0, 180, 180);
    const count = style === "watercolor" || style === "balanced" ? 120 : 200;
    for (let i = 0; i < count; i++) {
      const x = Math.random() * 180, y = Math.random() * 180;
      const angle = Math.random() * Math.PI;
      const len = style === "watercolor" ? 7 + Math.random() * 18 : 6 + Math.random() * 14;
      tctx.beginPath();
      tctx.lineWidth = 0.4 + Math.random() * 1.1;
      tctx.strokeStyle = `rgba(255,255,255,${0.01 + Math.random() * 0.04})`;
      tctx.moveTo(x, y);
      tctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
      tctx.stroke();
    }
    for (let i = 0; i < 900; i++) {
      tctx.fillStyle = `rgba(255,255,255,${0.008 + Math.random() * 0.03})`;
      tctx.fillRect(Math.random() * 180, Math.random() * 180, 1, 1);
    }
    const pattern = ctx.createPattern(tex, "repeat");
    if (!pattern) return;
    ctx.save();
    ctx.globalAlpha = 0.34 + strength * 0.28;
    ctx.globalCompositeOperation = "overlay";
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  private addSketchPaperOverlay(ctx: CanvasRenderingContext2D, w: number, h: number, texture: number): void {
    const paper = document.createElement("canvas");
    paper.width = 180; paper.height = 180;
    const pctx = paper.getContext("2d");
    if (!pctx) return;
    pctx.fillStyle = "rgba(248,245,238,1)";
    pctx.fillRect(0, 0, 180, 180);
    for (let i = 0; i < 1200; i++) {
      pctx.fillStyle = `rgba(120,110,100,${0.018 + Math.random() * 0.05})`;
      pctx.fillRect(Math.random() * 180, Math.random() * 180, 1, 1);
    }
    for (let i = 0; i < 120; i++) {
      const x = Math.random() * 180, y = Math.random() * 180, len = 8 + Math.random() * 20;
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
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  private downloadResult(format: "png" | "jpg"): void {
    if (!this.hasRendered || !this.paintCanvas) {
      this.statusText = "Create the portrait first before downloading.";
      this.statusTone = "warn";
      return;
    }
    const c = this.paintCanvas.nativeElement;
    const base = `${this.sourceFileName || "portrait"}-${this.selectedStyle}-portrait`;

    if (format === "png") {
      c.toBlob(blob => { if (blob) this.saveBlob(blob, `${base}.png`); }, "image/png");
      return;
    }

    const exp = document.createElement("canvas");
    exp.width = c.width; exp.height = c.height;
    const ectx = exp.getContext("2d");
    if (!ectx) return;
    ectx.fillStyle = "#ffffff";
    ectx.fillRect(0, 0, exp.width, exp.height);
    ectx.drawImage(c, 0, 0);
    exp.toBlob(blob => { if (blob) this.saveBlob(blob, `${base}.jpg`); }, "image/jpeg", 0.95);
  }

  private saveBlob(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 500);
  }

  private clamp(v: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, Math.round(v)));
  }
}
