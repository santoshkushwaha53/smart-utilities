/// <reference lib="dom" />

import { CommonModule } from "@angular/common";
import { Component, computed, inject, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import { DomSanitizer, SafeResourceUrl } from "@angular/platform-browser";
import { PDFJS_WORKER_SRC } from "../../../../core/pdf/pdfjs-worker";
import { PDFDocument } from "pdf-lib";
import * as pdfjsLib from "pdfjs-dist";

(pdfjsLib as any).GlobalWorkerOptions.workerSrc = PDFJS_WORKER_SRC;

type ToastKind = "ok" | "warn" | "bad";
type Toast = { kind: ToastKind; msg: string };
type Preset = "light" | "balanced" | "strong" | "custom";

@Component({
  standalone: true,
  selector: "app-pdf-compress",
  imports: [CommonModule, RouterLink],
  templateUrl: "./pdf-compress.page.html",
  styleUrls: ["./pdf-compress.page.scss"],
})
export class PdfCompressPage {
  Math = Math;
  private sanitizer = inject(DomSanitizer);

  busy = signal(false);

  // input
  inFile = signal<File | null>(null);
  inName = signal("");
  inBytes = signal(0);
  pages = signal(0);
  textHeavyWarning = signal(false);

  // options
  preset = signal<Preset>("light");
  scale = signal<number>(2.0);
  quality = signal<number>(1.0);

  // progress
  done = signal(0);
  total = signal(0);
  statusText = signal("");

  // output
  outBlob = signal<Blob | null>(null);
  outUrl = signal("");
  outName = signal("compressed.pdf");
  outBytes = signal(0);

  // preview
  previewUrl = signal("");
  previewSafeUrl = signal<SafeResourceUrl | null>(null);
  previewPage = signal(1);

  // modal
  processModalOpen = signal(false);
  processDone = signal(false);

  toast = signal<Toast | null>(null);

  hasInput = computed(() => !!this.inFile());
  hasOutput = computed(() => !!this.outBlob() && !!this.outUrl());
  canCompress = computed(() => this.hasInput() && !this.busy());

  progressPct = computed(() => {
    const t = this.total();
    return t ? Math.round((this.done() / t) * 100) : 0;
  });

  savedPct = computed(() => {
    const a = this.inBytes();
    const b = this.outBytes();
    if (!a || !b) return 0;
    return Math.max(0, Math.round(((a - b) / a) * 100));
  });

  async onPick(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = (input.files && input.files[0]) || null;
    input.value = "";
    if (!f) return;

    if (!(f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf"))) {
      return this.showToast("bad", "Please choose a PDF file.");
    }

    this.resetAll(false);

    this.inFile.set(f);
    this.inName.set(f.name);
    this.inBytes.set(f.size);

    const base = f.name.replace(/\.pdf$/i, "");
    this.outName.set(`${base}-compressed.pdf`);

    const objectUrl = URL.createObjectURL(f);
    this.previewUrl.set(objectUrl);
    this.previewPage.set(1);
    this.previewSafeUrl.set(
      this.sanitizer.bypassSecurityTrustResourceUrl(
        `${objectUrl}#toolbar=1&navpanes=0&scrollbar=1&page=1`
      )
    );

    try {
      this.busy.set(true);
      this.statusText.set("Analyzing PDF…");

      const bytes = new Uint8Array(await f.arrayBuffer());
      const doc = await (pdfjsLib as any).getDocument({ data: bytes }).promise;

      this.pages.set(doc.numPages);

      const sample = Math.min(3, doc.numPages);
      let textItems = 0;

      for (let i = 1; i <= sample; i++) {
        const page = await doc.getPage(i);
        const tc = await page.getTextContent();
        textItems += tc?.items?.length || 0;
      }

      this.textHeavyWarning.set(textItems > 80);
      this.showToast("ok", `PDF loaded ✅ (${doc.numPages} page(s))`);
    } catch (e: any) {
      this.showToast("bad", e?.message || "Failed to read PDF.");
      this.clearInputOnly();
    } finally {
      this.busy.set(false);
      this.statusText.set("");
    }
  }

  applyPreset(p: Preset) {
    this.preset.set(p);

    if (p === "light") {
      this.scale.set(2.0);
      this.quality.set(1.0);
    }

    if (p === "balanced") {
      this.scale.set(1.7);
      this.quality.set(0.98);
    }

    if (p === "strong") {
      this.scale.set(1.25);
      this.quality.set(0.92);
    }
  }

  onScale(v: number) {
    this.preset.set("custom");
    this.scale.set(this.clamp(v, 1.2, 2.4));
  }

  onQuality(v: number) {
    this.preset.set("custom");
    this.quality.set(this.clamp(v, 0.92, 1));
  }

  closeProcessModal() {
    if (this.busy()) return;
    this.processModalOpen.set(false);
  }

  async compress() {
    if (!this.canCompress()) return;
    const f = this.inFile();
    if (!f) return;

    this.busy.set(true);
    this.toast.set(null);
    this.clearOutputOnly();

    this.done.set(0);
    this.total.set(0);
    this.outBytes.set(0);
    this.statusText.set("Opening PDF…");

    this.processDone.set(false);
    this.processModalOpen.set(true);

    const startedAt = Date.now();
    const minModalMs = 2000;

    try {
      const inputBytes = new Uint8Array(await f.arrayBuffer());
      const src = await (pdfjsLib as any).getDocument({ data: inputBytes.slice() }).promise;

      const totalPages = src.numPages;
      this.total.set(totalPages);

      const outPdf = await PDFDocument.create();

      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d", { alpha: false });
      if (!ctx) throw new Error("Canvas not supported.");

      for (let i = 1; i <= totalPages; i++) {
        this.statusText.set(`Rendering page ${i} of ${totalPages}…`);

        const page = await src.getPage(i);
        const viewport = page.getViewport({ scale: this.scale() });

        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));

        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({ canvasContext: ctx, viewport }).promise;

        this.statusText.set(`Encoding page ${i} of ${totalPages}…`);

        const usePng =
          this.textHeavyWarning() ||
          this.preset() === "light" ||
          this.preset() === "balanced";

        if (usePng) {
          const dataUrl = canvas.toDataURL("image/png");
          const pngBytes = this.dataUrlToUint8(dataUrl);
          const png = await outPdf.embedPng(pngBytes);

          const outPage = outPdf.addPage([viewport.width, viewport.height]);
          outPage.drawImage(png, {
            x: 0,
            y: 0,
            width: viewport.width,
            height: viewport.height,
          });
        } else {
          const dataUrl = canvas.toDataURL("image/jpeg", this.quality());
          const jpgBytes = this.dataUrlToUint8(dataUrl);
          const jpg = await outPdf.embedJpg(jpgBytes);

          const outPage = outPdf.addPage([viewport.width, viewport.height]);
          outPage.drawImage(jpg, {
            x: 0,
            y: 0,
            width: viewport.width,
            height: viewport.height,
          });
        }

        this.done.set(i);
      }

      this.statusText.set("Finalizing compressed PDF…");

      let finalBytes = await outPdf.save({ useObjectStreams: true });
      let usedTextSafeFallback = false;

      // Safety net: rasterizing pages can make text/vector-heavy PDFs LARGER,
      // not smaller (a full-page bitmap is often much bigger than compact
      // vector text). If that happened, fall back to a lossless, text-
      // preserving re-save instead of shipping a bigger "compressed" file.
      if (finalBytes.byteLength >= inputBytes.byteLength) {
        this.statusText.set("Re-optimizing without rasterizing…");
        try {
          const safeDoc = await PDFDocument.load(inputBytes);
          const safeOut = await safeDoc.save({ useObjectStreams: true });
          if (safeOut.byteLength < finalBytes.byteLength) {
            finalBytes = safeOut;
            usedTextSafeFallback = true;
          }
        } catch {
          // Keep the rasterized output if the safe re-save fails for any reason.
        }
      }

      // Absolute guarantee: never hand back something bigger than the input.
      if (finalBytes.byteLength >= inputBytes.byteLength) {
        finalBytes = inputBytes;
        usedTextSafeFallback = true;
      }

      const blob = new Blob([finalBytes], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);

      this.outBlob.set(blob);
      this.outUrl.set(url);
      this.outBytes.set(blob.size);

      const elapsed = Date.now() - startedAt;
      if (elapsed < minModalMs) {
        await this.sleep(minModalMs - elapsed);
      }

      this.processDone.set(true);

      if (blob.size >= this.inBytes()) {
        this.showToast("warn", "This PDF is already compact — no further size reduction was possible.");
      } else if (usedTextSafeFallback) {
        this.showToast("ok", "This PDF is mostly text, so we kept it fully text/selectable and just optimized its structure.");
      } else if (blob.size >= this.inBytes() * 0.98) {
        this.showToast("warn", "Conversion ready. Size reduction is minimal to protect quality.");
      } else {
        this.showToast("ok", "Conversion ready ✅");
      }

      this.statusText.set("Done");
    } catch (e: any) {
      const elapsed = Date.now() - startedAt;
      if (elapsed < minModalMs) {
        await this.sleep(minModalMs - elapsed);
      }

      this.processDone.set(false);
      this.processModalOpen.set(false);
      this.showToast("bad", e?.message || "Compression failed.");
      this.statusText.set("");
    } finally {
      this.busy.set(false);
    }
  }

  download() {
    const url = this.outUrl();
    if (!url) return this.showToast("bad", "No output yet.");

    const a = document.createElement("a");
    a.href = url;
    a.download = this.sanitizeName(this.outName());
    document.body.appendChild(a);
    a.click();
    a.remove();

    this.showToast("ok", "Download started ✅");
  }

  downloadAndCloseModal() {
    this.download();
    this.processModalOpen.set(false);
  }

  resetAll(showToast = true) {
    if (this.busy()) return;

    this.clearInputOnly();
    this.applyPreset("light");

    this.done.set(0);
    this.total.set(0);
    this.statusText.set("");

    this.clearOutputOnly();
    this.outName.set("compressed.pdf");
    this.outBytes.set(0);

    this.processDone.set(false);
    this.processModalOpen.set(false);

    this.toast.set(null);
    if (showToast) this.showToast("ok", "Reset ✅");
  }

  clearInputOnly() {
    const p = this.previewUrl();
    if (p) URL.revokeObjectURL(p);

    this.inFile.set(null);
    this.inName.set("");
    this.inBytes.set(0);
    this.pages.set(0);
    this.textHeavyWarning.set(false);
    this.previewUrl.set("");
    this.previewSafeUrl.set(null);
    this.previewPage.set(1);
  }

  clearOutputOnly() {
    const u = this.outUrl();
    if (u) URL.revokeObjectURL(u);

    this.outBlob.set(null);
    this.outUrl.set("");
    this.outBytes.set(0);
    this.processDone.set(false);
  }

  fmtBytes(n: number) {
    if (!n) return "0 B";
    const u = ["B", "KB", "MB", "GB"];
    let i = 0;
    let v = n;

    while (v >= 1024 && i < u.length - 1) {
      v /= 1024;
      i++;
    }

    return `${v.toFixed(i === 0 ? 0 : 2)} ${u[i]}`;
  }

  private clamp(v: number, a: number, b: number) {
    return Math.max(a, Math.min(b, v));
  }

  private sanitizeName(name: string) {
    const s = (name || "compressed.pdf").trim().replace(/[^\w.\-() ]+/g, "_");
    return s.toLowerCase().endsWith(".pdf") ? s : `${s}.pdf`;
  }

  private dataUrlToUint8(dataUrl: string): Uint8Array {
    const parts = dataUrl.split(",");
    if (parts.length < 2) throw new Error("Invalid image encoding.");
    const bin = atob(parts[1]);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  private sleep(ms: number) {
    return new Promise<void>((resolve) => window.setTimeout(resolve, ms));
  }

  private showToast(kind: ToastKind, msg: string) {
    this.toast.set({ kind, msg });
    window.clearTimeout((this as any)._t);
    (this as any)._t = window.setTimeout(() => this.toast.set(null), 2800);
  }
}

export {};
