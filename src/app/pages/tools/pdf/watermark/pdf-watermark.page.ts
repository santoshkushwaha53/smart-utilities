import { CommonModule } from "@angular/common";
import {
  Component,
  signal,
  ViewChild,
  ElementRef,
  AfterViewChecked,
} from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterModule } from "@angular/router";
import { PDFJS_WORKER_SRC } from "../../../../core/pdf/pdfjs-worker";

import { PDFDocument, StandardFonts, rgb, degrees } from "pdf-lib";
import * as pdfjsLib from "pdfjs-dist";

(pdfjsLib as any).GlobalWorkerOptions.workerSrc = PDFJS_WORKER_SRC;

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
export class PdfWatermarkPage implements AfterViewChecked {
  private pdfFile: File | null = null;
  private pdfArray: Uint8Array | null = null;

  processModalOpen = signal(false);
  processDone = signal(false);
  progressPct = signal(0);
  statusText = signal("");

  pdfName = signal<string>("");
  pdfBytes = signal<number | null>(null);
  pdfPages = signal<number | null>(null);

  wmType: WMType = "text";
  applyTo: ApplyTo = "all";
  rangeFrom = 1;
  rangeTo = 1;

  position: Pos = "center";
  margin = 24;

  rotation = -35;
  opacity = 0.22;

  textValue = "CONFIDENTIAL";
  fontSize = 54;
  textColor = "#111827";

  private wmImageBytes: Uint8Array | null = null;
  wmImageName = signal<string>("");
  imgScale = 20;

  outBlob = signal<Blob | null>(null);
  outUrl = signal<string>("");
  outName = signal<string>("watermarked.pdf");

  busy = signal<boolean>(false);
  progress = signal<number>(0);
  errorMsg = signal<string>("");
  infoMsg = signal<string>("");

  // INPUT PREVIEW
  private inputPdfJsDoc: any = null;
  inputPreviewReady = signal(false);
  private pendingInputPreviewPage: number | null = null;

  @ViewChild("inputPreviewFrame", { static: false })
  inputPreviewFrame?: ElementRef<HTMLDivElement>;

  @ViewChild("inputPreviewCanvas", { static: false })
  inputPreviewCanvas?: ElementRef<HTMLCanvasElement>;

  // OUTPUT PREVIEW
  private previewPdfJsDoc: any = null;
  private previewBytes: Uint8Array | null = null;
  private pendingPreviewPage: number | null = null;
  private previewDocLoaded = false;

  previewUrl = signal<string>("");
  previewPages = signal<number>(0);
  previewPage = signal<number>(1);
  previewBusy = signal<boolean>(false);
  previewReady = signal<boolean>(false);

  @ViewChild("previewFrame", { static: false })
  previewFrame?: ElementRef<HTMLDivElement>;

  @ViewChild("previewCanvas", { static: false })
  previewCanvas?: ElementRef<HTMLCanvasElement>;

  ngAfterViewChecked(): void {
    if (
      this.pendingInputPreviewPage !== null &&
      this.inputPreviewFrame?.nativeElement &&
      this.inputPreviewCanvas?.nativeElement &&
      this.inputPdfJsDoc
    ) {
      const pageToRender = this.pendingInputPreviewPage;
      this.pendingInputPreviewPage = null;
      void this.renderInputPreview(pageToRender);
    }

    if (
      this.pendingPreviewPage !== null &&
      this.previewFrame?.nativeElement &&
      this.previewCanvas?.nativeElement &&
      this.previewBytes
    ) {
      const pageToRender = this.pendingPreviewPage;
      this.pendingPreviewPage = null;
      void this.loadPreviewDocAndRender(pageToRender);
    }
  }

  async onPickPdf(ev: Event) {
  const input = ev.target as HTMLInputElement;
  const file = input.files?.[0] || null;
  input.value = "";

  this.clearOutput();
  this.errorMsg.set("");
  this.infoMsg.set("");
  this.inputPreviewReady.set(false);

  if (!file) return;

  if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") {
    this.errorMsg.set("Please select a valid PDF file.");
    return;
  }

  try {
    this.pdfFile = file;

    const buf = await file.arrayBuffer();
    // Keep an independent copy — pdfjs transfers its buffer to the worker (neutering it)
    const localBytes = new Uint8Array(buf.slice(0));
    this.pdfArray = localBytes;

    const doc = await PDFDocument.load(new Uint8Array(localBytes));
    const pages = doc.getPageCount();

    this.pdfName.set(file.name);
    this.pdfBytes.set(file.size);
    this.pdfPages.set(pages);

    this.rangeFrom = 1;
    this.rangeTo = pages;
    this.outName.set(this.suggestOutName(file.name));

    // Pass buf (original) to pdfjs — it can transfer this freely; localBytes copy is safe
    const loadingTask = (pdfjsLib as any).getDocument({ data: buf });
    this.inputPdfJsDoc = await loadingTask.promise;

    this.pendingInputPreviewPage = 1;
    this.infoMsg.set("PDF loaded. Configure watermark settings and click Apply.");
  } catch (e) {
    console.error(e);
    this.errorMsg.set("Could not read this PDF. Try another file.");
  }
}

  private async renderInputPreview(pageNo: number) {
    const canvas = this.inputPreviewCanvas?.nativeElement;
    const frame = this.inputPreviewFrame?.nativeElement;
    if (!canvas || !frame || !this.inputPdfJsDoc) return;

    const page = await this.inputPdfJsDoc.getPage(pageNo);

    const viewport1 = page.getViewport({ scale: 1 });
    const frameWidth = Math.max(240, frame.clientWidth - 28);
    const scale = frameWidth / viewport1.width;
    const viewport = page.getViewport({ scale });

    const dpr = window.devicePixelRatio || 1;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = Math.floor(viewport.width * dpr);
    canvas.height = Math.floor(viewport.height * dpr);

    canvas.style.width = `${Math.floor(viewport.width)}px`;
    canvas.style.height = `${Math.floor(viewport.height)}px`;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    await page.render({
      canvasContext: ctx,
      viewport,
    }).promise;

    this.inputPreviewReady.set(true);
  }

  download() {
    const url = this.outUrl();
    const name = this.outName();
    if (!url) return;

    const a = document.createElement("a");
    a.href = url;
    a.download = name || "watermarked.pdf";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  downloadAndCloseModal() {
    this.download();
    this.processModalOpen.set(false);
  }

  closeProcessModal() {
    if (this.busy()) return;
    this.processModalOpen.set(false);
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
    } catch (e) {
      console.error(e);
      this.errorMsg.set("Could not read the watermark image.");
    }
  }

  clearImage() {
    this.wmImageBytes = null;
    this.wmImageName.set("");
  }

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

    this.pdfFile = null;
    this.pdfArray = null;

    this.pdfName.set("");
    this.pdfBytes.set(null);
    this.pdfPages.set(null);

    this.wmType = "text";
    this.applyTo = "all";
    this.rangeFrom = 1;
    this.rangeTo = 1;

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
    this.infoMsg.set("");
    this.progress.set(0);

    this.clearOutput();

    this.inputPdfJsDoc = null;
    this.inputPreviewReady.set(false);
    this.pendingInputPreviewPage = null;

    const inputCanvas = this.inputPreviewCanvas?.nativeElement;
    const inputCtx = inputCanvas?.getContext("2d");
    if (inputCanvas && inputCtx) {
      inputCtx.clearRect(0, 0, inputCanvas.width, inputCanvas.height);
      inputCanvas.width = 0;
      inputCanvas.height = 0;
    }
  }

async applyWatermark() {
  if (!this.canRun()) {
    this.errorMsg.set("Please load a PDF and complete watermark settings.");
    return;
  }

  this.errorMsg.set("");
  this.infoMsg.set("");
  this.busy.set(true);

  this.processModalOpen.set(true);
  this.processDone.set(false);
  this.progressPct.set(8);
  this.statusText.set("Reading PDF…");

  const startedAt = Date.now();
  const minModalMs = 1200;

  try {
    if (!this.pdfFile) {
      throw new Error("Input PDF file is missing.");
    }

    const freshBuffer = await this.pdfFile.arrayBuffer();
    const sourceBytes = new Uint8Array(freshBuffer);
    const doc = await PDFDocument.load(sourceBytes);

    const pages = doc.getPages();
    const total = pages.length;

    if (!total) {
      throw new Error("This PDF has no pages.");
    }

    let startIdx = 0;
    let endIdx = total - 1;

    if (this.applyTo === "range") {
      startIdx = Math.max(0, this.rangeFrom - 1);
      endIdx = Math.min(total - 1, this.rangeTo - 1);
    }

    const rot = degrees(Number(this.rotation || 0));
    const op = this.clamp(Number(this.opacity || 0.22), 0.05, 1);

    let font: any = null;
    let embeddedImg: any = null;

    this.progressPct.set(22);
    this.statusText.set("Preparing watermark…");

    if (this.wmType === "text") {
      const text = (this.textValue || "").trim();
      if (!text) {
        throw new Error("Watermark text is empty.");
      }

      font = await doc.embedFont(StandardFonts.HelveticaBold);
    } else {
      if (!this.wmImageBytes || !this.wmImageName()) {
        throw new Error("Watermark image is missing.");
      }

      const name = this.wmImageName().toLowerCase();
      const bytes = this.wmImageBytes;

      if (name.endsWith(".png")) {
        embeddedImg = await doc.embedPng(bytes);
      } else {
        embeddedImg = await doc.embedJpg(bytes);
      }
    }

    const applyCount = Math.max(1, endIdx - startIdx + 1);
    let done = 0;

    for (let i = startIdx; i <= endIdx; i++) {
      const page = pages[i];
      const { width, height } = page.getSize();

      this.statusText.set(`Applying watermark to page ${done + 1} of ${applyCount}…`);

      if (this.wmType === "text") {
        const text = (this.textValue || "").trim();
        const size = this.clamp(Number(this.fontSize || 54), 6, 200);
        const color = this.hexToRgb(this.textColor || "#111827");

        const textW = font.widthOfTextAtSize(text, size);
        const textH = size;

        const pos = this.resolvePosition(width, height, textW, textH);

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
        const scalePct = this.clamp(Number(this.imgScale || 20), 5, 400) / 100;
        const imgW = embeddedImg.width * scalePct;
        const imgH = embeddedImg.height * scalePct;

        const pos = this.resolvePosition(width, height, imgW, imgH);

        page.drawImage(embeddedImg, {
          x: pos.x,
          y: pos.y,
          width: imgW,
          height: imgH,
          rotate: rot,
          opacity: op,
        });
      }

      done++;
      const pct = 22 + Math.round((done / applyCount) * 64);
      this.progressPct.set(Math.min(92, pct));

      await this.sleep(0);
    }

    this.statusText.set("Saving watermarked PDF…");
    this.progressPct.set(95);

    const outBytes = await doc.save({
      useObjectStreams: false,
      addDefaultPage: false,
    });

    const blob = new Blob([outBytes], { type: "application/pdf" });

    this.setOutput(blob, this.outName() || "watermarked.pdf");

    this.previewBytes = new Uint8Array(outBytes);
    this.previewUrl.set(this.outUrl());
    this.previewDocLoaded = false;
    this.pendingPreviewPage = 1;

    this.progressPct.set(100);
    this.statusText.set("Done");
    this.infoMsg.set("Watermarked PDF ready.");

    const elapsed = Date.now() - startedAt;
    if (elapsed < minModalMs) {
      await this.sleep(minModalMs - elapsed);
    }

    this.processDone.set(true);
  } catch (e: any) {
    console.error("Watermark failed:", e);

    const elapsed = Date.now() - startedAt;
    if (elapsed < minModalMs) {
      await this.sleep(minModalMs - elapsed);
    }

    this.processModalOpen.set(false);
    this.processDone.set(false);
    this.statusText.set("");

    const realMsg =
      typeof e?.message === "string" && e.message.trim()
        ? e.message
        : "Failed to watermark this PDF. Try different settings or a smaller file.";

    this.errorMsg.set(realMsg);
  } finally {
    this.busy.set(false);
  }
}
 clearOutput() {
  const url = this.outUrl();
  if (url) URL.revokeObjectURL(url);

  this.outBlob.set(null);
  this.outUrl.set("");
  this.outName.set(this.pdfName() ? this.suggestOutName(this.pdfName()) : "watermarked.pdf");
  this.clearPreview();
}

  clearOutputOnlyKeepPdfLoaded() {
    this.clearOutput();
    this.errorMsg.set("");
    this.infoMsg.set("Output cleared.");
    this.progress.set(0);
  }

  clearPreview() {
    this.previewUrl.set("");
    this.previewPages.set(0);
    this.previewPage.set(1);
    this.previewBusy.set(false);
    this.previewReady.set(false);
    this.previewPdfJsDoc = null;
    this.previewBytes = null;
    this.previewDocLoaded = false;
    this.pendingPreviewPage = null;

    const canvas = this.previewCanvas?.nativeElement;
    const ctx = canvas?.getContext("2d") || null;

    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      canvas.width = 0;
      canvas.height = 0;
      canvas.style.width = "0px";
      canvas.style.height = "0px";
    }
  }

  private setOutput(blob: Blob, name: string) {
    const old = this.outUrl();
    if (old) URL.revokeObjectURL(old);

    const url = URL.createObjectURL(blob);
    this.outUrl.set(url);
    this.outBlob.set(blob);
    this.outName.set(name || "watermarked.pdf");
  }

  private async loadPreviewDocAndRender(pageNum = 1) {
    if (!this.previewBytes) return;
    if (!this.previewFrame?.nativeElement || !this.previewCanvas?.nativeElement) {
      this.pendingPreviewPage = pageNum;
      return;
    }

    this.previewBusy.set(true);
    this.previewReady.set(false);

    try {
      if (!this.previewDocLoaded) {
        // Slice so pdfjs can transfer freely without neutering previewBytes
        const loadingTask = (pdfjsLib as any).getDocument({
          data: this.previewBytes!.slice(0),
        });
        this.previewPdfJsDoc = await loadingTask.promise;
        this.previewDocLoaded = true;
        this.previewPages.set(this.previewPdfJsDoc.numPages || 0);
      }

      const totalPages = this.previewPdfJsDoc.numPages || 0;
      const safePage = Math.min(Math.max(1, pageNum), totalPages || 1);
      this.previewPage.set(safePage);

      await this.renderPreviewPage(safePage);
      this.previewReady.set(true);
      this.infoMsg.set("Done! Your watermarked PDF is ready to download.");
    } catch (err) {
      console.error("Preview render error:", err);
      this.errorMsg.set("Could not render preview. Please try again.");
    } finally {
      this.previewBusy.set(false);
    }
  }

  private async renderPreviewPage(pageNo: number) {
    const canvas = this.previewCanvas?.nativeElement;
    const frame = this.previewFrame?.nativeElement;
    if (!canvas || !frame || !this.previewPdfJsDoc) return;

    const page = await this.previewPdfJsDoc.getPage(pageNo);

    const viewport1 = page.getViewport({ scale: 1 });
    const frameWidth = Math.max(240, frame.clientWidth - 28);
    const scale = frameWidth / viewport1.width;
    const viewport = page.getViewport({ scale });

    const dpr = window.devicePixelRatio || 1;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = Math.floor(viewport.width * dpr);
    canvas.height = Math.floor(viewport.height * dpr);

    canvas.style.width = `${Math.floor(viewport.width)}px`;
    canvas.style.height = `${Math.floor(viewport.height)}px`;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    await page.render({
      canvasContext: ctx,
      viewport,
    }).promise;
  }

  async previewPrev() {
    if (this.previewBusy() || !this.previewPdfJsDoc) return;
    const p = Math.max(1, this.previewPage() - 1);
    this.previewPage.set(p);
    this.previewBusy.set(true);
    try {
      await this.renderPreviewPage(p);
      this.previewReady.set(true);
    } finally {
      this.previewBusy.set(false);
    }
  }

  async previewNext() {
    if (this.previewBusy() || !this.previewPdfJsDoc) return;
    const p = Math.min(this.previewPages(), this.previewPage() + 1);
    this.previewPage.set(p);
    this.previewBusy.set(true);
    try {
      await this.renderPreviewPage(p);
      this.previewReady.set(true);
    } finally {
      this.previewBusy.set(false);
    }
  }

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
        ? cleaned.split("").map((c) => c + c).join("")
        : cleaned.padEnd(6, "0").slice(0, 6);

    const r = parseInt(h.slice(0, 2), 16) / 255;
    const g = parseInt(h.slice(2, 4), 16) / 255;
    const b = parseInt(h.slice(4, 6), 16) / 255;

    return {
      r: this.clamp01(r),
      g: this.clamp01(g),
      b: this.clamp01(b),
    };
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
