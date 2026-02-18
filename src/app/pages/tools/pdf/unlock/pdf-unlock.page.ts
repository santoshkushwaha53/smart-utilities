import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Component, signal, computed, Inject, PLATFORM_ID } from '@angular/core';
import { RouterLink } from '@angular/router';

import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
// ❌ removed: import workerSrc from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

import { PDFDocument } from 'pdf-lib';

type ToastKind = 'ok' | 'bad';
type Toast = { kind: ToastKind; msg: string };

// ❌ REMOVE this (prod can 404 / mismatch):
// (pdfjsLib as any).GlobalWorkerOptions.workerSrc = new URL(
//   'pdfjs-dist/legacy/build/pdf.worker.min.mjs',
//   import.meta.url
// ).toString();

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './pdf-unlock.page.html',
  styleUrls: ['./pdf-unlock.page.scss'],
})
export class PdfUnlockPage {
  constructor(@Inject(PLATFORM_ID) private platformId: Object) {}

  helpOpen = signal(false);

  file = signal<File | null>(null);
  fileName = signal('');
  fileBytes = signal(0);

  password = signal('');
  busy = signal(false);

  outBlob = signal<Blob | null>(null);
  outUrl = signal('');
  outName = signal('unlocked.pdf');

  toast = signal<Toast | null>(null);

  hasOutput = computed(() => !!this.outBlob());
  canExport = computed(() => !!this.file() && !this.busy());

  canShare = computed(() => {
    return typeof navigator !== 'undefined' && !!(navigator as any).share && !!this.outBlob();
  });

  // ✅ NEW: always load worker from /assets (prod safe on Vercel)
  private ensureWorker() {
    if (!isPlatformBrowser(this.platformId)) return;
    (pdfjsLib as any).GlobalWorkerOptions.workerSrc = '/assets/pdfjs/pdf.worker.min.mjs';
  }

  onPick(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0] || null;
    input.value = '';
    if (!f) return;

    this.resetAll(false);

    this.file.set(f);
    this.fileName.set(f.name);
    this.fileBytes.set(f.size);

    this.showToast('ok', 'PDF selected ✅');
  }

  clearPassword() {
    this.password.set('');
    this.showToast('ok', 'Password cleared');
  }

  resetAll(showToast = true) {
    this.file.set(null);
    this.fileName.set('');
    this.fileBytes.set(0);
    this.password.set('');
    this.clearOutput();
    this.toast.set(null);
    if (showToast) this.showToast('ok', 'Reset done');
  }

  private clearOutput() {
    const prev = this.outUrl();
    if (prev) URL.revokeObjectURL(prev);
    this.outBlob.set(null);
    this.outUrl.set('');
    this.outName.set('unlocked.pdf');
  }

  async unlockAndExport() {
    const f = this.file();
    if (!f) return this.showToast('bad', 'Please choose a PDF first.');
    const pwd = this.password().trim();
    if (!pwd) return this.showToast('bad', 'Please enter the PDF password.');

    this.busy.set(true);
    this.toast.set(null);

    try {
      const blob = await this.unlockPdfToBlob(f, pwd);

      this.clearOutput();
      this.outBlob.set(blob);

      const url = URL.createObjectURL(blob);
      this.outUrl.set(url);

      const base = (this.fileName() || 'document').replace(/\.pdf$/i, '');
      this.outName.set(`${base}-unlocked.pdf`);

      this.showToast('ok', 'Unlocked PDF ready ✅');
    } catch (e: any) {
      this.clearOutput();
      this.showToast('bad', e?.message || 'Failed to unlock PDF');
    } finally {
      this.busy.set(false);
    }
  }

  download() {
    const url = this.outUrl();
    if (!url) return this.showToast('bad', 'No output to download yet.');

    const a = document.createElement('a');
    a.href = url;
    a.download = this.outName();
    a.click();

    this.showToast('ok', 'Downloaded ✅');
  }

  async shareNative() {
    const blob = this.outBlob();
    if (!blob) return this.showToast('bad', 'Unlock first, then share.');
    if (!(navigator as any).share) return this.showToast('bad', 'Native share not supported.');

    try {
      const file = new File([blob], this.outName(), { type: 'application/pdf' });
      // @ts-ignore
      await navigator.share({
        title: 'Unlocked PDF',
        text: 'Unlocked PDF from SmartUtilities',
        files: [file],
      });
      this.showToast('ok', 'Shared ✅');
    } catch {
      // user cancel is okay
    }
  }

  // Browser limitation: can’t attach PDF directly to WhatsApp/email from web.
  shareEmail() {
    const url = this.outUrl();
    if (!url) return this.showToast('bad', 'Unlock first, then share.');

    const subject = encodeURIComponent('Unlocked PDF');
    const body = encodeURIComponent(
      `Hi,\n\nHere is the unlocked PDF.\n\nDownload link (same browser session):\n${url}\n\nRegards`
    );
    window.location.href = `mailto:?subject=${subject}&body=${body}`;
  }

  shareWhatsApp() {
    const url = this.outUrl();
    if (!url) return this.showToast('bad', 'Unlock first, then share.');

    const text = encodeURIComponent(`Unlocked PDF (download from your browser): ${url}`);
    window.open(`https://wa.me/?text=${text}`, '_blank');
  }

  fmtBytes(n: number) {
    if (!n) return '0 B';
    const u = ['B', 'KB', 'MB', 'GB'];
    let i = 0;
    let v = n;
    while (v >= 1024 && i < u.length - 1) {
      v /= 1024;
      i++;
    }
    return `${v.toFixed(i === 0 ? 0 : 2)} ${u[i]}`;
  }

  private showToast(kind: ToastKind, msg: string) {
    this.toast.set({ kind, msg });
    window.clearTimeout((this as any)._t);
    (this as any)._t = window.setTimeout(() => this.toast.set(null), 2600);
  }

  // ==========================================================
  // ✅ REAL UNLOCK ENGINE (pdf.js -> render -> pdf-lib)
  // ==========================================================
  private async unlockPdfToBlob(file: File, password: string): Promise<Blob> {
    // ✅ IMPORTANT: ensure worker is set before getDocument()
    this.ensureWorker();

    const bytes = new Uint8Array(await file.arrayBuffer());

    let pdf: any;
    try {
      const loadingTask = (pdfjsLib as any).getDocument({
        data: bytes,
        password,
      });

      pdf = await loadingTask.promise;
    } catch (err: any) {
      const msg = String(err?.message || err || '');

      // pdf.js common wrong password errors
      if (
        msg.toLowerCase().includes('password') ||
        msg.toLowerCase().includes('incorrect') ||
        msg.toLowerCase().includes('needs password')
      ) {
        throw new Error('Password not correct. Please re-check and try again.');
      }

      throw new Error('Unable to open PDF. This PDF may be corrupted or unsupported.');
    }

    const out = await PDFDocument.create();

    const pageCount = pdf.numPages || 0;
    if (!pageCount) throw new Error('No pages found in PDF.');

    for (let i = 1; i <= pageCount; i++) {
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale: 2.0 }); // good quality

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) throw new Error('Canvas not supported.');

      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));

      await page.render({ canvasContext: ctx, viewport }).promise;

      // ✅ MORE ROBUST than fetch(dataUrl) in prod/CSP cases:
      const pngBytes = await new Promise<ArrayBuffer>((resolve, reject) => {
        canvas.toBlob(
          async (b) => {
            if (!b) return reject(new Error('Failed to export page image.'));
            resolve(await b.arrayBuffer());
          },
          'image/png'
        );
      });

      const img = await out.embedPng(pngBytes);
      const outPage = out.addPage([viewport.width, viewport.height]);

      outPage.drawImage(img, {
        x: 0,
        y: 0,
        width: viewport.width,
        height: viewport.height,
      });

      // free memory
      canvas.width = 0;
      canvas.height = 0;
    }

    const outBytes = await out.save();
    return new Blob([outBytes], { type: 'application/pdf' });
  }
}
