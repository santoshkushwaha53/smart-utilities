import { CommonModule } from '@angular/common';
import { Component, computed, signal, OnDestroy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import * as XLSX from 'xlsx';

type Issue = { label: string; value: string; type: 'warning' | 'info' };

@Component({
  standalone: true,
  selector: 'app-clean-excel-page',
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './clean-excel.page.html',
  styleUrl: './clean-excel.page.scss',
})
export class CleanExcelPage implements OnDestroy {
  privacyLine = 'Privacy-first: runs locally in your browser — no uploads.';
  adsenseSafeNote = 'Your Excel file stays private on your device. No file is uploaded.';

  fileName = signal<string>('');
  fileSize = signal<number>(0);
  lastError = signal<string>('');
  isDragging = signal<boolean>(false);

  wb = signal<XLSX.WorkBook | null>(null);
  sheetNames = signal<string[]>([]);
  activeSheet = signal<string>('');

  originalTable = signal<string[][]>([]);
  cleanedTable = signal<string[][]>([]);
  workerIssueSummary = signal<Issue[] | null>(null);
  workerCleanSummary = signal<{ rows: number; cols: number } | null>(null);

  outputName = signal<string>('cleaned-excel');
  private worker?: Worker;

  removeDuplicates = signal<boolean>(true);
  trimSpaces = signal<boolean>(true);
  fixHeaders = signal<boolean>(true);
  removeEmptyRows = signal<boolean>(true);
  removeEmptyCols = signal<boolean>(true);
  autoFormatTable = signal<boolean>(true);

  showProgressModal = signal<boolean>(false);
  showDownloadReady = signal<boolean>(false);
  processingProgress = signal<number>(0);
  processingMessage = signal<string>('Preparing your file...');

  maxFileSize = 100 * 1024 * 1024;
  workerFileSize = 40 * 1024 * 1024;
  warningFileSize = 18 * 1024 * 1024;

  previewLimit = 10;

  canClean = computed(() => !!this.activeSheet() && (!this.useWorker() ? !!this.wb() : true));
  prettySize = computed(() => this.formatBytes(this.fileSize()));
  originalPreview = computed(() => this.originalTable().slice(0, this.previewLimit));
  cleanedPreview = computed(() => this.cleanedTable().slice(0, this.previewLimit));
  issueSummary = computed(() => this.workerIssueSummary() ?? this.scanIssues(this.originalTable()));
  cleanedSummary = computed(() => this.workerCleanSummary() ?? ({
    rows: this.cleanedTable().length,
    cols: this.cleanedTable()[0]?.length || 0,
  }));
  isFileTooLarge = computed(() => this.fileSize() > this.maxFileSize);
  isFileLarge = computed(() => this.fileSize() > this.warningFileSize);
  useWorker = computed(() => this.fileSize() > this.workerFileSize);

  onPickFile(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.loadFile(file);
    input.value = '';
  }

  onDrop(ev: DragEvent) {
    ev.preventDefault();
    this.isDragging.set(false);
    const file = ev.dataTransfer?.files?.[0];
    if (!file) return;
    this.loadFile(file);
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
    this.disposeWorker();
    this.fileName.set('');
    this.fileSize.set(0);
    this.lastError.set('');
    this.wb.set(null);
    this.sheetNames.set([]);
    this.activeSheet.set('');
    this.originalTable.set([]);
    this.cleanedTable.set([]);
    this.workerIssueSummary.set(null);
    this.workerCleanSummary.set(null);
    this.outputName.set('cleaned-excel');
  }

  private async loadFile(file: File) {
    this.lastError.set('');
    const name = file.name.toLowerCase();
    const accepted = name.endsWith('.xlsx') || name.endsWith('.xls') || name.endsWith('.xlsm') || name.endsWith('.xlsb');
    if (!accepted) {
      this.lastError.set('Please upload a valid Excel file (.xlsx, .xls, .xlsm, .xlsb).');
      return;
    }

    this.fileName.set(file.name);
    this.fileSize.set(file.size);
    this.workerIssueSummary.set(null);
    this.workerCleanSummary.set(null);

    if (file.size > this.maxFileSize) {
      // Show only a warning for extra-large files, no hard rejection.
    }

    if (file.size > this.workerFileSize) {
      await this.loadFileWorker(file);
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array', bookVBA: false });
      this.wb.set(workbook);
      this.sheetNames.set(workbook.SheetNames || []);
      const defaultSheet = workbook.SheetNames?.[0] || '';
      this.activeSheet.set(defaultSheet);
      this.outputName.set(this.stripExt(file.name));
      this.loadSheet(defaultSheet);
    } catch (error) {
      this.lastError.set('Could not read this Excel file. Try saving it as a new .xlsx and upload again.');
      this.wb.set(null);
      this.sheetNames.set([]);
      this.activeSheet.set('');
      this.originalTable.set([]);
      this.cleanedTable.set([]);
    }
  }

  onSheetChange(sheet: string) {
    this.activeSheet.set(sheet);
    this.loadSheet(sheet);
  }

  async loadSheet(sheetName: string) {
    if (!sheetName) return;
    if (this.useWorker()) {
      await this.loadWorkerSheet(sheetName);
      return;
    }

    const workbook = this.wb();
    if (!workbook) return;

    try {
      const ws = workbook.Sheets[sheetName];
      const raw = XLSX.utils.sheet_to_json<any[]>(ws, {
        header: 1,
        raw: false,
        defval: '',
        blankrows: true,
      });

      const table = raw.map((row) => (row || []).map((cell) => String(cell ?? '')));
      this.originalTable.set(table);
      this.processCleaned();
    } catch {
      this.lastError.set('Could not parse the selected sheet. Try another sheet or save the file again.');
      this.originalTable.set([]);
      this.cleanedTable.set([]);
    }
  }

  processCleaned() {
    const original = this.originalTable();
    if (!original.length) {
      this.cleanedTable.set([]);
      return;
    }

    let table = original.map((row) => row.map((cell) => String(cell ?? '')));
    const header = table[0] || [];
    const body = table.slice(1);

    if (this.trimSpaces()) {
      table = table.map((row) => row.map((cell) => String(cell).trim()));
    }

    if (this.removeEmptyCols()) {
      table = this.dropEmptyColumns(table);
    }

    if (this.removeEmptyRows()) {
      const cols = Math.max(...table.map((row) => row.length));
      const cleanedRows = table.filter((row, index) => {
        if (index === 0) return true;
        return row.some((cell) => String(cell).trim().length > 0);
      });
      table = cleanedRows;
    }

    if (this.fixHeaders()) {
      table = this.fixHeaderRow(table);
    }

    if (this.removeDuplicates()) {
      table = this.dropDuplicateRows(table);
    }

    if (this.autoFormatTable()) {
      table = this.formatTable(table);
    }

    this.cleanedTable.set(table);
  }

  private fixHeaderRow(table: string[][]): string[][] {
    if (!table.length) return table;
    const header = table[0].map((cell, index) => this.buildHeaderCell(String(cell), index));
    const used = new Map<string, number>();

    const normalized = header.map((text) => {
      const count = used.get(text) ?? 0;
      used.set(text, count + 1);
      return count === 0 ? text : `${text} ${count + 1}`;
    });

    const rest = table.slice(1);
    return [normalized, ...rest];
  }

  private buildHeaderCell(value: string, index: number) {
    let text = String(value ?? '').trim();
    text = text.replace(/[\r\n]+/g, ' ');
    text = text.replace(/[^\w\d ]+/g, ' ').trim();
    text = text.replace(/\s+/g, ' ');
    if (!text) {
      text = `Column ${index + 1}`;
    }
    return text
      .split(' ')
      .filter(Boolean)
      .map((word) => word[0].toUpperCase() + word.slice(1).toLowerCase())
      .join(' ');
  }

  private dropEmptyColumns(table: string[][]): string[][] {
    if (!table.length) return table;
    const maxCols = Math.max(...table.map((row) => row.length));
    const keep = Array.from({ length: maxCols }, (_, index) => {
      return table.some((row) => String(row[index] ?? '').trim().length > 0);
    });
    return table.map((row) => row.filter((_, idx) => keep[idx]));
  }

  private dropDuplicateRows(table: string[][]): string[][] {
    if (table.length <= 1) return table;
    const header = table[0];
    const seen = new Set<string>();
    const body = table.slice(1).filter((row) => {
      const key = row.map((cell) => String(cell).trim()).join('\u0000');
      if (!key.length) return true;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    return [header, ...body];
  }

  private formatTable(table: string[][]): string[][] {
    if (!table.length) return table;
    const maxCols = Math.max(...table.map((row) => row.length));
    return table.map((row) => {
      const result = [...row];
      while (result.length < maxCols) {
        result.push('');
      }
      return result;
    });
  }

  private scanIssues(table: string[][]): Issue[] {
    if (!table.length) return [];

    const header = table[0] || [];
    const rows = table.slice(1);
    const maxCols = Math.max(...table.map((row) => row.length));

    const blankHeaders = header.filter((cell) => !String(cell).trim()).length;
    const duplicates = this.countDuplicates(rows);
    const emptyRows = rows.filter((row) => row.every((cell) => !String(cell).trim())).length;
    const inconsistentRows = rows.filter((row) => row.length !== maxCols).length;
    const emptyCols = Array.from({ length: maxCols }).filter((_, index) =>
      table.every((row) => !String(row[index] ?? '').trim())
    ).length;

    const issues: Issue[] = [];
    if (duplicates > 0) {
      issues.push({ label: 'Duplicate rows', value: `${duplicates} duplicate row(s) found`, type: 'warning' });
    }
    if (blankHeaders > 0) {
      issues.push({ label: 'Blank headers', value: `${blankHeaders} empty header cell(s) detected`, type: 'warning' });
    }
    if (emptyRows > 0) {
      issues.push({ label: 'Empty rows', value: `${emptyRows} blank row(s) detected`, type: 'info' });
    }
    if (emptyCols > 0) {
      issues.push({ label: 'Empty columns', value: `${emptyCols} blank column(s) detected`, type: 'info' });
    }
    if (inconsistentRows > 0) {
      issues.push({ label: 'Inconsistent row lengths', value: `${inconsistentRows} row(s) have different column counts`, type: 'warning' });
    }
    if (!issues.length) {
      issues.push({ label: 'Clean file detected', value: 'Looks good! No obvious issues were found in the sheet.', type: 'info' });
    }

    return issues;
  }

  private countDuplicates(rows: string[][]): number {
    const seen = new Map<string, number>();
    let duplicates = 0;
    rows.forEach((row) => {
      const key = row.map((cell) => String(cell).trim()).join('\u0000');
      const count = seen.get(key) || 0;
      if (count >= 1) duplicates += 1;
      seen.set(key, count + 1);
    });
    return duplicates;
  }

  async downloadCleanedFile() {
    if (!this.canClean()) return;

    this.showProgressModal.set(true);
    this.showDownloadReady.set(false);
    this.processingProgress.set(0);
    this.processingMessage.set('Preparing your cleaned sheet...');
    const startTime = Date.now();

    try {
      await this.delay(150);
      this.processingProgress.set(20);
      this.processingMessage.set('Scanning your workbook...');

      await this.delay(220);
      this.processingProgress.set(45);
      this.processingMessage.set('Applying cleanup rules...');

      await this.delay(260);
      this.processingProgress.set(70);
      this.processingMessage.set('Finalizing the cleaned workbook...');

      await this.delay(220);
      this.processingProgress.set(92);
      this.processingMessage.set('Generating the XLSX file...');

      await this.delay(240);
      this.processingProgress.set(100);
      this.processingMessage.set('Your cleaned Excel file is ready. Click Download below to save it.');
      this.showDownloadReady.set(true);

      const elapsed = Date.now() - startTime;
      const minDuration = 2300;
      if (elapsed < minDuration) {
        await this.delay(minDuration - elapsed);
      }
    } catch (error) {
      this.showProgressModal.set(false);
      this.lastError.set('Could not generate the cleaned Excel file. Try again with a simpler sheet.');
    }
  }

  private saveCleanedFile(table: string[][]) {
    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.aoa_to_sheet(table);
    XLSX.utils.book_append_sheet(workbook, worksheet, this.safeSheetName(this.activeSheet() || 'Cleaned'));
    const arrayBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([arrayBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const name = this.safeName(this.outputName() || this.stripExt(this.fileName() || 'cleaned-excel'));
    this.saveBlob(blob, `${name}.xlsx`);
  }

  async confirmDownload() {
    if (!this.showDownloadReady()) return;
    this.processingMessage.set('Starting your download...');

    if (this.useWorker()) {
      await this.downloadCleanedFileWorker();
    } else {
      this.saveCleanedFile(this.cleanedTable());
    }

    this.processingMessage.set('Download started. You can close this window.');
    this.showDownloadReady.set(false);
    await this.delay(300);
    this.showProgressModal.set(false);
  }

  private delay(ms: number) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  onOptionChange() {
    if (this.useWorker()) {
      this.processWorkerPreview();
    } else {
      this.processCleaned();
    }
  }

  ngOnDestroy() {
    this.disposeWorker();
  }

  private workerOptions() {
    return {
      removeDuplicates: this.removeDuplicates(),
      trimSpaces: this.trimSpaces(),
      fixHeaders: this.fixHeaders(),
      removeEmptyRows: this.removeEmptyRows(),
      removeEmptyCols: this.removeEmptyCols(),
      autoFormatTable: this.autoFormatTable(),
    };
  }

  private initializeWorker() {
    if (this.worker) return;
    this.worker = new Worker(new URL('./worker/clean-excel.worker.ts', import.meta.url), {
      type: 'module',
    });
    this.worker.onmessage = (event) => this.handleWorkerMessage(event.data);
    this.worker.onerror = () => {
      this.lastError.set('Large file worker failed. Please reload the page and try again.');
      this.disposeWorker();
    };
  }

  private workerRequestId = 0;
  private pendingWorkerRequest: { id: string; resolve: (value: any) => void; reject: (reason?: any) => void } | null = null;

  private sendWorkerRequest(message: any, transfer: Transferable[] = []) {
    return new Promise<any>((resolve, reject) => {
      if (!this.worker) {
        reject(new Error('Worker is not available.'));
        return;
      }

      const id = String(++this.workerRequestId);
      this.pendingWorkerRequest = { id, resolve, reject };
      this.worker.postMessage({ ...message, id }, transfer);
    });
  }

  private handleWorkerMessage(response: any) {
    if (!this.pendingWorkerRequest || response?.id !== this.pendingWorkerRequest.id) {
      return;
    }

    const { resolve, reject } = this.pendingWorkerRequest;
    this.pendingWorkerRequest = null;
    if (response.ok) {
      resolve(response);
    } else {
      reject(new Error(response?.error || 'Worker processing failed.'));
    }
  }

  private disposeWorker() {
    if (this.worker) {
      this.worker.terminate();
      this.worker = undefined;
    }
    if (this.pendingWorkerRequest) {
      this.pendingWorkerRequest.reject(new Error('Worker disposed.'));
      this.pendingWorkerRequest = null;
    }
  }

  private async loadFileWorker(file: File) {
    this.disposeWorker();
    this.initializeWorker();
    this.showProgressModal.set(true);
    this.processingProgress.set(0);
    this.processingMessage.set('Loading your large workbook in a background worker...');

    try {
      const buffer = await file.arrayBuffer();
      const response = await this.sendWorkerRequest(
        {
          type: 'load',
          buffer,
          options: this.workerOptions(),
          previewLimit: this.previewLimit,
        },
        [buffer]
      );

      this.wb.set(null);
      this.sheetNames.set(response.sheetNames || []);
      const defaultSheet = response.activeSheet || response.sheetNames?.[0] || '';
      this.activeSheet.set(defaultSheet);
      this.originalTable.set(response.originalPreview || []);
      this.cleanedTable.set(response.cleanedPreview || []);
      this.workerIssueSummary.set(response.issueSummary || []);
      this.workerCleanSummary.set(response.cleanSummary || null);
      this.outputName.set(this.stripExt(file.name));
    } catch (error) {
      this.lastError.set('Could not load this Excel file. Try saving it as a new .xlsx and upload again.');
      this.wb.set(null);
      this.sheetNames.set([]);
      this.activeSheet.set('');
      this.originalTable.set([]);
      this.cleanedTable.set([]);
    } finally {
      this.showProgressModal.set(false);
    }
  }

  private async loadWorkerSheet(sheetName: string) {
    if (!this.worker) return;
    this.showProgressModal.set(true);
    this.processingProgress.set(0);
    this.processingMessage.set('Loading sheet preview in worker...');

    try {
      const response = await this.sendWorkerRequest({
        type: 'sheet',
        sheetName,
        options: this.workerOptions(),
        previewLimit: this.previewLimit,
      });

      this.originalTable.set(response.originalPreview || []);
      this.cleanedTable.set(response.cleanedPreview || []);
      this.workerIssueSummary.set(response.issueSummary || []);
      this.workerCleanSummary.set(response.cleanSummary || null);
      this.activeSheet.set(sheetName);
    } catch (error) {
      this.lastError.set('Could not load the selected sheet in the worker.');
      this.originalTable.set([]);
      this.cleanedTable.set([]);
    } finally {
      this.showProgressModal.set(false);
    }
  }

  private async processWorkerPreview() {
    if (!this.worker || !this.activeSheet()) return;
    this.showProgressModal.set(true);
    this.processingProgress.set(0);
    this.processingMessage.set('Reprocessing preview in worker...');

    try {
      const response = await this.sendWorkerRequest({
        type: 'sheet',
        sheetName: this.activeSheet(),
        options: this.workerOptions(),
        previewLimit: this.previewLimit,
      });

      this.originalTable.set(response.originalPreview || []);
      this.cleanedTable.set(response.cleanedPreview || []);
      this.workerIssueSummary.set(response.issueSummary || []);
      this.workerCleanSummary.set(response.cleanSummary || null);
    } catch {
      this.lastError.set('Could not update preview for this sheet in the worker.');
    } finally {
      this.showProgressModal.set(false);
    }
  }

  private async downloadCleanedFileWorker() {
    if (!this.worker) throw new Error('Worker unavailable');
    const response = await this.sendWorkerRequest({
      type: 'export',
      sheetName: this.activeSheet(),
      options: this.workerOptions(),
    });

    const arrayBuffer = response.arrayBuffer;
    const blob = new Blob([arrayBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const name = this.safeName(this.outputName() || this.stripExt(this.fileName() || 'cleaned-excel'));
    this.saveBlob(blob, `${name}.xlsx`);
  }

  private stripExt(value: string) {
    return value.replace(/\.[^.]+$/, '');
  }

  private safeName(value: string) {
    return value
      .replace(/[\/\?%*:|"<>]/g, '-')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120);
  }

  private safeSheetName(value: string) {
    return String(value || 'Cleaned').slice(0, 31);
  }

  private saveBlob(blob: Blob, filename: string) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(link.href);
  }

  downloadErrorLog() {
    const fileName = this.safeName(this.outputName() || this.stripExt(this.fileName() || 'cleaned-excel'));
    const content = [
      `Date: ${new Date().toISOString()}`,
      `File: ${this.fileName() || 'unknown'}`,
      `Size: ${this.prettySize()}`,
      '',
      'Error details:',
      this.lastError() || 'No error message available.',
    ].join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    this.saveBlob(blob, `${fileName}-error-log.txt`);
  }

  formatBytes(bytes: number) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  }
}
