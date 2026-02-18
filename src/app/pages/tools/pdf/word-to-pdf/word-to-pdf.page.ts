// =========================================================
// FILE: src/app/pages/tools/pdf/word-to-pdf/word-to-pdf.page.ts
// (FULL REPLACE) — Fix empty PDF + show progress
// =========================================================

import { CommonModule } from "@angular/common";
import { Component, computed, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterModule } from "@angular/router";

import JSZip from "jszip";
import * as mammoth from "mammoth";
import html2pdf from "html2pdf.js";

type ItemState = "queued" | "processing" | "done" | "error";

type DocItem = {
  id: string;
  file: File;
  name: string;
  originalBytes: number;

  state: ItemState;
  error?: string;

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
  templateUrl: "./word-to-pdf.page.html",
  styleUrls: ["./word-to-pdf.page.scss"],
})
export class WordToPdfPage {
  items = signal<DocItem[]>([]);
  busy = signal(false);
  progress = signal(0);

  pageSize = signal<"a4" | "letter">("a4");
  orientation = signal<"portrait" | "landscape">("portrait");
  marginMm = signal(12);
  highQuality = signal(true);

  doneItems = computed(() => this.items().filter((x) => x.state === "done" && !!x.outBlob && !!x.outName));
  doneCount = computed(() => this.doneItems().length);
  canDownloadAll = computed(() => this.doneCount() > 0);
  downloadAllLabel = computed(() => (this.doneCount() > 1 ? "Download ZIP" : "Download"));

  totalOriginalBytes = computed(() => this.items().reduce((a, b) => a + (b.originalBytes || 0), 0));

  setMargin(v: any) {
    const n = Math.floor(Number(v));
    this.marginMm.set(Number.isFinite(n) ? Math.max(0, Math.min(40, n)) : 12);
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
    const next: DocItem[] = [];

    for (const f of files) {
      const isDocx =
        f.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
        f.name.toLowerCase().endsWith(".docx");

      if (!isDocx) continue;

      next.push({
        id: uid(),
        file: f,
        name: f.name,
        originalBytes: f.size,
        state: "queued",
        progress: 0,
        statusText: "",
      });
    }

    this.items.set([...this.items(), ...next]);
  }

  removeItem(id: string) {
    const arr = this.items();
    const it = arr.find((x) => x.id === id);
    if (it?.outUrl) URL.revokeObjectURL(it.outUrl);
    this.items.set(arr.filter((x) => x.id !== id));
  }

  clearAll() {
    for (const it of this.items()) {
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

  private patchItem(id: string, patch: Partial<DocItem>) {
    this.items.set(this.items().map((x) => (x.id === id ? { ...x, ...patch } : x)));
  }

  private makeOutName(original: string) {
    const base = original.replace(/\.[^/.]+$/, "");
    return `${base}.suai.pdf`;
  }

  private yieldUI() {
    return new Promise<void>((r) => setTimeout(r, 0));
  }

  // ✅ heartbeat progress so it never looks stuck
  private startHeartbeat(itemId: string, start = 18, cap = 88, step = 1) {
    let p = start;
    this.patchItem(itemId, { progress: p });

    const t = window.setInterval(() => {
      const cur = this.items().find((x) => x.id === itemId);
      if (!cur || cur.state !== "processing") {
        window.clearInterval(t);
        return;
      }
      p = Math.min(cap, p + step);
      this.patchItem(itemId, { progress: p });
    }, 650);

    return () => window.clearInterval(t);
  }

  // Convert all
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

  // Convert single item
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

  private async convertOne(it: DocItem): Promise<DocItem> {
    if (it.outUrl) URL.revokeObjectURL(it.outUrl);

    const start: DocItem = { ...it, state: "processing", progress: 10, statusText: "Reading DOCX…" };
    this.patchItem(it.id, start);

    // heartbeat covers heavy render time
    const stopBeat = this.startHeartbeat(it.id, 12, 90, 1);

    try {
      const ab = await it.file.arrayBuffer();

      this.patchItem(it.id, { progress: 22, statusText: "Converting to HTML…" });
      await this.yieldUI();

      // DOCX → HTML
      const result = await mammoth.convertToHtml(
        { arrayBuffer: ab },
        {
          styleMap: [
            "p[style-name='Title'] => h1:fresh",
            "p[style-name='Heading 1'] => h2:fresh",
            "p[style-name='Heading 2'] => h3:fresh",
          ],
        }
      );

      const html = (result?.value || "").trim();
      if (!html) throw new Error("Could not read DOCX content (empty).");

      this.patchItem(it.id, { progress: 40, statusText: "Preparing PDF render…" });
      await this.yieldUI();

      // ✅ IMPORTANT: must be in-viewport (opacity 0), not offscreen
      const wrap = document.createElement("div");
      wrap.style.position = "fixed";
      wrap.style.left = "0";
      wrap.style.top = "0";
      wrap.style.width = this.pageSize() === "a4" ? "794px" : "816px"; // ~96dpi
      wrap.style.opacity = "0"; // invisible but renderable
      wrap.style.pointerEvents = "none";
      wrap.style.zIndex = "-1";
      wrap.style.padding = `${this.marginMm()}mm`;
      wrap.style.background = "#fff";
      wrap.style.color = "#111";
      wrap.style.fontFamily = "system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif";
      wrap.style.fontSize = "14px";
      wrap.style.lineHeight = "1.45";

      wrap.innerHTML = `
        <style>
          h1,h2,h3 { margin: 0 0 10px; }
          p { margin: 0 0 10px; }
          table { width: 100%; border-collapse: collapse; margin: 10px 0; }
          td,th { border: 1px solid #ddd; padding: 6px; vertical-align: top; }
          img { max-width: 100%; height: auto; }
          ul,ol { margin: 6px 0 10px 22px; }
          a { color: #4f46e5; text-decoration: underline; }
          hr { border: 0; border-top: 1px solid #e5e7eb; margin: 14px 0; }
        </style>
        ${html}
      `;

      document.body.appendChild(wrap);

      // html2pdf options
      const scale = this.highQuality() ? 2 : 1.5;

      const opt: any = {
        margin: this.marginMm(), // ✅ let html2pdf manage margins (mm)
        filename: this.makeOutName(it.name),
        image: { type: "jpeg", quality: this.highQuality() ? 0.98 : 0.9 },
        html2canvas: {
          scale,
          useCORS: true,
          logging: false,
          backgroundColor: "#ffffff",
        },
        jsPDF: {
          unit: "mm",
          format: this.pageSize(),
          orientation: this.orientation(),
        },
      };

      this.patchItem(it.id, { progress: 68, statusText: "Rendering PDF…" });
      await this.yieldUI();

      // ✅ outputPdf("blob") — supported by html2pdf worker
      const worker = (html2pdf() as any).set(opt).from(wrap);
      const pdfBlob: Blob = await worker.outputPdf("blob");

      document.body.removeChild(wrap);

      // safety: empty blob check
      if (!pdfBlob || pdfBlob.size < 500) {
        throw new Error("PDF output looks empty. Try enabling High Quality or use Print Preview.");
      }

      const outName = this.makeOutName(it.name);
      const outUrl = URL.createObjectURL(pdfBlob);

      stopBeat();

      return {
        ...start,
        state: "done",
        progress: 100,
        statusText: "",
        outBlob: pdfBlob,
        outUrl,
        outName,
        outBytes: pdfBlob.size,
      };
    } catch (e: any) {
      stopBeat();
      return {
        ...start,
        state: "error",
        progress: 0,
        statusText: "",
        error: e?.message || "Conversion failed.",
      };
    }
  }

  // Print preview (single file) for selectable text potential
  async openPrintPreview() {
    if (this.items().length !== 1) return;
    const it = this.items()[0];

    try {
      const ab = await it.file.arrayBuffer();
      const result = await mammoth.convertToHtml({ arrayBuffer: ab });
      const html = (result?.value || "").trim();
      if (!html) throw new Error("Could not read DOCX content.");

      const w = window.open("", "_blank");
      if (!w) throw new Error("Popup blocked. Allow popups to use print preview.");

      w.document.open();
      w.document.write(`
        <!doctype html>
        <html>
          <head>
            <meta charset="utf-8" />
            <title>Print Preview</title>
            <style>
              body{ margin: 0; background:#fff; color:#111; font-family: system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif; }
              .page{ padding: ${this.marginMm()}mm; max-width: 900px; margin: 0 auto; }
              h1,h2,h3{ margin:0 0 10px; }
              p{ margin:0 0 10px; line-height:1.45; }
              table{ width:100%; border-collapse: collapse; margin:10px 0; }
              td,th{ border:1px solid #ddd; padding:6px; vertical-align: top; }
              img{ max-width:100%; height:auto; }
              a{ color:#4f46e5; }
              @media print{ .noPrint{ display:none !important; } }
            </style>
          </head>
          <body>
            <div class="noPrint" style="padding:12px; background:#111; color:#fff; font-weight:700;">
              Use your browser: File → Print → Save as PDF
            </div>
            <div class="page">${html}</div>
            <script>setTimeout(()=>window.print(), 300);</script>
          </body>
        </html>
      `);
      w.document.close();
    } catch (e: any) {
      alert(e?.message || "Unable to open print preview.");
    }
  }

  async downloadOne(it: DocItem) {
    if (!it.outBlob || !it.outName) return;
    const a = document.createElement("a");
    a.href = it.outUrl || URL.createObjectURL(it.outBlob);
    a.download = it.outName;
    document.body.appendChild(a);
    a.click();
    a.remove();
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
    const zipName = `word-to-pdf.suai.zip`;

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = zipName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
}
