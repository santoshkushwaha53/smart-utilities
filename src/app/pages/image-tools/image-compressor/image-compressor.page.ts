// =========================================================
// FILE: src/app/pages/tools/image/image-compressor/image-compressor.page.ts
// (FULL REPLACE)
// =========================================================

import { CommonModule } from "@angular/common";
import { Component, computed, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterModule } from "@angular/router";

import { ShareWidgetComponent, SharePayload } from "../../../shared/share-widget.component";

type PresetKey =
  | "email_1mb"
  | "whatsapp"
  | "instagram"
  | "facebook"
  | "x"
  | "linkedin"
  | "web_hd"
  | "custom";

type OutputFormat = "auto" | "jpeg" | "png" | "webp" | "avif";
type QualityMode = "lossless_best" | "visually_lossless" | "balanced" | "smallest";
type ItemState = "queued" | "processing" | "done" | "error";

type ImgItem = {
  id: string;
  file: File;
  name: string;
  type: string;
  originalBytes: number;

  previewUrl: string;

  state: ItemState;
  error?: string;

  outBlob?: Blob;
  outUrl?: string;
  outName?: string;
  outBytes?: number;
  outMime?: string;

  savingsBytes?: number;
  savingsPct?: number;
  alreadyOptimal?: boolean;

  w?: number;
  h?: number;
  outW?: number;
  outH?: number;

  progress?: number;   // 0..100
  statusText?: string; // label

  sharePayload?: SharePayload;
};

const uid = () => Math.random().toString(16).slice(2) + Date.now().toString(16);

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, ShareWidgetComponent],
  templateUrl: "./image-compressor.page.html",
  styleUrls: ["./image-compressor.page.scss"],
})
export class ImageCompressorPage {
  items = signal<ImgItem[]>([]);
  busy = signal(false);
  progress = signal(0);
  copyDone = signal(false);
  progressPct = signal(0);

  preset = signal<PresetKey>("email_1mb");
  qualityMode = signal<QualityMode>("visually_lossless");
  outputFormat = signal<OutputFormat>("auto");

  resizeEnabled = signal(true);
  maxWidth = signal(1600);
  maxHeight = signal(1600);

  targetKbHint = signal(900);
  quality = signal(0.92);

  removeMetadata = signal(true);
  keepTransparency = signal(true);

  totalOriginalBytes = computed(() =>
    this.items().reduce((a, b) => a + (b.originalBytes || 0), 0)
  );
  totalOutBytes = computed(() =>
    this.items().reduce((a, b) => a + (b.outBytes || 0), 0)
  );
  totalSavingsBytes = computed(() =>
    this.items().reduce((a, b) => a + (b.savingsBytes || 0), 0)
  );
  canDownloadAll = computed(() => this.items().some((x) => x.state === "done"));

  totalSavingsPct = computed(() => {
    const inBytes = this.totalOriginalBytes();
    const outBytes = this.totalOutBytes();
    if (!inBytes || !outBytes) return 0;
    // Never show a negative "reduction" — the per-file safety net in
    // compressOne() guarantees outBytes can't exceed inBytes for any file
    // that completed, but clamp here too in case of in-flight/partial state.
    return Math.max(0, Math.round((1 - outBytes / inBytes) * 100));
  });

  // ===== template-safe helpers =====
  toNumber(v: any, fallback = 0) {
    const n = typeof v === "number" ? v : Number(v);
    return Number.isFinite(n) ? n : fallback;
  }
  toPercent(q: number) {
    return Math.round(q * 100);
  }
  setQualityFromInput(v: any) {
    const n = this.toNumber(v, this.quality());
    const clamped = Math.max(0.6, Math.min(1, n));
    this.quality.set(clamped);
    if (this.preset() !== "custom") this.preset.set("custom");
  }
  setMaxWidth(v: any) {
    const n = Math.max(320, Math.floor(this.toNumber(v, this.maxWidth())));
    this.maxWidth.set(n);
    if (this.preset() !== "custom") this.preset.set("custom");
  }
  setMaxHeight(v: any) {
    const n = Math.max(320, Math.floor(this.toNumber(v, this.maxHeight())));
    this.maxHeight.set(n);
    if (this.preset() !== "custom") this.preset.set("custom");
  }

  private sleep(ms: number) {
    return new Promise<void>((r) => setTimeout(r, ms));
  }

  prettyBytes(n: number) {
    if (!Number.isFinite(n) || n <= 0) return "0 B";
    const units = ["B", "KB", "MB", "GB"];
    let i = 0;
    let v = n;
    while (v >= 1024 && i < units.length - 1) {
      v /= 1024;
      i++;
    }
    return `${v.toFixed(i === 0 ? 0 : 2)} ${units[i]}`;
  }

  private patchItem(id: string, patch: Partial<ImgItem>) {
    this.items.set(this.items().map((x) => (x.id === id ? { ...x, ...patch } : x)));
  }

  // =========================
  // Presets
  // =========================
  applyPreset(key: PresetKey) {
    this.preset.set(key);

    switch (key) {
      case "email_1mb":
        this.resizeEnabled.set(true);
        this.maxWidth.set(1600);
        this.maxHeight.set(1600);
        this.qualityMode.set("visually_lossless");
        this.outputFormat.set("auto");
        this.quality.set(0.92);
        this.targetKbHint.set(900);
        break;

      case "whatsapp":
        this.resizeEnabled.set(true);
        this.maxWidth.set(1280);
        this.maxHeight.set(1280);
        this.qualityMode.set("balanced");
        this.outputFormat.set("auto");
        this.quality.set(0.86);
        this.targetKbHint.set(450);
        break;

      case "instagram":
        this.resizeEnabled.set(true);
        this.maxWidth.set(1440);
        this.maxHeight.set(1440);
        this.qualityMode.set("visually_lossless");
        this.outputFormat.set("jpeg");
        this.quality.set(0.9);
        this.targetKbHint.set(900);
        break;

      case "facebook":
        this.resizeEnabled.set(true);
        this.maxWidth.set(1600);
        this.maxHeight.set(1600);
        this.qualityMode.set("balanced");
        this.outputFormat.set("auto");
        this.quality.set(0.88);
        this.targetKbHint.set(700);
        break;

      case "x":
        this.resizeEnabled.set(true);
        this.maxWidth.set(1600);
        this.maxHeight.set(1600);
        this.qualityMode.set("balanced");
        this.outputFormat.set("jpeg");
        this.quality.set(0.86);
        this.targetKbHint.set(600);
        break;

      case "linkedin":
        this.resizeEnabled.set(true);
        this.maxWidth.set(1600);
        this.maxHeight.set(1600);
        this.qualityMode.set("visually_lossless");
        this.outputFormat.set("jpeg");
        this.quality.set(0.9);
        this.targetKbHint.set(900);
        break;

      case "web_hd":
        this.resizeEnabled.set(true);
        this.maxWidth.set(1920);
        this.maxHeight.set(1920);
        this.qualityMode.set("balanced");
        this.outputFormat.set("webp");
        this.quality.set(0.86);
        this.targetKbHint.set(500);
        break;

      case "custom":
      default:
        break;
    }
  }

  // =========================
  // File input / drag-drop
  // =========================
  async onPickFiles(ev: Event) {
    const input = ev.target as HTMLInputElement;
    if (!input.files?.length) return;
    await this.addFiles(Array.from(input.files));
    input.value = "";
  }

  async onDrop(ev: DragEvent) {
    ev.preventDefault();
    const files = Array.from(ev.dataTransfer?.files || []).filter((f) =>
      f.type.startsWith("image/")
    );
    if (!files.length) return;
    await this.addFiles(files);
  }

  onDragOver(ev: DragEvent) {
    ev.preventDefault();
  }

  async addFiles(files: File[]) {
    const existing = this.items();
    const next: ImgItem[] = [];

    for (const f of files) {
      if (!f.type.startsWith("image/")) continue;

      const previewUrl = URL.createObjectURL(f);
      const it: ImgItem = {
        id: uid(),
        file: f,
        name: f.name,
        type: f.type,
        originalBytes: f.size,
        previewUrl,
        state: "queued",
        progress: 0,
        statusText: "Queued",
      };

      try {
        const dim = await this.getImageDims(previewUrl);
        it.w = dim.w;
        it.h = dim.h;
      } catch {}

      next.push(it);
    }

    this.items.set([...existing, ...next]);
  }

  removeItem(id: string) {
    const arr = this.items();
    const it = arr.find((x) => x.id === id);
    if (it?.previewUrl) URL.revokeObjectURL(it.previewUrl);
    if (it?.outUrl) URL.revokeObjectURL(it.outUrl);
    this.items.set(arr.filter((x) => x.id !== id));
  }

  clearAll() {
    for (const it of this.items()) {
      if (it.previewUrl) URL.revokeObjectURL(it.previewUrl);
      if (it.outUrl) URL.revokeObjectURL(it.outUrl);
    }
    this.items.set([]);
    this.progress.set(0);
  }

  // =========================
  // Compression
  // =========================
  async compressAll() {
    const list = this.items();
    if (!list.length) return;

    this.busy.set(true);
    this.progress.set(0);

    this.items.set(
      list.map((x) => ({
        ...x,
        state: "queued",
        error: undefined,
        progress: 0,
        statusText: "Queued",
      }))
    );

    const total = this.items().length;

    for (let i = 0; i < total; i++) {
      const it = this.items()[i];
      const next = await this.compressOne(it);
      this.items.set(this.items().map((x) => (x.id === next.id ? next : x)));
      this.progress.set(Math.round(((i + 1) / total) * 100));
    }

    this.busy.set(false);
  }

  private isLossy(mime: string) {
    return mime === "image/jpeg" || mime === "image/webp" || mime === "image/avif";
  }

  private async exportWithTarget(
    canvas: HTMLCanvasElement,
    mime: string,
    qStart: number,
    targetBytes: number
  ) {
    let q = qStart;
    let blob = await this.canvasToBlob(canvas, mime, q);

    if (!this.isLossy(mime)) return { blob, q };
    if (blob.size <= targetBytes) return { blob, q };

    const steps = [0.92, 0.88, 0.84, 0.8, 0.76, 0.72, 0.68, 0.64, 0.6];
    for (const candidate of steps) {
      q = Math.min(q, candidate);
      blob = await this.canvasToBlob(canvas, mime, q);
      if (blob.size <= targetBytes) break;
    }
    return { blob, q };
  }

  async compressOne(it: ImgItem): Promise<ImgItem> {
    const startedAt = performance.now(); // ✅ to enforce >= 1s UI

    if (it.outUrl) URL.revokeObjectURL(it.outUrl);

    const start: ImgItem = {
      ...it,
      state: "processing",
      error: undefined,
      progress: 10,
      statusText: "Preparing…",
    };
    this.patchItem(it.id, start);

    // ✅ show progress to user (not instant)
    await this.sleep(180);

    try {
      this.patchItem(it.id, { progress: 28, statusText: "Reading image…" });
      await this.sleep(140);

      const img = await this.loadImage(it.previewUrl);

      const { outW, outH } = this.computeResize(img.naturalWidth, img.naturalHeight);
      this.patchItem(it.id, { outW, outH, progress: 48, statusText: "Resizing…" });
      await this.sleep(140);

      const canvas = document.createElement("canvas");
      canvas.width = outW;
      canvas.height = outH;

      const ctx = canvas.getContext("2d", { alpha: true });
      if (!ctx) throw new Error("Canvas not supported in this browser.");

      ctx.imageSmoothingEnabled = true;
      // @ts-ignore
      ctx.imageSmoothingQuality = "high";

      ctx.clearRect(0, 0, outW, outH);
      ctx.drawImage(img, 0, 0, outW, outH);
// detect real transparency on PNG
let realAlpha = false;
if (it.type === "image/png") {
  try { realAlpha = this.hasRealAlpha(ctx, outW, outH); } catch {}
}
      this.patchItem(it.id, { progress: 70, statusText: "Compressing…" });
      await this.sleep(160);

      const { mime, q } = this.resolveOutputSettings(it, realAlpha);


      const targetBytes = Math.max(50_000, this.targetKbHint() * 1024);
      let exp = await this.exportWithTarget(canvas, mime, q, targetBytes);

      // Safety net: some inputs (flat-color graphics, screenshots, simple
      // PNGs with sharp text/edges) re-encode *larger* under a lossy format
      // like JPEG/WebP than their already-efficient PNG source — JPEG's DCT
      // blocking adds overhead that outweighs any savings on that kind of
      // image. A "compressor" must never hand back a bigger file than it
      // was given, so if our chosen format lost to the original, retry once
      // as PNG (still a real re-encode, so it can trim incidental metadata)
      // and finally fall back to the original bytes untouched if even that
      // doesn't beat it.
      let finalMime = mime;
      if (exp.blob.size >= it.originalBytes && mime !== "image/png") {
        const pngBlob = await this.canvasToBlob(canvas, "image/png", 1);
        if (pngBlob.size < exp.blob.size) {
          exp = { blob: pngBlob, q: 1 };
          finalMime = "image/png";
        }
      }

      let outBlob = exp.blob;
      let outMimeUsed = finalMime;
      let alreadyOptimal = false;
      if (outBlob.size >= it.originalBytes) {
        // Nothing we produced beats the original — serve it unchanged
        // rather than claim a "compression" that made the file worse.
        outBlob = it.file;
        outMimeUsed = it.type;
        alreadyOptimal = true;
      }

      const outUrl = URL.createObjectURL(outBlob);
      const outName = this.makeOutName(it.name, outMimeUsed);

      const outBytes = outBlob.size;
      const savingsBytes = Math.max(0, it.originalBytes - outBytes);
      const savingsPct =
        it.originalBytes > 0 ? Math.round((savingsBytes / it.originalBytes) * 100) : 0;

      const outFile = new File([outBlob], outName, { type: outMimeUsed });
      const sharePayload: SharePayload = {
        title: "Image Compressor",
        text: "Here is my compressed image from SmartUtilitiesAI.",
        url: location.href,
        file: outFile,
      };

      // ✅ Ensure the user sees progress for at least 1s
      const elapsed = performance.now() - startedAt;
      if (elapsed < 1000) await this.sleep(1000 - elapsed);

      const finalStatus = alreadyOptimal ? "Already optimized ✅" : "Completed ✅";
      this.patchItem(it.id, { progress: 100, statusText: finalStatus });

      return {
        ...start,
        state: "done",
        progress: 100,
        statusText: finalStatus,
        outBlob,
        outUrl,
        outName,
        outBytes,
        outMime: outMimeUsed,
        savingsBytes,
        savingsPct,
        alreadyOptimal,
        sharePayload,
        outW,
        outH,
      };
    } catch (e: any) {
      const elapsed = performance.now() - startedAt;
      if (elapsed < 1000) await this.sleep(1000 - elapsed);

      this.patchItem(it.id, { progress: 0, statusText: "Failed" });
      return {
        ...start,
        state: "error",
        error: e?.message || "Failed to compress.",
        progress: 0,
        statusText: "Failed",
      };
    }
  }

  computeResize(w: number, h: number) {
    if (!this.resizeEnabled()) return { outW: w, outH: h };
    const mw = Math.max(1, this.maxWidth());
    const mh = Math.max(1, this.maxHeight());
    const r = Math.min(mw / w, mh / h, 1);
    return { outW: Math.round(w * r), outH: Math.round(h * r) };
  }

 resolveOutputSettings(it: ImgItem, realAlpha: boolean)
{
    const mode = this.qualityMode();
    const format = this.outputFormat();

    const srcIsPng = it.type === "image/png";
const needsAlpha = this.keepTransparency() && srcIsPng && realAlpha;


    let mime: string;

    if (format !== "auto") {
      mime =
        format === "jpeg"
          ? "image/jpeg"
          : format === "png"
            ? "image/png"
            : format === "webp"
              ? "image/webp"
              : "image/avif";
    } else {
      mime = needsAlpha ? "image/png" : (mode === "smallest" ? "image/webp" : "image/jpeg");
    }

    let q = this.quality();
    if (mode === "lossless_best") q = 1.0;
    if (mode === "visually_lossless") q = Math.max(q, 0.92);
    if (mode === "balanced") q = Math.min(q, 0.88);
    if (mode === "smallest") q = Math.min(q, 0.78);

    return { mime, q };
  }

  makeOutName(original: string, mime: string) {
    const base = original.replace(/\.[^/.]+$/, "");
    const ext =
      mime === "image/jpeg" ? "jpg" :
      mime === "image/png" ? "png" :
      mime === "image/webp" ? "webp" : "avif";
    return `${base}.suai.${ext}`;
  }

  async copyToClipboard(it: ImgItem) {
    if (!it.outBlob) return;
    try {
      const pngBlob = it.outMime === "image/png"
        ? it.outBlob
        : await (async () => {
            const bmp = await createImageBitmap(it.outBlob!);
            const c = document.createElement("canvas");
            c.width = bmp.width;
            c.height = bmp.height;
            const ctx = c.getContext("2d")!;
            ctx.drawImage(bmp, 0, 0);
            bmp.close();
            return this.canvasToBlob(c, "image/png", 1);
          })();
      await (navigator.clipboard as any).write([
        new ClipboardItem({ "image/png": pngBlob }),
      ]);
      this.copyDone.set(true);
      setTimeout(() => this.copyDone.set(false), 2000);
    } catch {
      // clipboard not supported silently
    }
  }

  async downloadOne(it: ImgItem) {
    if (!it.outBlob || !it.outName) return;
    const a = document.createElement("a");
    a.href = it.outUrl || URL.createObjectURL(it.outBlob);
    a.download = it.outName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async downloadAll() {
    const done = this.items().filter((x) => x.state === "done" && x.outBlob);
    for (const it of done) {
      await this.downloadOne(it);
      await new Promise((r) => setTimeout(r, 120));
    }
  }

  loadImage(url: string) {
    return new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Unable to read image."));
      img.src = url;
    });
  }

  getImageDims(url: string) {
    return new Promise<{ w: number; h: number }>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
      img.onerror = () => reject(new Error("Unable to read image."));
      img.src = url;
    });
  }

  canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number) {
    return new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => {
          if (!b) return reject(new Error("Compression failed (toBlob)."));
          resolve(b);
        },
        mime,
        quality
      );
    });
  }

  setQualityMode(m: QualityMode) {
    this.qualityMode.set(m);
    if (this.preset() !== "custom") this.preset.set("custom");
  }
  setFormat(f: OutputFormat) {
    this.outputFormat.set(f);
    if (this.preset() !== "custom") this.preset.set("custom");
  }
  setResizeEnabled(v: boolean) {
    this.resizeEnabled.set(v);
    if (this.preset() !== "custom") this.preset.set("custom");
  }

  private hasRealAlpha(ctx: CanvasRenderingContext2D, w: number, h: number): boolean {
  // Sample a few pixels only (fast)
  const sample = ctx.getImageData(
    Math.max(0, (w / 2) | 0), Math.max(0, (h / 2) | 0), 1, 1
  ).data;
  return sample[3] < 255; // alpha channel < 255 means transparency
}

}
