/// <reference lib="dom" />

import { CommonModule } from "@angular/common";
import { Component, OnDestroy, computed, inject, signal } from "@angular/core";
import { DomSanitizer, SafeHtml, SafeResourceUrl } from "@angular/platform-browser";
import { RouterModule } from "@angular/router";
import { PDFJS_WORKER_SRC } from "../../../../core/pdf/pdfjs-worker";
import { createWorker, PSM } from "tesseract.js";
import * as pdfjsLib from "pdfjs-dist";

type ToastKind = "ok" | "warn" | "bad";
type Toast = { kind: ToastKind; msg: string };

type OcrLang = "eng" | "eng+msa" | "eng+hin";
type ExportType = "txt" | "json";
type ResultTab = "text" | "pages" | "studio";

type OcrPageResult = {
  pageNo: number;
  text: string;
  chars: number;
  confidence: number;
  source: "ocr" | "digital";
};

type ThumbItem = {
  pageNo: number;
  dataUrl: string;
  selected: boolean;
};

@Component({
  standalone: true,
  selector: "app-pdf-ocr",
  imports: [CommonModule, RouterModule],
  templateUrl: "./pdf-ocr.page.html",
  styleUrls: ["./pdf-ocr.page.scss"],
})
export class PdfOcrPage implements OnDestroy {
  private sanitizer = inject(DomSanitizer);

  helpOpen = signal(false);
  busy = signal(false);
  stopping = signal(false);

  file = signal<File | null>(null);
  fileName = signal("");
  fileBytes = signal(0);
  pageCount = signal<number | null>(null);

  previewUrl = signal<SafeResourceUrl | null>(null);
  private rawPreviewUrl = "";

  lang = signal<OcrLang>("eng");
  scale = signal(2);
  keepPageBreaks = signal(true);
  autoSkipDigitalText = signal(true);
  pageRange = signal("");
  searchTerm = signal("");
  exportType = signal<ExportType>("txt");
  resultTab = signal<ResultTab>("studio");

  thumbs = signal<ThumbItem[]>([]);
  activePage = signal<number | null>(null);

  results = signal<OcrPageResult[]>([]);
  extractedText = signal("");

  outBlob = signal<Blob | null>(null);
  outUrl = signal("");
  outName = signal("ocr-text.txt");

  processModalOpen = signal(false);
  processDone = signal(false);
  done = signal(0);
  total = signal(0);
  statusText = signal("");

  toast = signal<Toast | null>(null);

  private worker: any = null;

  hasFile = computed(() => !!this.file());
  hasOutput = computed(() => !!this.extractedText().trim());
  canRun = computed(() => this.hasFile() && !this.busy());

  progressPct = computed(() => {
    const t = this.total();
    return t ? Math.round((this.done() / t) * 100) : 0;
  });

  totalChars = computed(() =>
    this.results().reduce((sum, r) => sum + r.chars, 0)
  );

  averageConfidence = computed(() => {
    const ocrOnly = this.results().filter((r) => r.source === "ocr");
    if (!ocrOnly.length) return 0;
    return Math.round(
      ocrOnly.reduce((sum, r) => sum + r.confidence, 0) / ocrOnly.length
    );
  });

  selectedThumbPages = computed(() =>
    this.thumbs()
      .filter((t) => t.selected)
      .map((t) => t.pageNo)
      .sort((a, b) => a - b)
  );

  filteredResults = computed(() => {
    const q = this.searchTerm().trim().toLowerCase();
    let rows = this.results();

    const active = this.activePage();
    if (active != null) {
      rows = rows.filter((r) => r.pageNo === active);
    }

    if (!q) return rows;
    return rows.filter((r) => r.text.toLowerCase().includes(q));
  });

  activePageResult = computed(() => {
    const p = this.activePage();
    if (p == null) return null;
    return this.results().find((r) => r.pageNo === p) || null;
  });

  selectedRangeLabel = computed(() => {
    const arr = this.selectedThumbPages();
    if (!arr.length) return "All pages";
    return this.compressPages(arr);
  });

  constructor() {
    (pdfjsLib as any).GlobalWorkerOptions.workerSrc = PDFJS_WORKER_SRC;
  }

  ngOnDestroy() {
    this.terminateWorker();
    this.revokeOutUrl();
    this.revokePreviewUrl();
  }

  async onPick(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0] || null;
    input.value = "";
    if (!f) return;

    if (f.type !== "application/pdf" && !f.name.toLowerCase().endsWith(".pdf")) {
      this.showToast("bad", "Please choose a valid PDF file.");
      return;
    }

    this.clearAll();
    this.file.set(f);
    this.fileName.set(f.name);
    this.fileBytes.set(f.size);

    this.rawPreviewUrl = URL.createObjectURL(f);
    this.previewUrl.set(
      this.sanitizer.bypassSecurityTrustResourceUrl(this.rawPreviewUrl)
    );

    try {
      await this.readPageCountAndThumbs(f);
      this.showToast("ok", "PDF loaded successfully ✅");
    } catch {
      this.showToast("bad", "Failed to read PDF.");
    }
  }

  clearAll() {
    this.terminateWorker();

    this.file.set(null);
    this.fileName.set("");
    this.fileBytes.set(0);
    this.pageCount.set(null);

    this.lang.set("eng");
    this.scale.set(2);
    this.keepPageBreaks.set(true);
    this.autoSkipDigitalText.set(true);
    this.pageRange.set("");
    this.searchTerm.set("");
    this.exportType.set("txt");
    this.resultTab.set("studio");

    this.thumbs.set([]);
    this.activePage.set(null);

    this.results.set([]);
    this.extractedText.set("");

    this.revokePreviewUrl();
    this.previewUrl.set(null);

    this.revokeOutUrl();
    this.outBlob.set(null);
    this.outUrl.set("");
    this.outName.set("ocr-text.txt");

    this.processModalOpen.set(false);
    this.processDone.set(false);
    this.done.set(0);
    this.total.set(0);
    this.statusText.set("");

    this.stopping.set(false);
    this.toast.set(null);
    this.busy.set(false);
  }

  clearOutputOnly() {
    this.results.set([]);
    this.extractedText.set("");
    this.searchTerm.set("");
    this.revokeOutUrl();
    this.outBlob.set(null);
    this.outUrl.set("");
    this.processDone.set(false);
  }

  async runOcr() {
    if (!this.canRun()) return;
    const f = this.file();
    if (!f) return;

    this.busy.set(true);
    this.stopping.set(false);
    this.toast.set(null);
    this.clearOutputOnly();

    this.processModalOpen.set(true);
    this.processDone.set(false);
    this.done.set(0);
    this.total.set(100);
    this.statusText.set("Preparing PDF…");

    const startedAt = Date.now();
    const minModalMs = 1200;

    try {
      const bytes = new Uint8Array(await f.arrayBuffer());

      this.done.set(8);
      this.statusText.set("Loading PDF pages…");

      const loadingTask = (pdfjsLib as any).getDocument({ data: bytes });
      const pdf = await loadingTask.promise;

      const totalPages = pdf.numPages;
      this.pageCount.set(totalPages);

      const manualRange = this.parsePageRange(this.pageRange(), totalPages);
      const selectedThumbs = this.selectedThumbPages();

      let workPages: number[] = [];
      if (selectedThumbs.length) {
        workPages = selectedThumbs;
      } else if (manualRange.length) {
        workPages = manualRange;
      } else {
        workPages = Array.from({ length: totalPages }, (_, i) => i + 1);
      }

      this.done.set(14);
      this.statusText.set("Starting OCR engine…");

      this.worker = await createWorker(this.lang(), 1, {
        logger: (m: any) => {
          if (m?.status && !this.stopping()) {
            const progress =
              typeof m.progress === "number"
                ? ` (${Math.round(m.progress * 100)}%)`
                : "";
            this.statusText.set(`${m.status}${progress}`);
          }
        },
      });

      await this.worker.setParameters({
        tessedit_pageseg_mode: PSM.AUTO,
        preserve_interword_spaces: "1",
      });

      const parts: string[] = [];
      const pageResults: OcrPageResult[] = [];

      for (let i = 0; i < workPages.length; i++) {
        if (this.stopping()) {
          throw new Error("OCR was stopped.");
        }

        const pageNo = workPages[i];
        const page = await pdf.getPage(pageNo);

        if (this.autoSkipDigitalText()) {
          this.statusText.set(`Checking page ${pageNo} for selectable text…`);
          const textContent = await page.getTextContent();
          const digitalText = (textContent.items || [])
            .map((it: any) => (it?.str || "").trim())
            .filter(Boolean)
            .join(" ");

          if (digitalText.trim().length > 20) {
            const cleanDigital = digitalText.trim();
            pageResults.push({
              pageNo,
              text: cleanDigital,
              chars: cleanDigital.length,
              confidence: 100,
              source: "digital",
            });

            parts.push(
              this.keepPageBreaks()
                ? `--- Page ${pageNo} ---\n${cleanDigital}`
                : cleanDigital
            );

            this.done.set(14 + Math.round(((i + 1) / workPages.length) * 78));
            continue;
          }
        }

        const viewport = page.getViewport({ scale: this.scale() });
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) throw new Error("Failed to create canvas.");

        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);

        this.statusText.set(`Rendering page ${pageNo}…`);
        await page.render({
          canvasContext: ctx,
          viewport,
        }).promise;

        this.statusText.set(`Running OCR on page ${pageNo}…`);
        const {
          data: { text, confidence },
        } = await this.worker.recognize(canvas);

        const clean = (text || "").replace(/\s+\n/g, "\n").trim();

        pageResults.push({
          pageNo,
          text: clean,
          chars: clean.length,
          confidence: Math.round(confidence || 0),
          source: "ocr",
        });

        parts.push(
          this.keepPageBreaks()
            ? `--- Page ${pageNo} ---\n${clean}`
            : clean
        );

        this.done.set(14 + Math.round(((i + 1) / workPages.length) * 78));
      }

      const finalText = parts.join("\n\n").trim();
      pageResults.sort((a, b) => a.pageNo - b.pageNo);

      this.results.set(pageResults);
      this.extractedText.set(finalText);
      this.resultTab.set("studio");

      if (pageResults.length && this.activePage() == null) {
        this.activePage.set(pageResults[0].pageNo);
      }

      this.buildExport();

      this.done.set(100);
      this.statusText.set("Finalizing output…");

      const elapsed = Date.now() - startedAt;
      if (elapsed < minModalMs) {
        await this.sleep(minModalMs - elapsed);
      }

      this.processDone.set(true);
      this.statusText.set("Done");
      this.showToast("ok", "OCR completed successfully ✅");
    } catch (e: any) {
      const elapsed = Date.now() - startedAt;
      if (elapsed < minModalMs) {
        await this.sleep(minModalMs - elapsed);
      }

      this.processModalOpen.set(false);
      this.processDone.set(false);
      this.statusText.set("");
      this.showToast("bad", e?.message || "OCR failed.");
    } finally {
      await this.terminateWorker();
      this.busy.set(false);
      this.stopping.set(false);
    }
  }

  async stopOcr() {
    if (!this.busy()) return;
    this.stopping.set(true);
    this.statusText.set("Stopping OCR…");
    await this.terminateWorker();
    this.busy.set(false);
    this.processModalOpen.set(false);
    this.processDone.set(false);
    this.showToast("warn", "OCR stopped.");
  }

  selectTab(tab: ResultTab) {
    this.resultTab.set(tab);
  }

  selectThumb(pageNo: number) {
    this.activePage.set(pageNo);
  }

  toggleThumbSelection(pageNo: number) {
    this.thumbs.update((list) =>
      list.map((t) =>
        t.pageNo === pageNo ? { ...t, selected: !t.selected } : t
      )
    );
  }

  selectAllThumbs() {
    this.thumbs.update((list) => list.map((t) => ({ ...t, selected: true })));
    this.pageRange.set("");
    this.showToast("ok", "All pages selected ✅");
  }

  clearThumbSelection() {
    this.thumbs.update((list) => list.map((t) => ({ ...t, selected: false })));
    this.showToast("ok", "Selection cleared ✅");
  }

  applyRangeToSelection() {
    const total = this.pageCount() || 0;
    if (!total) return;
    const arr = this.parsePageRange(this.pageRange(), total);

    if (!arr.length) {
      this.showToast("warn", "Please enter a valid page range.");
      return;
    }

    const set = new Set(arr);
    this.thumbs.update((list) =>
      list.map((t) => ({ ...t, selected: set.has(t.pageNo) }))
    );

    this.showToast("ok", "Range applied to pages ✅");
  }

  copyText() {
    const text = this.extractedText();
    if (!text) return;
    navigator.clipboard.writeText(text).then(() => {
      this.showToast("ok", "Text copied ✅");
    }).catch(() => {
      this.showToast("warn", "Copy failed. Please copy manually.");
    });
  }

  copyPageText(text: string) {
    if (!text) return;
    navigator.clipboard.writeText(text).then(() => {
      this.showToast("ok", "Page text copied ✅");
    }).catch(() => {
      this.showToast("warn", "Copy failed.");
    });
  }

  setExportType(type: ExportType) {
    this.exportType.set(type);
    if (this.hasOutput()) this.buildExport();
  }

  download() {
    const url = this.outUrl();
    const name = this.outName();
    if (!url) return;

    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();

    this.showToast("ok", "Downloaded ✅");
  }

  downloadAndCloseModal() {
    this.download();
    this.processModalOpen.set(false);
  }

  closeProcessModal() {
    if (this.busy()) return;
    this.processModalOpen.set(false);
  }

  getHighlightedHtml(text: string): SafeHtml {
    const q = this.searchTerm().trim();
    const escapedText = this.escapeHtml(text || "");
    if (!q) {
      return this.sanitizer.bypassSecurityTrustHtml(escapedText);
    }
    const esc = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const html = escapedText.replace(new RegExp(`(${esc})`, "gi"), "<mark>$1</mark>");
    return this.sanitizer.bypassSecurityTrustHtml(html);
  }

  private async readPageCountAndThumbs(f: File) {
    const bytes = new Uint8Array(await f.arrayBuffer());
    const loadingTask = (pdfjsLib as any).getDocument({ data: bytes });
    const pdf = await loadingTask.promise;
    const totalPages = pdf.numPages;
    this.pageCount.set(totalPages);

    const thumbs: ThumbItem[] = [];

    const thumbCount = Math.min(totalPages, 16);
    for (let i = 1; i <= thumbCount; i++) {
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale: 0.35 });

      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (!ctx) continue;

      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);

      await page.render({
        canvasContext: ctx,
        viewport,
      }).promise;

      thumbs.push({
        pageNo: i,
        dataUrl: canvas.toDataURL("image/jpeg", 0.82),
        selected: false,
      });
    }

    if (totalPages > thumbCount) {
      for (let i = thumbCount + 1; i <= totalPages; i++) {
        thumbs.push({
          pageNo: i,
          dataUrl: "",
          selected: false,
        });
      }
    }

    this.thumbs.set(thumbs);
    if (thumbs.length) this.activePage.set(thumbs[0].pageNo);
  }

  private buildExport() {
    const f = this.file();
    if (!f) return;

    if (this.exportType() === "json") {
      const payload = {
        fileName: this.fileName(),
        pageCount: this.pageCount(),
        language: this.lang(),
        totalChars: this.totalChars(),
        averageConfidence: this.averageConfidence(),
        pages: this.results(),
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json;charset=utf-8",
      });
      this.setBlobOutput(blob, `${this.baseName(f.name)}-ocr.json`);
      return;
    }

    const text = this.extractedText();
    const txtBlob = new Blob([text], { type: "text/plain;charset=utf-8" });
    this.setBlobOutput(txtBlob, `${this.baseName(f.name)}-ocr.txt`);
  }

  private parsePageRange(input: string, total: number): number[] {
    const s = (input || "").trim();
    if (!s) return [];

    const out = new Set<number>();
    const parts = s.split(",").map((x) => x.trim()).filter(Boolean);

    for (const part of parts) {
      if (/^\d+$/.test(part)) {
        const n = Number(part);
        if (n >= 1 && n <= total) out.add(n);
        continue;
      }

      const m = part.match(/^(\d+)\s*-\s*(\d+)$/);
      if (m) {
        let a = Number(m[1]);
        let b = Number(m[2]);
        if (a > b) [a, b] = [b, a];
        a = Math.max(1, a);
        b = Math.min(total, b);
        for (let n = a; n <= b; n++) out.add(n);
      }
    }

    return Array.from(out).sort((a, b) => a - b);
  }

  private compressPages(arr: number[]) {
    if (!arr.length) return "";
    const out: string[] = [];
    let start = arr[0];
    let prev = arr[0];

    for (let i = 1; i <= arr.length; i++) {
      const cur = arr[i];
      if (cur === prev + 1) {
        prev = cur;
        continue;
      }
      out.push(start === prev ? `${start}` : `${start}-${prev}`);
      start = cur;
      prev = cur;
    }

    return out.join(",");
  }

  private async terminateWorker() {
    try {
      if (this.worker) {
        await this.worker.terminate();
        this.worker = null;
      }
    } catch {
      this.worker = null;
    }
  }

  private setBlobOutput(blob: Blob, name: string) {
    this.revokeOutUrl();
    const url = URL.createObjectURL(blob);
    this.outBlob.set(blob);
    this.outUrl.set(url);
    this.outName.set(name);
  }

  private revokeOutUrl() {
    const u = this.outUrl();
    if (u) URL.revokeObjectURL(u);
  }

  private revokePreviewUrl() {
    if (this.rawPreviewUrl) {
      URL.revokeObjectURL(this.rawPreviewUrl);
      this.rawPreviewUrl = "";
    }
  }

  private baseName(filename: string) {
    return (filename || "file").replace(/\.pdf$/i, "") || "file";
  }

  private escapeHtml(text: string) {
    return text
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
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

  private sleep(ms: number) {
    return new Promise<void>((resolve) => window.setTimeout(resolve, ms));
  }

  private showToast(kind: ToastKind, msg: string) {
    this.toast.set({ kind, msg });
    window.clearTimeout((this as any)._t);
    (this as any)._t = window.setTimeout(() => this.toast.set(null), 2600);
  }
}
