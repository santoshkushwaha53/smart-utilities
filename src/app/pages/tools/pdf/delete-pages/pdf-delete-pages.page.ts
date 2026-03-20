/// <reference lib="dom" />

import { CommonModule } from "@angular/common";
import { Component, computed, inject, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import { DomSanitizer, SafeResourceUrl } from "@angular/platform-browser";
import { PDFDocument } from "pdf-lib";

type ToastKind = "ok" | "warn" | "bad";
type Toast = { kind: ToastKind; msg: string };

type PageItem = {
  index: number;
  label: string;
  del: boolean;
};

@Component({
  standalone: true,
  selector: "app-pdf-delete-pages",
  imports: [CommonModule, RouterLink],
  templateUrl: "./pdf-delete-pages.page.html",
  styleUrls: ["./pdf-delete-pages.page.scss"],
})
export class PdfDeletePagesPage {
  private sanitizer = inject(DomSanitizer);

  busy = signal(false);

  file = signal<File | null>(null);
  fileName = signal("");
  fileBytes = signal(0);
  pageCount = signal<number | null>(null);

  pages = signal<PageItem[]>([]);

  outBlob = signal<Blob | null>(null);
  outUrl = signal("");
  outName = signal("deleted-pages.pdf");
  outBytes = signal(0);

  previewUrl = signal("");
  previewSafeUrl = signal<SafeResourceUrl | null>(null);

  processModalOpen = signal(false);
  processDone = signal(false);
  progressPct = signal(0);
  statusText = signal("");

  toast = signal<Toast | null>(null);

  hasFile = computed(() => !!this.file());
  hasPages = computed(() => this.pages().length > 0);
  hasOutput = computed(() => !!this.outBlob() && !!this.outUrl());

  deleteCount = computed(() => this.pages().filter((p) => p.del).length);
  keepCount = computed(() => this.pages().length - this.deleteCount());

  canExport = computed(() => {
    return this.hasFile() && this.hasPages() && !this.busy() && this.deleteCount() > 0 && this.keepCount() > 0;
  });

  async onPick(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0] || null;
    input.value = "";
    if (!f) return;

    if (f.type !== "application/pdf" && !f.name.toLowerCase().endsWith(".pdf")) {
      this.showToast("bad", "Please choose a valid PDF file.");
      return;
    }

    this.resetAll(false);

    this.file.set(f);
    this.fileName.set(f.name);
    this.fileBytes.set(f.size);

    const objectUrl = URL.createObjectURL(f);
    this.previewUrl.set(objectUrl);
    this.previewSafeUrl.set(
      this.sanitizer.bypassSecurityTrustResourceUrl(
        `${objectUrl}#toolbar=1&navpanes=0&scrollbar=1&page=1`
      )
    );

    try {
      this.busy.set(true);
      this.statusText.set("Reading PDF…");
      await this.loadPages(f);
      this.showToast("ok", `PDF loaded ✅ (${this.pageCount() ?? 0} page(s))`);
    } catch (e: any) {
      this.showToast("bad", e?.message || "Failed to read PDF.");
      this.clearInputOnly();
    } finally {
      this.busy.set(false);
      this.statusText.set("");
    }
  }

  resetAll(showToast = true) {
    if (this.busy()) return;

    this.clearInputOnly();
    this.clearOutputOnly();

    this.outName.set("deleted-pages.pdf");

    this.processModalOpen.set(false);
    this.processDone.set(false);
    this.progressPct.set(0);
    this.statusText.set("");

    this.toast.set(null);
    if (showToast) this.showToast("ok", "Reset ✅");
  }

  clearInputOnly() {
    const p = this.previewUrl();
    if (p) URL.revokeObjectURL(p);

    this.file.set(null);
    this.fileName.set("");
    this.fileBytes.set(0);
    this.pageCount.set(null);
    this.pages.set([]);
    this.previewUrl.set("");
    this.previewSafeUrl.set(null);
  }

  clearOutputOnly() {
    const u = this.outUrl();
    if (u) URL.revokeObjectURL(u);

    this.outBlob.set(null);
    this.outUrl.set("");
    this.outName.set("deleted-pages.pdf");
    this.outBytes.set(0);
    this.processDone.set(false);
  }

  private async loadPages(f: File) {
    const buf = await f.arrayBuffer();

    let doc: PDFDocument;
    try {
      doc = await PDFDocument.load(buf, { ignoreEncryption: true });
    } catch {
      throw new Error(`Cannot read "${f.name}". If it's password-protected, unlock it first.`);
    }

    const total = doc.getPageCount();
    this.pageCount.set(total);

    const list: PageItem[] = Array.from({ length: total }).map((_, i) => ({
      index: i,
      label: `Page ${i + 1}`,
      del: false,
    }));

    this.pages.set(list);
  }

  toggle(i: number) {
    const arr = [...this.pages()];
    if (!arr[i]) return;
    arr[i] = { ...arr[i], del: !arr[i].del };
    this.pages.set(arr);
    this.clearOutputOnly();
  }

  selectAll() {
    const arr = this.pages().map((p) => ({ ...p, del: true }));
    this.pages.set(arr);
    this.clearOutputOnly();
    this.showToast("warn", "All pages selected. Keep at least 1 page.");
  }

  clearSelection() {
    const arr = this.pages().map((p) => ({ ...p, del: false }));
    this.pages.set(arr);
    this.clearOutputOnly();
    this.showToast("ok", "Selection cleared ✅");
  }

  invertSelection() {
    const arr = this.pages().map((p) => ({ ...p, del: !p.del }));
    this.pages.set(arr);
    this.clearOutputOnly();
    this.showToast("ok", "Selection inverted ✅");
  }

  async exportPdf() {
    if (!this.canExport()) {
      if (this.keepCount() === 0) this.showToast("bad", "You cannot delete all pages. Keep at least 1.");
      else if (this.deleteCount() === 0) this.showToast("warn", "Select at least 1 page to delete.");
      return;
    }

    const f = this.file();
    if (!f) return;

    this.busy.set(true);
    this.toast.set(null);
    this.clearOutputOnly();

    this.processModalOpen.set(true);
    this.processDone.set(false);
    this.progressPct.set(10);
    this.statusText.set("Opening PDF…");

    const startedAt = Date.now();
    const minModalMs = 2000;

    try {
      const buf = await f.arrayBuffer();
      this.progressPct.set(28);
      this.statusText.set("Preparing selected pages…");

      let src: PDFDocument;
      try {
        src = await PDFDocument.load(buf);
      } catch {
        throw new Error(`Cannot read "${f.name}". If it's password-protected, unlock it first.`);
      }

      const keepIndices = this.pages()
        .filter((p) => !p.del)
        .map((p) => p.index);

      this.progressPct.set(52);
      this.statusText.set("Building updated PDF…");

      const out = await PDFDocument.create();
      const copied = await out.copyPages(src, keepIndices);

      copied.forEach((pg, idx) => {
        out.addPage(pg);
        const pct = 52 + Math.round(((idx + 1) / copied.length) * 28);
        this.progressPct.set(Math.min(pct, 80));
      });

      this.statusText.set("Finalizing export…");
      const bytes = await out.save();
      this.progressPct.set(96);

      const blob = new Blob([bytes], { type: "application/pdf" });
      const name = `${this.baseName(f.name)}-deleted-pages.pdf`;

      this.setBlobOutput(blob, name);

      const elapsed = Date.now() - startedAt;
      if (elapsed < minModalMs) {
        await this.sleep(minModalMs - elapsed);
      }

      this.progressPct.set(100);
      this.statusText.set("Done");
      this.processDone.set(true);

      this.showToast("ok", `Export ready ✅ (kept ${keepIndices.length} page(s))`);
    } catch (e: any) {
      const elapsed = Date.now() - startedAt;
      if (elapsed < minModalMs) {
        await this.sleep(minModalMs - elapsed);
      }

      this.processModalOpen.set(false);
      this.processDone.set(false);
      this.showToast("bad", e?.message || "Export failed.");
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
    a.download = this.outName();
    document.body.appendChild(a);
    a.click();
    a.remove();

    this.showToast("ok", "Download started ✅");
  }

  downloadAndCloseModal() {
    this.download();
    this.processModalOpen.set(false);
  }

  closeProcessModal() {
    if (this.busy()) return;
    this.processModalOpen.set(false);
  }

  private setBlobOutput(blob: Blob, name: string) {
    const old = this.outUrl();
    if (old) URL.revokeObjectURL(old);

    const url = URL.createObjectURL(blob);
    this.outBlob.set(blob);
    this.outUrl.set(url);
    this.outName.set(name);
    this.outBytes.set(blob.size);
  }

  private baseName(filename: string) {
    return (filename || "file").replace(/\.pdf$/i, "") || "file";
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