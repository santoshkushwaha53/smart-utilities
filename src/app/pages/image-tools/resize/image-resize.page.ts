import { CommonModule } from '@angular/common';
import { Component, ViewEncapsulation } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { ShareWidgetComponent, SharePayload } from '../../../shared/share-widget.component';
import { ImageToolsQuicknavComponent } from '../../../shared/image-tools-quicknav/image-tools-quicknav.component';

type OutFormat = 'image/png' | 'image/jpeg' | 'image/webp';
type Mode = 'single' | 'batch';
type ResizeMode = 'percent' | 'pixels';

type BatchItem = {
  file: File;
  name: string;
  type: string;
  size: number;

  origW: number;
  origH: number;

  targetW: number;
  targetH: number;

  outBlob?: Blob;
  outSize?: number;
  status: 'pending' | 'processing' | 'done' | 'error';
  err?: string;
};

@Component({
  standalone: true,
  selector: 'app-image-resize',
  imports: [CommonModule, FormsModule
, RouterModule,ShareWidgetComponent,ImageToolsQuicknavComponent
  ],
  templateUrl: './image-resize.page.html',
  styleUrl: './image-resize.page.scss',
  encapsulation: ViewEncapsulation.None,
})
export class ImageResizePage {
  // UI
  mode: Mode = 'single';
  resizeMode: ResizeMode = 'percent';
  isDrag = false;
showGuide = false;
sharePayload: SharePayload = {
  title: 'Image Resizer',
  text: 'Here is my resized image from SmartUtilities.',
  url: location.href,
  file: null
};

shareReady = false;
outFile: File | null = null;
outFilename = '';           // ✅ display / name
private buildOutFilename(): string {
  if (!this.file) return `image-${this.width}x${this.height}.jpg`;
  const ext = this.outFormat === 'image/png' ? 'png' : this.outFormat === 'image/webp' ? 'webp' : 'jpg';
  const base = this.file.name.replace(/\.[^/.]+$/, '');
  return `${base}-${this.width}x${this.height}.${ext}`;
}

openGuide() {
  this.showGuide = true;
  document.body.style.overflow = 'hidden';
}

closeGuide() {
  this.showGuide = false;
  document.body.style.overflow = '';
}

  busy = false;
  toast = '';
  error = '';

  // Output options
  outFormat: OutFormat = 'image/jpeg';
  jpegQuality = 0.85; // 0..1

  // SINGLE
  file?: File;
  srcUrl: string | null = null;

  origW = 0;
  origH = 0;

  // percent mode
  percent = 75; // default

  // pixel mode
  width = 0;
  height = 0;
  keepAspect = true;

  // output
  outUrl: string | null = null;
  outSize = 0;

  // Derived stats
  get srcSize(): number {
    return this.file?.size ?? 0;
  }

  get savingPct(): number {
    if (!this.srcSize || !this.outSize) return 0;
    const diff = this.srcSize - this.outSize;
    return Math.max(0, Math.round((diff / this.srcSize) * 100));
  }

  // BATCH
  batch: BatchItem[] = [];
  batchProgress = 0; // 0..100
  batchDone = 0;
  batchTotal = 0;

  // -------------- Drag & Drop --------------
  onDragOver(ev: DragEvent) {
    ev.preventDefault();
    this.isDrag = true;
  }
  onDragLeave(ev: DragEvent) {
    ev.preventDefault();
    this.isDrag = false;
  }
  async onDrop(ev: DragEvent) {
    ev.preventDefault();
    this.isDrag = false;
    const files = Array.from(ev.dataTransfer?.files ?? []).filter(f => f.type.startsWith('image/'));
    if (!files.length) return;

    if (this.mode === 'single') {
      await this.loadSingle(files[0]);
    } else {
      await this.addBatch(files);
    }
  }

  // -------------- Pickers --------------
  async pickSingle(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (!f) return;
    await this.loadSingle(f);
  }

  async pickBatch(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const files = Array.from(input.files ?? []).filter(f => f.type.startsWith('image/'));
    input.value = '';
    if (!files.length) return;
    await this.addBatch(files);
  }

  // -------------- Mode Switch --------------
  setMode(m: Mode) {
    this.mode = m;
    this.toast = '';
    this.error = '';
    this.resetOutputOnly();

    // optional: keep single file; just UI switch
  }

  setResizeMode(m: ResizeMode) {
    this.resizeMode = m;
    this.resetOutputOnly();
  }

  // -------------- Single Load --------------
  async loadSingle(f: File) {
    this.clearAllSingle();
    this.file = f;

    if (!f.type.startsWith('image/')) {
      this.error = 'Please select a valid image file.';
      return;
    }

    // preview url
    this.srcUrl = URL.createObjectURL(f);

    // read dimensions
    const { w, h } = await this.getImageDimsFromUrl(this.srcUrl);
    this.origW = w;
    this.origH = h;

    // default controls
    this.percent = 75;
    this.width = this.origW;
    this.height = this.origH;
    this.keepAspect = true;
    this.resizeMode = 'percent';

    // set format based on source
    if (f.type === 'image/png') this.outFormat = 'image/png';
    else if (f.type === 'image/webp') this.outFormat = 'image/webp';
    else this.outFormat = 'image/jpeg';

    this.toastMsg('Image loaded ✅');
  }

  clearAllSingle() {
    this.error = '';
    this.toast = '';
    this.busy = false;

    if (this.srcUrl) URL.revokeObjectURL(this.srcUrl);
    if (this.outUrl) URL.revokeObjectURL(this.outUrl);

    this.file = undefined;
    this.srcUrl = null;
    this.outUrl = null;

    this.origW = 0;
    this.origH = 0;

    this.percent = 75;
    this.width = 0;
    this.height = 0;
    this.keepAspect = true;

    this.outSize = 0;
  }

 resetOutputOnly() {
  this.outSize = 0;
  this.outFile = null;
  this.outFilename = '';
  this.sharePayload = {
    title: 'Image Resizer',
    text: 'Here is my resized image from SmartUtilities.',
    url: location.href
  };

  if (this.outUrl) {
    URL.revokeObjectURL(this.outUrl);
    this.outUrl = null;
  }
}

  // -------------- Single Controls --------------
  onPercentChange() {
    this.resetOutputOnly();
    if (!this.origW || !this.origH) return;

    const p = this.clamp(this.percent, 1, 400);
    this.percent = p;

    // show computed pixel targets
    const w = Math.max(1, Math.round(this.origW * (p / 100)));
    const h = Math.max(1, Math.round(this.origH * (p / 100)));

    this.width = w;
    this.height = h;
  }

  onWidthInput() {
    this.resetOutputOnly();
    if (!this.keepAspect || !this.origW || !this.origH) return;
    const w = this.safeInt(this.width);
    if (w <= 0) return;
    this.height = Math.max(1, Math.round((w * this.origH) / this.origW));
  }

  onHeightInput() {
    this.resetOutputOnly();
    if (!this.keepAspect || !this.origW || !this.origH) return;
    const h = this.safeInt(this.height);
    if (h <= 0) return;
    this.width = Math.max(1, Math.round((h * this.origW) / this.origH));
  }

  applyTip(type: 'avatar' | 'web' | 'doc' | '2x') {
    if (!this.origW || !this.origH) return;
    this.resetOutputOnly();

    // set resize mode to pixels for these tips (except 2x)
    if (type === '2x') {
      this.resizeMode = 'percent';
      this.percent = 200;
      this.onPercentChange();
      return;
    }

    this.resizeMode = 'pixels';

    if (type === 'avatar') {
      this.keepAspect = true;
      // make the larger side = 512
      const target = 512;
      if (this.origW >= this.origH) {
        this.width = target;
        this.onWidthInput();
      } else {
        this.height = target;
        this.onHeightInput();
      }
    }

    if (type === 'web') {
      this.keepAspect = true;
      // width 1200
      this.width = 1200;
      this.onWidthInput();
    }

    if (type === 'doc') {
      this.keepAspect = true;
      // width 1600 (nice for documents/screenshots)
      this.width = 1600;
      this.onWidthInput();
    }
  }

  // -------------- Resize (Single) --------------
  async runSingleResize() {
    this.error = '';
    this.toast = '';
    this.resetOutputOnly();

    if (!this.file || !this.srcUrl || !this.origW || !this.origH) {
      this.error = 'Please drop or choose an image first.';
      return;
    }

    // choose final target
    let targetW = this.width;
    let targetH = this.height;

    if (this.resizeMode === 'percent') {
      const p = this.clamp(this.percent, 1, 400);
      targetW = Math.max(1, Math.round(this.origW * (p / 100)));
      targetH = Math.max(1, Math.round(this.origH * (p / 100)));
    } else {
      targetW = this.safeInt(this.width);
      targetH = this.safeInt(this.height);
    }

    if (targetW <= 0 || targetH <= 0) {
      this.error = 'Width & Height must be greater than 0.';
      return;
    }

    // safety
    const MAX_PIXELS = 40_000_000; // 40MP
    if (targetW * targetH > MAX_PIXELS) {
      this.error = 'That size is too large. Please choose smaller dimensions.';
      return;
    }

    this.busy = true;
    try {
    const blob = await this.resizeToBlob(this.srcUrl, targetW, targetH, this.outFormat, this.jpegQuality);
this.outSize = blob.size;

if (this.outUrl) URL.revokeObjectURL(this.outUrl);
this.outUrl = URL.createObjectURL(blob);

// ✅ create a File so mobile share sheet can attach it
this.outFilename = this.buildOutFilename();
this.outFile = new File([blob], this.outFilename, { type: this.outFormat });

this.sharePayload = {
  title: `Image Resizer (${targetW}×${targetH})`,
  text: `Resized image is ready (${this.outFormat === 'image/jpeg' ? 'JPG' : this.outFormat === 'image/png' ? 'PNG' : 'WEBP'}).`,
  url: location.href,
  file: this.outFile
};

this.shareReady = true;


      // sync shown pixel controls
      this.width = targetW;
      this.height = targetH;

      this.toastMsg('Resized ✅');
    } catch (e: any) {
      this.error = e?.message ? String(e.message) : 'Resize failed. Please try again.';
    } finally {
      this.busy = false;
    }
  }

  downloadSingle() {
    if (!this.outUrl || !this.file) return;
    const ext = this.outFormat === 'image/png' ? 'png' : this.outFormat === 'image/webp' ? 'webp' : 'jpg';
    const base = this.file.name.replace(/\.[^/.]+$/, '');
    const filename = `${base}-${this.width}x${this.height}.${ext}`;

    const a = document.createElement('a');
    a.href = this.outUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  // -------------- Batch --------------
  async addBatch(files: File[]) {
    this.error = '';
    this.toast = '';
    const usable = files.filter(f => f.type.startsWith('image/'));
    if (!usable.length) return;

    // Build items with dimensions
    for (const f of usable) {
      const url = URL.createObjectURL(f);
      try {
        const { w, h } = await this.getImageDimsFromUrl(url);
        this.batch.push({
          file: f,
          name: f.name,
          type: f.type,
          size: f.size,
          origW: w,
          origH: h,
          targetW: 0,
          targetH: 0,
          status: 'pending',
        });
      } finally {
        URL.revokeObjectURL(url);
      }
    }

    this.batchTotal = this.batch.length;
    this.toastMsg(`${usable.length} image(s) added ✅`);
  }

  clearBatch() {
    this.error = '';
    this.toast = '';
    this.busy = false;

    // revoke blobs if created
    for (const it of this.batch) {
      // nothing to revoke because we store blobs, not objectURLs
      it.outBlob = undefined;
      it.outSize = undefined;
    }

    this.batch = [];
    this.batchProgress = 0;
    this.batchDone = 0;
    this.batchTotal = 0;
  }

  async runBatchResizeZip() {
    this.error = '';
    this.toast = '';
    if (!this.batch.length) {
      this.error = 'Add images first.';
      return;
    }

    // compute targets from current controls (same for all)
    const settings = this.getBatchTargets();
    if (!settings.ok) {
      this.error = settings.err;
      return;
    }

    this.busy = true;
    this.batchProgress = 0;
    this.batchDone = 0;
    this.batchTotal = this.batch.length;

    // dynamic import to avoid build issues if tree-shaking
    let JSZip: any;
    try {
      const mod = await import('jszip');
      JSZip = (mod as any).default ?? mod;
    } catch {
      this.busy = false;
      this.error = 'JSZip not found. Install: npm i jszip';
      return;
    }

    const zip = new JSZip();
    const ext = this.outFormat === 'image/png' ? 'png' : this.outFormat === 'image/webp' ? 'webp' : 'jpg';

    for (let i = 0; i < this.batch.length; i++) {
      const it = this.batch[i];
      it.status = 'processing';
      it.err = '';

      try {
        const srcUrl = URL.createObjectURL(it.file);

        const { w, h } = this.applyTargets(it.origW, it.origH, settings);
        it.targetW = w;
        it.targetH = h;

        const blob = await this.resizeToBlob(srcUrl, w, h, this.outFormat, this.jpegQuality);
        it.outBlob = blob;
        it.outSize = blob.size;
        it.status = 'done';

        const base = it.name.replace(/\.[^/.]+$/, '');
        const filename = `${base}-${w}x${h}.${ext}`;
        zip.file(filename, blob);

        URL.revokeObjectURL(srcUrl);
      } catch (e: any) {
        it.status = 'error';
        it.err = e?.message ? String(e.message) : 'Failed';
      }

      this.batchDone = this.batch.filter(x => x.status === 'done').length;
      this.batchProgress = Math.round(((i + 1) / this.batch.length) * 100);
    }

    try {
      const out = await zip.generateAsync({ type: 'blob' });
      this.downloadBlob(out, `resized-images-${Date.now()}.zip`);
      this.toastMsg('ZIP ready ✅');
    } catch {
      this.error = 'ZIP export failed.';
    } finally {
      this.busy = false;
    }
  }

  private getBatchTargets(): { ok: true; mode: ResizeMode; percent: number; width: number; height: number } | { ok: false; err: string } {
    if (this.resizeMode === 'percent') {
      const p = this.clamp(this.percent, 1, 400);
      return { ok: true, mode: 'percent', percent: p, width: 0, height: 0 };
    }

    const w = this.safeInt(this.width);
    const h = this.safeInt(this.height);

    if (w <= 0 || h <= 0) return { ok: false, err: 'Width & Height must be greater than 0.' };

    return { ok: true, mode: 'pixels', percent: 0, width: w, height: h };
  }

  private applyTargets(origW: number, origH: number, s: { ok: true; mode: ResizeMode; percent: number; width: number; height: number }) {
    let w = 0;
    let h = 0;

    if (s.mode === 'percent') {
      w = Math.max(1, Math.round(origW * (s.percent / 100)));
      h = Math.max(1, Math.round(origH * (s.percent / 100)));
      return { w, h };
    }

    // pixels
    w = s.width;
    h = s.height;

    // if keepAspect enabled, interpret pixels as "fit width" (use width, compute height)
    if (this.keepAspect) {
      // fit by width, compute height
      h = Math.max(1, Math.round((w * origH) / origW));
    }

    return { w, h };
  }

  // -------------- Core helpers --------------
  private async resizeToBlob(
    srcUrl: string,
    w: number,
    h: number,
    format: OutFormat,
    jpegQuality: number
  ): Promise<Blob> {
    const img = new Image();
    img.decoding = 'async';

    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Failed to load image'));
      img.src = srcUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;

    const ctx = canvas.getContext('2d', { alpha: format !== 'image/jpeg' });
    if (!ctx) throw new Error('Canvas not supported');

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // JPG background
    if (format === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
    }

    ctx.drawImage(img, 0, 0, w, h);

    const blob: Blob = await new Promise((resolve, reject) => {
      const q = format === 'image/jpeg' ? this.clamp01(jpegQuality) : undefined;
      canvas.toBlob(
        b => (b ? resolve(b) : reject(new Error('Failed to export'))),
        format,
        q
      );
    });

    return blob;
  }

  private async getImageDimsFromUrl(url: string): Promise<{ w: number; h: number }> {
    const img = new Image();
    img.decoding = 'async';

    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Could not read image'));
      img.src = url;
    });

    return { w: img.naturalWidth || 0, h: img.naturalHeight || 0 };
  }

  fmtBytes(bytes: number): string {
    if (!bytes || bytes < 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    let b = bytes;
    let i = 0;
    while (b >= 1024 && i < units.length - 1) {
      b /= 1024;
      i++;
    }
    return `${b.toFixed(i === 0 ? 0 : 2)} ${units[i]}`;
  }

  private toastMsg(msg: string) {
    this.toast = msg;
    window.clearTimeout((this as any)._toastT);
    (this as any)._toastT = window.setTimeout(() => (this.toast = ''), 1800);
  }

  private downloadBlob(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  private safeInt(v: any): number {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0;
    return Math.floor(n);
  }

  private clamp(v: number, min: number, max: number): number {
    if (!Number.isFinite(v)) return min;
    return Math.max(min, Math.min(max, v));
  }

  private clamp01(v: any): number {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0.85;
    return Math.max(0, Math.min(1, n));
  }
}
