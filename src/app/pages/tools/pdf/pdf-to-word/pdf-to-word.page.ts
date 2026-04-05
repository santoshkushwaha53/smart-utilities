// =========================================================
// FILE: src/app/pages/pdf-tools/pdf-to-word/pdf-to-word.page.ts
// PDF → DOCX (local) with OCR fallback (tesseract.js)
// =========================================================

import { CommonModule } from "@angular/common";
import { Component, computed, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterModule } from "@angular/router";

import JSZip from "jszip";

// pdf.js
import * as pdfjsLib from "pdfjs-dist";

// ✅ worker URL (Angular-friendly — no ?url default export)
const PDFJS_WORKER_SRC = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url
).toString();

// ✅ set once globally at module level
(pdfjsLib as any).GlobalWorkerOptions.workerSrc = PDFJS_WORKER_SRC;

// docx
import { Document, Packer, Paragraph, TextRun, PageBreak, HeadingLevel } from "docx";

// OCR
import { createWorker } from "tesseract.js";

type ItemState = "queued" | "processing" | "done" | "error";

type PdfItem = {
  id: string;
  file: File;
  name: string;
  originalBytes: number;
  warn?: string;

  thumbUrl?: string;

  state: ItemState;
  error?: string;

  pages?: number;
  usedPages?: number;

  progress?: number;
  statusText?: string;

  outBlob?: Blob;
  outUrl?: string;
  outName?: string;
  outBytes?: number;
};

const uid = () => Math.random().toString(16).slice(2) + Date.now().toString(16);

@Component({
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: "./pdf-to-word.page.html",
  styleUrls: ["./pdf-to-word.page.scss"],
})
export class PdfToWordPage {
  items = signal<PdfItem[]>([]);
  busy = signal(false);
  progress = signal(0);

  // text extraction settings
  includePageHeadings = signal(true);
  preserveLineBreaks = signal(true);
  insertPageBreaks = signal(true);
  maxPages = signal(50);

  // OCR settings
  ocrAutoFallback = signal(true);
  forceOcr = signal(false);
  ocrLang = signal<"eng" | "eng+hin" | "eng+tam" | "eng+mal" | "eng+tel" | "eng+ben">("eng");

  // Progress modal signals
  processModalOpen = signal(false);
  processDone = signal(false);
  progressPct = signal(0);
  modalStatusText = signal("");

  // internal OCR worker cache
  private ocrWorker: any | null = null;
  private ocrLoading: Promise<any> | null = null;
  private ocrLangLoaded: string | null = null;
  // Mutable logger slot — swapped per item so the cached worker always calls the current handler
  private ocrLoggerSlot: ((m: any) => void) | null = null;

  doneItems = computed(() => this.items().filter((x) => x.state === "done" && !!x.outBlob && !!x.outName));
  doneCount = computed(() => this.doneItems().length);
  totalOriginalBytes = computed(() => this.items().reduce((a, b) => a + (b.originalBytes || 0), 0));

  setMaxPages(v: any) {
    const n = Math.floor(Number(v));
    this.maxPages.set(Number.isFinite(n) ? Math.max(1, Math.min(999, n)) : 50);
  }

  async onPickFiles(ev: Event) {
    const input = ev.target as HTMLInputElement;
    if (!input.files?.length) return;
    await this.addFiles(Array.from(input.files));
    input.value = "";
  }

  async onDrop(ev: DragEvent) {
    ev.preventDefault();
    const files = Array.from(ev.dataTransfer?.files || []);
    if (!files.length) return;
    await this.addFiles(files);
  }

  onDragOver(ev: DragEvent) {
    ev.preventDefault();
  }

  async addFiles(files: File[]) {
    const next: PdfItem[] = [];

    for (const f of files) {
      if (f.type !== "application/pdf") continue;

      const it: PdfItem = {
        id: uid(),
        file: f,
        name: f.name,
        originalBytes: f.size,
        state: "queued",
        progress: 0,
        statusText: "",
      };

      next.push(it);
    }

    this.items.set([...this.items(), ...next]);

    // thumbs async (best-effort)
    for (const it of next) {
      this.makeThumb(it).catch(() => {});
    }
  }

  removeItem(id: string) {
    const arr = this.items();
    const it = arr.find((x) => x.id === id);
    if (it?.thumbUrl) URL.revokeObjectURL(it.thumbUrl);
    if (it?.outUrl) URL.revokeObjectURL(it.outUrl);
    this.items.set(arr.filter((x) => x.id !== id));
  }

  clearAll() {
    for (const it of this.items()) {
      if (it.thumbUrl) URL.revokeObjectURL(it.thumbUrl);
      if (it.outUrl) URL.revokeObjectURL(it.outUrl);
    }
    this.items.set([]);
    this.progress.set(0);
    this.processModalOpen.set(false);
    this.processDone.set(false);
    this.progressPct.set(0);
    this.modalStatusText.set("");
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

  // Convert ALL — opens modal
  async convertAll() {
    if (!this.items().length) return;

    this.busy.set(true);
    this.progress.set(0);
    this.processModalOpen.set(true);
    this.processDone.set(false);
    this.progressPct.set(0);
    this.modalStatusText.set("Starting…");

    this.items.set(
      this.items().map((x) => ({
        ...x,
        state: "queued" as ItemState,
        error: undefined,
        progress: 0,
        statusText: "",
        outBlob: undefined,
        outUrl: undefined,
        outName: undefined,
        outBytes: undefined,
      }))
    );

    const total = this.items().length;

    for (let i = 0; i < total; i++) {
      const it = this.items()[i];
      this.modalStatusText.set(`Converting file ${i + 1} of ${total}…`);
      const next = await this.convertOne({ ...it });
      this.items.set(this.items().map((x) => (x.id === next.id ? next : x)));

      const avg = this.items().reduce((a, x) => a + (x.progress ?? 0), 0) / Math.max(1, total);
      const pct = Math.round(avg);
      this.progress.set(pct);
      this.progressPct.set(pct);
    }

    this.busy.set(false);
    this.processDone.set(true);
    this.progressPct.set(100);
    this.modalStatusText.set("Done!");
  }

  // Convert single row
  async convertItem(id: string) {
    const it = this.items().find((x) => x.id === id);
    if (!it) return;

    this.busy.set(true);
    this.processModalOpen.set(true);
    this.processDone.set(false);
    this.progressPct.set(0);
    this.modalStatusText.set("Converting…");

    try {
      this.patchItem(id, {
        state: "queued",
        error: undefined,
        progress: 0,
        statusText: "",
        outBlob: undefined,
        outUrl: undefined,
        outName: undefined,
        outBytes: undefined,
      });

      const next = await this.convertOne({ ...it });
      this.items.set(this.items().map((x) => (x.id === next.id ? next : x)));
      const pct = next.progress ?? 0;
      this.progress.set(pct);
      this.progressPct.set(pct);
    } finally {
      this.busy.set(false);
      this.processDone.set(true);
      this.progressPct.set(100);
    }
  }

  downloadAndCloseModal() {
    this.closeProcessModal();
    this.downloadAll();
  }

  closeProcessModal() {
    this.processModalOpen.set(false);
  }

  private patchItem(id: string, patch: Partial<PdfItem>) {
    this.items.set(this.items().map((x) => (x.id === id ? { ...x, ...patch } : x)));
  }

  private makeOutName(original: string) {
    const base = original.replace(/\.[^/.]+$/, "");
    return `${base}.suai.docx`;
  }

  async downloadOne(it: PdfItem) {
    if (!it.outBlob || !it.outName) return;
    const url = it.outUrl || URL.createObjectURL(it.outBlob);
    const a = document.createElement("a");
    a.href = url;
    a.download = it.outName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    if (!it.outUrl) setTimeout(() => URL.revokeObjectURL(url), 1200);
  }

  async downloadAll() {
    const done = this.doneItems();
    if (!done.length) return;

    if (done.length === 1) {
      await this.downloadOne(done[0]);
      return;
    }

    const zip = new JSZip();
    for (const it of done) zip.file(it.outName!, it.outBlob!);

    const blob = await zip.generateAsync({ type: "blob" });
    const zipName = `pdf-to-word.suai.zip`;

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = zipName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  // =========================================================
  // Core conversion: try text extraction, fallback to OCR
  // =========================================================
  private async convertOne(it: PdfItem): Promise<PdfItem> {
    if (it.outUrl) URL.revokeObjectURL(it.outUrl);

    const start: PdfItem = {
      ...it,
      state: "processing",
      error: undefined,
      progress: 8,
      statusText: "Reading PDF…",
    };

    try {
      const buf = await it.file.arrayBuffer();
      const pdf = await (pdfjsLib as any).getDocument({ data: buf }).promise;

      const totalPages: number = pdf.numPages || 1;
      const cap = Math.max(1, this.maxPages());
      const usePages = Math.min(totalPages, cap);

      // 1) Try normal text extraction first (unless forced OCR)
      if (!this.forceOcr()) {
        this.patchItem(it.id, { progress: 14, statusText: "Extracting selectable text…" });
        this.modalStatusText.set("Extracting selectable text…");

        const { children: textChildren, charCount } = await this.tryTextToDocxChildren(pdf, usePages, it.id);

        if (charCount >= 10) {
          this.patchItem(it.id, { progress: 86, statusText: "Building DOCX…" });
          this.modalStatusText.set("Building DOCX…");
          const blob = await this.buildDocx(textChildren);
          return this.finishDone(start, blob, totalPages, usePages);
        }

        // No selectable text — decide whether to OCR or error
        if (!this.ocrAutoFallback()) {
          return {
            ...start,
            state: "error",
            progress: 0,
            statusText: "",
            pages: totalPages,
            usedPages: usePages,
            error:
              "No selectable text found. This looks like a scanned or image-based PDF. Enable OCR fallback in settings.",
          };
        }
      }

      // 2) OCR path (forced or auto-fallback)
      this.patchItem(it.id, { progress: 18, statusText: "No text layer — starting OCR…" });
      this.modalStatusText.set("Starting OCR…");
      const ocrChildren = await this.ocrToDocxChildren(pdf, usePages, it.id);

      this.patchItem(it.id, { progress: 86, statusText: "Building DOCX…" });
      this.modalStatusText.set("Building DOCX…");
      const blob = await this.buildDocx(ocrChildren);

      return this.finishDone(start, blob, totalPages, usePages);
    } catch (e: any) {
      return {
        ...start,
        state: "error",
        error: e?.message || "Conversion failed.",
        progress: 0,
        statusText: "",
      };
    }
  }

  private finishDone(start: PdfItem, outBlob: Blob, totalPages: number, usePages: number): PdfItem {
    const outName = this.makeOutName(start.name);
    const outUrl = URL.createObjectURL(outBlob);

    return {
      ...start,
      state: "done",
      progress: 100,
      statusText: "",
      pages: totalPages,
      usedPages: usePages,
      outBlob,
      outUrl,
      outName,
      outBytes: outBlob.size,
    };
  }

  // =========================================================
  // Text extraction -> DOCX children
  // =========================================================
  private async tryTextToDocxChildren(
    pdf: any,
    usePages: number,
    itemId: string
  ): Promise<{ children: Paragraph[]; charCount: number }> {
    const children: Paragraph[] = [];
    let charCount = 0;

    for (let p = 1; p <= usePages; p++) {
      const pct = 14 + Math.round((p / Math.max(1, usePages)) * 56);
      this.patchItem(itemId, { progress: pct, statusText: `Reading text… (Page ${p}/${usePages})` });
      this.modalStatusText.set(`Reading text… (Page ${p}/${usePages})`);
      this.progressPct.set(pct);

      const page = await pdf.getPage(p);

      const textContent = await page.getTextContent({
        normalizeWhitespace: true,
        disableCombineTextItems: false,
      });

      const flat = this.extractFlatText(textContent);
      let lines = this.preserveLineBreaks() ? this.extractLinesByY(textContent) : [];

      if (!lines.length && flat) lines = [flat];

      charCount += lines.reduce((a, l) => a + l.trim().length, 0);

      if (this.includePageHeadings()) {
        children.push(new Paragraph({ text: `Page ${p}`, heading: HeadingLevel.HEADING_2 }));
      }

      for (const line of lines) {
        const safe = (line || "").trim();
        if (!safe) continue;
        children.push(new Paragraph({ children: [new TextRun({ text: safe })] }));
      }

      if (this.insertPageBreaks() && p !== usePages) {
        children.push(new Paragraph({ children: [new PageBreak()] }));
      } else {
        children.push(new Paragraph({ text: "" }));
      }
    }

    children.unshift(
      new Paragraph({ text: `Converted from selectable PDF text (local, best-effort) • ~${charCount} characters` }),
      new Paragraph({ text: "" })
    );

    return { children, charCount };
  }

  // =========================================================
  // OCR -> DOCX children
  // =========================================================
  private async ocrToDocxChildren(pdf: any, usePages: number, itemId: string): Promise<Paragraph[]> {
    const children: Paragraph[] = [];
    let totalChars = 0;

    children.push(
      new Paragraph({ text: "Extracted using OCR (local, best-effort). Layout may differ." }),
      new Paragraph({ text: "" })
    );

    this.patchItem(itemId, { progress: 12, statusText: "Loading OCR engine…" });
    this.modalStatusText.set("Loading OCR engine…");
    const stopBeatInit = this.startHeartbeat(itemId, 12, 22, 1, true);

    const worker = await this.getOcrWorker();
    stopBeatInit();

    for (let p = 1; p <= usePages; p++) {
      this.patchItem(itemId, { statusText: `Rendering page ${p}/${usePages}…` });
      this.modalStatusText.set(`OCR page ${p} of ${usePages}…`);

      const base = 22 + Math.round(((p - 1) / Math.max(1, usePages)) * 60);
      const pageEnd = 22 + Math.round((p / Math.max(1, usePages)) * 60);
      const stopBeat = this.startHeartbeat(itemId, base, pageEnd - 1, 1, true);

      const page = await pdf.getPage(p);

      const scale = 2.0;
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));

      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas not supported for OCR.");

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvasContext: ctx, viewport }).promise;

      this.patchItem(itemId, { statusText: `OCR page ${p}/${usePages}…`, progress: base + 5 });
      this.progressPct.set(base + 5);

      const dataUrl = canvas.toDataURL("image/png");
      const res = await this.recognizeWithBestEffortProgress(worker, dataUrl, itemId);
      stopBeat();

      const text = (res?.data?.text || "").trim();
      totalChars += text.length;

      if (this.includePageHeadings()) {
        children.push(new Paragraph({ text: `Page ${p}`, heading: HeadingLevel.HEADING_2 }));
      }

      if (this.preserveLineBreaks()) {
        const lines = text.split(/\r?\n/).map((x: string) => x.trim()).filter(Boolean);
        for (const line of lines) children.push(new Paragraph({ children: [new TextRun({ text: line })] }));
      } else {
        const flat = text.replace(/\s+/g, " ").trim();
        if (flat) children.push(new Paragraph({ children: [new TextRun({ text: flat })] }));
      }

      if (this.insertPageBreaks() && p !== usePages) children.push(new Paragraph({ children: [new PageBreak()] }));
      else children.push(new Paragraph({ text: "" }));

      const endPct = 22 + Math.round((p / Math.max(1, usePages)) * 60);
      this.patchItem(itemId, { progress: endPct, statusText: `Finished page ${p}/${usePages}` });
      this.progressPct.set(endPct);

      await new Promise(r => setTimeout(r, 0));
    }

    children.unshift(
      new Paragraph({ text: `OCR characters: ~${totalChars} • Language: ${this.ocrLang()}` }),
      new Paragraph({ text: "" })
    );

    this.patchItem(itemId, { progress: 84, statusText: "Building DOCX…" });
    this.modalStatusText.set("Building DOCX…");
    this.progressPct.set(84);

    return children;
  }

  // =========================================================
  // OCR worker init/cache
  // =========================================================
  private async getOcrWorker(): Promise<any> {
    const lang = this.ocrLang();

    if (this.ocrWorker && this.ocrLangLoaded === lang) return this.ocrWorker;

    // Terminate stale worker if language changed
    if (this.ocrWorker && this.ocrLangLoaded !== lang) {
      try { await this.ocrWorker.terminate(); } catch {}
      this.ocrWorker = null;
      this.ocrLoading = null;
    }

    if (!this.ocrLoading) {
      this.ocrLoading = (async () => {
        // Pass logger at worker creation — Tesseract.js v5 does NOT accept logger in recognize()
        const w = await createWorker(lang, undefined as any, {
          logger: (m: any) => {
            if (this.ocrLoggerSlot) this.ocrLoggerSlot(m);
          },
        } as any);

        this.ocrWorker = w;
        this.ocrLangLoaded = lang;
        this.ocrLoading = null;
        return w;
      })();
    }

    return this.ocrLoading;
  }

  // =========================================================
  // DOCX build
  // =========================================================
  private async buildDocx(children: Paragraph[]): Promise<Blob> {
    const doc = new Document({
      sections: [{ children }],
    });
    return Packer.toBlob(doc);
  }

  async ngOnDestroy() {
    try {
      if (this.ocrWorker?.terminate) await this.ocrWorker.terminate();
    } catch {}
  }

  private startHeartbeat(itemId: string, start = 18, cap = 88, step = 1, updateModal = false) {
    let p = start;
    this.patchItem(itemId, { progress: p });
    if (updateModal) this.progressPct.set(p);

    const timer = window.setInterval(() => {
      const cur = this.items().find(x => x.id === itemId);
      if (!cur || cur.state !== "processing") {
        window.clearInterval(timer);
        return;
      }

      p = Math.min(cap, p + step);
      this.patchItem(itemId, { progress: p });
      if (updateModal) this.progressPct.set(p);
    }, 700);

    return () => window.clearInterval(timer);
  }

  private async recognizeWithBestEffortProgress(worker: any, dataUrl: string, itemId: string) {
    // Set the logger slot — the worker's createWorker logger proxies to this
    this.ocrLoggerSlot = (m: any) => {
      const pr = typeof m?.progress === "number" ? m.progress : null;
      const st = typeof m?.status === "string" ? m.status : null;

      if (pr != null) {
        const mapped = 20 + Math.round(pr * 60);
        const cur = this.items().find(x => x.id === itemId);
        const curPct = cur?.progress ?? 0;
        const next = Math.max(curPct, mapped);
        this.patchItem(itemId, { progress: next, statusText: st || "OCR running…" });
        if (next > this.progressPct()) this.progressPct.set(next);
      } else if (st) {
        this.patchItem(itemId, { statusText: st });
        this.modalStatusText.set(st);
      }
    };

    try {
      // NO logger/options passed here — Tesseract.js v5 throws DataCloneError if you pass functions
      return await worker.recognize(dataUrl);
    } finally {
      this.ocrLoggerSlot = null;
    }
  }

  // =========================================================
  // Text extraction helpers
  // =========================================================
  private extractFlatText(textContent: any): string {
    const items = (textContent?.items || []) as any[];
    return items
      .map((x) => (x?.str ?? "").toString())
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
  }

  private extractLinesByY(textContent: any): string[] {
    const items = (textContent?.items || []) as any[];
    type Row = { y: number; parts: { x: number; s: string }[] };

    const rows = new Map<number, Row>();

    for (const it of items) {
      const s = (it?.str ?? "").toString();
      if (!s.trim()) continue;

      const tr = it?.transform;
      const x = Array.isArray(tr) ? Number(tr[4]) || 0 : 0;
      const y = Array.isArray(tr) ? Number(tr[5]) || 0 : 0;

      const key = Math.round(y * 2) / 2;

      if (!rows.has(key)) rows.set(key, { y: key, parts: [] });
      rows.get(key)!.parts.push({ x, s });
    }

    const sorted = Array.from(rows.values()).sort((a, b) => b.y - a.y);

    return sorted
      .map((r) =>
        r.parts
          .sort((a, b) => a.x - b.x)
          .map((p) => p.s)
          .join(" ")
          .replace(/\s+/g, " ")
          .trim()
      )
      .filter(Boolean);
  }

  // =========================================================
  // Thumbnail (best-effort)
  // =========================================================
  private async makeThumb(it: PdfItem) {
    try {
      const buf = await it.file.arrayBuffer();
      const pdf = await (pdfjsLib as any).getDocument({ data: buf }).promise;
      const page = await pdf.getPage(1);

      const viewport = page.getViewport({ scale: 0.35 });
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      await page.render({ canvasContext: ctx, viewport }).promise;

      canvas.toBlob((b) => {
        if (!b) return;
        const url = URL.createObjectURL(b);
        this.patchItem(it.id, { thumbUrl: url });
      }, "image/jpeg", 0.86);
    } catch {
      // ignore
    }
  }
}
