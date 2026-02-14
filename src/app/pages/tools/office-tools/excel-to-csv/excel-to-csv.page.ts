/* =========================================================
   FILE: src/app/pages/tools/office-tools/excel-to-csv/excel-to-csv.page.ts
   (FULL REPLACE)
   ========================================================= */

import { CommonModule } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';

// Install (if not already):
// npm i xlsx
import * as XLSX from 'xlsx';

type SheetInfo = { name: string; index: number; rows: number; cols: number };

@Component({
  standalone: true,
  selector: 'app-excel-to-csv-page',
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './excel-to-csv.page.html',
  styleUrl: './excel-to-csv.page.scss',
})
export class ExcelToCsvPage {
  // --- Theme copy (keep aligned with your site messaging) ---
  privacyLine = 'Privacy-first: runs locally in your browser — no uploads.';
  adsenseSafeNote = 'No files are uploaded to any server. Everything stays on your device.';

  // --- File state ---
  fileName = signal<string>('');
  fileSize = signal<number>(0);
  lastError = signal<string>('');
  isDragging = signal<boolean>(false);

  // Workbook + sheet data
  wb = signal<XLSX.WorkBook | null>(null);
  sheets = signal<SheetInfo[]>([]);
  activeSheet = signal<string>('');

  // Options
  delimiter = signal<string>('comma'); // comma | semicolon | tab | pipe
  includeBom = signal<boolean>(true);
  quoteAll = signal<boolean>(false);
  trimCells = signal<boolean>(false);
  skipBlankRows = signal<boolean>(true);
  outputName = signal<string>('');

  // Preview
  previewLines = signal<string[]>([]);
  previewLimit = 25;

  // Computed helpers
  delimChar = computed(() => {
    const d = this.delimiter();
    if (d === 'semicolon') return ';';
    if (d === 'tab') return '\t';
    if (d === 'pipe') return '|';
    return ',';
  });

  canConvert = computed(() => !!this.wb() && !!this.activeSheet());
  prettySize = computed(() => this.formatBytes(this.fileSize()));
  activeSheetInfo = computed(() => this.sheets().find(s => s.name === this.activeSheet()) || null);

  onPickFile(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0];
    if (!f) return;
    this.loadFile(f);
    input.value = '';
  }

  onDrop(ev: DragEvent) {
    ev.preventDefault();
    this.isDragging.set(false);

    const f = ev.dataTransfer?.files?.[0];
    if (!f) return;
    this.loadFile(f);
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
    this.fileName.set('');
    this.fileSize.set(0);
    this.lastError.set('');
    this.wb.set(null);
    this.sheets.set([]);
    this.activeSheet.set('');
    this.outputName.set('');
    this.previewLines.set([]);
  }

  private async loadFile(file: File) {
    this.lastError.set('');

    const ok =
      file.name.toLowerCase().endsWith('.xlsx') ||
      file.name.toLowerCase().endsWith('.xls') ||
      file.name.toLowerCase().endsWith('.xlsm') ||
      file.name.toLowerCase().endsWith('.xlsb');

    if (!ok) {
      this.lastError.set('Please upload a valid Excel file (.xlsx, .xls, .xlsm, .xlsb).');
      return;
    }

    this.fileName.set(file.name);
    this.fileSize.set(file.size);

    try {
      const buf = await file.arrayBuffer();
      const workbook = XLSX.read(buf, { type: 'array' });

      this.wb.set(workbook);

      // Build sheet infos (best-effort)
      const info: SheetInfo[] = workbook.SheetNames.map((name, index) => {
        const ws = workbook.Sheets[name];
        const range = ws?.['!ref'] ? XLSX.utils.decode_range(ws['!ref'] as string) : null;
        const rows = range ? range.e.r - range.s.r + 1 : 0;
        const cols = range ? range.e.c - range.s.c + 1 : 0;
        return { name, index, rows, cols };
      });

      this.sheets.set(info);

      const defaultSheet = workbook.SheetNames[0] || '';
      this.activeSheet.set(defaultSheet);

      // Set a nice default output name
      const base = this.stripExt(file.name);
      this.outputName.set(`${base}-${defaultSheet}`.slice(0, 80));

      // Generate preview
      this.refreshPreview();
    } catch (e: any) {
      this.lastError.set('Could not read this Excel file. Try saving it as a new .xlsx and upload again.');
      this.wb.set(null);
      this.sheets.set([]);
      this.activeSheet.set('');
      this.previewLines.set([]);
    }
  }

  onSheetChange(name: string) {
    this.activeSheet.set(name);
    const base = this.stripExt(this.fileName() || 'excel');
    this.outputName.set(`${base}-${name}`.slice(0, 80));
    this.refreshPreview();
  }

  refreshPreview() {
    this.lastError.set('');
    const wb = this.wb();
    const sheetName = this.activeSheet();
    if (!wb || !sheetName) return;

    try {
      const csv = this.toCsv(wb, sheetName);
      const lines = csv.split(/\r?\n/).slice(0, this.previewLimit);
      this.previewLines.set(lines);
    } catch (e) {
      this.previewLines.set([]);
      this.lastError.set('Preview failed for this sheet. Try another sheet or simplify the Excel content.');
    }
  }

  downloadCsv() {
    const wb = this.wb();
    const sheetName = this.activeSheet();
    if (!wb || !sheetName) return;

    this.lastError.set('');

    try {
      const csv = this.toCsv(wb, sheetName);

      const withBom = this.includeBom() ? '\uFEFF' + csv : csv;
      const blob = new Blob([withBom], { type: 'text/csv;charset=utf-8' });

      const name = (this.outputName() || 'export').trim() || 'export';
      const filename = `${this.safeName(name)}.csv`;
      this.saveBlob(blob, filename);
    } catch (e: any) {
      this.lastError.set('Conversion failed. Try removing special formatting/merged cells and re-upload.');
    }
  }

  // --- Core conversion ---
  private toCsv(workbook: XLSX.WorkBook, sheetName: string): string {
    const ws = workbook.Sheets[sheetName];
    if (!ws) throw new Error('Missing worksheet');

    // Convert to JSON rows (array-of-arrays) so we can trim/skip blank rows reliably
    const aoa = XLSX.utils.sheet_to_json<any[]>(ws, {
      header: 1,
      raw: false,
      defval: '',
      blankrows: !this.skipBlankRows(),
    });

    // Trim cells option
    const cleaned = aoa.map(row =>
      row.map(cell => {
        const v = cell == null ? '' : String(cell);
        return this.trimCells() ? v.trim() : v;
      })
    );

    // Skip blank rows option (stronger filter)
    const filtered = this.skipBlankRows()
      ? cleaned.filter(r => r.some(c => String(c ?? '').trim().length > 0))
      : cleaned;

    // Serialize CSV with chosen delimiter + quoting rules
    const sep = this.delimChar();

    const line = (row: any[]) =>
      row
        .map((cell) => {
          const s = cell == null ? '' : String(cell);
          const mustQuote =
            this.quoteAll() ||
            s.includes('"') ||
            s.includes('\n') ||
            s.includes('\r') ||
            s.includes(sep);

          const escaped = s.replace(/"/g, '""');
          return mustQuote ? `"${escaped}"` : escaped;
        })
        .join(sep);

    return filtered.map(line).join('\n');
  }

  // --- Utils ---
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

  private saveBlob(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  private formatBytes(bytes: number) {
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
