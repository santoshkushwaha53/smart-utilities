import { CommonModule } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PDFDocument as EncryptPDFDocument } from 'pdf-lib-plus-encrypt';

type ToastKind = 'ok' | 'bad';
type Toast = { kind: ToastKind; msg: string };

@Component({
  standalone: true,
  selector: 'app-pdf-protect',
  imports: [CommonModule, RouterLink],
  templateUrl: './pdf-protect.page.html',
  styleUrls: ['./pdf-protect.page.scss'],
})
export class PdfProtectPage {
  helpOpen = signal(false);
  busy = signal(false);

  file = signal<File | null>(null);
  fileName = signal('');
  fileBytes = signal(0);

  password = signal('');

  outBlob = signal<Blob | null>(null);
  outName = signal('protected.pdf');
  outUrl = signal('');

  toast = signal<Toast | null>(null);

  processModalOpen = signal(false);
  processDone = signal(false);
  progressPct = signal(0);
  statusText = signal('');

  canExport = computed(() => !!this.file() && !!this.password().trim() && !this.busy());
  hasOutput = computed(() => !!this.outBlob() && !!this.outUrl());

  onPick(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0] || null;
    input.value = '';

    if (!f) return;

    if (f.type !== 'application/pdf' && !f.name.toLowerCase().endsWith('.pdf')) {
      this.showToast('bad', 'Please choose a valid PDF file.');
      return;
    }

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

    this.revokeOutUrl();
    this.outBlob.set(null);
    this.outUrl.set('');
    this.outName.set('protected.pdf');

    this.toast.set(null);
    this.busy.set(false);

    this.processModalOpen.set(false);
    this.processDone.set(false);
    this.progressPct.set(0);
    this.statusText.set('');

    if (showToast) {
      this.showToast('ok', 'Reset done');
    }
  }

  async protectAndExport() {
    if (!this.canExport()) return;

    const f = this.file();
    const pwd = this.password().trim();
    if (!f || !pwd) return;

    this.busy.set(true);
    this.toast.set(null);

    this.processModalOpen.set(true);
    this.processDone.set(false);
    this.progressPct.set(8);
    this.statusText.set('Reading PDF…');

    const startedAt = Date.now();
    const minModalMs = 2000;

    try {
      const srcBytes = await f.arrayBuffer();

      this.progressPct.set(28);
      this.statusText.set('Loading document…');

      const pdfDoc = await EncryptPDFDocument.load(srcBytes);

      this.progressPct.set(52);
      this.statusText.set('Applying password protection…');

      (pdfDoc as any).encrypt({
        userPassword: pwd,
        ownerPassword: pwd,
        permissions: {
          printing: 'highResolution',
          modifying: false,
          copying: false,
          annotating: false,
          fillingForms: true,
          contentAccessibility: true,
          documentAssembly: false,
        },
      });

      this.progressPct.set(84);
      this.statusText.set('Finalizing protected PDF…');

      const outBytes = await pdfDoc.save({ useObjectStreams: false });
      const blob = new Blob([outBytes], { type: 'application/pdf' });

      this.revokeOutUrl();
      const url = URL.createObjectURL(blob);

      this.outBlob.set(blob);
      this.outUrl.set(url);
      this.outName.set(this.buildOutName(f.name));

      this.progressPct.set(100);
      this.statusText.set('Done');

      const elapsed = Date.now() - startedAt;
      if (elapsed < minModalMs) {
        await this.sleep(minModalMs - elapsed);
      }

      this.processDone.set(true);
      this.showToast('ok', 'Protected PDF ready ✅');
    } catch (e: any) {
      console.error('protect error raw =', e);

      const elapsed = Date.now() - startedAt;
      if (elapsed < minModalMs) {
        await this.sleep(minModalMs - elapsed);
      }

      this.processModalOpen.set(false);
      this.processDone.set(false);
      this.progressPct.set(0);
      this.statusText.set('');

      this.showToast('bad', e?.message || 'Failed to protect PDF.');
    } finally {
      this.busy.set(false);
    }
  }

  download() {
    const url = this.outUrl();
    const name = this.outName();
    if (!url) return;

    const a = document.createElement('a');
    a.href = url;
    a.download = name;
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

  private buildOutName(original: string) {
    const base = original.replace(/\.pdf$/i, '') || 'protected';
    return `${base}-protected.pdf`;
  }

  private showToast(kind: ToastKind, msg: string) {
    this.toast.set({ kind, msg });
    window.clearTimeout((this as any)._t);
    (this as any)._t = window.setTimeout(() => this.toast.set(null), 2600);
  }

  private revokeOutUrl() {
    const u = this.outUrl();
    if (u) URL.revokeObjectURL(u);
  }

  private sleep(ms: number) {
    return new Promise<void>((resolve) => window.setTimeout(resolve, ms));
  }
}