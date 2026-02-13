import { CommonModule } from "@angular/common";
import {
  Component,
  ElementRef,
  ViewChild,
  ViewChildren,
  QueryList,
  computed,
  effect,
  signal,
} from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterModule } from "@angular/router";

type FitMode = "contain" | "cover";
type BgMode = "transparent" | "solid" | "gradient";
type Mode = "image" | "custom" | "imageText";
type Mask = "square" | "rounded" | "circle" | "squircle" | "hex";
type FontFamily = "system" | "inter" | "poppins" | "mono";

type PreviewBg = "checker" | "dark" | "light";
type DragTarget = "none" | "icon" | "brand" | "domain";
type Rect = { x: number; y: number; w: number; h: number };

@Component({
  standalone: true,
  selector: "app-logo-maker-page",
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: "./logo-maker.page.html",
  styleUrls: ["./logo-maker.page.scss"],
})
export class LogoMakerPage {
  @ViewChild("canvas", { static: true }) canvasRef!: ElementRef<HTMLCanvasElement>;
  @ViewChildren("thumb") thumbsRef!: QueryList<ElementRef<HTMLCanvasElement>>;

  // =========================
  // CORE SETTINGS
  // =========================
  size = signal<number>(512);
  fit = signal<FitMode>("contain");

  bgMode = signal<BgMode>("gradient");
  bgSolid = signal<string>("#0b1220");
  bgGrad1 = signal<string>("#0b1220");
  bgGrad2 = signal<string>("#1e3a8a");

  padding = signal<number>(56);
  corner = signal<number>(92);
  shadow = signal<boolean>(true);

  // =========================
  // MODE + MASK
  // =========================
  mode = signal<Mode>("custom"); // default: always visible
  mask = signal<Mask>("squircle");
  maskRadius = signal<number>(74);

  // =========================
  // PREVIEW UI ONLY
  // =========================
  previewBg = signal<PreviewBg>("checker");
  showSafeArea = signal<boolean>(true);

  // =========================
  // CUSTOM ICON
  // =========================
  iconText = signal<string>("SU"); // default shows immediately
  iconScale = signal<number>(0.70);
  iconTextWeight = signal<number>(800);
  iconTextColor = signal<string>("#ffffff");

  // draggable offsets (normalized)
  iconX = signal<number>(0);
  iconY = signal<number>(-0.08);

  // =========================
  // BRAND TEXT
  // =========================
  showText = signal<boolean>(true);
  brandText = signal<string>("SmartUtilitiesAI");
  textSize = signal<number>(52);
  textWeight = signal<number>(700);
  textColor = signal<string>("#ffffff");
  textOpacity = signal<number>(0.92);
  textStroke = signal<boolean>(true);

  // draggable normalized position
  brandX = signal<number>(0);
  brandY = signal<number>(0.82);

  // =========================
  // DOMAIN LINE
  // =========================
  showDomain = signal<boolean>(true);
  domainText = signal<string>("smartutilitiesai.com");
  domainX = signal<number>(0);
  domainY = signal<number>(0.90);

  fontFamily = signal<FontFamily>("system");
  italic = signal<boolean>(false);
  letterSpacing = signal<number>(0);

  // =========================
  // IMAGE STATE
  // =========================
  private imgEl: HTMLImageElement | null = null;
  hasImage = signal<boolean>(false);
  imgName = signal<string>("");

  // =========================
  // UI
  // =========================
  exportInfo = computed(() => `${this.size()}×${this.size()} PNG`);

  // =========================
  // LIVE RENDER
  // =========================
  private rafId: number | null = null;
  private scheduleRender() {
    if (this.rafId != null) return;
    this.rafId = requestAnimationFrame(() => {
      this.rafId = null;
      this.render();
      this.renderThumbs();
    });
  }

  private forceFirstPaint() {
    this.render();
    this.renderThumbs();

    requestAnimationFrame(() => {
      this.render();
      this.renderThumbs();
    });

    setTimeout(() => {
      this.render();
      this.renderThumbs();
    }, 60);
  }

  ngAfterViewInit(): void {
    this.thumbsRef?.changes?.subscribe(() => this.scheduleRender());

    effect(() => {
      // track
      this.size(); this.fit();
      this.bgMode(); this.bgSolid(); this.bgGrad1(); this.bgGrad2();
      this.padding(); this.corner(); this.shadow();
      this.mode(); this.mask(); this.maskRadius();
      this.previewBg(); this.showSafeArea();

      this.iconText(); this.iconScale(); this.iconTextWeight(); this.iconTextColor();
      this.iconX(); this.iconY();

      this.showText(); this.brandText(); this.textSize(); this.textWeight();
      this.textColor(); this.textOpacity(); this.textStroke();
      this.brandX(); this.brandY();

      this.showDomain(); this.domainText();
      this.domainX(); this.domainY();

      this.fontFamily(); this.italic(); this.letterSpacing();
      this.hasImage(); this.imgName();

      // ensure visible default
      if (this.mode() === "custom" && (!this.iconText() || !this.iconText().trim())) {
        this.iconText.set("SU");
      }

      this.scheduleRender();
    });

    this.forceFirstPaint();
  }

  ionViewDidEnter() {
    this.forceFirstPaint();
  }

  // =========================
  // FILE HANDLING
  // =========================
  onPickFile(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    this.imgName.set(file.name);

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        this.imgEl = img;
        this.hasImage.set(true);
        if (this.mode() === "custom") this.mode.set("imageText");
        this.forceFirstPaint();
      };
      img.onerror = () => {
        this.imgEl = null;
        this.hasImage.set(false);
        this.forceFirstPaint();
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);

    input.value = "";
  }

  clearImage() {
    this.imgEl = null;
    this.hasImage.set(false);
    this.imgName.set("");
    this.forceFirstPaint();
  }

  resetAll() {
    this.size.set(512);
    this.fit.set("contain");

    this.bgMode.set("gradient");
    this.bgSolid.set("#0b1220");
    this.bgGrad1.set("#0b1220");
    this.bgGrad2.set("#1e3a8a");

    this.padding.set(56);
    this.corner.set(92);
    this.shadow.set(true);

    this.mode.set("custom");
    this.mask.set("squircle");
    this.maskRadius.set(74);

    this.previewBg.set("checker");
    this.showSafeArea.set(true);

    this.iconText.set("SU");
    this.iconScale.set(0.70);
    this.iconTextWeight.set(800);
    this.iconTextColor.set("#ffffff");
    this.iconX.set(0);
    this.iconY.set(-0.08);

    this.showText.set(true);
    this.brandText.set("SmartUtilitiesAI");
    this.textSize.set(52);
    this.textWeight.set(700);
    this.textColor.set("#ffffff");
    this.textOpacity.set(0.92);
    this.textStroke.set(true);
    this.brandX.set(0);
    this.brandY.set(0.82);

    this.showDomain.set(true);
    this.domainText.set("smartutilitiesai.com");
    this.domainX.set(0);
    this.domainY.set(0.90);

    this.fontFamily.set("system");
    this.italic.set(false);
    this.letterSpacing.set(0);

    this.forceFirstPaint();
  }

  // =========================
  // DRAG / WHEEL (FIX for your HTML)
  // =========================
  private dragTarget: DragTarget = "none";
  private dragging = false;
  private lastPx = { x: 0, y: 0 };
  private activePointerId: number | null = null;

  // hit boxes, computed in render()
  private hit: Record<Exclude<DragTarget, "none">, Rect | null> = {
    icon: null,
    brand: null,
    domain: null,
  };

  onCanvasPointerDown(ev: PointerEvent) {
    const c = this.canvasRef?.nativeElement;
    if (!c) return;

    const p = this.canvasPoint(ev);
    this.lastPx = p;

    // decide what user clicked
    const t = this.pickTarget(p.x, p.y);
    if (t === "none") return;

    this.dragTarget = t;
    this.dragging = true;
    this.activePointerId = ev.pointerId;

    try { c.setPointerCapture(ev.pointerId); } catch {}
    ev.preventDefault();
  }

  onCanvasPointerMove(ev: PointerEvent) {
    if (!this.dragging) return;
    if (this.activePointerId != null && ev.pointerId !== this.activePointerId) return;

    const p = this.canvasPoint(ev);
    const dx = p.x - this.lastPx.x;
    const dy = p.y - this.lastPx.y;
    this.lastPx = p;

    const S = this.canvasRef.nativeElement.width || 512;

    // normalize movement
    const nx = dx / (S * 0.18);
    const ny = dy / (S * 0.18);

    if (this.dragTarget === "icon") {
      this.iconX.set(this.clamp(this.iconX() + nx, -1.5, 1.5));
      this.iconY.set(this.clamp(this.iconY() + ny, -1.5, 1.5));
    } else if (this.dragTarget === "brand") {
      this.brandX.set(this.clamp(this.brandX() + nx, -1.5, 1.5));
      this.brandY.set(this.clamp(this.brandY() + (dy / S), 0.45, 0.98));
    } else if (this.dragTarget === "domain") {
      this.domainX.set(this.clamp(this.domainX() + nx, -1.5, 1.5));
      this.domainY.set(this.clamp(this.domainY() + (dy / S), 0.50, 0.99));
    }

    this.scheduleRender();
    ev.preventDefault();
  }

  onCanvasPointerUp() {
    this.dragging = false;
    this.dragTarget = "none";
    this.activePointerId = null;
  }

  onCanvasWheel(ev: WheelEvent) {
    // zoom icon scale when wheel over icon area
    const c = this.canvasRef?.nativeElement;
    if (!c) return;

    const p = this.canvasPoint(ev);
    const overIcon = this.isInsideRect(p.x, p.y, this.hit.icon);

    if (!overIcon) return;

    const delta = ev.deltaY;
    const step = delta > 0 ? -0.02 : 0.02;
    this.iconScale.set(this.clamp(this.iconScale() + step, 0.45, 0.92));
    this.scheduleRender();

    ev.preventDefault();
  }

  private canvasPoint(ev: MouseEvent | PointerEvent | WheelEvent) {
    const c = this.canvasRef.nativeElement;
    const rect = c.getBoundingClientRect();
    const scaleX = c.width / rect.width;
    const scaleY = c.height / rect.height;
    return {
      x: (ev.clientX - rect.left) * scaleX,
      y: (ev.clientY - rect.top) * scaleY,
    };
  }

  private pickTarget(x: number, y: number): DragTarget {
    // priority: icon > brand > domain
    if (this.isInsideRect(x, y, this.hit.icon)) return "icon";
    if (this.isInsideRect(x, y, this.hit.brand)) return "brand";
    if (this.isInsideRect(x, y, this.hit.domain)) return "domain";
    return "none";
  }

  private isInsideRect(x: number, y: number, r: Rect | null) {
    if (!r) return false;
    return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  }

  // =========================
  // MAIN RENDER
  // =========================
  render() {
    const canvas = this.canvasRef?.nativeElement;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const S = Math.max(64, Math.min(2048, Number(this.size() || 512)));
    canvas.width = S;
    canvas.height = S;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, S, S);

    // reset hitboxes each frame
    this.hit.icon = this.hit.brand = this.hit.domain = null;

    // export bg
    this.drawBackground(ctx, S);

    const pad = Math.max(0, Math.min(S * 0.30, Number(this.padding() || 0)));
    const inner = { x: pad, y: pad, w: S - pad * 2, h: S - pad * 2 };

    // safe area
    if (this.showSafeArea()) {
      ctx.save();
      ctx.strokeStyle = "rgba(255,255,255,0.14)";
      ctx.lineWidth = Math.max(1, Math.round(S * 0.003));
      ctx.setLineDash([Math.round(S * 0.03), Math.round(S * 0.02)]);
      ctx.strokeRect(inner.x, inner.y, inner.w, inner.h);
      ctx.restore();
    }

    // mask clip for icon area
    ctx.save();
    this.beginMaskPath(ctx, inner.x, inner.y, inner.w, inner.h, this.mask(), this.maskRadius());
    ctx.clip();

    // shadow inside icon area
    if (this.shadow()) {
      ctx.shadowColor = "rgba(0,0,0,0.25)";
      ctx.shadowBlur = Math.round(S * 0.035);
      ctx.shadowOffsetY = Math.round(S * 0.01);
    } else {
      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
    }

    const m = this.mode();
    if (m === "custom") {
      this.drawCustomIcon(ctx, inner, S);
    } else {
      if (this.imgEl) this.drawImage(ctx, this.imgEl, inner.x, inner.y, inner.w, inner.h, this.fit());
      else if (m === "imageText") this.drawCustomIcon(ctx, inner, S); // fallback
      else this.drawPlaceholder(ctx, inner.x, inner.y, inner.w, inner.h);
    }

    ctx.restore();

    // brand + domain (outside clipping)
    this.drawBrandAndDomain(ctx, S);

    // OPTIONAL: visual hitboxes while dragging (debug-friendly)
    // this.drawHitDebug(ctx);
  }

  private renderThumbs() {
    const src = this.canvasRef?.nativeElement;
    if (!src) return;

    const thumbs = this.thumbsRef?.toArray?.() ?? [];
    if (!thumbs.length) return;

    const sizes = [64, 96, 128, 160];
    thumbs.forEach((ref, i) => {
      const c = ref.nativeElement;
      const s = sizes[i] ?? 96;
      c.width = s;
      c.height = s;
      const ctx = c.getContext("2d");
      if (!ctx) return;
      ctx.clearRect(0, 0, s, s);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(src, 0, 0, s, s);
      ctx.strokeStyle = "rgba(255,255,255,0.18)";
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, s - 2, s - 2);
    });
  }

  // =========================
  // BACKGROUND
  // =========================
  private drawBackground(ctx: CanvasRenderingContext2D, S: number) {
    const mode = this.bgMode();
    if (mode === "transparent") return;

    const r = Math.max(0, Math.min(S * 0.25, Number(this.corner() || 0)));

    ctx.save();
    this.roundRect(ctx, 0, 0, S, S, r);
    ctx.clip();

    if (mode === "solid") {
      ctx.fillStyle = this.bgSolid();
      ctx.fillRect(0, 0, S, S);
    } else {
      const g = ctx.createLinearGradient(0, 0, S, S);
      g.addColorStop(0, this.bgGrad1());
      g.addColorStop(1, this.bgGrad2());
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, S, S);
    }

    ctx.restore();
  }

  // =========================
  // ICON MASK
  // =========================
  private beginMaskPath(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    mask: Mask,
    radiusPx: number
  ) {
    ctx.beginPath();
    const minSide = Math.min(w, h);
    const r = Math.max(0, Math.min(radiusPx, minSide / 2));

    if (mask === "square") {
      ctx.rect(x, y, w, h);
      return;
    }

    if (mask === "circle") {
      const cx = x + w / 2;
      const cy = y + h / 2;
      const rr = Math.min(w, h) / 2;
      ctx.arc(cx, cy, rr, 0, Math.PI * 2);
      return;
    }

    if (mask === "rounded") {
      this.roundRect(ctx, x, y, w, h, r);
      return;
    }

    if (mask === "squircle") {
      const rr = Math.max(r, minSide * 0.22);
      this.roundRect(ctx, x, y, w, h, rr);
      return;
    }

    // hex
    const cx = x + w / 2;
    const cy = y + h / 2;
    const R = Math.min(w, h) / 2;
    const inset = Math.max(0, Math.min(minSide * 0.06, r * 0.35));
    const rr = R - inset;

    for (let i = 0; i < 6; i++) {
      const ang = (Math.PI / 3) * i - Math.PI / 6;
      const px = cx + rr * Math.cos(ang);
      const py = cy + rr * Math.sin(ang);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  // =========================
  // IMAGE DRAW
  // =========================
  private drawImage(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    x: number,
    y: number,
    w: number,
    h: number,
    fit: FitMode
  ) {
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    if (!iw || !ih) return;

    const scale = fit === "cover" ? Math.max(w / iw, h / ih) : Math.min(w / iw, h / ih);
    const sw = iw * scale;
    const sh = ih * scale;

    const dx = x + (w - sw) / 2;
    const dy = y + (h - sh) / 2;

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, dx, dy, sw, sh);
    ctx.restore();
  }

  private drawPlaceholder(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.18)";
    ctx.lineWidth = Math.max(2, Math.round(Math.min(w, h) * 0.01));
    ctx.setLineDash([10, 10]);
    ctx.strokeRect(x, y, w, h);
    ctx.setLineDash([]);

    ctx.fillStyle = "rgba(255,255,255,0.70)";
    ctx.font = `700 ${Math.max(14, Math.round(Math.min(w, h) * 0.06))}px system-ui, -apple-system, Segoe UI, Roboto, Arial`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Upload image • or use Custom", x + w / 2, y + h / 2);
    ctx.restore();
  }

  // =========================
  // CUSTOM ICON DRAW + HITBOX
  // =========================
  private drawCustomIcon(ctx: CanvasRenderingContext2D, inner: Rect, S: number) {
    const text = (this.iconText() || "").trim() || "SU";
    const scale = this.clamp(Number(this.iconScale() || 0.7), 0.45, 0.92);
    const weight = this.clamp(Number(this.iconTextWeight() || 800), 500, 900);
    const px = Math.round(Math.min(inner.w, inner.h) * scale);

    const cx = inner.x + inner.w / 2 + this.iconX() * inner.w * 0.18;
    const cy = inner.y + inner.h / 2 + this.iconY() * inner.h * 0.18;

    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "rgba(0,0,0,0.22)";
    ctx.shadowBlur = Math.round(S * 0.018);
    ctx.shadowOffsetY = Math.round(S * 0.006);

    ctx.fillStyle = this.iconTextColor();
    ctx.font = `${weight} ${px}px ${this.fontStack()}`;
    ctx.fillText(text, cx, cy);

    // hitbox (approx)
    const mw = ctx.measureText(text).width;
    const mh = px * 0.9;
    this.hit.icon = { x: cx - mw / 2 - 18, y: cy - mh / 2 - 18, w: mw + 36, h: mh + 36 };

    ctx.restore();
  }

  // =========================
  // BRAND + DOMAIN + HITBOX
  // =========================
  private drawBrandAndDomain(ctx: CanvasRenderingContext2D, S: number) {
    const italic = this.italic() ? "italic " : "";
    const ls = Number(this.letterSpacing() || 0);

    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "rgba(0,0,0,0.22)";
    ctx.shadowBlur = Math.round(S * 0.015);
    ctx.shadowOffsetY = Math.round(S * 0.006);

    // brand
    if (this.showText()) {
      const brand = (this.brandText() || "").trim();
      if (brand) {
        const brandPx = Math.max(10, Math.min(S * 0.18, Number(this.textSize() || 48)));
        const weight = this.clamp(Number(this.textWeight() || 700), 300, 900);
        const a = this.clamp(Number(this.textOpacity() || 1), 0.1, 1);

        const bx = (S / 2) + this.brandX() * (S * 0.18);
        const by = this.clamp(this.brandY(), 0.45, 0.98) * S;

        ctx.font = `${italic}${weight} ${Math.round(brandPx)}px ${this.fontStack()}`;
        ctx.fillStyle = this.withAlpha(this.textColor(), a);

        if (this.textStroke()) {
          ctx.lineWidth = Math.max(2, Math.round(brandPx * 0.08));
          ctx.strokeStyle = "rgba(0,0,0,0.35)";
          this.fillTextWithLetterSpacing(ctx, brand, bx, by, ls, true);
        }
        this.fillTextWithLetterSpacing(ctx, brand, bx, by, ls, false);

        // hitbox
        const mw = ctx.measureText(brand).width + Math.abs(ls) * Math.max(0, brand.length - 1);
        const mh = brandPx * 0.9;
        this.hit.brand = { x: bx - mw / 2 - 16, y: by - mh / 2 - 12, w: mw + 32, h: mh + 24 };
      }
    }

    // domain
    if (this.showDomain()) {
      const domain = (this.domainText() || "").trim();
      if (domain) {
        const brandPx = Math.max(10, Math.min(S * 0.18, Number(this.textSize() || 48)));
        const a = this.clamp(Number(this.textOpacity() || 1), 0.1, 1);

        const dx = (S / 2) + this.domainX() * (S * 0.18);
        const dy = this.clamp(this.domainY(), 0.50, 0.99) * S;

        ctx.font = `${italic}600 ${Math.round(brandPx * 0.42)}px ${this.fontStack()}`;
        ctx.fillStyle = this.withAlpha(this.textColor(), Math.max(0.12, a * 0.78));

        const dls = Math.max(-1, ls * 0.5);
        this.fillTextWithLetterSpacing(ctx, domain, dx, dy, dls, false);

        const mw = ctx.measureText(domain).width + Math.abs(dls) * Math.max(0, domain.length - 1);
        const mh = brandPx * 0.42 * 0.95;
        this.hit.domain = { x: dx - mw / 2 - 14, y: dy - mh / 2 - 10, w: mw + 28, h: mh + 20 };
      }
    }

    ctx.restore();
  }

  private fillTextWithLetterSpacing(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    spacingPx: number,
    stroke: boolean
  ) {
    if (!text || spacingPx === 0) {
      stroke ? ctx.strokeText(text, x, y) : ctx.fillText(text, x, y);
      return;
    }

    const chars = [...text];
    const widths = chars.map((ch) => ctx.measureText(ch).width);
    const total = widths.reduce((a, b) => a + b, 0) + spacingPx * (chars.length - 1);

    let cx = x - total / 2;
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      const w = widths[i];
      const px = cx + w / 2;
      stroke ? ctx.strokeText(ch, px, y) : ctx.fillText(ch, px, y);
      cx += w + spacingPx;
    }
  }

  private fontStack(): string {
    const ff = this.fontFamily();
    if (ff === "inter") return `Inter, system-ui, -apple-system, Segoe UI, Roboto, Arial`;
    if (ff === "poppins") return `Poppins, system-ui, -apple-system, Segoe UI, Roboto, Arial`;
    if (ff === "mono") return `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
    return `system-ui, -apple-system, Segoe UI, Roboto, Arial`;
  }

  // =========================
  // DOWNLOAD
  // =========================
  downloadPng() {
    const canvas = this.canvasRef.nativeElement;
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `logo-${this.size()}x${this.size()}.png`;
      a.click();
      URL.revokeObjectURL(url);
    }, "image/png");
  }

  downloadSvgWrapper() {
    const canvas = this.canvasRef.nativeElement;
    const pngData = canvas.toDataURL("image/png");
    const S = canvas.width;

    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">
  <image href="${pngData}" width="${S}" height="${S}" />
</svg>`;

    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `logo-${S}x${S}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // =========================
  // HELPERS
  // =========================
  private roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
    const rr = Math.max(0, Math.min(r, Math.min(w, h) / 2));
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  private withAlpha(hex: string, alpha: number) {
    const h = (hex || "#ffffff").replace("#", "").trim();
    const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h.padEnd(6, "f").slice(0, 6);
    const r = parseInt(full.slice(0, 2), 16);
    const g = parseInt(full.slice(2, 4), 16);
    const b = parseInt(full.slice(4, 6), 16);
    return `rgba(${r},${g},${b},${alpha})`;
  }

  private clamp(n: number, a: number, b: number) {
    return Math.max(a, Math.min(b, n));
  }
}
