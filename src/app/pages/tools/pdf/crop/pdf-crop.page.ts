/// <reference lib="dom" />

import { CommonModule } from '@angular/common';
import { Component, ElementRef, ViewChild, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { PDFJS_WORKER_SRC } from '../../../../core/pdf/pdfjs-worker';
import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument } from 'pdf-lib';

(pdfjsLib as any).GlobalWorkerOptions.workerSrc = PDFJS_WORKER_SRC;

interface CropRect { x: number; y: number; w: number; h: number; }

@Component({
  standalone: true,
  selector: 'app-pdf-crop',
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: './pdf-crop.page.html',
  styleUrls: ['./pdf-crop.page.scss'],
})
export class PdfCropPage {
  @ViewChild('cropCanvas') cropCanvasRef?: ElementRef<HTMLCanvasElement>;

  file = signal<File | null>(null);
  fileName = signal('');
  fileSize = signal(0);
  pageCount = signal(0);
  busy = signal(false);
  done = signal(false);
  error = signal('');
  progressPct = signal(0);
  statusText = signal('');
  outBlob = signal<Blob | null>(null);
  cropRect = signal<CropRect | null>(null);
  applyToAll = signal(true);

  // pixel-space overlay rect for display
  overlayRect = signal<{ left: number; top: number; width: number; height: number } | null>(null);

  private pdfBytes: Uint8Array | null = null;
  private pdfPageWidth = 0;
  private pdfPageHeight = 0;
  private renderScale = 1;
  private dragging = false;
  private dragStart = { x: 0, y: 0 };

  prettyBytes(b: number): string {
    if (b < 1024) return b + 'B';
    if (b < 1048576) return (b / 1024).toFixed(1) + 'KB';
    return (b / 1048576).toFixed(1) + 'MB';
  }

  onDragOver(ev: DragEvent) { ev.preventDefault(); ev.stopPropagation(); }
  onDrop(ev: DragEvent) {
    ev.preventDefault(); ev.stopPropagation();
    const f = ev.dataTransfer?.files?.[0];
    if (f) this.loadFile(f);
  }
  onPick(ev: Event) {
    const f = (ev.target as HTMLInputElement).files?.[0];
    (ev.target as HTMLInputElement).value = '';
    if (f) this.loadFile(f);
  }

  async loadFile(f: File) {
    this.file.set(f);
    this.fileName.set(f.name);
    this.fileSize.set(f.size);
    this.done.set(false);
    this.outBlob.set(null);
    this.cropRect.set(null);
    this.overlayRect.set(null);
    this.error.set('');

    const buf = await f.arrayBuffer();
    this.pdfBytes = new Uint8Array(buf);

    try {
      // pdf.js transfers the underlying ArrayBuffer to its worker when given
      // a typed array, which detaches it (zero-length) on the main thread.
      // Pass a separate copy so this.pdfBytes stays intact for process().
      const previewCopy = this.pdfBytes.slice();
      const pdf = await (pdfjsLib as any).getDocument({ data: previewCopy }).promise;
      this.pageCount.set(pdf.numPages);
      const page = await pdf.getPage(1);
      const vp = page.getViewport({ scale: 1 });
      this.pdfPageWidth = vp.width;
      this.pdfPageHeight = vp.height;

      // render preview
      await new Promise<void>(r => setTimeout(r, 50));
      const canvas = this.cropCanvasRef?.nativeElement;
      if (!canvas) return;
      const displayW = canvas.parentElement?.clientWidth || 600;
      const scale = displayW / vp.width;
      this.renderScale = scale;
      const viewport = page.getViewport({ scale });
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport }).promise;
    } catch (e: any) {
      this.error.set('Preview failed: ' + (e?.message || e));
    }
  }

  onMouseDown(ev: MouseEvent) {
    const canvas = this.cropCanvasRef?.nativeElement;
    if (!canvas) return;
    const r = canvas.getBoundingClientRect();
    const scaleX = canvas.width / r.width;
    const scaleY = canvas.height / r.height;
    this.dragging = true;
    this.dragStart = {
      x: (ev.clientX - r.left) * scaleX,
      y: (ev.clientY - r.top) * scaleY,
    };
    this.overlayRect.set(null);
  }

  onMouseMove(ev: MouseEvent) {
    if (!this.dragging) return;
    const canvas = this.cropCanvasRef?.nativeElement;
    if (!canvas) return;
    const r = canvas.getBoundingClientRect();
    const scaleX = canvas.width / r.width;
    const scaleY = canvas.height / r.height;
    const curX = (ev.clientX - r.left) * scaleX;
    const curY = (ev.clientY - r.top) * scaleY;
    const x = Math.min(this.dragStart.x, curX);
    const y = Math.min(this.dragStart.y, curY);
    const w = Math.abs(curX - this.dragStart.x);
    const h = Math.abs(curY - this.dragStart.y);
    // convert to display % for CSS overlay
    this.overlayRect.set({
      left: (x / canvas.width) * 100,
      top: (y / canvas.height) * 100,
      width: (w / canvas.width) * 100,
      height: (h / canvas.height) * 100,
    });
  }

  onMouseUp(ev: MouseEvent) {
    if (!this.dragging) return;
    this.dragging = false;
    const canvas = this.cropCanvasRef?.nativeElement;
    if (!canvas) return;
    const r = canvas.getBoundingClientRect();
    const scaleX = canvas.width / r.width;
    const scaleY = canvas.height / r.height;
    const curX = (ev.clientX - r.left) * scaleX;
    const curY = (ev.clientY - r.top) * scaleY;

    const px = Math.min(this.dragStart.x, curX);
    const py = Math.min(this.dragStart.y, curY);
    const pw = Math.abs(curX - this.dragStart.x);
    const ph = Math.abs(curY - this.dragStart.y);

    if (pw < 5 || ph < 5) { this.cropRect.set(null); this.overlayRect.set(null); return; }

    // convert canvas pixels → PDF points
    const pdfX = (px / this.renderScale);
    const pdfY = (py / this.renderScale);
    const pdfW = (pw / this.renderScale);
    const pdfH = (ph / this.renderScale);

    this.cropRect.set({ x: pdfX, y: pdfY, w: pdfW, h: pdfH });
  }

  async process() {
    if (!this.pdfBytes || !this.cropRect() || this.busy()) return;
    this.busy.set(true);
    this.done.set(false);
    this.error.set('');
    this.progressPct.set(0);
    this.statusText.set('Loading PDF…');

    try {
      const pdfDoc = await PDFDocument.load(this.pdfBytes, { ignoreEncryption: true });
      const pages = pdfDoc.getPages();
      const rect = this.cropRect()!;
      const total = pages.length;

      const pagesToCrop = this.applyToAll() ? pages : [pages[0]];

      for (let i = 0; i < pagesToCrop.length; i++) {
        this.progressPct.set(Math.round((i / pagesToCrop.length) * 90));
        this.statusText.set(`Cropping page ${i + 1}…`);
        await new Promise(r => setTimeout(r, 0));

        const page = pagesToCrop[i];
        const { height: pdfH } = page.getSize();
        // PDF y-axis is bottom-up
        const pdfCropY = pdfH - rect.y - rect.h;
        page.setCropBox(rect.x, pdfCropY, rect.w, rect.h);
      }

      this.progressPct.set(95);
      this.statusText.set('Saving…');
      await new Promise(r => setTimeout(r, 20));
      const saved = await pdfDoc.save();
      this.outBlob.set(new Blob([saved], { type: 'application/pdf' }));
      this.progressPct.set(100);
      this.done.set(true);
    } catch (e: any) {
      this.error.set('Crop failed: ' + (e?.message || e));
    } finally {
      this.busy.set(false);
    }
  }

  download() {
    const blob = this.outBlob();
    if (!blob) return;
    const base = this.fileName().replace(/\.[^/.]+$/, '');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `cropped-${base}.pdf`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  reset() {
    this.file.set(null);
    this.fileName.set('');
    this.fileSize.set(0);
    this.pageCount.set(0);
    this.done.set(false);
    this.error.set('');
    this.progressPct.set(0);
    this.statusText.set('');
    this.outBlob.set(null);
    this.cropRect.set(null);
    this.overlayRect.set(null);
    this.pdfBytes = null;
  }

  closeModal() { if (this.done()) this.busy.set(false); }
}
