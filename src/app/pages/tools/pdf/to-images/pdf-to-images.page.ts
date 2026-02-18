// FILE: src/app/pages/tools/file-conversion/pdf/to-images/pdf-to-images.page.ts
/// <reference lib="dom" />

import { CommonModule } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import JSZip from 'jszip';

type ToastKind = 'ok' | 'warn' | 'bad';
type Toast = { kind: ToastKind; msg: string };

type ImgFormat = 'png' | 'jpg';

@Component({
  standalone: true,
  selector: 'app-pdf-to-images',
  imports: [CommonModule, RouterLink],
  templateUrl: './pdf-to-images.page.html',
  styleUrls: ['./pdf-to-images.page.scss'],
})
export class PdfToImagesPage {
  helpOpen = signal(false);
  busy = signal(false);

  file = signal<File | null>(null);
  fileName = signal('');
  fileBytes = signal(0);

  pageCount = signal<number | null>(null);

  // options
  format = signal<ImgFormat>('png');
  scale = signal<number>(2); // 1..3 recommended
  jpgQuality = signal<number>(0.9); // 0.6..1

  // progress
  done = signal(0);
  total = signal(0);

  // output
  outBlob = signal<Blob | null>(null);
  outUrl = signal('');
  outName = signal('pdf-images.zip');

  toast = signal<Toast | null>(null);

  hasFile = computed(() => !!this.file());
  hasOutput = computed(() => !!this.outBlob() && !!this.outUrl());
  progressPct = computed(() => {
    const t = this.total();
    return t ? Math.round((this.done() / t) * 100) : 0;
  });

  canConvert = computed(() => !!this.file() && !this.busy());

  // -------------------------
  // Pick
  // -------------------------
  async onPick(ev: Event) {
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

    // read page count (best-effort)
    try {
      const { pdfjs } = await this.loadPdfJs();
      const doc = await pdfjs.getDocument({ data: await f.arrayBuffer() }).promise;
      this.pageCount.set(doc.numPages);
      this.showToast('ok', `Loaded ✅ (${doc.numPages} page(s))`);
    } catch {
      this.showToast('warn', 'PDF loaded. Page count unavailable (still can convert).');
    }
  }

  resetAll() {
    this.file.set(null);
    this.fileName.set('');
    this.fileBytes.set(0);
    this.pageCount.set(null);

    this.format.set('png');
    this.scale.set(2);
    this.jpgQuality.set(0.9);

    this.done.set(0);
    this.total.set(0);

    this.revokeOutUrl();
    this.outBlob.set(null);
    this.outUrl.set('');
    this.outName.set('pdf-images.zip');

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
  // Convert
  // -------------------------
  async convert() {
    if (!this.canConvert()) return;
    const f = this.file();
    if (!f) return;

    this.busy.set(true);
    this.toast.set(null);
    this.clearOutputOnly();
    this.done.set(0);

    try {
      const { pdfjs } = await this.loadPdfJs();

      const buf = await f.arrayBuffer();
      const pdf = await pdfjs.getDocument({ data: buf }).promise;

      const totalPages = pdf.numPages;
      this.total.set(totalPages);

      const zip = new JSZip();

      const fmt = this.format();
      const scale = this.clamp(this.scale(), 1, 3);
      const quality = this.clamp(this.jpgQuality(), 0.6, 1);

      // render each page -> image blob -> add to zip
      for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
        const page = await pdf.getPage(pageNum);
        const viewport = page.getViewport({ scale });

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) throw new Error('Canvas not supported in this browser.');

        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);

        // For JPG: fill white background
        if (fmt === 'jpg') {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }

        await page.render({ canvasContext: ctx as any, viewport }).promise;

        const blob = await this.canvasToBlob(canvas, fmt, quality);
        const ext = fmt === 'png' ? 'png' : 'jpg';
        const name = `${this.baseName(f.name)}-page-${String(pageNum).padStart(3, '0')}.${ext}`;

        zip.file(name, blob);

        this.done.set(pageNum);
      }

      const zipBlob = await zip.generateAsync({ type: 'blob' });

      const outName = `${this.baseName(f.name)}-images-${fmt}.zip`;
      const url = URL.createObjectURL(zipBlob);

      this.outBlob.set(zipBlob);
      this.outUrl.set(url);
      this.outName.set(outName);

      this.showToast('ok', `ZIP ready ✅ (${totalPages} image(s))`);
    } catch (e: any) {
      this.showToast('bad', e?.message || 'Conversion failed.');
    } finally {
      this.busy.set(false);
    }
  }

  downloadZip() {
    const url = this.outUrl();
    if (!url) return;

    const a = document.createElement('a');
    a.href = url;
    a.download = this.outName();
    a.click();

    this.showToast('ok', 'Downloaded ✅');
  }

  // -------------------------
  // PDF.js loader (safe for Angular build)
  // -------------------------
  private _pdfjsLoaded: any | null = null;

  private async loadPdfJs(): Promise<{ pdfjs: any }> {
    if (this._pdfjsLoaded) return { pdfjs: this._pdfjsLoaded };

    // Dynamic import (avoids SSR/build issues)
    const pdfjs: any = await import('pdfjs-dist');

    // Worker config (important!)
    // Works well with Vite/ESBuild style bundlers.
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url
    ).toString();

    this._pdfjsLoaded = pdfjs;
    return { pdfjs };
  }

  // -------------------------
  // Helpers
  // -------------------------
  fmtBytes(n: number) {
    if (!n) return '0 B';
    const u = ['B', 'KB', 'MB', 'GB'];
    let i = 0;
    let v = n;
    while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
    return `${v.toFixed(i === 0 ? 0 : 2)} ${u[i]}`;
  }

  private baseName(filename: string) {
    return (filename || 'file').replace(/\.pdf$/i, '') || 'file';
  }

  private clamp(v: number, a: number, b: number) {
    return Math.max(a, Math.min(b, v));
  }

  private canvasToBlob(canvas: HTMLCanvasElement, fmt: ImgFormat, quality: number) {
    const mime = fmt === 'png' ? 'image/png' : 'image/jpeg';
    return new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => {
        if (!b) reject(new Error('Failed to export image.'));
        else resolve(b);
      }, mime, fmt === 'jpg' ? quality : undefined);
    });
  }

  private showToast(kind: ToastKind, msg: string) {
    this.toast.set({ kind, msg });
    window.clearTimeout((this as any)._t);
    (this as any)._t = window.setTimeout(() => this.toast.set(null), 2600);
  }
}
