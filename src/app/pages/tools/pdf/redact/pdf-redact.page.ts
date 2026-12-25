/// <reference lib="dom" />

import { CommonModule } from '@angular/common';
import { Component, ElementRef, ViewChild, computed, signal } from '@angular/core';
import { RouterModule } from '@angular/router';
import { PDFJS_WORKER_SRC } from '../../../../core/pdf/pdfjs-worker';
import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument, rgb } from 'pdf-lib';

(pdfjsLib as any).GlobalWorkerOptions.workerSrc = PDFJS_WORKER_SRC;

interface RedactRect { id: string; pageIndex: number; x: number; y: number; w: number; h: number; }

const uid = () => Math.random().toString(16).slice(2) + Date.now().toString(16);

@Component({
  standalone: true,
  selector: 'app-pdf-redact',
  imports: [CommonModule, RouterModule],
  templateUrl: './pdf-redact.page.html',
  styleUrls: ['./pdf-redact.page.scss'],
})
export class PdfRedactPage {
  @ViewChild('renderCanvas') renderCanvasRef?: ElementRef<HTMLCanvasElement>;
  @ViewChild('overlayCanvas') overlayCanvasRef?: ElementRef<HTMLCanvasElement>;

  file = signal<File | null>(null);
  fileName = signal('');
  fileSize = signal(0);
  pageCount = signal(0);
  currentPage = signal(0);
  busy = signal(false);
  done = signal(false);
  error = signal('');
  progressPct = signal(0);
  statusText = signal('');
  outBlob = signal<Blob | null>(null);
  rects = signal<RedactRect[]>([]);
  currentDragRect = signal<{ left: number; top: number; width: number; height: number } | null>(null);

  pageRects = computed(() => this.rects().filter(r => r.pageIndex === this.currentPage()));

  private pdfBytes: Uint8Array | null = null;
  private docPdfJs: any = null;
  private renderScale = 1;
  private dragging = false;
  private dragStart = { x: 0, y: 0 };
  private pdfPageW = 0;
  private pdfPageH = 0;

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
    this.rects.set([]);
    this.currentPage.set(0);
    this.error.set('');

    const buf = await f.arrayBuffer();
    this.pdfBytes = new Uint8Array(buf);

    try {
      // pdf.js transfers the underlying ArrayBuffer to its worker when given
      // a typed array, which detaches it (zero-length) on the main thread.
      // Pass a separate copy so this.pdfBytes stays intact for export().
      this.docPdfJs = await (pdfjsLib as any).getDocument({ data: this.pdfBytes.slice() }).promise;
      this.pageCount.set(this.docPdfJs.numPages);
      await new Promise<void>(r => setTimeout(r, 60));
      await this.renderPage(0);
    } catch (e: any) {
      this.error.set('Error loading PDF: ' + (e?.message || e));
    }
  }

  async renderPage(pageIndex: number) {
    if (!this.docPdfJs) return;
    const page = await this.docPdfJs.getPage(pageIndex + 1);
    const renderCanvas = this.renderCanvasRef?.nativeElement;
    const overlayCanvas = this.overlayCanvasRef?.nativeElement;
    if (!renderCanvas || !overlayCanvas) return;

    const displayW = renderCanvas.parentElement?.clientWidth || 600;
    const vp1 = page.getViewport({ scale: 1 });
    const scale = Math.max(0.5, displayW / vp1.width);
    this.renderScale = scale;
    this.pdfPageW = vp1.width;
    this.pdfPageH = vp1.height;

    const vp = page.getViewport({ scale });
    renderCanvas.width = Math.floor(vp.width);
    renderCanvas.height = Math.floor(vp.height);
    overlayCanvas.width = Math.floor(vp.width);
    overlayCanvas.height = Math.floor(vp.height);

    const ctx = renderCanvas.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, renderCanvas.width, renderCanvas.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;

    this.drawOverlay();
  }

  private drawOverlay() {
    const canvas = this.overlayCanvasRef?.nativeElement;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (const rect of this.pageRects()) {
      // convert PDF points to canvas pixels
      const cx = rect.x * this.renderScale;
      const cy = (this.pdfPageH - rect.y - rect.h) * this.renderScale;
      const cw = rect.w * this.renderScale;
      const ch = rect.h * this.renderScale;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(cx, cy, cw, ch);
      ctx.strokeStyle = 'rgba(220,38,38,0.9)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(cx, cy, cw, ch);
    }
  }

  onMouseDown(ev: MouseEvent) {
    const canvas = this.overlayCanvasRef?.nativeElement;
    if (!canvas) return;
    const r = canvas.getBoundingClientRect();
    const scaleX = canvas.width / r.width;
    const scaleY = canvas.height / r.height;
    this.dragging = true;
    this.dragStart = {
      x: (ev.clientX - r.left) * scaleX,
      y: (ev.clientY - r.top) * scaleY,
    };
    this.currentDragRect.set(null);
  }

  onMouseMove(ev: MouseEvent) {
    if (!this.dragging) return;
    const canvas = this.overlayCanvasRef?.nativeElement;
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
    this.currentDragRect.set({
      left: (x / canvas.width) * 100,
      top: (y / canvas.height) * 100,
      width: (w / canvas.width) * 100,
      height: (h / canvas.height) * 100,
    });
  }

  onMouseUp(ev: MouseEvent) {
    if (!this.dragging) return;
    this.dragging = false;
    const canvas = this.overlayCanvasRef?.nativeElement;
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

    this.currentDragRect.set(null);
    if (pw < 5 || ph < 5) return;

    // convert canvas pixels → PDF points (PDF y is bottom-up)
    const pdfX = px / this.renderScale;
    const pdfY = this.pdfPageH - (py / this.renderScale) - (ph / this.renderScale);
    const pdfW = pw / this.renderScale;
    const pdfH = ph / this.renderScale;

    this.rects.update(rects => [...rects, {
      id: uid(),
      pageIndex: this.currentPage(),
      x: pdfX,
      y: pdfY,
      w: pdfW,
      h: pdfH,
    }]);
    this.drawOverlay();
  }

  removeRect(id: string) {
    this.rects.update(rects => rects.filter(r => r.id !== id));
    this.drawOverlay();
  }

  async prevPage() {
    if (this.currentPage() <= 0) return;
    this.currentPage.update(p => p - 1);
    await new Promise<void>(r => setTimeout(r, 20));
    await this.renderPage(this.currentPage());
  }

  async nextPage() {
    if (this.currentPage() >= this.pageCount() - 1) return;
    this.currentPage.update(p => p + 1);
    await new Promise<void>(r => setTimeout(r, 20));
    await this.renderPage(this.currentPage());
  }

  async applyRedactions() {
    if (!this.pdfBytes || !this.rects().length || this.busy()) return;
    this.busy.set(true);
    this.done.set(false);
    this.error.set('');
    this.progressPct.set(0);
    this.statusText.set('Loading PDF…');

    try {
      const pdfDoc = await PDFDocument.load(this.pdfBytes, { ignoreEncryption: true });
      const pages = pdfDoc.getPages();
      const allRects = this.rects();

      for (let i = 0; i < pages.length; i++) {
        const pageRects = allRects.filter(r => r.pageIndex === i);
        if (!pageRects.length) continue;

        this.progressPct.set(Math.round((i / pages.length) * 90));
        this.statusText.set(`Redacting page ${i + 1}…`);
        await new Promise(r => setTimeout(r, 0));

        const page = pages[i];
        const { height: pdfH } = page.getSize();

        for (const rect of pageRects) {
          page.drawRectangle({
            x: rect.x,
            y: rect.y,
            width: rect.w,
            height: rect.h,
            color: rgb(0, 0, 0),
          });
        }
      }

      this.progressPct.set(95);
      this.statusText.set('Saving…');
      await new Promise(r => setTimeout(r, 20));
      const saved = await pdfDoc.save();
      this.outBlob.set(new Blob([saved], { type: 'application/pdf' }));
      this.progressPct.set(100);
      this.done.set(true);
    } catch (e: any) {
      this.error.set('Redaction failed: ' + (e?.message || e));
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
    a.download = `redacted-${base}.pdf`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  reset() {
    this.file.set(null);
    this.fileName.set('');
    this.fileSize.set(0);
    this.pageCount.set(0);
    this.currentPage.set(0);
    this.done.set(false);
    this.error.set('');
    this.progressPct.set(0);
    this.statusText.set('');
    this.outBlob.set(null);
    this.rects.set([]);
    this.currentDragRect.set(null);
    this.pdfBytes = null;
    this.docPdfJs = null;
  }

  closeModal() { if (this.done()) this.busy.set(false); }
}
