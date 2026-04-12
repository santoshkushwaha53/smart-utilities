/* =========================================================
   FILE: src/app/pages/tools/office-tools/csv-to-excel/csv-to-excel.page.ts
   (FULL REPLACE)
   ========================================================= */

import { CommonModule } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';

import * as XLSX from 'xlsx';

type DelimMode = 'auto' | 'comma' | 'semicolon' | 'tab' | 'pipe';

@Component({
  standalone: true,
  selector: 'app-csv-to-excel-page',
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './csv-to-excel.page.html',
  styleUrl: './csv-to-excel.page.scss',
})
export class CsvToExcelPage {
  privacyLine = 'Privacy-first: runs locally in your browser — no uploads.';
  adsenseSafeNote = 'No files are uploaded to any server. Everything stays on your device.';

  // files
  files = signal<File[]>([]);
  isDragging = signal(false);
  lastError = signal('');

  // parsing
  delimiterMode = signal<DelimMode>('auto');
  detectedDelimiter = signal<string>(''); // ',', ';', '\t', '|'
  firstRowHeader = signal(true);
  trimCells = signal(true);
  skipBlankRows = signal(true);

  // output
  outputName = signal('export');
  sheetMode = signal<'filename' | 'single'>('filename');
  singleSheetName = signal('Sheet1');

  // preview
  previewRows = 20;
  previewTable = signal<string[][]>([]); // includes header if present
  previewHeader = computed(() => {
    const t = this.previewTable();
    if (!t.length) return [];
    return this.firstRowHeader() ? (t[0] ?? []) : [];
  });
  previewBody = computed(() => {
    const t = this.previewTable();
    if (!t.length) return [];
    return this.firstRowHeader() ? t.slice(1) : t;
  });

  canConvert = computed(() => this.files().length > 0);

  detectedDelimiterLabel = computed(() => {
    const d = this.detectedDelimiter();
    if (d === '\t') return 'TAB';
    if (d === ',') return 'Comma (, )';
    if (d === ';') return 'Semicolon (; )';
    if (d === '|') return 'Pipe (|)';
    return d || '-';
  });

  activeDelimiterChar = computed(() => {
    const m = this.delimiterMode();
    if (m === 'comma') return ',';
    if (m === 'semicolon') return ';';
    if (m === 'tab') return '\t';
    if (m === 'pipe') return '|';
    // auto
    return this.detectedDelimiter() || ',';
  });

  activeDelimiterLabel = computed(() => {
    const d = this.activeDelimiterChar();
    if (d === '\t') return 'TAB';
    return d;
  });

  // ---------- UI events ----------
  onPickFiles(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const list = Array.from(input.files ?? []);
    if (!list.length) return;
    this.loadFiles(list);
    input.value = '';
  }

  onDrop(ev: DragEvent) {
    ev.preventDefault();
    this.isDragging.set(false);
    const list = Array.from(ev.dataTransfer?.files ?? []);
    if (!list.length) return;
    this.loadFiles(list);
  }

  onDragOver(ev: DragEvent) {
    ev.preventDefault();
    this.isDragging.set(true);
  }

  onDragLeave(ev: DragEvent) {
    ev.preventDefault();
    this.isDragging.set(false);
  }

  reset() {
    this.files.set([]);
    this.lastError.set('');
    this.detectedDelimiter.set('');
    this.outputName.set('export');
    this.previewTable.set([]);
    this.sheetMode.set('filename');
    this.singleSheetName.set('Sheet1');
    this.delimiterMode.set('auto');
    this.firstRowHeader.set(true);
    this.trimCells.set(true);
    this.skipBlankRows.set(true);
  }

  private loadFiles(list: File[]) {
    this.lastError.set('');

    const csvs = list.filter(f => this.isCsvFile(f));
    if (!csvs.length) {
      this.lastError.set('Please upload valid CSV file(s).');
      return;
    }

    // keep order
    this.files.set(csvs);

    // default output name from first file
    const base = this.stripExt(csvs[0].name);
    this.outputName.set(this.safeName(base).slice(0, 80) || 'export');

    this.refreshPreview();
  }

  refreshPreview() {
    this.lastError.set('');
    const fs = this.files();
    if (!fs.length) {
      this.previewTable.set([]);
      return;
    }

    // Preview first file only (simple + fast)
    const f = fs[0];

    this.readTextSmart(f)
      .then(text => {
        // detect delimiter if auto
        if (this.delimiterMode() === 'auto') {
          const detected = this.detectDelimiter(text);
          this.detectedDelimiter.set(detected);
        }

        const delim = this.activeDelimiterChar();
        const rows = this.parseCsv(text, delim);

        const cleaned = this.cleanRows(rows);
        const limited = cleaned.slice(0, this.previewRows + (this.firstRowHeader() ? 1 : 0));

        this.previewTable.set(limited.length ? limited : []);
      })
      .catch(() => {
        this.previewTable.set([]);
        this.lastError.set('Could not read this CSV. Try re-saving it as UTF-8 CSV and upload again.');
      });
  }

  async copyPreviewTsv() {
    const t = this.previewTable();
    if (!t.length) return;

    const tsv = t
      .map(r => r.map(c => (c ?? '').toString().replace(/\t/g, ' ')).join('\t'))
      .join('\n');

    try {
      await navigator.clipboard.writeText(tsv);
    } catch {
      // ignore clipboard errors quietly
    }
  }

  // ---------- Download XLSX ----------
  async downloadXlsx() {
    const fs = this.files();
    if (!fs.length) return;

    this.lastError.set('');

    try {
      const wb = XLSX.utils.book_new();

      for (let i = 0; i < fs.length; i++) {
        const f = fs[i];
        const text = await this.readTextSmart(f);

        if (this.delimiterMode() === 'auto' && i === 0) {
          this.detectedDelimiter.set(this.detectDelimiter(text));
        }

        const delim = this.activeDelimiterChar();
        const rows = this.cleanRows(this.parseCsv(text, delim));

        const sheetName =
          this.sheetMode() === 'single'
            ? (this.singleSheetName() || 'Sheet1')
            : this.makeSheetNameFromFile(f.name, i + 1);

        const ws = XLSX.utils.aoa_to_sheet(rows);
        XLSX.utils.book_append_sheet(wb, ws, sheetName);
      }

      const filename = `${this.safeName((this.outputName() || 'export').trim()) || 'export'}.xlsx`;

      // Write file
      XLSX.writeFile(wb, filename, { bookType: 'xlsx' });
    } catch (e) {
      this.lastError.set('Conversion failed. Check your CSV delimiter/quotes and try again.');
    }
  }

  // ---------- CSV parsing (robust basic) ----------
  private parseCsv(text: string, delimiter: string): string[][] {
    // Normalize line endings
    const src = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

    const rows: string[][] = [];
    let row: string[] = [];
    let cell = '';
    let inQuotes = false;

    for (let i = 0; i < src.length; i++) {
      const ch = src[i];

      if (inQuotes) {
        if (ch === '"') {
          const next = src[i + 1];
          if (next === '"') {
            cell += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          cell += ch;
        }
        continue;
      }

      // not in quotes
      if (ch === '"') {
        inQuotes = true;
        continue;
      }

      if (ch === delimiter) {
        row.push(cell);
        cell = '';
        continue;
      }

      if (ch === '\n') {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
        continue;
      }

      cell += ch;
    }

    // last cell
    row.push(cell);
    rows.push(row);

    return rows;
  }

  private cleanRows(rows: string[][]): string[][] {
    const trimmed = rows.map(r =>
      r.map(c => {
        const v = (c ?? '').toString();
        return this.trimCells() ? v.trim() : v;
      })
    );

    const filtered = this.skipBlankRows()
      ? trimmed.filter(r => r.some(c => (c ?? '').toString().trim().length > 0))
      : trimmed;

    // Normalize widths for cleaner Excel display
    const maxCols = filtered.reduce((m, r) => Math.max(m, r.length), 0);
    return filtered.map(r => {
      if (r.length === maxCols) return r;
      return [...r, ...Array(maxCols - r.length).fill('')];
    });
  }

  private detectDelimiter(text: string): string {
    // look at first ~30 lines for scoring
    const sampleLines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n').slice(0, 30);
    const candidates = [',', ';', '\t', '|'];

    const score = (delim: string) => {
      let total = 0;
      for (const line of sampleLines) {
        if (!line) continue;
        total += this.countDelimsOutsideQuotes(line, delim);
      }
      return total;
    };

    let best = ',';
    let bestScore = -1;

    for (const d of candidates) {
      const s = score(d);
      if (s > bestScore) {
        bestScore = s;
        best = d;
      }
    }

    return best;
  }

  private countDelimsOutsideQuotes(line: string, delim: string): number {
    let inQuotes = false;
    let count = 0;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        const next = line[i + 1];
        if (inQuotes && next === '"') {
          i++;
          continue;
        }
        inQuotes = !inQuotes;
        continue;
      }
      if (!inQuotes && ch === delim) count++;
    }
    return count;
  }

  // ---------- File read (handles BOM) ----------
  private async readTextSmart(file: File): Promise<string> {
    const buf = await file.arrayBuffer();
    const u8 = new Uint8Array(buf);

    // UTF-8 BOM
    if (u8.length >= 3 && u8[0] === 0xef && u8[1] === 0xbb && u8[2] === 0xbf) {
      return new TextDecoder('utf-8').decode(u8.slice(3));
    }

    // Default UTF-8
    return new TextDecoder('utf-8').decode(u8);
  }

  // ---------- Helpers ----------
  private isCsvFile(f: File) {
    const n = f.name.toLowerCase();
    return n.endsWith('.csv') || f.type === 'text/csv';
  }

  private stripExt(name: string) {
    return name.replace(/\.[^.]+$/, '');
  }

  private safeName(name: string) {
    return name
      .replace(/[\/\\?%*:|"<>]/g, '-')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120);
  }

  private makeSheetNameFromFile(filename: string, idx: number) {
    // Excel sheet name rules: max 31 chars, no: : \ / ? * [ ]
    const base = this.stripExt(filename)
      .replace(/[:\\\/\?\*\[\]]/g, '-')
      .trim();

    const clean = (base || `Sheet${idx}`).slice(0, 31);
    return clean.length ? clean : `Sheet${idx}`;
  }

  formatBytes(bytes: number) {
    if (!bytes || bytes < 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    let n = bytes;
    let i = 0;
    while (n >= 1024 && i < units.length - 1) {
      n = n / 1024;
      i++;
    }
    const val = i === 0 ? String(Math.round(n)) : n.toFixed(2);
    return `${val} ${units[i]}`;
  }
}
