// =========================================================
// FILE: src/app/pages/tools/pdf/watermark/pdf-watermark.page.ts
// (FULL REPLACE) — Watermark PDF (Text/Image) using pdf-lib
// ✅ Local-only processing
// ✅ Pro UI states (progress, status, download)
// ✅ Preview output PDF (pdf.js) with Prev/Next
// =========================================================

import { CommonModule } from "@angular/common";
import { Component, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterModule } from "@angular/router";

import { PDFDocument, StandardFonts, rgb, degrees } from "pdf-lib";

// Preview (pdf.js)
import * as pdfjsLib from "pdfjs-dist";
import pdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";

type WMType = "text" | "image";
type ApplyTo = "all" | "range";
type Pos =
  | "center"
  | "topLeft"
  | "topRight"
  | "bottomLeft"
  | "bottomRight"
  | "topCenter"
  | "bottomCenter";

@Component({
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: "./pdf-watermark.page.html",
  styleUrls: ["./pdf-watermark.page.scss"],
})
export class PdfWatermarkPage {
  // Input PDF
  private pdfFile: File | null = null;
  private pdfArray: Uint8Array | null = null;

  pdfName = signal<string>("");
  pdfBytes = signal<number | null>(null);
  pdfPages = signal<number | null>(null);

  // Watermark type & common settings
  wmType: WMType = "text";
  applyTo: ApplyTo = "all";
  rangeFrom = 1;
  rangeTo = 1;

  position: Pos = "center";
  margin = 24;

  rotation = -35; // degrees
  opacity = 0.22;

  // Text watermark
  textValue = "CONFIDENTIAL";
  fontSize = 54;
  textColor = "#111827"; // theme-safe default (dark gray for light theme)

  // Image watermark
  private wmImageBytes: Uint8Array | null = null;
  wmImageName = signal<string>("");
  imgScale = 20; // %

  // Output
  outUrl = signal<string>("");
  outName = signal<string>("watermarked.pdf");

  // UI state
  busy = signal<boolean>(false);
  progress = signal<number>(0);
  errorMsg = signal<string>("");
  infoMsg = signal<string>("");

  // Preview state (output PDF)
  previewUrl = signal<string>("");
  previewPages = signal<number>(0);
  previewPage = signal<number>(1);
  previewBusy = signal<boolean>(false);

  // -----------------------------
  // File pick handlers
  // -----------------------------
  async onPickPdf(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0] || null;
    input.value = "";

    this.clearOutput();
    this.errorMsg.set("");
    this.infoMsg.set("");

    if (!file) return;
    if (file.type !== "application/pdf") {
      this.errorMsg.set("Please select a valid PDF file.");
      return;
    }

    try {
      this.pdfFile = file;
      const buf = await file.arrayBuffer();
      this.pdfArray = new Uint8Array(buf);

      const doc = await PDFDocument.load(this.pdfArray);
      const pages = doc.getPageCount();

      this.pdfName.set(file.name);
      this.pdfBytes.set(file.size);
      this.pdfPages.set(pages);

      this.rangeFrom = 1;
      this.rangeTo = pages;

      this.outName.set(this.suggestOutName(file.name));
      this.infoMsg.set("PDF loaded. Configure watermark settings and click Apply.");
    } catch {
      this.errorMsg.set("Could not read this PDF. Try another file.");
    }
  }

  async onPickImage(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0] || null;
    input.value = "";

    this.errorMsg.set("");
    this.infoMsg.set("");

    if (!file) return;
    const ok = file.type === "image/png" || file.type === "image/jpeg";
    if (!ok) {
      this.errorMsg.set("Please upload a PNG or JPG watermark image.");
      return;
    }

    try {
      const buf = await file.arrayBuffer();
      this.wmImageBytes = new Uint8Array(buf);
      this.wmImageName.set(file.name);
      this.infoMsg.set("Watermark image loaded.");
    } catch {
      this.errorMsg.set("Could not read the watermark image.");
    }
  }

  clearImage() {
    this.wmImageBytes = null;
    this.wmImageName.set("");
  }

  // -----------------------------
  // UI helpers
  // -----------------------------
  canRun(): boolean {
    if (this.busy()) return false;
    if (!this.pdfArray || !this.pdfFile) return false;

    if (this.applyTo === "range") {
      const max = this.pdfPages() || 1;
      if (this.rangeFrom < 1 || this.rangeTo < 1) return false;
      if (this.rangeFrom > this.rangeTo) return false;
      if (this.rangeFrom > max || this.rangeTo > max) return false;
    }

    if (this.wmType === "text") {
      return (this.textValue || "").trim().length > 0;
    }

    // image mode
    return !!this.wmImageBytes;
  }

  fmtBytes(n: number): string {
    const units = ["B", "KB", "MB", "GB"];
    let v = n;
    let i = 0;
    while (v >= 1024 && i < units.length - 1) {
      v = v / 1024;
      i++;
    }
    return `${v.toFixed(i === 0 ? 0 : 2)} ${units[i]}`;
  }

  resetAll() {
    if (this.busy()) return;

    this.wmType = "text";
    this.applyTo = "all";
    this.position = "center";
    this.margin = 24;

    this.rotation = -35;
    this.opacity = 0.22;

    this.textValue = "CONFIDENTIAL";
    this.fontSize = 54;
    this.textColor = "#111827";

    this.imgScale = 20;
    this.clearImage();

    this.errorMsg.set("");
    this.infoMsg.set(this.pdfName() ? "Settings reset." : "");
    this.progress.set(0);
    this.clearOutput();
  }

  // -----------------------------
  // Main watermark action
  // -----------------------------
  async applyWatermark() {
    if (!this.canRun()) {
      this.errorMsg.set("Please load a PDF and complete watermark settings.");
      return;
    }

    this.errorMsg.set("");
    this.infoMsg.set("");
    this.busy.set(true);
    this.progress.set(5);

    try {
      // tiny delay to show responsive progress
      await this.sleep(160);

      const doc = await PDFDocument.load(this.pdfArray!);
      const pages = doc.getPages();
      const total = pages.length;

      // page indices
      let startIdx = 0;
      let endIdx = total - 1;

      if (this.applyTo === "range") {
        startIdx = Math.max(0, (this.rangeFrom | 0) - 1);
        endIdx = Math.min(total - 1, (this.rangeTo | 0) - 1);
      }

      const rot = degrees(this.rotation || 0);
      const op = this.clamp(this.opacity, 0.05, 1);

      // resources
      let font: any = null;
      let embeddedImg: any = null;

      if (this.wmType === "text") {
        font = await doc.embedFont(StandardFonts.HelveticaBold);
      } else {
        const bytes = this.wmImageBytes!;
        const name = (this.wmImageName() || "").toLowerCase();
        if (name.endsWith(".png")) embeddedImg = await doc.embedPng(bytes);
        else embeddedImg = await doc.embedJpg(bytes);
      }

      const applyCount = endIdx - startIdx + 1;
      let done = 0;

      for (let i = startIdx; i <= endIdx; i++) {
        const page = pages[i];
        const { width, height } = page.getSize();

        if (this.wmType === "text") {
          const color = this.hexToRgb(this.textColor || "#111827");
          const text = (this.textValue || "").trim();
          const size = this.clamp(this.fontSize, 6, 200);

          // approximate object box for positioning
          const textW = font.widthOfTextAtSize(text, size);
          const pos = this.resolvePosition(width, height, textW, size);

          page.drawText(text, {
            x: pos.x,
            y: pos.y,
            size,
            font,
            color: rgb(color.r, color.g, color.b),
            rotate: rot,
            opacity: op,
          });
        } else {
          const scalePct = this.clamp(this.imgScale, 5, 400) / 100;
          const w = embeddedImg.width * scalePct;
          const h = embeddedImg.height * scalePct;

          const pos = this.resolvePosition(width, height, w, h);
          page.drawImage(embeddedImg, {
            x: pos.x,
            y: pos.y,
            width: w,
            height: h,
            rotate: rot,
            opacity: op,
          });
        }

        done++;
        const pct = 8 + Math.round((done / applyCount) * 86);
        this.progress.set(pct);

        // yield to keep UI responsive on big PDFs
        if (done % 2 === 0) await this.sleep(0);
      }

      const outBytes = await doc.save();
      const outBlob = new Blob([outBytes], { type: "application/pdf" });

      // output download
      this.setOutput(outBlob, this.outName());
      this.progress.set(100);
      this.infoMsg.set("Done! Your watermarked PDF is ready to download.");

      // output preview
      this.clearPreview();
      const purl = URL.createObjectURL(outBlob);
      this.previewUrl.set(purl);
      await this.renderPreviewFromUrl(purl, 1);
    } catch {
      this.errorMsg.set("Failed to watermark this PDF. Try different settings or a smaller file.");
    } finally {
      this.busy.set(false);
    }
  }

  // -----------------------------
  // Output & Preview cleanup
  // -----------------------------
  clearOutput() {
    const url = this.outUrl();
    if (url) URL.revokeObjectURL(url);
    this.outUrl.set("");
    this.clearPreview();
  }

  clearPreview() {
    const url = this.previewUrl();
    if (url) URL.revokeObjectURL(url);
    this.previewUrl.set("");
    this.previewPages.set(0);
    this.previewPage.set(1);

    // clear canvas display
    const canvas = document.getElementById("wmPreviewCanvas") as HTMLCanvasElement | null;
    const ctx = canvas?.getContext("2d") || null;
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  clearOutputOnlyKeepPdfLoaded() {
    // optional helper if you ever need it later
    this.clearOutput();
    this.errorMsg.set("");
    this.infoMsg.set("Output cleared.");
    this.progress.set(0);
  }

  private setOutput(blob: Blob, name: string) {
    // revoke old output URL if any
    const old = this.outUrl();
    if (old) URL.revokeObjectURL(old);

    const url = URL.createObjectURL(blob);
    this.outUrl.set(url);
    this.outName.set(name || "watermarked.pdf");
  }

  // -----------------------------
  // Preview render (pdf.js)
  // -----------------------------
  private async renderPreviewFromUrl(url: string, pageNum = 1) {
    this.previewBusy.set(true);
    try {
      (pdfjsLib as any).GlobalWorkerOptions.workerSrc = pdfWorker;

      const loadingTask = (pdfjsLib as any).getDocument(url);
      const pdf = await loadingTask.promise;

      this.previewPages.set(pdf.numPages);
      this.previewPage.set(Math.min(Math.max(1, pageNum), pdf.numPages));

      const page = await pdf.getPage(this.previewPage());
      const viewport = page.getViewport({ scale: 1.35 });

      const canvas = document.getElementById("wmPreviewCanvas") as HTMLCanvasElement | null;
      if (!canvas) return;

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // HiDPI rendering
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;

      // reset transform then scale
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      await page.render({ canvasContext: ctx, viewport }).promise;
    } finally {
      this.previewBusy.set(false);
    }
  }

  async previewPrev() {
    if (this.previewBusy() || !this.previewUrl()) return;
    const p = Math.max(1, this.previewPage() - 1);
    await this.renderPreviewFromUrl(this.previewUrl(), p);
  }

  async previewNext() {
    if (this.previewBusy() || !this.previewUrl()) return;
    const p = Math.min(this.previewPages(), this.previewPage() + 1);
    await this.renderPreviewFromUrl(this.previewUrl(), p);
  }

  // -----------------------------
  // Utility helpers
  // -----------------------------
  private suggestOutName(original: string): string {
    const dot = original.lastIndexOf(".");
    const base = dot > 0 ? original.slice(0, dot) : original;
    return `${base}-watermarked.pdf`;
  }

  private resolvePosition(pageW: number, pageH: number, objW: number, objH: number) {
    const m = this.clamp(this.margin, 0, 200);

    switch (this.position) {
      case "topLeft":
        return { x: m, y: pageH - objH - m };
      case "topRight":
        return { x: pageW - objW - m, y: pageH - objH - m };
      case "bottomLeft":
        return { x: m, y: m };
      case "bottomRight":
        return { x: pageW - objW - m, y: m };
      case "topCenter":
        return { x: (pageW - objW) / 2, y: pageH - objH - m };
      case "bottomCenter":
        return { x: (pageW - objW) / 2, y: m };
      case "center":
      default:
        return { x: (pageW - objW) / 2, y: (pageH - objH) / 2 };
    }
  }

  private hexToRgb(hex: string) {
    const cleaned = (hex || "").replace("#", "").trim();
    const h =
      cleaned.length === 3
        ? cleaned
            .split("")
            .map((c) => c + c)
            .join("")
        : cleaned.padEnd(6, "0").slice(0, 6);

    const r = parseInt(h.slice(0, 2), 16) / 255;
    const g = parseInt(h.slice(2, 4), 16) / 255;
    const b = parseInt(h.slice(4, 6), 16) / 255;
    return { r: this.clamp01(r), g: this.clamp01(g), b: this.clamp01(b) };
  }

  private clamp01(v: number) {
    if (!Number.isFinite(v)) return 0;
    return Math.max(0, Math.min(1, v));
  }

  private clamp(v: number, min: number, max: number) {
    const n = Number(v);
    if (!Number.isFinite(n)) return min;
    return Math.max(min, Math.min(max, n));
  }

  private sleep(ms: number) {
    return new Promise<void>((r) => setTimeout(r, ms));
  }
}