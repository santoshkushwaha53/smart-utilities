// =========================================================
// FILE: src/app/pages/pdf-tools/pdf-to-word/pdf-to-word.page.ts
// (FULL REPLACE) — PDF → DOCX (local) with OCR fallback (tesseract.js)
// =========================================================

import { CommonModule } from "@angular/common";
import { Component, computed, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { Router, RouterModule } from "@angular/router";

import JSZip from "jszip";

// pdf.js
import * as pdfjsLib from "pdfjs-dist";

// ✅ worker URL (Angular-friendly — no ?url default export)
const PDFJS_WORKER_SRC = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url
).toString();

// ✅ set once globally
(pdfjsLib as any).GlobalWorkerOptions.workerSrc = PDFJS_WORKER_SRC;


// docx
import { Document, Packer, Paragraph, TextRun, PageBreak, HeadingLevel } from "docx";

// OCR
import { createWorker } from "tesseract.js";


type Seg = "popular" | "all";
type Badge = "Popular" | "New";
type ItemState = "queued" | "processing" | "done" | "error";

type Tool = {
  id: string;
  title: string;
  desc: string;
  badge?: Badge;
  icon: string;
  kind: "Convert";
  mode: "Single" | "Batch";
  seg: Seg;
  accept: string;
  keywords: string[];
};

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
  private router = inject(Router);

  q = signal("");
  seg = signal<Seg>("popular");
  activeId = signal<string>("pdf-to-docx");

  items = signal<PdfItem[]>([]);
  busy = signal(false);
  progress = signal(0);

  // text extraction settings
  includePageHeadings = signal(true);
  preserveLineBreaks = signal(true);
  insertPageBreaks = signal(true);
  maxPages = signal(50);

  // OCR settings
  ocrAutoFallback = signal(true); // ✅ if no text layer, auto OCR
  forceOcr = signal(false);       // ✅ always OCR
  ocrLang = signal<"eng" | "eng+hin" | "eng+tam" | "eng+mal" | "eng+tel" | "eng+ben">("eng");

  // internal OCR worker cache
private ocrWorker: any | null = null;
private ocrLoading: Promise<any> | null = null;
private ocrLangLoaded: string | null = null;


  tools = signal<Tool[]>([
    {
      id: "pdf-to-docx",
      title: "PDF → Word (DOCX)",
      desc: "Convert PDF into an editable Word document locally (auto OCR fallback when needed).",
      badge: "Popular",
      icon: "📝",
      kind: "Convert",
      mode: "Batch",
      seg: "popular",
      accept: "application/pdf",
      keywords: ["pdf", "word", "docx", "convert", "ocr", "document"],
    },
  ]);

  activeTool = computed(() => this.tools().find((t) => t.id === this.activeId()));

  heroTitle = computed(() => this.activeTool()?.title || "PDF to Word");
  heroPill = computed(() => "PDF to Word Pro • Batch ready • Runs locally • Privacy-first");
  heroSubtitle = computed(
    () =>
      "Fast text extraction first. If the PDF has no selectable text (HTML→PDF screenshot/scanned), it auto-switches to OCR."
  );

  filtered = computed(() => {
    const q = (this.q() || "").trim().toLowerCase();
    const seg = this.seg();

    const base = this.tools().filter((t) => {
      if (seg === "all") return true;
      if (seg === "popular") return t.badge === "Popular";
      return true;
    });

    if (!q) return base;

    const hay = (t: Tool) => [t.title, t.desc, ...(t.keywords || [])].join(" ").toLowerCase();
    return base.filter((t) => hay(t).includes(q));
  });

  doneItems = computed(() => this.items().filter((x) => x.state === "done" && !!x.outBlob && !!x.outName));
  doneCount = computed(() => this.doneItems().length);
  canDownloadAll = computed(() => this.doneCount() > 0);
  downloadAllLabel = computed(() => (this.doneCount() > 1 ? "Download ZIP" : "Download"));

  totalOriginalBytes = computed(() => this.items().reduce((a, b) => a + (b.originalBytes || 0), 0));

  constructor() {
    // @ts-ignore
    pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;
  }

  setQ(v: string) {
    this.q.set(v || "");
    if ((v || "").trim().length > 0) this.seg.set("all");
  }
  setSeg(s: Seg) {
    this.seg.set(s);
  }
  go(id: string) {
    this.activeId.set(id);
    this.clearAll();
  }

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

  // Convert ALL
  async convertAll() {
    if (!this.items().length) return;

    this.busy.set(true);
    this.progress.set(0);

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
      const next = await this.convertOne({ ...it });
      this.items.set(this.items().map((x) => (x.id === next.id ? next : x)));

      const avg = this.items().reduce((a, x) => a + (x.progress ?? 0), 0) / Math.max(1, total);
      this.progress.set(Math.round(avg));
    }

    this.busy.set(false);
  }

  // Convert single row
  async convertItem(id: string) {
    const it = this.items().find((x) => x.id === id);
    if (!it) return;

    this.busy.set(true);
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
      this.progress.set(next.progress ?? 0);
    } finally {
      this.busy.set(false);
    }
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

        const textChildren = await this.tryTextToDocxChildren(pdf, usePages, it.id);

        const extractedChars = this.countDocxText(textChildren);
        const hasText = extractedChars >= 10;

        if (hasText) {
          this.patchItem(it.id, { progress: 86, statusText: "Building DOCX…" });
          const blob = await this.buildDocx(textChildren);
          return this.finishDone(start, blob, totalPages, usePages);
        }
if (!hasText) {
  const msg =
    "This PDF looks like a scanned/image-based PDF (no selectable text). Please use OCR to convert it.";

  // show alert only once per item
  if (!it.warn) {
    try { alert(msg); } catch {}
  }

  this.patchItem(it.id, { warn: msg });

  // if auto fallback is OFF, stop here
  if (!this.ocrAutoFallback() && !this.forceOcr()) {
    return {
      ...start,
      state: "error",
      progress: 0,
      statusText: "",
      error: msg,
    };
  }

  // otherwise continue into OCR (your existing OCR flow)
}

        // 2) If no text and auto fallback enabled => OCR
        if (!this.ocrAutoFallback()) {
          return {
            ...start,
            state: "error",
            progress: 0,
            statusText: "",
            pages: totalPages,
            usedPages: usePages,
            error:
              "No selectable text found in this PDF. It looks image-based (HTML→PDF screenshot or scanned). Enable OCR fallback to convert.",
          };
        }
      }

      // OCR path
      this.patchItem(it.id, { progress: 18, statusText: "No text layer found — starting OCR…" });
      const ocrChildren = await this.ocrToDocxChildren(pdf, usePages, it.id);

      this.patchItem(it.id, { progress: 86, statusText: "Building DOCX…" });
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
  private async tryTextToDocxChildren(pdf: any, usePages: number, itemId: string): Promise<Paragraph[]> {
    const children: Paragraph[] = [];
    let totalChars = 0;

    // Optional header
    children.push(
      new Paragraph({ text: "Extracted from selectable PDF text (local, best-effort)" }),
      new Paragraph({ text: "" })
    );

    for (let p = 1; p <= usePages; p++) {
      const pct = 14 + Math.round((p / Math.max(1, usePages)) * 56); // 14..70
      this.patchItem(itemId, { progress: pct, statusText: `Reading text… (Page ${p}/${usePages})` });

      const page = await pdf.getPage(p);

      const textContent = await page.getTextContent({
        normalizeWhitespace: true,
        disableCombineTextItems: false,
      });

      const flat = this.extractFlatText(textContent);
      let lines = this.preserveLineBreaks() ? this.extractLinesByY(textContent) : [];

      if (!lines.length && flat) lines = [flat];

      const pageText = lines.join("\n").trim();
      totalChars += pageText.length;

      if (this.includePageHeadings()) {
        children.push(new Paragraph({ text: `Page ${p}`, heading: HeadingLevel.HEADING_2 }));
      }

      for (const line of lines) {
        const safe = (line || "").trim();
        if (!safe) continue;
        children.push(new Paragraph({ children: [new TextRun({ text: safe })] }));
      }

      if (this.insertPageBreaks() && p !== usePages) children.push(new Paragraph({ children: [new PageBreak()] }));
      else children.push(new Paragraph({ text: "" }));
    }

    // Summary
    children.unshift(
      new Paragraph({ text: `Selectable-text characters: ~${totalChars}` }),
      new Paragraph({ text: "" })
    );

    return children;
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

  // ✅ show activity during OCR init too
  this.patchItem(itemId, { progress: 12, statusText: "Loading OCR engine…" });
  const stopBeatInit = this.startHeartbeat(itemId, 12, 22, 1);

  const worker = await this.getOcrWorker();

  stopBeatInit(); // engine loaded

  for (let p = 1; p <= usePages; p++) {
    // start heartbeat for this page OCR
    this.patchItem(itemId, { statusText: `Rendering page ${p}/${usePages}…` });

    // map page overall progress roughly into 22..82
    const base = 22 + Math.round(((p - 1) / Math.max(1, usePages)) * 60);
    const stopBeat = this.startHeartbeat(itemId, base, base + 10, 1);

    const page = await pdf.getPage(p);

    // Render page to canvas (higher scale = better OCR but slower)
    const scale = 2.0;
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));

    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas not supported for OCR.");

    // white background helps OCR a lot
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvasContext: ctx, viewport }).promise;

    this.patchItem(itemId, { statusText: `OCR page ${p}/${usePages}…`, progress: base + 5 });

    const dataUrl = canvas.toDataURL("image/png");

    // ✅ run OCR with best-effort progress callbacks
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

    // bump overall progress at end of each page
    const endPct = 22 + Math.round((p / Math.max(1, usePages)) * 60);
    this.patchItem(itemId, { progress: endPct, statusText: `Finished page ${p}/${usePages}` });

    // yield to UI
    await new Promise(r => setTimeout(r, 0));
  }

  children.unshift(
    new Paragraph({ text: `OCR characters: ~${totalChars} • Language: ${this.ocrLang()}` }),
    new Paragraph({ text: "" })
  );

  // final message before DOCX build
  this.patchItem(itemId, { progress: 84, statusText: "Building DOCX…" });

  return children;
}


  // =========================================================
  // OCR worker init/cache
  // =========================================================
  private async getOcrWorker(): Promise<any> {
  const lang = this.ocrLang();

  // Reuse existing worker if language is already loaded
  if (this.ocrWorker && this.ocrLangLoaded === lang) return this.ocrWorker;

  if (!this.ocrLoading) {
    this.ocrLoading = (async () => {
      // createWorker signature (in your typings) expects languages first
      const w = await createWorker(lang);

      // Some versions need reinitialize when changing language
      if (typeof w.reinitialize === "function") {
        await w.reinitialize(lang);
      }

      this.ocrWorker = w;
      this.ocrLangLoaded = lang;
      this.ocrLoading = null;
      return w;
    })();
  }

  const worker = await this.ocrLoading;

  // If language changed while loading, reinitialize
  if (this.ocrLangLoaded !== lang && typeof worker.reinitialize === "function") {
    await worker.reinitialize(lang);
    this.ocrLangLoaded = lang;
  }

  return worker;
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
private startHeartbeat(itemId: string, start = 18, cap = 88, step = 1) {
  // Slowly increase progress so user sees activity even when OCR has no callbacks
  let p = start;
  this.patchItem(itemId, { progress: p });

  const timer = window.setInterval(() => {
    // only bump while still processing
    const cur = this.items().find(x => x.id === itemId);
    if (!cur || cur.state !== "processing") {
      window.clearInterval(timer);
      return;
    }

    p = Math.min(cap, p + step);
    this.patchItem(itemId, { progress: p });
  }, 700);

  return () => window.clearInterval(timer);
}

private async recognizeWithBestEffortProgress(worker: any, dataUrl: string, itemId: string) {
  // Try to get real progress if the library supports it, else just run recognize
  const onProg = (m: any) => {
    // many tesseract builds emit: { status: 'recognizing text', progress: 0..1 }
    const pr = typeof m?.progress === "number" ? m.progress : null;
    const st = typeof m?.status === "string" ? m.status : null;

    if (pr != null) {
      // map OCR progress into 20..80 range
      const mapped = 20 + Math.round(pr * 60);
      this.patchItem(itemId, { progress: Math.max(this.progress(), mapped), statusText: st || "OCR running…" });
    } else if (st) {
      this.patchItem(itemId, { statusText: st });
    }
  };

  // Signature differences across versions:
  // 1) worker.recognize(image, { logger })
  // 2) worker.recognize(image, undefined, { logger })
  // 3) worker.recognize(image)
  try {
    return await worker.recognize(dataUrl, { logger: onProg });
  } catch {
    try {
      return await worker.recognize(dataUrl, undefined, { logger: onProg });
    } catch {
      return await worker.recognize(dataUrl);
    }
  }
}

  private countDocxText(children: Paragraph[]): number {
    // best-effort estimate: count string lengths in TextRuns we created
    // (We don’t parse docx objects deeply here; good enough to detect “empty”)
    let sum = 0;
    for (const p of children as any[]) {
      const t = (p?.options?.text ?? "") as string;
      if (t) sum += t.length;

      const runs = p?.options?.children || [];
      for (const r of runs) {
        const txt = r?.options?.text;
        if (typeof txt === "string") sum += txt.length;
      }
    }
    return sum;
  }

  // =========================================================
  // Text extraction helpers
  // =========================================================
  private extractFlatText(textContent: any): string {
    const items = (textContent?.items || []) as any[];
    const s = items
      .map((x) => (x?.str ?? "").toString())
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    return s;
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

    const out = sorted.map((r) =>
      r.parts
        .sort((a, b) => a.x - b.x)
        .map((p) => p.s)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim()
    );

    return out.filter(Boolean);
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
