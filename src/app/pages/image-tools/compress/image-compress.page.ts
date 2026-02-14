/// <reference lib="dom" />

import { CommonModule } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import JSZip from 'jszip';
import { ImageToolsQuicknavComponent } from '../../../shared/image-tools-quicknav/image-tools-quicknav.component';
type OutFormat = 'image/webp' | 'image/jpeg' | 'image/png';
type BatchStatus = 'queued' | 'work' | 'done' | 'error';

type BatchItem = {
  file: File;
  name: string;
  origBytes: number;
  outBytes?: number;
  w: number;
  h: number;
  status: BatchStatus;
  savingsPct?: number;
  outBlob?: Blob;
  outName?: string;
  tip?: string;
  error?: string;

  // per-file UI
  showOps?: boolean;

  // per-file overrides (null/undefined means "use batch defaults")
  oFormat?: OutFormat | null;
  oMaxKB?: number | null;

  // tri-state:
  // null => use batch setting
  // true => override ON
  // false => (not used here, we use null instead to mean no override)
  oResizeOn?: boolean | null;

  oW?: number | null;
  oH?: number | null;
};

@Component({
  standalone: true,
  selector: 'app-image-compress',
  imports: [CommonModule, FormsModule, RouterModule, ImageToolsQuicknavComponent],
  templateUrl: './image-compress.page.html',
  styleUrl: './image-compress.page.scss',
})
export class ImageCompressPage {
  // ===========================
  // Mode
  // ===========================
  mode = signal<'single' | 'batch'>('single');
helpOpen = signal(false);

  setMode(m: 'single' | 'batch') {
    this.mode.set(m);
    // keep single + batch state separate
  }

  // ===========================
  // Single UI state
  // ===========================
  busy = signal(false);
  toast = signal<string>('');

  // Input
  file = signal<File | null>(null);
  fileName = signal<string>('');
  srcUrl = signal<string>('');

  // Image info
  origBytes = signal<number>(0);
  origW = signal<number>(0);
  origH = signal<number>(0);

  // Settings (shared)
  quality = signal<number>(78); // 1..100
  format = signal<OutFormat>('image/webp');

  keepAspect = signal(true);
  enableResize = signal(false);
  width = signal<number | null>(null);
  height = signal<number | null>(null);

  // Output
  outBlob = signal<Blob | null>(null);
  outUrl = signal<string>('');
  outBytes = signal<number>(0);
  outW = signal<number>(0);
  outH = signal<number>(0);

  // Derived
  savingsPct = computed(() => {
    const o = this.origBytes();
    const n = this.outBytes();
    if (!o || !n) return 0;
    const pct = ((o - n) / o) * 100;
    return Math.max(0, Math.round(pct));
  });

  outExt = computed(() => {
    const f = this.format();
    if (f === 'image/webp') return 'webp';
    if (f === 'image/jpeg') return 'jpg';
    return 'png';
  });

  outFileName = computed(() => {
    const base = this.fileName().replace(/\.[^/.]+$/, '') || 'compressed';
    return `${base}-compressed.${this.outExt()}`;
  });

  // ===========================
  // Tips (soft, not forced)
  // ===========================
  suggestions = computed(() => {
    const out = this.outBytes() || 0;
    const w = this.outW() || this.origW();
    const h = this.outH() || this.origH();

    const kb = (n: number) => n * 1024;
    const mb = (n: number) => n * 1024 * 1024;

    return [
      {
        title: 'Website Icons',
        badge: 'Fast',
        desc: 'Great for favicons, small UI icons, app tiles.',
        sizeHint: 'Target: ≤ 50 KB',
        dimHint: '128–256px',
        active: out > 0 && out <= kb(50) && Math.max(w, h) <= 256,
      },
      {
        title: 'Resume / CV',
        badge: 'Crisp',
        desc: 'Good balance for documents where clarity matters.',
        sizeHint: 'Target: ≤ 200 KB',
        dimHint: 'Up to ~1200px',
        active: out > 0 && out <= kb(200),
      },
      {
        title: 'LinkedIn Profile',
        badge: 'Profile',
        desc: 'Works well for profile photos & banners.',
        sizeHint: 'Target: ≤ 400 KB',
        dimHint: '400×400+',
        active: out > 0 && out <= kb(400) && w >= 400 && h >= 400,
      },
      {
        title: 'Facebook / OG Image',
        badge: 'Social',
        desc: 'Good for sharing links and post images.',
        sizeHint: 'Target: ≤ 1 MB',
        dimHint: '1200×630 recommended',
        active: out > 0 && out <= mb(1) && w >= 1000,
      },
      {
        title: 'YouTube Thumbnail',
        badge: 'Creator',
        desc: 'Safe for thumbnails while keeping detail.',
        sizeHint: 'Target: ≤ 2 MB',
        dimHint: '1280×720',
        active: out > 0 && out <= mb(2) && w >= 1200 && h >= 700,
      },
      {
        title: 'WhatsApp Sharing',
        badge: 'Quick',
        desc: 'Loads fast and shares easily on mobile.',
        sizeHint: 'Target: ≤ 300 KB',
        dimHint: '',
        active: out > 0 && out <= kb(300),
      },
    ];
  });

  // ===========================
  // Single file handling
  // ===========================
  onPickFile(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0] || null;
    if (f) this.loadFile(f);
    input.value = '';
  }

  onDrop(ev: DragEvent) {
    ev.preventDefault();
    const f = ev.dataTransfer?.files?.[0] || null;
    if (f) this.loadFile(f);
  }

  onDragOver(ev: DragEvent) {
    ev.preventDefault();
  }

  clearAll() {
    this.revokeUrls();

    this.file.set(null);
    this.fileName.set('');
    this.srcUrl.set('');

    this.origBytes.set(0);
    this.origW.set(0);
    this.origH.set(0);

    this.outBlob.set(null);
    this.outUrl.set('');
    this.outBytes.set(0);
    this.outW.set(0);
    this.outH.set(0);

    this.enableResize.set(false);
    this.keepAspect.set(true);
    this.width.set(null);
    this.height.set(null);

    this.toast.set('');
  }

  private revokeUrls() {
    const s = this.srcUrl();
    const o = this.outUrl();
    if (s) URL.revokeObjectURL(s);
    if (o) URL.revokeObjectURL(o);
  }

  private loadFile(f: File) {
    if (!f.type.startsWith('image/')) {
      this.showToast('Please upload a valid image file.');
      return;
    }

    this.clearAll();

    this.file.set(f);
    this.fileName.set(f.name);
    this.origBytes.set(f.size);

    const url = URL.createObjectURL(f);
    this.srcUrl.set(url);

    this.loadImage(url)
      .then(img => {
        this.origW.set(img.naturalWidth);
        this.origH.set(img.naturalHeight);

        this.width.set(img.naturalWidth);
        this.height.set(img.naturalHeight);

        this.compress();
      })
      .catch(() => {
        this.showToast('Could not read image.');
      });
  }

  // ===========================
  // Resizing logic
  // ===========================
  onWidthChange(v: any) {
    const w = this.safeNum(v);
    this.width.set(w);

    if (this.keepAspect() && w && this.origW()) {
      const h = Math.round((w * this.origH()) / this.origW());
      this.height.set(h);
    }

    this.compress();
  }

  onHeightChange(v: any) {
    const h = this.safeNum(v);
    this.height.set(h);

    if (this.keepAspect() && h && this.origH()) {
      const w = Math.round((h * this.origW()) / this.origH());
      this.width.set(w);
    }

    this.compress();
  }

  toggleResize() {
    const next = !this.enableResize();
    this.enableResize.set(next);

    if (!next) {
      this.width.set(this.origW() || null);
      this.height.set(this.origH() || null);
    }

    this.compress();
  }

  // ===========================
  // Single compression
  // ===========================
  compress() {
    const f = this.file();
    const src = this.srcUrl();
    if (!f || !src) return;

    this.busy.set(true);
    this.toast.set('');

    this.loadImage(src)
      .then(img => {
        const doResize = this.enableResize();
        const targetW = doResize ? (this.width() || img.naturalWidth) : img.naturalWidth;
        const targetH = doResize ? (this.height() || img.naturalHeight) : img.naturalHeight;

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, targetW);
        canvas.height = Math.max(1, targetH);

        const ctx = canvas.getContext('2d', { alpha: true });
        if (!ctx) throw new Error('Canvas not supported');

        // @ts-ignore
        ctx.imageSmoothingEnabled = true;
        // @ts-ignore
        ctx.imageSmoothingQuality = 'high';

        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        const mime = this.format();
        const q = this.clamp(this.quality() / 100, 0, 1);

        return this.canvasToBlob(canvas, mime, q).then(blob => {
          const prev = this.outUrl();
          if (prev) URL.revokeObjectURL(prev);

          const outUrl = URL.createObjectURL(blob);
          this.outBlob.set(blob);
          this.outUrl.set(outUrl);
          this.outBytes.set(blob.size);
          this.outW.set(canvas.width);
          this.outH.set(canvas.height);
        });
      })
      .catch((e: any) => {
        this.showToast(e?.message || 'Failed to compress image.');
      })
      .finally(() => {
        this.busy.set(false);
      });
  }

  download() {
    const b = this.outBlob();
    const u = this.outUrl();
    if (!b || !u) return;

    const a = document.createElement('a');
    a.href = u;
    a.download = this.outFileName();
    a.click();

    this.showToast('Downloaded ✅');
  }

  // ===========================
  // Helpers
  // ===========================
  private loadImage(url: string) {
    return new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Could not read image'));
      img.src = url;
    });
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

  private showToast(msg: string) {
    this.toast.set(msg);
    window.clearTimeout((this as any)._t);
    (this as any)._t = window.setTimeout(() => this.toast.set(''), 2200);
  }

  private clamp(v: number, a: number, b: number) {
    return Math.min(b, Math.max(a, v));
  }

  private safeNum(v: any): number | null {
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0) return null;
    return Math.round(n);
  }

  private canvasToBlob(canvas: HTMLCanvasElement, mime: OutFormat, q: number): Promise<Blob> {
    return new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Compression failed'))),
        mime,
        mime === 'image/png' ? undefined : q
      );
    });
  }

  // ==========================================================
  // Batch Mode (multi-file + progress + ZIP) - sequential
  // ==========================================================
  batchItems = signal<BatchItem[]>([]);
  batchBusy = signal(false);
  batchToast = signal<string>('');
  batchCancel = signal(false);

  batchZipBlob = signal<Blob | null>(null);
  zipReady = computed(() => !!this.batchZipBlob());

  batchCurrentName = signal<string>('');
  batchDoneCount = computed(() => this.batchItems().filter(x => x.status === 'done').length);

  batchTotalBytes = computed(() =>
    this.batchItems().reduce((s, it) => s + (it.origBytes || 0), 0)
  );

  batchSavedBytes = computed(() => {
    let saved = 0;
    for (const it of this.batchItems()) {
      if (it.status === 'done' && it.outBytes != null) {
        saved += Math.max(0, it.origBytes - it.outBytes);
      }
    }
    return saved;
  });

  batchProgressPct = computed(() => {
    const total = this.batchItems().length || 0;
    const done = this.batchDoneCount();
    return total ? Math.round((done / total) * 100) : 0;
  });

  // -------------------------
  // Batch global defaults (NEW)
  // -------------------------
  batchOutFormat = signal<OutFormat>('image/webp');
  batchMaxKB = signal<number | null>(null);

  batchResizeOn = signal(false);
  batchResizeW = signal<number | null>(1280);
  batchResizeH = signal<number | null>(720);

  // -------------------------
  // Mobile-safe limits
  // -------------------------
  private isMobileLike() {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia?.('(max-width: 720px)').matches ||
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
    );
  }

  private limits() {
    const mobile = this.isMobileLike();
    return {
      maxFiles: mobile ? 20 : 60,
      maxTotalBytes: mobile ? 80 * 1024 * 1024 : 220 * 1024 * 1024,
      maxPerFileBytes: mobile ? 12 * 1024 * 1024 : 25 * 1024 * 1024,
    };
  }

  batchLimitsLabel = computed(() => {
    const L = this.limits();
    return `${L.maxFiles} files • total ≤ ${this.fmtBytes(L.maxTotalBytes)} • per file ≤ ${this.fmtBytes(L.maxPerFileBytes)}`;
  });

  // -------------------------
  // Batch input handlers
  // -------------------------
  onPickBatch(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const files = Array.from(input.files || []);
    if (files.length) this.addBatchFiles(files);
    input.value = '';
  }

  onDropBatch(ev: DragEvent) {
    ev.preventDefault();
    const files = Array.from(ev.dataTransfer?.files || []);
    if (files.length) this.addBatchFiles(files);
  }

  clearBatch() {
    this.batchItems.set([]);
    this.batchZipBlob.set(null);
    this.batchToast.set('');
    this.batchCurrentName.set('');
    this.batchCancel.set(false);
    this.batchBusy.set(false);
  }

  cancelBatch() {
    this.batchCancel.set(true);
    this.batchShowToast('Cancelling…');
  }

  private addBatchFiles(files: File[]) {
    const L = this.limits();

    const imgs = files.filter(f => f.type.startsWith('image/'));
    if (!imgs.length) {
      this.batchShowToast('Please add valid image files.');
      return;
    }

    const existing = this.batchItems();
    const remainingSlots = Math.max(0, L.maxFiles - existing.length);

    let totalBytes = this.batchTotalBytes();
    const nextItems: BatchItem[] = [];

    for (const f of imgs.slice(0, remainingSlots)) {
      if (f.size > L.maxPerFileBytes) {
        this.batchShowToast(`Skipped: ${f.name} (>${this.fmtBytes(L.maxPerFileBytes)})`);
        continue;
      }

      if (totalBytes + f.size > L.maxTotalBytes) {
        this.batchShowToast(`Reached total limit (${this.fmtBytes(L.maxTotalBytes)}).`);
        break;
      }

      totalBytes += f.size;

      nextItems.push({
        file: f,
        name: f.name,
        origBytes: f.size,
        w: 0,
        h: 0,
        status: 'queued',
        tip: this.suggestTipForFile(f.size, 0, 0),

        showOps: false,
        oFormat: null,
        oMaxKB: null,
        oResizeOn: null,
        oW: null,
        oH: null,
      });
    }

    if (!nextItems.length) return;

    // read dimensions in background
    for (let i = 0; i < nextItems.length; i++) {
      this.safeReadDims(nextItems[i].file).then(dim => {
        const arr = this.batchItems();
        const idx = arr.findIndex(x => x.file === nextItems[i].file);
        if (idx >= 0) {
          const updated = [...arr];
          updated[idx] = {
            ...updated[idx],
            w: dim.w,
            h: dim.h,
            tip: this.suggestTipForFile(updated[idx].origBytes, dim.w, dim.h),
          };
          this.batchItems.set(updated);
        }
      });
    }

    this.batchItems.set([...existing, ...nextItems]);
    this.batchZipBlob.set(null);
    this.batchShowToast(`${nextItems.length} file(s) added ✅`);
  }

  private safeReadDims(f: File): Promise<{ w: number; h: number }> {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(f);
      const img = new Image();

      img.onload = () => {
        const w = img.naturalWidth || 0;
        const h = img.naturalHeight || 0;
        URL.revokeObjectURL(url);
        resolve({ w, h });
      };

      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve({ w: 0, h: 0 });
      };

      img.src = url;
    });
  }

  private suggestTipForFile(bytes: number, w: number, h: number) {
    const kb = bytes / 1024;

    if (Math.max(w, h) > 0 && Math.max(w, h) <= 256 && kb <= 60) return 'Tip: Good for website icons / UI icons.';
    if (kb <= 200) return 'Tip: Nice for resume/CV attachments (clear + small).';
    if (w >= 1200 && h >= 630 && bytes <= 1 * 1024 * 1024) return 'Tip: Great for Facebook/OG sharing.';
    if (w >= 1280 && h >= 720 && bytes <= 2 * 1024 * 1024) return 'Tip: Works well for YouTube thumbnails.';
    if (kb <= 350) return 'Tip: Good for WhatsApp sharing / quick load.';
    if (w * h >= 6_000_000) return 'Tip: Large photo — consider Resize for faster sharing.';
    return 'Tip: Adjust quality lower for smaller size.';
  }

  // -------------------------
  // Per-file overrides UI handlers (NEW)
  // -------------------------
  toggleItemOps(i: number) {
    const arr = [...this.batchItems()];
    arr[i] = { ...arr[i], showOps: !arr[i].showOps };
    this.batchItems.set(arr);
  }

  hasOverrides(it: BatchItem) {
    return (
      it.oFormat != null ||
      it.oMaxKB != null ||
      it.oResizeOn === true ||
      it.oW != null ||
      it.oH != null
    );
  }

  resetItemOverrides(i: number) {
    const arr = [...this.batchItems()];
    arr[i] = {
      ...arr[i],
      oFormat: null,
      oMaxKB: null,
      oResizeOn: null,
      oW: null,
      oH: null,
    };
    this.batchItems.set(arr);
  }

  setItemFormat(i: number, v: OutFormat | null) {
    const arr = [...this.batchItems()];
    arr[i] = { ...arr[i], oFormat: v ?? null };
    this.batchItems.set(arr);
  }

  setItemMaxKB(i: number, v: any) {
    const n = v === '' || v == null ? null : Number(v);
    const arr = [...this.batchItems()];
    arr[i] = { ...arr[i], oMaxKB: Number.isFinite(n as number) ? Math.max(10, Math.round(n as number)) : null };
    this.batchItems.set(arr);
  }

  toggleItemResize(i: number) {
    const arr = [...this.batchItems()];
    const cur = arr[i];

    // If currently not overriding, enable override and seed W/H from batch
    if (cur.oResizeOn !== true) {
      arr[i] = {
        ...cur,
        oResizeOn: true,
        oW: cur.oW ?? this.batchResizeW(),
        oH: cur.oH ?? this.batchResizeH(),
      };
    } else {
      // turn off override => back to batch setting
      arr[i] = { ...cur, oResizeOn: null, oW: null, oH: null };
    }

    this.batchItems.set(arr);
  }

  setItemW(i: number, v: any) {
    const n = v === '' || v == null ? null : Number(v);
    const arr = [...this.batchItems()];
    arr[i] = { ...arr[i], oW: Number.isFinite(n as number) ? Math.max(1, Math.round(n as number)) : null };
    this.batchItems.set(arr);
  }

  setItemH(i: number, v: any) {
    const n = v === '' || v == null ? null : Number(v);
    const arr = [...this.batchItems()];
    arr[i] = { ...arr[i], oH: Number.isFinite(n as number) ? Math.max(1, Math.round(n as number)) : null };
    this.batchItems.set(arr);
  }

  // -------------------------
  // Sequential batch compression + ZIP
  // -------------------------
  runBatch() {
    const items = this.batchItems();
    if (!items.length || this.batchBusy()) return;

    this.batchCancel.set(false);
    this.batchBusy.set(true);
    this.batchZipBlob.set(null);
    this.batchToast.set('');
    this.batchCurrentName.set('');

    // reset items (keep overrides + showOps)
    this.batchItems.set(items.map(x => ({
      ...x,
      status: 'queued' as BatchStatus,
      error: undefined,
      outBlob: undefined,
      outBytes: undefined,
      savingsPct: undefined,
      outName: undefined,
    })));

    const step = (i: number, zip: JSZip) => {
      const arr = this.batchItems();

      if (this.batchCancel()) {
        this.batchBusy.set(false);
        this.batchCurrentName.set('');
        this.batchShowToast('Batch cancelled.');
        return;
      }

      if (i >= arr.length) {
        // finalize zip
        const hasOk = arr.some(x => x.status === 'done' && x.outBlob);
        if (!hasOk) {
          this.batchBusy.set(false);
          this.batchCurrentName.set('');
          this.batchShowToast('No files were compressed successfully.');
          return;
        }

        zip.generateAsync({
          type: 'blob',
          compression: 'DEFLATE',
          compressionOptions: { level: 6 },
        }).then(b => {
          this.batchZipBlob.set(b);
          this.batchShowToast('Done ✅ ZIP is ready');
        }).finally(() => {
          this.batchBusy.set(false);
          this.batchCurrentName.set('');
        });

        return;
      }

      const cur = arr[i];
      this.batchCurrentName.set(cur.name);

      // mark work
      const markWork = [...arr];
      markWork[i] = { ...cur, status: 'work' };
      this.batchItems.set(markWork);

      // compute effective settings (batch defaults + per-file overrides)
      const eff = this.getEffectiveBatchSettings(cur);

      this.compressFileToBlobWithSettings(cur.file, eff)
        .then(res => {
          const outName = this.buildOutName(cur.name, eff.format);
          const outBytes = res.blob.size;
          const savingsPct = cur.origBytes
            ? Math.max(0, Math.round(((cur.origBytes - outBytes) / cur.origBytes) * 100))
            : 0;

          zip.file(outName, res.blob);

          const next = this.batchItems();
          const upd = [...next];
          upd[i] = {
            ...upd[i],
            status: 'done',
            outBlob: res.blob,
            outBytes,
            savingsPct,
            outName,
            w: res.w,
            h: res.h,
            tip: this.suggestTipForFile(outBytes, res.w, res.h),
          };
          this.batchItems.set(upd);
        })
        .catch((e: any) => {
          const next = this.batchItems();
          const upd = [...next];
          upd[i] = { ...upd[i], status: 'error', error: e?.message || 'Compression failed' };
          this.batchItems.set(upd);
        })
        .finally(() => {
          // let UI breathe
          window.setTimeout(() => step(i + 1, zip), 20);
        });
    };

    step(0, new JSZip());
  }

  downloadZip() {
    const z = this.batchZipBlob();
    if (!z) return;

    const a = document.createElement('a');
    const url = URL.createObjectURL(z);
    a.href = url;
    a.download = `smartutilities-compressed-${Date.now()}.zip`;
    a.click();

    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    this.batchShowToast('ZIP downloaded ✅');
  }

  private buildOutName(original: string, fmt: OutFormat) {
    const base = original.replace(/\.[^/.]+$/, '') || 'image';
    const ext = fmt === 'image/webp' ? 'webp' : (fmt === 'image/jpeg' ? 'jpg' : 'png');
    return `${base}-compressed.${ext}`;
  }

  private batchShowToast(msg: string) {
    this.batchToast.set(msg);
    window.clearTimeout((this as any)._bt);
    (this as any)._bt = window.setTimeout(() => this.batchToast.set(''), 2600);
  }

  // -------------------------
  // Effective settings resolver (NEW)
  // -------------------------
  private getEffectiveBatchSettings(it: BatchItem) {
    const format: OutFormat = (it.oFormat ?? null) ?? this.batchOutFormat();

    const maxKB = (it.oMaxKB ?? null) ?? this.batchMaxKB();
    const maxBytes = maxKB ? Math.max(10, maxKB) * 1024 : null;

    // Resize rules:
    // - if item override is true -> use item oW/oH
    // - else if batchResizeOn -> use batchResizeW/H
    // - else no resize
    let resizeOn = false;
    let w: number | null = null;
    let h: number | null = null;

    if (it.oResizeOn === true) {
      resizeOn = true;
      w = it.oW ?? this.batchResizeW();
      h = it.oH ?? this.batchResizeH();
    } else if (this.batchResizeOn()) {
      resizeOn = true;
      w = this.batchResizeW();
      h = this.batchResizeH();
    }

    return {
      format,
      maxBytes,
      resizeOn,
      w,
      h,
      startQuality: this.clamp(this.quality() / 100, 0.05, 1),
    };
  }

  // -------------------------
  // Core batch compression with:
  // - format convert
  // - optional resize
  // - optional target maxBytes (best-effort via lowering quality)
  // -------------------------
  private compressFileToBlobWithSettings(
    f: File,
    settings: {
      format: OutFormat;
      maxBytes: number | null;
      resizeOn: boolean;
      w: number | null;
      h: number | null;
      startQuality: number;
    }
  ): Promise<{ blob: Blob; w: number; h: number }> {
    const url = URL.createObjectURL(f);

    return this.loadImage(url)
      .then(async (img) => {
        const targetW = settings.resizeOn ? (settings.w || img.naturalWidth) : img.naturalWidth;
        const targetH = settings.resizeOn ? (settings.h || img.naturalHeight) : img.naturalHeight;

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(targetW));
        canvas.height = Math.max(1, Math.round(targetH));

        const ctx = canvas.getContext('2d', { alpha: true });
        if (!ctx) throw new Error('Canvas not supported');

        // @ts-ignore
        ctx.imageSmoothingEnabled = true;
        // @ts-ignore
        ctx.imageSmoothingQuality = 'high';

        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        const mime = settings.format;

        // If no maxBytes, do single pass with startQuality
        if (!settings.maxBytes) {
          const blob = await this.canvasToBlob(canvas, mime, settings.startQuality);
          return { blob, w: canvas.width, h: canvas.height };
        }

        // maxBytes: best-effort loop (only meaningful for jpeg/webp)
        // PNG ignores quality, so we try once and accept size.
        if (mime === 'image/png') {
          const blob = await this.canvasToBlob(canvas, mime, settings.startQuality);
          return { blob, w: canvas.width, h: canvas.height };
        }

        let q = settings.startQuality;
        let bestBlob: Blob | null = null;

        // Try up to ~10 steps
        for (let tries = 0; tries < 10; tries++) {
          const b = await this.canvasToBlob(canvas, mime, q);
          bestBlob = b;

          if (b.size <= settings.maxBytes) break;

          // reduce quality
          q = this.clamp(q - 0.08, 0.12, 1);
          if (q <= 0.12) break;
        }

        if (!bestBlob) throw new Error('Compression failed');
        return { blob: bestBlob, w: canvas.width, h: canvas.height };
      })
      .finally(() => {
        URL.revokeObjectURL(url);
      });
  }
}
