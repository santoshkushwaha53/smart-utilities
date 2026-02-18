import { CommonModule } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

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

  // output
  outBlob = signal<Blob | null>(null);
  outName = signal('protected.pdf');
  outUrl = signal('');

  toast = signal<Toast | null>(null);

  canExport = computed(() => !!this.file() && !!this.password() && !this.busy());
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

    this.resetAll();
    this.file.set(f);
    this.fileName.set(f.name);
    this.fileBytes.set(f.size);
  }

  clearPassword() {
    this.password.set('');
  }

  resetAll() {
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
  }

  async protectAndExport() {
    if (!this.canExport()) return;

    this.busy.set(true);
    this.toast.set(null);

    try {
      // ✅ Placeholder: until you plug real protect engine (pdf-lib encryption / backend)
      // For now, just return the same file so UI flow is tested.
      const f = this.file();
      if (!f) throw new Error('No file selected');

      const blob = new Blob([await f.arrayBuffer()], { type: 'application/pdf' });

      this.revokeOutUrl();
      const url = URL.createObjectURL(blob);

      this.outBlob.set(blob);
      this.outUrl.set(url);
      this.outName.set(this.buildOutName(f.name));

      this.showToast('ok', 'Export ready ✅');
    } catch (e: any) {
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
    a.click();
  }

  fmtBytes(n: number) {
    if (!n) return '0 B';
    const u = ['B', 'KB', 'MB', 'GB'];
    let i = 0;
    let v = n;
    while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
    return `${v.toFixed(i === 0 ? 0 : 2)} ${u[i]}`;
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
}
