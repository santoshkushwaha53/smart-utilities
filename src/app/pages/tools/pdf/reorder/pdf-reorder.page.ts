/// <reference lib="dom" />

import { CommonModule } from "@angular/common";
import { Component, OnDestroy, computed, inject, signal } from "@angular/core";
import { DomSanitizer, SafeResourceUrl } from "@angular/platform-browser";
import { RouterModule } from "@angular/router";
import { PDFDocument } from "pdf-lib";

type ToastKind = "ok" | "warn" | "bad";
type Toast = { kind: ToastKind; msg: string };

type PageItem = {
  index: number;
  label: string;
};

@Component({
  standalone: true,
  selector: "app-pdf-reorder",
  imports: [CommonModule, RouterModule],
  templateUrl: "./pdf-reorder.page.html",
  styleUrls: ["./pdf-reorder.page.scss"],
})
export class PdfReorderPage implements OnDestroy {
  private sanitizer = inject(DomSanitizer);

  helpOpen = signal(false);
  busy = signal(false);

  isMobile = signal(false);
  private onResize = () =>
    this.isMobile.set(window.matchMedia("(max-width: 1040px)").matches);

  file = signal<File | null>(null);
  fileName = signal("");
  fileBytes = signal(0);
  pageCount = signal<number | null>(null);

  previewUrl = signal<SafeResourceUrl | null>(null);
  private rawPreviewUrl = "";

  pages = signal<PageItem[]>([]);

  outBlob = signal<Blob | null>(null);
  outUrl = signal("");
  outName = signal("reordered.pdf");

  processModalOpen = signal(false);
  processDone = signal(false);
  done = signal(0);
  total = signal(0);
  statusText = signal("");

  toast = signal<Toast | null>(null);

  hasFile = computed(() => !!this.file());
  hasPages = computed(() => this.pages().length > 0);
  hasOutput = computed(() => !!this.outBlob() && !!this.outUrl());

  canRun = computed(() => this.hasFile() && this.hasPages() && !this.busy());

  progressPct = computed(() => {
    const t = this.total();
    return t ? Math.round((this.done() / t) * 100) : 0;
  });

  constructor() {
    this.onResize();
    window.addEventListener("resize", this.onResize, { passive: true });
  }

  ngOnDestroy() {
    window.removeEventListener("resize", this.onResize);
    this.revokeOutUrl();
    this.revokePreviewUrl();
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
    this.previewUrl.set(
      this.sanitizer.bypassSecurityTrustResourceUrl(this.rawPreviewUrl)
    );

    this.loadPages(f).catch((e: any) => {
      this.showToast("bad", e?.message || "Failed to read PDF.");
    });
  }

  clearAll() {
    this.file.set(null);
    this.fileName.set("");
    this.fileBytes.set(0);
    this.pageCount.set(null);
    this.pages.set([]);

    this.revokePreviewUrl();
    this.previewUrl.set(null);

    this.revokeOutUrl();
    this.outBlob.set(null);
    this.outUrl.set("");
    this.outName.set("reordered.pdf");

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
    }));

    this.pages.set(list);
    this.showToast("ok", "PDF loaded successfully ✅");
  }

  moveUp(i: number) {
    const arr = [...this.pages()];
    if (i <= 0) return;
    [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]];
    this.pages.set(arr);
    this.clearOutputOnly();
  }

  moveDown(i: number) {
    const arr = [...this.pages()];
    if (i >= arr.length - 1) return;
    [arr[i], arr[i + 1]] = [arr[i + 1], arr[i]];
    this.pages.set(arr);
    this.clearOutputOnly();
  }

  moveTop(i: number) {
    const arr = [...this.pages()];
    if (i <= 0) return;
    const [it] = arr.splice(i, 1);
    arr.unshift(it);
    this.pages.set(arr);
    this.clearOutputOnly();
  }

  moveBottom(i: number) {
    const arr = [...this.pages()];
    if (i >= arr.length - 1) return;
    const [it] = arr.splice(i, 1);
    arr.push(it);
    this.pages.set(arr);
    this.clearOutputOnly();
  }

  resetOrder() {
    const n = this.pageCount();
    if (!n) return;

    const list: PageItem[] = Array.from({ length: n }).map((_, i) => ({
      index: i,
      label: `Page ${i + 1}`,
    }));

    this.pages.set(list);
    this.clearOutputOnly();
    this.showToast("ok", "Order reset ✅");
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
    const minModalMs = 1600;

    try {
      const buf = await f.arrayBuffer();
      this.done.set(18);

      let src: PDFDocument;
      try {
        src = await PDFDocument.load(buf, { ignoreEncryption: true });
      } catch {
        throw new Error(`Cannot read "${f.name}". If it's password-protected, unlock it first.`);
      }

      this.statusText.set("Applying page order…");
      this.done.set(48);

      const order = this.pages().map((p) => p.index);

      const out = await PDFDocument.create();
      const copied = await out.copyPages(src, order);
      copied.forEach((pg) => out.addPage(pg));

      this.statusText.set("Generating reordered PDF…");
      this.done.set(78);

      const bytes = await out.save();
      const blob = new Blob([bytes], { type: "application/pdf" });
      const name = `${this.baseName(f.name)}-reordered.pdf`;

      this.setBlobOutput(blob, name);

      this.done.set(100);
      this.statusText.set("Finalizing output…");

      const elapsed = Date.now() - startedAt;
      if (elapsed < minModalMs) {
        await this.sleep(minModalMs - elapsed);
      }

      this.processDone.set(true);
      this.statusText.set("Done");
      this.showToast("ok", "Reordered PDF is ready ✅");
    } catch (e: any) {
      const elapsed = Date.now() - startedAt;
      if (elapsed < minModalMs) {
        await this.sleep(minModalMs - elapsed);
      }

      this.processModalOpen.set(false);
      this.processDone.set(false);
      this.statusText.set("");
      this.showToast("bad", e?.message || "Reorder failed.");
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

  trackPage(_: number, item: PageItem) {
    return `${item.index}-${item.label}`;
  }

  private setBlobOutput(blob: Blob, name: string) {
    this.revokeOutUrl();
    const url = URL.createObjectURL(blob);
    this.outBlob.set(blob);
    this.outUrl.set(url);
    this.outName.set(name);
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