/// <reference lib="dom" />

import { CommonModule } from "@angular/common";
import { Component, OnDestroy, computed, inject, signal } from "@angular/core";
import { DomSanitizer, SafeResourceUrl } from "@angular/platform-browser";
import { RouterModule } from "@angular/router";
import { PDFDocument } from "pdf-lib";
import JSZip from "jszip";

type ToastKind = "ok" | "warn" | "bad";
type Mode = "extract" | "splitRanges" | "everyPage";
type Toast = { kind: ToastKind; msg: string };

@Component({
  standalone: true,
  selector: "app-pdf-split",
  imports: [CommonModule, RouterModule],
  templateUrl: "./pdf-split.page.html",
  styleUrls: ["./pdf-split.page.scss"],
})
export class PdfSplitPage implements OnDestroy {
  private sanitizer = inject(DomSanitizer);

  helpOpen = signal(false);
  busy = signal(false);

  isMobile = signal(false);
  private onResize = () => this.isMobile.set(window.matchMedia("(max-width: 1040px)").matches);

  settingsOpen = signal(false);

  file = signal<File | null>(null);
  fileName = signal("");
  fileBytes = signal(0);
  pageCount = signal<number | null>(null);

  previewUrl = signal<SafeResourceUrl | null>(null);
  private rawPreviewUrl = "";

  mode = signal<Mode>("extract");
  extractRange = signal("1-3");
  splitRanges = signal("1-2,3-5");
  everyPagePrefix = signal("page");

  draftMode = signal<Mode>("extract");
  draftExtractRange = signal("1-3");
  draftSplitRanges = signal("1-2,3-5");
  draftEveryPrefix = signal("page");

  outBlob = signal<Blob | null>(null);
  outUrl = signal("");
  outName = signal("output.pdf");

  processModalOpen = signal(false);
  processDone = signal(false);
  done = signal(0);
  total = signal(0);
  statusText = signal("");

  toast = signal<Toast | null>(null);

  hasFile = computed(() => !!this.file());
  hasOutput = computed(() => !!this.outBlob() && !!this.outUrl());

  canRun = computed(() => {
    if (!this.hasFile() || this.busy()) return false;

    const m = this.mode();

    if (m === "extract") return !!this.extractRange().trim();
    if (m === "splitRanges") return !!this.splitRanges().trim();
    if (m === "everyPage") return !!(this.everyPagePrefix().trim() || "page");

    return false;
  });

  modeLabel = computed(() => {
    const m = this.mode();
    return m === "extract"
      ? "Extract pages"
      : m === "splitRanges"
      ? "Split by ranges"
      : "Every page";
  });

  splitCtaText = computed(() => {
    const m = this.mode();
    return m === "extract" ? "Extract PDF" : m === "splitRanges" ? "Split to ZIP" : "Split all pages";
  });

  progressPct = computed(() => {
    const t = this.total();
    return t ? Math.round((this.done() / t) * 100) : 0;
  });

  constructor() {
    this.onResize();
    window.addEventListener("resize", this.onResize, { passive: true });
    this.syncDraftFromLive();
  }

  ngOnDestroy() {
    window.removeEventListener("resize", this.onResize);
    this.revokeOutUrl();
    this.revokePreviewUrl();
  }

  openSettings() {
    if (this.busy()) return;
    if (!this.isMobile()) return;

    this.syncDraftFromLive();
    this.settingsOpen.set(true);
  }

  closeSettings() {
    this.settingsOpen.set(false);
  }

  private syncDraftFromLive() {
    this.draftMode.set(this.mode());
    this.draftExtractRange.set(this.extractRange());
    this.draftSplitRanges.set(this.splitRanges());
    this.draftEveryPrefix.set(this.everyPagePrefix());
  }

  applySettings() {
    this.mode.set(this.draftMode());
    this.extractRange.set(this.draftExtractRange());
    this.splitRanges.set(this.draftSplitRanges());
    this.everyPagePrefix.set(this.draftEveryPrefix());
    this.settingsOpen.set(false);
    this.showToast("ok", "Settings applied ✅");
  }

  onPick(ev: Event) {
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
    this.previewUrl.set(this.sanitizer.bypassSecurityTrustResourceUrl(this.rawPreviewUrl));

    this.readPageCount(f).catch(() => {});
  }

  clearAll() {
    this.file.set(null);
    this.fileName.set("");
    this.fileBytes.set(0);
    this.pageCount.set(null);

    this.mode.set("extract");
    this.extractRange.set("1-3");
    this.splitRanges.set("1-2,3-5");
    this.everyPagePrefix.set("page");

    this.syncDraftFromLive();
    this.settingsOpen.set(false);

    this.revokePreviewUrl();
    this.previewUrl.set(null);

    this.revokeOutUrl();
    this.outBlob.set(null);
    this.outUrl.set("");
    this.outName.set("output.pdf");

    this.processModalOpen.set(false);
    this.processDone.set(false);
    this.done.set(0);
    this.total.set(0);
    this.statusText.set("");

    this.toast.set(null);
    this.busy.set(false);
  }

  clearOutputOnly() {
    this.revokeOutUrl();
    this.outBlob.set(null);
    this.outUrl.set("");
    this.processDone.set(false);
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

  async run() {
    if (!this.canRun()) return;
    const f = this.file();
    if (!f) return;

    this.busy.set(true);
    this.toast.set(null);
    this.clearOutputOnly();

    this.processModalOpen.set(true);
    this.processDone.set(false);
    this.done.set(0);
    this.total.set(100);
    this.statusText.set("Preparing PDF…");

    const startedAt = Date.now();
    const minModalMs = 2000;

    try {
      const buf = await f.arrayBuffer();
      this.done.set(15);

      let src: PDFDocument;
      try {
        src = await PDFDocument.load(buf);
      } catch {
        throw new Error(`Cannot read "${f.name}". If it's password-protected, unlock it first.`);
      }

      const totalPages = src.getPageCount();
      this.pageCount.set(totalPages);

      const mode = this.mode();

      if (mode === "extract") {
        this.statusText.set("Reading selected pages…");
        this.done.set(35);

        const indices = this.parsePageList(this.extractRange(), totalPages);
        if (!indices.length) throw new Error("Please enter a valid page range to extract.");

        const out = await this.buildPdfFromPages(src, indices);
        this.done.set(75);

        const name = this.buildOutNameSingle(
          f.name,
          `extract-${this.safeRangeLabel(this.extractRange())}.pdf`
        );
        await this.setSingleOutput(out, name);

        this.done.set(100);
        this.statusText.set("Finalizing output…");
      } else if (mode === "splitRanges") {
        this.statusText.set("Splitting ranges…");
        const groups = this.parseRangeGroups(this.splitRanges(), totalPages);
        if (!groups.length) throw new Error("Please enter valid ranges like 1-2,4-6,9.");

        const zip = new JSZip();
        const base = this.baseName(f.name);

        for (let i = 0; i < groups.length; i++) {
          const pages = groups[i];
          const out = await this.buildPdfFromPages(src, pages);
          const bytes = await out.save();

          const label = this.safeRangeLabel(this.groupLabel(pages));
          const fname = `${base}-split-${String(i + 1).padStart(2, "0")}-${label}.pdf`;
          zip.file(fname, bytes);

          this.done.set(Math.min(85, Math.round(((i + 1) / groups.length) * 85)));
          this.statusText.set(`Creating file ${i + 1} of ${groups.length}…`);
        }

        this.statusText.set("Building ZIP…");
        const zipBlob = await zip.generateAsync({ type: "blob" });
        const name = `${this.baseName(f.name)}-split-ranges.zip`;
        this.setBlobOutput(zipBlob, name);

        this.done.set(100);
        this.statusText.set("Finalizing output…");
      } else {
        this.statusText.set("Splitting every page…");
        const zip = new JSZip();
        const base = this.baseName(f.name);
        const prefix = (this.everyPagePrefix() || "page").trim() || "page";

        for (let p = 0; p < totalPages; p++) {
          const out = await this.buildPdfFromPages(src, [p]);
          const bytes = await out.save();
          const fname = `${base}-${prefix}-${String(p + 1).padStart(3, "0")}.pdf`;
          zip.file(fname, bytes);

          this.done.set(Math.min(85, Math.round(((p + 1) / totalPages) * 85)));
          this.statusText.set(`Creating page ${p + 1} of ${totalPages}…`);
        }

        this.statusText.set("Building ZIP…");
        const zipBlob = await zip.generateAsync({ type: "blob" });
        const name = `${this.baseName(f.name)}-split-every-page.zip`;
        this.setBlobOutput(zipBlob, name);

        this.done.set(100);
        this.statusText.set("Finalizing output…");
      }

      const elapsed = Date.now() - startedAt;
      if (elapsed < minModalMs) {
        await this.sleep(minModalMs - elapsed);
      }

      this.processDone.set(true);
      this.statusText.set("Done");
      this.showToast("ok", "Split file is ready ✅");
    } catch (e: any) {
      const elapsed = Date.now() - startedAt;
      if (elapsed < minModalMs) {
        await this.sleep(minModalMs - elapsed);
      }

      this.processModalOpen.set(false);
      this.processDone.set(false);
      this.statusText.set("");
      this.showToast("bad", e?.message || "Split failed.");
    } finally {
      this.busy.set(false);
    }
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

  private async readPageCount(f: File) {
    try {
      const buf = await f.arrayBuffer();
      const doc = await PDFDocument.load(buf, { ignoreEncryption: true });
      this.pageCount.set(doc.getPageCount());
    } catch {}
  }

  private async buildPdfFromPages(src: PDFDocument, pageIndices: number[]) {
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, pageIndices);
    copied.forEach((p) => out.addPage(p));
    return out;
  }

  private async setSingleOutput(doc: PDFDocument, name: string) {
    const bytes = await doc.save();
    const blob = new Blob([bytes], { type: "application/pdf" });
    this.setBlobOutput(blob, name);
  }

  private setBlobOutput(blob: Blob, name: string) {
    this.revokeOutUrl();
    const url = URL.createObjectURL(blob);
    this.outBlob.set(blob);
    this.outUrl.set(url);
    this.outName.set(name);
  }

  private parsePageList(input: string, total: number): number[] {
    const s = (input || "").trim();
    if (!s) return [];

    const parts = s.split(",").map((x) => x.trim()).filter(Boolean);
    const set = new Set<number>();

    for (const part of parts) {
      if (/^\d+$/.test(part)) {
        const n = Number(part);
        if (n >= 1 && n <= total) set.add(n - 1);
        continue;
      }

      const m = part.match(/^(\d+)\s*-\s*(\d+)$/);
      if (m) {
        let a = Number(m[1]);
        let b = Number(m[2]);
        if (a > b) [a, b] = [b, a];

        a = Math.max(1, a);
        b = Math.min(total, b);

        for (let n = a; n <= b; n++) set.add(n - 1);
      }
    }

    return Array.from(set).sort((x, y) => x - y);
  }

  private parseRangeGroups(input: string, total: number): number[][] {
    const s = (input || "").trim();
    if (!s) return [];

    const parts = s.split(",").map((x) => x.trim()).filter(Boolean);
    const groups: number[][] = [];

    for (const part of parts) {
      if (/^\d+$/.test(part)) {
        const n = Number(part);
        if (n >= 1 && n <= total) groups.push([n - 1]);
        continue;
      }

      const m = part.match(/^(\d+)\s*-\s*(\d+)$/);
      if (m) {
        let a = Number(m[1]);
        let b = Number(m[2]);
        if (a > b) [a, b] = [b, a];

        a = Math.max(1, a);
        b = Math.min(total, b);

        const arr: number[] = [];
        for (let n = a; n <= b; n++) arr.push(n - 1);
        if (arr.length) groups.push(arr);
      }
    }

    return groups;
  }

  private groupLabel(indices: number[]) {
    if (!indices.length) return "";
    const min = Math.min(...indices) + 1;
    const max = Math.max(...indices) + 1;
    return min === max ? `${min}` : `${min}-${max}`;
  }

  private safeRangeLabel(s: string) {
    return (
      (s || "")
        .toLowerCase()
        .replace(/\s+/g, "")
        .replace(/[^0-9a-z\-_,]/g, "")
        .replace(/,/g, "_")
        .slice(0, 40) || "pages"
    );
  }

  private baseName(filename: string) {
    return (filename || "file").replace(/\.pdf$/i, "") || "file";
  }

  private buildOutNameSingle(original: string, suffixName: string) {
    const base = this.baseName(original);
    return `${base}-${suffixName}`.replace(/--+/g, "-");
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