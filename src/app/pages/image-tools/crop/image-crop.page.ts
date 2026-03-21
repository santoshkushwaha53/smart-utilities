// =========================================================
// FILE: src/app/pages/tools/image-tools/image-crop/image-crop.page.ts
// (FULL REPLACE)
// Requires: npm i cropperjs
// =========================================================

import { CommonModule } from "@angular/common";
import {
  AfterViewInit,
  Component,
  DestroyRef,
  ElementRef,
  ViewChild,
  computed,
  effect,
  signal,
  ViewEncapsulation,
  HostListener,
} from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterModule } from "@angular/router";
import { SelfieSegmentation } from "@mediapipe/selfie_segmentation";

type OutFormat = "png" | "jpeg" | "webp";
type RatioKey =
  | "free"
  | "1:1"
  | "4:5"
  | "16:9"
  | "9:16"
  | "3:2"
  | "2:3"
  | "a4"
  | "passport";

type BrushMode = "none" | "spot" | "highlight" | "blur" | "text";

// ===== Text tool
type TextItem = {
  id: string;
  text: string;
  x: number; // in original image pixels (editCanvas space)
  y: number;
  size: number;
  color: string;
  opacity: number; // 0..1
  rotate: number; // deg
  bold: boolean;
  align: CanvasTextAlign;
};

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: "./image-crop.page.html",
  styleUrls: ["./image-crop.page.scss"],
  encapsulation: ViewEncapsulation.None,
})
export class ImageCropPage implements AfterViewInit {
  @ViewChild("imgEl", { static: false }) imgEl?: ElementRef<HTMLImageElement>;
  @ViewChild("fileEl", { static: false }) fileEl?: ElementRef<HTMLInputElement>;
  @ViewChild("editorWrap", { static: false }) editorWrap?: ElementRef<HTMLDivElement>;

  private Cropper: any = null;
  private cropper: any = null;

  bgRemove = signal<boolean>(false);
  bgRemoveQuality = signal<"fast" | "best">("best"); // optional

  // ===== AI Background Remove
  healAmount = signal<number>(70); // 5..100
  healTexture = signal<number>(65); // 0..100

  // ===== Text UI
  textDraft = signal<string>("Your text");
  textSize = signal<number>(44);
  textColor = signal<string>("#ffffff");
  textOpacity = signal<number>(0.95);
  textRotate = signal<number>(0);
  textBold = signal<boolean>(true);
  textAlign = signal<CanvasTextAlign>("center");
  private readonly MAX_TEXTS = 3;

  // ✅ store texts + active id as signals (fixes computed/UI reactivity)
  texts = signal<TextItem[]>([]);
  activeTextId = signal<string | null>(null);

  textCount = computed(() => this.texts().length);
  canAddMoreText = computed(() => this.texts().length < this.MAX_TEXTS);
  hasActiveText = computed(() => !!this.activeTextId());

  activeText = computed(() => {
    const id = this.activeTextId();
    if (!id) return null;
    return this.texts().find((t) => t.id === id) ?? null;
  });

  activeTextPreview = computed(() => {
    const t = this.activeText();
    return (t?.text || this.textDraft() || "Text").trim() || "Text";
  });

  isStrokeBrushMode = computed(() => {
    const m = this.brushMode();
    return m === "spot" || m === "highlight" || m === "blur";
  });

  isTextMode = computed(() => this.brushMode() === "text");

  // ===== Text sticker overlay (editor-space)
  textUiX = signal<number>(80); // px inside editorWrap
  textUiY = signal<number>(120);
  private textUiDragging = false;
  private textUiOffX = 0;
  private textUiOffY = 0;

  textUiTransform = computed(() => `rotate(${this.textRotate()}deg)`);

  cropEnabled = signal<boolean>(true); // default ON
  blurAmount = signal<number>(55); // 0..100

  private seg: SelfieSegmentation | null = null;
  private lastMaskCanvas: HTMLCanvasElement | null = null;
  private segBusy = false;

  private pendingInit = false;
  private initRetry = 0;

  // ✅ Spot settings UI
  spotOpen = signal<boolean>(true);

  // ✅ Spot quality controls (keep)
  removalAmount = signal<number>(70); // 10..100
  texturePreserve = signal<number>(65); // 0..100

  // ===== State
  fileName = signal<string>("");
  srcUrl = signal<string>("");
  outUrl = signal<string>("");
  outBlob = signal<Blob | null>(null);

  downloadModalOpen = signal<boolean>(false);
  downloadProgress = signal<number>(0);
  downloadMessage = signal<string>("Preparing download...");
  downloadInProgress = signal<boolean>(false);
  downloadDone = signal<boolean>(false);

  ratioKey = signal<RatioKey>("free");
  showGrid = signal<boolean>(true);

  fillMode = signal<"none" | "blur" | "solid">("none");
  solidBg = signal<string>("#ffffff");

  format = signal<OutFormat>("png");
  quality = signal<number>(0.92);
  outW = signal<number>(0);
  outH = signal<number>(0);

  zoom = signal<number>(1);
  lockMove = signal<boolean>(false);

  // ===== Enhance
  enhanceEnabled = signal<boolean>(true);
  enhanceOpen = signal<boolean>(false);

  brightness = signal<number>(0);
  contrast = signal<number>(0);
  saturation = signal<number>(0);
  temperature = signal<number>(0);
  exposure = signal<number>(0);
  sharpness = signal<number>(0);
  vignette = signal<number>(0);

  // ===== Brush tools
  brushMode = signal<BrushMode>("none");
  brushSize = signal<number>(46);
  brushStrength = signal<number>(55);
  highlightColor = signal<string>("#ffeb3b");

  cursorX = signal<number>(0);
  cursorY = signal<number>(0);

  private editCanvas: HTMLCanvasElement | null = null;
  private editCtx: CanvasRenderingContext2D | null = null;
  private brushUndo: string[] = [];
  canUndoBrush = computed(() => this.brushUndo.length > 0);

  private painting = false;
  private rafMove = 0;
  private lastUndoSnapAt = 0;

  hasImage = computed(() => !!this.srcUrl());
  anyEnhanceActive = computed(() => {
    return (
      this.brightness() !== 0 ||
      this.contrast() !== 0 ||
      this.saturation() !== 0 ||
      this.temperature() !== 0 ||
      this.exposure() !== 0 ||
      this.sharpness() !== 0 ||
      this.vignette() !== 0
    );
  });

  fmtHint = computed(() => {
    const f = this.format();
    if (f === "png") return "Best for logos / transparent background";
    if (f === "jpeg") return "Best for photos / smaller size";
    return "Modern format / great compression";
  });

  editorBg = computed(() => {
    if (this.fillMode() === "solid") return this.solidBg();
    return "color-mix(in oklab, var(--surface) 86%, transparent)";
  });

  editorCssFilter = computed(() => {
    if (!this.enhanceEnabled()) return "none";
    const bright = 1 + this.brightness() / 100;
    const cont = 1 + this.contrast() / 100;
    const sat = 1 + this.saturation() / 100;
    const exp = 1 + this.exposure() / 150;
    const b = Math.max(0, bright * exp);
    const c = Math.max(0, cont);
    const s = Math.max(0, sat);
    return `brightness(${b}) contrast(${c}) saturate(${s})`;
  });

  editorTempAlpha = computed(() => {
    if (!this.enhanceEnabled()) return 0;
    const t = this.temperature();
    if (!t) return 0;
    return Math.min(0.28, Math.abs(t) / 350);
  });

  editorTempColor = computed(() => (this.temperature() >= 0 ? "#ffb36b" : "#78b9ff"));

  editorVigAlpha = computed(() => {
    if (!this.enhanceEnabled()) return 0;
    const v = this.vignette();
    if (!v) return 0;
    return Math.min(0.55, v / 180);
  });

  ratios: { key: RatioKey; val: number | null }[] = [
    { key: "free", val: null },
    { key: "1:1", val: 1 },
    { key: "4:5", val: 4 / 5 },
    { key: "16:9", val: 16 / 9 },
    { key: "9:16", val: 9 / 16 },
    { key: "3:2", val: 3 / 2 },
    { key: "2:3", val: 2 / 3 },
    { key: "a4", val: 210 / 297 },
    { key: "passport", val: 35 / 45 },
  ];

  constructor(private destroyRef: DestroyRef) {
    // ✅ init cropper after <img> loads
    effect(() => {
      const src = this.srcUrl();
      if (!src) return;
      this.outUrl.set("");
      this.outBlob.set(null);
      this.pendingInit = true;
      this.initRetry = 0;
    });

    effect(() => {
      const key = this.ratioKey();
      if (!this.cropper) return;
      const r = this.ratios.find((x) => x.key === key)?.val ?? null;
      this.cropper.setAspectRatio(r ?? NaN);
    });

    effect(() => {
      if (!this.cropper) return;
      const lock = this.lockMove();

      // ✅ allow cropper interactions in text mode (do not hard lock)
      if (this.isStrokeBrushMode()) return;

      this.cropper.setDragMode(lock ? "none" : "move");
    });

    effect(() => {
      if (!this.hasImage()) return;
      this.enhanceEnabled();
      this.brightness();
      this.contrast();
      this.saturation();
      this.temperature();
      this.exposure();
      this.sharpness();
      this.vignette();
      queueMicrotask(() => this.renderPreview(false));
    });

    this.destroyRef.onDestroy(() => {
      this.destroyCropper();
      const s = this.srcUrl();
      const o = this.outUrl();
      if (s) URL.revokeObjectURL(s);
      if (o) URL.revokeObjectURL(o);
    });
  }

  async ngAfterViewInit() {
    await this.loadCropper();
    this.installNonPassiveGuards();
  }

  private async loadCropper() {
    if (this.Cropper) return;
    const mod: any = await import("cropperjs");
    this.Cropper = mod.default ?? mod;
  }

  private installNonPassiveGuards() {
    const el = this.editorWrap?.nativeElement;
    if (!el) return;

    el.addEventListener(
      "wheel",
      (e) => {
        if (!this.isStrokeBrushMode()) return;
        e.preventDefault();
        e.stopPropagation();
      },
      { passive: false }
    );

    el.addEventListener(
      "touchmove",
      (e) => {
        if (!this.isStrokeBrushMode()) return;
        e.preventDefault();
        e.stopPropagation();
      },
      { passive: false }
    );

    el.addEventListener(
      "gesturestart",
      (e: any) => {
        if (!this.isStrokeBrushMode()) return;
        e.preventDefault?.();
        e.stopPropagation?.();
      },
      { passive: false } as any
    );
  }

  private destroyCropper() {
    try {
      if (this.cropper) this.cropper.destroy();
    } catch {}
    this.cropper = null;
  }

  onImgLoaded() {
    if (!this.pendingInit) return;
    this.pendingInit = false;
    this.safeInitCropper();
  }

  private safeInitCropper() {
    if (!this.Cropper) {
      this.loadCropper().then(() => this.safeInitCropper());
      return;
    }

    const img = this.imgEl?.nativeElement;
    if (!img) {
      if (this.initRetry++ < 10) requestAnimationFrame(() => this.safeInitCropper());
      return;
    }

    if (!img.naturalWidth || !img.naturalHeight) {
      if (this.initRetry++ < 10) requestAnimationFrame(() => this.safeInitCropper());
      return;
    }

    this.initCropper();
  }

  private initCropper() {
    if (!this.imgEl?.nativeElement) return;
    if (!this.Cropper) return;

    this.destroyCropper();

    // ✅ IMPORTANT: only create Cropper ONCE (your previous code created it twice)
    this.cropper = new this.Cropper(this.imgEl.nativeElement, {
      viewMode: 1,
      dragMode: "move",
      autoCropArea: 0.9,
      responsive: true,
      background: false,
      guides: true,
      center: true,
      highlight: true,
      movable: true,
      zoomable: true,
      rotatable: true,
      scalable: true,
      toggleDragModeOnDblclick: true,

      cropstart: () => {
        if (!this.cropEnabled()) {
          this.cropEnabled.set(true);
          this.applyCropEnabledState();
        }
        if (this.isStrokeBrushMode()) this.setBrushMode("none");
      },

      zoom: () => {
        if (this.isStrokeBrushMode()) this.setBrushMode("none");
      },

      crop: () => this.renderPreview(false),

      ready: () => {
        this.zoom.set(1);
        this.applyCropEnabledState();
        this.renderPreview(true);
      },
    });
  }

  // ===== Upload
  pickFile() {
    this.fileEl?.nativeElement?.click();
  }

  onFileChange(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0];
    if (!f) return;

    this.fileName.set(f.name);

    const prev = this.srcUrl();
    if (prev) URL.revokeObjectURL(prev);

    const url = URL.createObjectURL(f);
    this.srcUrl.set(url);

    this.resetDownloadState();
    this.buildEditCanvasFromUrl(url);

    // reset text state on new upload
    this.texts.set([]);
    this.activeTextId.set(null);
  }

  toggleCropEnabled() {
    this.cropEnabled.set(!this.cropEnabled());
    this.applyCropEnabledState();
  }

  private applyCropEnabledState() {
    if (!this.cropper) return;

    const enabled = this.cropEnabled();
    try {
      if (enabled) {
        this.cropper.crop();
        this.cropper.setDragMode(this.lockMove() ? "none" : "move");
      } else {
        this.cropper.clear();
        this.cropper.setDragMode("none");
      }
    } catch {}
  }

  private buildEditCanvasFromUrl(url: string) {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext("2d")!;
      ctx.drawImage(img, 0, 0);
      this.editCanvas = c;
      this.editCtx = ctx;
      this.brushUndo = [];
    };
    img.src = url;
  }

  // ===== Controls
  setRatio(key: RatioKey) {
    this.ratioKey.set(key);
  }

  zoomBy(delta: number) {
    if (!this.cropper || this.isStrokeBrushMode()) return;
    this.cropper.zoom(delta);
    this.zoom.set(Math.max(0.2, Math.min(3, this.zoom() + delta)));
  }

  onZoomSlider(v: number) {
    if (!this.cropper || this.isStrokeBrushMode()) return;
    this.cropper.zoomTo(v);
    this.zoom.set(v);
  }

  rotateLeft() {
    if (!this.cropper || this.isStrokeBrushMode()) return;
    this.cropper.rotate(-90);
    this.renderPreview(true);
  }

  rotateRight() {
    if (!this.cropper || this.isStrokeBrushMode()) return;
    this.cropper.rotate(90);
    this.renderPreview(true);
  }

  fineRotate(val: number) {
    if (!this.cropper || this.isStrokeBrushMode()) return;
    this.cropper.rotateTo(val);
    this.renderPreview(true);
  }

  flipX = signal<number>(1);
  flipY = signal<number>(1);

  toggleFlipX() {
    if (!this.cropper || this.isStrokeBrushMode()) return;
    const nx = this.flipX() * -1;
    this.flipX.set(nx);
    this.cropper.scaleX(nx);
    this.renderPreview(true);
  }

  toggleFlipY() {
    if (!this.cropper || this.isStrokeBrushMode()) return;
    const ny = this.flipY() * -1;
    this.flipY.set(ny);
    this.cropper.scaleY(ny);
    this.renderPreview(true);
  }

  // ===== Brush
  setBrushMode(m: BrushMode) {
    this.brushMode.set(m);

    // ✅ Freeze cropper only for painting tools (spot/highlight/blur)
    this.setCropperFrozen(m === "spot" || m === "highlight" || m === "blur");

    // ✅ Text mode: ensure active text exists (but do not bake into canvas)
    if (m === "text") {
      this.ensureActiveText();
      this.centerTextStickerIfNeeded();
      queueMicrotask(() => this.renderPreview(false)); // preview includes texts
    }
  }

  private setCropperFrozen(freeze: boolean) {
    if (!this.cropper) return;

    // ✅ Text mode should remain usable
    if (this.brushMode() === "text") {
      this.cropper.setDragMode(this.lockMove() ? "none" : "move");
      return;
    }

    if (freeze) this.cropper.setDragMode("none");
    else this.cropper.setDragMode(this.lockMove() ? "none" : "move");
  }

  // ===== Text helpers (EDITING = sticker only; EXPORT/PREVIEW draws text)
  private ensureActiveText() {
    const existingActive = this.activeTextId();
    if (existingActive && this.texts().some((t) => t.id === existingActive)) return;

    const list = this.texts();
    if (list.length) {
      const last = list[list.length - 1];
      this.activeTextId.set(last.id);
      this.syncUiFromText(last);
      return;
    }

    if (!this.editCanvas) return;

    const item: TextItem = {
      id: crypto?.randomUUID?.() ?? String(Date.now() + Math.random()),
      text: (this.textDraft() || "").trim() || "Text",
      x: this.editCanvas.width * 0.5,
      y: this.editCanvas.height * 0.35,
      size: Math.max(10, this.textSize()),
      color: this.textColor(),
      opacity: this.clamp(this.textOpacity(), 0.05, 1),
      rotate: this.textRotate(),
      bold: this.textBold(),
      align: this.textAlign(),
    };

    this.texts.set([...this.texts(), item]);
    this.activeTextId.set(item.id);
    this.syncUiFromText(item);
  }

  private centerTextStickerIfNeeded() {
    if (this.textUiX() !== 80 || this.textUiY() !== 120) return;
    const wrap = this.editorWrap?.nativeElement;
    if (!wrap) return;
    const r = wrap.getBoundingClientRect();
    this.textUiX.set(Math.max(16, r.width * 0.5 - 80));
    this.textUiY.set(Math.max(16, r.height * 0.25));
  }

  private syncUiFromText(t: TextItem) {
    this.textDraft.set(t.text);
    this.textSize.set(t.size);
    this.textColor.set(t.color);
    this.textOpacity.set(t.opacity);
    this.textRotate.set(t.rotate);
    this.textBold.set(t.bold);
    this.textAlign.set(t.align);

    const p = this.imagePixelToEditorPoint(t.x, t.y);
    if (p) {
      this.textUiX.set(p.x);
      this.textUiY.set(p.y);
    }
  }

  onTextDraftChange(v: string) {
    this.textDraft.set(v);
    this.applyTextStyleToActive();
  }

  toggleTextBold() {
    this.textBold.set(!this.textBold());
    this.applyTextStyleToActive();
  }

  setTextColor(v: string) {
    this.textColor.set(v);
    this.applyTextStyleToActive();
  }

  setTextSize(v: number) {
    this.textSize.set(Math.max(10, Math.min(260, v || 44)));
    this.applyTextStyleToActive();
  }

  setTextRotate(v: number) {
    this.textRotate.set(v || 0);
    this.applyTextStyleToActive();
  }

  setTextAlign(v: CanvasTextAlign) {
    this.textAlign.set(v);
    this.applyTextStyleToActive();
  }

  setTextOpacity(v: number) {
    this.textOpacity.set(this.clamp(v, 0.1, 1));
    this.applyTextStyleToActive();
  }

  private applyTextStyleToActive() {
    const id = this.activeTextId();
    if (!id) return;

    const list = this.texts();
    const idx = list.findIndex((t) => t.id === id);
    if (idx < 0) return;

    const t = { ...list[idx] };
    t.text = (this.textDraft() || "").trim() || "Text";
    t.size = Math.max(10, this.textSize());
    t.color = this.textColor();
    t.opacity = this.clamp(this.textOpacity(), 0.05, 1);
    t.rotate = this.textRotate();
    t.bold = this.textBold();
    t.align = this.textAlign();

    const next = [...list];
    next[idx] = t;
    this.texts.set(next);

    // ✅ preview updates (text is rendered only in preview/export)
    this.renderPreview(false);
  }

  deleteActiveText() {
    const id = this.activeTextId();
    if (!id) return;

    const next = this.texts().filter((t) => t.id !== id);
    this.texts.set(next);

    const newActive = next.length ? next[next.length - 1].id : null;
    this.activeTextId.set(newActive);

    if (newActive) {
      const t = next.find((x) => x.id === newActive);
      if (t) this.syncUiFromText(t);
    }

    this.renderPreview(true);
  }

  // ===== Sticker drag (editor UI)
  onTextStickerDown(ev: PointerEvent) {
    if (this.brushMode() !== "text") return;
    ev.preventDefault();
    ev.stopPropagation();
    (ev.currentTarget as HTMLElement)?.setPointerCapture?.(ev.pointerId);

    this.textUiDragging = true;
    this.textUiOffX = ev.clientX - this.textUiX();
    this.textUiOffY = ev.clientY - this.textUiY();
  }

  onTextStickerMove(ev: PointerEvent) {
    if (!this.textUiDragging) return;
    ev.preventDefault();
    ev.stopPropagation();

    const wrap = this.editorWrap?.nativeElement;
    if (!wrap) return;

    const r = wrap.getBoundingClientRect();
    const x = ev.clientX - this.textUiOffX;
    const y = ev.clientY - this.textUiOffY;

    const nx = Math.max(8, Math.min(r.width - 8, x));
    const ny = Math.max(8, Math.min(r.height - 8, y));

    this.textUiX.set(nx);
    this.textUiY.set(ny);
  }

  onTextStickerUp(ev: PointerEvent) {
    if (!this.textUiDragging) return;
    ev.preventDefault();
    ev.stopPropagation();
    this.textUiDragging = false;

    const p = this.editorPointToImagePixel(this.textUiX(), this.textUiY());
    const id = this.activeTextId();
    if (!p || !id) return;

    const list = this.texts();
    const idx = list.findIndex((t) => t.id === id);
    if (idx < 0) return;

    const t = { ...list[idx], x: p.x, y: p.y };
    const next = [...list];
    next[idx] = t;
    this.texts.set(next);

    this.renderPreview(false);
  }

  onEditorPointerDown(ev: PointerEvent) {
    if (!this.hasImage()) return;
    if (this.brushMode() !== "text") return;

    const target = ev.target as HTMLElement;
    if (target.closest(".textTopBar") || target.closest(".textSticker")) return;

    if (!this.canAddMoreText()) return;

    this.addTextAtEvent(ev);
    const t = this.texts()[this.texts().length - 1];
    if (t) this.syncUiFromText(t);

    this.renderPreview(true);
  }

  private addTextAtEvent(ev: PointerEvent) {
    if (!this.cropper || !this.editCanvas) return;

    if (this.texts().length >= this.MAX_TEXTS) {
      alert("You can add maximum 3 text boxes.");
      return;
    }

    const p = this.eventToImagePixel(ev);
    if (!p) return;

    const item: TextItem = {
      id: crypto?.randomUUID?.() ?? String(Date.now() + Math.random()),
      text: (this.textDraft() || "").trim() || "Text",
      x: p.x,
      y: p.y,
      size: Math.max(10, this.textSize()),
      color: this.textColor(),
      opacity: this.clamp(this.textOpacity(), 0.05, 1),
      rotate: this.textRotate(),
      bold: this.textBold(),
      align: this.textAlign(),
    };

    this.texts.set([...this.texts(), item]);
    this.activeTextId.set(item.id);
  }

  private editorPointToImagePixel(px: number, py: number) {
    if (!this.cropper || !this.editCanvas) return null;
    const canvasData = this.cropper.getCanvasData?.();
    if (!canvasData) return null;

    if (
      px < canvasData.left ||
      py < canvasData.top ||
      px > canvasData.left + canvasData.width ||
      py > canvasData.top + canvasData.height
    )
      return null;

    const x = ((px - canvasData.left) / canvasData.width) * this.editCanvas.width;
    const y = ((py - canvasData.top) / canvasData.height) * this.editCanvas.height;
    return { x, y };
  }

  private imagePixelToEditorPoint(x: number, y: number) {
    if (!this.cropper || !this.editCanvas) return null;
    const canvasData = this.cropper.getCanvasData?.();
    if (!canvasData) return null;

    const px = canvasData.left + (x / this.editCanvas.width) * canvasData.width;
    const py = canvasData.top + (y / this.editCanvas.height) * canvasData.height;
    return { x: px, y: py };
  }

  // ===== Brush painting (ONLY spot/highlight/blur)
  onBrushDown(ev: PointerEvent) {
    if (!this.isStrokeBrushMode() || !this.hasImage()) return;
    ev.preventDefault();
    ev.stopPropagation();
    (ev.currentTarget as HTMLElement)?.setPointerCapture?.(ev.pointerId);

    this.setCropperFrozen(true);
    this.painting = true;
    this.pushUndoSnapshot();
    this.paintAtEvent(ev);
  }

  onBrushMove(ev: PointerEvent) {
    if (!this.isStrokeBrushMode() || !this.hasImage()) return;

    ev.preventDefault();
    ev.stopPropagation();

    const wrap = this.editorWrap?.nativeElement;
    if (wrap) {
      const r = wrap.getBoundingClientRect();
      this.cursorX.set(ev.clientX - r.left);
      this.cursorY.set(ev.clientY - r.top);
    }

    if (!this.painting) return;
    if (this.rafMove) return;

    this.rafMove = requestAnimationFrame(() => {
      this.rafMove = 0;
      this.paintAtEvent(ev);
    });
  }

  onBrushUp(ev: PointerEvent) {
    if (!this.painting) return;
    ev.preventDefault();
    ev.stopPropagation();

    this.painting = false;

    // ✅ commit painted result into cropper, keep frozen until brush off
    this.commitBrushToCropper();
    this.renderPreview(true);
  }

  private paintAtEvent(e: PointerEvent) {
    if (!this.cropper || !this.editCanvas || !this.editCtx) return;

    const wrap = this.editorWrap?.nativeElement;
    if (!wrap) return;

    const wr = wrap.getBoundingClientRect();
    const px = e.clientX - wr.left;
    const py = e.clientY - wr.top;

    const canvasData = this.cropper.getCanvasData?.();
    if (!canvasData) return;

    if (
      px < canvasData.left ||
      py < canvasData.top ||
      px > canvasData.left + canvasData.width ||
      py > canvasData.top + canvasData.height
    ) {
      return;
    }

    const nx = ((px - canvasData.left) / canvasData.width) * this.editCanvas.width;
    const ny = ((py - canvasData.top) / canvasData.height) * this.editCanvas.height;

    const radius = Math.max(6, this.brushSize() / 2);
    const strength = this.brushStrength() / 100;

    if (this.brushMode() === "spot") {
      const amt = this.healAmount() / 100;
      const tex = this.healTexture() / 100;
      this.spotHealSmart(nx, ny, radius, amt, tex);
    }

    if (this.brushMode() === "highlight") {
      this.highlight(nx, ny, radius, strength);
    }

    if (this.brushMode() === "blur") {
      const s = this.blurAmount() / 100;
      this.spotBlur(nx, ny, radius, s);
    }
  }

  private eventToImagePixel(ev: PointerEvent) {
    if (!this.cropper || !this.editCanvas) return null;

    const wrap = this.editorWrap?.nativeElement;
    if (!wrap) return null;

    const wr = wrap.getBoundingClientRect();
    const px = ev.clientX - wr.left;
    const py = ev.clientY - wr.top;

    const canvasData = this.cropper.getCanvasData?.();
    if (!canvasData) return null;

    if (
      px < canvasData.left ||
      py < canvasData.top ||
      px > canvasData.left + canvasData.width ||
      py > canvasData.top + canvasData.height
    )
      return null;

    const x = ((px - canvasData.left) / canvasData.width) * this.editCanvas.width;
    const y = ((py - canvasData.top) / canvasData.height) * this.editCanvas.height;
    return { x, y };
  }

  private commitBrushToCropper() {
    if (!this.cropper || !this.editCanvas) return;

    const d = this.cropper.getData?.();
    const box = this.cropper.getCropBoxData?.();
    const canvasData = this.cropper.getCanvasData?.();

    const dataUrl = this.editCanvas.toDataURL("image/png");
    this.cropper.replace(dataUrl, false);

    requestAnimationFrame(() => {
      try {
        if (canvasData) this.cropper.setCanvasData(canvasData);
        if (box) this.cropper.setCropBoxData(box);
        if (d) this.cropper.setData(d);
      } catch {}

      // ✅ keep frozen only for stroke tools; text should remain movable
      this.setCropperFrozen(this.isStrokeBrushMode());
    });
  }

  // ===== Spot heal (your existing functions kept)
  private spotHealSmart(
    x: number,
    y: number,
    radius: number,
    amount01: number,
    texture01: number
  ) {
    if (!this.editCanvas || !this.editCtx) return;

    const c = this.editCanvas;
    const ctx = this.editCtx;

    const r = Math.max(6, Math.round(radius));
    const pad = r * 3;

    const sx = Math.max(0, Math.floor(x) - pad);
    const sy = Math.max(0, Math.floor(y) - pad);
    const sw = Math.min(c.width - sx, pad * 2);
    const sh = Math.min(c.height - sy, pad * 2);
    if (sw <= 4 || sh <= 4) return;

    const img = ctx.getImageData(sx, sy, sw, sh);
    const d = img.data;

    const cx = x - sx;
    const cy = y - sy;

    const inner = r * 0.7;
    let tr = 0,
      tg = 0,
      tb = 0,
      tc = 0;

    for (let j = 0; j < sh; j++) {
      for (let i = 0; i < sw; i++) {
        const dx = i - cx,
          dy = j - cy;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist <= inner) {
          const idx = (j * sw + i) * 4;
          tr += d[idx];
          tg += d[idx + 1];
          tb += d[idx + 2];
          tc++;
        }
      }
    }
    if (!tc) return;
    tr /= tc;
    tg /= tc;
    tb /= tc;

    const ringR = r * 1.8;
    const candidates = 16;
    let best = { x: cx + ringR, y: cy, score: 1e18 };

    for (let k = 0; k < candidates; k++) {
      const ang = (k / candidates) * Math.PI * 2;
      const px = cx + Math.cos(ang) * ringR;
      const py = cy + Math.sin(ang) * ringR;

      const ix = Math.max(0, Math.min(sw - 1, Math.round(px)));
      const iy = Math.max(0, Math.min(sh - 1, Math.round(py)));
      const idx = (iy * sw + ix) * 4;

      const dr = d[idx] - tr;
      const dg = d[idx + 1] - tg;
      const db = d[idx + 2] - tb;
      const dist2 = dr * dr + dg * dg + db * db;

      if (dist2 < best.score) best = { x: px, y: py, score: dist2 };
    }

    const patchR = r * 1.05;
    const amt = Math.max(0.05, Math.min(1, amount01));
    const tex = Math.max(0, Math.min(1, texture01));

    const sample = (fx: number, fy: number) => {
      const ix = Math.max(0, Math.min(sw - 1, Math.round(fx)));
      const iy = Math.max(0, Math.min(sh - 1, Math.round(fy)));
      const idx = (iy * sw + ix) * 4;
      return { r: d[idx], g: d[idx + 1], b: d[idx + 2], a: d[idx + 3] };
    };

    const blur3 = (fx: number, fy: number) => {
      let sr = 0,
        sg = 0,
        sb = 0,
        cnt = 0;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const p = sample(fx + ox, fy + oy);
          sr += p.r;
          sg += p.g;
          sb += p.b;
          cnt++;
        }
      }
      return { r: sr / cnt, g: sg / cnt, b: sb / cnt };
    };

    for (let j = 0; j < sh; j++) {
      for (let i = 0; i < sw; i++) {
        const dx = i - cx,
          dy = j - cy;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > patchR) continue;

        const t = Math.max(0, 1 - dist / patchR);
        const feather = t * t * amt;

        const dstIdx = (j * sw + i) * 4;

        const sxp = best.x + (i - cx);
        const syp = best.y + (j - cy);

        const orig = { r: d[dstIdx], g: d[dstIdx + 1], b: d[dstIdx + 2] };

        const oLow = blur3(i, j);
        const sLow = blur3(sxp, syp);

        const hf = {
          r: orig.r - oLow.r,
          g: orig.g - oLow.g,
          b: orig.b - oLow.b,
        };

        let hr = sLow.r + hf.r * tex;
        let hg = sLow.g + hf.g * tex;
        let hb = sLow.b + hf.b * tex;

        hr = Math.max(0, Math.min(255, hr));
        hg = Math.max(0, Math.min(255, hg));
        hb = Math.max(0, Math.min(255, hb));

        d[dstIdx] = orig.r * (1 - feather) + hr * feather;
        d[dstIdx + 1] = orig.g * (1 - feather) + hg * feather;
        d[dstIdx + 2] = orig.b * (1 - feather) + hb * feather;
      }
    }

    ctx.putImageData(img, sx, sy);
  }

  scrollToHero() {
    const el = document.querySelector(".hero");
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  private spotBlur(x: number, y: number, radius: number, strength: number) {
    if (!this.editCanvas || !this.editCtx) return;

    const ctx = this.editCtx;

    const snap = document.createElement("canvas");
    snap.width = this.editCanvas.width;
    snap.height = this.editCanvas.height;
    const sctx = snap.getContext("2d")!;
    sctx.drawImage(this.editCanvas, 0, 0);

    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.clip();

    const blurPx = Math.max(2, radius * 0.22 * (0.45 + strength));
    ctx.filter = `blur(${blurPx}px)`;
    ctx.globalAlpha = Math.min(1, 0.75 + strength * 0.4);

    ctx.drawImage(snap, 0, 0);
    ctx.restore();
  }

  private highlight(x: number, y: number, radius: number, strength: number) {
    if (!this.editCtx) return;
    const ctx = this.editCtx;

    ctx.save();
    ctx.globalAlpha = 0.12 + strength * 0.28;
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = this.highlightColor();
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private applyEditedImageToCropper(dataUrl: string) {
    if (!this.cropper) return;

    const d = this.cropper.getData?.();
    const box = this.cropper.getCropBoxData?.();
    const canvasData = this.cropper.getCanvasData?.();

    this.cropper.replace(dataUrl, false);

    queueMicrotask(() => {
      try {
        if (canvasData) this.cropper.setCanvasData(canvasData);
        if (box) this.cropper.setCropBoxData(box);
        if (d) this.cropper.setData(d);
      } catch {}
      this.renderPreview(false);
    });
  }

  private pushUndoSnapshot() {
    if (!this.editCanvas) return;
    const now = Date.now();
    if (now - this.lastUndoSnapAt < 140) return;
    this.lastUndoSnapAt = now;

    const snap = this.editCanvas.toDataURL("image/png");
    this.brushUndo.push(snap);
    if (this.brushUndo.length > 12) this.brushUndo.shift();
  }

  undoBrush() {
    const prev = this.brushUndo.pop();
    if (!prev) return;
    this.applyEditedImageToCropper(prev);
  }

  resetBrushEdits() {
    const src = this.srcUrl();
    if (!src) return;
    this.buildEditCanvasFromUrl(src);
    this.brushUndo = [];
    this.cropper?.replace(src, false);
    queueMicrotask(() => this.renderPreview(true));
  }

  // ===== Enhance
  resetEnhance() {
    this.brightness.set(0);
    this.contrast.set(0);
    this.saturation.set(0);
    this.temperature.set(0);
    this.exposure.set(0);
    this.sharpness.set(0);
    this.vignette.set(0);
    this.enhanceEnabled.set(true);
    this.renderPreview(true);
  }

  resetAll() {
    this.resetDownloadState();
    this.setBrushMode("none");
    this.cropEnabled.set(true);
    this.applyCropEnabledState();

    if (this.cropper) {
      this.cropper.reset();
      this.flipX.set(1);
      this.flipY.set(1);
      this.zoom.set(1);
      this.ratioKey.set("free");
    }

    this.outW.set(0);
    this.outH.set(0);
    this.fillMode.set("none");
    this.solidBg.set("#ffffff");
    this.format.set("png");
    this.quality.set(0.92);

    this.brightness.set(0);
    this.contrast.set(0);
    this.saturation.set(0);
    this.temperature.set(0);
    this.exposure.set(0);
    this.sharpness.set(0);
    this.vignette.set(0);
    this.enhanceEnabled.set(true);
    this.enhanceOpen.set(false);

    this.bgRemove.set(false);

    this.brushSize.set(46);
    this.brushStrength.set(55);
    this.highlightColor.set("#ffeb3b");
    this.healAmount.set(70);
    this.healTexture.set(65);
    this.blurAmount.set(55);
    this.brushUndo = [];

    // ✅ reset text state (does NOT draw into canvas)
    this.textDraft.set("Your text");
    this.textSize.set(44);
    this.textColor.set("#ffffff");
    this.textOpacity.set(0.95);
    this.textRotate.set(0);
    this.textBold.set(true);
    this.textAlign.set("center");
    this.texts.set([]);
    this.activeTextId.set(null);

    const src = this.srcUrl();
    if (src) {
      this.buildEditCanvasFromUrl(src);
      this.cropper?.replace(src, false);
    }

    const prevOut = this.outUrl();
    if (prevOut) URL.revokeObjectURL(prevOut);
    this.outUrl.set("");
    this.outBlob.set(null);

    queueMicrotask(() => this.renderPreview(true));
  }

  // ===== Export / Preview
  async renderPreview(force = false) {
    if (!this.cropper) return;
    if (!force && !this.hasImage()) return;

    const fmt = this.format();
    const q = this.quality();
    const w = this.outW();
    const h = this.outH();

    const baseCanvas: HTMLCanvasElement = this.cropper.getCroppedCanvas({
      imageSmoothingEnabled: true,
      imageSmoothingQuality: "high",
      ...(w > 0 ? { width: w } : {}),
      ...(h > 0 ? { height: h } : {}),
    });
    if (!baseCanvas) return;

    let working = baseCanvas;

    // ⭐ AI background replace
    if (this.bgRemove()) {
      working = await this.applyPersonBgReplace(working);
    }

    const fill = this.fillMode();
    if (fill !== "none") working = this.composeWithBackground(working, fill);

    if (this.enhanceEnabled() && this.anyEnhanceActive()) working = this.applyEnhance(working);

    // ✅ IMPORTANT: draw texts ONLY at preview/export time
    working = this.drawTextsOnCanvas(working);

    this.toBlobAndUrl(working, fmt, q);
  }

  private drawTextsOnCanvas(input: HTMLCanvasElement) {
    const list = this.texts();
    if (!list.length) return input;

    const out = document.createElement("canvas");
    out.width = input.width;
    out.height = input.height;
    const ctx = out.getContext("2d")!;
    ctx.drawImage(input, 0, 0);

    // We need to map original image pixels -> cropped output pixels.
    // Use cropper.getData() to map.
    const d = this.cropper?.getData?.();
    if (!d || !this.editCanvas) return out;

    const sx = d.x || 0;
    const sy = d.y || 0;
    const sw = d.width || this.editCanvas.width;
    const sh = d.height || this.editCanvas.height;

    const scaleX = out.width / sw;
    const scaleY = out.height / sh;

    for (const t of list) {
      const ox = (t.x - sx) * scaleX;
      const oy = (t.y - sy) * scaleY;

      ctx.save();
      ctx.globalAlpha = t.opacity;

      ctx.translate(ox, oy);
      ctx.rotate((t.rotate * Math.PI) / 180);

      ctx.font = `${t.bold ? "900" : "700"} ${Math.max(10, t.size * scaleX)}px system-ui, -apple-system, Segoe UI, Roboto, Arial`;
      ctx.textAlign = t.align;
      ctx.textBaseline = "alphabetic";

      ctx.lineWidth = Math.max(2, (t.size * scaleX) * 0.09);
      ctx.strokeStyle = "rgba(0,0,0,0.45)";
      ctx.strokeText(t.text, 0, 0);

      ctx.fillStyle = t.color;
      ctx.fillText(t.text, 0, 0);

      ctx.restore();
    }

    return out;
  }

  private composeWithBackground(fg: HTMLCanvasElement, mode: "blur" | "solid") {
    const out = document.createElement("canvas");
    out.width = fg.width;
    out.height = fg.height;
    const ctx = out.getContext("2d")!;
    ctx.clearRect(0, 0, out.width, out.height);

    if (mode === "solid") {
      ctx.fillStyle = this.solidBg();
      ctx.fillRect(0, 0, out.width, out.height);
      ctx.drawImage(fg, 0, 0);
      return out;
    }

    ctx.save();
    ctx.filter = "blur(18px)";
    ctx.globalAlpha = 0.9;
    ctx.drawImage(fg, 0, 0, out.width, out.height);
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.restore();

    ctx.drawImage(fg, 0, 0);
    return out;
  }

  private applyEnhance(input: HTMLCanvasElement) {
    const out = document.createElement("canvas");
    out.width = input.width;
    out.height = input.height;
    const ctx = out.getContext("2d")!;
    ctx.clearRect(0, 0, out.width, out.height);

    const bright = 1 + this.brightness() / 100;
    const cont = 1 + this.contrast() / 100;
    const sat = 1 + this.saturation() / 100;
    const exp = 1 + this.exposure() / 150;
    const temp = this.temperature();

    ctx.save();
    ctx.filter = `brightness(${bright * exp}) contrast(${cont}) saturate(${sat})`;
    ctx.drawImage(input, 0, 0);
    ctx.restore();

    if (temp !== 0) {
      ctx.save();
      const a = Math.min(0.28, Math.abs(temp) / 350);
      ctx.globalAlpha = a;
      ctx.globalCompositeOperation = "overlay";
      ctx.fillStyle = temp > 0 ? "#ffb36b" : "#78b9ff";
      ctx.fillRect(0, 0, out.width, out.height);
      ctx.restore();
    }

    const sharp = this.sharpness();
    if (sharp > 0) this.applyUnsharpMask(out, Math.min(2.0, sharp / 50), Math.min(0.6, sharp / 180));

    const vig = this.vignette();
    if (vig > 0) this.applyVignette(out, vig);

    return out;
  }

  private applyUnsharpMask(canvas: HTMLCanvasElement, radius = 1.2, amount = 0.35) {
    const w = canvas.width;
    const h = canvas.height;
    const ctx = canvas.getContext("2d")!;
    const src = ctx.getImageData(0, 0, w, h);

    const tmp = document.createElement("canvas");
    tmp.width = w;
    tmp.height = h;
    const tctx = tmp.getContext("2d")!;
    tctx.filter = `blur(${radius}px)`;
    tctx.drawImage(canvas, 0, 0);

    const blur = tctx.getImageData(0, 0, w, h);
    const d = src.data;
    const b = blur.data;

    for (let i = 0; i < d.length; i += 4) {
      d[i] = this.clamp8(d[i] + amount * (d[i] - b[i]));
      d[i + 1] = this.clamp8(d[i + 1] + amount * (d[i + 1] - b[i + 1]));
      d[i + 2] = this.clamp8(d[i + 2] + amount * (d[i + 2] - b[i + 2]));
    }
    ctx.putImageData(src, 0, 0);
  }

  private applyVignette(canvas: HTMLCanvasElement, strength: number) {
    const ctx = canvas.getContext("2d")!;
    const w = canvas.width;
    const h = canvas.height;
    const alpha = Math.min(0.55, strength / 180);

    const grd = ctx.createRadialGradient(
      w / 2,
      h / 2,
      Math.min(w, h) * 0.2,
      w / 2,
      h / 2,
      Math.max(w, h) * 0.75
    );
    grd.addColorStop(0, `rgba(0,0,0,0)`);
    grd.addColorStop(1, `rgba(0,0,0,${alpha})`);

    ctx.save();
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  private clamp8(v: number) {
    return Math.max(0, Math.min(255, Math.round(v)));
  }

  private toBlobAndUrl(canvas: HTMLCanvasElement, fmt: OutFormat, q: number) {
    const mime = fmt === "png" ? "image/png" : fmt === "jpeg" ? "image/jpeg" : "image/webp";

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        this.outBlob.set(blob);
        const prev = this.outUrl();
        if (prev) URL.revokeObjectURL(prev);
        this.outUrl.set(URL.createObjectURL(blob));
      },
      mime,
      fmt === "png" ? undefined : q
    );
  }

  private resetDownloadState() {
    this.downloadModalOpen.set(false);
    this.downloadProgress.set(0);
    this.downloadMessage.set("Preparing download...");
    this.downloadInProgress.set(false);
    this.downloadDone.set(false);
  }

  closeDownloadModal() {
    if (this.downloadInProgress()) return;
    this.downloadModalOpen.set(false);
  }

  private sleep(ms: number) {
    return new Promise((resolve) => window.setTimeout(resolve, ms));
  }

  async download() {
    const url = this.outUrl();
    if (!url || this.downloadInProgress()) return;

    const base = this.fileName()?.replace(/\.[^/.]+$/, "") || "cropped-image";
    const ext = this.format() === "jpeg" ? "jpg" : this.format();

    this.downloadModalOpen.set(true);
    this.downloadInProgress.set(true);
    this.downloadDone.set(false);
    this.downloadProgress.set(0);
    this.downloadMessage.set("Preparing your file...");

    const steps = [12, 24, 37, 52, 68, 84, 96];
    for (const value of steps) {
      await this.sleep(280);
      this.downloadProgress.set(value);
      this.downloadMessage.set(value < 60 ? "Optimizing export..." : "Finalizing secure download...");
    }

    const a = document.createElement("a");
    a.href = url;
    a.download = `${base}-crop.${ext}`;
    a.click();

    this.downloadProgress.set(100);
    this.downloadMessage.set("Download started successfully.");
    this.downloadInProgress.set(false);
    this.downloadDone.set(true);

    window.setTimeout(() => {
      if (!this.downloadInProgress()) this.downloadModalOpen.set(false);
    }, 700);
  }

  copyResult() {
    const blob = this.outBlob();
    if (!blob || !(navigator as any).clipboard?.write) return;
    const item = new ClipboardItem({ [blob.type]: blob });
    (navigator as any).clipboard.write([item]).catch(() => {});
  }

  clearAll() {
    this.resetDownloadState();
    this.setBrushMode("none");
    this.destroyCropper();

    const s = this.srcUrl();
    const o = this.outUrl();
    if (s) URL.revokeObjectURL(s);
    if (o) URL.revokeObjectURL(o);

    this.srcUrl.set("");
    this.outUrl.set("");
    this.outBlob.set(null);
    this.fileName.set("");

    this.ratioKey.set("free");
    this.zoom.set(1);
    this.flipX.set(1);
    this.flipY.set(1);
    this.outW.set(0);
    this.outH.set(0);
    this.fillMode.set("none");

    this.resetEnhance();

    this.brushUndo = [];
    this.editCanvas = null;
    this.editCtx = null;

    this.texts.set([]);
    this.activeTextId.set(null);

    if (this.fileEl?.nativeElement) this.fileEl.nativeElement.value = "";
  }

  // ===== Global guards
  @HostListener("wheel", ["$event"])
  onWheelGlobal(ev: WheelEvent) {
    if (!this.isStrokeBrushMode()) return;
    const el = this.editorWrap?.nativeElement;
    if (!el) return;
    if (ev.composedPath().includes(el)) {
      ev.preventDefault();
      ev.stopPropagation();
    }
  }

  @HostListener("touchmove", ["$event"])
  onTouchMoveGlobal(ev: TouchEvent) {
    if (!this.isStrokeBrushMode()) return;
    const el = this.editorWrap?.nativeElement;
    if (!el) return;
    if (ev.composedPath().includes(el)) {
      ev.preventDefault();
      ev.stopPropagation();
    }
  }

  @HostListener("gesturestart", ["$event"])
  onGestureStart(ev: any) {
    if (!this.isStrokeBrushMode()) return;
    ev.preventDefault?.();
    ev.stopPropagation?.();
  }

  // ===== Background remove (unchanged, kept)
  private async ensureSeg() {
    if (this.seg) return;

    this.seg = new SelfieSegmentation({
      locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation/${file}`,
    });

    this.seg.setOptions({ modelSelection: 1 });

    this.seg.onResults((res: any) => {
      const mask = document.createElement("canvas");
      mask.width = res.segmentationMask.width;
      mask.height = res.segmentationMask.height;
      const mctx = mask.getContext("2d")!;
      mctx.drawImage(res.segmentationMask, 0, 0);
      this.lastMaskCanvas = mask;
      this.segBusy = false;
    });
  }

  private async applyPersonBgReplace(input: HTMLCanvasElement) {
    await this.ensureSeg();
    if (!this.seg) return input;
    if (this.segBusy) return input;

    this.segBusy = true;
    await this.seg.send({ image: input });

    const maskCanvas = this.lastMaskCanvas;
    if (!maskCanvas) return input;

    const out = document.createElement("canvas");
    out.width = input.width;
    out.height = input.height;
    const ctx = out.getContext("2d")!;

    ctx.fillStyle = this.solidBg();
    ctx.fillRect(0, 0, out.width, out.height);

    const tmp = document.createElement("canvas");
    tmp.width = out.width;
    tmp.height = out.height;
    const tctx = tmp.getContext("2d")!;

    tctx.drawImage(input, 0, 0);
    tctx.globalCompositeOperation = "destination-in";
    tctx.drawImage(maskCanvas, 0, 0, out.width, out.height);

    ctx.drawImage(tmp, 0, 0);

    return out;
  }

  private clamp(n: number, a: number, b: number) {
    return Math.max(a, Math.min(b, n));
  }

  // ✅ Zoom buttons that work even while spot tool is ON
  spotZoomBy(delta: number) {
    if (!this.cropper) return;
    this.cropper.zoom(delta);
    this.zoom.set(this.clamp(this.zoom() + delta, 0.2, 3));
    this.cropper.setDragMode("none");
  }

  spotZoomReset() {
    if (!this.cropper) return;
    this.cropper.zoomTo(1);
    this.zoom.set(1);
    this.cropper.setDragMode("none");
  }
}
