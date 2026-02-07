/* =========================================================
   FILE: src/app/pages/image-tools/convert/image-convert.page.ts
   (NEW FILE)
   ========================================================= */

import { CommonModule, DOCUMENT } from "@angular/common";
import { Component, ElementRef, Inject, ViewChild, signal, computed } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterLink } from "@angular/router";
import JSZip from "jszip";

type OutFmt = "image/png" | "image/jpeg" | "image/webp" | "image/svg+xml" | "image/x-icon";

type Item = {
  id: string;
  file: File;
  name: string;
  type: string;
  size: number;

  srcUrl: string; // blob url
  w?: number;
  h?: number;

  outBlob?: Blob;
  outUrl?: string;
  outName?: string;
  outType?: string;
};

@Component({
  standalone: true,
  selector: "app-image-convert",
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: "./image-convert.page.html",
  styleUrls: [  "./image-convert.page.scss"],
})
export class ImageConvertPage {
  @ViewChild("fileInput") fileInput!: ElementRef<HTMLInputElement>;

  busy = signal(false);
  toast = signal("");
  error = signal("");

  isDrag = signal(false);

  // Output
  outFormat = signal<OutFmt>("image/png");
  jpegQuality = signal(0.9);
  webpQuality = signal(0.9);

  // Resize (optional)
  resizeEnabled = signal(false);
  maxSide = signal(1024);

  // Batch
  items = signal<Item[]>([]);
  hasItems = computed(() => this.items().length > 0);
  convertedCount = computed(() => this.items().filter((x) => !!x.outBlob).length);

  constructor(@Inject(DOCUMENT) private doc: Document) {}

  /* ---------------- Upload / Drop ---------------- */
  openFilePicker() {
    if (this.busy()) return;
    this.fileInput?.nativeElement?.click();
  }

  onDropKey(ev: KeyboardEvent) {
    if (ev.key === "Enter" || ev.key === " ") {
      ev.preventDefault();
      this.openFilePicker();
    }
  }

  onDragOver(ev: DragEvent) {
    ev.preventDefault();
    this.isDrag.set(true);
  }
  onDragLeave(ev: DragEvent) {
    ev.preventDefault();
    this.isDrag.set(false);
  }
  onDrop(ev: DragEvent) {
    ev.preventDefault();
    this.isDrag.set(false);
    const files = Array.from(ev.dataTransfer?.files ?? []);
    if (files.length) this.addFiles(files);
  }

  pick(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    if (files.length) this.addFiles(files);
    input.value = "";
  }

  resetAll() {
    if (this.busy()) return;
    this.revokeAll();
    this.items.set([]);
    this.toast.set("");
    this.error.set("");
  }

  removeItem(id: string) {
    const all = this.items();
    const idx = all.findIndex((x) => x.id === id);
    if (idx < 0) return;

    const it = all[idx];
    this.revokeItem(it);

    const next = [...all.slice(0, idx), ...all.slice(idx + 1)];
    this.items.set(next);
  }

  private addFiles(files: File[]) {
    this.error.set("");
    this.toast.set("");

    const accepted = files.filter((f) => this.isSupportedInput(f));
    if (!accepted.length) {
      this.error.set("Please select image files (PNG/JPG/WEBP/GIF/BMP/SVG).");
      return;
    }

    const next: Item[] = accepted.map((f) => {
      const id = `${Date.now()}_${Math.random().toString(16).slice(2)}`;
      const srcUrl = URL.createObjectURL(f);
      return {
        id,
        file: f,
        name: f.name,
        type: f.type || this.guessMimeFromName(f.name),
        size: f.size,
        srcUrl,
      };
    });

    this.items.set([...next, ...this.items()]);
    // Preload dimensions (non-blocking)
    next.forEach((it) => this.loadDims(it).catch(() => {}));
  }

  private isSupportedInput(f: File) {
    const t = (f.type || "").toLowerCase();
    if (t.startsWith("image/")) return true;
    // SVG sometimes comes as empty type
    const n = f.name.toLowerCase();
    return n.endsWith(".svg");
  }

  private guessMimeFromName(name: string) {
    const n = name.toLowerCase();
    if (n.endsWith(".svg")) return "image/svg+xml";
    if (n.endsWith(".png")) return "image/png";
    if (n.endsWith(".jpg") || n.endsWith(".jpeg")) return "image/jpeg";
    if (n.endsWith(".webp")) return "image/webp";
    if (n.endsWith(".gif")) return "image/gif";
    if (n.endsWith(".bmp")) return "image/bmp";
    return "application/octet-stream";
  }

  /* ---------------- Convert ---------------- */
  async convertAll() {
    if (this.busy()) return;
    if (!this.items().length) return;

    this.busy.set(true);
    this.error.set("");
    this.toast.set("");

    try {
      const fmt = this.outFormat();

      // ICO is a special case: convert each item into a single ICO file
      for (const it of this.items()) {
        // clear existing output
        this.revokeOut(it);
        it.outBlob = undefined;
        it.outUrl = undefined;
        it.outName = undefined;
        it.outType = undefined;

        if (fmt === "image/x-icon") {
          const ico = await this.makeIcoFromFile(it.file);
          it.outBlob = ico;
          it.outType = "image/x-icon";
          it.outName = this.replaceExt(it.name, "ico");
          it.outUrl = URL.createObjectURL(ico);
        } else if (fmt === "image/svg+xml") {
          // If input is already svg, pass-through
          if (this.isSvgFile(it.file)) {
            const blob = new Blob([await it.file.arrayBuffer()], { type: "image/svg+xml" });
            it.outBlob = blob;
            it.outType = "image/svg+xml";
            it.outName = this.replaceExt(it.name, "svg");
            it.outUrl = URL.createObjectURL(blob);
          } else {
            const svgBlob = await this.wrapRasterAsSvg(it.file);
            it.outBlob = svgBlob;
            it.outType = "image/svg+xml";
            it.outName = this.replaceExt(it.name, "svg");
            it.outUrl = URL.createObjectURL(svgBlob);
          }
        } else {
          const out = await this.convertRaster(it.file, fmt);
          it.outBlob = out;
          it.outType = fmt;
          it.outName = this.replaceExt(it.name, this.extFromMime(fmt));
          it.outUrl = URL.createObjectURL(out);
        }
      }

      this.items.set([...this.items()]);
      this.toast.set("Conversion ready. Download individually or ZIP all.");
    } catch (e: any) {
      this.error.set(e?.message ?? "Conversion failed.");
    } finally {
      this.busy.set(false);
    }
  }

  async downloadZip() {
    if (this.busy()) return;

    const ready = this.items().filter((x) => x.outBlob && x.outName);
    if (!ready.length) {
      this.error.set("Convert first, then ZIP download.");
      return;
    }

    this.busy.set(true);
    this.error.set("");
    this.toast.set("");

    try {
      const zip = new JSZip();
      for (const it of ready) {
        zip.file(it.outName!, it.outBlob!);
      }
      const blob = await zip.generateAsync({ type: "blob" });
      const url = URL.createObjectURL(blob);
      this.downloadUrl(url, `smartutilities_image_convert_${Date.now()}.zip`);
      URL.revokeObjectURL(url);
      this.toast.set("ZIP downloaded.");
      setTimeout(() => this.toast.set(""), 1400);
    } finally {
      this.busy.set(false);
    }
  }

  downloadOne(it: Item) {
    if (!it.outUrl || !it.outName) return;
    this.downloadUrl(it.outUrl, it.outName);
  }

  private downloadUrl(url: string, filename: string) {
    const a = this.doc.createElement("a");
    a.href = url;
    a.download = filename;
    this.doc.body.appendChild(a);
    a.click();
    a.remove();
  }

  /* ---------------- Raster convert (PNG/JPG/WEBP) ---------------- */
  private async convertRaster(file: File, fmt: Exclude<OutFmt, "image/svg+xml" | "image/x-icon">) {
    const img = await this.loadImageFromFile(file);
    const { w, h } = this.fitSize(img.width, img.height);

    const canvas = this.doc.createElement("canvas");
    canvas.width = w;
    canvas.height = h;

    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    // JPG/WEBP don’t support alpha well for some viewers — fill white to be safe
    if (fmt === "image/jpeg") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w, h);
    }

    ctx.drawImage(img, 0, 0, w, h);

    const quality = fmt === "image/jpeg" ? this.jpegQuality() : fmt === "image/webp" ? this.webpQuality() : undefined;

    const blob: Blob = await new Promise((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Export failed."))),
        fmt,
        quality
      );
    });

    return blob;
  }

  private fitSize(srcW: number, srcH: number) {
    if (!this.resizeEnabled()) return { w: srcW, h: srcH };

    const max = Math.max(64, Math.round(this.maxSide() || 0));
    const longest = Math.max(srcW, srcH);
    if (longest <= max) return { w: srcW, h: srcH };

    const scale = max / longest;
    return { w: Math.max(1, Math.round(srcW * scale)), h: Math.max(1, Math.round(srcH * scale)) };
  }

  /* ---------------- SVG output ---------------- */
  private async wrapRasterAsSvg(file: File) {
    const img = await this.loadImageFromFile(file);
    const { w, h } = this.fitSize(img.width, img.height);

    // Convert to PNG data URL, then embed in SVG <image>
    const pngBlob = await this.convertRaster(file, "image/png");
    const dataUrl = await this.blobToDataUrl(pngBlob);

    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <image href="${this.escapeAttr(dataUrl)}" width="${w}" height="${h}" preserveAspectRatio="none"/>
</svg>`;

    return new Blob([svg], { type: "image/svg+xml" });
  }

  private escapeAttr(v: string) {
    return v.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  /* ---------------- ICO output (real .ico with PNG frames) ---------------- */
  private async makeIcoFromFile(file: File) {
    // Common favicon sizes
    const sizes = [16, 32, 48, 64, 128, 256];

    // Create PNG frames
    const frames: { size: number; png: Uint8Array }[] = [];
    const img = await this.loadImageFromFile(file);

    for (const s of sizes) {
      const canvas = this.doc.createElement("canvas");
      canvas.width = s;
      canvas.height = s;
      const ctx = canvas.getContext("2d")!;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      // transparent background (good for favicon)
      ctx.clearRect(0, 0, s, s);

      // contain-fit into square
      const scale = Math.min(s / img.width, s / img.height);
      const dw = Math.round(img.width * scale);
      const dh = Math.round(img.height * scale);
      const dx = Math.round((s - dw) / 2);
      const dy = Math.round((s - dh) / 2);
      ctx.drawImage(img, dx, dy, dw, dh);

      const blob: Blob = await new Promise((resolve, reject) => {
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("ICO frame export failed."))), "image/png");
      });

      const buf = new Uint8Array(await blob.arrayBuffer());
      frames.push({ size: s, png: buf });
    }

    // ICO format: header + directory entries + image data
    const count = frames.length;
    const headerSize = 6;
    const dirSize = 16 * count;

    let offset = headerSize + dirSize;
    const totalSize = offset + frames.reduce((sum, f) => sum + f.png.length, 0);

    const out = new Uint8Array(totalSize);
    const dv = new DataView(out.buffer);

    // ICONDIR
    dv.setUint16(0, 0, true);      // reserved
    dv.setUint16(2, 1, true);      // type = 1 (icon)
    dv.setUint16(4, count, true);  // count

    // ICONDIRENTRY
    let dirOff = 6;
    for (const f of frames) {
      const w = f.size === 256 ? 0 : f.size;
      const h = f.size === 256 ? 0 : f.size;

      out[dirOff + 0] = w; // width
      out[dirOff + 1] = h; // height
      out[dirOff + 2] = 0; // color count
      out[dirOff + 3] = 0; // reserved

      dv.setUint16(dirOff + 4, 1, true);   // planes
      dv.setUint16(dirOff + 6, 32, true);  // bitcount

      dv.setUint32(dirOff + 8, f.png.length, true); // bytes in resource
      dv.setUint32(dirOff + 12, offset, true);      // image offset

      out.set(f.png, offset);
      offset += f.png.length;
      dirOff += 16;
    }

    return new Blob([out], { type: "image/x-icon" });
  }

  /* ---------------- Helpers ---------------- */
  private isSvgFile(f: File) {
    return (f.type || "").toLowerCase() === "image/svg+xml" || f.name.toLowerCase().endsWith(".svg");
  }

  private extFromMime(m: string) {
    switch (m) {
      case "image/png": return "png";
      case "image/jpeg": return "jpg";
      case "image/webp": return "webp";
      case "image/svg+xml": return "svg";
      case "image/x-icon": return "ico";
      default: return "bin";
    }
  }

  private replaceExt(name: string, ext: string) {
    const base = name.replace(/\.[^.]+$/, "");
    return `${base}.${ext}`;
  }

  private async loadDims(it: Item) {
    try {
      const img = await this.loadImageFromUrl(it.srcUrl);
      it.w = img.width;
      it.h = img.height;
      this.items.set([...this.items()]);
    } catch {}
  }

  private async loadImageFromFile(file: File) {
    // SVG may need to be read as text if browser doesn’t like direct blob loading
    if (this.isSvgFile(file)) {
      const text = await file.text();
      const blob = new Blob([text], { type: "image/svg+xml" });
      const url = URL.createObjectURL(blob);
      try {
        return await this.loadImageFromUrl(url);
      } finally {
        URL.revokeObjectURL(url);
      }
    }

    const url = URL.createObjectURL(file);
    try {
      return await this.loadImageFromUrl(url);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  private loadImageFromUrl(url: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Could not load image."));
      img.src = url;
    });
  }

  private async blobToDataUrl(blob: Blob): Promise<string> {
    const buf = await blob.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = "";
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    const b64 = btoa(binary);
    return `data:${blob.type};base64,${b64}`;
  }

  /* ---------------- Cleanup ---------------- */
  private revokeOut(it: Item) {
    if (it.outUrl?.startsWith("blob:")) URL.revokeObjectURL(it.outUrl);
    it.outUrl = undefined;
  }

  private revokeItem(it: Item) {
    if (it.srcUrl?.startsWith("blob:")) URL.revokeObjectURL(it.srcUrl);
    this.revokeOut(it);
  }

  private revokeAll() {
    for (const it of this.items()) this.revokeItem(it);
  }
}
