/* =========================================================
   FILE: src/app/pages/tools/office-tools/csv-to-excel/csv-to-excel.page.ts
   (FULL REPLACE)
   ========================================================= */

import { CommonModule } from '@angular/common';
import { Component, ElementRef, ViewChild, computed, signal } from '@angular/core';
import { RouterModule } from '@angular/router';
import * as XLSX from 'xlsx';

type SepMode = 'auto' | 'comma' | 'semicolon' | 'tab' | 'pipe';

@Component({
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './csv-to-excel.page.html',
  styleUrl: './csv-to-excel.page.scss',
})
export class CsvToExcelPage {
  @ViewChild('fileInput') fileInput?: ElementRef<HTMLInputElement>;

  brand = 'SmartUtilitiesAI';
  privacyLine = 'Runs locally in your browser — no uploads, privacy-first.';
  adsenseSafeNote = 'Educational & productivity tools only. No professional advice.';
  lastUpdated = 'Feb 14, 2026';

  // UI state
  dragging = signal(false);
  fileName = signal<string>('');
  csvText = signal<string>('');
  parseError = signal<string>('');

  // options
  sepMode = signal<SepMode>('auto');
  hasHeader = signal(true);
  sheetName = signal('Sheet1');

  // preview
  previewRowsLimit = 50;

  // --- separator ---
  sepChar = computed(() => {
    const mode = this.sepMode();
    if (mode === 'comma') return ',';
    if (mode === 'semicolon') return ';';
    if (mode === 'tab') return '\t';
    if (mode === 'pipe') return '|';
    return this.guessSeparator(this.csvText());
  });

  // --- validate sheet name ---
  safeSheetName = computed(() => this.makeSafeSheetName(this.sheetName()));

  // --- parse CSV -> table ---
  table = computed(() => {
    const text = this.csvText();
    this.parseError.set('');
    if (!text.trim()) return { headers: [] as string[], rows: [] as string[][] };

    try {
      const rows = this.parseCsv(text, this.sepChar());
      if (!rows.length) return { headers: [] as string[], rows: [] as string[][] };

      const maxCols = rows.reduce((m, r) => Math.max(m, r.length), 0);
      const norm = rows.map(r => this.padRow(r, maxCols));

      if (this.hasHeader()) {
        const hdr = norm[0].map((h, idx) => (h?.trim() ? h.trim() : `Column ${idx + 1}`));
        return { headers: hdr, rows: norm.slice(1) };
      }

      const headers = Array.from({ length: maxCols }, (_, i) => `Column ${i + 1}`);
      return { headers, rows: norm };
    } catch (e: any) {
      this.parseError.set(e?.message || 'Could not parse CSV.');
      return { headers: [] as string[], rows: [] as string[][] };
    }
  });

  preview = computed(() => {
    const t = this.table();
    return {
      headers: t.headers,
      rows: t.rows.slice(0, this.previewRowsLimit),
      totalRows: t.rows.length,
    };
  });

  canDownload = computed(() => {
    const t = this.table();
    return t.headers.length > 0 && (t.rows.length > 0 || this.hasHeader());
  });

  // -----------------------
  // File picker
  // -----------------------
  openPicker() {
    const el = this.fileInput?.nativeElement;
    if (!el) return;
    el.focus();
    el.click();
  }

  async onFileChange(ev: Event) {
    const input = ev.target as HTMLInputElement | null;
    const file = input?.files?.[0] || null;
    await this.onFilePicked(file);
    if (input) input.value = ''; // allow choosing same file again
  }

  async onFilePicked(file: File | null) {
    if (!file) return;

    // basic validation
    const nameOk = file.name.toLowerCase().endsWith('.csv');
    const typeOk =
      file.type === '' || // some browsers keep it empty
      file.type === 'text/csv' ||
      file.type === 'application/vnd.ms-excel' ||
      file.type.startsWith('text/');

    if (!nameOk && !typeOk) {
      this.parseError.set('Please choose a valid .csv file.');
      return;
    }

    this.fileName.set(file.name);
    this.parseError.set('');

    const text = await file.text();
    const clean = text.replace(/^\uFEFF/, ''); // strip UTF-8 BOM
    this.csvText.set(clean);
  }

  // Drag & Drop
  onDragOver(ev: DragEvent) {
    ev.preventDefault();
    this.dragging.set(true);
  }
  onDragLeave(ev: DragEvent) {
    ev.preventDefault();
    this.dragging.set(false);
  }
  async onDrop(ev: DragEvent) {
    ev.preventDefault();
    this.dragging.set(false);
    const f = ev.dataTransfer?.files?.[0] || null;
    await this.onFilePicked(f);
  }

  clearAll() {
    this.fileName.set('');
    this.csvText.set('');
    this.parseError.set('');
    this.sepMode.set('auto');
    this.hasHeader.set(true);
    this.sheetName.set('Sheet1');
  }

  // -----------------------
  // Download XLSX
  // -----------------------
  downloadXlsx() {
    const t = this.table();
    if (!t.headers.length) return;

    const aoa: any[][] = [t.headers, ...t.rows];

    const ws = XLSX.utils.aoa_to_sheet(aoa);

    // Optional: set some column widths based on header lengths
    try {
      const widths = t.headers.map(h => ({ wch: Math.min(Math.max((h || '').length + 2, 10), 40) }));
      (ws as any)['!cols'] = widths;
    } catch {}

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, this.safeSheetName());

    const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([out], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    const base = (this.fileName() || 'converted.csv').replace(/\.[^/.]+$/, '');
    this.downloadBlob(blob, `${base}.xlsx`);
  }

  private downloadBlob(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  // -----------------------
  // Helpers
  // -----------------------
  private padRow(row: string[], len: number) {
    if (row.length >= len) return row;
    return [...row, ...Array.from({ length: len - row.length }, () => '')];
  }

  private makeSafeSheetName(name: string) {
    // Excel restrictions: max 31 chars, cannot contain: : \ / ? * [ ]
    // cannot be empty
    const cleaned = (name || '')
      .trim()
      .replace(/[:\\\/\?\*\[\]]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 31);

    return cleaned || 'Sheet1';
  }

  private guessSeparator(text: string): string {
    const sample = text.split(/\r?\n/).slice(0, 15).join('\n');
    const candidates: { sep: string; score: number }[] = [
      { sep: ',', score: 0 },
      { sep: ';', score: 0 },
      { sep: '\t', score: 0 },
      { sep: '|', score: 0 },
    ];

    for (const c of candidates) {
      const rows = this.parseCsv(sample, c.sep);
      const lens = rows.filter(r => r.length > 1).map(r => r.length);
      if (!lens.length) continue;

      const avg = lens.reduce((a, b) => a + b, 0) / lens.length;
      const variance = lens.reduce((a, b) => a + (b - avg) ** 2, 0) / lens.length;
      const consistency = 1 / (1 + variance);
      const columnBonus = Math.min(avg / 6, 1);
      c.score = consistency + columnBonus;
    }

    candidates.sort((a, b) => b.score - a.score);
    return candidates[0]?.sep || ',';
  }

  /**
   * Quote-safe CSV parser.
   * - supports separators: , ; \t |
   * - supports quoted fields and escaped quotes ("")
   * - supports CRLF/LF
   */
  private parseCsv(input: string, sep: string): string[][] {
    const rows: string[][] = [];
    let row: string[] = [];
    let field = '';
    let inQuotes = false;

    const s = input.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

    for (let i = 0; i < s.length; i++) {
      const ch = s[i];

      if (inQuotes) {
        if (ch === '"') {
          const next = s[i + 1];
          if (next === '"') {
            field += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          field += ch;
        }
        continue;
      }

      if (ch === '"') {
        inQuotes = true;
        continue;
      }

      if (ch === sep) {
        row.push(field);
        field = '';
        continue;
      }

      if (ch === '\n') {
        row.push(field);
        field = '';
        // avoid trailing empty line
        if (row.length > 1 || row[0]?.trim() !== '') rows.push(row);
        row = [];
        continue;
      }

      field += ch;
    }

    row.push(field);
    if (row.length > 1 || row[0]?.trim() !== '') rows.push(row);

    return rows;
  }
}
