import { CommonModule } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import * as pdfjsLib from 'pdfjs-dist';
import * as XLSX from 'xlsx';

const PDFJS_WORKER_SRC = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
(pdfjsLib as any).GlobalWorkerOptions.workerSrc = PDFJS_WORKER_SRC;

type Issue = { label: string; value: string; type: 'warning' | 'info' };
type BankColumnMap = {
  date?: number;
  narration?: number;
  debit?: number;
  credit?: number;
  amount?: number;
};

type CategoryRule = {
  label: string;
  terms: string[];
};

const CATEGORY_RULES: readonly CategoryRule[] = [
  { label: 'Groceries', terms: ['grocery', 'supermarket', 'market', 'food', 'cafe', 'bakery', 'mart'] },
  { label: 'Utilities', terms: ['electric', 'water', 'gas', 'utility', 'bill', 'electricity', 'internet', 'mobile'] },
  { label: 'Rent', terms: ['rent', 'lease', 'housing', 'apartment'] },
  { label: 'Travel', terms: ['uber', 'lyft', 'flight', 'taxi', 'train', 'bus', 'airlines', 'travel', 'hotel'] },
  { label: 'Dining', terms: ['restaurant', 'dining', 'cafe', 'coffee', 'bar', 'eatery', 'lunch', 'dinner'] },
  { label: 'Shopping', terms: ['shop', 'mall', 'store', 'amazon', 'flipkart', 'retail', 'purchase', 'payment'] },
  { label: 'Payroll', terms: ['salary', 'payroll', 'salary credit', 'pay', 'income', 'deposit'] },
  { label: 'Transfer', terms: ['transfer', 'neft', 'imps', 'rtgs', 'payment to', 'payment from', 'funds'] },
  { label: 'Healthcare', terms: ['hospital', 'clinic', 'pharmacy', 'health', 'medical', 'doctor'] },
  { label: 'Entertainment', terms: ['movie', 'netflix', 'spotify', 'ticket', 'concert', 'subscription', 'gaming'] },
  { label: 'Cash', terms: ['atm', 'cash', 'withdrawal', 'withdrawn'] },
];

@Component({
  standalone: true,
  selector: 'app-clean-bank-statement-page',
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './clean-bank-statement.page.html',
  styleUrl: './clean-bank-statement.page.scss',
})
export class CleanBankStatementPage {
  privacyLine = 'Privacy-first: runs locally in your browser — no uploads.';
  adsenseSafeNote = 'Your bank statement file stays on your device. Nothing is sent to a server.';

  fileName = signal('');
  fileSize = signal(0);
  lastError = signal('');
  isDragging = signal(false);
  isProcessing = signal(false);
  processingMessage = signal('Ready to clean your statement.');

  wb = signal<XLSX.WorkBook | null>(null);
  sheetNames = signal<string[]>([]);
  activeSheet = signal('');

  originalTable = signal<string[][]>([]);
  cleanedTable = signal<string[][]>([]);
  issueSummary = signal<Issue[]>([]);

  outputName = signal('bank-statement-cleaned');

  removeDuplicates = signal(true);
  standardizeDates = signal(true);
  cleanNarration = signal(true);
  categorizeExpenses = signal(true);

  currentFile = signal<File | null>(null);
  fileType = signal<'excel' | 'pdf' | ''>('');
  pdfPassword = signal('');
  pdfNeedsPassword = signal(false);
  pdfPasswordModalOpen = signal(false);

  downloadModalOpen = signal(false);
  downloadProgress = signal(0);
  downloadMessage = signal('');
  downloadReady = computed(() => this.downloadProgress() >= 100);

  maxFileSize = 120 * 1024 * 1024;
  warningFileSize = 24 * 1024 * 1024;
  previewLimit = 12;

  canDownload = computed(() => this.cleanedTable().length > 1);
  canProcess = computed(() => !!this.activeSheet() && this.originalTable().length > 1 && !this.isProcessing());
  prettySize = computed(() => this.formatBytes(this.fileSize()));
  originalPreview = computed(() => this.originalTable().slice(0, this.previewLimit));
  cleanedPreview = computed(() => this.cleanedTable().slice(0, this.previewLimit));

  onPickFile(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.loadFile(file);
    input.value = '';
  }

  async retryPdfLoad() {
    const file = this.currentFile();
    if (!file) return;
    await this.loadPdfFile(file);
  }

  async unlockPdf() {
    const file = this.currentFile();
    if (!file) return;
    await this.loadPdfFile(file);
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
    this.currentFile.set(null);
    this.fileType.set('');
    this.pdfPassword.set('');
    this.pdfNeedsPassword.set(false);
    this.fileName.set('');
    this.fileSize.set(0);
    this.lastError.set('');
    this.isProcessing.set(false);
    this.processingMessage.set('Ready to clean your statement.');
    this.wb.set(null);
    this.sheetNames.set([]);
    this.activeSheet.set('');
    this.originalTable.set([]);
    this.cleanedTable.set([]);
    this.issueSummary.set([]);
    this.outputName.set('bank-statement-cleaned');
  }

  private async loadFile(file: File) {
    this.currentFile.set(file);
    this.pdfPassword.set('');
    this.pdfNeedsPassword.set(false);
    this.pdfPasswordModalOpen.set(false);
    this.lastError.set('');

    const name = file.name.toLowerCase();
    if (name.endsWith('.pdf')) {
      this.fileType.set('pdf');
      await this.loadPdfFile(file);
      return;
    }

    const accepted = name.endsWith('.xlsx') || name.endsWith('.xls') || name.endsWith('.xlsm') || name.endsWith('.xlsb');
    if (!accepted) {
      this.fileType.set('');
      this.lastError.set('Please upload a valid bank statement file: PDF or Excel.');
      return;
    }

    this.fileType.set('excel');
    this.fileName.set(file.name);
    this.fileSize.set(file.size);
    if (file.size > this.maxFileSize) {
      this.lastError.set('This statement is large and may take longer to process.');
    }

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array', bookVBA: false });
      this.wb.set(workbook);
      this.sheetNames.set(workbook.SheetNames || []);
      const defaultSheet = workbook.SheetNames?.[0] || '';
      this.activeSheet.set(defaultSheet);
      this.outputName.set(this.safeName(this.stripExt(file.name)));
      await this.loadSheet(defaultSheet);
    } catch {
      this.lastError.set('Could not read this Excel file. Try saving it as a new .xlsx and upload again.');
      this.wb.set(null);
      this.sheetNames.set([]);
      this.activeSheet.set('');
      this.originalTable.set([]);
      this.cleanedTable.set([]);
    }
  }

  async onSheetChange(sheet: string) {
    this.activeSheet.set(sheet);
    await this.loadSheet(sheet);
  }

  async loadSheet(sheetName: string) {
    if (!sheetName) return;
    const workbook = this.wb();
    if (!workbook) return;
    this.clearStateForSheet();

    try {
      const ws = workbook.Sheets[sheetName];
      const raw = XLSX.utils.sheet_to_json<any[]>(ws, {
        header: 1,
        raw: false,
        defval: '',
        blankrows: false,
      });

      const table = raw.map((row) => (row || []).map((cell) => String(cell ?? '').trim()));
      this.originalTable.set(table);
      this.processStatement();
    } catch {
      this.lastError.set('Could not parse the selected sheet. Try another sheet or save the file again.');
      this.originalTable.set([]);
      this.cleanedTable.set([]);
    }
  }

  onOptionChange() {
    if (!this.originalTable().length) return;
    this.processStatement();
  }

  async processStatement() {
    const table = this.originalTable();
    if (!table.length) return;

    this.isProcessing.set(true);
    this.processingMessage.set('Analyzing your bank statement...');
    await this.delay(120);

    const headers = table[0] ?? [];
    let rows = table.slice(1).filter((row) => row.some((cell) => String(cell).trim().length > 0));
    let columns = this.guessColumns(headers);

    const hasHeaderRow = this.isHeaderRow(headers);
    if (!hasHeaderRow || rows.length === 0) {
      rows = table.filter((row) => row.some((cell) => String(cell).trim().length > 0));
      columns = this.guessColumnsFromRows(rows, columns);
    }

    const cleanedRows = rows.map((row) => this.normalizeRow(row, columns));
    const deduped = this.removeDuplicates() ? this.dropDuplicateRows(cleanedRows) : cleanedRows;
    const finalRows = deduped.map((row) => {
      const category = this.categorizeExpenses() ? this.detectCategory(row[1] || '') : 'Other';
      return [
        row[0],
        row[1],
        row[2],
        row[3],
        category,
      ];
    });

    const result = [['Date', 'Narration', 'Amount', 'Type', 'Category'], ...finalRows];
    this.cleanedTable.set(result);
    this.issueSummary.set(this.scanIssues(rows, columns));
    this.processingMessage.set('Bank statement cleaned and ready to download.');
    this.isProcessing.set(false);
  }

  async downloadCleanedFile() {
    if (!this.canDownload()) return;

    this.downloadModalOpen.set(true);
    this.downloadProgress.set(10);
    this.downloadMessage.set('Preparing your cleaned statement for download...');
    await this.delay(80);

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.aoa_to_sheet(this.cleanedTable());
    XLSX.utils.book_append_sheet(workbook, worksheet, this.safeSheetName(this.activeSheet() || 'Cleaned'));
    this.downloadProgress.set(45);
    await this.delay(90);

    const arrayBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
    this.downloadProgress.set(70);
    await this.delay(90);

    const blob = new Blob([arrayBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    this.downloadProgress.set(100);
    this.downloadMessage.set('Download ready — saving file locally.');
    await this.delay(120);

    this.saveBlob(blob, `${this.safeName(this.outputName() || this.stripExt(this.fileName() || 'bank-statement-cleaned'))}.xlsx`);
  }

  private clearStateForSheet() {
    this.lastError.set('');
    this.cleanedTable.set([]);
    this.issueSummary.set([]);
  }

  private async loadPdfFile(file: File) {
    this.lastError.set('');
    this.fileName.set(file.name);
    this.fileSize.set(file.size);
    if (file.size > this.maxFileSize) {
      this.lastError.set('This statement is large and may take longer to process.');
    }

    try {
      const buffer = await file.arrayBuffer();
      const loadingTask = this.createPdfLoadingTask(buffer, this.pdfPassword() || undefined);
      const pdf = await loadingTask.promise;
      const totalPages: number = pdf.numPages || 0;
      const rows: string[][] = [];

      this.pdfNeedsPassword.set(false);
      this.pdfPasswordModalOpen.set(false);

      for (let pageIndex = 1; pageIndex <= totalPages; pageIndex++) {
        const page = await pdf.getPage(pageIndex);
        const viewport = page.getViewport({ scale: 1 });
        const textContent = await page.getTextContent();
        const rawItems = this.extractTextItems(textContent, viewport.height);
        const grid = rawItems.length ? this.buildGrid(rawItems, 14, 8, true) : [];
        if (grid.length) {
          if (rows.length) rows.push([]);
          rows.push(...grid);
        }
      }

      if (!rows.length) {
        this.lastError.set('Could not extract table data from the PDF. Try a different statement or an unencrypted PDF.');
        return;
      }

      const workbook = XLSX.utils.book_new();
      const worksheet = XLSX.utils.aoa_to_sheet(rows);
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Statement');
      this.wb.set(workbook);
      this.sheetNames.set(['Statement']);
      this.activeSheet.set('Statement');
      this.outputName.set(this.safeName(this.stripExt(file.name)));
      this.pdfNeedsPassword.set(false);
      this.pdfPasswordModalOpen.set(false);
      await this.loadSheet('Statement');
    } catch (err: any) {
      const message = String(err?.message || err || 'Unable to open PDF file.');
      if (/Password/i.test(message) || err?.name === 'PasswordException') {
        this.pdfNeedsPassword.set(true);
        this.pdfPasswordModalOpen.set(true);
        this.lastError.set('This PDF is password protected. Enter the password and click Unlock.');
        return;
      }
      this.lastError.set('Could not read this PDF. ' + message);
      this.wb.set(null);
      this.sheetNames.set([]);
      this.activeSheet.set('');
      this.originalTable.set([]);
      this.cleanedTable.set([]);
    }
  }

  private extractTextItems(textContent: any, pageHeight: number) {
    const items: { str: string; x: number; y: number; w: number; h: number; fs: number }[] = [];
    for (const item of (textContent?.items || [])) {
      if (typeof item?.str !== 'string') continue;
      const str = item.str;
      if (!str.trim()) continue;
      const tr: number[] = Array.isArray(item.transform) ? item.transform : [1, 0, 0, 1, 0, 0];
      const x = +tr[4] || 0;
      const yRaw = +tr[5] || 0;
      const y = pageHeight - yRaw;
      const fs = Math.max(Math.abs(tr[3] || 0), Math.abs(tr[0] || 0)) || 10;
      const w = item.width > 0 ? item.width : (str.length * fs * 0.52);
      const h = item.height > 0 ? item.height : fs;
      items.push({ str, x, y, w, h, fs });
    }
    return items;
  }

  private buildGrid(items: { str: string; x: number; y: number; w: number; h: number; fs: number }[], colGapPt: number, rowTolPt: number, trimEmpty: boolean) {
    if (!items.length) return [];

    const sorted = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
    const rows: typeof items[] = [];

    for (const item of sorted) {
      if (!rows.length || Math.abs(item.y - rows[rows.length - 1][0].y) > rowTolPt) {
        rows.push([item]);
      } else {
        rows[rows.length - 1].push(item);
        rows[rows.length - 1].sort((a, b) => a.x - b.x);
      }
    }

    const grid = rows.map((row) => {
      const byX = [...row].sort((a, b) => a.x - b.x);
      const cells: string[] = [byX[0].str];
      for (let i = 1; i < byX.length; i++) {
        const prev = byX[i - 1];
        const prevW = prev.w > 0 ? prev.w : prev.str.length * prev.fs * 0.52;
        const gap = byX[i].x - (prev.x + prevW);
        if (gap > colGapPt) {
          cells.push(byX[i].str);
        } else {
          cells[cells.length - 1] = cells[cells.length - 1] + ' ' + byX[i].str;
        }
      }
      return cells;
    });

    return trimEmpty ? grid.filter((row) => row.some((cell) => cell.trim())) : grid;
  }

  private isHeaderRow(row: string[]): boolean {
    if (!row?.length) return false;
    const headerText = row.map((cell) => String(cell || '').toLowerCase()).join(' ');
    return /date|transaction|txn|value date|description|narration|details|particulars|remarks|debit|credit|amount/.test(headerText);
  }

  private guessColumnsFromRows(rows: string[][], current: BankColumnMap): BankColumnMap {
    if (!rows.length) return current;

    const sample = rows.slice(0, 6);
    const maxCols = Math.max(...sample.map((row) => row.length));
    const stats = Array.from({ length: maxCols }, () => ({ date: 0, text: 0, numeric: 0, positive: 0, negative: 0 }));

    for (const row of sample) {
      for (let col = 0; col < maxCols; col++) {
        const value = String(row[col] ?? '').trim();
        if (!value) continue;
        if (this.parseDateToISO(value)) stats[col].date += 1;

        const parsed = this.parseNumeric(value);
        if (parsed !== null) {
          stats[col].numeric += 1;
          if (parsed >= 0) stats[col].positive += 1;
          if (parsed < 0) stats[col].negative += 1;
        } else {
          stats[col].text += 1;
        }
      }
    }

    const date = current.date ?? stats.reduce((best, cur, index) => (cur.date > stats[best].date ? index : best), 0);
    const narration = current.narration ?? stats.reduce((best, cur, index) => {
      const score = cur.text - cur.numeric;
      const bestScore = stats[best].text - stats[best].numeric;
      return score > bestScore ? index : best;
    }, 1);

    const numericCols = stats
      .map((stat, index) => ({ index, numeric: stat.numeric, positive: stat.positive, negative: stat.negative }))
      .filter((col) => col.numeric > 0)
      .sort((a, b) => b.numeric - a.numeric);

    let debit = current.debit;
    let credit = current.credit;
    let amount = current.amount;

    if (!debit && !credit && !amount && numericCols.length > 0) {
      if (numericCols.length === 1) {
        amount = numericCols[0].index;
      } else {
        debit = numericCols[0].index;
        credit = numericCols[1].index;
        amount = numericCols[0].index;
      }
    }

    return {
      date,
      narration,
      debit,
      credit,
      amount,
    };
  }

  private guessColumns(headers: string[]): BankColumnMap {
    const normalized = headers.map((header) => String(header || '').toLowerCase());

    const find = (patterns: RegExp[]) => {
      for (let i = 0; i < normalized.length; i++) {
        if (patterns.some((pattern) => pattern.test(normalized[i]))) return i;
      }
      return undefined;
    };

    return {
      date: find([/date/, /txn date/, /transaction date/, /value date/, /posted/]),
      narration: find([/description/, /narration/, /details/, /particulars/, /transaction/, /remarks/]),
      debit: find([/debit|withdrawal|outflow|dr|amount debit/]),
      credit: find([/credit|deposit|inflow|cr|amount credit/]),
      amount: find([/amount|amt|value|transaction amount|txn amount/]),
    };
  }

  private normalizeRow(row: string[], columns: BankColumnMap): string[] {
    const dateCell = this.valueFromIndex(row, columns.date) || this.valueFromIndex(row, columns.date, 1);
    const narrationCell = this.valueFromIndex(row, columns.narration) || this.valueFromIndex(row, columns.narration, 1) || this.valueFromIndex(row, columns.amount, 2);
    const debitCell = this.valueFromIndex(row, columns.debit);
    const creditCell = this.valueFromIndex(row, columns.credit);
    const amountCell = this.valueFromIndex(row, columns.amount);

    const normalizedDate = this.standardizeDates() ? this.normalizeDate(dateCell) : dateCell;
    const cleanNarration = this.cleanNarration() ? this.normalizeNarration(narrationCell) : narrationCell || '';

    const amount = this.pickAmount(debitCell, creditCell, amountCell);
    const type = this.pickType(debitCell, creditCell, amount);

    return [normalizedDate, cleanNarration, amount, type, ''];
  }

  private valueFromIndex(row: string[], index?: number, fallbackOffset = 0): string {
    if (typeof index !== 'number' || index < 0 || index >= row.length) return '';
    return String(row[index + fallbackOffset] ?? '').trim();
  }

  private pickAmount(debitCell: string, creditCell: string, amountCell: string): string {
    const parsedDebit = this.parseNumeric(debitCell);
    const parsedCredit = this.parseNumeric(creditCell);
    const parsedAmount = this.parseNumeric(amountCell);

    if (parsedDebit !== null && parsedDebit !== 0) return this.formatSigned(-parsedDebit);
    if (parsedCredit !== null && parsedCredit !== 0) return this.formatSigned(parsedCredit);
    if (parsedAmount !== null) return this.formatSigned(parsedAmount);
    return amountCell || '0';
  }

  private pickType(debitCell: string, creditCell: string, amount: string): 'Debit' | 'Credit' {
    const parsedDebit = this.parseNumeric(debitCell);
    const parsedCredit = this.parseNumeric(creditCell);
    if (parsedDebit !== null && parsedDebit !== 0) return 'Debit';
    if (parsedCredit !== null && parsedCredit !== 0) return 'Credit';
    const value = this.parseNumeric(amount);
    return value !== null && value < 0 ? 'Debit' : 'Credit';
  }

  private formatSigned(value: number): string {
    return value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  private parseNumeric(value: string): number | null {
    if (!value) return null;
    const normalized = String(value).replace(/[\s,₹$₹]/g, '').replace(/--+/g, '-').trim();
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : null;
  }

  private normalizeDate(value: string): string {
    if (!value) return '';
    const trimmed = String(value).trim();
    const iso = this.parseDateToISO(trimmed);
    return iso || trimmed;
  }

  private parseDateToISO(value: string): string | null {
    const cleaned = value.replace(/[.]/g, '/').replace(/-/g, '/').replace(/\s+/g, ' ').trim();
    const parts = cleaned.split(/[\/\s]+/).map((part) => part.trim()).filter(Boolean);

    if (parts.length === 3 && /^\d+$/.test(parts.join(''))) {
      const [a, b, c] = parts;
      if (a.length === 4) {
        const year = Number(a);
        const month = Number(b);
        const day = Number(c);
        const candidate = new Date(Date.UTC(year, month - 1, day));
        if (!isNaN(candidate.getTime())) return candidate.toISOString().slice(0, 10);
      }
      if (c.length === 4) {
        const day = Number(a);
        const month = Number(b);
        const year = Number(c);

        if (day > 12 && month <= 12) {
          const candidate = new Date(Date.UTC(year, month - 1, day));
          if (!isNaN(candidate.getTime())) return candidate.toISOString().slice(0, 10);
        }

        if (month > 12 && day <= 12) {
          const candidate = new Date(Date.UTC(year, day - 1, month));
          if (!isNaN(candidate.getTime())) return candidate.toISOString().slice(0, 10);
        }

        const ddmmyyyy = new Date(Date.UTC(year, month - 1, day));
        if (!isNaN(ddmmyyyy.getTime())) return ddmmyyyy.toISOString().slice(0, 10);
      }
    }

    const parsed = new Date(cleaned);
    if (!isNaN(parsed.getTime())) {
      const year = parsed.getFullYear();
      const month = String(parsed.getMonth() + 1).padStart(2, '0');
      const day = String(parsed.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    }
    return null;
  }

  private normalizeNarration(value: string): string {
    return String(value)
      .trim()
      .replace(/\s+/g, ' ')
      .replace(/\s*[-–—]\s*/g, ' - ');
  }

  private detectCategory(narration: string): string {
    const lowered = String(narration).toLowerCase();
    for (const rule of CATEGORY_RULES) {
      if (rule.terms.some((term) => lowered.includes(term))) {
        return rule.label;
      }
    }
    return lowered.match(/salary|bonus|pay|credit/) ? 'Payroll' : 'Other';
  }

  private dropDuplicateRows(rows: string[][]): string[][] {
    const seen = new Set<string>();
    return rows.filter((row) => {
      const key = row.map((cell) => String(cell ?? '').trim().toLowerCase()).join('|');
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  private scanIssues(rows: string[][], columns: BankColumnMap): Issue[] {
    const issues: Issue[] = [];
    if (!rows.length) {
      issues.push({ label: 'No statement rows', value: 'Please make sure the sheet contains transaction rows.', type: 'warning' });
      return issues;
    }

    const missingDates = rows.filter((row) => !this.normalizeDate(this.valueFromIndex(row, columns.date))).length;
    const duplicates = rows.length - new Set(rows.map((row) => row.map((cell) => String(cell ?? '').trim().toLowerCase()).join('|'))).size;
    const uncategorized = rows.filter((row) => this.detectCategory(this.normalizeNarration(this.valueFromIndex(row, columns.narration))) === 'Other').length;

    if (missingDates) {
      issues.push({ label: 'Missing dates', value: `${missingDates} row(s) with unrecognized date format`, type: 'warning' });
    }
    if (duplicates) {
      issues.push({ label: 'Duplicate rows', value: `${duplicates} duplicate transaction row(s) found`, type: 'warning' });
    }
    if (uncategorized) {
      issues.push({ label: 'Uncategorized entries', value: `${uncategorized} row(s) could not be auto-classified`, type: 'info' });
    }
    if (!columns.date || !columns.narration || (!columns.debit && !columns.credit && !columns.amount)) {
      issues.push({ label: 'Column hints', value: 'Statement may use uncommon headings. Manual review is recommended.', type: 'info' });
    }
    if (!issues.length) {
      issues.push({ label: 'Ready to export', value: 'Your bank statement looks ready to clean and categorize.', type: 'info' });
    }

    return issues;
  }

  closeDownloadModal() {
    this.downloadModalOpen.set(false);
  }

  private createPdfLoadingTask(data: ArrayBuffer, password?: string) {
    return (pdfjsLib as any).getDocument({ data, password });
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

  private stripExt(value: string) {
    return value.replace(/\.[^.]+$/, '');
  }

  private safeName(value: string) {
    return String(value || '').replace(/[\/\?%*:|"<>]/g, '-').replace(/\s+/g, ' ').trim().slice(0, 120);
  }

  private safeSheetName(value: string) {
    return String(value || 'Cleaned').slice(0, 31);
  }

  private delay(ms: number) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  private formatBytes(bytes: number) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  }
}
