import { CommonModule } from '@angular/common';
import { Component, signal, computed } from '@angular/core';
import { RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';

interface SheetPreview { name: string; rows: string[][]; totalRows: number; }

@Component({
  standalone: true,
  selector: 'app-excel-to-pdf',
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: './excel-to-pdf.page.html',
  styleUrls: ['./excel-to-pdf.page.scss'],
})
export class ExcelToPdfPage {
  file = signal<File | null>(null);
  fileName = signal('');
  fileSize = signal(0);
  sheets = signal<SheetPreview[]>([]);
  busy = signal(false);
  done = signal(false);
  error = signal('');
  progressPct = signal(0);
  statusText = signal('');
  fontSize = signal(9);
  orientation = signal<'p' | 'l'>('l');
  selectedSheets = signal<Set<string>>(new Set());

  private outBlob: Blob | null = null;
  private outName = '';

  prettyBytes(b: number): string {
    if (b < 1024) return b + 'B';
    if (b < 1048576) return (b / 1024).toFixed(1) + 'KB';
    return (b / 1048576).toFixed(1) + 'MB';
  }

  onDragOver(ev: DragEvent) { ev.preventDefault(); ev.stopPropagation(); }
  onDrop(ev: DragEvent) {
    ev.preventDefault(); ev.stopPropagation();
    const files = ev.dataTransfer?.files;
    if (files?.length) this.loadFile(files[0]);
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
    this.error.set('');
    this.outBlob = null;
    this.outName = '';

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target!.result as ArrayBuffer);
        const wb = XLSX.read(data, { type: 'array' });
        const previews: SheetPreview[] = wb.SheetNames.map(name => {
          const ws = wb.Sheets[name];
          const rows: string[][] = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' }) as string[][];
          return { name, rows: rows.slice(0, 6), totalRows: rows.length };
        });
        this.sheets.set(previews);
        this.selectedSheets.set(new Set(wb.SheetNames));
      } catch (err: any) {
        this.error.set('Failed to read file: ' + (err?.message || err));
      }
    };
    reader.readAsArrayBuffer(f);
  }

  toggleSheet(name: string) {
    const s = new Set(this.selectedSheets());
    if (s.has(name)) { s.delete(name); } else { s.add(name); }
    this.selectedSheets.set(s);
  }

  isSheetSelected(name: string) { return this.selectedSheets().has(name); }

  async convert() {
    if (!this.file() || this.sheets().length === 0 || this.busy()) return;
    this.busy.set(true);
    this.done.set(false);
    this.error.set('');
    this.progressPct.set(0);
    this.statusText.set('Parsing sheets…');

    try {
      await new Promise(r => setTimeout(r, 10));
      const buf = await this.file()!.arrayBuffer();
      const data = new Uint8Array(buf);
      const wb = XLSX.read(data, { type: 'array' });

      const selected = wb.SheetNames.filter(n => this.selectedSheets().has(n));
      if (selected.length === 0) { this.error.set('No sheets selected.'); this.busy.set(false); return; }

      const orient = this.orientation();
      const fs = this.fontSize();
      const doc = new jsPDF({ orientation: orient === 'l' ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' });
      const pageW = doc.internal.pageSize.getWidth();
      const pageH = doc.internal.pageSize.getHeight();
      const margin = 36;

      for (let si = 0; si < selected.length; si++) {
        const sheetName = selected[si];
        this.statusText.set(`Converting sheet: ${sheetName}…`);
        this.progressPct.set(Math.round((si / selected.length) * 85));
        await new Promise(r => setTimeout(r, 0));

        const ws = wb.Sheets[sheetName];
        const rows: string[][] = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' }) as string[][];

        if (si > 0) doc.addPage();

        // Sheet title
        doc.setFontSize(fs + 4);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(30, 30, 30);
        doc.text(sheetName, margin, margin + 16);

        if (rows.length === 0) continue;

        const header = rows[0].map(c => String(c ?? ''));
        const dataRows = rows.slice(1);
        const colCount = header.length || 1;
        const colW = Math.max(40, (pageW - margin * 2) / colCount);
        let y = margin + 36;

        // Header row
        doc.setFillColor(59, 130, 246);
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(fs);
        doc.setFont('helvetica', 'bold');
        doc.rect(margin, y, pageW - margin * 2, fs + 8, 'F');
        header.forEach((cell, ci) => {
          doc.text(String(cell).slice(0, 30), margin + ci * colW + 4, y + fs + 1, { maxWidth: colW - 6 });
        });
        y += fs + 10;

        // Data rows
        doc.setFont('helvetica', 'normal');
        for (let ri = 0; ri < dataRows.length; ri++) {
          if (y > pageH - margin - 20) { doc.addPage(); y = margin; }
          const row = dataRows[ri];
          if (ri % 2 === 0) {
            doc.setFillColor(240, 240, 245);
            doc.rect(margin, y - fs + 1, pageW - margin * 2, fs + 6, 'F');
          }
          doc.setTextColor(30, 30, 30);
          doc.setFontSize(fs);
          for (let ci = 0; ci < colCount; ci++) {
            const cell = String(row[ci] ?? '').slice(0, 40);
            doc.text(cell, margin + ci * colW + 4, y + 2, { maxWidth: colW - 6 });
          }
          y += fs + 6;
        }
      }

      this.progressPct.set(95);
      this.statusText.set('Finalising PDF…');
      await new Promise(r => setTimeout(r, 20));

      const blob = doc.output('blob');
      this.outBlob = blob;
      const base = this.fileName().replace(/\.[^/.]+$/, '');
      this.outName = `${base}.pdf`;
      this.progressPct.set(100);
      this.done.set(true);
    } catch (err: any) {
      this.error.set('Conversion failed: ' + (err?.message || err));
    } finally {
      this.busy.set(false);
    }
  }

  download() {
    if (!this.outBlob) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(this.outBlob);
    a.download = this.outName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  reset() {
    this.file.set(null);
    this.fileName.set('');
    this.fileSize.set(0);
    this.sheets.set([]);
    this.done.set(false);
    this.error.set('');
    this.progressPct.set(0);
    this.statusText.set('');
    this.outBlob = null;
    this.outName = '';
    this.selectedSheets.set(new Set());
  }

  closeModal() { if (this.done()) this.busy.set(false); }
}
