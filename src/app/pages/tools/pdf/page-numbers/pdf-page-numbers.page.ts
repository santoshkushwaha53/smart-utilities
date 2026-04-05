/// <reference lib="dom" />

import { CommonModule } from '@angular/common';
import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const PDFJS_WORKER_SRC = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
(pdfjsLib as any).GlobalWorkerOptions.workerSrc = PDFJS_WORKER_SRC;

type Position = 'top-left' | 'top-center' | 'top-right' | 'bottom-left' | 'bottom-center' | 'bottom-right';
type Format = '1' | 'Page 1' | '1 / N' | 'Page 1 of N';

@Component({
  standalone: true,
  selector: 'app-pdf-page-numbers',
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: './pdf-page-numbers.page.html',
  styleUrls: ['./pdf-page-numbers.page.scss'],
})
export class PdfPageNumbersPage {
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

  position = signal<Position>('bottom-center');
  format = signal<Format>('1');
  fontSize = signal(12);
  startFrom = signal(1);
  color = signal('#666666');

  positions: Position[] = ['top-left', 'top-center', 'top-right', 'bottom-left', 'bottom-center', 'bottom-right'];
  formats: Format[] = ['1', 'Page 1', '1 / N', 'Page 1 of N'];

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
    this.error.set('');

    try {
      const buf = await f.arrayBuffer();
      const pdf = await (pdfjsLib as any).getDocument({ data: buf }).promise;
      this.pageCount.set(pdf.numPages);
    } catch {
      this.pageCount.set(0);
    }
  }

  formatLabel(pos: Position): string {
    return pos.replace('-', ' ').replace(/\b\w/g, c => c.toUpperCase());
  }

  private hexToRgb(hex: string): { r: number; g: number; b: number } {
    const n = parseInt(hex.replace('#', ''), 16);
    return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255 };
  }

  private buildLabel(pageNum: number, totalPages: number): string {
    const fmt = this.format();
    const n = pageNum + this.startFrom() - 1;
    if (fmt === '1') return `${n}`;
    if (fmt === 'Page 1') return `Page ${n}`;
    if (fmt === '1 / N') return `${n} / ${totalPages}`;
    return `Page ${n} of ${totalPages}`;
  }

  async process() {
    if (!this.file() || this.busy()) return;
    this.busy.set(true);
    this.done.set(false);
    this.error.set('');
    this.progressPct.set(0);
    this.statusText.set('Loading PDF…');

    try {
      const buf = await this.file()!.arrayBuffer();
      const pdfDoc = await PDFDocument.load(buf, { ignoreEncryption: true });
      const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
      const pages = pdfDoc.getPages();
      const total = pages.length;
      const c = this.hexToRgb(this.color());
      const fs = this.fontSize();
      const pos = this.position();

      for (let i = 0; i < total; i++) {
        this.progressPct.set(Math.round((i / total) * 90));
        this.statusText.set(`Numbering page ${i + 1} of ${total}…`);
        await new Promise(r => setTimeout(r, 0));

        const page = pages[i];
        const { width, height } = page.getSize();
        const label = this.buildLabel(i + 1, total);
        const textWidth = font.widthOfTextAtSize(label, fs);
        const margin = 28;

        let x: number;
        let y: number;

        if (pos.includes('left')) x = margin;
        else if (pos.includes('right')) x = width - textWidth - margin;
        else x = (width - textWidth) / 2;

        if (pos.startsWith('top')) y = height - margin - fs;
        else y = margin;

        page.drawText(label, { x, y, size: fs, font, color: rgb(c.r, c.g, c.b) });
      }

      this.progressPct.set(95);
      this.statusText.set('Saving…');
      await new Promise(r => setTimeout(r, 20));
      const saved = await pdfDoc.save();
      this.outBlob.set(new Blob([saved], { type: 'application/pdf' }));
      this.progressPct.set(100);
      this.done.set(true);
    } catch (err: any) {
      this.error.set('Failed: ' + (err?.message || err));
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
    a.download = `paged-${base}.pdf`;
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
  }

  closeModal() { if (this.done()) this.busy.set(false); }
}
