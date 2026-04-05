import { CommonModule } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import { RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import * as pdfjsLib from 'pdfjs-dist';
import * as XLSX from 'xlsx';
import { createWorker } from 'tesseract.js';

const PDFJS_WORKER_SRC = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url
).toString();
(pdfjsLib as any).GlobalWorkerOptions.workerSrc = PDFJS_WORKER_SRC;

type ItemState = 'queued' | 'processing' | 'done' | 'error';

interface FileItem {
  id: string; file: File; name: string; originalBytes: number;
  state: ItemState; error?: string; progress?: number; statusText?: string;
  pages?: number; rowCount?: number; colCount?: number;
  outBlob?: Blob; outUrl?: string; outName?: string; outBytes?: number;
  preview?: string[][];   // first page data for preview
}

interface RawTextItem { str: string; x: number; y: number; w: number; h: number; fs: number; }

const uid = () => Math.random().toString(16).slice(2) + Date.now().toString(16);

@Component({
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: './pdf-to-excel.page.html',
  styleUrls: ['./pdf-to-excel.page.scss'],
})
export class PdfToExcelPage {
  items = signal<FileItem[]>([]);
  busy = signal(false);
  progress = signal(0);

  // Settings
  colGapPt = signal(12);       // gap in PDF points that signals a new column
  rowTolPt = signal(4);        // Y-tolerance for same-row grouping
  oneSheetMode = signal(false); // all pages in one sheet vs one sheet per page
  trimEmpty = signal(true);    // skip rows that are completely empty

  // Modal
  processModalOpen = signal(false);
  processDone = signal(false);
  progressPct = signal(0);
  modalStatusText = signal('');

  // Preview state
  previewItem = signal<FileItem | null>(null);
  previewPage = signal(0);

  doneItems = computed(() => this.items().filter(x => x.state === 'done' && !!x.outBlob));
  doneCount = computed(() => this.doneItems().length);
  totalOriginalBytes = computed(() => this.items().reduce((a, b) => a + b.originalBytes, 0));

  async onPickFiles(ev: Event) {
    const input = ev.target as HTMLInputElement;
    if (!input.files?.length) return;
    await this.addFiles(Array.from(input.files));
    input.value = '';
  }

  async onDrop(ev: DragEvent) {
    ev.preventDefault();
    await this.addFiles(Array.from(ev.dataTransfer?.files || []));
  }

  onDragOver(ev: DragEvent) { ev.preventDefault(); }

  async addFiles(files: File[]) {
    const next = files
      .filter(f => /\.pdf$/i.test(f.name))
      .map(f => ({ id: uid(), file: f, name: f.name, originalBytes: f.size, state: 'queued' as ItemState, progress: 0 }));
    this.items.set([...this.items(), ...next]);
  }

  removeItem(id: string) {
    const it = this.items().find(x => x.id === id);
    if (it?.outUrl) URL.revokeObjectURL(it.outUrl);
    this.items.set(this.items().filter(x => x.id !== id));
    if (this.previewItem()?.id === id) this.previewItem.set(null);
  }

  clearAll() {
    for (const it of this.items()) if (it.outUrl) URL.revokeObjectURL(it.outUrl);
    this.items.set([]);
    this.progress.set(0);
    this.processModalOpen.set(false);
    this.processDone.set(false);
    this.progressPct.set(0);
    this.modalStatusText.set('');
    this.previewItem.set(null);
  }

  prettyBytes(n: number) {
    const units = ['B', 'KB', 'MB', 'GB'];
    let i = 0, v = n;
    while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
    return `${v.toFixed(i === 0 ? 0 : 2)} ${units[i]}`;
  }

  showPreview(it: FileItem) {
    this.previewItem.set(it);
    this.previewPage.set(0);
  }
  hidePreview() { this.previewItem.set(null); }

  previewCols = computed(() => {
    const it = this.previewItem();
    if (!it?.preview) return 0;
    return Math.max(...it.preview.map(r => r.length));
  });

  async convertAll() {
    if (!this.items().length) return;
    this.busy.set(true);
    this.processModalOpen.set(true);
    this.processDone.set(false);
    this.progressPct.set(0);
    this.modalStatusText.set('Starting…');

    this.items.set(this.items().map(x => ({
      ...x, state: 'queued' as ItemState, error: undefined,
      progress: 0, statusText: '', outBlob: undefined, outUrl: undefined, outBytes: undefined, preview: undefined,
    })));

    const total = this.items().length;
    for (let i = 0; i < total; i++) {
      this.modalStatusText.set(`Processing file ${i + 1} of ${total}…`);
      const next = await this.convertOne({ ...this.items()[i] });
      this.items.set(this.items().map(x => x.id === next.id ? next : x));
      this.progressPct.set(Math.round(((i + 1) / total) * 100));
    }

    this.busy.set(false);
    this.processDone.set(true);
    this.progressPct.set(100);
    this.modalStatusText.set('Done!');
  }

  async convertItem(id: string) {
    const it = this.items().find(x => x.id === id);
    if (!it) return;
    this.busy.set(true);
    this.processModalOpen.set(true);
    this.processDone.set(false);
    this.progressPct.set(0);
    this.modalStatusText.set('Converting…');
    this.patchItem(id, { state: 'queued', error: undefined, progress: 0, outBlob: undefined, outUrl: undefined, preview: undefined });
    try {
      const next = await this.convertOne({ ...it });
      this.items.set(this.items().map(x => x.id === next.id ? next : x));
      this.progressPct.set(100);
    } finally {
      this.busy.set(false);
      this.processDone.set(true);
    }
  }

  downloadAndCloseModal() { this.closeProcessModal(); this.downloadAll(); }
  closeProcessModal() { this.processModalOpen.set(false); }

  async downloadOne(it: FileItem) {
    if (!it.outBlob || !it.outName) return;
    const url = it.outUrl || URL.createObjectURL(it.outBlob);
    const a = Object.assign(document.createElement('a'), { href: url, download: it.outName });
    document.body.appendChild(a); a.click(); a.remove();
    if (!it.outUrl) setTimeout(() => URL.revokeObjectURL(url), 1200);
  }

  async downloadAll() {
    const done = this.doneItems();
    if (!done.length) return;
    if (done.length === 1) { await this.downloadOne(done[0]); return; }
    // Multiple: wrap in ZIP
    const { default: JSZip } = await import('jszip');
    const zip = new JSZip();
    for (const it of done) zip.file(it.outName!, it.outBlob!);
    const blob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: 'pdf-to-excel.zip' });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  // ═══════════════════════════════════════════════════════
  // Core conversion
  // ═══════════════════════════════════════════════════════
  private async convertOne(it: FileItem): Promise<FileItem> {
    if (it.outUrl) URL.revokeObjectURL(it.outUrl);
    this.patchModal(it.id, 5, 'Reading PDF…');
    try {
      const buf = await it.file.arrayBuffer();
      this.patchModal(it.id, 10, 'Loading pages…');
      // Use a copy so the original ArrayBuffer isn't transferred/neutered by pdfjs
      const pdf = await (pdfjsLib as any).getDocument({ data: buf.slice(0) }).promise;
      const totalPages: number = pdf.numPages;

      this.patchItem(it.id, { pages: totalPages });

      const wb = XLSX.utils.book_new();
      const allRows: string[][] = [];
      let totalRowCount = 0;
      let maxColCount = 0;
      let firstPageGrid: string[][] = [];

      for (let p = 1; p <= totalPages; p++) {
        const pct = 10 + Math.round(((p - 1) / totalPages) * 80);
        this.patchModal(it.id, pct, `Extracting page ${p} of ${totalPages}…`);

        const page = await pdf.getPage(p);
        const viewport = page.getViewport({ scale: 1 });
        const textContent = await page.getTextContent();

        const rawItems = this.extractTextItems(textContent, viewport.height);
        this.patchModal(it.id, pct + 1, `Page ${p}: ${rawItems.length} text items…`);

        let grid: string[][];
        if (rawItems.length > 0) {
          grid = this.buildGrid(rawItems, this.colGapPt(), this.rowTolPt(), this.trimEmpty());
        } else {
          // No selectable text → OCR fallback
          this.patchModal(it.id, pct + 2, `Page ${p}: no text found, running OCR…`);
          grid = await this.ocrPageToGrid(page, p);
        }

        if (p === 1) firstPageGrid = grid;
        totalRowCount += grid.length;
        maxColCount = Math.max(maxColCount, ...grid.map(r => r.length));

        if (this.oneSheetMode()) {
          if (p > 1 && allRows.length) allRows.push([]);
          allRows.push(...grid);
        } else {
          const fallback = [['[Could not extract text from this page]']];
          const ws = XLSX.utils.aoa_to_sheet(grid.length ? grid : fallback);
          this.autoWidthSheet(ws, grid.length ? grid : fallback);
          XLSX.utils.book_append_sheet(wb, ws, `Page ${p}`);
        }
      }

      if (this.oneSheetMode()) {
        const ws = XLSX.utils.aoa_to_sheet(allRows.length ? allRows : [['(no text found)']]);
        this.autoWidthSheet(ws, allRows);
        XLSX.utils.book_append_sheet(wb, ws, 'All Pages');
      }

      this.patchModal(it.id, 94, 'Writing Excel file…');
      const wbOut = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
      const blob = new Blob([wbOut], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const outName = it.name.replace(/\.pdf$/i, '') + '.suai.xlsx';
      const outUrl = URL.createObjectURL(blob);

      return {
        ...it, state: 'done', progress: 100, statusText: '',
        pages: totalPages, rowCount: totalRowCount, colCount: maxColCount,
        outBlob: blob, outUrl, outName, outBytes: blob.size,
        preview: firstPageGrid.slice(0, 80),
      };
    } catch (e: any) {
      return { ...it, state: 'error', error: e?.message || 'Extraction failed.', progress: 0, statusText: '' };
    }
  }

  // ─── OCR fallback for image-based pages ──────────────
  private async ocrPageToGrid(page: any, pageNum: number): Promise<string[][]> {
    try {
      // Render page to an offscreen canvas at 2× scale for better OCR accuracy
      const scale = 2;
      const vp = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width  = Math.floor(vp.width);
      canvas.height = Math.floor(vp.height);
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      const dataUrl = canvas.toDataURL('image/jpeg', 0.92);

      // Run Tesseract OCR (logger proxied via slot to avoid DataCloneError in v5+)
      let loggerSlot: ((m: any) => void) | null = null;
      const worker = await createWorker('eng', undefined as any, {
        logger: (m: any) => { if (loggerSlot) loggerSlot(m); },
      } as any);

      let ocrText = '';
      try {
        loggerSlot = (_m: any) => {};  // no-op; progress tracked outside
        const result = await worker.recognize(dataUrl);
        ocrText = result.data.text || '';
      } finally {
        loggerSlot = null;
        await worker.terminate();
      }

      // Split OCR output into rows; each line → one cell in column A
      const rows: string[][] = ocrText
        .split('\n')
        .map(l => l.trim())
        .filter(l => l.length > 0)
        .map(l => [l]);

      return rows;
    } catch (err) {
      console.warn('OCR failed for page', pageNum, err);
      return [];
    }
  }

  // ─── Text extraction ──────────────────────────────────
  // PDF.js v5: items array mixes TextItem (has str+transform) and TextMarkedContent (has only type+id).
  // We only want TextItem entries with non-empty text.
  private extractTextItems(textContent: any, pageHeight: number): RawTextItem[] {
    const items: RawTextItem[] = [];
    for (const item of (textContent?.items || [])) {
      // TextMarkedContent has no `str`; skip it
      if (typeof item?.str !== 'string') continue;
      const str = item.str;
      if (!str.trim()) continue;

      // transform = [scaleX, skewY, skewX, scaleY, translateX, translateY]
      const tr: number[] = Array.isArray(item.transform) ? item.transform : [1, 0, 0, 1, 0, 0];
      const x = +tr[4] || 0;
      const yRaw = +tr[5] || 0;
      const y = pageHeight - yRaw;  // flip: PDF origin is bottom-left

      // Font size = absolute value of scaleY (tr[3]) or scaleX (tr[0])
      const fs = Math.max(Math.abs(tr[3] || 0), Math.abs(tr[0] || 0)) || 10;

      // Use reported width when > 0; otherwise estimate from char count × font size
      const w = (item.width > 0) ? item.width : (str.length * fs * 0.52);
      const h = (item.height > 0) ? item.height : fs;

      items.push({ str, x, y, w, h, fs });
    }
    return items;
  }

  // ─── Grid builder ────────────────────────────────────
  // Uses per-row gap detection: items in the same row separated by > colGapPt
  // become separate cells; otherwise merged. No global column clustering.
  private buildGrid(items: RawTextItem[], colGapPt: number, rowTolPt: number, trimEmpty: boolean): string[][] {
    if (!items.length) return [];

    // Sort by Y then X
    const sorted = [...items].sort((a, b) => a.y - b.y || a.x - b.x);

    // Group into rows by Y tolerance
    const rows: RawTextItem[][] = [];
    for (const item of sorted) {
      if (!rows.length || Math.abs(item.y - rows[rows.length - 1][0].y) > rowTolPt) {
        rows.push([item]);
      } else {
        rows[rows.length - 1].push(item);
        rows[rows.length - 1].sort((a, b) => a.x - b.x);
      }
    }

    // Per-row: gap between items determines cell boundaries
    const grid = rows.map(row => {
      const byX = [...row].sort((a, b) => a.x - b.x);
      const cells: string[] = [byX[0].str];
      for (let i = 1; i < byX.length; i++) {
        const prev = byX[i - 1];
        // Effective width of previous item: reported width or estimated from fs
        const prevW = prev.w > 0 ? prev.w : (prev.str.length * prev.fs * 0.52);
        // Gap = start of current item minus end of previous item
        const gap = byX[i].x - (prev.x + prevW);
        if (gap > colGapPt) {
          cells.push(byX[i].str);
        } else {
          cells[cells.length - 1] = cells[cells.length - 1] + ' ' + byX[i].str;
        }
      }
      return cells;
    });

    return trimEmpty ? grid.filter(row => row.some(c => c.trim())) : grid;
  }

  // ─── Auto column width ────────────────────────────────
  private autoWidthSheet(ws: XLSX.WorkSheet, grid: string[][]) {
    if (!grid.length) return;
    const maxCols = Math.max(...grid.map(r => r.length));
    const widths: number[] = new Array(maxCols).fill(8);
    for (const row of grid) {
      for (let c = 0; c < row.length; c++) {
        widths[c] = Math.min(80, Math.max(widths[c], (row[c] || '').length + 2));
      }
    }
    ws['!cols'] = widths.map(w => ({ wch: w }));
  }

  private patchItem(id: string, patch: Partial<FileItem>) {
    this.items.set(this.items().map(x => x.id === id ? { ...x, ...patch } : x));
  }

  private patchModal(itemId: string, pct: number, text: string) {
    this.patchItem(itemId, { progress: pct, statusText: text });
    this.progressPct.set(pct);
    this.modalStatusText.set(text);
  }
}
