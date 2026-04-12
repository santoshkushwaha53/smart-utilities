/// <reference lib="webworker" />
import * as XLSX from 'xlsx';

type WorkerOptions = {
  removeDuplicates: boolean;
  trimSpaces: boolean;
  fixHeaders: boolean;
  removeEmptyRows: boolean;
  removeEmptyCols: boolean;
  autoFormatTable: boolean;
};

type LoadRequest = {
  id: string;
  type: 'load';
  buffer: ArrayBuffer;
  options: WorkerOptions;
  previewLimit: number;
};

type SheetRequest = {
  id: string;
  type: 'sheet';
  sheetName: string;
  options: WorkerOptions;
  previewLimit: number;
};

type ExportRequest = {
  id: string;
  type: 'export';
  sheetName: string;
  options: WorkerOptions;
};

type RequestMessage = LoadRequest | SheetRequest | ExportRequest;

type ResponseMessage = {
  id: string;
  ok: true;
  sheetNames?: string[];
  activeSheet?: string;
  originalPreview?: string[][];
  cleanedPreview?: string[][];
  issueSummary?: { label: string; value: string; type: 'warning' | 'info' }[];
  cleanSummary?: { rows: number; cols: number };
  arrayBuffer?: ArrayBuffer;
} | {
  id: string;
  ok: false;
  error: string;
};

let workbook: XLSX.WorkBook | null = null;

function toStringTable(raw: any[][]): string[][] {
  return raw.map((row) => (row || []).map((cell) => String(cell ?? '')));
}

function cleanTable(table: string[][], options: WorkerOptions): string[][] {
  let result = table.map((row) => row.map((cell) => String(cell ?? '')));

  if (options.trimSpaces) {
    result = result.map((row) => row.map((cell) => String(cell).trim()));
  }

  if (options.removeEmptyCols) {
    result = dropEmptyColumns(result);
  }

  if (options.removeEmptyRows) {
    result = result.filter((row, index) => {
      if (index === 0) return true;
      return row.some((cell) => String(cell).trim().length > 0);
    });
  }

  if (options.fixHeaders) {
    result = fixHeaderRow(result);
  }

  if (options.removeDuplicates) {
    result = dropDuplicateRows(result);
  }

  if (options.autoFormatTable) {
    result = formatTable(result);
  }

  return result;
}

function dropEmptyColumns(table: string[][]): string[][] {
  if (!table.length) return table;
  const maxCols = Math.max(...table.map((row) => row.length));
  const keep = Array.from({ length: maxCols }, (_, index) => {
    return table.some((row) => String(row[index] ?? '').trim().length > 0);
  });
  return table.map((row) => row.filter((_, idx) => keep[idx]));
}

function fixHeaderRow(table: string[][]): string[][] {
  if (!table.length) return table;
  const header = table[0].map((cell, index) => buildHeaderCell(String(cell), index));
  const used = new Map<string, number>();

  const normalized = header.map((text) => {
    const count = used.get(text) ?? 0;
    used.set(text, count + 1);
    return count === 0 ? text : `${text} ${count + 1}`;
  });

  return [normalized, ...table.slice(1)];
}

function buildHeaderCell(value: string, index: number) {
  let text = String(value ?? '').trim();
  text = text.replace(/\r\n+/g, ' ');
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

function dropDuplicateRows(table: string[][]): string[][] {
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

function formatTable(table: string[][]): string[][] {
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

function scanIssues(table: string[][]) {
  if (!table.length) return [];

  const header = table[0] || [];
  const rows = table.slice(1);
  const maxCols = Math.max(...table.map((row) => row.length));

  const blankHeaders = header.filter((cell) => !String(cell).trim()).length;
  const duplicates = countDuplicates(rows);
  const emptyRows = rows.filter((row) => row.every((cell) => !String(cell).trim())).length;
  const inconsistentRows = rows.filter((row) => row.length !== maxCols).length;
  const emptyCols = Array.from({ length: maxCols }).filter((_, index) =>
    table.every((row) => !String(row[index] ?? '').trim())
  ).length;

  const issues: { label: string; value: string; type: 'warning' | 'info' }[] = [];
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

function countDuplicates(rows: string[][]) {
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

function sheetToTable(sheetName: string): string[][] {
  if (!workbook) return [];
  const ws = workbook.Sheets[sheetName];
  if (!ws) return [];
  const raw = XLSX.utils.sheet_to_json<any[]>(ws, {
    header: 1,
    raw: false,
    defval: '',
    blankrows: true,
  });
  return toStringTable(raw);
}

function buildResponse(id: string, data: {
  sheetNames?: string[];
  activeSheet?: string;
  originalPreview?: string[][];
  cleanedPreview?: string[][];
  issueSummary?: { label: string; value: string; type: 'warning' | 'info' }[];
  cleanSummary?: { rows: number; cols: number };
  arrayBuffer?: ArrayBuffer;
}): ResponseMessage {
  return {
    id,
    ok: true,
    ...data,
  };
}

function buildError(id: string, error: string): ResponseMessage {
  return { id, ok: false, error };
}

function getCleanSummary(table: string[][]) {
  return {
    rows: table.length,
    cols: table[0]?.length || 0,
  };
}

function safeSheetName(value: string) {
  return String(value || 'Cleaned').slice(0, 31);
}

self.onmessage = async (event: MessageEvent<RequestMessage>) => {
  const message = event.data;

  try {
    if (message.type === 'load') {
      workbook = XLSX.read(message.buffer, { type: 'array', bookVBA: false });
      const sheetNames = workbook.SheetNames || [];
      const activeSheet = sheetNames[0] || '';
      const table = sheetToTable(activeSheet);
      const cleaned = cleanTable(table, message.options);

      self.postMessage(
        buildResponse(message.id, {
          sheetNames,
          activeSheet,
          originalPreview: table.slice(0, message.previewLimit),
          cleanedPreview: cleaned.slice(0, message.previewLimit),
          issueSummary: scanIssues(table),
          cleanSummary: getCleanSummary(cleaned),
        })
      );
      return;
    }

    if (message.type === 'sheet') {
      const table = sheetToTable(message.sheetName);
      const cleaned = cleanTable(table, message.options);
      self.postMessage(
        buildResponse(message.id, {
          originalPreview: table.slice(0, message.previewLimit),
          cleanedPreview: cleaned.slice(0, message.previewLimit),
          issueSummary: scanIssues(table),
          cleanSummary: getCleanSummary(cleaned),
        })
      );
      return;
    }

    if (message.type === 'export') {
      if (!workbook) {
        self.postMessage(buildError(message.id, 'Workbook not loaded.'));
        return;
      }

      const table = sheetToTable(message.sheetName);
      const cleaned = cleanTable(table, message.options);
      const output = XLSX.utils.book_new();
      const worksheet = XLSX.utils.aoa_to_sheet(cleaned);
      XLSX.utils.book_append_sheet(output, worksheet, safeSheetName(message.sheetName || 'Cleaned'));
      const arrayBuffer = XLSX.write(output, { bookType: 'xlsx', type: 'array' });
      self.postMessage(buildResponse(message.id, { arrayBuffer }), [arrayBuffer]);
      return;
    }
  } catch (error: any) {
    self.postMessage(buildError(message.id, String(error ?? 'Unknown worker error')));
  }
};
