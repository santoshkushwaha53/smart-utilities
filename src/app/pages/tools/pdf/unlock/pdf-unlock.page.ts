import { CommonModule } from '@angular/common';
import { Component, signal, computed } from '@angular/core';
import { RouterLink } from '@angular/router';

import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { PDFDocument } from 'pdf-lib';

type ToastKind = 'ok' | 'bad';
type Toast = { kind: ToastKind; msg: string };

// Use bundled worker path like the working rotate page
(pdfjsLib as any).GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/legacy/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './pdf-unlock.page.html',
  styleUrls: ['./pdf-unlock.page.scss'],
})
export class PdfUnlockPage {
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

  processModalOpen = signal(false);
  processDone = signal(false);
  progressPct = signal(0);
  statusText = signal('');

  hasOutput = computed(() => !!this.outBlob());
  canExport = computed(() => !!this.file() && !!this.password().trim() && !this.busy());

  canShare = computed(() => {
    return typeof navigator !== 'undefined' && !!(navigator as any).share && !!this.outBlob();
  });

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

    this.processModalOpen.set(false);
    this.processDone.set(false);
    this.progressPct.set(0);
    this.statusText.set('');

    this.toast.set(null);

    if (showToast) {
      this.showToast('ok', 'Reset done');
    }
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
    if (!f) {
      this.showToast('bad', 'Please choose a PDF first.');
      return;
    }

    const pwd = this.password().trim();
    if (!pwd) {
      this.showToast('bad', 'Please enter the PDF password.');
      return;
    }

    this.busy.set(true);
    this.toast.set(null);

    this.processModalOpen.set(true);
    this.processDone.set(false);
    this.progressPct.set(8);
    this.statusText.set('Opening protected PDF…');

    const startedAt = Date.now();
    const minModalMs = 2000;

    try {
      const blob = await this.unlockPdfToBlob(f, pwd);

      this.progressPct.set(96);
      this.statusText.set('Preparing unlocked PDF…');

      this.clearOutput();

      const url = URL.createObjectURL(blob);
      const base = (this.fileName() || 'document').replace(/\.pdf$/i, '');

      this.outBlob.set(blob);
      this.outUrl.set(url);
      this.outName.set(`${base}-unlocked.pdf`);

      this.progressPct.set(100);
      this.statusText.set('Done');

      const elapsed = Date.now() - startedAt;
      if (elapsed < minModalMs) {
        await this.sleep(minModalMs - elapsed);
      }

      this.processDone.set(true);
      this.showToast('ok', 'Unlocked PDF ready ✅');
    } catch (e: any) {
      console.error('unlock error raw =', e);

      this.clearOutput();

      const elapsed = Date.now() - startedAt;
      if (elapsed < minModalMs) {
        await this.sleep(minModalMs - elapsed);
      }

      this.processModalOpen.set(false);
      this.processDone.set(false);
      this.progressPct.set(0);
      this.statusText.set('');

      this.showToast('bad', e?.message || 'Failed to unlock PDF');
    } finally {
      this.busy.set(false);
    }
  }

  download() {
    const url = this.outUrl();
    if (!url) {
      this.showToast('bad', 'No output to download yet.');
      return;
    }

    const a = document.createElement('a');
    a.href = url;
    a.download = this.outName();
    document.body.appendChild(a);
    a.click();
    a.remove();

    this.showToast('ok', 'Downloaded ✅');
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
    if (!blob) {
      this.showToast('bad', 'Unlock first, then share.');
      return;
    }

    if (!(navigator as any).share) {
      this.showToast('bad', 'Native share not supported.');
      return;
    }

    try {
      const file = new File([blob], this.outName(), { type: 'application/pdf' });
      await (navigator as any).share({
        title: 'Unlocked PDF',
        text: 'Unlocked PDF from SmartUtilities',
        files: [file],
      });
      this.showToast('ok', 'Shared ✅');
    } catch {
      // user cancelled
    }
  }

  shareEmail() {
    const url = this.outUrl();
    if (!url) {
      this.showToast('bad', 'Unlock first, then share.');
      return;
    }

    const subject = encodeURIComponent('Unlocked PDF');
    const body = encodeURIComponent(
      `Hi,\n\nHere is the unlocked PDF.\n\nDownload link (same browser session):\n${url}\n\nRegards`
    );
    window.location.href = `mailto:?subject=${subject}&body=${body}`;
  }

  shareWhatsApp() {
    const url = this.outUrl();
    if (!url) {
      this.showToast('bad', 'Unlock first, then share.');
      return;
    }

    const text = encodeURIComponent(`Unlocked PDF (download from your browser): ${url}`);
    window.open(`https://wa.me/?text=${text}`, '_blank', 'noopener,noreferrer');
  }

  fmtBytes(n: number) {
    if (!n) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    let value = n;
    let idx = 0;

    while (value >= 1024 && idx < units.length - 1) {
      value /= 1024;
      idx++;
    }

    return `${value.toFixed(idx === 0 ? 0 : 2)} ${units[idx]}`;
  }

  private showToast(kind: ToastKind, msg: string) {
    this.toast.set({ kind, msg });
    window.clearTimeout((this as any)._t);
    (this as any)._t = window.setTimeout(() => this.toast.set(null), 2600);
  }

  private sleep(ms: number) {
    return new Promise<void>((resolve) => window.setTimeout(resolve, ms));
  }

  private async unlockPdfToBlob(file: File, password: string): Promise<Blob> {
    const bytes = new Uint8Array(await file.arrayBuffer());

    let pdf: any;

    try {
      const loadingTask = (pdfjsLib as any).getDocument({
        data: bytes,
        password,
      });

      this.progressPct.set(22);
      this.statusText.set('Validating password…');

      pdf = await loadingTask.promise;
    } catch (err: any) {
      console.error('pdf open error =', err);

      const msg = String(err?.message || err || '').toLowerCase();
      const name = String(err?.name || '');

      if (
        name.includes('Password') ||
        msg.includes('password') ||
        msg.includes('incorrect') ||
        msg.includes('needs password')
      ) {
        throw new Error('Password not correct. Please re-check and try again.');
      }

      throw new Error('Unable to open PDF. This PDF may be corrupted or unsupported.');
    }

    const out = await PDFDocument.create();
    const pageCount = pdf.numPages || 0;

    if (!pageCount) {
      throw new Error('No pages found in PDF.');
    }

    for (let i = 1; i <= pageCount; i++) {
      this.progressPct.set(Math.min(90, 26 + Math.round((i / pageCount) * 58)));
      this.statusText.set(`Rendering page ${i} of ${pageCount}…`);

      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale: 2.0 });

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { alpha: false });

      if (!ctx) {
        throw new Error('Canvas not supported in this browser.');
      }

      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));

      await page.render({
        canvasContext: ctx,
        viewport,
      }).promise;

      const pngBytes = await new Promise<ArrayBuffer>((resolve, reject) => {
        canvas.toBlob(
          async (blob) => {
            if (!blob) {
              reject(new Error('Failed to export page image.'));
              return;
            }
            resolve(await blob.arrayBuffer());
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

      canvas.width = 0;
      canvas.height = 0;
    }

    this.progressPct.set(94);
    this.statusText.set('Finalizing export…');

    const outBytes = await out.save();
    return new Blob([outBytes], { type: 'application/pdf' });
  }
}