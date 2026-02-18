/* =========================================================
   FILE: src/app/pages/tools/office-tools/json-to-csv/json-to-csv.page.ts
   (FULL REPLACE)
   ========================================================= */

import { CommonModule } from "@angular/common";
import { Component, computed, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterModule } from "@angular/router";

type Delim = "comma" | "semicolon" | "tab" | "pipe";
type ArrayMode = "join" | "json";
type Row = Record<string, any>;

@Component({
  standalone: true,
  selector: "app-json-to-csv-page",
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: "./json-to-csv.page.html",
  styleUrl: "./json-to-csv.page.scss",
})
export class JsonToCsvPage {
  // --- Messaging (align with your brand) ---
  privacyLine = "Privacy-first: runs locally in your browser — no uploads.";
  adsenseSafeNote = "No files are uploaded to any server. Everything stays on your device.";

  // --- Input state ---
  fileName = signal<string>("");
  fileSize = signal<number>(0);
  isDragging = signal<boolean>(false);
  lastError = signal<string>("");

  // JSON input: file OR paste
  inputMode = signal<"file" | "paste">("file");
  jsonText = signal<string>("");

  // Parsed rows (array of objects)
  rows = signal<Row[]>([]);

  // --- Options ---
  delimiter = signal<Delim>("comma");
  includeBom = signal<boolean>(true);
  quoteAll = signal<boolean>(false);
  trimCells = signal<boolean>(true);

  flatten = signal<boolean>(true);
  flattenSep = signal<string>(".");
  arrayMode = signal<ArrayMode>("join");
  arrayJoinSep = signal<string>("|");

  // CSV Injection protection
  protectCsvInjection = signal<boolean>(true);
  injectionPrefix = signal<string>("'"); // safe default for Excel

  // Column management
  columns = signal<string[]>([]);
  enabledCols = signal<Record<string, boolean>>({});
  outputName = signal<string>("json-export");

  // Preview
  previewLimit = 20;
  previewRows = computed(() => this.rows().slice(0, this.previewLimit));
  previewCsvLines = signal<string[]>([]);

  // Helpers
  delimChar = computed(() => {
    const d = this.delimiter();
    if (d === "semicolon") return ";";
    if (d === "tab") return "\t";
    if (d === "pipe") return "|";
    return ",";
  });

  prettySize = computed(() => this.formatBytes(this.fileSize()));

  canConvert = computed(() => {
    return this.rows().length > 0 && this.activeColumns().length > 0;
  });

  activeColumns = computed(() => {
    const cols = this.columns();
    const enabled = this.enabledCols();
    return cols.filter((c) => enabled[c] !== false);
  });

  // ---------- File handling ----------
  onPickFile(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0];
    if (!f) return;
    this.loadJsonFile(f);
    input.value = "";
  }

  onDrop(ev: DragEvent) {
    ev.preventDefault();
    this.isDragging.set(false);
    const f = ev.dataTransfer?.files?.[0];
    if (!f) return;
    this.loadJsonFile(f);
  }

  onDragOver(ev: DragEvent) {
    ev.preventDefault();
    this.isDragging.set(true);
  }

  onDragLeave(ev: DragEvent) {
    ev.preventDefault();
    this.isDragging.set(false);
  }

  setMode(mode: "file" | "paste") {
    this.inputMode.set(mode);
    this.lastError.set("");
    // keep existing parsed data unless user resets
  }

  reset() {
    this.fileName.set("");
    this.fileSize.set(0);
    this.isDragging.set(false);
    this.lastError.set("");

    this.jsonText.set("");
    this.rows.set([]);
    this.columns.set([]);
    this.enabledCols.set({});
    this.outputName.set("json-export");
    this.previewCsvLines.set([]);
  }

  async loadJsonFile(file: File) {
    this.lastError.set("");

    const ok = file.name.toLowerCase().endsWith(".json") || file.type.includes("json");
    if (!ok) {
      this.lastError.set("Please upload a valid JSON file (.json).");
      return;
    }

    this.fileName.set(file.name);
    this.fileSize.set(file.size);

    try {
      const text = await file.text();
      this.jsonText.set(text);
      this.parseJson();
      const base = this.stripExt(file.name);
      this.outputName.set(`${base}`.slice(0, 80));
    } catch {
      this.lastError.set("Could not read this file. Try downloading it again and re-upload.");
    }
  }

  // ---------- Parsing / conversion ----------
  parseJson() {
    this.lastError.set("");
    const raw = (this.jsonText() || "").trim();
    if (!raw) {
      this.lastError.set("Paste JSON or upload a JSON file to continue.");
      return;
    }

    try {
      const parsed = JSON.parse(raw);
      const rows = this.normalizeToRows(parsed);
      const flattened = this.flatten()
        ? rows.map((r) => this.flattenObject(r, this.flattenSep()))
        : rows;

      this.rows.set(flattened);

      // Build columns from union of keys
      const colSet = new Set<string>();
      for (const r of flattened) Object.keys(r).forEach((k) => colSet.add(k));
      const cols = Array.from(colSet).sort((a, b) => a.localeCompare(b));
      this.columns.set(cols);

      // Enable all by default (preserve any existing toggles if possible)
      const prev = this.enabledCols();
      const next: Record<string, boolean> = {};
      for (const c of cols) next[c] = prev[c] ?? true;
      this.enabledCols.set(next);

      this.refreshPreview();
    } catch {
      this.rows.set([]);
      this.columns.set([]);
      this.enabledCols.set({});
      this.previewCsvLines.set([]);
      this.lastError.set("Invalid JSON. Please fix the JSON formatting and try again.");
    }
  }

  refreshPreview() {
    this.lastError.set("");
    try {
      if (!this.canConvert()) {
        this.previewCsvLines.set([]);
        return;
      }
      const csv = this.buildCsv(this.rows(), this.activeColumns());
      const lines = csv.split(/\r?\n/).slice(0, 25);
      this.previewCsvLines.set(lines);
    } catch {
      this.previewCsvLines.set([]);
      this.lastError.set("Preview failed. Try disabling flattening or simplifying the JSON structure.");
    }
  }

  downloadCsv() {
    this.lastError.set("");
    if (!this.canConvert()) return;

    try {
      const csv = this.buildCsv(this.rows(), this.activeColumns());
      const withBom = this.includeBom() ? "\uFEFF" + csv : csv;

      const blob = new Blob([withBom], { type: "text/csv;charset=utf-8" });
      const name = (this.outputName() || "export").trim() || "export";
      const filename = `${this.safeName(name)}.csv`;
      this.saveBlob(blob, filename);
    } catch {
      this.lastError.set("Conversion failed. Try changing options or fixing the JSON structure.");
    }
  }

  // ---------- Column controls ----------
  toggleCol(col: string, on: boolean) {
    const map = { ...this.enabledCols() };
    map[col] = on;
    this.enabledCols.set(map);
    this.refreshPreview();
  }

  enableAll(on: boolean) {
    const cols = this.columns();
    const map: Record<string, boolean> = {};
    cols.forEach((c) => (map[c] = on));
    this.enabledCols.set(map);
    this.refreshPreview();
  }

  moveCol(col: string, dir: -1 | 1) {
    const cols = [...this.columns()];
    const i = cols.indexOf(col);
    if (i < 0) return;
    const j = i + dir;
    if (j < 0 || j >= cols.length) return;
    [cols[i], cols[j]] = [cols[j], cols[i]];
    this.columns.set(cols);
    this.refreshPreview();
  }

  // ---------- Core CSV builder ----------
  private buildCsv(allRows: Row[], cols: string[]): string {
    const sep = this.delimChar();

    const header = cols.map((c) => this.csvCell(c, sep)).join(sep);

    const lines = allRows.map((r) => {
      return cols
        .map((c) => {
          const v = r?.[c];
          const normalized = this.normalizeCellValue(v);
          const secured = this.protectIfFormula(normalized);
          return this.csvCell(secured, sep);
        })
        .join(sep);
    });

    return [header, ...lines].join("\n");
  }

  private csvCell(value: any, sep: string): string {
    const s = value == null ? "" : String(value);
    const needsQuote =
      this.quoteAll() ||
      s.includes('"') ||
      s.includes("\n") ||
      s.includes("\r") ||
      s.includes(sep);

    const escaped = s.replace(/"/g, '""');
    return needsQuote ? `"${escaped}"` : escaped;
  }

  private normalizeCellValue(v: any): string {
    if (v == null) return "";
    if (typeof v === "string") return this.trimCells() ? v.trim() : v;
    if (typeof v === "number" || typeof v === "boolean") return String(v);

    // Arrays
    if (Array.isArray(v)) {
      if (this.arrayMode() === "join") {
        const joinSep = this.arrayJoinSep();
        return v.map((x) => this.normalizeCellValue(x)).join(joinSep);
      }
      return JSON.stringify(v);
    }

    // Objects
    return JSON.stringify(v);
  }

  // CSV injection protection for Excel/Sheets
  private protectIfFormula(s: string): string {
    if (!this.protectCsvInjection()) return s;
    const t = (s ?? "").trimStart();
    if (!t) return s;

    // If cell starts with formula triggers
    const first = t[0];
    if (first === "=" || first === "+" || first === "-" || first === "@") {
      return this.injectionPrefix() + s;
    }
    return s;
  }

  // ---------- JSON normalization ----------
  private normalizeToRows(parsed: any): Row[] {
    // Common patterns:
    // - array of objects -> rows
    // - single object -> one row
    // - array of primitives -> wrap as { value: ... }
    // - object with top-level "data"/"items" array -> auto-pick
    if (Array.isArray(parsed)) {
      if (parsed.length === 0) return [];
      if (typeof parsed[0] === "object" && parsed[0] !== null && !Array.isArray(parsed[0])) {
        return parsed as Row[];
      }
      return parsed.map((x) => ({ value: x })) as Row[];
    }

    if (parsed && typeof parsed === "object") {
      // Try common container keys
      const candidates = ["data", "items", "rows", "results", "records"];
      for (const k of candidates) {
        const v = (parsed as any)[k];
        if (Array.isArray(v)) {
          if (v.length === 0) return [];
          if (typeof v[0] === "object" && v[0] !== null && !Array.isArray(v[0])) return v as Row[];
          return v.map((x: any) => ({ value: x })) as Row[];
        }
      }
      return [parsed as Row];
    }

    // primitive
    return [{ value: parsed }] as Row[];
  }

  // Flatten nested objects into dot-notation keys
  private flattenObject(obj: any, sep: string, prefix = ""): Row {
    const out: Row = {};
    const isObj = (v: any) => v && typeof v === "object" && !Array.isArray(v);

    for (const [k, v] of Object.entries(obj || {})) {
      const key = prefix ? `${prefix}${sep}${k}` : k;

      if (isObj(v)) {
        Object.assign(out, this.flattenObject(v, sep, key));
      } else if (Array.isArray(v)) {
        // Keep array as-is for normalizeCellValue to decide join/json
        out[key] = v;
      } else {
        out[key] = v;
      }
    }
    return out;
  }

  // ---------- Utils ----------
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
