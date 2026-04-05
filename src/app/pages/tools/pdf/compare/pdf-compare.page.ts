/// <reference lib="dom" />

import { CommonModule } from '@angular/common';
import { AfterViewInit, Component, ElementRef, ViewChild, signal } from '@angular/core';
import { RouterModule } from '@angular/router';
import * as pdfjsLib from 'pdfjs-dist';

const PDFJS_WORKER_SRC = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
(pdfjsLib as any).GlobalWorkerOptions.workerSrc = PDFJS_WORKER_SRC;

@Component({
  standalone: true,
  selector: 'app-pdf-compare',
  imports: [CommonModule, RouterModule],
  templateUrl: './pdf-compare.page.html',
  styleUrls: ['./pdf-compare.page.scss'],
})
export class PdfComparePage {
  @ViewChild('canvasA') canvasARef?: ElementRef<HTMLCanvasElement>;
  @ViewChild('canvasB') canvasBRef?: ElementRef<HTMLCanvasElement>;

  fileA = signal<File | null>(null);
  fileB = signal<File | null>(null);
  pageA = signal(1);
  pageB = signal(1);
  totalA = signal(0);
  totalB = signal(0);
  loadingA = signal(false);
  loadingB = signal(false);
  error = signal('');

  private docA: any = null;
  private docB: any = null;

  prettyBytes(b: number): string {
    if (b < 1024) return b + 'B';
    if (b < 1048576) return (b / 1024).toFixed(1) + 'KB';
    return (b / 1048576).toFixed(1) + 'MB';
  }

  onDragOverA(ev: DragEvent) { ev.preventDefault(); ev.stopPropagation(); }
  onDragOverB(ev: DragEvent) { ev.preventDefault(); ev.stopPropagation(); }

  onDropA(ev: DragEvent) {
    ev.preventDefault(); ev.stopPropagation();
    const f = ev.dataTransfer?.files?.[0];
    if (f) this.loadFileA(f);
  }
  onDropB(ev: DragEvent) {
    ev.preventDefault(); ev.stopPropagation();
    const f = ev.dataTransfer?.files?.[0];
    if (f) this.loadFileB(f);
  }

  onPickA(ev: Event) {
    const f = (ev.target as HTMLInputElement).files?.[0];
    (ev.target as HTMLInputElement).value = '';
    if (f) this.loadFileA(f);
  }
  onPickB(ev: Event) {
    const f = (ev.target as HTMLInputElement).files?.[0];
    (ev.target as HTMLInputElement).value = '';
    if (f) this.loadFileB(f);
  }

  async loadFileA(f: File) {
    this.fileA.set(f);
    this.loadingA.set(true);
    this.error.set('');
    try {
      const buf = await f.arrayBuffer();
      this.docA = await (pdfjsLib as any).getDocument({ data: buf }).promise;
      this.totalA.set(this.docA.numPages);
      this.pageA.set(1);
      await this.renderA();
    } catch (e: any) {
      this.error.set('Error loading PDF A: ' + (e?.message || e));
    } finally {
      this.loadingA.set(false);
    }
  }

  async loadFileB(f: File) {
    this.fileB.set(f);
    this.loadingB.set(true);
    this.error.set('');
    try {
      const buf = await f.arrayBuffer();
      this.docB = await (pdfjsLib as any).getDocument({ data: buf }).promise;
      this.totalB.set(this.docB.numPages);
      this.pageB.set(1);
      await this.renderB();
    } catch (e: any) {
      this.error.set('Error loading PDF B: ' + (e?.message || e));
    } finally {
      this.loadingB.set(false);
    }
  }

  async renderA() {
    if (!this.docA || !this.canvasARef) return;
    const canvas = this.canvasARef.nativeElement;
    await this.renderPageToCanvas(this.docA, this.pageA(), canvas);
  }

  async renderB() {
    if (!this.docB || !this.canvasBRef) return;
    const canvas = this.canvasBRef.nativeElement;
    await this.renderPageToCanvas(this.docB, this.pageB(), canvas);
  }

  private async renderPageToCanvas(doc: any, pageNum: number, canvas: HTMLCanvasElement) {
    const page = await doc.getPage(pageNum);
    const scale = Math.min(2, (canvas.parentElement?.clientWidth || 600) / page.getViewport({ scale: 1 }).width);
    const viewport = page.getViewport({ scale: Math.max(1, scale) });
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
  }

  async prevA() {
    if (this.pageA() <= 1) return;
    this.pageA.update(p => p - 1);
    await this.renderA();
  }
  async nextA() {
    if (this.pageA() >= this.totalA()) return;
    this.pageA.update(p => p + 1);
    await this.renderA();
  }
  async prevB() {
    if (this.pageB() <= 1) return;
    this.pageB.update(p => p - 1);
    await this.renderB();
  }
  async nextB() {
    if (this.pageB() >= this.totalB()) return;
    this.pageB.update(p => p + 1);
    await this.renderB();
  }
}
