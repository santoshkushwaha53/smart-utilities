/* =========================================================
   FILE: src/app/pages/tools/office-tools/excel-append/excel-append.page.ts
   (FULL REPLACE)
   ========================================================= */

import { CommonModule } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';

// npm i xlsx
import * as XLSX from 'xlsx';

type FileItem = {
  name: string;
  size: number;
  file: File;

  wb: XLSX.WorkBook | null;
  sheets: string[];
  sheetName: string; // selected sheet for this file
};

type MergeMode = 'single' | 'multi';
type SheetNaming = 'sheet' | 'file-sheet' | 'index-sheet';

@Component({
  standalone: true,
  selector: 'app-excel-append-page',
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './excel-append.page.html',
  styleUrl: './excel-append.page.scss',
})
export class ExcelAppendPage {
  privacyLine = 'Privacy-first: runs locally in your browser — no uploads.';
  adsenseSafeNote = 'No files are uploaded to any server. Everything stays on your device.';

  files = signal<FileItem[]>([]);
  lastError = signal<string>('');
  isDragging = signal<boolean>(false);

  // ✅ NEW: merge modes
  mergeMode = signal<MergeMode>('single');     // 'single' => row-append into one sheet
  sheetNaming = signal<SheetNaming>('file-sheet'); // for multi-sheet output

  // options for single-sheet mode
  includeHeaderOnce = signal<boolean>(true);
  skipBlankRows = signal<boolean>(true);
  trimCells = signal<boolean>(false);
  requireSameHeader = signal<boolean>(true);

  outSheetName = signal<string>('Combined');
  outputName = signal<string>('excel-append');

  // preview (single sheet preview)
  previewHeader = signal<string[]>([]);
  previewRows = signal<string[][]>([]);
  previewLimit = 25;
  mergedRowCount = signal<number>(0);

  // ✅ allow preview/download even with 1 file
  canMerge = computed(() => {
    const list = this.files();
    if (list.length < 1) return false;
    return list.every(f => !!f.wb && !!f.sheetName);
  });

  prettyTotalSize = computed(() => {
    const total = this.files().reduce((sum, f) => sum + (f.size || 0), 0);
    return this.formatBytes(total);
  });

  onPickFiles(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const selected = Array.from(input.files || []);
    if (!selected.length) return;
    this.addFiles(selected);
    input.value = '';
  }

  onDrop(ev: DragEvent) {
    ev.preventDefault();
    this.isDragging.set(false);
    const selected = Array.from(ev.dataTransfer?.files || []);
    if (!selected.length) return;
    this.addFiles(selected);
  }

  onDragOver(ev: DragEvent) { ev.preventDefault(); this.isDragging.set(true); }
  onDragLeave(ev: DragEvent) { ev.preventDefault(); this.isDragging.set(false); }

  removeFile(index: number) {
    const list = [...this.files()];
    list.splice(index, 1);
    this.files.set(list);
    this.refreshPreview();
  }

  setFileSheet(index: number, sheetName: string) {
    const list = [...this.files()];
    const item = list[index];
    if (!item) return;
    item.sheetName = sheetName;
    this.files.set(list);
    this.refreshPreview();
  }

  reset() {
    this.files.set([]);
    this.lastError.set('');
    this.previewHeader.set([]);
    this.previewRows.set([]);
    this.mergedRowCount.set(0);
    this.outputName.set('excel-append');
    this.outSheetName.set('Combined');
    this.mergeMode.set('single');
    this.sheetNaming.set('file-sheet');
  }

  private async addFiles(selected: File[]) {
    this.lastError.set('');
    const excels = selected.filter(f => this.isExcel(f.name));
    if (!excels.length) {
      this.lastError.set('Please select valid Excel files (.xlsx, .xls, .xlsm, .xlsb).');
      return;
    }

    const list = [...this.files()];

    for (const file of excels) {
      if (list.some(x => x.name === file.name && x.size === file.size)) continue;

      const item: FileItem = {
        name: file.name,
        size: file.size,
        file,
        wb: null,
        sheets: [],
        sheetName: '',
      };

      try {
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: 'array' });

        item.wb = wb;
        item.sheets = wb.SheetNames || [];
        item.sheetName = wb.SheetNames?.[0] || '';
      } catch {
        item.wb = null;
        item.sheets = [];
        item.sheetName = '';
        this.lastError.set('One or more files could not be read. Try re-saving them as .xlsx and upload again.');
      }

      list.push(item);
    }

    this.files.set(list);
    if (!this.outputName().trim()) this.outputName.set('excel-append');

    this.refreshPreview();
  }

  refreshPreview() {
    this.lastError.set('');
    this.previewHeader.set([]);
    this.previewRows.set([]);
    this.mergedRowCount.set(0);

    const list = this.files();
    if (list.length < 1) return;
    if (!list.every(f => f.wb && f.sheetName)) return;

    // In multi-sheet mode, preview is not a single merged table.
    // We show a lightweight “summary preview” by showing first file’s selected sheet rows.
    if (this.mergeMode() === 'multi') {
      try {
        const first = list[0];
        const aoa = this.readSheetAOA(first);
        const header = (aoa[0] || []).map(v => String(v ?? ''));
        const rows = aoa.slice(1, 1 + this.previewLimit).map(r => r.map(c => String(c ?? '')));
        this.previewHeader.set(header);
        this.previewRows.set(rows);
        this.mergedRowCount.set(Math.max(0, aoa.length - 1));
      } catch (e: any) {
        this.lastError.set(typeof e?.message === 'string' ? e.message : 'Preview failed.');
      }
      return;
    }

    // single-sheet mode = real merging preview
    try {
      const merged = this.buildMergedAOA(list);
      const header = merged.length ? merged[0].map(v => String(v ?? '')) : [];
      const rows = merged.slice(1, 1 + this.previewLimit).map(r => r.map(c => String(c ?? '')));

      this.previewHeader.set(header);
      this.previewRows.set(rows);
      this.mergedRowCount.set(Math.max(0, merged.length - 1));
    } catch (e: any) {
      this.lastError.set(typeof e?.message === 'string' ? e.message : 'Preview failed.');
    }
  }

  // ✅ Download Excel: respects mergeMode
  downloadXlsx() {
    if (!this.canMerge()) return;
    this.lastError.set('');

    try {
      const list = this.files();
      const wb = XLSX.utils.book_new();

      if (this.mergeMode() === 'multi') {
        // One output sheet per selected file-sheet pair
        const used = new Set<string>();

        list.forEach((f, idx) => {
          const aoa = this.readSheetAOA(f);
          const ws = XLSX.utils.aoa_to_sheet(aoa);

          const name = this.buildOutputSheetName(idx, f);
          const safe = this.uniqueSheetName(this.clamp31(name), used);
          used.add(safe);

          XLSX.utils.book_append_sheet(wb, ws, safe);
        });
      } else {
        // Single merged sheet
        const merged = this.buildMergedAOA(list);
        const ws = XLSX.utils.aoa_to_sheet(merged);
        XLSX.utils.book_append_sheet(wb, ws, this.clamp31(this.outSheetName() || 'Combined'));
      }

      const base = (this.outputName() || 'excel-append').trim() || 'excel-append';
      const filename = `${this.safeName(base)}.xlsx`;

      const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      const blob = new Blob([out], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });
      this.saveBlob(blob, filename);
    } catch (e: any) {
      this.lastError.set(typeof e?.message === 'string'
        ? e.message
        : 'Export failed. Check sheets and try again.');
    }
  }

  // CSV export: only meaningful for single-sheet mode
  downloadCsv() {
    if (!this.canMerge()) return;

    if (this.mergeMode() === 'multi') {
      this.lastError.set('CSV export is available for “One combined sheet” mode. Switch merge mode to export CSV.');
      return;
    }

    this.lastError.set('');

    try {
      const list = this.files();
      const merged = this.buildMergedAOA(list);

      const sep = ',';
      const toLine = (row: any[]) =>
        row.map((cell) => {
          const s = cell == null ? '' : String(cell);
          const mustQuote = s.includes('"') || s.includes('\n') || s.includes('\r') || s.includes(sep);
          const escaped = s.replace(/"/g, '""');
          return mustQuote ? `"${escaped}"` : escaped;
        }).join(sep);

      const csv = merged.map(toLine).join('\n');
      const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });

      const base = (this.outputName() || 'excel-append').trim() || 'excel-append';
      const filename = `${this.safeName(base)}.csv`;
      this.saveBlob(blob, filename);
    } catch (e: any) {
      this.lastError.set(typeof e?.message === 'string' ? e.message : 'CSV export failed.');
    }
  }

  // ---------- single-sheet merge logic ----------
  private buildMergedAOA(list: FileItem[]): any[][] {
    const aoas = list.map(f => this.readSheetAOA(f));

    if (!aoas.length) throw new Error('No sheets to merge.');
    if (aoas.some(a => !a.length)) throw new Error('One of the selected sheets is empty.');

    const firstHeader = (aoas[0][0] || []).map(v => String(v ?? ''));
    if (!firstHeader.length) throw new Error('First sheet has no header row.');

    if (this.requireSameHeader()) {
      for (let i = 1; i < aoas.length; i++) {
        const h = (aoas[i][0] || []).map(v => String(v ?? ''));
        if (!this.sameHeader(firstHeader, h)) {
          throw new Error(
            `Header mismatch in file #${i + 1}. Fix headers in Excel or disable “Require same header”.`
          );
        }
      }
    }

    const out: any[][] = [];
    out.push(firstHeader);

    for (let i = 0; i < aoas.length; i++) {
      const a = aoas[i];
      const startRow = (i === 0) ? 1 : (this.includeHeaderOnce() ? 1 : 0);

      for (let r = startRow; r < a.length; r++) {
        const row = a[r] || [];
        out.push(this.fixRowLength(row, firstHeader.length));
      }
    }
    return out;
  }

  // Read selected sheet from a file into AOA with options applied
  private readSheetAOA(f: FileItem): any[][] {
    const ws = f.wb!.Sheets[f.sheetName];
    if (!ws) throw new Error(`Missing sheet "${f.sheetName}" in ${f.name}`);

    const aoa = XLSX.utils.sheet_to_json<any[]>(ws, {
      header: 1,
      raw: false,
      defval: '',
      blankrows: !this.skipBlankRows(),
    }) as any[][];

    const cleaned = aoa.map(row =>
      (row || []).map(cell => {
        const v = cell == null ? '' : String(cell);
        return this.trimCells() ? v.trim() : v;
      })
    );

    const filtered = this.skipBlankRows()
      ? cleaned.filter(r => r.some(c => String(c ?? '').trim().length > 0))
      : cleaned;

    return filtered;
  }

  // ---------- multi-sheet naming helpers ----------
  private buildOutputSheetName(index: number, f: FileItem): string {
    const sheet = f.sheetName || 'Sheet';
    if (this.sheetNaming() === 'sheet') return sheet;

    if (this.sheetNaming() === 'index-sheet') {
      const ix = String(index + 1).padStart(2, '0');
      return `${ix} - ${sheet}`;
    }

    // file-sheet
    const base = this.stripExt(f.name);
    return `${base} - ${sheet}`;
  }

  private clamp31(name: string) {
    const n = (name || 'Sheet').trim() || 'Sheet';
    return n.length <= 31 ? n : n.slice(0, 31);
  }

  private uniqueSheetName(name: string, used: Set<string>) {
    if (!used.has(name)) return name;
    // Excel: keep within 31 chars, add (2),(3)...
    let i = 2;
    while (i < 1000) {
      const suffix = ` (${i})`;
      const base = name.slice(0, Math.max(0, 31 - suffix.length));
      const candidate = `${base}${suffix}`;
      if (!used.has(candidate)) return candidate;
      i++;
    }
    return name.slice(0, 31);
  }

  // ---------- generic helpers ----------
  private fixRowLength(row: any[], len: number): any[] {
    const out = [...row];
    if (out.length > len) return out.slice(0, len);
    while (out.length < len) out.push('');
    return out;
  }

  private sameHeader(a: string[], b: string[]): boolean {
    const norm = (x: string) => x.trim().toLowerCase();
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (norm(a[i] || '') !== norm(b[i] || '')) return false;
    }
    return true;
  }

  private isExcel(name: string) {
    const n = name.toLowerCase();
    return n.endsWith('.xlsx') || n.endsWith('.xls') || n.endsWith('.xlsm') || n.endsWith('.xlsb');
  }

  private stripExt(name: string) {
    return name.replace(/\.[^.]+$/, '');
  }

  formatBytes(bytes: number) {
    if (!bytes || bytes < 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    let n = bytes;
    let i = 0;
    while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
    const val = i === 0 ? String(Math.round(n)) : n.toFixed(2);
    return `${val} ${units[i]}`;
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
  moveUp(index: number) {
  const list = [...this.files()];
  if (index <= 0 || index >= list.length) return;

  const tmp = list[index - 1];
  list[index - 1] = list[index];
  list[index] = tmp;

  this.files.set(list);
  this.refreshPreview(); // ✅ immediate reflect
}

moveDown(index: number) {
  const list = [...this.files()];
  if (index < 0 || index >= list.length - 1) return;

  const tmp = list[index + 1];
  list[index + 1] = list[index];
  list[index] = tmp;

  this.files.set(list);
  this.refreshPreview(); // ✅ immediate reflect
}

}
