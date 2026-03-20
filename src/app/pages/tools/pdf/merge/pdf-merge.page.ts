/// <reference lib="dom" />

import { CommonModule } from "@angular/common";
import { Component, computed, signal } from "@angular/core";
import { RouterModule } from "@angular/router";
import { PDFDocument } from "pdf-lib";

type ToastKind = "ok" | "warn" | "bad";

type PickedPdf = {
  id: string;
  file: File;
  name: string;
  bytes: number;
  pages?: number;
};

@Component({
  standalone: true,
  selector: "app-pdf-merge",
  imports: [CommonModule, RouterModule],
  templateUrl: "./pdf-merge.page.html",
  styleUrls: ["./pdf-merge.page.scss"],
})
export class PdfMergePage {
  helpOpen = signal(false);
  busy = signal(false);

  items = signal<PickedPdf[]>([]);
  outBlob = signal<Blob | null>(null);
  outUrl = signal<string>("");
  outName = signal<string>("merged.pdf");

  processModalOpen = signal(false);
  processDone = signal(false);
  done = signal(0);
  total = signal(0);
  statusText = signal("");

  toast = signal<{ kind: ToastKind; msg: string } | null>(null);

  totalBytes = computed(() => this.items().reduce((s, it) => s + (it.bytes || 0), 0));
  canMerge = computed(() => !this.busy() && this.items().length >= 2);

  progressPct = computed(() => {
    const t = this.total();
    return t ? Math.round((this.done() / t) * 100) : 0;
  });

  canShare = computed(() => {
    return !!this.outBlob() && typeof navigator !== "undefined" && !!(navigator as any).share;
  });

  onPick(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const files = Array.from(input.files || []);
    if (files.length) this.addFiles(files);
    input.value = "";
  }

  onDrop(ev: DragEvent) {
    ev.preventDefault();
    const files = Array.from(ev.dataTransfer?.files || []);
    if (files.length) this.addFiles(files);
  }

  onDragOver(ev: DragEvent) {
    ev.preventDefault();
  }

  private addFiles(files: File[]) {
    const pdfs = files.filter(
      (f) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf")
    );

    if (!pdfs.length) {
      this.showToast("warn", "Please choose valid PDF files.");
      return;
    }

    const next: PickedPdf[] = pdfs.map((f) => ({
      id: crypto?.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
      file: f,
      name: f.name,
      bytes: f.size,
    }));

    this.clearOutputOnly();
    this.items.set([...this.items(), ...next]);

    next.forEach((n) => this.readPageCount(n).catch(() => {}));

    this.showToast("ok", `${next.length} PDF(s) added ✅`);
  }

  private async readPageCount(it: PickedPdf) {
    try {
      const buf = await it.file.arrayBuffer();
      const doc = await PDFDocument.load(buf, { ignoreEncryption: true });
      const pages = doc.getPageCount();

      const arr = this.items();
      const idx = arr.findIndex((x) => x.id === it.id);
      if (idx >= 0) {
        const copy = [...arr];
        copy[idx] = { ...copy[idx], pages };
        this.items.set(copy);
      }
    } catch {
      // ignore encrypted/unreadable
    }
  }

  moveUp(i: number) {
    const arr = [...this.items()];
    if (i <= 0) return;
    [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]];
    this.items.set(arr);
    this.clearOutputOnly();
  }

  moveDown(i: number) {
    const arr = [...this.items()];
    if (i >= arr.length - 1) return;
    [arr[i], arr[i + 1]] = [arr[i + 1], arr[i]];
    this.items.set(arr);
    this.clearOutputOnly();
  }

  remove(i: number) {
    const arr = [...this.items()];
    arr.splice(i, 1);
    this.items.set(arr);
    this.clearOutputOnly();
  }

  clearAll() {
    this.revokeOutUrl();
    this.items.set([]);
    this.outBlob.set(null);
    this.outUrl.set("");
    this.outName.set("merged.pdf");

    this.processModalOpen.set(false);
    this.processDone.set(false);
    this.done.set(0);
    this.total.set(0);
    this.statusText.set("");

    this.toast.set(null);
  }

  private clearOutputOnly() {
    this.revokeOutUrl();
    this.outBlob.set(null);
    this.outUrl.set("");
    this.processDone.set(false);
  }

  private revokeOutUrl() {
    const u = this.outUrl();
    if (u) URL.revokeObjectURL(u);
  }

  async merge() {
    if (!this.canMerge()) return;

    this.busy.set(true);
    this.toast.set(null);
    this.clearOutputOnly();

    this.processModalOpen.set(true);
    this.processDone.set(false);
    this.done.set(0);
    this.total.set(this.items().length);
    this.statusText.set("Preparing PDFs…");

    const startedAt = Date.now();
    const minModalMs = 2000;

    try {
      const merged = await PDFDocument.create();
      const files = this.items();

      for (let i = 0; i < files.length; i++) {
        const it = files[i];
        this.statusText.set(`Reading ${it.name}…`);

        const buf = await it.file.arrayBuffer();

        let src: PDFDocument;
        try {
          src = await PDFDocument.load(buf);
        } catch {
          throw new Error(
            `Cannot read "${it.name}". If it's password-protected, unlock it first, then merge.`
          );
        }

        this.statusText.set(`Merging ${it.name}…`);
        const copied = await merged.copyPages(src, src.getPageIndices());
        copied.forEach((p) => merged.addPage(p));

        this.done.set(i + 1);
      }

      this.statusText.set("Finalizing merged PDF…");

      const bytes = await merged.save({ useObjectStreams: false });
      const blob = new Blob([bytes], { type: "application/pdf" });

      const outName = `smartutilities-merged-${Date.now()}.pdf`;
      const url = URL.createObjectURL(blob);

      this.outBlob.set(blob);
      this.outUrl.set(url);
      this.outName.set(outName);

      const elapsed = Date.now() - startedAt;
      if (elapsed < minModalMs) {
        await this.sleep(minModalMs - elapsed);
      }

      this.processDone.set(true);
      this.statusText.set("Done");
      this.showToast("ok", "Merged PDF is ready ✅");
    } catch (e: any) {
      const elapsed = Date.now() - startedAt;
      if (elapsed < minModalMs) {
        await this.sleep(minModalMs - elapsed);
      }

      this.processModalOpen.set(false);
      this.processDone.set(false);
      this.statusText.set("");
      this.showToast("bad", e?.message || "Merge failed.");
    } finally {
      this.busy.set(false);
    }
  }

  download() {
    const url = this.outUrl();
    if (!url) return;

    const a = document.createElement("a");
    a.href = url;
    a.download = this.outName();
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

  async shareNative() {
    const blob = this.outBlob();
    if (!blob) return;

    const file = new File([blob], this.outName(), { type: "application/pdf" });

    try {
      const nav: any = navigator as any;
      if (nav.canShare && !nav.canShare({ files: [file] })) {
        this.showToast("warn", "Sharing not supported on this device/browser.");
        return;
      }

      await nav.share({
        title: "Merged PDF",
        text: "Merged with SmartUtilities (runs locally).",
        files: [file],
      });

      this.showToast("ok", "Share opened ✅");
    } catch {
      // ignore cancel
    }
  }

  shareEmail() {
    const subject = encodeURIComponent("Merged PDF (SmartUtilities)");
    const body = encodeURIComponent(
      `Hi,\n\nI merged these PDFs using SmartUtilities.\n\nPlease find the merged PDF attached.\n\nThanks`
    );

    window.location.href = `mailto:?subject=${subject}&body=${body}`;
    this.showToast("ok", "Email app opened (attach the downloaded PDF).");
  }

  shareWhatsApp() {
    const text = encodeURIComponent(
      `Merged PDF is ready. Download it from your browser and attach in WhatsApp.\n\nSmartUtilities`
    );

    window.open(`https://wa.me/?text=${text}`, "_blank", "noopener,noreferrer");
    this.showToast("ok", "WhatsApp opened (attach the downloaded PDF).");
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