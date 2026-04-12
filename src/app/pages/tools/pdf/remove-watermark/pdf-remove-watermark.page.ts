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

import { PDFDocument, rgb, PDFName, PDFArray, PDFDict, PDFHexString, PDFString } from "pdf-lib";
import * as pdfjsLib from "pdfjs-dist";

(pdfjsLib as any).GlobalWorkerOptions.workerSrc = PDFJS_WORKER_SRC;

type ApplyTo = "all" | "range";
type AreaPos =
  | "center"
  | "topLeft"
  | "topRight"
  | "bottomLeft"
  | "bottomRight"
  | "topCenter"
  | "bottomCenter"
  | "custom";

@Component({
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: "./pdf-remove-watermark.page.html",
  styleUrls: ["./pdf-remove-watermark.page.scss"],
})
export class PdfRemoveWatermarkPage implements AfterViewChecked {
  private pdfFile: File | null = null;
  private inputPdfJsDoc: any = null;

  pdfName = signal<string>("");
  pdfBytes = signal<number | null>(null);
  pdfPages = signal<number | null>(null);

  applyTo: ApplyTo = "all";
  rangeFrom = 1;
  rangeTo = 1;

  areaPos: AreaPos = "center";

  boxWidth = 260;
  boxHeight = 90;
  margin = 24;

  offsetX = 0;
  offsetY = 0;

  fillColor = "#ffffff";
  fillOpacity = 1;

  busy = signal(false);
  progress = signal(0);
  errorMsg = signal("");
  infoMsg = signal("");

  processModalOpen = signal(false);
  processDone = signal(false);
  progressPct = signal(0);
  statusText = signal("");

  outBlob = signal<Blob | null>(null);
  outUrl = signal("");
  outName = signal("cleaned.pdf");

  // mode
  removalMode: "manual" | "auto" = "manual";

  autoDetectBusy = signal(false);
  autoDetected = signal(false);
  autoDetectMsg = signal("");
  autoDetectConfidence = signal<number>(0);

  detectedBoxX = 0;
  detectedBoxY = 0;
  detectedBoxWidth = 260;
  detectedBoxHeight = 90;

  scanPages = 3;
  detectionSensitivity = 0.65;

  // INPUT PREVIEW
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

  previewUrl = signal("");
  previewPages = signal(0);
  previewPage = signal(1);
  previewBusy = signal(false);
  previewReady = signal(false);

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
      const p = this.pendingInputPreviewPage;
      this.pendingInputPreviewPage = null;
      void this.renderInputPreview(p);
    }

    if (
      this.pendingPreviewPage !== null &&
      this.previewFrame?.nativeElement &&
      this.previewCanvas?.nativeElement &&
      this.previewBytes
    ) {
      const p = this.pendingPreviewPage;
      this.pendingPreviewPage = null;
      void this.loadPreviewDocAndRender(p);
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
    this.autoDetected.set(false);
    this.autoDetectMsg.set("");
    this.autoDetectConfidence.set(0);

    if (!file) return;

    if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") {
      this.errorMsg.set("Please select a valid PDF file.");
      return;
    }

    try {
      this.pdfFile = file;

      const buf = await file.arrayBuffer();
      // Keep a copy — pdfjs transfers its buffer to the worker (neutering the original)
      const bytes = new Uint8Array(buf.slice(0));

      const doc = await PDFDocument.load(new Uint8Array(bytes));
      const pages = doc.getPageCount();

      this.pdfName.set(file.name);
      this.pdfBytes.set(file.size);
      this.pdfPages.set(pages);

      this.rangeFrom = 1;
      this.rangeTo = pages;
      this.outName.set(this.suggestOutName(file.name));

      // Give pdfjs the original buf to transfer; our bytes copy stays intact
      const loadingTask = (pdfjsLib as any).getDocument({ data: buf });
      this.inputPdfJsDoc = await loadingTask.promise;

      this.pendingInputPreviewPage = 1;
      this.infoMsg.set("PDF loaded. Adjust settings and click Remove Watermark.");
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

    await page.render({ canvasContext: ctx, viewport }).promise;
    this.inputPreviewReady.set(true);
  }

  canRun(): boolean {
    if (this.busy()) return false;
    if (!this.pdfFile) return false;

    const max = this.pdfPages() || 1;

    if (this.applyTo === "range") {
      if (this.rangeFrom < 1 || this.rangeTo < 1) return false;
      if (this.rangeFrom > this.rangeTo) return false;
      if (this.rangeFrom > max || this.rangeTo > max) return false;
    }

    return this.boxWidth > 0 && this.boxHeight > 0;
  }

  async autoDetectWatermark() {
    if (!this.pdfFile) {
      this.errorMsg.set("Please upload a PDF first.");
      return;
    }

    this.errorMsg.set("");
    this.autoDetectMsg.set("");
    this.autoDetected.set(false);
    this.autoDetectBusy.set(true);

    try {
      const buffer = await this.pdfFile.arrayBuffer();
      const loadingTask = (pdfjsLib as any).getDocument({ data: buffer });
      const doc = await loadingTask.promise;

      const totalPages = doc.numPages || 0;
      const pagesToScan = Math.max(1, Math.min(this.scanPages || 3, totalPages, 5));

      const rects: Array<{ x: number; y: number; w: number; h: number }> = [];

      for (let i = 1; i <= pagesToScan; i++) {
        const page = await doc.getPage(i);
        const viewport = page.getViewport({ scale: 1.2 });

        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        if (!ctx) continue;

        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);

        await page.render({
          canvasContext: ctx,
          viewport,
        }).promise;

        const rect = this.detectLikelyWatermarkRect(ctx, canvas.width, canvas.height);
        if (rect) rects.push(rect);
      }

      if (!rects.length) {
        this.autoDetectMsg.set("No repeated watermark area was confidently detected. Try Manual mode.");
        return;
      }

      const avg = this.averageRects(rects);
      const DETECT_SCALE = 1.2; // must match viewport scale used in detection

      // Convert canvas pixels → PDF points
      this.detectedBoxX = avg.x / DETECT_SCALE;
      this.detectedBoxY = avg.y / DETECT_SCALE;
      this.detectedBoxWidth = avg.w / DETECT_SCALE;
      this.detectedBoxHeight = avg.h / DETECT_SCALE;

      this.boxWidth = Math.round(this.detectedBoxWidth);
      this.boxHeight = Math.round(this.detectedBoxHeight);
      this.areaPos = "custom";
      this.offsetX = 0;
      this.offsetY = 0;

      const confidence = Math.min(
        95,
        Math.round((0.55 + rects.length * 0.1 + Math.min(0.15, this.detectionSensitivity * 0.15)) * 100)
      );

      this.autoDetectConfidence.set(confidence);
      this.autoDetected.set(true);
      this.autoDetectMsg.set("Possible watermark area detected. Review settings and apply.");
      this.infoMsg.set("Auto Detect suggested a likely watermark area.");
    } catch (e) {
      console.error("Auto detect failed:", e);
      this.errorMsg.set("Auto Detect failed. Please try Manual mode.");
    } finally {
      this.autoDetectBusy.set(false);
    }
  }

  useDetectedArea() {
    this.boxWidth = Math.round(this.detectedBoxWidth);
    this.boxHeight = Math.round(this.detectedBoxHeight);
    this.areaPos = "custom";
    this.offsetX = 0;
    this.offsetY = 0;
    this.infoMsg.set("Detected area applied. You can now remove the watermark.");
  }

  async removeWatermark() {
    if (!this.canRun()) {
      this.errorMsg.set("Please load a PDF and complete the removal settings.");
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

      this.progressPct.set(20);
      this.statusText.set("Stripping watermark layers…");

      const fill = this.hexToRgb(this.fillColor || "#ffffff");
      const applyCount = Math.max(1, endIdx - startIdx + 1);
      let done = 0;

      for (let i = startIdx; i <= endIdx; i++) {
        const page = pages[i];
        const { width, height } = page.getSize();

        this.statusText.set(`Cleaning page ${done + 1} of ${applyCount}…`);

        // ── Strategy 1: Remove ALL annotations ────────────────────────────────
        // Annotation-based watermarks (Acrobat, iLovePDF, Smallpdf, etc.) are
        // rendered OVER the content stream, so a rectangle in the stream won't cover
        // them. Clearing Annots is the only reliable fix.
        try {
          const annotsKey = PDFName.of('Annots');
          if (page.node.has(annotsKey)) {
            page.node.set(annotsKey, doc.context.obj([]));
          }
        } catch {}

        // ── Strategy 2: Remove Optional Content Groups (layers) ───────────────
        // Some tools add watermarks as a named OCG layer.
        try {
          this.stripWatermarkOCGs(doc);
        } catch {}

        // ── Strategy 3: Strip suspicious transparent XObjects from resources ──
        // Content-stream watermarks are often form XObjects with low opacity.
        try {
          this.stripWatermarkXObjects(page, doc);
        } catch {}

        // ── Strategy 4: Draw an opaque cover rectangle ─────────────────────────
        // Catches remaining text/image watermarks drawn directly in the content
        // stream (e.g. diagonal text with low opacity).
        const boxW = this.clamp(Number(this.boxWidth || 260), 10, width);
        const boxH = this.clamp(Number(this.boxHeight || 90), 10, height);

        let pos: { x: number; y: number };
        if (this.removalMode === "auto" && this.autoDetected()) {
          // detectedBox coords are already in PDF points after the scale fix
          pos = {
            x: this.clamp(this.detectedBoxX, 0, Math.max(0, width - boxW)),
            y: this.clamp(height - this.detectedBoxY - boxH, 0, Math.max(0, height - boxH)),
          };
        } else {
          pos = this.resolveBoxPosition(width, height, boxW, boxH);
        }

        page.drawRectangle({
          x: pos.x, y: pos.y, width: boxW, height: boxH,
          color: rgb(fill.r, fill.g, fill.b),
          opacity: 1,   // always fully opaque to guarantee coverage
          borderWidth: 0,
        });

        done++;
        this.progressPct.set(Math.min(92, 20 + Math.round((done / applyCount) * 72)));
        await this.sleep(0);
      }

      this.statusText.set("Saving cleaned PDF…");
      this.progressPct.set(95);

      const outBytes = await doc.save({
        useObjectStreams: false,
        addDefaultPage: false,
      });

      const blob = new Blob([outBytes], { type: "application/pdf" });

      this.setOutput(blob, this.outName() || "cleaned.pdf");

      this.previewBytes = new Uint8Array(outBytes);
      this.previewUrl.set(this.outUrl());
      this.previewDocLoaded = false;
      this.pendingPreviewPage = 1;

      this.progressPct.set(100);
      this.statusText.set("Done");
      this.infoMsg.set("Cleaned PDF ready.");

      const elapsed = Date.now() - startedAt;
      if (elapsed < minModalMs) {
        await this.sleep(minModalMs - elapsed);
      }

      this.processDone.set(true);
    } catch (e: any) {
      console.error("Remove watermark failed:", e);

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
          : "Failed to clean this PDF. Try different settings or a smaller file.";

      this.errorMsg.set(realMsg);
    } finally {
      this.busy.set(false);
    }
  }

  // Remove Optional Content Groups that look like watermarks
  private stripWatermarkOCGs(pdfDoc: PDFDocument) {
    const catalog = pdfDoc.catalog;
    const ocProps = catalog.get(PDFName.of('OCProperties'));
    if (!(ocProps instanceof PDFDict)) return;

    const ocgs = ocProps.get(PDFName.of('OCGs'));
    if (!(ocgs instanceof PDFArray)) return;

    const WM_PATTERNS = /watermark|wm|draft|confidential|sample|copy|do not copy/i;

    for (let idx = 0; idx < ocgs.size(); idx++) {
      try {
        const ref = ocgs.get(idx);
        const ocg = pdfDoc.context.lookup(ref);
        if (!(ocg instanceof PDFDict)) continue;

        const nameObj = ocg.get(PDFName.of('Name'));
        const name = nameObj instanceof PDFString || nameObj instanceof PDFHexString
          ? nameObj.decodeText()
          : nameObj?.toString() ?? '';

        if (WM_PATTERNS.test(name)) {
          // Set OCG state to OFF so it's invisible
          const usage = PDFDict.withContext(pdfDoc.context);
          usage.set(PDFName.of('Print'), PDFDict.withContext(pdfDoc.context));
          ocg.set(PDFName.of('Usage'), usage);

          // Force OFF in default view state
          const dDict = ocProps.get(PDFName.of('D'));
          if (dDict instanceof PDFDict) {
            const offArr = dDict.get(PDFName.of('OFF'));
            if (offArr instanceof PDFArray) offArr.push(ref);
            else dDict.set(PDFName.of('OFF'), pdfDoc.context.obj([ref]));
          }
        }
      } catch {}
    }
  }

  // Remove form XObjects from page resources that are likely watermarks
  // (very low opacity ExtGState, or names containing "wm"/"watermark")
  private stripWatermarkXObjects(page: any, pdfDoc: PDFDocument) {
    const resources = page.node.get(PDFName.of('Resources'));
    if (!(resources instanceof PDFDict)) return;

    const xObjects = resources.get(PDFName.of('XObject'));
    if (!(xObjects instanceof PDFDict)) return;

    const WM_NAMES = /^(wm|watermark|bates|stamp|draft|confidential)/i;
    const keysToDelete: PDFName[] = [];

    xObjects.entries().forEach(([key, ref]: [PDFName, any]) => {
      try {
        if (WM_NAMES.test(key.decodeText())) {
          keysToDelete.push(key);
          return;
        }
        const xObj = pdfDoc.context.lookup(ref);
        if (!(xObj instanceof PDFDict)) return;

        // Check if it's a form XObject with very low opacity in its content
        const subtype = xObj.get(PDFName.of('Subtype'));
        if (subtype?.toString() !== '/Form') return;

        // Check ExtGState for opacity < 0.5 (likely a watermark transparency)
        const res = xObj.get(PDFName.of('Resources'));
        if (!(res instanceof PDFDict)) return;

        const extGState = res.get(PDFName.of('ExtGState'));
        if (!(extGState instanceof PDFDict)) return;

        extGState.entries().forEach(([, gsRef]: [PDFName, any]) => {
          try {
            const gs = pdfDoc.context.lookup(gsRef);
            if (!(gs instanceof PDFDict)) return;
            const ca = gs.get(PDFName.of('ca'));   // fill opacity
            const CA = gs.get(PDFName.of('CA'));   // stroke opacity
            const opVal = (ca ?? CA) as any;
            if (opVal && typeof opVal.value === 'function' && opVal.value() < 0.5) {
              keysToDelete.push(key);
            }
          } catch {}
        });
      } catch {}
    });

    for (const k of keysToDelete) {
      try { xObjects.delete(k); } catch {}
    }
  }

  private resolveBoxPosition(pageW: number, pageH: number, boxW: number, boxH: number) {
    const m = this.clamp(this.margin, 0, 200);

    let x = 0;
    let y = 0;

    switch (this.areaPos) {
      case "topLeft":
        x = m;
        y = pageH - boxH - m;
        break;
      case "topRight":
        x = pageW - boxW - m;
        y = pageH - boxH - m;
        break;
      case "bottomLeft":
        x = m;
        y = m;
        break;
      case "bottomRight":
        x = pageW - boxW - m;
        y = m;
        break;
      case "topCenter":
        x = (pageW - boxW) / 2;
        y = pageH - boxH - m;
        break;
      case "bottomCenter":
        x = (pageW - boxW) / 2;
        y = m;
        break;
      case "custom":
        x = (pageW - boxW) / 2 + Number(this.offsetX || 0);
        y = (pageH - boxH) / 2 + Number(this.offsetY || 0);
        break;
      case "center":
      default:
        x = (pageW - boxW) / 2;
        y = (pageH - boxH) / 2;
        break;
    }

    x = this.clamp(x, 0, Math.max(0, pageW - boxW));
    y = this.clamp(y, 0, Math.max(0, pageH - boxH));

    return { x, y };
  }

  private detectLikelyWatermarkRect(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number
  ): { x: number; y: number; w: number; h: number } | null {
    const image = ctx.getImageData(0, 0, width, height);
    const data = image.data;

    const threshold = 235;
    let minX = width;
    let minY = height;
    let maxX = 0;
    let maxY = 0;
    let hits = 0;

    const centerStartX = Math.floor(width * 0.18);
    const centerEndX = Math.floor(width * 0.82);
    const centerStartY = Math.floor(height * 0.18);
    const centerEndY = Math.floor(height * 0.82);

    for (let y = centerStartY; y < centerEndY; y += 2) {
      for (let x = centerStartX; x < centerEndX; x += 2) {
        const idx = (y * width + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const a = data[idx + 3];

        const isNotWhite = r < threshold || g < threshold || b < threshold;
        const isVisible = a > 20;

        if (isNotWhite && isVisible) {
          hits++;
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (hits < 180) return null;

    const w = maxX - minX;
    const h = maxY - minY;

    if (w < 60 || h < 20) return null;
    if (w > width * 0.9 || h > height * 0.7) return null;

    return {
      x: minX,
      y: minY,
      w,
      h,
    };
  }

  private averageRects(rects: Array<{ x: number; y: number; w: number; h: number }>) {
    const sum = rects.reduce(
      (acc, r) => {
        acc.x += r.x;
        acc.y += r.y;
        acc.w += r.w;
        acc.h += r.h;
        return acc;
      },
      { x: 0, y: 0, w: 0, h: 0 }
    );

    const n = rects.length || 1;

    return {
      x: sum.x / n,
      y: sum.y / n,
      w: sum.w / n,
      h: sum.h / n,
    };
  }

  download() {
    const url = this.outUrl();
    const name = this.outName();
    if (!url) return;

    const a = document.createElement("a");
    a.href = url;
    a.download = name || "cleaned.pdf";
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

  resetAll() {
    if (this.busy()) return;

    this.pdfFile = null;
    this.inputPdfJsDoc = null;

    this.pdfName.set("");
    this.pdfBytes.set(null);
    this.pdfPages.set(null);

    this.applyTo = "all";
    this.rangeFrom = 1;
    this.rangeTo = 1;

    this.areaPos = "center";
    this.boxWidth = 260;
    this.boxHeight = 90;
    this.margin = 24;
    this.offsetX = 0;
    this.offsetY = 0;
    this.fillColor = "#ffffff";
    this.fillOpacity = 1;

    this.removalMode = "manual";
    this.autoDetectBusy.set(false);
    this.autoDetected.set(false);
    this.autoDetectMsg.set("");
    this.autoDetectConfidence.set(0);
    this.detectedBoxX = 0;
    this.detectedBoxY = 0;
    this.detectedBoxWidth = 260;
    this.detectedBoxHeight = 90;
    this.scanPages = 3;
    this.detectionSensitivity = 0.65;

    this.errorMsg.set("");
    this.infoMsg.set("");
    this.progress.set(0);

    this.clearOutput();

    this.inputPreviewReady.set(false);
    this.pendingInputPreviewPage = null;

    const canvas = this.inputPreviewCanvas?.nativeElement;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      canvas.width = 0;
      canvas.height = 0;
    }
  }

  clearOutput() {
    const url = this.outUrl();
    if (url) URL.revokeObjectURL(url);

    this.outBlob.set(null);
    this.outUrl.set("");
    this.outName.set(this.pdfName() ? this.suggestOutName(this.pdfName()) : "cleaned.pdf");
    this.clearPreview();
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
    this.outName.set(name || "cleaned.pdf");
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

  private suggestOutName(original: string): string {
    const dot = original.lastIndexOf(".");
    const base = dot > 0 ? original.slice(0, dot) : original;
    return `${base}-cleaned.pdf`;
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
