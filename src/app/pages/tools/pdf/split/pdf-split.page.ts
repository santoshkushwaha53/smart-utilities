// FILE: src/app/pages/tools/file-conversion/pdf/split/pdf-split.page.ts
/// <reference lib="dom" />

import { CommonModule } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PDFDocument } from 'pdf-lib';
import JSZip from 'jszip';

type ToastKind = 'ok' | 'warn' | 'bad';
type Mode = 'extract' | 'splitRanges' | 'everyPage';

type Toast = { kind: ToastKind; msg: string };

@Component({
  standalone: true,
  selector: 'app-pdf-split',
  imports: [CommonModule, RouterLink],
  templateUrl: './pdf-split.page.html',
  styleUrls: ['./pdf-split.page.scss'],
})
export class PdfSplitPage {
  helpOpen = signal(false);
  busy = signal(false);

  file = signal<File | null>(null);
  fileName = signal('');
  fileBytes = signal(0);
  pageCount = signal<number | null>(null);

  // UI
  mode = signal<Mode>('extract');

  // Inputs
  extractRange = signal('1-3');
  splitRanges = signal('1-2,3-5'); // zip outputs
  everyPagePrefix = signal('page'); // page-001.pdf etc

  // Output
  outBlob = signal<Blob | null>(null);
  outUrl = signal('');
  outName = signal('output.pdf');

  toast = signal<Toast | null>(null);

  hasFile = computed(() => !!this.file());
  hasOutput = computed(() => !!this.outBlob() && !!this.outUrl());
  canRun = computed(() => this.hasFile() && !this.busy());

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

    // best-effort page count
    this.readPageCount(f).catch(() => {});
  }

  resetAll() {
    this.file.set(null);
    this.fileName.set('');
    this.fileBytes.set(0);
    this.pageCount.set(null);

    this.mode.set('extract');
    this.extractRange.set('1-3');
    this.splitRanges.set('1-2,3-5');
    this.everyPagePrefix.set('page');

    this.revokeOutUrl();
    this.outBlob.set(null);
    this.outUrl.set('');
    this.outName.set('output.pdf');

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

  // -------------------------
  // Main action
  // -------------------------
  async run() {
    if (!this.canRun()) return;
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

      const total = src.getPageCount();
      this.pageCount.set(total);

      const mode = this.mode();

      if (mode === 'extract') {
        const indices = this.parsePageList(this.extractRange(), total);
        if (!indices.length) throw new Error('Please enter a valid page range to extract.');

        const out = await this.buildPdfFromPages(src, indices);
        const name = this.buildOutNameSingle(f.name, `extract-${this.safeRangeLabel(this.extractRange())}.pdf`);
        this.setSingleOutput(out, name);
        this.showToast('ok', 'Extracted PDF is ready ✅');
        return;
      }

      if (mode === 'splitRanges') {
        const groups = this.parseRangeGroups(this.splitRanges(), total);
        if (!groups.length) throw new Error('Please enter valid ranges (e.g. 1-2,4-6,9).');

        const zip = new JSZip();
        const base = this.baseName(f.name);

        for (let i = 0; i < groups.length; i++) {
          const pages = groups[i];
          const out = await this.buildPdfFromPages(src, pages);
          const bytes = await out.save();

          const label = this.safeRangeLabel(this.groupLabel(pages));
          const fname = `${base}-split-${String(i + 1).padStart(2, '0')}-${label}.pdf`;
          zip.file(fname, bytes);
        }

        const zipBlob = await zip.generateAsync({ type: 'blob' });
        const name = `${this.baseName(f.name)}-split-ranges.zip`;
        this.setBlobOutput(zipBlob, name);
        this.showToast('ok', 'ZIP is ready ✅');
        return;
      }

      // everyPage
      {
        const zip = new JSZip();
        const base = this.baseName(f.name);
        const prefix = (this.everyPagePrefix() || 'page').trim() || 'page';

        for (let p = 0; p < total; p++) {
          const out = await this.buildPdfFromPages(src, [p]);
          const bytes = await out.save();
          const fname = `${base}-${prefix}-${String(p + 1).padStart(3, '0')}.pdf`;
          zip.file(fname, bytes);
        }

        const zipBlob = await zip.generateAsync({ type: 'blob' });
        const name = `${this.baseName(f.name)}-split-every-page.zip`;
        this.setBlobOutput(zipBlob, name);
        this.showToast('ok', 'ZIP is ready ✅');
      }
    } catch (e: any) {
      this.showToast('bad', e?.message || 'Split failed.');
    } finally {
      this.busy.set(false);
    }
  }

  // -------------------------
  // Output handlers
  // -------------------------
  download() {
    const url = this.outUrl();
    const name = this.outName();
    if (!url) return;

    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();

    this.showToast('ok', 'Downloaded ✅');
  }

  // -------------------------
  // PDF helpers
  // -------------------------
  private async readPageCount(f: File) {
    try {
      const buf = await f.arrayBuffer();
      const doc = await PDFDocument.load(buf, { ignoreEncryption: true });
      this.pageCount.set(doc.getPageCount());
    } catch {
      // ignore
    }
  }

  private async buildPdfFromPages(src: PDFDocument, pageIndices: number[]) {
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, pageIndices);
    copied.forEach(p => out.addPage(p));
    return out;
  }

  private setSingleOutput(doc: PDFDocument, name: string) {
    // doc.save() returns Uint8Array
    // Convert to Blob then URL
    // (keep as single pdf)
    // eslint-disable-next-line @typescript-eslint/no-floating-promises
    doc.save().then(bytes => {
      const blob = new Blob([bytes], { type: 'application/pdf' });
      this.setBlobOutput(blob, name);
    });
  }

  private setBlobOutput(blob: Blob, name: string) {
    this.revokeOutUrl();
    const url = URL.createObjectURL(blob);
    this.outBlob.set(blob);
    this.outUrl.set(url);
    this.outName.set(name);
  }

  // -------------------------
  // Range parsing
  // -------------------------
  /**
   * parsePageList("1-3,5,7-9", totalPages) -> [0,1,2,4,6,7,8]
   * Accepts spaces, commas.
   */
  private parsePageList(input: string, total: number): number[] {
    const s = (input || '').trim();
    if (!s) return [];

    const parts = s.split(',').map(x => x.trim()).filter(Boolean);
    const set = new Set<number>();

    for (const part of parts) {
      // single number
      if (/^\d+$/.test(part)) {
        const n = Number(part);
        if (n >= 1 && n <= total) set.add(n - 1);
        continue;
      }

      // range a-b
      const m = part.match(/^(\d+)\s*-\s*(\d+)$/);
      if (m) {
        let a = Number(m[1]);
        let b = Number(m[2]);
        if (Number.isNaN(a) || Number.isNaN(b)) continue;
        if (a > b) [a, b] = [b, a];

        a = Math.max(1, a);
        b = Math.min(total, b);

        for (let n = a; n <= b; n++) set.add(n - 1);
      }
    }

    return Array.from(set).sort((x, y) => x - y);
  }

  /**
   * parseRangeGroups("1-2,4-6,9", totalPages) -> [[0,1],[3,4,5],[8]]
   * Unlike parsePageList, this preserves grouping.
   */
  private parseRangeGroups(input: string, total: number): number[][] {
    const s = (input || '').trim();
    if (!s) return [];

    const parts = s.split(',').map(x => x.trim()).filter(Boolean);
    const groups: number[][] = [];

    for (const part of parts) {
      // single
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
    if (!indices.length) return '';
    const min = Math.min(...indices) + 1;
    const max = Math.max(...indices) + 1;
    return min === max ? `${min}` : `${min}-${max}`;
  }

  private safeRangeLabel(s: string) {
    return (s || '')
      .toLowerCase()
      .replace(/\s+/g, '')
      .replace(/[^0-9a-z\-_,]/g, '')
      .replace(/,/g, '_')
      .slice(0, 40) || 'pages';
  }

  private baseName(filename: string) {
    return (filename || 'file').replace(/\.pdf$/i, '') || 'file';
  }

  private buildOutNameSingle(original: string, suffixName: string) {
    const base = this.baseName(original);
    return `${base}-${suffixName}`.replace(/--+/g, '-');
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
