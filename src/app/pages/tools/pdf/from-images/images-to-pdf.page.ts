/// <reference lib="dom" />

import { CommonModule } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PDFDocument } from 'pdf-lib';

type ToastKind = 'ok' | 'warn' | 'bad';
type Toast = { kind: ToastKind; msg: string };

type PageSize = 'a4' | 'letter' | 'auto';
type FitMode = 'contain' | 'cover';

type ImgItem = {
  file: File;
  name: string;
  size: number;
};

@Component({
  standalone: true,
  selector: 'app-images-to-pdf',
  imports: [CommonModule, RouterLink],
  templateUrl: './images-to-pdf.page.html',
  styleUrls: ['./images-to-pdf.page.scss'],
})
export class ImagesToPdfPage {
  helpOpen = signal(false);
  busy = signal(false);

  items = signal<ImgItem[]>([]);
  toast = signal<Toast | null>(null);

  // options
  pageSize = signal<PageSize>('a4');
  fit = signal<FitMode>('contain');
  margin = signal<number>(12); // points

  // progress
  done = signal(0);
  total = signal(0);

  // output
  outBlob = signal<Blob | null>(null);
  outUrl = signal('');
  outName = signal('images.pdf');

  count = computed(() => this.items().length);
  totalBytes = computed(() => this.items().reduce((a, b) => a + (b.size || 0), 0));

  hasOutput = computed(() => !!this.outBlob() && !!this.outUrl());
  canConvert = computed(() => this.count() > 0 && !this.busy());

  progressPct = computed(() => {
    const t = this.total();
    return t ? Math.round((this.done() / t) * 100) : 0;
  });

  // -------------------------
  // Pick
  // -------------------------
  onPick(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const files = Array.from(input.files || []);
    input.value = '';
    if (!files.length) return;

    // Keep only images
    const imgs = files.filter((f) => f.type.startsWith('image/'));
    if (!imgs.length) return this.showToast('bad', 'Please choose image files only.');

    this.clearOutputOnly();
    this.done.set(0);
    this.total.set(0);

    const next = imgs.map((f) => ({ file: f, name: f.name, size: f.size }));
    this.items.set(next);

    // nice default name
    this.outName.set(`images-${new Date().toISOString().slice(0, 10)}.pdf`);
    this.showToast('ok', `${next.length} image(s) selected ✅`);
  }

  remove(idx: number) {
    const arr = [...this.items()];
    arr.splice(idx, 1);
    this.items.set(arr);
    if (!arr.length) this.clearOutputOnly();
  }

  move(idx: number, delta: number) {
    const arr = [...this.items()];
    const j = idx + delta;
    if (j < 0 || j >= arr.length) return;
    const tmp = arr[idx];
    arr[idx] = arr[j];
    arr[j] = tmp;
    this.items.set(arr);
  }

  resetAll() {
    this.items.set([]);
    this.pageSize.set('a4');
    this.fit.set('contain');
    this.margin.set(12);

    this.done.set(0);
    this.total.set(0);

    this.clearOutputOnly();
    this.outName.set('images.pdf');
    this.toast.set(null);
    this.busy.set(false);
  }

  clearOutputOnly() {
    const u = this.outUrl();
    if (u) URL.revokeObjectURL(u);
    this.outBlob.set(null);
    this.outUrl.set('');
  }

  // -------------------------
  // Convert
  // -------------------------
  async convert() {
    if (!this.canConvert()) return;

    this.busy.set(true);
    this.toast.set(null);
    this.clearOutputOnly();
    this.done.set(0);

    try {
      const doc = await PDFDocument.create();

      const arr = this.items();
      this.total.set(arr.length);

      for (let i = 0; i < arr.length; i++) {
        const it = arr[i];
        const bytes = new Uint8Array(await it.file.arrayBuffer());

        // embed based on type
        const isPng = it.file.type === 'image/png' || it.name.toLowerCase().endsWith('.png');
        const img = isPng ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);

        const imgW = img.width;
        const imgH = img.height;

        const pageConf = this.getPageSizePoints(this.pageSize(), imgW, imgH);
        const m = Math.max(0, this.margin());

        const page = doc.addPage([pageConf.w, pageConf.h]);

        // available space after margin
        const boxW = Math.max(1, pageConf.w - m * 2);
        const boxH = Math.max(1, pageConf.h - m * 2);

        // scale for contain/cover
        const scaleContain = Math.min(boxW / imgW, boxH / imgH);
        const scaleCover = Math.max(boxW / imgW, boxH / imgH);
        const s = this.fit() === 'cover' ? scaleCover : scaleContain;

        const drawW = imgW * s;
        const drawH = imgH * s;

        // center within box
        const x = m + (boxW - drawW) / 2;
        const y = m + (boxH - drawH) / 2;

        page.drawImage(img, { x, y, width: drawW, height: drawH });

        this.done.set(i + 1);
      }

      const outBytes = await doc.save();
      const blob = new Blob([outBytes], { type: 'application/pdf' });

      const url = URL.createObjectURL(blob);
      this.outBlob.set(blob);
      this.outUrl.set(url);

      this.showToast('ok', 'PDF ready ✅');
    } catch (e: any) {
      this.showToast('bad', e?.message || 'Failed to create PDF.');
    } finally {
      this.busy.set(false);
    }
  }

  download() {
    const url = this.outUrl();
    if (!url) return this.showToast('bad', 'No output yet.');

    const a = document.createElement('a');
    a.href = url;
    a.download = this.outName();
    a.click();

    this.showToast('ok', 'Downloaded ✅');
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

  private getPageSizePoints(size: PageSize, imgW: number, imgH: number) {
    // pdf-lib uses "points". We'll use standard sizes in points.
    // A4: 595 x 842, Letter: 612 x 792
    if (size === 'a4') return { w: 595, h: 842 };
    if (size === 'letter') return { w: 612, h: 792 };

    // auto: match image size (best quality, no resampling surprises)
    // Use embedded image dimensions directly as page size.
    return { w: imgW, h: imgH };
  }

  private showToast(kind: ToastKind, msg: string) {
    this.toast.set({ kind, msg });
    window.clearTimeout((this as any)._t);
    (this as any)._t = window.setTimeout(() => this.toast.set(null), 2600);
  }
}
