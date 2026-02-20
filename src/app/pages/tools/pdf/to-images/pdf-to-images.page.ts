// =========================================================
// FILE: src/app/pages/tools/file-conversion/pdf/to-images/pdf-to-images.page.ts
// FULL REPLACE — Multi upload + Mobile single flow + Desktop ZIP/PDF
// =========================================================
/// <reference lib="dom" />

import { CommonModule } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import JSZip from 'jszip';

type ToastKind = 'ok' | 'warn' | 'bad';
type Toast = { kind: ToastKind; msg: string };

type ImgFormat = 'png' | 'jpg';
type ItemState = 'ready' | 'processing' | 'done' | 'error';

type PdfItem = {
  id: string;
  file: File;
  name: string;
  bytes: number;

  pages: number | null;

  state: ItemState;
  error?: string;

  done: number;
  total: number;
  progressPct: number;

  outZipBlob?: Blob;
  outZipUrl?: string;
  outZipName?: string;

  outPdfBlob?: Blob;
  outPdfUrl?: string;
  outPdfName?: string;
};

const uid = () => Math.random().toString(16).slice(2) + Date.now().toString(16);

@Component({
  standalone: true,
  selector: 'app-pdf-to-images',
  imports: [CommonModule, RouterLink],
  templateUrl: './pdf-to-images.page.html',
  styleUrls: ['./pdf-to-images.page.scss'],
})
export class PdfToImagesPage {
  // options
  format = signal<ImgFormat>('png');
  scale = signal<number>(2);
  jpgQuality = signal<number>(0.9);

  toast = signal<Toast | null>(null);

  // device
  isMobile = signal(false);
  maxFiles = signal(10);
  maxPerFileMB = signal(100);

  // items
  items = signal<PdfItem[]>([]);

  // mobile state
  mobileDone = signal(false);
  mobileStatus = signal('Preparing…');

  // overall progress (Convert All)
  doneAll = signal(0);
  totalAll = signal(0);

  progressAllPct = computed(() => {
    const t = this.totalAll();
    return t ? Math.round((this.doneAll() / t) * 100) : 0;
  });

  busyAll = computed(() => this.items().some(i => i.state === 'processing'));
  canConvertAll = computed(() => this.items().length > 0 && !this.busyAll());

  // share support
 canShareMobile = computed(() => {
  return this.isMobile() && !!(navigator as any).share && !!this.mobileDownloadUrl();
});

  // pdf.js
  private _pdfjsLoaded: any | null = null;

  constructor() {
    this.detectDeviceLimits();
  }

  private detectDeviceLimits() {
    const m = window.matchMedia?.('(max-width: 820px)')?.matches ?? false;
    this.isMobile.set(!!m);

    this.maxFiles.set(10);
    this.maxPerFileMB.set(m ? 30 : 100);

    // mobile-safe defaults
    if (m) {
      this.scale.set(1.5);
      this.format.set('jpg');
      this.jpgQuality.set(0.85);
    }
  }

  // -------------------------
  // Pick multiple
  // -------------------------
  // -------------------------
// Pick multiple (APPEND, don’t replace)
// -------------------------
async onPickMulti(ev: Event) {
  const input = ev.target as HTMLInputElement;
  const list = Array.from(input.files || []);
  input.value = '';
  if (!list.length) return;

  // re-detect each time (orientation/responsive changes)
  this.detectDeviceLimits();

  // filter PDFs only
  const pdfs = list.filter(
    (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
  );

  if (!pdfs.length) {
    this.showToast('bad', 'Please choose valid PDF files.');
    return;
  }

  const maxN = this.maxFiles();
  const maxBytes = this.maxPerFileMB() * 1024 * 1024;

  // current items (keep)
  const existing = this.items();

  // avoid duplicates by name+size (simple safe check)
  const seen = new Set(existing.map((x) => `${x.name}::${x.bytes}`));

  const ok: File[] = [];
  const rejected: string[] = [];
  const dup: string[] = [];

  for (const f of pdfs) {
    const key = `${f.name}::${f.size}`;
    if (seen.has(key)) {
      dup.push(f.name);
      continue;
    }
    if (f.size > maxBytes) {
      rejected.push(f.name);
      continue;
    }
    ok.push(f);
  }

  if (!ok.length) {
    if (rejected.length) this.showToast('bad', `All files exceed ${this.maxPerFileMB()} MB limit.`);
    else this.showToast('warn', 'No new files added.');
    return;
  }

  // cap total to maxFiles
  const spaceLeft = Math.max(0, maxN - existing.length);
  const addNow = ok.slice(0, spaceLeft);

  if (existing.length >= maxN) {
    this.showToast('warn', `You already selected ${maxN} files (limit).`);
    return;
  }

  if (ok.length > spaceLeft) {
    this.showToast('warn', `Only added ${spaceLeft} file(s) (limit ${maxN}).`);
  }

  if (rejected.length) {
    this.showToast('warn', `Skipped ${rejected.length} file(s) over size limit.`);
  }
  if (dup.length) {
    this.showToast('warn', `Skipped ${dup.length} duplicate file(s).`);
  }

  const newItems: PdfItem[] = addNow.map((f) => ({
    id: uid(),
    file: f,
    name: f.name,
    bytes: f.size,
    pages: null,
    state: 'ready',
    done: 0,
    total: 0,
    progressPct: 0,
  }));

  // ✅ APPEND (do not reset/replace)
  this.items.set([...existing, ...newItems]);

  // best-effort page count only for the new items
  try {
    const { pdfjs } = await this.loadPdfJs();
    for (const it of newItems) {
      try {
        const doc = await pdfjs.getDocument({ data: await it.file.arrayBuffer() }).promise;
        this.patchItem(it.id, { pages: doc.numPages });
      } catch {
        this.patchItem(it.id, { pages: null });
      }
      await this.sleep(0);
    }
    this.showToast('ok', `Added ✅ (${newItems.length} file(s))`);
  } catch {
    this.showToast('warn', 'Files added. Page count unavailable (still can convert).');
  }
}
// ✅ Mobile settings modal
settingsOpen = signal(false);

// draft (apply only when user clicks Apply)
draftFormat = signal<ImgFormat>('jpg');
draftScale = signal<number>(1.5);
draftJpgQuality = signal<number>(0.85);

openSettings() {
  this.draftFormat.set(this.format());
  this.draftScale.set(this.scale());
  this.draftJpgQuality.set(this.jpgQuality());
  this.settingsOpen.set(true);
}

closeSettings() {
  this.settingsOpen.set(false);
}

applySettings() {
  this.format.set(this.draftFormat());
  this.scale.set(this.draftScale());
  this.jpgQuality.set(this.draftJpgQuality());
  this.settingsOpen.set(false);
  this.showToast('ok', 'Settings applied ✅');
}
  // -------------------------
  // Convert All (desktop)
  // -------------------------
  async convertAll() {
    if (!this.canConvertAll()) return;

    this.mobileDone.set(false);
    this.doneAll.set(0);
    this.totalAll.set(this.items().length);

    for (const it of this.items()) {
      if (it.state === 'ready' || it.state === 'error') {
        await this.convertOne(it.id);
      }
      this.doneAll.set(this.doneAll() + 1);
      await this.sleep(0);
    }
  }

  // -------------------------
  // Convert All (mobile) - min 1s feedback + top progress
  // -------------------------
  async convertAllMobile() {
    if (!this.canConvertAll()) return;

    const start = performance.now();
    this.mobileDone.set(false);
    this.mobileStatus.set('Loading…');

    await this.convertAll();

    const took = performance.now() - start;
    if (took < 1000) await this.sleep(1000 - took);

    this.mobileStatus.set('Ready ✅');
    this.mobileDone.set(true);
  }

  // -------------------------
  // Convert one
  // -------------------------
  async convertOne(id: string) {
  const it = this.items().find(x => x.id === id);
  if (!it) return;

  const startedAt = performance.now();

  this.patchItem(id, {
    state: 'processing',
    error: undefined,
    done: 0,
    total: 0,
    progressPct: 0,
  });

  this.revokeItemUrls(id);

  try {
    const { pdfjs } = await this.loadPdfJs();

    const buf = await it.file.arrayBuffer();
    const pdf = await pdfjs.getDocument({ data: buf }).promise;

    const totalPages = pdf.numPages;
    this.patchItem(id, { total: totalPages });

    const fmt = this.format();
    const scale = this.clamp(this.scale(), 1, 3);
    const quality = this.clamp(this.jpgQuality(), 0.6, 1);

    const zip = new JSZip();

    for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { alpha: fmt === 'png' });
      if (!ctx) throw new Error('Canvas not supported in this browser.');

      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);

      if (fmt === 'jpg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }

      await page.render({ canvasContext: ctx as any, viewport }).promise;

      const blob = await this.canvasToBlob(canvas, fmt, quality);
      const ext = fmt === 'png' ? 'png' : 'jpg';
      const name = `${this.baseName(it.name)}-page-${String(pageNum).padStart(3, '0')}.${ext}`;
      zip.file(name, blob);

      const pct = Math.round((pageNum / totalPages) * 100);
      this.patchItem(id, { done: pageNum, progressPct: pct });

      canvas.width = 0;
      canvas.height = 0;

      await this.sleep(0);
    }

    // ✅ generate ZIP (images)
    const zipBlob = await zip.generateAsync({
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: { level: this.isMobile() ? 4 : 6 }, // mobile lighter
    });

    const zipName = `${this.baseName(it.name)}-images-${fmt}.zip`;
    const zipUrl = URL.createObjectURL(zipBlob);

    const elapsed = performance.now() - startedAt;
    if (elapsed < 1000) await this.sleep(1000 - elapsed);

    this.patchItem(id, {
      state: 'done',
      outZipBlob: zipBlob,
      outZipUrl: zipUrl,
      outZipName: zipName,

      // ensure no pdf fields used
      outPdfBlob: undefined,
      outPdfUrl: undefined,
      outPdfName: undefined,
    });

    this.showToast('ok', `ZIP ready ✅ ${it.name}`);
  } catch (e: any) {
    this.patchItem(id, {
      state: 'error',
      error: e?.message || 'Conversion failed.',
    });
    this.showToast('bad', `Failed ❌ ${it.name}`);
  }
}

  // -------------------------
  // Mobile Download/Share (top buttons)
  // -------------------------
 private mobileDownloadUrl(): string {
  const firstDone = this.items().find(x => x.state === 'done');
  return firstDone?.outZipUrl || '';
}

private mobileDownloadName(): string {
  const firstDone = this.items().find(x => x.state === 'done');
  return firstDone?.outZipName || 'pdf-images.zip';
}


downloadMobile() {
  const url = this.mobileDownloadUrl();
  if (!url) return;
  this.downloadUrl(url, this.mobileDownloadName());
}

  async shareMobile() {
  const url = this.mobileDownloadUrl();
  if (!url || !(navigator as any).share) {
    this.showToast('warn', 'Share not supported on this device.');
    return;
  }

  const res = await fetch(url);
  const blob = await res.blob();
  const file = new File([blob], this.mobileDownloadName(), { type: 'application/zip' });

  await (navigator as any).share({
    title: 'SmartUtilitiesAI',
    text: 'PDF → Images (ZIP)',
    files: [file],
  });
}

  // -------------------------
  // Downloads / Cleanup
  // -------------------------
  downloadUrl(url: string, name?: string) {
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = (name && name.trim()) ? name : 'download';
    a.click();
  }

  clearOutputsAll() {
    if (this.busyAll()) return;

    for (const it of this.items()) this.revokeItemUrls(it.id);

    this.items.set(this.items().map(it => ({
      ...it,
      outPdfBlob: undefined, outPdfUrl: undefined, outPdfName: undefined,
      outZipBlob: undefined, outZipUrl: undefined, outZipName: undefined,
      state: 'ready',
      error: undefined,
      done: 0,
      total: 0,
      progressPct: 0,
    })));

    this.mobileDone.set(false);
    this.mobileStatus.set('Ready');
    this.doneAll.set(0);
    this.totalAll.set(0);
  }

  removeItem(id: string) {
    if (this.busyAll()) return;
    this.revokeItemUrls(id);
    this.items.set(this.items().filter(x => x.id !== id));
  }

  resetAll(clearItems = true) {
    if (clearItems) {
      for (const it of this.items()) this.revokeItemUrls(it.id);
      this.items.set([]);
    }
    this.mobileDone.set(false);
    this.mobileStatus.set('Preparing…');
    this.doneAll.set(0);
    this.totalAll.set(0);
    this.toast.set(null);
  }

  private revokeItemUrls(id: string) {
    const it = this.items().find(x => x.id === id);
    if (!it) return;

    if (it.outPdfUrl) URL.revokeObjectURL(it.outPdfUrl);
    if (it.outZipUrl) URL.revokeObjectURL(it.outZipUrl);

    this.patchItem(id, { outPdfUrl: undefined, outZipUrl: undefined });
  }

  private patchItem(id: string, patch: Partial<PdfItem>) {
    this.items.set(this.items().map(x => x.id === id ? ({ ...x, ...patch }) : x));
  }

  trackById = (_: number, it: PdfItem) => it.id;

  // -------------------------
  // PDF.js loader
  // -------------------------
  private async loadPdfJs(): Promise<{ pdfjs: any }> {
    if (this._pdfjsLoaded) return { pdfjs: this._pdfjsLoaded };

    const pdfjs: any = await import('pdfjs-dist');

    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url
    ).toString();

    this._pdfjsLoaded = pdfjs;
    return { pdfjs };
  }

  // jsPDF loader
  private _jspdfLoaded: any | null = null;
  private async loadJsPdf(): Promise<{ jsPDF: any }> {
    if (this._jspdfLoaded) return this._jspdfLoaded;
    const mod: any = await import('jspdf');
    const loaded = { jsPDF: mod.jsPDF || mod.default?.jsPDF || mod.default };
    this._jspdfLoaded = loaded;
    return loaded;
  }

  // -------------------------
  // Helpers
  // -------------------------
  fmtBytes(n: number) {
    if (!n) return '0 B';
    const u = ['B', 'KB', 'MB', 'GB'];
    let i = 0; let v = n;
    while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
    return `${v.toFixed(i === 0 ? 0 : 2)} ${u[i]}`;
  }

  private baseName(filename: string) {
    return (filename || 'file').replace(/\.pdf$/i, '') || 'file';
  }

  private clamp(v: number, a: number, b: number) {
    return Math.max(a, Math.min(b, v));
  }

  private sleep(ms: number) {
    return new Promise<void>((r) => setTimeout(r, ms));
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

  private canvasToDataUrl(canvas: HTMLCanvasElement, fmt: ImgFormat, quality: number) {
    const mime = fmt === 'png' ? 'image/png' : 'image/jpeg';
    return canvas.toDataURL(mime, fmt === 'jpg' ? quality : undefined);
  }

  private showToast(kind: ToastKind, msg: string) {
    this.toast.set({ kind, msg });
    window.clearTimeout((this as any)._t);
    (this as any)._t = window.setTimeout(() => this.toast.set(null), 2600);
  }
}