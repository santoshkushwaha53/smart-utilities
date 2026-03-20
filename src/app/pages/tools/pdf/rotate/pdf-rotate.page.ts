import { CommonModule } from '@angular/common';
import { Component, signal, computed, ViewChild, ElementRef } from '@angular/core';
import { RouterLink } from '@angular/router';

import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { PDFDocument, degrees } from 'pdf-lib';

type ToastKind = 'ok' | 'bad';
type Toast = { kind: ToastKind; msg: string };

// pdfjs worker
(pdfjsLib as any).GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/legacy/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './pdf-rotate.page.html',
  styleUrls: ['./pdf-rotate.page.scss'],
})
export class PdfRotatePage {
  helpOpen = signal(false);
  busy = signal(false);

  private pdfJsDoc: any = null;
  private pickedBytes: Uint8Array | null = null;
  private previewPageNo = 1;

  @ViewChild('previewFrame', { static: false }) previewFrame?: ElementRef<HTMLDivElement>;
  @ViewChild('previewCanvas', { static: false }) previewCanvas?: ElementRef<HTMLCanvasElement>;

  file = signal<File | null>(null);
  fileName = signal('');
  fileBytes = signal<number>(0);

  angle = signal<90 | 180 | 270>(90);
  applyTo = signal<'all' | 'range'>('all');
  rangeFrom = signal<number>(1);
  rangeTo = signal<number>(1);

  pageCount = signal<number>(0);
  previewReady = signal(false);

  outBlob = signal<Blob | null>(null);
  outUrl = signal<string>('');
  outName = signal<string>('');

  toast = signal<Toast | null>(null);
  private toastTimer: any = null;

  processModalOpen = signal(false);
  processDone = signal(false);
  progressPct = signal(0);
  statusText = signal('');

  canRotate = computed(() => {
    if (!this.file() || this.busy()) return false;
    if (this.applyTo() === 'all') return true;

    const pc = this.pageCount();
    const a = this.rangeFrom();
    const b = this.rangeTo();

    if (!pc) return false;
    if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
    if (a < 1 || b < 1) return false;
    if (a > pc || b > pc) return false;
    if (a > b) return false;

    return true;
  });

  hasOutput = computed(() => !!this.outBlob());

  canShare = computed(() => {
    const blob = this.outBlob();
    if (!blob) return false;
    return typeof navigator !== 'undefined' && !!(navigator as any).share;
  });

  onPick(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0] || null;

    this.resetOutputOnly();
    this.previewReady.set(false);

    if (!f) return;

    if (!/\.pdf$/i.test(f.name) && f.type !== 'application/pdf') {
      this.showToast('bad', 'Please choose a PDF file.');
      return;
    }

    this.file.set(f);
    this.fileName.set(f.name);
    this.fileBytes.set(f.size);

    requestAnimationFrame(() => {
      this.loadMetaAndPreview().catch(() => {
        this.showToast('bad', 'Could not read this PDF. Try another file.');
      });
    });

    input.value = '';
  }

  private async loadMetaAndPreview() {
    const f = this.file();
    if (!f) return;

    const buf = await f.arrayBuffer();
    this.pickedBytes = new Uint8Array(buf);

    const loadingTask = (pdfjsLib as any).getDocument({
      data: this.pickedBytes,
    });

    this.pdfJsDoc = await loadingTask.promise;

    const pc = this.pdfJsDoc.numPages || 0;
    this.pageCount.set(pc);

    this.rangeFrom.set(1);
    this.rangeTo.set(pc || 1);

    if (pc > 0) {
      this.previewPageNo = 1;

      requestAnimationFrame(async () => {
        await this.renderPreview(this.previewPageNo, this.angle());
        this.previewReady.set(true);
      });
    }
  }

  private async renderPreview(pageNo: number, rotationDeg: number) {
    const canvas = this.previewCanvas?.nativeElement;
    const frame = this.previewFrame?.nativeElement;
    if (!canvas || !frame || !this.pdfJsDoc) return;

    const page = await this.pdfJsDoc.getPage(pageNo);

    const viewport1 = page.getViewport({ scale: 1, rotation: rotationDeg });
    const frameWidth = Math.max(240, frame.clientWidth - 28);
    const scale = frameWidth / viewport1.width;
    const viewport = page.getViewport({ scale, rotation: rotationDeg });

    const dpr = window.devicePixelRatio || 1;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = Math.floor(viewport.width * dpr);
    canvas.height = Math.floor(viewport.height * dpr);

    canvas.style.width = `${Math.floor(viewport.width)}px`;
    canvas.style.height = `${Math.floor(viewport.height)}px`;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvasContext: ctx, viewport }).promise;
  }

  onAngleChange(ev: Event) {
    const v = Number((ev.target as HTMLSelectElement).value);
    const next = v === 90 || v === 180 || v === 270 ? (v as 90 | 180 | 270) : 90;
    this.angle.set(next);
    this.refreshPreview();
  }

  onApplyToChange(ev: Event) {
    const v = (ev.target as HTMLSelectElement).value;
    this.applyTo.set(v === 'range' ? 'range' : 'all');
  }

  rotateLeft() {
    const cur = this.angle();
    const next = cur === 90 ? 270 : ((cur - 90) as 90 | 180 | 270);
    this.angle.set(next);
    this.refreshPreview();
  }

  rotateRight() {
    const cur = this.angle();
    const next = cur === 270 ? 90 : ((cur + 90) as 90 | 180 | 270);
    this.angle.set(next);
    this.refreshPreview();
  }

  private refreshPreview() {
    if (!this.pdfJsDoc) return;

    this.previewReady.set(false);
    requestAnimationFrame(async () => {
      await this.renderPreview(this.previewPageNo, this.angle());
      this.previewReady.set(true);
    });
  }

  async rotateAndExport() {
  const f = this.file();
  if (!f) return;

  if (!this.canRotate()) {
    this.showToast('bad', 'Please check your range settings.');
    return;
  }

  this.busy.set(true);
  this.resetOutputOnly();

  this.processModalOpen.set(true);
  this.processDone.set(false);
  this.progressPct.set(8);
  this.statusText.set('Reading PDF…');

  const startedAt = Date.now();
  const minModalMs = 2000; // ✅ keep loader at least 2 sec

  try {
    const srcBytes = await f.arrayBuffer();

    this.progressPct.set(28);
    this.statusText.set('Preparing pages…');

    const pdfDoc = await PDFDocument.load(srcBytes, { ignoreEncryption: true });
    const pages = pdfDoc.getPages();
    const pc = pages.length;
    this.pageCount.set(pc);

    const delta = this.angle();
    const mode = this.applyTo();

    let startIdx = 0;
    let endIdx = pc - 1;

    if (mode === 'range') {
      startIdx = Math.max(0, this.rangeFrom() - 1);
      endIdx = Math.min(pc - 1, this.rangeTo() - 1);
    }

    const total = Math.max(1, endIdx - startIdx + 1);

    for (let i = startIdx; i <= endIdx; i++) {
      const p = pages[i];
      const current = (p.getRotation()?.angle || 0) % 360;
      const next = (current + delta) % 360;
      p.setRotation(degrees(next));

      const completed = i - startIdx + 1;
      const pct = 28 + Math.round((completed / total) * 54);
      this.progressPct.set(Math.min(88, pct));
      this.statusText.set(`Rotating page ${i + 1} of ${pc}…`);
    }

    this.progressPct.set(94);
    this.statusText.set('Finalizing rotated PDF…');

    const outBytes = await pdfDoc.save({ updateFieldAppearances: false });
    const blob = new Blob([outBytes], { type: 'application/pdf' });

    const name = this.buildOutName(f.name, delta, mode === 'range');
    const url = URL.createObjectURL(blob);

    this.outBlob.set(blob);
    this.outUrl.set(url);
    this.outName.set(name);

    this.progressPct.set(100);
    this.statusText.set('Done');

    // ✅ force at least 2 sec delay
    const elapsed = Date.now() - startedAt;
    if (elapsed < minModalMs) {
      await this.sleep(minModalMs - elapsed);
    }

    this.processDone.set(true);
    this.showToast('ok', 'Rotation complete. Ready to download.');
  } catch (e) {
    console.error(e);

    const elapsed = Date.now() - startedAt;
    if (elapsed < minModalMs) {
      await this.sleep(minModalMs - elapsed);
    }

    this.processModalOpen.set(false);
    this.processDone.set(false);
    this.statusText.set('');
    this.showToast('bad', 'Rotate failed. This PDF might be damaged or protected.');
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
    a.download = name || 'rotated.pdf';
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
    const name = this.outName();
    if (!blob) return;

    try {
      const file = new File([blob], name || 'rotated.pdf', { type: 'application/pdf' });
      const nav: any = navigator as any;

      if (nav.canShare && !nav.canShare({ files: [file] })) {
        this.showToast('bad', 'Sharing not supported on this device/browser.');
        return;
      }

      await nav.share({
        title: 'Rotated PDF',
        text: 'Rotated locally in browser (no uploads).',
        files: [file],
      });

      this.showToast('ok', 'Share opened ✅');
    } catch {
      this.showToast('bad', 'Share cancelled or not supported on this device.');
    }
  }

  shareEmail() {
    const subject = encodeURIComponent('Rotated PDF (SmartUtilities)');
    const body = encodeURIComponent(
      `Hi,\n\nI rotated this PDF using SmartUtilities.\n\nPlease find the rotated PDF attached.\n\nThanks`
    );

    window.location.href = `mailto:?subject=${subject}&body=${body}`;
    this.showToast('ok', 'Email app opened (attach the downloaded PDF).');
  }

  shareWhatsApp() {
    const text = encodeURIComponent(
      `Rotated PDF is ready. Download it from your browser and attach in WhatsApp.\n\nSmartUtilities`
    );

    window.open(`https://wa.me/?text=${text}`, '_blank', 'noopener,noreferrer');
    this.showToast('ok', 'WhatsApp opened (attach the downloaded PDF).');
  }

  resetOutputOnly() {
    const old = this.outUrl();
    if (old) URL.revokeObjectURL(old);

    this.outBlob.set(null);
    this.outUrl.set('');
    this.outName.set('');
    this.processDone.set(false);
    this.progressPct.set(0);
    this.statusText.set('');
  }

  resetAll() {
    this.resetOutputOnly();

    this.file.set(null);
    this.fileName.set('');
    this.fileBytes.set(0);
    this.pageCount.set(0);
    this.previewReady.set(false);

    this.angle.set(90);
    this.applyTo.set('all');
    this.rangeFrom.set(1);
    this.rangeTo.set(1);

    this.processModalOpen.set(false);
  }

  fmtBytes(n: number) {
    if (!n) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    let v = n;
    let i = 0;
    while (v >= 1024 && i < units.length - 1) {
      v = v / 1024;
      i++;
    }
    return `${v.toFixed(i === 0 ? 0 : 2)} ${units[i]}`;
  }

  private buildOutName(original: string, delta: number, isRange: boolean) {
    const base = original.replace(/\.pdf$/i, '');
    const suffix = isRange ? `rotated-${delta}-range` : `rotated-${delta}`;
    return `${base}-${suffix}.pdf`;
  }

  private sleep(ms: number) {
    return new Promise<void>((resolve) => window.setTimeout(resolve, ms));
  }

  private showToast(kind: ToastKind, msg: string) {
    this.toast.set({ kind, msg });
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.set(null), 2600);
  }
}