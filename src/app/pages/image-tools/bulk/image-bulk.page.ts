/// <reference lib="dom" />

import { CommonModule } from "@angular/common";
import { Component, computed, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { ActivatedRoute, RouterModule } from "@angular/router";
import JSZip from "jszip";
import { GIFEncoder, quantize, applyPalette } from "gifenc";

type BulkMode = "convert" | "gif";
type OutFormat = "image/png" | "image/jpeg" | "image/webp";
type ItemStatus = "queued" | "done" | "error";

type BatchItem = {
  id: string;
  file: File;
  name: string;
  originalBytes: number;
  status: ItemStatus;
  outBlob?: Blob;
  outName?: string;
  outBytes?: number;
  error?: string;
};

type GifFrame = {
  id: string;
  file: File;
  name: string;
  previewUrl: string;
};

@Component({
  standalone: true,
  selector: "app-image-bulk",
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: "./image-bulk.page.html",
  styleUrls: ["./image-bulk.page.scss"],
})
export class ImageBulkPage {
  mode = signal<BulkMode>("convert");

  // ---------- Batch Convert state ----------
  items = signal<BatchItem[]>([]);
  targetFormat = signal<OutFormat>("image/webp");
  quality = signal(0.86);
  busy = signal(false);

  hasItems = computed(() => this.items().length > 0);
  doneCount = computed(() => this.items().filter((i) => i.status === "done").length);
  canDownloadAll = computed(() => this.doneCount() > 0);

  // ---------- Create GIF state ----------
  frames = signal<GifFrame[]>([]);
  delayMs = signal(500);
  loopForever = signal(true);
  maxWidth = signal(480);
  gifBusy = signal(false);
  gifUrl = signal<string | null>(null);
  gifBytes = signal(0);

  hasFrames = computed(() => this.frames().length > 1);
  hasGif = computed(() => !!this.gifUrl());

  constructor(route: ActivatedRoute) {
    const data = route.snapshot.data as { bulkMode?: BulkMode };
    if (data?.bulkMode) this.mode.set(data.bulkMode);
  }

  setMode(m: BulkMode) {
    this.mode.set(m);
  }

  // ===================== Batch Convert =====================

  onPickBatch(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const files = input.files ? Array.from(input.files) : [];
    input.value = "";
    if (!files.length) return;

    const next: BatchItem[] = files
      .filter((f) => f.type.startsWith("image/"))
      .map((f) => ({
        id: `${f.name}-${f.size}-${Math.random().toString(36).slice(2, 8)}`,
        file: f,
        name: f.name,
        originalBytes: f.size,
        status: "queued" as ItemStatus,
      }));
    this.items.update((cur) => [...cur, ...next]);
  }

  removeItem(id: string) {
    this.items.update((cur) => cur.filter((i) => i.id !== id));
  }

  clearBatch() {
    this.items.set([]);
  }

  async convertAll() {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      const mime = this.targetFormat();
      const q = mime === "image/png" ? undefined : this.quality();
      const ext = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";

      const current = this.items();
      for (const it of current) {
        try {
          const blob = await this.convertOne(it.file, mime, q);
          const outName = it.name.replace(/\.[^/.]+$/, "") + "." + ext;
          this.patchItem(it.id, {
            status: "done",
            outBlob: blob,
            outName,
            outBytes: blob.size,
          });
        } catch (e: any) {
          this.patchItem(it.id, { status: "error", error: e?.message || "Conversion failed." });
        }
      }
    } finally {
      this.busy.set(false);
    }
  }

  private patchItem(id: string, patch: Partial<BatchItem>) {
    this.items.update((cur) => cur.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  }

  private async convertOne(file: File, mime: string, quality?: number): Promise<Blob> {
    const url = URL.createObjectURL(file);
    try {
      const img = await this.loadImage(url);
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas not supported in this browser.");
      ctx.drawImage(img, 0, 0);
      return await new Promise((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Export failed."))), mime, quality)
      );
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  private loadImage(url: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Could not read this image."));
      img.src = url;
    });
  }

  downloadItem(it: BatchItem) {
    if (!it.outBlob || !it.outName) return;
    const url = URL.createObjectURL(it.outBlob);
    const a = document.createElement("a");
    a.href = url;
    a.download = it.outName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  async downloadAllZip() {
    const done = this.items().filter((i) => i.status === "done" && i.outBlob && i.outName);
    if (!done.length) return;
    const zip = new JSZip();
    for (const it of done) zip.file(it.outName!, it.outBlob!);
    const blob = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "converted-images.zip";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  prettyBytes(n?: number) {
    if (!n) return "0 B";
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  }

  // ===================== Create GIF =====================

  onPickFrames(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const files = input.files ? Array.from(input.files) : [];
    input.value = "";
    if (!files.length) return;

    const next: GifFrame[] = files
      .filter((f) => f.type.startsWith("image/"))
      .map((f) => ({
        id: `${f.name}-${f.size}-${Math.random().toString(36).slice(2, 8)}`,
        file: f,
        name: f.name,
        previewUrl: URL.createObjectURL(f),
      }));
    this.frames.update((cur) => [...cur, ...next]);
    this.gifUrl.set(null);
  }

  moveFrame(id: string, dir: -1 | 1) {
    const cur = this.frames();
    const idx = cur.findIndex((f) => f.id === id);
    const swapWith = idx + dir;
    if (idx < 0 || swapWith < 0 || swapWith >= cur.length) return;
    const copy = [...cur];
    [copy[idx], copy[swapWith]] = [copy[swapWith], copy[idx]];
    this.frames.set(copy);
  }

  removeFrame(id: string) {
    this.frames.update((cur) => cur.filter((f) => f.id !== id));
  }

  clearFrames() {
    this.frames().forEach((f) => URL.revokeObjectURL(f.previewUrl));
    this.frames.set([]);
    this.gifUrl.set(null);
  }

  async generateGif() {
    const list = this.frames();
    if (list.length < 2 || this.gifBusy()) return;

    this.gifBusy.set(true);
    try {
      const images = await Promise.all(list.map((f) => this.loadImage(f.previewUrl)));

      const maxW = this.maxWidth();
      const firstAspect = images[0].naturalHeight / images[0].naturalWidth;
      const w = Math.min(maxW, images[0].naturalWidth);
      const h = Math.round(w * firstAspect);

      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d")!;

      const enc = GIFEncoder();
      const repeat = this.loopForever() ? 0 : -1;

      for (const img of images) {
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const pixels = new Uint8Array(imgData.data.buffer);
        const palette = quantize(pixels, 256);
        const indexed = applyPalette(pixels, palette);
        enc.writeFrame(indexed, w, h, { palette, delay: this.delayMs(), repeat });
      }
      enc.finish();

      const bytes = enc.bytes();
      const blob = new Blob([bytes], { type: "image/gif" });
      const prev = this.gifUrl();
      if (prev) URL.revokeObjectURL(prev);
      this.gifUrl.set(URL.createObjectURL(blob));
      this.gifBytes.set(blob.size);
    } finally {
      this.gifBusy.set(false);
    }
  }

  downloadGif() {
    const url = this.gifUrl();
    if (!url) return;
    const a = document.createElement("a");
    a.href = url;
    a.download = "animation.gif";
    a.click();
  }
}
