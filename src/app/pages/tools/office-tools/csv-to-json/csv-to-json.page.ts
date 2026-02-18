/* =========================================================
   FILE: src/app/pages/tools/office-tools/csv-to-json/csv-to-json.page.ts
   (FULL REPLACE) — Pro upgrades:
   ✅ Column rename + reorder (before export)
   ✅ Duplicate header detection + auto-fix
   ✅ Huge file mode (chunked parsing with yielding) to avoid UI freeze
   ========================================================= */

import { CommonModule } from "@angular/common";
import { Component, computed, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterModule } from "@angular/router";

type Delim = "auto" | "comma" | "semicolon" | "tab" | "pipe";
type OutputMode = "objects" | "arrays" | "ndjson";

type ColEdit = { key: string; label: string; enabled: boolean };

@Component({
  standalone: true,
  selector: "app-csv-to-json-page",
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: "./csv-to-json.page.html",
  styleUrl: "./csv-to-json.page.scss",
})
export class CsvToJsonPage {
  // --- copy / trust text ---
  privacyLine = "Privacy-first: runs locally in your browser — no uploads.";
  adsenseSafeNote = "No files are uploaded to any server. Everything stays on your device.";

  // --- Input ---
  inputMode = signal<"file" | "paste">("file");
  fileName = signal<string>("");
  fileSize = signal<number>(0);
  isDragging = signal<boolean>(false);
  lastError = signal<string>("");

  csvText = signal<string>("");

  // --- Options ---
  delimiter = signal<Delim>("auto");
  hasHeader = signal<boolean>(true);
  trimCells = signal<boolean>(true);
  skipBlankRows = signal<boolean>(true);

  inferTypes = signal<boolean>(true);
  nullValues = signal<string>("null,NULL,");

  outputMode = signal<OutputMode>("objects");
  prettyJson = signal<boolean>(true);
  outputName = signal<string>("csv-export");

  // Pro: header handling
  autoFixDuplicateHeaders = signal<boolean>(true);

  // Pro: huge file mode
  hugeFileMode = signal<boolean>(false); // auto enabled for large files
  hugeChunkLines = signal<number>(2000); // lines per chunk
  maxPreviewRows = 25;

  // --- Preview ---
  previewLimit = 25;
  previewTable = signal<string[][]>([]);
  columns = signal<string[]>([]);
  rowCount = signal<number>(0);

  // Pro: column editor state
  colEdits = signal<ColEdit[]>([]);

  // JSON preview text
  jsonPreview = signal<string>("");

  // --- Computed helpers ---
  prettySize = computed(() => this.formatBytes(this.fileSize()));
  canConvert = computed(() => (this.csvText() || "").trim().length > 0);
  activeCols = computed(() => this.colEdits().filter((c) => c.enabled));

  // ============ UI events (file + drag drop) ============
  setMode(mode: "file" | "paste") {
    this.inputMode.set(mode);
    this.lastError.set("");
  }

  onPickFile(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0];
    if (!f) return;
    void this.loadCsvFile(f);
    input.value = "";
  }

  onDrop(ev: DragEvent) {
    ev.preventDefault();
    this.isDragging.set(false);
    const f = ev.dataTransfer?.files?.[0];
    if (!f) return;
    void this.loadCsvFile(f);
  }

  onDragOver(ev: DragEvent) {
    ev.preventDefault();
    this.isDragging.set(true);
  }

  onDragLeave(ev: DragEvent) {
    ev.preventDefault();
    this.isDragging.set(false);
  }

  async loadCsvFile(file: File) {
    this.lastError.set("");

    const ok =
      file.name.toLowerCase().endsWith(".csv") ||
      file.type.includes("csv") ||
      file.type.includes("text");

    if (!ok) {
      this.lastError.set("Please upload a valid CSV file (.csv).");
      return;
    }

    this.fileName.set(file.name);
    this.fileSize.set(file.size);

    // Auto huge mode heuristic (safe default)
    this.hugeFileMode.set(file.size > 2_500_000); // ~2.5MB

    try {
      const text = await file.text();
      this.csvText.set(text);

      const base = this.stripExt(file.name);
      this.outputName.set(`${base}`.slice(0, 80));

      await this.parseAndPreview();
    } catch {
      this.lastError.set("Could not read this file. Try downloading it again and re-upload.");
    }
  }

  reset() {
    this.fileName.set("");
    this.fileSize.set(0);
    this.isDragging.set(false);
    this.lastError.set("");

    this.csvText.set("");
    this.previewTable.set([]);
    this.columns.set([]);
    this.rowCount.set(0);
    this.colEdits.set([]);
    this.jsonPreview.set("");
    this.outputName.set("csv-export");
  }

  // ============ Column editor actions ============
  enableAllCols(on: boolean) {
    this.colEdits.set(this.colEdits().map((c) => ({ ...c, enabled: on })));
    this.rebuildPreviewFromCsv();
  }

  moveCol(idx: number, dir: -1 | 1) {
    const cols = [...this.colEdits()];
    const j = idx + dir;
    if (j < 0 || j >= cols.length) return;
    [cols[idx], cols[j]] = [cols[j], cols[idx]];
    this.colEdits.set(cols);
    this.rebuildPreviewFromCsv();
  }

  renameCol(idx: number, label: string) {
    const cols = [...this.colEdits()];
    cols[idx] = { ...cols[idx], label };
    this.colEdits.set(cols);
    this.rebuildPreviewFromCsv();
  }

  toggleCol(idx: number, on: boolean) {
    const cols = [...this.colEdits()];
    cols[idx] = { ...cols[idx], enabled: on };
    this.colEdits.set(cols);
    this.rebuildPreviewFromCsv();
  }

  // ============ Parse + Preview ============
  async parseAndPreview() {
    this.lastError.set("");

    const raw = (this.csvText() || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    if (!raw.trim()) {
      this.previewTable.set([]);
      this.columns.set([]);
      this.rowCount.set(0);
      this.colEdits.set([]);
      this.jsonPreview.set("");
      return;
    }

    try {
      const sep = this.detectDelimiter(raw);

      if (this.hugeFileMode()) {
        // Huge path: parse header + preview limited rows in chunks
        const { headerRow, previewObjects, totalDataRows } = await this.parseCsvHuge(raw, sep, this.maxPreviewRows);

        const cols = this.buildColumns(headerRow);
        this.columns.set(cols);
        this.ensureColEditor(cols);

        // rowCount includes header row if enabled
        this.rowCount.set(totalDataRows + (this.hasHeader() ? 1 : 0));

        // Table: header labels + preview rows
        const table: string[][] = [];
        table.push(this.activeCols().map((c) => c.label || c.key));
        previewObjects.forEach((o) => {
          table.push(this.activeCols().map((c) => String(o[c.key] ?? "")));
        });
        this.previewTable.set(table);

        this.jsonPreview.set(this.renderPreviewJson(previewObjects));
        return;
      }

      // Normal path (full parse)
      const rows = this.parseCsv(raw, sep);
      const cleaned = this.skipBlankRows()
        ? rows.filter((r) => r.some((c) => (c ?? "").toString().trim().length > 0))
        : rows;

      this.rowCount.set(cleaned.length);

      const header = this.hasHeader() ? cleaned[0] || [] : [];
      const dataRows = this.hasHeader() ? cleaned.slice(1) : cleaned;

      const cols = this.buildColumns(header, cleaned[0] || []);
      this.columns.set(cols);
      this.ensureColEditor(cols);

      const previewObjects = this.rowsToObjects(dataRows.slice(0, this.previewLimit), this.activeCols());

      const table: string[][] = [];
      table.push(this.activeCols().map((c) => c.label || c.key));
      previewObjects.forEach((o) => table.push(this.activeCols().map((c) => String(o[c.key] ?? ""))));
      this.previewTable.set(table);

      this.jsonPreview.set(this.renderPreviewJson(previewObjects));
    } catch {
      this.previewTable.set([]);
      this.columns.set([]);
      this.rowCount.set(0);
      this.colEdits.set([]);
      this.jsonPreview.set("");
      this.lastError.set("Parsing failed. Try changing delimiter or fixing the CSV formatting.");
    }
  }

  // When column editor/options change: rebuild from CSV text (fast enough for normal mode)
  private rebuildPreviewFromCsv() {
    try {
      const raw = (this.csvText() || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
      if (!raw.trim()) return;

      // Huge mode: just rerun preview (chunked)
      if (this.hugeFileMode()) {
        void this.parseAndPreview();
        return;
      }

      const sep = this.detectDelimiter(raw);
      const rows = this.parseCsv(raw, sep);
      const cleaned = this.skipBlankRows()
        ? rows.filter((r) => r.some((c) => (c ?? "").toString().trim().length > 0))
        : rows;

      const dataRows = this.hasHeader() ? cleaned.slice(1) : cleaned;
      const previewObjects = this.rowsToObjects(dataRows.slice(0, this.previewLimit), this.activeCols());

      const table: string[][] = [];
      table.push(this.activeCols().map((c) => c.label || c.key));
      previewObjects.forEach((o) => table.push(this.activeCols().map((c) => String(o[c.key] ?? ""))));
      this.previewTable.set(table);

      this.jsonPreview.set(this.renderPreviewJson(previewObjects));
    } catch {
      // ignore
    }
  }

  // ============ Download / copy ============
  downloadJson() {
    this.lastError.set("");
    if (!this.canConvert()) return;

    const raw = (this.csvText() || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");

    if (this.hugeFileMode()) {
      void this.downloadJsonHuge(raw);
      return;
    }

    try {
      const sep = this.detectDelimiter(raw);
      const rows = this.parseCsv(raw, sep);
      const cleaned = this.skipBlankRows()
        ? rows.filter((r) => r.some((c) => (c ?? "").toString().trim().length > 0))
        : rows;

      const dataRows = this.hasHeader() ? cleaned.slice(1) : cleaned;

      const out = this.buildFullOutput(dataRows, this.activeCols());
      const ext = this.outputMode() === "ndjson" ? "ndjson" : "json";

      const blob = new Blob([out], { type: "application/json;charset=utf-8" });
      const name = (this.outputName() || "export").trim() || "export";
      this.saveBlob(blob, `${this.safeName(name)}.${ext}`);
    } catch {
      this.lastError.set("Conversion failed. Try changing delimiter or fixing the CSV format.");
    }
  }

  copyJson() {
    const text = this.jsonPreview();
    if (!text) return;
    navigator.clipboard?.writeText(text);
  }

  // ============ Huge mode download (chunked pieces) ============
  private async downloadJsonHuge(raw: string) {
    try {
      const sep = this.detectDelimiter(raw);
      const { headerRow, chunks } = this.iterateCsvChunks(raw, sep, this.hugeChunkLines());

      // columns + editor (if not set)
      const cols = this.buildColumns(headerRow);
      this.columns.set(cols);
      if (!this.colEdits().length) this.ensureColEditor(cols);

      const active = this.activeCols();
      const ext = this.outputMode() === "ndjson" ? "ndjson" : "json";

      // local index mapping (NO type mutation)
      const keyToIndex = new Map<string, number>();
      this.columns().forEach((k, i) => keyToIndex.set(k, i));
      const colsWithIndex = active.map((c) => ({ ...c, index: keyToIndex.get(c.key) ?? 0 }));

      const pieces: string[] = [];
      if (this.outputMode() !== "ndjson") pieces.push("[");
      let first = true;
      let firstChunk = true;

      for await (const chunkRows of chunks) {
        const cleaned = this.skipBlankRows()
          ? chunkRows.filter((r) => r.some((c) => (c ?? "").toString().trim().length > 0))
          : chunkRows;

        // Remove header only on first chunk if header is enabled
        const data = this.hasHeader() && firstChunk ? cleaned.slice(1) : cleaned;
        firstChunk = false;

        if (!data.length) {
          await this.yieldToUi();
          continue;
        }

        if (this.outputMode() === "ndjson") {
          for (const r of data) {
            const baseObj: Record<string, any> = {};
            colsWithIndex.forEach((c) => (baseObj[c.key] = this.castValue(r[c.index] ?? "")));
            const renamed = this.renameObjectKeys(baseObj, active);
            pieces.push(JSON.stringify(renamed) + "\n");
          }
        } else if (this.outputMode() === "arrays") {
          for (const r of data) {
            const arr = colsWithIndex.map((c) => this.castValue(r[c.index] ?? ""));
            const s = JSON.stringify(arr);
            if (!first) pieces.push(",");
            pieces.push(s);
            first = false;
          }
        } else {
          // objects array
          for (const r of data) {
            const baseObj: Record<string, any> = {};
            colsWithIndex.forEach((c) => (baseObj[c.key] = this.castValue(r[c.index] ?? "")));
            const renamed = this.renameObjectKeys(baseObj, active);
            const s = JSON.stringify(renamed);
            if (!first) pieces.push(",");
            pieces.push(s);
            first = false;
          }
        }

        await this.yieldToUi();
      }

      if (this.outputMode() !== "ndjson") pieces.push("]");

      const blob = new Blob(pieces, { type: "application/json;charset=utf-8" });
      const name = (this.outputName() || "export").trim() || "export";
      this.saveBlob(blob, `${this.safeName(name)}.${ext}`);
    } catch {
      this.lastError.set("Huge export failed. Try disabling huge mode or reducing file size.");
    }
  }

  // ============ Render preview JSON ============
  private renderPreviewJson(previewObjects: Record<string, any>[]): string {
    const active = this.activeCols();

    if (this.outputMode() === "arrays") {
      const keyToIndex = new Map<string, number>();
      this.columns().forEach((k, i) => keyToIndex.set(k, i));
      const colsWithIndex = active.map((c) => ({ ...c, index: keyToIndex.get(c.key) ?? 0 }));

      // previewObjects were built using keys; convert to arrays in active order
      const arr = previewObjects.map((o) => colsWithIndex.map((c) => o[c.key]));
      return JSON.stringify(arr, null, this.prettyJson() ? 2 : 0);
    }

    if (this.outputMode() === "ndjson") {
      return previewObjects.map((o) => JSON.stringify(this.renameObjectKeys(o, active))).join("\n");
    }

    const renamed = previewObjects.map((o) => this.renameObjectKeys(o, active));
    return JSON.stringify(renamed, null, this.prettyJson() ? 2 : 0);
  }

  // ============ Build final output (normal mode) ============
  private buildFullOutput(dataRows: string[][], active: ColEdit[]): string {
    const keyToIndex = new Map<string, number>();
    this.columns().forEach((k, i) => keyToIndex.set(k, i));
    const colsWithIndex = active.map((c) => ({ ...c, index: keyToIndex.get(c.key) ?? 0 }));

    if (this.outputMode() === "arrays") {
      const arr = dataRows.map((r) => colsWithIndex.map((c) => this.castValue(r[c.index] ?? "")));
      return JSON.stringify(arr, null, this.prettyJson() ? 2 : 0);
    }

    const objs = dataRows.map((r) => {
      const baseObj: Record<string, any> = {};
      colsWithIndex.forEach((c) => (baseObj[c.key] = this.castValue(r[c.index] ?? "")));
      return this.renameObjectKeys(baseObj, active);
    });

    if (this.outputMode() === "ndjson") {
      return objs.map((o) => JSON.stringify(o)).join("\n");
    }

    return JSON.stringify(objs, null, this.prettyJson() ? 2 : 0);
  }

  // ============ Convert rows -> objects using active cols ============
  private rowsToObjects(dataRows: string[][], active: ColEdit[]): Record<string, any>[] {
    const keyToIndex = new Map<string, number>();
    this.columns().forEach((k, i) => keyToIndex.set(k, i));
    const colsWithIndex = active.map((c) => ({ ...c, index: keyToIndex.get(c.key) ?? 0 }));

    return dataRows.map((r) => {
      const o: Record<string, any> = {};
      colsWithIndex.forEach((c) => {
        o[c.key] = this.castValue(r[c.index] ?? "");
      });
      return o;
    });
  }

  // ============ Rename keys for export ============
  private renameObjectKeys(obj: Record<string, any>, active: ColEdit[]) {
    const out: Record<string, any> = {};
    active.forEach((c) => {
      out[(c.label || c.key).trim() || c.key] = obj[c.key];
    });
    return out;
  }

  // ============ Delimiter + CSV parsing ============
  private detectDelimiter(raw: string): string {
    const forced = this.delimiter();
    if (forced === "comma") return ",";
    if (forced === "semicolon") return ";";
    if (forced === "tab") return "\t";
    if (forced === "pipe") return "|";

    const lines = raw.split("\n").filter((l) => l.trim().length > 0);
    const line = lines[0] ?? "";

    const candidates: Array<string> = [",", ";", "\t", "|"];
    let best = ",";
    let bestScore = -1;

    for (const sep of candidates) {
      const n = this.smartSplit(line, sep).length;
      const score = n > 1 ? n : 0;
      if (score > bestScore) {
        bestScore = score;
        best = sep;
      }
    }
    return best;
  }

  private parseCsv(raw: string, sep: string): string[][] {
    const out: string[][] = [];
    let row: string[] = [];
    let cell = "";
    let inQuotes = false;

    for (let i = 0; i < raw.length; i++) {
      const ch = raw[i];

      if (inQuotes) {
        if (ch === '"') {
          const next = raw[i + 1];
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

      if (ch === '"') {
        inQuotes = true;
        continue;
      }

      if (ch === sep) {
        row.push(this.postCell(cell));
        cell = "";
        continue;
      }

      if (ch === "\n") {
        row.push(this.postCell(cell));
        out.push(row);
        row = [];
        cell = "";
        continue;
      }

      cell += ch;
    }

    row.push(this.postCell(cell));
    out.push(row);

    const max = out.reduce((m, r) => Math.max(m, r.length), 0);
    return out.map((r) => (r.length < max ? [...r, ...Array(max - r.length).fill("")] : r));
  }

  private postCell(s: string): string {
    return this.trimCells() ? s.trim() : s;
  }

  private smartSplit(line: string, sep: string): string[] {
    const parts: string[] = [];
    let cur = "";
    let q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') q = !q;
      if (!q && ch === sep) {
        parts.push(cur);
        cur = "";
      } else {
        cur += ch;
      }
    }
    parts.push(cur);
    return parts;
  }

  // ============ Columns + duplicate fix ============
  private buildColumns(headerRow: string[], sampleRow?: string[]): string[] {
    const base =
      this.hasHeader()
        ? headerRow.map((h, i) => (this.trimCells() ? (h || `col_${i + 1}`).trim() : (h || `col_${i + 1}`)))
        : (sampleRow || headerRow || []).map((_, i) => `col_${i + 1}`);

    if (!this.autoFixDuplicateHeaders()) return base;

    const seen = new Map<string, number>();
    return base.map((name) => {
      const n = seen.get(name) ?? 0;
      seen.set(name, n + 1);
      return n === 0 ? name : `${name}_${n + 1}`;
    });
  }

  private ensureColEditor(keys: string[]) {
    const prev = this.colEdits();
    const prevMap = new Map(prev.map((c) => [c.key, c]));

    const next: ColEdit[] = keys.map((k) => {
      const old = prevMap.get(k);
      return old ?? { key: k, label: k, enabled: true };
    });

    this.colEdits.set(next);
  }

  // ============ Value inference ============
  private castValue(vRaw: string): any {
    const v = this.trimCells() ? (vRaw ?? "").trim() : (vRaw ?? "");
    if (!this.inferTypes()) return v;

    const tokens = (this.nullValues() || "")
      .split(",")
      .map((x) => x.trim())
      .filter((x) => x.length > 0);

    if (tokens.includes(v)) return null;
    if (v === "") return "";

    const low = v.toLowerCase();
    if (low === "true") return true;
    if (low === "false") return false;

    if (/^-?\d+(\.\d+)?$/.test(v)) {
      const n = Number(v);
      if (!Number.isNaN(n)) return n;
    }
    return v;
  }

  // ============ Huge CSV preview parsing (chunked by lines) ============
  private async parseCsvHuge(raw: string, sep: string, previewMax: number) {
    // NOTE: chunk-by-lines is not perfect for multiline quoted fields.
    // For such CSVs, users should disable Huge Mode.

    const lines = raw.split("\n");
    const headerLine = lines.find((l) => l.length > 0) ?? "";
    const headerRow = this.parseCsv(headerLine + "\n", sep)[0] || [];

    let previewObjects: Record<string, any>[] = [];
    let totalDataRows = 0;

    const chunkSize = this.hugeChunkLines();
    let start = 0;

    // Build columns once (based on header)
    const cols = this.buildColumns(headerRow);
    this.columns.set(cols);
    this.ensureColEditor(cols);

    // map for indices
    const keyToIndex = new Map<string, number>();
    cols.forEach((k, i) => keyToIndex.set(k, i));

    const active = this.activeCols();
    const colsWithIndex = active.map((c) => ({ ...c, index: keyToIndex.get(c.key) ?? 0 }));

    let firstChunk = true;

    while (start < lines.length && previewObjects.length < previewMax) {
      const end = Math.min(lines.length, start + chunkSize);
      const chunk = lines.slice(start, end).join("\n") + "\n";
      const chunkRows = this.parseCsv(chunk, sep);

      const effective =
        this.hasHeader() && firstChunk
          ? chunkRows.slice(1)
          : chunkRows;

      firstChunk = false;

      const cleaned = this.skipBlankRows()
        ? effective.filter((r) => r.some((c) => (c ?? "").toString().trim().length > 0))
        : effective;

      totalDataRows += cleaned.length;

      const need = previewMax - previewObjects.length;
      const slice = cleaned.slice(0, Math.max(0, need));

      // Build preview objects quickly
      for (const r of slice) {
        const o: Record<string, any> = {};
        colsWithIndex.forEach((c) => (o[c.key] = this.castValue(r[c.index] ?? "")));
        previewObjects.push(o);
        if (previewObjects.length >= previewMax) break;
      }

      start = end;
      await this.yieldToUi();
    }

    return { headerRow: cols, previewObjects, totalDataRows };
  }

  private iterateCsvChunks(raw: string, sep: string, chunkLines: number) {
    const lines = raw.split("\n");
    const headerLine = lines.find((l) => l.length > 0) ?? "";
    const headerRow = this.parseCsv(headerLine + "\n", sep)[0] || [];

    async function* genChunks(self: CsvToJsonPage) {
      let start = 0;
      while (start < lines.length) {
        const end = Math.min(lines.length, start + chunkLines);
        const chunk = lines.slice(start, end).join("\n") + "\n";
        const rows = self.parseCsv(chunk, sep);
        yield rows;
        start = end;
        await self.yieldToUi();
      }
    }

    return { headerRow, chunks: genChunks(this) };
  }

  private async yieldToUi() {
    await new Promise<void>((r) => setTimeout(() => r(), 0));
  }

  // ============ Utils ============
  private stripExt(name: string) {
    return name.replace(/\.[^.]+$/, "");
  }

  private safeName(name: string) {
    return name
      .replace(/[\/\\?%*:|"<>]/g, "-")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 120);
  }

  private saveBlob(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  private formatBytes(bytes: number) {
    if (!bytes || bytes < 0) return "0 B";
    const units = ["B", "KB", "MB", "GB"];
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
