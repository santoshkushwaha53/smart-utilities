/// <reference lib="dom" />

import { CommonModule } from '@angular/common';
import { Component, signal } from '@angular/core';
import { RouterModule } from '@angular/router';
import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument } from 'pdf-lib';

const PDFJS_WORKER_SRC = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
(pdfjsLib as any).GlobalWorkerOptions.workerSrc = PDFJS_WORKER_SRC;

interface PageItem {
  id: string;
  pdfIndex: number;
  pdfName: string;
  pageIndex: number;
  thumbUrl: string;
}

const uid = () => Math.random().toString(16).slice(2) + Date.now().toString(16);

@Component({
  standalone: true,
  selector: 'app-pdf-reorganize',
  imports: [CommonModule, RouterModule],
  templateUrl: './pdf-reorganize.page.html',
  styleUrls: ['./pdf-reorganize.page.scss'],
})
export class PdfReorganizePage {
  files = signal<File[]>([]);
  pages = signal<PageItem[]>([]);
  busy = signal(false);
  done = signal(false);
  error = signal('');
  progressPct = signal(0);
  statusText = signal('');
  thumbLoading = signal(false);
  outBlob = signal<Blob | null>(null);

  private dragFromIndex = -1;
  private dragOverIndex = -1;
  private filesBytesCache = new Map<number, ArrayBuffer>();

  prettyBytes(b: number): string {
    if (b < 1024) return b + 'B';
    if (b < 1048576) return (b / 1024).toFixed(1) + 'KB';
    return (b / 1048576).toFixed(1) + 'MB';
  }

  totalSize() { return this.files().reduce((a, f) => a + f.size, 0); }

  onDragOver(ev: DragEvent) { ev.preventDefault(); ev.stopPropagation(); }
  onDrop(ev: DragEvent) {
    ev.preventDefault(); ev.stopPropagation();
    const dropped = Array.from(ev.dataTransfer?.files || []).filter(f => f.type === 'application/pdf');
    if (dropped.length) this.addFiles(dropped);
  }
  onPick(ev: Event) {
    const picked = Array.from((ev.target as HTMLInputElement).files || []).filter(f => f.type === 'application/pdf');
    (ev.target as HTMLInputElement).value = '';
    if (picked.length) this.addFiles(picked);
  }

  async addFiles(newFiles: File[]) {
    const startIndex = this.files().length;
    this.files.update(f => [...f, ...newFiles]);
    this.thumbLoading.set(true);
    this.done.set(false);
    this.outBlob.set(null);

    for (let fi = 0; fi < newFiles.length; fi++) {
      const f = newFiles[fi];
      const pdfIndex = startIndex + fi;
      try {
        const buf = await f.arrayBuffer();
        this.filesBytesCache.set(pdfIndex, buf);
        const pdf = await (pdfjsLib as any).getDocument({ data: new Uint8Array(buf) }).promise;
        for (let pi = 0; pi < pdf.numPages; pi++) {
          const page = await pdf.getPage(pi + 1);
          const vp = page.getViewport({ scale: 0.3 });
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.floor(vp.width));
          canvas.height = Math.max(1, Math.floor(vp.height));
          const ctx = canvas.getContext('2d')!;
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport: vp }).promise;
          const thumbUrl = canvas.toDataURL('image/jpeg', 0.75);
          this.pages.update(pages => [...pages, {
            id: uid(),
            pdfIndex,
            pdfName: f.name,
            pageIndex: pi,
            thumbUrl,
          }]);
        }
      } catch (e: any) {
        this.error.set('Error reading ' + f.name + ': ' + (e?.message || e));
      }
    }
    this.thumbLoading.set(false);
  }

  removePage(id: string) {
    this.pages.update(pages => pages.filter(p => p.id !== id));
  }

  onThumbDragStart(index: number) { this.dragFromIndex = index; }
  onThumbDragOver(index: number, ev: DragEvent) {
    ev.preventDefault();
    this.dragOverIndex = index;
  }
  onThumbDrop(index: number) {
    if (this.dragFromIndex < 0 || this.dragFromIndex === index) return;
    this.pages.update(pages => {
      const arr = [...pages];
      const [moved] = arr.splice(this.dragFromIndex, 1);
      arr.splice(index, 0, moved);
      return arr;
    });
    this.dragFromIndex = -1;
    this.dragOverIndex = -1;
  }
  isDragOver(index: number) { return this.dragOverIndex === index; }

  async exportPdf() {
    if (!this.pages().length || this.busy()) return;
    this.busy.set(true);
    this.done.set(false);
    this.error.set('');
    this.progressPct.set(0);
    this.statusText.set('Building PDF…');

    try {
      const outDoc = await PDFDocument.create();
      const pages = this.pages();

      for (let i = 0; i < pages.length; i++) {
        this.progressPct.set(Math.round((i / pages.length) * 90));
        this.statusText.set(`Adding page ${i + 1} of ${pages.length}…`);
        await new Promise(r => setTimeout(r, 0));

        const item = pages[i];
        let buf = this.filesBytesCache.get(item.pdfIndex);
        if (!buf) {
          buf = await this.files()[item.pdfIndex].arrayBuffer();
          this.filesBytesCache.set(item.pdfIndex, buf);
        }
        const srcDoc = await PDFDocument.load(buf, { ignoreEncryption: true });
        const [copied] = await outDoc.copyPages(srcDoc, [item.pageIndex]);
        outDoc.addPage(copied);
      }

      this.progressPct.set(95);
      this.statusText.set('Saving…');
      await new Promise(r => setTimeout(r, 20));
      const saved = await outDoc.save();
      this.outBlob.set(new Blob([saved], { type: 'application/pdf' }));
      this.progressPct.set(100);
      this.done.set(true);
    } catch (e: any) {
      this.error.set('Export failed: ' + (e?.message || e));
    } finally {
      this.busy.set(false);
    }
  }

  download() {
    const blob = this.outBlob();
    if (!blob) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `reorganized-${Date.now()}.pdf`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  reset() {
    this.files.set([]);
    this.pages.set([]);
    this.done.set(false);
    this.error.set('');
    this.progressPct.set(0);
    this.statusText.set('');
    this.outBlob.set(null);
    this.filesBytesCache.clear();
  }

  closeModal() { if (this.done()) this.busy.set(false); }
}
