// FILE: src/app/pages/tools/file-conversion/pdf/reorder/pdf-reorder.page.ts
/// <reference lib="dom" />

import { CommonModule } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PDFDocument } from 'pdf-lib';

type ToastKind = 'ok' | 'warn' | 'bad';
type Toast = { kind: ToastKind; msg: string };

type PageItem = {
  index: number;      // 0-based page index in original PDF
  label: string;      // "Page 1"
};

@Component({
  standalone: true,
  selector: 'app-pdf-reorder',
  imports: [CommonModule, RouterLink],
  templateUrl: './pdf-reorder.page.html',
  styleUrls: ['./pdf-reorder.page.scss'],
})
export class PdfReorderPage {
  helpOpen = signal(false);
  busy = signal(false);

  file = signal<File | null>(null);
  fileName = signal('');
  fileBytes = signal(0);
  pageCount = signal<number | null>(null);

  pages = signal<PageItem[]>([]);

  // output
  outBlob = signal<Blob | null>(null);
  outUrl = signal('');
  outName = signal('reordered.pdf');

  toast = signal<Toast | null>(null);

  hasFile = computed(() => !!this.file());
  hasPages = computed(() => this.pages().length > 0);
  hasOutput = computed(() => !!this.outBlob() && !!this.outUrl());

  canExport = computed(() => this.hasFile() && this.hasPages() && !this.busy());

  onPick(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0] || null;
    input.value = '';
    if (!f) return;

    if (f.type !== 'application/pdf' && !f.name.toLowerCase().endsWith('.pdf')) {
      this.showToast('bad', 'Please choose a valid PDF file.');
      return;
    }

    this.resetAll();
    this.file.set(f);
    this.fileName.set(f.name);
    this.fileBytes.set(f.size);

    // build page list (best-effort)
    this.loadPages(f).catch((e: any) => {
      this.showToast('bad', e?.message || 'Failed to read PDF.');
    });
  }

  resetAll() {
    this.file.set(null);
    this.fileName.set('');
    this.fileBytes.set(0);
    this.pageCount.set(null);
    this.pages.set([]);

    this.revokeOutUrl();
    this.outBlob.set(null);
    this.outUrl.set('');
    this.outName.set('reordered.pdf');

    this.toast.set(null);
    this.busy.set(false);
  }

  clearOutputOnly() {
    this.revokeOutUrl();
    this.outBlob.set(null);
    this.outUrl.set('');
  }

  private revokeOutUrl() {
    const u = this.outUrl();
    if (u) URL.revokeObjectURL(u);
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
  }

  // -------------------------
  // Reorder actions
  // -------------------------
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
    this.showToast('ok', 'Order reset ✅');
  }

  // -------------------------
  // Export
  // -------------------------
  async exportPdf() {
    if (!this.canExport()) return;
    const f = this.file();
    if (!f) return;

    this.busy.set(true);
    this.toast.set(null);
    this.clearOutputOnly();

    try {
      const buf = await f.arrayBuffer();

      let src: PDFDocument;
      try {
        src = await PDFDocument.load(buf);
      } catch {
        throw new Error(`Cannot read "${f.name}". If it's password-protected, unlock it first.`);
      }

      const order = this.pages().map(p => p.index);

      const out = await PDFDocument.create();
      const copied = await out.copyPages(src, order);
      copied.forEach(pg => out.addPage(pg));

      const bytes = await out.save();
      const blob = new Blob([bytes], { type: 'application/pdf' });

      const name = `${this.baseName(f.name)}-reordered.pdf`;
      this.setBlobOutput(blob, name);

      this.showToast('ok', 'Reordered PDF is ready ✅');
    } catch (e: any) {
      this.showToast('bad', e?.message || 'Export failed.');
    } finally {
      this.busy.set(false);
    }
  }

  download() {
    const url = this.outUrl();
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = this.outName();
    a.click();
    this.showToast('ok', 'Downloaded ✅');
  }

  private setBlobOutput(blob: Blob, name: string) {
    this.revokeOutUrl();
    const url = URL.createObjectURL(blob);
    this.outBlob.set(blob);
    this.outUrl.set(url);
    this.outName.set(name);
  }

  private baseName(filename: string) {
    return (filename || 'file').replace(/\.pdf$/i, '') || 'file';
  }

  // -------------------------
  // UI helpers
  // -------------------------
  fmtBytes(n: number) {
    if (!n) return '0 B';
    const u = ['B', 'KB', 'MB', 'GB'];
    let i = 0;
    let v = n;
    while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
    return `${v.toFixed(i === 0 ? 0 : 2)} ${u[i]}`;
  }

  private showToast(kind: ToastKind, msg: string) {
    this.toast.set({ kind, msg });
    window.clearTimeout((this as any)._t);
    (this as any)._t = window.setTimeout(() => this.toast.set(null), 2600);
  }
}
