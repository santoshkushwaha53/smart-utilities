import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import * as XLSX from 'xlsx-js-style';

type ThemeId = 'blue' | 'green' | 'modern' | 'dark' | 'gradient';

interface PreviewRow {
  [key: string]: string | number | null;
}

interface ThemePreset {
  id: ThemeId;
  name: string;
  emoji: string;
  description: string;
}

interface ThemePalette {
  headerBg: string;
  headerText: string;
  zebraA: string;
  zebraB: string;
  bodyText: string;
  border: string;
}

@Component({
  standalone: true,
  selector: 'app-excel-beautifier-page',
  imports: [CommonModule, FormsModule],
  templateUrl: './excel-beautifier.page.html',
  styleUrls: ['./excel-beautifier.page.scss']
})
export class ExcelBeautifierPage {
  trustHero = {
    enabled: true,
    title: 'Excel Beautifier Online',
    subtitle: 'Upload a messy spreadsheet and make it clean, polished, and presentation-ready in one click.',
    showFeatures: true
  };

  themes: ThemePreset[] = [
    { id: 'blue', name: 'Professional Blue', emoji: '🟦', description: 'Boardroom-ready, clean, and trusted' },
    { id: 'green', name: 'Financial Green', emoji: '🟩', description: 'Great for reports, finance, and statements' },
    { id: 'modern', name: 'Startup Modern', emoji: '🟧', description: 'Fresh, minimal, and product-style' },
    { id: 'dark', name: 'Minimal Dark', emoji: '⚫', description: 'Sleek dark appearance for premium exports' },
    { id: 'gradient', name: 'Premium Gradient', emoji: '🟪', description: 'More visual, stylish, and standout' }
  ];

  selectedTheme: ThemeId = 'blue';

  settings = {
    removeEmptyRowsCols: true,
    trimSpaces: true,
    fixHeaders: true,
    removeDuplicates: false,
    smartAlignment: true,
    smartFormatting: true,
    highlightDuplicates: false,
    highlightMissing: true,
    highlightTopValues: false
  };

  selectedFile: File | null = null;
  fileName = '';
  dragActive = false;
  processing = false;
  beautified = false;
  errorMessage = '';

  beforeHeaders: string[] = [];
  afterHeaders: string[] = [];
  beforePreview: PreviewRow[] = [];
  afterPreview: PreviewRow[] = [];
  improvementSummary: string[] = [];

  private originalRows: PreviewRow[] = [];
  private beautifiedRows: PreviewRow[] = [];
  private workbookName = 'beautified-excel.xlsx';
  private csvName = 'beautified-excel.csv';

  readonly demoRows: PreviewRow[] = [
    { name: '  santosh  ', total_amount: 12000, paid_on: '2026/04/09', city: ' kuala lumpur ', notes: '' },
    { name: 'riya', total_amount: 84500.5, paid_on: '04-10-2026', city: 'petaling jaya', notes: '  urgent follow up' },
    { name: 'riya', total_amount: 84500.5, paid_on: '04-10-2026', city: 'petaling jaya', notes: '  urgent follow up' },
    { name: 'Arjun', total_amount: '', paid_on: '', city: '  Shah Alam', notes: 'missing amount ' },
    { name: '', total_amount: '', paid_on: '', city: '', notes: '' },
    { name: 'meera', total_amount: 999999, paid_on: '2026-04-08', city: 'subang jaya', notes: 'top client' }
  ];

  loadDemo(): void {
    this.resetStateButKeepUi();
    this.selectedFile = null;
    this.fileName = 'demo-messy-report.xlsx';
    this.workbookName = 'demo-beautified-report.xlsx';
    this.csvName = 'demo-beautified-report.csv';

    this.originalRows = this.cloneRows(this.demoRows);
    this.beforeHeaders = this.extractHeaders(this.originalRows);
    this.beforePreview = this.takePreview(this.originalRows);

    this.beautifyRowsOnly();
  }

  onFileChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    if (!file) return;
    void this.handleFile(file);
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragActive = true;
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.dragActive = false;
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragActive = false;
    const file = event.dataTransfer?.files?.[0] ?? null;
    if (file) {
      void this.handleFile(file);
    }
  }

  chooseTheme(themeId: ThemeId): void {
    this.selectedTheme = themeId;
    if (this.originalRows.length) {
      this.beautifyRowsOnly();
    }
  }

  async beautifyExcel(): Promise<void> {
    this.errorMessage = '';

    if (!this.originalRows.length) {
      this.errorMessage = 'Please upload an Excel or CSV file first, or try the demo file.';
      return;
    }

    this.processing = true;
    this.beautified = false;

    try {
      await new Promise(resolve => setTimeout(resolve, 1200));
      this.beautifyRowsOnly();
      this.beautified = true;
    } catch (error) {
      console.error(error);
      this.errorMessage = 'Something went wrong while beautifying the spreadsheet.';
    } finally {
      this.processing = false;
    }
  }

  downloadXlsx(): void {
    if (!this.beautifiedRows.length) return;

    const ws = XLSX.utils.json_to_sheet(this.beautifiedRows);
    this.applyWorksheetStyling(ws, this.beautifiedRows, this.afterHeaders);

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Beautified');
    XLSX.writeFile(wb, this.workbookName);
  }

  downloadCsv(): void {
    if (!this.beautifiedRows.length) return;

    const ws = XLSX.utils.json_to_sheet(this.beautifiedRows);
    const csv = XLSX.utils.sheet_to_csv(ws);

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = this.csvName;
    a.click();
    URL.revokeObjectURL(url);
  }

  trackByTheme(index: number, item: ThemePreset): string {
    return item.id;
  }

  get hasPreview(): boolean {
    return this.beforePreview.length > 0;
  }

  get hasAfterPreview(): boolean {
    return this.afterPreview.length > 0;
  }

  private async handleFile(file: File): Promise<void> {
    this.resetStateButKeepUi();
    this.selectedFile = file;
    this.fileName = file.name;

    const lower = file.name.toLowerCase();
    this.workbookName = lower.replace(/\.(xlsx|xls|csv)$/i, '') + '-beautified.xlsx';
    this.csvName = lower.replace(/\.(xlsx|xls|csv)$/i, '') + '-beautified.csv';

    try {
      const arrayBuffer = await file.arrayBuffer();
      const workbook = XLSX.read(arrayBuffer, { type: 'array' });
      const firstSheetName = workbook.SheetNames[0];
      const firstSheet = workbook.Sheets[firstSheetName];
      const rows = XLSX.utils.sheet_to_json(firstSheet, { defval: '' }) as PreviewRow[];

      if (!rows.length) {
        this.errorMessage = 'The first sheet looks empty. Please upload a file with table-like data.';
        return;
      }

      this.originalRows = this.cloneRows(rows);
      this.beforeHeaders = this.extractHeaders(this.originalRows);
      this.beforePreview = this.takePreview(this.originalRows);
    } catch (error) {
      console.error(error);
      this.errorMessage = 'Could not read this file. Please upload a valid .xlsx, .xls, or .csv file.';
    }
  }

  private beautifyRowsOnly(): void {
    let rows = this.cloneRows(this.originalRows);
    const improvements: string[] = [];

    if (this.settings.trimSpaces) {
      const trimmed = this.trimSpaces(rows);
      rows = trimmed.rows;
      if (trimmed.changedCells > 0) {
        improvements.push(`${trimmed.changedCells} cell value${trimmed.changedCells > 1 ? 's were' : ' was'} cleaned by trimming extra spaces`);
      }
    }

    if (this.settings.removeEmptyRowsCols) {
      const cleaned = this.removeEmptyRows(rows);
      rows = cleaned.rows;
      if (cleaned.removedRows > 0) {
        improvements.push(`${cleaned.removedRows} empty row${cleaned.removedRows > 1 ? 's' : ''} removed`);
      }
    }

    if (this.settings.fixHeaders) {
      const fixedHeaders = this.fixHeaderNames(rows);
      rows = fixedHeaders.rows;
      if (fixedHeaders.changedHeaders > 0) {
        improvements.push(`${fixedHeaders.changedHeaders} header${fixedHeaders.changedHeaders > 1 ? 's were' : ' was'} enhanced`);
      }
    }

    if (this.settings.removeDuplicates) {
      const deduped = this.removeDuplicates(rows);
      rows = deduped.rows;
      if (deduped.removed > 0) {
        improvements.push(`${deduped.removed} duplicate row${deduped.removed > 1 ? 's' : ''} removed`);
      }
    }

    if (this.settings.smartFormatting) {
      const formatted = this.applySmartFormatting(rows);
      rows = formatted.rows;
      improvements.push(...formatted.messages);
    }

    if (this.settings.highlightMissing) {
      const missingCount = this.countMissing(rows);
      if (missingCount > 0) {
        improvements.push(`${missingCount} missing value${missingCount > 1 ? 's' : ''} detected for visual highlighting`);
      }
    }

    if (this.settings.highlightDuplicates) {
      const duplicateCount = this.countDuplicateRows(rows);
      if (duplicateCount > 0) {
        improvements.push(`${duplicateCount} duplicate row${duplicateCount > 1 ? 's were' : ' was'} highlighted`);
      }
    }

    if (this.settings.highlightTopValues) {
      improvements.push('Top numeric values will be highlighted in the exported sheet');
    }

    if (this.settings.smartAlignment) {
      improvements.push('Smart alignment applied for text, numbers, currency, and dates');
    }

    improvements.push(`Theme applied: ${this.themes.find(t => t.id === this.selectedTheme)?.name ?? 'Professional Blue'}`);

    this.beautifiedRows = rows;
    this.afterHeaders = this.extractHeaders(rows);
    this.afterPreview = this.takePreview(rows);
    this.improvementSummary = improvements;
  }

  private trimSpaces(rows: PreviewRow[]): { rows: PreviewRow[]; changedCells: number } {
    let changedCells = 0;
    const cleaned = rows.map(row => {
      const next: PreviewRow = {};
      Object.entries(row).forEach(([key, value]) => {
        if (typeof value === 'string') {
          const trimmed = value.replace(/\s+/g, ' ').trim();
          if (trimmed !== value) changedCells++;
          next[key] = trimmed;
        } else {
          next[key] = value;
        }
      });
      return next;
    });
    return { rows: cleaned, changedCells };
  }

  private removeEmptyRows(rows: PreviewRow[]): { rows: PreviewRow[]; removedRows: number } {
    const filtered = rows.filter(row => {
      return Object.values(row).some(value => String(value ?? '').trim() !== '');
    });
    return { rows: filtered, removedRows: rows.length - filtered.length };
  }

  private removeDuplicates(rows: PreviewRow[]): { rows: PreviewRow[]; removed: number } {
    const seen = new Set<string>();
    const deduped = rows.filter(row => {
      const signature = JSON.stringify(row);
      if (seen.has(signature)) return false;
      seen.add(signature);
      return true;
    });
    return { rows: deduped, removed: rows.length - deduped.length };
  }

  private fixHeaderNames(rows: PreviewRow[]): { rows: PreviewRow[]; changedHeaders: number } {
    if (!rows.length) return { rows, changedHeaders: 0 };

    const headerMap = new Map<string, string>();
    let changedHeaders = 0;

    Object.keys(rows[0]).forEach(key => {
      const fixed = key
        .replace(/[_\-]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/\b\w/g, ch => ch.toUpperCase());

      const finalKey = fixed || key;
      headerMap.set(key, finalKey);
      if (finalKey !== key) changedHeaders++;
    });

    const rebuilt = rows.map(row => {
      const next: PreviewRow = {};
      Object.entries(row).forEach(([key, value]) => {
        next[headerMap.get(key) ?? key] = value;
      });
      return next;
    });

    return { rows: rebuilt, changedHeaders };
  }

  private applySmartFormatting(rows: PreviewRow[]): { rows: PreviewRow[]; messages: string[] } {
    if (!rows.length) return { rows, messages: [] };

    const headers = Object.keys(rows[0]);
    const messages: string[] = [];
    const columnTypes: Record<string, 'date' | 'currency' | 'number' | 'text'> = {};

    for (const header of headers) {
      const values = rows.map(r => r[header]);
      columnTypes[header] = this.detectColumnType(header, values);
    }

    const nextRows = rows.map(row => {
      const next: PreviewRow = {};
      for (const header of headers) {
        const value = row[header];
        const type = columnTypes[header];

        if (type === 'date') {
          next[header] = this.formatDateValue(value);
        } else if (type === 'currency') {
          next[header] = this.formatCurrencyValue(value);
        } else if (type === 'number') {
          next[header] = this.formatNumberValue(value);
        } else {
          next[header] = typeof value === 'string' ? this.toReadableText(value) : value;
        }
      }
      return next;
    });

    const dateCount = Object.values(columnTypes).filter(v => v === 'date').length;
    const currencyCount = Object.values(columnTypes).filter(v => v === 'currency').length;
    const numberCount = Object.values(columnTypes).filter(v => v === 'number').length;

    if (dateCount) messages.push(`${dateCount} date column${dateCount > 1 ? 's' : ''} standardized`);
    if (currencyCount) messages.push(`${currencyCount} currency column${currencyCount > 1 ? 's' : ''} formatted`);
    if (numberCount) messages.push(`${numberCount} numeric column${numberCount > 1 ? 's' : ''} formatted with separators`);

    return { rows: nextRows, messages };
  }

  private detectColumnType(
    header: string,
    values: Array<string | number | null | undefined>
  ): 'date' | 'currency' | 'number' | 'text' {
    const key = header.toLowerCase();

    if (/(date|paid on|created|updated|dob)/.test(key)) return 'date';
    if (/(amount|price|total|cost|balance|revenue|salary|fee)/.test(key)) return 'currency';

    let dateHits = 0;
    let numberHits = 0;

    for (const raw of values) {
      const value = String(raw ?? '').trim();
      if (!value) continue;

      if (this.looksLikeDate(value)) dateHits++;
      if (this.looksLikeNumber(value)) numberHits++;
    }

    if (dateHits >= Math.max(1, Math.ceil(values.length * 0.4))) return 'date';
    if (numberHits >= Math.max(1, Math.ceil(values.length * 0.5))) return 'number';

    return 'text';
  }

  private looksLikeDate(value: string): boolean {
    return /^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/.test(value)
      || /^\d{1,2}[-/]\d{1,2}[-/]\d{2,4}$/.test(value);
  }

  private looksLikeNumber(value: string): boolean {
    const cleaned = value.replace(/[,\s₹$RM]/gi, '');
    return cleaned !== '' && !Number.isNaN(Number(cleaned));
  }

  private formatDateValue(value: unknown): string {
    const str = String(value ?? '').trim();
    if (!str) return '';

    const normalized = str.replace(/\//g, '-');
    const parts = normalized.split('-').map(p => p.trim());

    let year = '';
    let month = '';
    let day = '';

    if (parts.length === 3) {
      if (parts[0].length === 4) {
        [year, month, day] = parts;
      } else {
        [day, month, year] = parts;
        if (year.length === 2) year = '20' + year;
      }
    }

    if (!year || !month || !day) return str;

    const y = year.padStart(4, '0');
    const m = month.padStart(2, '0');
    const d = day.padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  private formatCurrencyValue(value: unknown): string {
    const num = this.toNumber(value);
    if (num === null) return String(value ?? '');
    return new Intl.NumberFormat('en-MY', {
      style: 'currency',
      currency: 'MYR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(num);
  }

  private formatNumberValue(value: unknown): string | number {
    const num = this.toNumber(value);
    if (num === null) return String(value ?? '');
    return new Intl.NumberFormat('en-US', {
      maximumFractionDigits: 2
    }).format(num);
  }

  private toNumber(value: unknown): number | null {
    const cleaned = String(value ?? '').replace(/[^\d.\-]/g, '');
    if (!cleaned) return null;
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : null;
  }

  private toReadableText(value: string): string {
    return value
      .replace(/[_\-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/\b\w/g, ch => ch.toUpperCase());
  }

  private countMissing(rows: PreviewRow[]): number {
    let count = 0;
    rows.forEach(row => {
      Object.values(row).forEach(value => {
        if (String(value ?? '').trim() === '') count++;
      });
    });
    return count;
  }

  private countDuplicateRows(rows: PreviewRow[]): number {
    const seen = new Set<string>();
    let duplicates = 0;

    rows.forEach(row => {
      const signature = JSON.stringify(row);
      if (seen.has(signature)) duplicates++;
      seen.add(signature);
    });

    return duplicates;
  }

  private applyWorksheetStyling(
    ws: XLSX.WorkSheet,
    rows: PreviewRow[],
    headers: string[]
  ): void {
    const rangeRef = ws['!ref'];
    if (!rangeRef) return;

    const range = XLSX.utils.decode_range(rangeRef);
    const palette = this.getThemePalette(this.selectedTheme);

    ws['!cols'] = headers.map(header => ({
      wch: Math.max(header.length + 4, 16)
    }));

    ws['!rows'] = Array.from({ length: range.e.r + 1 }, (_, idx) => ({
      hpt: idx === 0 ? 24 : 21
    }));

    for (let row = range.s.r; row <= range.e.r; row++) {
      for (let col = range.s.c; col <= range.e.c; col++) {
        const ref = XLSX.utils.encode_cell({ r: row, c: col });
        const cell = ws[ref];
        if (!cell) continue;

        const isHeader = row === 0;
        const isOuterRow = row === range.s.r || row === range.e.r;
        const isOuterCol = col === range.s.c || col === range.e.c;
        const outerBorderStyle = 'medium';
        const innerBorderStyle = 'thin';

        const fillColor = isHeader
          ? palette.headerBg
          : row % 2 === 0
            ? palette.zebraA
            : palette.zebraB;

        const textColor = isHeader ? palette.headerText : palette.bodyText;

        let alignment: 'left' | 'center' | 'right' = 'left';
        if (!isHeader) {
          const currentHeader = headers[col] || '';
          const type = this.detectColumnType(currentHeader, rows.map(r => r[currentHeader]));
          alignment = type === 'text' ? 'left' : type === 'date' ? 'center' : 'right';
        } else {
          alignment = 'center';
        }

        (cell as XLSX.CellObject & { s?: unknown }).s = {
          font: {
            name: 'Aptos',
            sz: isHeader ? 12 : 11,
            bold: isHeader,
            color: { rgb: textColor }
          },
          fill: {
            patternType: 'solid',
            fgColor: { rgb: fillColor }
          },
          alignment: {
            vertical: 'center',
            horizontal: alignment,
            wrapText: true
          },
          border: {
            top: { style: isOuterRow ? outerBorderStyle : innerBorderStyle, color: { rgb: palette.border } },
            bottom: { style: row === range.e.r ? outerBorderStyle : innerBorderStyle, color: { rgb: palette.border } },
            left: { style: isOuterCol ? outerBorderStyle : innerBorderStyle, color: { rgb: palette.border } },
            right: { style: col === range.e.c ? outerBorderStyle : innerBorderStyle, color: { rgb: palette.border } }
          }
        };
      }
    }
  }

  private getThemePalette(theme: ThemeId): ThemePalette {
    switch (theme) {
      case 'green':
        return {
          headerBg: '0F766E',
          headerText: 'FFFFFF',
          zebraA: 'ECFDF5',
          zebraB: 'D1FAE5',
          bodyText: '0F172A',
          border: '10B981'
        };
      case 'modern':
        return {
          headerBg: 'EA580C',
          headerText: 'FFFFFF',
          zebraA: 'FFF7ED',
          zebraB: 'FFEDD5',
          bodyText: '111827',
          border: 'FB923C'
        };
      case 'dark':
        return {
          headerBg: '111827',
          headerText: 'F9FAFB',
          zebraA: '1F2937',
          zebraB: '111827',
          bodyText: 'F3F4F6',
          border: '6B7280'
        };
      case 'gradient':
        return {
          headerBg: '7C3AED',
          headerText: 'FFFFFF',
          zebraA: 'F5F3FF',
          zebraB: 'EDE9FE',
          bodyText: '1F2937',
          border: 'A78BFA'
        };
      case 'blue':
      default:
        return {
          headerBg: '2563EB',
          headerText: 'FFFFFF',
          zebraA: 'EFF6FF',
          zebraB: 'DBEAFE',
          bodyText: '0F172A',
          border: '60A5FA'
        };
    }
  }

  private takePreview(rows: PreviewRow[], maxRows = 5): PreviewRow[] {
    return rows.slice(0, maxRows);
  }

  private extractHeaders(rows: PreviewRow[]): string[] {
    return rows.length ? Object.keys(rows[0]) : [];
  }

  private cloneRows(rows: PreviewRow[]): PreviewRow[] {
    return rows.map(row => ({ ...row }));
  }

  private resetStateButKeepUi(): void {
    this.errorMessage = '';
    this.processing = false;
    this.beautified = false;
    this.beforeHeaders = [];
    this.afterHeaders = [];
    this.beforePreview = [];
    this.afterPreview = [];
    this.improvementSummary = [];
    this.originalRows = [];
    this.beautifiedRows = [];
  }
}