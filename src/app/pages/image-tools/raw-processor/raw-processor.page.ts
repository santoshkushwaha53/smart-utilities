// =========================================================
// FILE: src/app/pages/image-tools/raw-processor/raw-processor.page.ts
// (FULL REPLACE) — RAW Photo Processor Pro (left list + right settings)
// =========================================================

import { CommonModule } from "@angular/common";
import { Component, computed, signal,effect } from "@angular/core";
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

  // input
  inBytes: number;
  inType: string;

  // preview
  inUrl?: string;

  // state
  state: ItemState;
  progress: number;
  statusText: string;
  error?: string;

  // output
  outBlob?: Blob;
  outUrl?: string;
  outName?: string;
  outBytes?: number;
};

const uid = () => Math.random().toString(16).slice(2) + Date.now().toString(16);

const fmtBytes = (n: number) => {
  if (!Number.isFinite(n) || n <= 0) return "0 B";
  const u = ["B", "KB", "MB", "GB"];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < u.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(i === 0 ? 0 : 2)} ${u[i]}`;
};

@Component({
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: "./raw-processor.page.html",
  styleUrls: ["./raw-processor.page.scss"],
})
export class RawProcessorPage {
    // Live preview (watermark/quality instant preview)
previewUrl = signal<string | null>(null);
previewBusy = signal<boolean>(false);
constructor() {
  // Re-render preview when selected photo OR watermark settings change
  effect(() => {
    const sel = this.selected(); // depends on selectedId + items
    const enabled = this.wmEnabled();
    const mode = this.wmImageMode();
    const txt = this.wmText();
    const pos = this.wmPos();
    const op = this.wmOpacity();
    const rot = this.wmRotate();
    const margin = this.wmMargin();
    const size = this.wmSize();
    const imgUrl = this.wmImageUrl();
    const imgScale = this.wmImageScale();

    // also refresh when output format/quality changes if you want preview to match encoding
    const fmt = this.outFormat();
    const q = this.quality();

    // If nothing selected, clear preview
    if (!sel?.inUrl) {
      this.setPreviewUrl(null);
      return;
    }

    // Throttle to 1 render/frame
    this.schedulePreviewRender();
  });
}
// render throttle
private previewRaf = 0;
private previewToken = 0;
  // ---------- device limits ----------
  private isMobileLike() {
    const small = matchMedia?.("(max-width: 680px)")?.matches ?? false;
    // keep it simple: small viewport => treat as mobile
    return small;
  }

  maxFiles = computed(() => (this.isMobileLike() ? 10 : 50));
  maxHint = computed(() => (this.isMobileLike() ? "10 photos" : "50 photos"));

  // ---------- items ----------
  items = signal<ImgItem[]>([]);
  selectedId = signal<string | null>(null);

  selected = computed(() => {
    const id = this.selectedId();
    return this.items().find((x) => x.id === id) ?? null;
  });

  hasItems = computed(() => this.items().length > 0);

  queuedCount = computed(
    () => this.items().filter((x) => x.state === "queued").length
  );
  doneCount = computed(
    () => this.items().filter((x) => x.state === "done").length
  );
  hasDone = computed(() => this.doneCount() > 0);

  // ---------- settings ----------
  outFormat = signal<OutputFormat>("jpg");
  quality = signal<number>(0.86); // 0..1 (jpg/webp)
  keepOriginalName = signal<boolean>(true);

  // watermark
  wmEnabled = signal<boolean>(true);
  wmText = signal<string>("SmartUtilitiesAI");
  wmSize = signal<number>(28); // px
  wmOpacity = signal<number>(0.28); // 0..1
  wmRotate = signal<number>(-20); // deg
  wmPos = signal<WMPos>("bottom-right");
  wmMargin = signal<number>(18);

  // image watermark (optional)
  wmImageFile = signal<File | null>(null);
  wmImageUrl = signal<string | null>(null);
  wmImageScale = signal<number>(0.18); // relative to short side
  wmImageMode = signal<"text" | "image">("text");

  // ---------- ui ----------
  busy = signal<boolean>(false);

  // ---------- RAW conversion engine (best-effort) ----------
  private magickReady = false;
  private Magick: any = null;
  private MagickFormat: any = null;

  private async ensureMagick() {
    if (this.magickReady) return;
    try {
      // dynamic import keeps initial load fast
      const mod: any = await import("@imagemagick/magick-wasm");
      // initialize when needed
      mod.initializeImageMagick?.();
      this.Magick = mod.ImageMagick;
      this.MagickFormat = mod.MagickFormat;
      this.magickReady = true;
    } catch {
      // if it fails, we just treat RAW as unsupported
      this.magickReady = false;
      this.Magick = null;
      this.MagickFormat = null;
    }
  }
private setPreviewUrl(url: string | null) {
  const prev = this.previewUrl();
  if (prev && prev.startsWith("blob:")) {
    try { URL.revokeObjectURL(prev); } catch {}
  }
  this.previewUrl.set(url);
}

private schedulePreviewRender() {
  cancelAnimationFrame(this.previewRaf);
  this.previewRaf = requestAnimationFrame(() => this.renderLivePreview());
}

private async renderLivePreview() {
  const sel = this.selected();
  if (!sel?.file) return;

  const token = ++this.previewToken;
  this.previewBusy.set(true);

  try {
    // Decode (for preview only, use browser decode; if RAW not decodable, show nothing)
    let bmp: ImageBitmap | null = null;
    try {
      bmp = await createImageBitmap(sel.file);
    } catch {
      // If RAW cannot be decoded instantly, keep preview empty (convert still may work via Magick)
      this.previewBusy.set(false);
      this.setPreviewUrl(null);
      return;
    }

    // Downscale for smooth preview (important for DSLR images)
    const maxSide = 1100; // preview max dimension
    const w0 = bmp.width;
    const h0 = bmp.height;
    const scale = Math.min(1, maxSide / Math.max(w0, h0));
    const w = Math.max(1, Math.round(w0 * scale));
    const h = Math.max(1, Math.round(h0 * scale));

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;

    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas not supported.");

    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close?.();

    // Apply watermark (same logic as convert)
    if (this.wmEnabled()) {
      await this.drawWatermark(ctx, w, h);
    }

    // If another render started, drop this result
    if (token !== this.previewToken) return;

    // Make preview image URL (fast). Use PNG for preview clarity.
    const blob: Blob = await new Promise((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Preview encode failed"))), "image/png");
    });

    const url = URL.createObjectURL(blob);
    this.setPreviewUrl(url);
  } finally {
    if (token === this.previewToken) this.previewBusy.set(false);
  }
}
  // ---------- events ----------
  async onPickFiles(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = "";

    if (!files.length) return;

    const limit = this.maxFiles();
    const existing = this.items().length;
    const allowed = Math.max(0, limit - existing);
    const take = files.slice(0, allowed);

    const next: ImgItem[] = take.map((f) => ({
      id: uid(),
      file: f,
      name: f.name,
      inBytes: f.size,
      inType: f.type || "application/octet-stream",
      state: "queued",
      progress: 0,
      statusText: "Ready",
    }));

    // create object URLs for quick previews
    for (const it of next) {
      try {
        it.inUrl = URL.createObjectURL(it.file);
      } catch {
        it.inUrl = undefined;
      }
    }

    const merged = [...this.items(), ...next];
    this.items.set(merged);

    if (!this.selectedId() && merged.length) this.selectedId.set(merged[0].id);

    // if user added more than allowed, show friendly status on last item
    if (files.length > take.length) {
      // nothing heavy; UI hint is enough via max hint in template
    }
  }

  select(id: string) {
    this.selectedId.set(id);
  }

  remove(id: string) {
    const arr = this.items();
    const idx = arr.findIndex((x) => x.id === id);
    if (idx < 0) return;

    const it = arr[idx];
    if (it.inUrl) URL.revokeObjectURL(it.inUrl);
    if (it.outUrl) URL.revokeObjectURL(it.outUrl);
    const next = arr.filter((x) => x.id !== id);

    this.items.set(next);

    const sel = this.selectedId();
    if (sel === id) {
      this.selectedId.set(next[0]?.id ?? null);
    }
  }

  clearAll() {
    for (const it of this.items()) {
      if (it.inUrl) URL.revokeObjectURL(it.inUrl);
      if (it.outUrl) URL.revokeObjectURL(it.outUrl);
    }
    this.items.set([]);
    this.selectedId.set(null);
  }

  async onPickWatermarkImage(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0] ?? null;
    input.value = "";
    if (!f) return;

    this.wmImageFile.set(f);
    if (this.wmImageUrl()) URL.revokeObjectURL(this.wmImageUrl()!);
    this.wmImageUrl.set(URL.createObjectURL(f));
    this.wmImageMode.set("image");
  }

  // ---------- core convert ----------
  async convertAll() {
    const list = this.items();
    if (!list.length) return;

    this.busy.set(true);

    try {
      // process sequentially: keeps memory stable for big batches
      for (const it of list) {
        if (it.state === "done") continue;
        await this.convertOne(it.id);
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
    const arr = this.items();
    const it = arr.find((x) => x.id === id);
    if (!it) return;

    it.state = "processing";
    it.progress = 0.08;
    it.statusText = "Loading…";
    it.error = undefined;

    // cleanup old output
    if (it.outUrl) {
      URL.revokeObjectURL(it.outUrl);
      it.outUrl = undefined;
    }
    it.outBlob = undefined;
    it.outBytes = undefined;

    this.items.set([...arr]);

    try {
      // 1) decode into ImageBitmap or fallback via Magick if RAW
      it.progress = 0.18;
      it.statusText = "Decoding…";
      this.items.set([...arr]);

      const decoded = await this.decodeToBitmapOrCanvas(it.file);

      it.progress = 0.45;
      it.statusText = "Rendering…";
      this.items.set([...arr]);

      // 2) draw + watermark into canvas
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d", { willReadFrequently: false });
      if (!ctx) throw new Error("Canvas not supported in this browser.");

      const w = (decoded as any).width ?? (decoded as HTMLCanvasElement).width;
      const h = (decoded as any).height ?? (decoded as HTMLCanvasElement).height;

      canvas.width = w;
      canvas.height = h;

      // draw image
      if ("getContext" in (decoded as any)) {
        ctx.drawImage(decoded as HTMLCanvasElement, 0, 0);
      } else {
        ctx.drawImage(decoded as ImageBitmap, 0, 0);
        (decoded as ImageBitmap).close?.();
      }

      // watermark
      if (this.wmEnabled()) {
        await this.drawWatermark(ctx, w, h);
      }

      it.progress = 0.78;
      it.statusText = "Encoding…";
      this.items.set([...arr]);

      // 3) encode to output blob
      const outFmt = this.outFormat();
      const q = this.quality();

      const blob: Blob = await new Promise((resolve, reject) => {
        const mime =
          outFmt === "jpg"
            ? "image/jpeg"
            : outFmt === "png"
            ? "image/png"
            : "image/webp";

        const quality = outFmt === "png" ? undefined : q;
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error("Failed to encode image."))),
          mime,
          quality as any
        );
      });

      // naming
      const base = this.keepOriginalName()
        ? it.name.replace(/\.[^.]+$/, "")
        : `smartutil-${it.id}`;

      const ext = outFmt === "jpg" ? "jpg" : outFmt;
      it.outName = `${base}.${ext}`;
      it.outBlob = blob;
      it.outBytes = blob.size;
      it.outUrl = URL.createObjectURL(blob);

      it.progress = 1;
      it.statusText = "Done";
      it.state = "done";
      this.items.set([...arr]);
    } catch (e: any) {
      it.state = "error";
      it.progress = 1;
      it.statusText = "Failed";
      it.error = e?.message || "Could not process this file.";
      this.items.set([...arr]);
    }
  }

  private async decodeToBitmapOrCanvas(file: File): Promise<ImageBitmap | HTMLCanvasElement> {
    // First try normal browser decoding (fast path)
    try {
      const bmp = await createImageBitmap(file);
      return bmp;
    } catch {
      // If browser cannot decode (often RAW), try ImageMagick WASM
    }

    // RAW / unsupported -> attempt Magick
    await this.ensureMagick();
    if (!this.Magick) {
      throw new Error("This file format isn’t supported by your browser (RAW not decodable here).");
    }

    const buf = new Uint8Array(await file.arrayBuffer());

    // Convert to PNG bytes via Magick (best effort)
    const pngBytes: Uint8Array = await new Promise((resolve, reject) => {
      try {
        this.Magick.read(buf, (img: any) => {
          img.write(this.MagickFormat.Png, (data: Uint8Array) => resolve(data));
        });
      } catch (err) {
        reject(err);
      }
    });

    // Turn PNG bytes into bitmap via Blob
    const blob = new Blob([pngBytes], { type: "image/png" });
    const bmp = await createImageBitmap(blob);
    return bmp;
  }

  private async drawWatermark(ctx: CanvasRenderingContext2D, w: number, h: number) {
    const mode = this.wmImageMode();
    if (mode === "image" && this.wmImageUrl()) {
      await this.drawImageWatermark(ctx, w, h);
      return;
    }
    this.drawTextWatermark(ctx, w, h);
  }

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

  private drawTextWatermark(ctx: CanvasRenderingContext2D, w: number, h: number) {
    const text = (this.wmText() || "").trim();
    if (!text) return;

    const { x, y, pos } = this.getAnchor(w, h);

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, this.wmOpacity()));
    ctx.fillStyle = "#000"; // will look good on light; opacity handles subtlety
    ctx.font = `600 ${this.wmSize()}px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial`;
    ctx.textBaseline = "alphabetic";

    // alignment
    if (pos.includes("right")) ctx.textAlign = "right";
    else if (pos.includes("left")) ctx.textAlign = "left";
    else ctx.textAlign = "center";

    // rotate around anchor
    const rad = (this.wmRotate() * Math.PI) / 180;
    ctx.translate(x, y);
    ctx.rotate(rad);

    // subtle shadow
    ctx.shadowColor = "rgba(0,0,0,.22)";
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 2;

    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  private async drawImageWatermark(ctx: CanvasRenderingContext2D, w: number, h: number) {
    const url = this.wmImageUrl();
    if (!url) return;

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("Failed to load watermark image."));
      i.src = url;
    });

    const { x, y, pos } = this.getAnchor(w, h);

    // scale relative to short side
    const short = Math.min(w, h);
    const target = short * Math.max(0.05, Math.min(0.5, this.wmImageScale()));
    const ratio = img.width / img.height;

    let dw = target;
    let dh = target;
    if (ratio >= 1) dh = target / ratio;
    else dw = target * ratio;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, this.wmOpacity()));

    const rad = (this.wmRotate() * Math.PI) / 180;

    // compute draw origin based on anchor
    let ox = x;
    let oy = y;

    if (pos.includes("right")) ox = x - dw;
    if (pos.includes("bottom")) oy = y - dh;
    if (pos === "center") {
      ox = x - dw / 2;
      oy = y - dh / 2;
    }

    // rotate around center of watermark
    ctx.translate(ox + dw / 2, oy + dh / 2);
    ctx.rotate(rad);
    ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);

    ctx.restore();
  }

  // ---------- downloads ----------
  downloadOne(it: ImgItem) {
    if (!it.outBlob || !it.outName) return;
    const a = document.createElement("a");
    a.href = it.outUrl!;
    a.download = it.outName;
    a.click();
  }

  async downloadAllZip() {
    const done = this.items().filter((x) => x.state === "done" && x.outBlob && x.outName);
    if (!done.length) return;

    const zip = new JSZip();
    for (const it of done) {
      zip.file(it.outName!, it.outBlob!);
    }
    const blob = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = `smartutilities-processed-${Date.now()}.zip`;
    a.click();

    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  // ---------- helpers for template ----------
  bytes(n: number) {
    return fmtBytes(n);
  }

  formatLabel = computed(() => {
    const f = this.outFormat();
    if (f === "jpg") return "JPG (smaller)";
    if (f === "webp") return "WebP (best)";
    return "PNG (lossless)";
  });
}