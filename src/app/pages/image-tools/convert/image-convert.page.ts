/* =========================================================
   FILE: src/app/pages/image-tools/convert/image-convert.page.ts
   (FULL REPLACE)
   ========================================================= */

import { CommonModule, DOCUMENT } from "@angular/common";
import { ImageToolsQuicknavComponent } from '../../../shared/image-tools-quicknav/image-tools-quicknav.component';
import {
  Component,
  ElementRef,
  Inject,
  ViewChild,
  signal,
  computed,
  OnDestroy,
} from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterLink } from "@angular/router";
import JSZip from "jszip";

type OutFmt =
  | "image/png"
  | "image/jpeg"
  | "image/webp"
  | "image/svg+xml"
  | "image/x-icon";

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
  outUrl?: string; // blob url
  outName?: string;
  outType?: string;
};

@Component({
  standalone: true,
  selector: "app-image-convert",
  imports: [CommonModule, FormsModule, RouterLink, ImageToolsQuicknavComponent],
  templateUrl: "./image-convert.page.html",
  styleUrls: ["./image-convert.page.scss"],
})
export class ImageConvertPage implements OnDestroy {
  @ViewChild("fileInput") fileInput!: ElementRef<HTMLInputElement>;

  busy = signal(false);
  toast = signal("");
  error = signal("");

  isDrag = signal(false);

  // Choose Files dropdown + URL modal
  pickerOpen = signal(false);
  urlOpen = signal(false);
  urlValue = signal("");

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

  ngOnDestroy(): void {
    this.revokeAll();
  }

  /* ---------------- Picker open/close ---------------- */
  togglePicker() {
    if (this.busy()) return;
    this.pickerOpen.set(!this.pickerOpen());
  }

  closePicker() {
    this.pickerOpen.set(false);
  }

  // Hover open/close (desktop)
  private hoverCloseTimer: any = null;

  onHoverOpen() {
    if (this.busy()) return;
    if (this.hoverCloseTimer) {
      clearTimeout(this.hoverCloseTimer);
      this.hoverCloseTimer = null;
    }
    this.pickerOpen.set(true);
  }

  onHoverClose() {
    if (this.busy()) return;
    this.hoverCloseTimer = setTimeout(() => this.pickerOpen.set(false), 120);
  }

  openFilePicker() {
    if (this.busy()) return;
    this.closePicker();
    this.fileInput?.nativeElement?.click(); // must run in user gesture
  }

  /* ---------------- URL modal ---------------- */
  openUrlModal() {
    if (this.busy()) return;
    this.closePicker();
    this.urlValue.set("");
    this.urlOpen.set(true);
  }

  closeUrlModal() {
    this.urlOpen.set(false);
  }

  async addFromUrl() {
    if (this.busy()) return;
    const url = (this.urlValue() || "").trim();
    if (!url) {
      this.error.set("Please paste a valid image URL.");
      return;
    }

    this.busy.set(true);
    this.error.set("");
    this.toast.set("");

    try {
      const res = await fetch(url, { mode: "cors" });
      if (!res.ok) throw new Error("Could not fetch that URL (blocked or not found).");

      const blob = await res.blob();
      const guessedName = this.nameFromUrl(url) || `image_${Date.now()}.${this.extFromMime(blob.type)}`;
      const file = new File([blob], guessedName, { type: blob.type || this.guessMimeFromName(guessedName) });

      if (!this.isSupportedInput(file)) {
        throw new Error("That URL does not look like a supported image format.");
      }

      this.addFiles([file]);
      this.toast.set("Added from URL.");
      setTimeout(() => this.toast.set(""), 1200);
      this.closeUrlModal();
    } catch (e: any) {
      this.error.set(e?.message ?? "Failed to add from URL.");
    } finally {
      this.busy.set(false);
    }
  }

  /* ---------------- Drag & Drop ---------------- */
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

  /* ---------------- Items management ---------------- */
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
      this.error.set("Please select image files (PNG/JPG/WEBP/GIF/BMP/SVG/ICO/HEIC).");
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
    next.forEach((it) => this.loadDims(it).catch(() => {}));
  }

  private isSupportedInput(f: File) {
    const t = (f.type || "").toLowerCase();
    if (t.startsWith("image/")) return true;
    const n = f.name.toLowerCase();
    return (
      n.endsWith(".svg") ||
      n.endsWith(".png") ||
      n.endsWith(".jpg") ||
      n.endsWith(".jpeg") ||
      n.endsWith(".webp") ||
      n.endsWith(".gif") ||
      n.endsWith(".bmp") ||
      n.endsWith(".ico") ||
      n.endsWith(".heic") ||
      n.endsWith(".heif")
    );
  }

  private guessMimeFromName(name: string) {
    const n = name.toLowerCase();
    if (n.endsWith(".svg")) return "image/svg+xml";
    if (n.endsWith(".png")) return "image/png";
    if (n.endsWith(".jpg") || n.endsWith(".jpeg")) return "image/jpeg";
    if (n.endsWith(".webp")) return "image/webp";
    if (n.endsWith(".gif")) return "image/gif";
    if (n.endsWith(".bmp")) return "image/bmp";
    if (n.endsWith(".ico")) return "image/x-icon";
    if (n.endsWith(".heic")) return "image/heic";
    if (n.endsWith(".heif")) return "image/heif";
    return "application/octet-stream";
  }

  private nameFromUrl(url: string) {
    try {
      const u = new URL(url);
      const last = u.pathname.split("/").filter(Boolean).pop() || "";
      if (!last) return "";
      return decodeURIComponent(last);
    } catch {
      return "";
    }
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

      for (const it of this.items()) {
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
          const out = await this.convertRaster(this.fileToSafeFile(it.file), fmt);
          it.outBlob = out;
          it.outType = fmt;
          it.outName = this.replaceExt(it.name, this.extFromMime(fmt));
          it.outUrl = URL.createObjectURL(out);
        }
      }

      this.items.set([...this.items()]);
      this.toast.set("Conversion ready. Download, share, or ZIP all.");
      setTimeout(() => this.toast.set(""), 1800);
    } catch (e: any) {
      this.error.set(e?.message ?? "Conversion failed.");
    } finally {
      this.busy.set(false);
    }
  }

  private fileToSafeFile(f: File) {
    if (f?.name) return f;
    return new File([f], `image_${Date.now()}`, { type: f.type });
  }

  /* ---------------- Download ZIP ---------------- */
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
      for (const it of ready) zip.file(it.outName!, it.outBlob!);

      const blob = await zip.generateAsync({ type: "blob" });
      const url = URL.createObjectURL(blob);

      this.safeDownload(url, `smartutilities_image_convert_${Date.now()}.zip`);
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);

      this.toast.set("ZIP downloaded.");
      setTimeout(() => this.toast.set(""), 1400);
    } finally {
      this.busy.set(false);
    }
  }

  downloadOne(it: Item) {
    if (!it.outBlob || !it.outName) {
      this.error.set("Convert first, then download.");
      return;
    }

    const url = URL.createObjectURL(it.outBlob);
    this.safeDownload(url, it.outName);
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  private safeDownload(url: string, filename: string) {
    const a = this.doc.createElement("a");
    a.href = url;
    a.download = filename;
    a.rel = "noopener";
    a.style.display = "none";
    this.doc.body.appendChild(a);

    requestAnimationFrame(() => {
      a.click();
      a.remove();
    });
  }

  /* ---------------- Share ---------------- */
  async shareOne(it: Item) {
    if (this.busy()) return;
    if (!it.outBlob || !it.outName) {
      this.error.set("Convert first, then share.");
      return;
    }

    const navAny: any = navigator as any;
    const file = new File([it.outBlob], it.outName, {
      type: it.outType || it.outBlob.type || "application/octet-stream",
    });

    if (navAny?.canShare?.({ files: [file] }) && navAny?.share) {
      try {
        await navAny.share({
          title: "SmartUtilitiesAI — Image Convert",
          text: "Here’s your converted image.",
          files: [file],
        });
        this.toast.set("Shared.");
        setTimeout(() => this.toast.set(""), 1200);
        return;
      } catch {}
    }

    this.downloadOne(it);
    this.toast.set("Sharing not supported here — downloaded instead.");
    setTimeout(() => this.toast.set(""), 1600);
  }

  async shareZipAll() {
    if (this.busy()) return;

    const ready = this.items().filter((x) => x.outBlob && x.outName);
    if (!ready.length) {
      this.error.set("Convert first, then share/ZIP.");
      return;
    }

    this.busy.set(true);
    this.error.set("");

    try {
      const zip = new JSZip();
      for (const it of ready) zip.file(it.outName!, it.outBlob!);

      const blob = await zip.generateAsync({ type: "blob" });
      const name = `smartutilities_image_convert_${Date.now()}.zip`;
      const file = new File([blob], name, { type: "application/zip" });

      const navAny: any = navigator as any;
      if (navAny?.canShare?.({ files: [file] }) && navAny?.share) {
        await navAny.share({
          title: "SmartUtilitiesAI — Image Convert",
          text: "Converted images (ZIP).",
          files: [file],
        });
        this.toast.set("Shared ZIP.");
        setTimeout(() => this.toast.set(""), 1200);
      } else {
        const url = URL.createObjectURL(blob);
        this.safeDownload(url, name);
        window.setTimeout(() => URL.revokeObjectURL(url), 4000);
        this.toast.set("Sharing not supported — downloaded ZIP.");
        setTimeout(() => this.toast.set(""), 1600);
      }
    } finally {
      this.busy.set(false);
    }
  }

  /* ---------------- Raster convert ---------------- */
  private async convertRaster(
    file: File,
    fmt: Exclude<OutFmt, "image/svg+xml" | "image/x-icon">
  ) {
    const img = await this.loadImageFromFile(file);
    const { w, h } = this.fitSize(img.width, img.height);

    const canvas = this.doc.createElement("canvas");
    canvas.width = w;
    canvas.height = h;

    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    if (fmt === "image/jpeg") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w, h);
    }

    ctx.drawImage(img, 0, 0, w, h);

    const quality =
      fmt === "image/jpeg"
        ? this.jpegQuality()
        : fmt === "image/webp"
        ? this.webpQuality()
        : undefined;

    const blob: Blob = await new Promise((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Export failed."))), fmt, quality);
    });

    return blob;
  }

  private fitSize(srcW: number, srcH: number) {
    if (!this.resizeEnabled()) return { w: srcW, h: srcH };

    const max = Math.max(64, Math.round(this.maxSide() || 0));
    const longest = Math.max(srcW, srcH);
    if (longest <= max) return { w: srcW, h: srcH };

    const scale = max / longest;
    return {
      w: Math.max(1, Math.round(srcW * scale)),
      h: Math.max(1, Math.round(srcH * scale)),
    };
  }

  /* ---------------- SVG output ---------------- */
  private async wrapRasterAsSvg(file: File) {
    const img = await this.loadImageFromFile(file);
    const { w, h } = this.fitSize(img.width, img.height);

    const pngBlob = await this.convertRaster(file, "image/png");
    const dataUrl = await this.blobToDataUrl(pngBlob);

    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <image href="${this.escapeAttr(dataUrl)}" width="${w}" height="${h}" preserveAspectRatio="none"/>
</svg>`;

    return new Blob([svg], { type: "image/svg+xml" });
  }

  private escapeAttr(v: string) {
    return v
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  /* ---------------- ICO output ---------------- */
  private async makeIcoFromFile(file: File) {
    const sizes = [16, 32, 48, 64, 128, 256];

    const frames: { size: number; png: Uint8Array }[] = [];
    const img = await this.loadImageFromFile(file);

    for (const s of sizes) {
      const canvas = this.doc.createElement("canvas");
      canvas.width = s;
      canvas.height = s;

      const ctx = canvas.getContext("2d")!;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.clearRect(0, 0, s, s);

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

    const count = frames.length;
    const headerSize = 6;
    const dirSize = 16 * count;

    let offset = headerSize + dirSize;
    const totalSize = offset + frames.reduce((sum, f) => sum + f.png.length, 0);

    const out = new Uint8Array(totalSize);
    const dv = new DataView(out.buffer);

    dv.setUint16(0, 0, true);
    dv.setUint16(2, 1, true);
    dv.setUint16(4, count, true);

    let dirOff = 6;
    for (const f of frames) {
      const w = f.size === 256 ? 0 : f.size;
      const h = f.size === 256 ? 0 : f.size;

      out[dirOff + 0] = w;
      out[dirOff + 1] = h;
      out[dirOff + 2] = 0;
      out[dirOff + 3] = 0;

      dv.setUint16(dirOff + 4, 1, true);
      dv.setUint16(dirOff + 6, 32, true);

      dv.setUint32(dirOff + 8, f.png.length, true);
      dv.setUint32(dirOff + 12, offset, true);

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

  /* ---------------- Icons (real SVG) ---------------- */
  iconFilePlus = `
<svg viewBox="0 0 24 24" aria-hidden="true">
  <path fill="currentColor" d="M14 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zm0 2.5L18.5 9H14z"/>
  <path fill="currentColor" d="M12 11a1 1 0 0 1 1 1v2h2a1 1 0 1 1 0 2h-2v2a1 1 0 1 1-2 0v-2H9a1 1 0 1 1 0-2h2v-2a1 1 0 0 1 1-1z"/>
</svg>`;

  iconFolder = `
<svg viewBox="0 0 24 24" aria-hidden="true">
  <path fill="currentColor" d="M10 4l2 2h8a2 2 0 0 1 2 2v10a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V6a2 2 0 0 1 2-2h6z"/>
</svg>`;

  iconLink = `
<svg viewBox="0 0 24 24" aria-hidden="true">
  <path fill="currentColor" d="M10.6 13.4a1 1 0 0 1 0-1.4l2.4-2.4a3 3 0 1 1 4.2 4.2l-2 2a3 3 0 0 1-4.2 0 1 1 0 1 1 1.4-1.4 1 1 0 0 0 1.4 0l2-2a1 1 0 1 0-1.4-1.4l-2.4 2.4a1 1 0 0 1-1.4 0z"/>
  <path fill="currentColor" d="M13.4 10.6a1 1 0 0 1 0 1.4L11 14.4a3 3 0 1 1-4.2-4.2l2-2a3 3 0 0 1 4.2 0 1 1 0 1 1-1.4 1.4 1 1 0 0 0-1.4 0l-2 2a1 1 0 1 0 1.4 1.4l2.4-2.4a1 1 0 0 1 1.4 0z"/>
</svg>`;

  iconDropbox = `
<svg viewBox="0 0 24 24" aria-hidden="true">
  <path fill="currentColor" d="M6.1 4.2L12 8.1 8.1 11 2.2 7.2 6.1 4.2zm11.8 0l3.9 3-5.9 3.8L12 8.1l5.9-3.9zM2.2 13.1l5.9-3.8 3.9 2.9-5.9 3.8-3.9-2.9zm19.6 0l-3.9 2.9-5.9-3.8 3.9-2.9 5.9 3.8zM12 16.3l3.9-2.9 2 .9v1.6L12 20.1 6.1 15.9v-1.6l2-.9 3.9 2.9z"/>
</svg>`;

  iconGDrive = `
<svg viewBox="0 0 24 24" aria-hidden="true">
  <path fill="#0F9D58" d="M7.7 20.5L3.2 12.7c-.4-.7-.4-1.5 0-2.2l4.5 7.8c-.4.7-.4 1.5 0 2.2z"/>
  <path fill="#4285F4" d="M16.3 20.5H7.7c-.8 0-1.5-.4-1.9-1.1l4.5-7.8c.4.7 1.1 1.1 1.9 1.1h9c-.4.7-1.1 1.1-1.9 1.1z"/>
  <path fill="#F4B400" d="M20.8 12.7l-4.5 7.8c.8 0 1.5-.4 1.9-1.1l3.5-6.1c.4-.7.4-1.5 0-2.2l-4.5-7.8c-.4-.7-1.1-1.1-1.9-1.1l4.5 7.8c.4.7.4 1.5 0 2.2z"/>
  <path fill="#DB4437" d="M12 3.4c-.8 0-1.5.4-1.9 1.1L5.6 12.3l4.5 7.8c.4.7 1.1 1.1 1.9 1.1l4.5-7.8-4.5-7.8c-.4-.7-1.1-1.1-1.9-1.1z"/>
</svg>`;

  iconOneDrive = `
<svg viewBox="0 0 24 24" aria-hidden="true">
  <path fill="#0078D4" d="M10.3 9.1c.8-2.1 2.8-3.6 5.1-3.6 2.8 0 5.1 2.2 5.2 5 1.4.4 2.4 1.7 2.4 3.2 0 1.9-1.6 3.4-3.6 3.4H8.2c-2.3 0-4.2-1.7-4.2-3.9 0-2 1.6-3.6 3.6-3.8 0-1.8 1.5-3.3 3.3-3.3.7 0 1.4.2 1.9.6z"/>
</svg>`;
}
