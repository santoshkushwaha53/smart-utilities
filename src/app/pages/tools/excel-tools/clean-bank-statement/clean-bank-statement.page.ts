import { CommonModule } from '@angular/common';
import { Component, OnDestroy, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { PDFJS_WORKER_SRC } from '../../../../core/pdf/pdfjs-worker';
import * as pdfjsLib from 'pdfjs-dist';
import { createWorker } from 'tesseract.js';
import * as XLSX from 'xlsx';

(pdfjsLib as any).GlobalWorkerOptions.workerSrc = PDFJS_WORKER_SRC;

type Issue = { label: string; value: string; type: 'warning' | 'info' };
type BankColumnMap = {
  date?: number;
  narration?: number;
  debit?: number;
  credit?: number;
  amount?: number;
  balance?: number;
};

type CategoryRule = {
  label: string;
  terms: string[];
};

type SupportedFileType = 'excel' | 'pdf' | 'image' | '';
type ExtractionSource = 'excel' | 'native-text' | 'ocr' | 'image-ocr';
type ExtractionMode = 'excel' | 'native-pdf' | 'ocr-only' | 'hybrid' | 'image-ocr' | '';

type RawExtractRow = {
  page: number;
  order: number;
  cells: string[];
  rawText: string;
  source: ExtractionSource;
  confidence: number;
};

type TransactionRecord = {
  order: number;
  page: number;
  date: string;
  description: string;
  debit: string;
  credit: string;
  amount: string;
  balance: string;
  type: 'Debit' | 'Credit' | 'Unknown';
  category: string;
  status: 'Ready' | 'Needs Review';
  reviewReason: string;
  source: ExtractionSource;
  rawText: string;
};

type SummaryCard = {
  label: string;
  value: string;
  tone: 'accent' | 'muted' | 'warn';
};

type PdfPasswordPromptMode = 'optional' | 'required';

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
  styleUrls: ['./clean-bank-statement.page.scss'],
})
export class CleanBankStatementPage implements OnDestroy {
  privacyLine = 'Everything runs on-device inside your browser.';
  adsenseSafeNote = 'Native PDF text is used first. OCR only starts when the file is scanned or image-based.';
  trustPoints = [
    'Bank, credit card, and debit card statements',
    'PDF, scanned PDF, JPG, and PNG support',
    'No guessing: unclear rows stay marked as Needs Review',
  ];

  fileName = signal('');
  fileSize = signal(0);
  fileType = signal<SupportedFileType>('');
  extractionMode = signal<ExtractionMode>('');
  extractionNotes = signal<string[]>([]);
  lastError = signal('');
  isDragging = signal(false);
  isProcessing = signal(false);
  processingMessage = signal('Upload a statement to extract transactions.');

  currentFile = signal<File | null>(null);
  wb = signal<XLSX.WorkBook | null>(null);
  sheetNames = signal<string[]>([]);
  activeSheet = signal('');

  rawExtractRows = signal<RawExtractRow[]>([]);
  transactions = signal<TransactionRecord[]>([]);
  issueSummary = signal<Issue[]>([]);

  outputName = signal('statement-to-excel');
  currentPasswordAttempt = signal('');
  pdfNeedsPassword = signal(false);
  pdfPasswordModalOpen = signal(false);
  pdfPasswordVisible = signal(false);
  pdfPasswordError = signal('');
  pdfPasswordPromptMode = signal<PdfPasswordPromptMode>('optional');

  downloadModalOpen = signal(false);
  downloadProgress = signal(0);
  downloadMessage = signal('');

  removeDuplicates = signal(true);
  standardizeDates = signal(true);
  cleanNarration = signal(true);
  categorizeExpenses = signal(true);

  maxFileSize = 120 * 1024 * 1024;
  warningFileSize = 24 * 1024 * 1024;

  private ocrWorker: any | null = null;
  private ocrLoggerSlot: ((m: any) => void) | null = null;

  canDownload = computed(() => this.transactions().length > 0);
  prettySize = computed(() => this.formatBytes(this.fileSize()));
  hasFile = computed(() => !!this.fileName());
  reviewCount = computed(() => this.transactions().filter((row) => row.status === 'Needs Review').length);
  readyCount = computed(() => this.transactions().filter((row) => row.status === 'Ready').length);
  rawPreview = computed(() => this.rawExtractRows().slice(0, 12));
  transactionsPreview = computed(() => this.transactions().slice(0, 24));
  processingActive = computed(() => this.isProcessing() || this.downloadModalOpen());
  extractionLabel = computed(() => {
    switch (this.extractionMode()) {
      case 'excel':
        return 'Spreadsheet import';
      case 'native-pdf':
        return 'Native PDF text';
      case 'ocr-only':
        return 'OCR extraction';
      case 'hybrid':
        return 'Native PDF + OCR';
      case 'image-ocr':
        return 'Image OCR';
      default:
        return 'Ready';
    }
  });

  summaryCards = computed<SummaryCard[]>(() => {
    const rows = this.transactions();
    const debitTotal = rows.reduce((sum, row) => sum + (this.parseNumeric(row.debit) || 0), 0);
    const creditTotal = rows.reduce((sum, row) => sum + (this.parseNumeric(row.credit) || 0), 0);
    return [
      { label: 'Transactions', value: String(rows.length), tone: 'accent' },
      { label: 'Needs review', value: String(this.reviewCount()), tone: this.reviewCount() ? 'warn' : 'muted' },
      { label: 'Debits', value: this.formatMoney(debitTotal), tone: 'muted' },
      { label: 'Credits', value: this.formatMoney(creditTotal), tone: 'muted' },
    ];
  });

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

  ngOnDestroy() {
    this.terminateOcrWorker();
  }

  reset() {
    this.terminateOcrWorker();
    this.currentFile.set(null);
    this.fileName.set('');
    this.fileSize.set(0);
    this.fileType.set('');
    this.extractionMode.set('');
    this.extractionNotes.set([]);
    this.lastError.set('');
    this.isProcessing.set(false);
    this.processingMessage.set('Upload a statement to extract transactions.');
    this.wb.set(null);
    this.sheetNames.set([]);
    this.activeSheet.set('');
    this.rawExtractRows.set([]);
    this.transactions.set([]);
    this.issueSummary.set([]);
    this.outputName.set('statement-to-excel');
    this.currentPasswordAttempt.set('');
    this.pdfNeedsPassword.set(false);
    this.pdfPasswordModalOpen.set(false);
    this.pdfPasswordVisible.set(false);
    this.pdfPasswordError.set('');
    this.pdfPasswordPromptMode.set('optional');
    this.downloadModalOpen.set(false);
    this.downloadProgress.set(0);
    this.downloadMessage.set('');
  }

  async retryCurrentFile() {
    const file = this.currentFile();
    if (!file) return;
    await this.loadFile(file);
  }

  togglePasswordVisibility() {
    this.pdfPasswordVisible.set(!this.pdfPasswordVisible());
  }

  closePdfPasswordModal() {
    this.pdfPasswordModalOpen.set(false);
  }

  async continueWithPdfPassword() {
    const file = this.currentFile();
    if (!file) return;
    if (this.pdfPasswordPromptMode() === 'required' && !this.currentPasswordAttempt().trim()) {
      this.pdfPasswordError.set('Enter the PDF password to continue.');
      return;
    }
    await this.loadPdfFile(file, this.currentPasswordAttempt().trim());
  }

  async skipPdfPassword() {
    const file = this.currentFile();
    if (!file) return;
    this.currentPasswordAttempt.set('');
    await this.loadPdfFile(file);
  }

  async onSheetChange(sheetName: string) {
    this.activeSheet.set(sheetName);
    await this.loadSheet(sheetName);
  }

  onOptionChange() {
    if (!this.rawExtractRows().length) return;
    this.processRawRows(this.rawExtractRows(), this.extractionMode());
  }

  async downloadCleanedFile() {
    if (!this.canDownload()) return;

    this.downloadModalOpen.set(true);
    this.downloadProgress.set(12);
    this.downloadMessage.set('Preparing workbook with Transactions, Summary, and Raw Extract sheets...');
    await this.delay(80);

    const workbook = XLSX.utils.book_new();

    const transactionsSheet = XLSX.utils.json_to_sheet(this.transactions().map((row) => ({
      Order: row.order,
      Page: row.page,
      Date: row.date,
      Description: row.description,
      Debit: row.debit,
      Credit: row.credit,
      Amount: row.amount,
      Balance: row.balance,
      Type: row.type,
      Category: row.category,
      Status: row.status,
      ReviewReason: row.reviewReason,
      Source: row.source,
      RawText: row.rawText,
    })));
    XLSX.utils.book_append_sheet(workbook, transactionsSheet, 'Transactions');

    this.downloadProgress.set(38);
    await this.delay(80);

    const summaryRows = [
      { Metric: 'File', Value: this.fileName() || '—' },
      { Metric: 'Extraction mode', Value: this.extractionLabel() },
      { Metric: 'Transactions', Value: String(this.transactions().length) },
      { Metric: 'Ready rows', Value: String(this.readyCount()) },
      { Metric: 'Needs review', Value: String(this.reviewCount()) },
      { Metric: 'Total debits', Value: this.summaryCards().find((item) => item.label === 'Debits')?.value || '0.00' },
      { Metric: 'Total credits', Value: this.summaryCards().find((item) => item.label === 'Credits')?.value || '0.00' },
      { Metric: 'Notes', Value: this.extractionNotes().join(' | ') || 'No extra notes.' },
      { Metric: 'Privacy', Value: this.privacyLine },
    ];
    const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
    XLSX.utils.book_append_sheet(workbook, summarySheet, 'Summary');

    this.downloadProgress.set(63);
    await this.delay(80);

    const maxCells = this.rawExtractRows().reduce((max, row) => Math.max(max, row.cells.length), 0);
    const rawRowsForExport = this.rawExtractRows().map((row) => {
      const record: Record<string, string | number> = {
        Page: row.page,
        Order: row.order,
        Source: row.source,
        Confidence: row.confidence,
        RawText: row.rawText,
      };
      for (let index = 0; index < maxCells; index++) {
        record[`Cell ${index + 1}`] = row.cells[index] || '';
      }
      return record;
    });
    const rawSheet = XLSX.utils.json_to_sheet(rawRowsForExport);
    XLSX.utils.book_append_sheet(workbook, rawSheet, 'Raw Extract');

    this.downloadProgress.set(84);
    await this.delay(90);

    const arrayBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([arrayBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    this.downloadProgress.set(100);
    this.downloadMessage.set('Workbook ready. Saving it locally now.');
    await this.delay(100);

    this.saveBlob(blob, `${this.safeName(this.outputName() || this.stripExt(this.fileName() || 'statement-to-excel'))}.xlsx`);
  }

  closeDownloadModal() {
    this.downloadModalOpen.set(false);
  }

  trackTransaction(_index: number, row: TransactionRecord) {
    return `${row.page}-${row.order}-${row.rawText}`;
  }

  trackRawRow(_index: number, row: RawExtractRow) {
    return `${row.page}-${row.order}-${row.rawText}`;
  }

  isReviewRow(row: TransactionRecord) {
    return row.status === 'Needs Review';
  }

  private async loadFile(file: File) {
    this.currentFile.set(file);
    this.fileName.set(file.name);
    this.fileSize.set(file.size);
    this.outputName.set(this.safeName(this.stripExt(file.name)) || 'statement-to-excel');
    this.lastError.set('');
    this.pdfPasswordError.set('');
    this.currentPasswordAttempt.set('');
    this.pdfPasswordVisible.set(false);
    this.pdfNeedsPassword.set(false);
    this.pdfPasswordModalOpen.set(false);
    this.pdfPasswordPromptMode.set('optional');
    this.clearExtractionState();

    if (file.size > this.maxFileSize) {
      this.lastError.set('This file is large and may take longer to process.');
    }

    const name = file.name.toLowerCase();
    if (name.endsWith('.pdf')) {
      this.fileType.set('pdf');
      this.pdfPasswordModalOpen.set(true);
      this.pdfPasswordPromptMode.set('optional');
      this.processingMessage.set('Enter the PDF password if your statement has one, or skip to continue.');
      return;
    }

    if (/\.(png|jpg|jpeg)$/i.test(name) || file.type.startsWith('image/')) {
      this.fileType.set('image');
      await this.loadImageFile(file);
      return;
    }

    if (/\.(xlsx|xls|xlsm|xlsb)$/i.test(name)) {
      this.fileType.set('excel');
      await this.loadExcelFile(file);
      return;
    }

    this.fileType.set('');
    this.lastError.set('Upload a supported bank, credit card, or debit card statement: PDF, scanned PDF, JPG, PNG, or Excel.');
  }

  private clearExtractionState() {
    this.wb.set(null);
    this.sheetNames.set([]);
    this.activeSheet.set('');
    this.extractionMode.set('');
    this.extractionNotes.set([]);
    this.rawExtractRows.set([]);
    this.transactions.set([]);
    this.issueSummary.set([]);
    this.downloadModalOpen.set(false);
    this.downloadProgress.set(0);
    this.downloadMessage.set('');
  }

  private async loadExcelFile(file: File) {
    this.isProcessing.set(true);
    this.processingMessage.set('Loading spreadsheet and extracting transaction rows...');

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array', bookVBA: false });
      this.wb.set(workbook);
      this.sheetNames.set(workbook.SheetNames || []);
      const defaultSheet = workbook.SheetNames?.[0] || '';
      this.activeSheet.set(defaultSheet);
      this.extractionMode.set('excel');
      this.extractionNotes.set([
        'Sheet text was read directly from the workbook.',
        'Rows keep their original order from the selected sheet.',
      ]);
      await this.loadSheet(defaultSheet);
    } catch {
      this.lastError.set('Could not read this spreadsheet. Try saving it again as .xlsx and upload once more.');
      this.isProcessing.set(false);
    }
  }

  private async loadSheet(sheetName: string) {
    if (!sheetName) {
      this.isProcessing.set(false);
      return;
    }

    const workbook = this.wb();
    if (!workbook) {
      this.isProcessing.set(false);
      return;
    }

    try {
      this.processingMessage.set(`Reading "${sheetName}" and mapping transactions...`);
      const ws = workbook.Sheets[sheetName];
      const raw = XLSX.utils.sheet_to_json<any[]>(ws, {
        header: 1,
        raw: false,
        defval: '',
        blankrows: false,
      });

      const rows = raw
        .map((row, index) => {
          const cells = (row || []).map((cell) => String(cell ?? '').trim());
          return {
            page: 1,
            order: index + 1,
            cells,
            rawText: cells.join(' | ').trim(),
            source: 'excel' as ExtractionSource,
            confidence: 100,
          };
        })
        .filter((row) => row.cells.some((cell) => cell.trim()));

      this.processRawRows(rows, 'excel');
    } catch {
      this.lastError.set('Could not parse the selected sheet. Try another sheet or a cleaner export.');
      this.isProcessing.set(false);
    }
  }

  private async loadPdfFile(file: File, password?: string) {
    this.isProcessing.set(true);
    this.processingMessage.set('Opening PDF and checking for native statement text...');
    this.lastError.set('');
    this.pdfPasswordError.set('');

    try {
      const buffer = await file.arrayBuffer();
      const loadingTask = this.createPdfLoadingTask(buffer, password);
      const pdf = await loadingTask.promise;
      let rawRows: RawExtractRow[] = [];
      let usedNative = false;
      let usedOcr = false;

      this.pdfNeedsPassword.set(false);
      this.pdfPasswordModalOpen.set(false);
      this.pdfPasswordPromptMode.set('optional');

      for (let pageIndex = 1; pageIndex <= pdf.numPages; pageIndex++) {
        this.processingMessage.set(`Extracting page ${pageIndex} of ${pdf.numPages}...`);
        const page = await pdf.getPage(pageIndex);
        const textContent = await page.getTextContent();
        const rawItems = this.extractTextItems(textContent, page.getViewport({ scale: 1 }).height);
        const nativeRows = rawItems.length ? this.buildGrid(rawItems, 14, 8, true) : [];
        const nativeChars = rawItems.map((item) => item.str).join(' ').trim().length;

        if (nativeRows.length && nativeChars > 40) {
          usedNative = true;
          rawRows.push(
            ...nativeRows
              .filter((cells) => cells.some((cell) => cell.trim()))
              .map((cells, index) => ({
                page: pageIndex,
                order: rawRows.length + index + 1,
                cells,
                rawText: cells.join(' | ').trim(),
                source: 'native-text' as ExtractionSource,
                confidence: 100,
              })),
          );
          continue;
        }

        usedOcr = true;
        const ocrRows = await this.ocrPdfPage(page, pageIndex);
        rawRows.push(
          ...ocrRows.map((row, index) => ({
            ...row,
            order: rawRows.length + index + 1,
          })),
        );
      }

      if (!rawRows.length) {
        this.lastError.set('No readable transaction text was found. Try a sharper scan or a different export.');
        this.isProcessing.set(false);
        return;
      }

      let mode: ExtractionMode =
        usedNative && usedOcr ? 'hybrid' : usedOcr ? 'ocr-only' : 'native-pdf';

      let notes = [
        usedNative ? 'Used selectable PDF text where available.' : 'No usable native PDF text found.',
        usedOcr ? 'OCR was used on scanned pages only.' : 'OCR was not needed for this file.',
        'Unclear rows remain marked as Needs Review instead of being guessed.',
      ];

      const firstPassTransactions = this.buildTransactionSet(rawRows);
      if (this.needsPdfOcrRetry(firstPassTransactions)) {
        this.processingMessage.set('PDF opened, but transaction rows look weak. Retrying with stronger OCR...');
        const ocrRows: RawExtractRow[] = [];
        for (let pageIndex = 1; pageIndex <= pdf.numPages; pageIndex++) {
          const page = await pdf.getPage(pageIndex);
          const rows = await this.ocrPdfPage(page, pageIndex);
          ocrRows.push(
            ...rows.map((row, index) => ({
              ...row,
              order: ocrRows.length + index + 1,
            })),
          );
        }

        const ocrTransactions = this.buildTransactionSet(ocrRows);
        if (ocrTransactions.length > firstPassTransactions.length) {
          rawRows = ocrRows;
          usedOcr = true;
          mode = usedNative ? 'hybrid' : 'ocr-only';
          notes = [
            'The PDF opened successfully, but native extraction looked too weak for transaction rows.',
            'A full OCR retry was used to recover statement lines from all pages.',
            'Unclear rows remain marked as Needs Review instead of being guessed.',
          ];
        }
      }

      this.processRawRows(rawRows, mode, notes);
    } catch (err: any) {
      const message = String(err?.message || err || 'Unable to open this PDF.');
      if (/Password/i.test(message) || err?.name === 'PasswordException') {
        this.pdfNeedsPassword.set(true);
        this.pdfPasswordModalOpen.set(true);
        this.pdfPasswordPromptMode.set('required');
        this.pdfPasswordError.set(password ? 'That password was not accepted. Please try again.' : '');
        this.lastError.set(password ? '' : 'This PDF is password-protected. Enter the password to continue.');
        this.isProcessing.set(false);
        return;
      }
      this.lastError.set(`Could not read this PDF. ${message}`);
      this.isProcessing.set(false);
    }
  }

  private async loadImageFile(file: File) {
    this.isProcessing.set(true);
    this.processingMessage.set('Running OCR on the uploaded statement image...');
    this.extractionMode.set('image-ocr');

    try {
      const dataUrl = await this.fileToDataUrl(file);
      const rows = await this.ocrImageDataUrl(dataUrl, 1, 'image-ocr');
      if (!rows.length) {
        this.lastError.set('No readable text was found in this image. Try a sharper image with good lighting.');
        this.isProcessing.set(false);
        return;
      }
      this.processRawRows(rows, 'image-ocr', [
        'The statement image was read with OCR.',
        'Unclear values were left blank and marked for review.',
      ]);
    } catch {
      this.lastError.set('Could not read this image. Try PNG or JPG with clearer text.');
      this.isProcessing.set(false);
    }
  }

  private processRawRows(rows: RawExtractRow[], mode: ExtractionMode, notes?: string[]) {
    const cleanedRows = rows
      .map((row, index) => ({
        ...row,
        order: index + 1,
        cells: row.cells.map((cell) => String(cell ?? '').trim()),
        rawText: String(row.rawText || row.cells.join(' | ') || '').trim(),
      }))
      .filter((row) => row.rawText.length > 0);

    this.rawExtractRows.set(cleanedRows);
    this.extractionMode.set(mode);
    if (notes) this.extractionNotes.set(notes);

    this.processingMessage.set('Mapping extracted lines into transactions...');
    const deduped = this.buildTransactionSet(cleanedRows);
    this.transactions.set(deduped);
    this.issueSummary.set(this.scanIssues(deduped));
    this.processingMessage.set(
      deduped.length
        ? 'Transactions extracted. Review highlighted rows before exporting.'
        : 'No transaction rows were confidently extracted yet.',
    );
    this.isProcessing.set(false);
  }

  private buildTransactionSet(rows: RawExtractRow[]) {
    const transactions = this.parseTransactions(rows);
    return this.removeDuplicates() ? this.dropDuplicateRows(transactions) : transactions;
  }

  private needsPdfOcrRetry(rows: TransactionRecord[]) {
    if (!rows.length) return true;
    const confidentRows = rows.filter((row) => !!row.date && (!!row.amount || !!row.debit || !!row.credit));
    return confidentRows.length < Math.min(3, rows.length);
  }

  private parseTransactions(rows: RawExtractRow[]): TransactionRecord[] {
    if (!rows.length) return [];

    const headerIndex = rows.findIndex((row) => this.isHeaderRow(row.cells));
    const columnMap = headerIndex >= 0 ? this.guessColumns(rows[headerIndex].cells) : this.guessColumnsFromRows(rows.slice(0, 8).map((row) => row.cells), {});
    const structuredMode = headerIndex >= 0 || rows.filter((row) => row.cells.length >= 4).length >= Math.max(2, Math.floor(rows.length / 5));

    return structuredMode
      ? this.parseStructuredTransactions(rows, headerIndex, columnMap)
      : this.parseLineTransactions(rows);
  }

  private parseStructuredTransactions(rows: RawExtractRow[], headerIndex: number, columnMap: BankColumnMap): TransactionRecord[] {
    const results: TransactionRecord[] = [];
    let current: TransactionRecord | null = null;

    for (let index = 0; index < rows.length; index++) {
      const row = rows[index];
      if (index === headerIndex || this.isHeaderRow(row.cells)) continue;

      const dateCell = this.valueFromIndex(row.cells, columnMap.date);
      const narrationCell =
        this.valueFromIndex(row.cells, columnMap.narration) ||
        row.cells.filter((cell, cellIndex) => ![columnMap.date, columnMap.debit, columnMap.credit, columnMap.amount, columnMap.balance].includes(cellIndex)).join(' ');
      const debitCell = this.valueFromIndex(row.cells, columnMap.debit);
      const creditCell = this.valueFromIndex(row.cells, columnMap.credit);
      const amountCell = this.valueFromIndex(row.cells, columnMap.amount);
      const balanceCell = this.valueFromIndex(row.cells, columnMap.balance);

      const hasDate = !!this.normalizeDate(dateCell);
      const hasAmounts = [debitCell, creditCell, amountCell, balanceCell].some((cell) => this.parseNumeric(cell) !== null);
      const cleanedNarration = this.cleanNarration() ? this.normalizeNarration(narrationCell) : narrationCell;

      if (!hasDate && !hasAmounts && cleanedNarration && current) {
        current.description = `${current.description}\n${cleanedNarration}`.trim();
        current.rawText = `${current.rawText} ${row.rawText}`.trim();
        current.reviewReason = current.reviewReason || 'Multi-line description merged from the next line.';
        if (current.status !== 'Needs Review' && current.description.includes('\n')) {
          current.status = 'Needs Review';
          current.reviewReason = 'Multi-line description merged from the next line.';
        }
        continue;
      }

      const normalizedDate = this.standardizeDates() ? this.normalizeDate(dateCell) : dateCell.trim();
      const parsedAmount = this.pickAmountRecord(debitCell, creditCell, amountCell);
      const type = this.pickType(debitCell, creditCell, parsedAmount.amount);
      const category = this.categorizeExpenses() ? this.detectCategory(cleanedNarration || row.rawText) : 'Uncategorized';

      const reviewReasons: string[] = [];
      if (!normalizedDate) reviewReasons.push('Date could not be read confidently.');
      if (!cleanedNarration) reviewReasons.push('Description is missing or unclear.');
      if (!parsedAmount.amount) reviewReasons.push('Amount could not be read confidently.');
      if (row.source !== 'excel' && row.confidence < 80) reviewReasons.push('OCR confidence is low on this row.');

      current = {
        order: row.order,
        page: row.page,
        date: normalizedDate,
        description: cleanedNarration || row.rawText,
        debit: parsedAmount.debit,
        credit: parsedAmount.credit,
        amount: parsedAmount.amount,
        balance: this.formatNumericCell(balanceCell),
        type,
        category,
        status: reviewReasons.length ? 'Needs Review' : 'Ready',
        reviewReason: reviewReasons.join(' '),
        source: row.source,
        rawText: row.rawText,
      };

      results.push(current);
    }

    return results;
  }

  private parseLineTransactions(rows: RawExtractRow[]): TransactionRecord[] {
    const results: TransactionRecord[] = [];
    let current: TransactionRecord | null = null;

    for (const row of rows) {
      const text = row.rawText.trim();
      if (!text || this.looksLikeNoise(text)) continue;

      const dateMatch = this.extractDateToken(text);
      if (!dateMatch && current) {
        current.description = `${current.description}\n${this.normalizeNarration(text)}`.trim();
        current.rawText = `${current.rawText} ${text}`.trim();
        current.status = 'Needs Review';
        current.reviewReason = current.reviewReason || 'Multi-line description merged from OCR text.';
        continue;
      }

      const numericTokens = this.extractAmountTokens(text);
      const parsedDate = dateMatch ? this.normalizeDate(dateMatch) : '';
      const amountToken = numericTokens.length ? numericTokens[Math.max(0, numericTokens.length - 2)] || numericTokens[0] : '';
      const balanceToken = numericTokens.length > 1 ? numericTokens[numericTokens.length - 1] : '';
      const amountValue = this.parseNumeric(amountToken);
      const balanceValue = this.parseNumeric(balanceToken);

      const textWithoutDate = dateMatch ? text.replace(dateMatch, ' ') : text;
      const textWithoutNumbers = numericTokens.reduce((value, token) => value.replace(token, ' '), textWithoutDate);
      const directionHint = /\b(cr|credit|deposit)\b/i.test(text) ? 'Credit' : /\b(dr|debit|withdrawal|purchase)\b/i.test(text) ? 'Debit' : 'Unknown';
      const description = this.normalizeNarration(
        textWithoutNumbers
          .replace(/\b(cr|dr|credit|debit|withdrawal|deposit|balance)\b/gi, ' ')
          .replace(/\s+/g, ' ')
          .trim(),
      );

      const debit = directionHint === 'Debit' && amountValue !== null ? this.formatMoney(Math.abs(amountValue)) : '';
      const credit = directionHint === 'Credit' && amountValue !== null ? this.formatMoney(Math.abs(amountValue)) : '';
      const amount =
        amountValue !== null
          ? this.formatSigned(directionHint === 'Debit' ? -Math.abs(amountValue) : Math.abs(amountValue))
          : '';

      const reviewReasons: string[] = [];
      if (!parsedDate) reviewReasons.push('Date could not be read confidently.');
      if (!description) reviewReasons.push('Description is missing or OCR is incomplete.');
      if (amountValue === null) reviewReasons.push('Amount could not be read confidently.');
      if (row.confidence < 80) reviewReasons.push('OCR confidence is low on this row.');

      current = {
        order: row.order,
        page: row.page,
        date: parsedDate,
        description: description || text,
        debit,
        credit,
        amount,
        balance: balanceValue !== null ? this.formatMoney(balanceValue) : '',
        type: directionHint as 'Debit' | 'Credit' | 'Unknown',
        category: this.categorizeExpenses() ? this.detectCategory(description || text) : 'Uncategorized',
        status: reviewReasons.length ? 'Needs Review' : 'Ready',
        reviewReason: reviewReasons.join(' '),
        source: row.source,
        rawText: text,
      };

      results.push(current);
    }

    return results;
  }

  private dropDuplicateRows(rows: TransactionRecord[]): TransactionRecord[] {
    const seen = new Set<string>();
    return rows.filter((row) => {
      const key = [row.date, row.description, row.amount, row.balance, row.rawText]
        .map((cell) => String(cell ?? '').trim().toLowerCase())
        .join('|');
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  private scanIssues(rows: TransactionRecord[]): Issue[] {
    const issues: Issue[] = [];
    if (!rows.length) {
      issues.push({ label: 'No transactions found', value: 'Try a cleaner scan or a different statement export.', type: 'warning' });
      return issues;
    }

    const reviewCount = rows.filter((row) => row.status === 'Needs Review').length;
    const missingDates = rows.filter((row) => !row.date).length;
    const missingAmounts = rows.filter((row) => !row.amount).length;
    const multiLine = rows.filter((row) => row.description.includes('\n')).length;

    issues.push({
      label: 'Extraction mode',
      value: this.extractionLabel(),
      type: 'info',
    });

    if (reviewCount) {
      issues.push({
        label: 'Needs review',
        value: `${reviewCount} row(s) need manual verification before export.`,
        type: 'warning',
      });
    }
    if (missingDates) {
      issues.push({
        label: 'Missing dates',
        value: `${missingDates} row(s) do not have a confidently extracted date.`,
        type: 'warning',
      });
    }
    if (missingAmounts) {
      issues.push({
        label: 'Missing amounts',
        value: `${missingAmounts} row(s) have blank amount values instead of guessed numbers.`,
        type: 'warning',
      });
    }
    if (multiLine) {
      issues.push({
        label: 'Multi-line descriptions',
        value: `${multiLine} row(s) include merged description lines and were preserved as-is.`,
        type: 'info',
      });
    }
    if (!reviewCount && !missingDates && !missingAmounts) {
      issues.push({
        label: 'Ready to export',
        value: 'Transactions look consistent. Export will include Transactions, Summary, and Raw Extract sheets.',
        type: 'info',
      });
    }

    return issues;
  }

  private pickAmountRecord(debitCell: string, creditCell: string, amountCell: string) {
    const parsedDebit = this.parseNumeric(debitCell);
    const parsedCredit = this.parseNumeric(creditCell);
    const parsedAmount = this.parseNumeric(amountCell);

    if (parsedDebit !== null && parsedDebit !== 0) {
      return {
        debit: this.formatMoney(Math.abs(parsedDebit)),
        credit: '',
        amount: this.formatSigned(-Math.abs(parsedDebit)),
      };
    }

    if (parsedCredit !== null && parsedCredit !== 0) {
      return {
        debit: '',
        credit: this.formatMoney(Math.abs(parsedCredit)),
        amount: this.formatSigned(Math.abs(parsedCredit)),
      };
    }

    if (parsedAmount !== null) {
      const isDebit = parsedAmount < 0;
      return {
        debit: isDebit ? this.formatMoney(Math.abs(parsedAmount)) : '',
        credit: !isDebit ? this.formatMoney(Math.abs(parsedAmount)) : '',
        amount: this.formatSigned(parsedAmount),
      };
    }

    return { debit: '', credit: '', amount: '' };
  }

  private pickType(debitCell: string, creditCell: string, amount: string): 'Debit' | 'Credit' | 'Unknown' {
    const parsedDebit = this.parseNumeric(debitCell);
    const parsedCredit = this.parseNumeric(creditCell);
    if (parsedDebit !== null && parsedDebit !== 0) return 'Debit';
    if (parsedCredit !== null && parsedCredit !== 0) return 'Credit';
    const value = this.parseNumeric(amount);
    if (value === null) return 'Unknown';
    return value < 0 ? 'Debit' : 'Credit';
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
      narration: find([/description/, /narration/, /details/, /particulars/, /transaction/, /remarks/, /merchant/]),
      debit: find([/debit|withdrawal|outflow|dr|amount debit/]),
      credit: find([/credit|deposit|inflow|cr|amount credit|payment received/]),
      amount: find([/amount|amt|value|transaction amount|txn amount/]),
      balance: find([/balance|closing balance|running balance|available balance/]),
    };
  }

  private guessColumnsFromRows(rows: string[][], current: BankColumnMap): BankColumnMap {
    if (!rows.length) return current;
    const sample = rows.slice(0, 8);
    const maxCols = Math.max(...sample.map((row) => row.length), 0);
    const stats = Array.from({ length: maxCols }, () => ({ date: 0, text: 0, numeric: 0 }));

    for (const row of sample) {
      for (let col = 0; col < maxCols; col++) {
        const value = String(row[col] ?? '').trim();
        if (!value) continue;
        if (this.parseDateToISO(value)) stats[col].date += 1;
        if (this.parseNumeric(value) !== null) stats[col].numeric += 1;
        else stats[col].text += 1;
      }
    }

    const bestDate = current.date ?? stats.reduce((best, cur, index) => (cur.date > stats[best].date ? index : best), 0);
    const bestNarration = current.narration ?? stats.reduce((best, cur, index) => {
      const score = cur.text - cur.numeric;
      const bestScore = stats[best].text - stats[best].numeric;
      return score > bestScore ? index : best;
    }, 0);
    const numericCols = stats
      .map((stat, index) => ({ index, numeric: stat.numeric }))
      .filter((item) => item.numeric > 0)
      .sort((a, b) => b.numeric - a.numeric)
      .map((item) => item.index);

    return {
      date: bestDate,
      narration: bestNarration,
      debit: current.debit ?? numericCols[0],
      credit: current.credit ?? numericCols[1],
      amount: current.amount ?? numericCols[0],
      balance: current.balance ?? numericCols[2],
    };
  }

  private valueFromIndex(row: string[], index?: number) {
    if (typeof index !== 'number' || index < 0 || index >= row.length) return '';
    return String(row[index] ?? '').trim();
  }

  private isHeaderRow(row: string[]): boolean {
    if (!row?.length) return false;
    const headerText = row.map((cell) => String(cell || '').toLowerCase()).join(' ');
    return /date|transaction|txn|value date|description|narration|details|particulars|remarks|merchant|debit|credit|amount|balance/.test(
      headerText,
    );
  }

  private extractTextItems(textContent: any, pageHeight: number) {
    const items: { str: string; x: number; y: number; w: number; h: number; fs: number }[] = [];
    for (const item of textContent?.items || []) {
      if (typeof item?.str !== 'string') continue;
      const str = item.str;
      if (!str.trim()) continue;
      const tr: number[] = Array.isArray(item.transform) ? item.transform : [1, 0, 0, 1, 0, 0];
      const x = +tr[4] || 0;
      const yRaw = +tr[5] || 0;
      const y = pageHeight - yRaw;
      const fs = Math.max(Math.abs(tr[3] || 0), Math.abs(tr[0] || 0)) || 10;
      const w = item.width > 0 ? item.width : str.length * fs * 0.52;
      const h = item.height > 0 ? item.height : fs;
      items.push({ str, x, y, w, h, fs });
    }
    return items;
  }

  private buildGrid(
    items: { str: string; x: number; y: number; w: number; h: number; fs: number }[],
    colGapPt: number,
    rowTolPt: number,
    trimEmpty: boolean,
  ) {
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
        if (gap > colGapPt) cells.push(byX[i].str);
        else cells[cells.length - 1] = `${cells[cells.length - 1]} ${byX[i].str}`;
      }
      return cells;
    });

    return trimEmpty ? grid.filter((row) => row.some((cell) => cell.trim())) : grid;
  }

  private async ocrPdfPage(page: any, pageNumber: number): Promise<RawExtractRow[]> {
    const viewport = page.getViewport({ scale: 2 });
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return [];

    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvasContext: ctx, viewport }).promise;
    return this.ocrImageDataUrl(canvas.toDataURL('image/jpeg', 0.92), pageNumber, 'ocr');
  }

  private async ocrImageDataUrl(dataUrl: string, pageNumber: number, source: ExtractionSource): Promise<RawExtractRow[]> {
    const worker = await this.getOcrWorker();
    this.processingMessage.set(`Running OCR on page ${pageNumber}...`);
    const result = await worker.recognize(dataUrl);
    const lines = ((result?.data?.lines || []) as any[])
      .map((line) => {
        const text = String(line?.text || '').trim();
        const confidence = typeof line?.confidence === 'number' ? Math.round(line.confidence) : Math.round(result?.data?.confidence || 0);
        return { text, confidence };
      })
      .filter((line) => line.text.length > 0);

    if (!lines.length) {
      const fallbackLines = String(result?.data?.text || '')
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((text) => ({ text, confidence: Math.round(result?.data?.confidence || 0) }));
      return fallbackLines.map((line, index) => ({
        page: pageNumber,
        order: index + 1,
        cells: [line.text],
        rawText: line.text,
        source,
        confidence: line.confidence,
      }));
    }

    return lines.map((line, index) => ({
      page: pageNumber,
      order: index + 1,
      cells: [line.text],
      rawText: line.text,
      source,
      confidence: line.confidence,
    }));
  }

  private async getOcrWorker() {
    if (this.ocrWorker) return this.ocrWorker;
    this.ocrWorker = await createWorker('eng', undefined as any, {
      logger: (m: any) => {
        if (!this.ocrLoggerSlot || !m?.status) return;
        this.ocrLoggerSlot(m);
      },
    } as any);
    this.ocrLoggerSlot = (m: any) => {
      const pct = typeof m?.progress === 'number' ? ` ${Math.round(m.progress * 100)}%` : '';
      this.processingMessage.set(`${m.status}${pct}`);
    };
    await this.ocrWorker.setParameters({
      preserve_interword_spaces: '1',
    });
    return this.ocrWorker;
  }

  private terminateOcrWorker() {
    if (!this.ocrWorker?.terminate) return;
    this.ocrWorker.terminate().catch(() => undefined);
    this.ocrWorker = null;
    this.ocrLoggerSlot = null;
  }

  private createPdfLoadingTask(data: ArrayBuffer, password?: string) {
    return (pdfjsLib as any).getDocument({ data, password });
  }

  private extractDateToken(text: string): string {
    const matches = text.match(
      /\b(\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}|\d{4}[\/.-]\d{1,2}[\/.-]\d{1,2}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{2,4})\b/,
    );
    return matches?.[0] || '';
  }

  private extractAmountTokens(text: string): string[] {
    const matches = text.match(/[-(]?\$?\u20b9?\d[\d,]*\.?\d*\)?/g) || [];
    return matches
      .map((token) => token.trim())
      .filter((token) => /\d/.test(token) && token.replace(/[^\d]/g, '').length >= 2);
  }

  private normalizeDate(value: string): string {
    if (!value) return '';
    const trimmed = String(value).trim();
    const iso = this.parseDateToISO(trimmed);
    return iso || '';
  }

  private parseDateToISO(value: string): string | null {
    const cleaned = value.replace(/[.]/g, '/').replace(/-/g, '/').replace(/\s+/g, ' ').trim();
    const parts = cleaned.split(/[\/\s]+/).map((part) => part.trim()).filter(Boolean);

    if (parts.length === 3 && /^\d+$/.test(parts.join(''))) {
      const [a, b, c] = parts;
      if (a.length === 4) {
        const candidate = new Date(Date.UTC(Number(a), Number(b) - 1, Number(c)));
        if (!isNaN(candidate.getTime())) return candidate.toISOString().slice(0, 10);
      }
      if (c.length === 4) {
        const ddmmyyyy = new Date(Date.UTC(Number(c), Number(b) - 1, Number(a)));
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
      if (rule.terms.some((term) => lowered.includes(term))) return rule.label;
    }
    return lowered.match(/salary|bonus|pay|credit/) ? 'Payroll' : 'Uncategorized';
  }

  private formatNumericCell(value: string): string {
    const parsed = this.parseNumeric(value);
    return parsed === null ? '' : this.formatMoney(parsed);
  }

  private formatSigned(value: number): string {
    return value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  private formatMoney(value: number): string {
    return Math.abs(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  private parseNumeric(value: string): number | null {
    if (!value) return null;
    const raw = String(value).trim();
    const drSuffix = /dr$/i.test(raw);
    const normalized = raw
      .replace(/[₹$,\s]/g, '')
      .replace(/^\((.*)\)$/, '-$1')
      .replace(/cr$/i, '')
      .replace(/dr$/i, '')
      .trim();
    if (!normalized || normalized === '-' || normalized === '.') return null;
    const parsed = Number(drSuffix && !normalized.startsWith('-') ? `-${normalized}` : normalized);
    return Number.isFinite(parsed) ? parsed : null;
  }

  private looksLikeNoise(text: string) {
    return /page \d+|statement summary|opening balance|closing balance|total amount due/i.test(text) && !this.extractDateToken(text);
  }

  private fileToDataUrl(file: File) {
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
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
    return String(value || '')
      .replace(/[\/\\?%*:|"<>]/g, '-')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120);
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
