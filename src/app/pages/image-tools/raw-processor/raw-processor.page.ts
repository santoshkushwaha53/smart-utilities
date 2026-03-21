// =========================================================
// FILE: src/app/pages/image-tools/raw-processor/raw-processor.page.ts
// (FULL REPLACE)
// =========================================================

import { CommonModule } from "@angular/common";
import { Component, OnDestroy, computed, effect, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterModule } from "@angular/router";
import JSZip from "jszip";

type OutputFormat = "jpg" | "png" | "webp";
type WMPos =
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right"
  | "center";

type ItemState = "queued" | "processing" | "done" | "error";

type ImgItem = {
  id: string;
  file: File;
  name: string;

  inBytes: number;
  inType: string;
  inUrl?: string;

  state: ItemState;
  progress: number;
  statusText: string;
  error?: string;

  outBlob?: Blob;
  outUrl?: string;
  outName?: string;
  outBytes?: number;
};

type DrawableImage = ImageBitmap | HTMLImageElement | HTMLCanvasElement;

const uid = () => Math.random().toString(16).slice(2) + Date.now().toString(16);

const fmtBytes = (n: number) => {
  if (!Number.isFinite(n) || n <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(i === 0 ? 0 : 2)} ${units[i]}`;
};

@Component({
  standalone: true,
  selector: "app-raw-processor-page",
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: "./raw-processor.page.html",
  styleUrls: ["./raw-processor.page.scss"],
})
export class RawProcessorPage implements OnDestroy {
  // preview / drag state
  previewUrl = signal<string | null>(null);
  previewBusy = signal<boolean>(false);
  dragOver = signal<boolean>(false);

  // device limits
  maxFiles = computed(() => (this.isMobileLike() ? 10 : 50));

  // queue
  items = signal<ImgItem[]>([]);
  selectedId = signal<string | null>(null);
  busy = signal<boolean>(false);

  // output settings
  outFormat = signal<OutputFormat>("jpg");
  quality = signal<number>(0.86);
  keepOriginalName = signal<boolean>(true);

  // watermark settings
  wmEnabled = signal<boolean>(true);
  wmText = signal<string>("SmartUtilitiesAI");
  wmSize = signal<number>(28);
  wmOpacity = signal<number>(0.28);
  wmRotate = signal<number>(-20);
  wmPos = signal<WMPos>("bottom-right");
  wmMargin = signal<number>(18);

  // watermark image
  wmImageFile = signal<File | null>(null);
  wmImageUrl = signal<string | null>(null);
  wmImageScale = signal<number>(0.18);
  wmImageMode = signal<"text" | "image">("text");

  // derived
  selected = computed(() => {
    const id = this.selectedId();
    return this.items().find((x) => x.id === id) ?? null;
  });

  hasItems = computed(() => this.items().length > 0);
  hasSelection = computed(() => !!this.selected());
  hasDone = computed(() => this.items().some((x) => x.state === "done"));
  canConvert = computed(() => this.hasItems() && !this.busy());

  queuedCount = computed(() => this.items().filter((x) => x.state === "queued").length);
  doneCount = computed(() => this.items().filter((x) => x.state === "done").length);

  totalInBytes = computed(() => this.items().reduce((sum, item) => sum + item.inBytes, 0));
  totalOutBytes = computed(() => this.items().reduce((sum, item) => sum + (item.outBytes ?? 0), 0));

  savingsText = computed(() => {
    const input = this.totalInBytes();
    const output = this.totalOutBytes();
    const done = this.doneCount();

    if (!done) return "Ready for batch processing";
    if (!input || !output) return "Files processed";

    const diff = input - output;
    const pct = Math.round((Math.abs(diff) / input) * 100);

    return diff >= 0 ? `${pct}% smaller so far` : `${pct}% larger so far`;
  });

  formatLabel = computed(() => {
    const fmt = this.outFormat();
    if (fmt === "jpg") return "JPG (smaller size)";
    if (fmt === "webp") return "WebP (modern + efficient)";
    return "PNG (lossless)";
  });

  // ImageMagick WASM (best-effort RAW fallback)
  private magickReady = false;
  private Magick: any = null;
  private MagickFormat: any = null;

  // preview throttle / cleanup
  private previewRaf = 0;
  private previewToken = 0;

  constructor() {
    effect(
      () => {
        const sel = this.selected();
        this.outFormat();
        this.quality();
        this.wmEnabled();
        this.wmText();
        this.wmSize();
        this.wmOpacity();
        this.wmRotate();
        this.wmPos();
        this.wmMargin();
        this.wmImageMode();
        this.wmImageUrl();
        this.wmImageScale();

        if (!sel?.file) {
          this.setPreviewUrl(null);
          return;
        }

        this.schedulePreviewRender();
      },
      { allowSignalWrites: true }
    );
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.previewRaf);

    const preview = this.previewUrl();
    if (preview?.startsWith("blob:")) {
      try {
        URL.revokeObjectURL(preview);
      } catch {}
    }

    const wm = this.wmImageUrl();
    if (wm?.startsWith("blob:")) {
      try {
        URL.revokeObjectURL(wm);
      } catch {}
    }

    for (const item of this.items()) {
      if (item.inUrl?.startsWith("blob:")) {
        try {
          URL.revokeObjectURL(item.inUrl);
        } catch {}
      }
      if (item.outUrl?.startsWith("blob:")) {
        try {
          URL.revokeObjectURL(item.outUrl);
        } catch {}
      }
    }
  }

  // ---------- UI helpers ----------
  bytes(n: number) {
    return fmtBytes(n);
  }

  compressionText(item: ImgItem) {
    if (!item.outBytes) return "Not converted yet";
    const diff = item.inBytes - item.outBytes;
    const pct = Math.max(0, Math.round((Math.abs(diff) / item.inBytes) * 100));
    return diff >= 0 ? `${pct}% smaller than source` : `${pct}% larger than source`;
  }

  private isMobileLike() {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return false;
    }
    return window.matchMedia("(max-width: 680px)").matches;
  }

  private setPreviewUrl(url: string | null) {
    const prev = this.previewUrl();
    if (prev?.startsWith("blob:")) {
      try {
        URL.revokeObjectURL(prev);
      } catch {}
    }
    this.previewUrl.set(url);
  }

  private schedulePreviewRender() {
    cancelAnimationFrame(this.previewRaf);
    this.previewRaf = requestAnimationFrame(() => {
      void this.renderLivePreview();
    });
  }

  // ---------- drag/drop ----------
  onDragOver(ev: DragEvent) {
    ev.preventDefault();
    this.dragOver.set(true);
  }

  onDragLeave() {
    this.dragOver.set(false);
  }

  onDrop(ev: DragEvent) {
    ev.preventDefault();
    this.dragOver.set(false);
    const files = Array.from(ev.dataTransfer?.files ?? []);
    void this.addFiles(files);
  }

  async onPickFiles(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = "";
    await this.addFiles(files);
  }

  private async addFiles(files: File[]) {
    if (!files.length) return;

    const limit = this.maxFiles();
    const existing = this.items().length;
    const allowed = Math.max(0, limit - existing);
    const take = files.slice(0, allowed);

    const next: ImgItem[] = take.map((file) => ({
      id: uid(),
      file,
      name: file.name,
      inBytes: file.size,
      inType: file.type || "application/octet-stream",
      state: "queued",
      progress: 0,
      statusText: "Ready",
    }));

    for (const item of next) {
      try {
        item.inUrl = URL.createObjectURL(item.file);
      } catch {
        item.inUrl = undefined;
      }
    }

    const merged = [...this.items(), ...next];
    this.items.set(merged);

    if (!this.selectedId() && merged.length) {
      this.selectedId.set(merged[0].id);
    }
  }

  select(id: string) {
    this.selectedId.set(id);
  }

  remove(id: string) {
    const items = this.items();
    const target = items.find((x) => x.id === id);
    if (!target) return;

    if (target.inUrl?.startsWith("blob:")) {
      try {
        URL.revokeObjectURL(target.inUrl);
      } catch {}
    }
    if (target.outUrl?.startsWith("blob:")) {
      try {
        URL.revokeObjectURL(target.outUrl);
      } catch {}
    }

    const next = items.filter((x) => x.id !== id);
    this.items.set(next);

    if (this.selectedId() === id) {
      this.selectedId.set(next[0]?.id ?? null);
    }
  }

  clearAll() {
    for (const item of this.items()) {
      if (item.inUrl?.startsWith("blob:")) {
        try {
          URL.revokeObjectURL(item.inUrl);
        } catch {}
      }
      if (item.outUrl?.startsWith("blob:")) {
        try {
          URL.revokeObjectURL(item.outUrl);
        } catch {}
      }
    }

    this.items.set([]);
    this.selectedId.set(null);
    this.setPreviewUrl(null);
  }

  async onPickWatermarkImage(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = "";
    if (!file) return;

    const old = this.wmImageUrl();
    if (old?.startsWith("blob:")) {
      try {
        URL.revokeObjectURL(old);
      } catch {}
    }

    this.wmImageFile.set(file);
    this.wmImageUrl.set(URL.createObjectURL(file));
    this.wmImageMode.set("image");
  }

  // ---------- live preview ----------
  private async renderLivePreview() {
    const sel = this.selected();
    if (!sel?.file) return;

    const token = ++this.previewToken;
    this.previewBusy.set(true);

    try {
      let drawable: DrawableImage;
      try {
        drawable = await this.decodeToDrawable(sel.file);
      } catch {
        if (token === this.previewToken) {
          this.setPreviewUrl(null);
        }
        return;
      }

      const { width: sourceW, height: sourceH } = this.getDrawableSize(drawable);
      const maxSide = 1100;
      const scale = Math.min(1, maxSide / Math.max(sourceW, sourceH));
      const width = Math.max(1, Math.round(sourceW * scale));
      const height = Math.max(1, Math.round(sourceH * scale));

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas is not available.");

      ctx.drawImage(drawable as CanvasImageSource, 0, 0, width, height);
      this.closeDrawable(drawable);

      if (this.wmEnabled()) {
        await this.drawWatermark(ctx, width, height);
      }

      if (token !== this.previewToken) return;

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Preview render failed."))), "image/png");
      });

      if (token !== this.previewToken) return;

      const url = URL.createObjectURL(blob);
      this.setPreviewUrl(url);
    } finally {
      if (token === this.previewToken) {
        this.previewBusy.set(false);
      }
    }
  }

  // ---------- conversions ----------
  async convertAll() {
    const list = this.items();
    if (!list.length) return;

    this.busy.set(true);
    try {
      for (const item of list) {
        if (item.state === "done") continue;
        await this.convertOne(item.id);
      }
    } finally {
      this.busy.set(false);
      this.items.set([...this.items()]);
    }
  }

  async convertSelected() {
    const sel = this.selected();
    if (!sel) return;

    this.busy.set(true);
    try {
      await this.convertOne(sel.id);
    } finally {
      this.busy.set(false);
      this.items.set([...this.items()]);
    }
  }

  private async convertOne(id: string) {
    const items = this.items();
    const item = items.find((x) => x.id === id);
    if (!item) return;

    item.state = "processing";
    item.progress = 0.08;
    item.statusText = "Loading…";
    item.error = undefined;

    if (item.outUrl?.startsWith("blob:")) {
      try {
        URL.revokeObjectURL(item.outUrl);
      } catch {}
    }
    item.outBlob = undefined;
    item.outUrl = undefined;
    item.outBytes = undefined;
    item.outName = undefined;

    this.items.set([...items]);

    try {
      item.progress = 0.2;
      item.statusText = "Decoding…";
      this.items.set([...items]);

      const decoded = await this.decodeToDrawable(item.file);
      const { width, height } = this.getDrawableSize(decoded);

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext("2d", { willReadFrequently: false });
      if (!ctx) throw new Error("Canvas not supported.");

      ctx.drawImage(decoded as CanvasImageSource, 0, 0, width, height);
      this.closeDrawable(decoded);

      item.progress = 0.5;
      item.statusText = "Rendering…";
      this.items.set([...items]);

      if (this.wmEnabled()) {
        await this.drawWatermark(ctx, width, height);
      }

      item.progress = 0.78;
      item.statusText = "Encoding…";
      this.items.set([...items]);

      const fmt = this.outFormat();
      const q = this.quality();
      const mime =
        fmt === "jpg" ? "image/jpeg" : fmt === "png" ? "image/png" : "image/webp";

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error("Failed to encode image."))),
          mime,
          fmt === "png" ? undefined : q
        );
      });

      const base = this.keepOriginalName()
        ? item.name.replace(/\.[^.]+$/, "")
        : `smartutil-${item.id}`;

      const ext = fmt === "jpg" ? "jpg" : fmt;
      item.outName = `${base}.${ext}`;
      item.outBlob = blob;
      item.outBytes = blob.size;
      item.outUrl = URL.createObjectURL(blob);
      item.progress = 1;
      item.statusText = "Done";
      item.state = "done";
      this.items.set([...items]);
    } catch (err: any) {
      item.state = "error";
      item.progress = 1;
      item.statusText = "Failed";
      item.error = err?.message || "Could not process this file.";
      this.items.set([...items]);
    }
  }

  // ---------- decoding ----------
  private async ensureMagick() {
    if (this.magickReady) return;

    try {
      const mod: any = await import("@imagemagick/magick-wasm");
      mod.initializeImageMagick?.();
      this.Magick = mod.ImageMagick;
      this.MagickFormat = mod.MagickFormat;
      this.magickReady = true;
    } catch {
      this.magickReady = false;
      this.Magick = null;
      this.MagickFormat = null;
    }
  }

  private async decodeToDrawable(file: File): Promise<DrawableImage> {
    try {
      return await this.loadDrawableFromBlob(file);
    } catch {
      await this.ensureMagick();
      if (!this.Magick) {
        throw new Error("This RAW format is not supported in this browser/device.");
      }

      const buf = new Uint8Array(await file.arrayBuffer());
      const pngBytes: Uint8Array = await new Promise((resolve, reject) => {
        try {
          this.Magick.read(buf, (img: any) => {
            img.write(this.MagickFormat.Png, (data: Uint8Array) => resolve(data));
          });
        } catch (err) {
          reject(err);
        }
      });

      const pngBlob = new Blob([pngBytes], { type: "image/png" });
      return await this.loadDrawableFromBlob(pngBlob);
    }
  }

  private async loadDrawableFromBlob(blob: Blob): Promise<DrawableImage> {
    if (typeof createImageBitmap === "function") {
      try {
        return await createImageBitmap(blob);
      } catch {
        // fall through
      }
    }

    const url = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Image decode failed."));
        el.src = url;
      });
      return img;
    } finally {
      setTimeout(() => {
        try {
          URL.revokeObjectURL(url);
        } catch {}
      }, 0);
    }
  }

  private getDrawableSize(drawable: DrawableImage) {
    const anyDrawable = drawable as any;
    return {
      width: anyDrawable.naturalWidth ?? anyDrawable.width,
      height: anyDrawable.naturalHeight ?? anyDrawable.height,
    };
  }

  private closeDrawable(drawable: DrawableImage) {
    (drawable as ImageBitmap).close?.();
  }

  // ---------- watermark ----------
  private getAnchor(w: number, h: number) {
    const margin = this.wmMargin();
    const pos = this.wmPos();

    let x = margin;
    let y = margin;

    if (pos.includes("right")) x = w - margin;
    if (pos.includes("bottom")) y = h - margin;
    if (pos === "center") {
      x = w / 2;
      y = h / 2;
    }

    return { x, y, pos };
  }

  private async drawWatermark(ctx: CanvasRenderingContext2D, w: number, h: number) {
    if (this.wmImageMode() === "image" && this.wmImageUrl()) {
      await this.drawImageWatermark(ctx, w, h);
      return;
    }
    this.drawTextWatermark(ctx, w, h);
  }

  private drawTextWatermark(ctx: CanvasRenderingContext2D, w: number, h: number) {
    const text = (this.wmText() || "").trim();
    if (!text) return;

    const { x, y, pos } = this.getAnchor(w, h);
    const fontSize = this.wmSize();

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, this.wmOpacity()));
    ctx.font = `700 ${fontSize}px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial`;
    ctx.textBaseline = "alphabetic";

    if (pos.includes("right")) ctx.textAlign = "right";
    else if (pos.includes("left")) ctx.textAlign = "left";
    else ctx.textAlign = "center";

    const rad = (this.wmRotate() * Math.PI) / 180;
    ctx.translate(x, y);
    ctx.rotate(rad);

    ctx.lineWidth = Math.max(1, fontSize / 18);
    ctx.strokeStyle = "rgba(0,0,0,0.35)";
    ctx.fillStyle = "rgba(255,255,255,0.96)";
    ctx.shadowColor = "rgba(0,0,0,0.22)";
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 2;

    ctx.strokeText(text, 0, 0);
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  private async drawImageWatermark(ctx: CanvasRenderingContext2D, w: number, h: number) {
    const url = this.wmImageUrl();
    if (!url) return;

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Failed to load watermark image."));
      el.src = url;
    });

    const { x, y, pos } = this.getAnchor(w, h);
    const shortSide = Math.min(w, h);
    const target = shortSide * Math.max(0.05, Math.min(0.5, this.wmImageScale()));
    const ratio = img.width / img.height;

    let drawW = target;
    let drawH = target;

    if (ratio >= 1) drawH = target / ratio;
    else drawW = target * ratio;

    let originX = x;
    let originY = y;

    if (pos.includes("right")) originX = x - drawW;
    if (pos.includes("bottom")) originY = y - drawH;
    if (pos === "center") {
      originX = x - drawW / 2;
      originY = y - drawH / 2;
    }

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, this.wmOpacity()));
    const rad = (this.wmRotate() * Math.PI) / 180;
    ctx.translate(originX + drawW / 2, originY + drawH / 2);
    ctx.rotate(rad);
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  }

  // ---------- downloads ----------
  downloadOne(item: ImgItem) {
    if (!item.outBlob || !item.outName || !item.outUrl) return;
    const a = document.createElement("a");
    a.href = item.outUrl;
    a.download = item.outName;
    a.click();
  }

  async downloadAllZip() {
    const done = this.items().filter((x) => x.state === "done" && x.outBlob && x.outName);
    if (!done.length) return;

    const zip = new JSZip();
    for (const item of done) {
      zip.file(item.outName!, item.outBlob!);
    }

    const blob = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = `smartutilities-processed-${Date.now()}.zip`;
    a.click();

    setTimeout(() => {
      try {
        URL.revokeObjectURL(url);
      } catch {}
    }, 1500);
  }
}