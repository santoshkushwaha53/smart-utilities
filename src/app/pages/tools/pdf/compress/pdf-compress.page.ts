/// <reference lib="dom" />

import { CommonModule } from "@angular/common";
import { Component, computed, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import { PDFDocument } from "pdf-lib";
import * as pdfjsLib from "pdfjs-dist";

(pdfjsLib as any).GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url
).toString();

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

  helpOpen = signal(false);
  busy = signal(false);

  // input
  inFile = signal<File | null>(null);
  inName = signal("");
  inBytes = signal(0);
  pages = signal(0);
  textHeavyWarning = signal(false);

  // options
  preset = signal<Preset>("balanced");
  scale = signal<number>(0.85);
  quality = signal<number>(0.8);

  // progress
  done = signal(0);
  total = signal(0);
  statusText = signal("");

  // output
  outBlob = signal<Blob | null>(null);
  outUrl = signal("");
  outName = signal("compressed.pdf");
  outBytes = signal(0);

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
    return Math.round(((a - b) / a) * 100);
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

    try {
      this.busy.set(true);
      this.statusText.set("Analyzing…");

      const bytes = new Uint8Array(await f.arrayBuffer());
      const doc = await (pdfjsLib as any).getDocument({ data: bytes }).promise;

      this.pages.set(doc.numPages);

      // heuristic: check text items on first 3 pages
      const sample = Math.min(3, doc.numPages);
      let textItems = 0;
      for (let i = 1; i <= sample; i++) {
        const page = await doc.getPage(i);
        const tc = await page.getTextContent();
        textItems += (tc?.items?.length || 0);
      }
      this.textHeavyWarning.set(textItems > 80);

      this.showToast("ok", `PDF loaded ✅ (${doc.numPages} page(s))`);
    } catch (e: any) {
      this.showToast("bad", e?.message || "Failed to read PDF.");
      this.inFile.set(null);
      this.inName.set("");
      this.inBytes.set(0);
      this.pages.set(0);
      this.textHeavyWarning.set(false);
    } finally {
      this.busy.set(false);
      this.statusText.set("");
    }
  }

  applyPreset(p: Preset) {
    this.preset.set(p);
    if (p === "light") { this.scale.set(1.0); this.quality.set(0.9); }
    if (p === "balanced") { this.scale.set(0.85); this.quality.set(0.8); }
    if (p === "strong") { this.scale.set(0.75); this.quality.set(0.7); }
  }

  onScale(v: number) { this.preset.set("custom"); this.scale.set(this.clamp(v, 0.6, 1.2)); }
  onQuality(v: number) { this.preset.set("custom"); this.quality.set(this.clamp(v, 0.55, 0.95)); }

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

    try {
      const inputBytes = new Uint8Array(await f.arrayBuffer());
      this.statusText.set("Opening PDF…");

      const src = await (pdfjsLib as any).getDocument({ data: inputBytes }).promise;
      const totalPages = src.numPages;
      this.total.set(totalPages);

      const outPdf = await PDFDocument.create();

      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d", { alpha: false });
      if (!ctx) throw new Error("Canvas not supported.");

      for (let i = 1; i <= totalPages; i++) {
        this.statusText.set(`Rendering ${i}/${totalPages}…`);
        const page = await src.getPage(i);
        const viewport = page.getViewport({ scale: this.scale() });

        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));

        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({ canvasContext: ctx, viewport }).promise;

        this.statusText.set(`Encoding ${i}/${totalPages}…`);
        const dataUrl = canvas.toDataURL("image/jpeg", this.quality());
        const jpgBytes = this.dataUrlToUint8(dataUrl);

        const jpg = await outPdf.embedJpg(jpgBytes);
        const outPage = outPdf.addPage([viewport.width, viewport.height]);
        outPage.drawImage(jpg, { x: 0, y: 0, width: viewport.width, height: viewport.height });

        this.done.set(i);
      }

      this.statusText.set("Finalizing…");
      const out = await outPdf.save({ useObjectStreams: true });

      const blob = new Blob([out], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);

      this.outBlob.set(blob);
      this.outUrl.set(url);
      this.outBytes.set(blob.size);

      if (blob.size >= this.inBytes() * 0.98) {
        this.showToast("warn", "Compression is minimal. Try Strong or reduce scale/quality.");
      } else {
        this.showToast("ok", `Compressed ✅ Saved ${this.savedPct()}%`);
      }
    } catch (e: any) {
      this.showToast("bad", e?.message || "Compression failed.");
    } finally {
      this.busy.set(false);
      this.statusText.set("");
    }
  }

  download() {
    const url = this.outUrl();
    if (!url) return this.showToast("bad", "No output yet.");
    const a = document.createElement("a");
    a.href = url;
    a.download = this.sanitizeName(this.outName());
    a.click();
    this.showToast("ok", "Downloaded ✅");
  }

  resetAll(showToast = true) {
    if (this.busy()) return;
    this.inFile.set(null);
    this.inName.set("");
    this.inBytes.set(0);
    this.pages.set(0);
    this.textHeavyWarning.set(false);

    this.applyPreset("balanced");

    this.done.set(0);
    this.total.set(0);
    this.statusText.set("");

    this.clearOutputOnly();
    this.outName.set("compressed.pdf");
    this.outBytes.set(0);

    this.toast.set(null);
    if (showToast) this.showToast("ok", "Reset ✅");
  }

  clearOutputOnly() {
    const u = this.outUrl();
    if (u) URL.revokeObjectURL(u);
    this.outBlob.set(null);
    this.outUrl.set("");
    this.outBytes.set(0);
  }

  fmtBytes(n: number) {
    if (!n) return "0 B";
    const u = ["B", "KB", "MB", "GB"];
    let i = 0, v = n;
    while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
    return `${v.toFixed(i === 0 ? 0 : 2)} ${u[i]}`;
  }

  private clamp(v: number, a: number, b: number) { return Math.max(a, Math.min(b, v)); }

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

  private showToast(kind: ToastKind, msg: string) {
    this.toast.set({ kind, msg });
    window.clearTimeout((this as any)._t);
    (this as any)._t = window.setTimeout(() => this.toast.set(null), 2800);
  }
}

// ✅ extra safety: guarantees module status even if edits remove exports later
export {};