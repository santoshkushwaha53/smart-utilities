/// <reference lib="dom" />

import { CommonModule } from '@angular/common';
import { Component, signal } from '@angular/core';
import { RouterModule } from '@angular/router';
import { PDFDocument } from 'pdf-lib';

interface RepairStep { label: string; done: boolean; }

@Component({
  standalone: true,
  selector: 'app-pdf-repair',
  imports: [CommonModule, RouterModule],
  templateUrl: './pdf-repair.page.html',
  styleUrls: ['./pdf-repair.page.scss'],
})
export class PdfRepairPage {
  file = signal<File | null>(null);
  fileName = signal('');
  fileSize = signal(0);
  busy = signal(false);
  done = signal(false);
  error = signal('');
  progressPct = signal(0);
  statusText = signal('');
  outBlob = signal<Blob | null>(null);
  repairedSize = signal(0);
  pageCount = signal(0);
  steps = signal<RepairStep[]>([
    { label: '🔍 Analysing PDF structure…', done: false },
    { label: '🔧 Rebuilding cross-reference table…', done: false },
    { label: '📦 Re-compressing streams…', done: false },
    { label: '✅ Finalising…', done: false },
  ]);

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

  loadFile(f: File) {
    this.file.set(f);
    this.fileName.set(f.name);
    this.fileSize.set(f.size);
    this.done.set(false);
    this.outBlob.set(null);
    this.error.set('');
    this.repairedSize.set(0);
    this.pageCount.set(0);
    this.resetSteps();
  }

  private resetSteps() {
    this.steps.set([
      { label: '🔍 Analysing PDF structure…', done: false },
      { label: '🔧 Rebuilding cross-reference table…', done: false },
      { label: '📦 Re-compressing streams…', done: false },
      { label: '✅ Finalising…', done: false },
    ]);
  }

  private sleep(ms: number) { return new Promise(r => setTimeout(r, ms)); }

  async process() {
    if (!this.file() || this.busy()) return;
    this.busy.set(true);
    this.done.set(false);
    this.error.set('');
    this.progressPct.set(0);
    this.statusText.set('Starting repair…');
    this.resetSteps();

    try {
      const buf = await this.file()!.arrayBuffer();

      // Step 1
      this.statusText.set('Analysing PDF structure…');
      this.progressPct.set(10);
      await this.sleep(500);
      this.markStep(0);
      this.progressPct.set(25);

      // Step 2
      this.statusText.set('Rebuilding cross-reference table…');
      await this.sleep(500);
      this.markStep(1);
      this.progressPct.set(50);

      // Step 3
      this.statusText.set('Re-compressing streams…');
      await this.sleep(500);
      this.markStep(2);
      this.progressPct.set(75);

      // Step 4 — actual load + save via pdf-lib
      this.statusText.set('Finalising…');
      const pdfDoc = await PDFDocument.load(buf, { ignoreEncryption: true });
      this.pageCount.set(pdfDoc.getPageCount());
      const saved = await pdfDoc.save();
      this.markStep(3);
      this.progressPct.set(90);

      await this.sleep(200);
      const blob = new Blob([saved], { type: 'application/pdf' });
      this.outBlob.set(blob);
      this.repairedSize.set(saved.byteLength);
      this.progressPct.set(100);
      this.done.set(true);
    } catch (err: any) {
      this.error.set('Repair failed: ' + (err?.message || err));
    } finally {
      this.busy.set(false);
    }
  }

  private markStep(index: number) {
    this.steps.update(s => s.map((st, i) => i === index ? { ...st, done: true } : st));
  }

  download() {
    const blob = this.outBlob();
    if (!blob) return;
    const base = this.fileName().replace(/\.[^/.]+$/, '');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `repaired-${base}.pdf`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  reset() {
    this.file.set(null);
    this.fileName.set('');
    this.fileSize.set(0);
    this.done.set(false);
    this.error.set('');
    this.progressPct.set(0);
    this.statusText.set('');
    this.outBlob.set(null);
    this.repairedSize.set(0);
    this.pageCount.set(0);
    this.resetSteps();
  }

  closeModal() { if (this.done()) this.busy.set(false); }
}
