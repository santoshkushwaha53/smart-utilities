import { AsyncPipe, NgFor, NgIf } from "@angular/common";
import {
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  OnInit,
  ViewChild,
  ViewEncapsulation,
  inject,
} from "@angular/core";
import { DomSanitizer, SafeHtml } from "@angular/platform-browser";
import { ActivatedRoute, Router } from "@angular/router";
import { combineLatest, Subscription } from "rxjs";

import { SeoService } from "../shared/seo/seo.service";
import { CodeEditorComponent } from "../../../shared/code-editor/code-editor.component";
import { DbQueryStore } from "./tools/db-query.store";
import { SAMPLE_DATASETS, PLAYGROUND_STARTER } from "./tools/sample-datasets";
import type {
  DbQueryOptions,
  DbTool,
  PlaygroundHistoryEntry,
  PlaygroundResultSet,
  PlaygroundSchema,
  SqlDialect,
} from "./types";

type WorkerResponse =
  | { id: string; ok: true; code: string }
  | { id: string; ok: false; error: string };

type PlaygroundResponse =
  | { id: string; ok: true; results: PlaygroundResultSet[]; execTimeMs: number; schema: PlaygroundSchema }
  | { id: string; ok: false; error: string; line?: number };

type QueryAnalysis = {
  statements: string[];
  tables: string[];
  joins: string[];
  aliases: string[];
  ctes: string[];
  warnings: string[];
  hints: string[];
  metrics: {
    lineCount: number;
    charCount: number;
    joinCount: number;
    nestedSelectCount: number;
    unionCount: number;
    hasExplain: boolean;
  };
};

@Component({
  selector: "app-db-query-page",
  standalone: true,
  imports: [NgFor, NgIf, AsyncPipe, CodeEditorComponent],
  providers: [DbQueryStore],
  templateUrl: "./db-query.page.html",
  styleUrl: "./db-query.page.scss",
  encapsulation: ViewEncapsulation.None,
})
export class DbQueryPage implements OnInit, OnDestroy {
  readonly store = inject(DbQueryStore);
  private readonly seo   = inject(SeoService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly sanitizer = inject(DomSanitizer);

  readonly state$ = this.store.state$;
  readonly sampleDatasets = SAMPLE_DATASETS;

  // ── Formatter state ──────────────────────────────────────────────────────
  analysis: QueryAnalysis | null = null;
  inputWrap  = false;
  outputWrap = true;
  outputCopied = false;
  linkCopied   = false;
  expandInput  = false;
  expandOutput = false;

  // ── Playground state ─────────────────────────────────────────────────────
  pgExpandedTables = new Set<string>();
  pgHistoryOpen    = false;
  pgSampleOpen     = false;
  pgResultCopied   = false;

  // ── Shared ───────────────────────────────────────────────────────────────
  private readonly G: any = globalThis as any;
  private sub?: Subscription;
  private worker?: Worker;
  private pgWorker?: Worker;
  private readonly pending   = new Map<string, { timeoutId: ReturnType<typeof setTimeout> }>();
  private readonly pgPending = new Map<string, { timeoutId: ReturnType<typeof setTimeout> }>();
  private lastOutput = "";
  private lastLink   = "";

  @ViewChild("editorsWrap", { static: false }) editorsWrap?: ElementRef<HTMLElement>;
  splitTopPct = 54;
  private vDragging = false;
  private vStartY   = 0;
  private vStartTop = 54;

  // ── Result sort state ────────────────────────────────────────────────────
  pgSortCol = -1;
  pgSortAsc = true;

  ngOnInit(): void {
    this.initWorker();

    this.sub = combineLatest([this.route.paramMap, this.route.queryParamMap]).subscribe(
      ([paramMap, queryMap]) => {
        const toolId = paramMap.get("toolId");
        if (toolId) this.store.setActiveTool(toolId);

        if (toolId === "sql-playground") {
          const shared = this.decodeSharedInput(queryMap.get("i"));
          if (shared !== null) {
            this.store.setInputAndKeepStatus(shared, "Shared input loaded from URL.");
          } else if (!this.store.snapshot.input) {
            this.store.setInputAndKeepStatus(PLAYGROUND_STARTER, "SQL Playground ready.");
          }
          this.ensurePgWorker();
        } else {
          const shared = this.decodeSharedInput(queryMap.get("i"));
          if (shared !== null) {
            this.store.setInputAndKeepStatus(shared, "Shared input loaded from URL.");
          }
          this.refreshAnalysis(this.store.snapshot.input);
        }

        this.outputCopied = false;
        this.linkCopied   = false;
        this.expandInput  = false;
        this.expandOutput = false;
        this.pgHistoryOpen = false;
        this.pgSampleOpen  = false;
        this.resetCopyStates();
        this.applySeo();
      },
    );
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
    this.disposeWorker();
    this.disposePgWorker();
    this.clearPending();
    this.clearPgPending();
    this.detachDragEvents();
  }

  @HostListener("window:keydown", ["$event"])
  onWindowKeydown(event: KeyboardEvent): void {
    const mod = event.metaKey || event.ctrlKey;
    if (!mod) return;
    const key = event.key.toLowerCase();

    if (key === "enter") {
      event.preventDefault();
      if (this.isPlayground) this.pgRun();
      else this.run();
      return;
    }
    if (event.shiftKey && key === "r") {
      event.preventDefault();
      this.resetToDefaults();
    }
  }

  @HostListener("document:click", ["$event"])
  onDocClick(event: MouseEvent): void {
    const target = event.target as HTMLElement;
    if (!target.closest(".pgHistoryDropdown") && !target.closest(".pgHistoryBtn")) {
      this.pgHistoryOpen = false;
    }
    if (!target.closest(".pgSampleDropdown") && !target.closest(".pgSampleBtn")) {
      this.pgSampleOpen = false;
    }
  }

  // ── Computed getters ─────────────────────────────────────────────────────

  get snapshot()          { return this.store.snapshot; }
  get activeTool(): DbTool { return this.store.snapshot.activeTool; }
  get isPlayground(): boolean { return this.activeTool.mode === "playground"; }
  get isJsonTool(): boolean {
    const st = this.store.snapshot;
    return st.activeTool.language === "json" && st.activeTool.mode === "convert";
  }
  get isMinifyTool(): boolean { return this.activeTool.mode === "minify"; }

  get inputLineCount():  number { return this.countLines(this.store.snapshot.input); }
  get outputLineCount(): number { return this.countLines(this.store.snapshot.output); }

  // ── Playground result display ─────────────────────────────────────────────

  pgSortedRows(rs: PlaygroundResultSet): (string | number | null)[][] {
    if (this.pgSortCol < 0) return rs.rows;
    const col = this.pgSortCol;
    const asc = this.pgSortAsc ? 1 : -1;
    return [...rs.rows].sort((a, b) => {
      const av = a[col], bv = b[col];
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      if (typeof av === "number" && typeof bv === "number") return (av - bv) * asc;
      return String(av).localeCompare(String(bv)) * asc;
    });
  }

  pgToggleSort(colIdx: number): void {
    if (this.pgSortCol === colIdx) {
      this.pgSortAsc = !this.pgSortAsc;
    } else {
      this.pgSortCol = colIdx;
      this.pgSortAsc = true;
    }
  }

  pgToggleTable(name: string): void {
    if (this.pgExpandedTables.has(name)) this.pgExpandedTables.delete(name);
    else this.pgExpandedTables.add(name);
  }

  pgSelectTable(tableName: string): void {
    const sql = `SELECT * FROM "${tableName.replace(/"/g, '""')}" LIMIT 100;`;
    this.store.setInputAndKeepStatus(sql, `Querying ${tableName}…`);
    this.pgRun();
  }

  // ── History ──────────────────────────────────────────────────────────────

  pgLoadHistory(entry: PlaygroundHistoryEntry): void {
    this.store.setInputAndKeepStatus(entry.sql, "Loaded from history.");
    this.pgHistoryOpen = false;
  }

  // ── Sample datasets ───────────────────────────────────────────────────────

  pgLoadSample(id: string): void {
    const dataset = SAMPLE_DATASETS.find(d => d.id === id);
    if (!dataset) return;
    this.pgSampleOpen = false;

    this.store.setBusy(`Loading ${dataset.label}…`);

    const reqId = this.G.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
    this.ensurePgWorker();

    const timeoutId = setTimeout(() => {
      this.pgPending.delete(reqId);
      this.store.setPlaygroundResult([], { tables: [] }, 0, "Loading sample timed out.");
    }, 10000);
    this.pgPending.set(reqId, { timeoutId });

    this.pgWorker!.postMessage({ id: reqId, type: "load-sample", sql: dataset.sql });

    // Set starter query after load
    const starter = `-- ${dataset.icon} ${dataset.label} loaded!\n-- Click any table in the Schema panel, or write your own query.\n\n`;
    this.store.setInput(starter);
  }

  // ── Playground execution ──────────────────────────────────────────────────

  pgRun(): void {
    const input = String(this.store.snapshot.input ?? "").trim();
    if (!input) {
      this.store.setPlaygroundResult([], { tables: [] }, 0, "Nothing to run. Write a SQL statement first.");
      return;
    }

    this.ensurePgWorker();
    this.clearPgPending();
    this.store.setBusy("Running SQL locally…");
    this.pgSortCol = -1;
    this.pgSortAsc = true;

    const reqId = this.G.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
    const timeoutMs = Math.min(30_000, Math.max(8_000, input.length / 5));

    const timeoutId = setTimeout(() => {
      this.pgPending.delete(reqId);
      this.disposePgWorker();
      this.ensurePgWorker();
      this.store.setPlaygroundResult([], { tables: [] }, 0, "Query timed out. Try simplifying it.");
    }, timeoutMs);

    this.pgPending.set(reqId, { timeoutId });
    this.pgWorker!.postMessage({ id: reqId, type: "exec", sql: input });
  }

  pgReset(): void {
    if (!confirm("Reset the database? All tables and data will be cleared.")) return;
    this.ensurePgWorker();
    const reqId = this.G.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
    this.pgWorker!.postMessage({ id: reqId, type: "reset" });
    this.store.setPlaygroundResult([], { tables: [] }, 0);
    this.store.setInputAndKeepStatus(PLAYGROUND_STARTER, "Database reset. Fresh start.");
  }

  // ── CSV / JSON export ─────────────────────────────────────────────────────

  async pgCopyResultCsv(rs: PlaygroundResultSet): Promise<void> {
    const csv = this.buildCsv(rs);
    await this.copyText(csv);
    this.pgResultCopied = true;
    setTimeout(() => (this.pgResultCopied = false), 2000);
  }

  pgDownloadCsv(rs: PlaygroundResultSet): void {
    const csv = this.buildCsv(rs);
    this.saveTextFile(csv, "query-result.csv");
  }

  pgDownloadJson(rs: PlaygroundResultSet): void {
    const json = JSON.stringify(
      rs.rows.map(row => {
        const obj: Record<string, string | number | null> = {};
        rs.columns.forEach((col, i) => { obj[col] = row[i] ?? null; });
        return obj;
      }),
      null, 2,
    );
    this.saveTextFile(json, "query-result.json");
  }

  private buildCsv(rs: PlaygroundResultSet): string {
    const escape = (v: string | number | null) => {
      const s = String(v ?? "");
      return s.includes(",") || s.includes('"') || s.includes("\n")
        ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows = [rs.columns.map(escape).join(","), ...rs.rows.map(r => r.map(escape).join(","))];
    return rows.join("\n");
  }

  // ── Worker management ─────────────────────────────────────────────────────

  private ensurePgWorker(): void {
    if (this.pgWorker) return;

    this.pgWorker = new Worker(
      new URL("./worker/sql-playground.worker.ts", import.meta.url),
      { type: "module" },
    );

    this.pgWorker.onmessage = (evt: MessageEvent<PlaygroundResponse>) => {
      const res = evt.data;
      const pend = this.pgPending.get(res.id);
      if (pend) { clearTimeout(pend.timeoutId); this.pgPending.delete(res.id); }

      if (res.ok) {
        this.store.setPlaygroundResult(res.results, res.schema, res.execTimeMs);
        // Push to history
        const input = this.store.snapshot.input.trim();
        if (input && !input.startsWith("--") && res.results.length > 0) {
          this.store.pushHistory({
            id: res.id,
            sql: input,
            ts: Date.now(),
            rowCount: res.results.reduce((n, r) => n + r.rowCount, 0),
            execTimeMs: res.execTimeMs,
          });
        }
      } else {
        this.store.setPlaygroundResult([], this.store.snapshot.pgSchema, 0, (res as any).error);
        if ((res as any).error) {
          this.store.pushHistory({
            id: res.id,
            sql: this.store.snapshot.input.trim(),
            ts: Date.now(),
            error: (res as any).error,
          });
        }
      }
    };

    this.pgWorker.onerror = (e) => {
      const msg = (e as ErrorEvent).message || "Playground worker error";
      this.store.setPlaygroundResult([], { tables: [] }, 0, msg);
    };
  }

  private disposePgWorker(): void {
    this.pgWorker?.terminate();
    this.pgWorker = undefined;
  }

  private clearPgPending(): void {
    for (const [id, p] of this.pgPending.entries()) {
      clearTimeout(p.timeoutId);
      this.pgPending.delete(id);
    }
  }

  // ── Formatter execution ───────────────────────────────────────────────────

  run(): void {
    const st = this.store.snapshot;
    const input = String(st.input ?? "").trim();

    if (!input) {
      this.store.setResult({
        output: "",
        error: this.isJsonTool ? "Paste JSON first." : "Paste SQL first.",
        statusText: "Nothing to run.",
      });
      this.analysis = null;
      return;
    }

    if (!this.worker) this.initWorker();
    if (!this.worker) {
      this.store.setResult({ output: "", error: "Worker unavailable.", statusText: "Worker unavailable." });
      return;
    }

    this.clearPending();
    const busyMsg = this.isJsonTool ? "Converting JSON locally…"
      : this.isMinifyTool ? "Minifying SQL locally…"
      : "Formatting SQL locally…";
    this.store.setBusy(busyMsg);

    const id = this.G.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
    const timeoutMs = Math.min(45_000, Math.max(15_000, Math.ceil(input.length / 12)));

    const timeoutId = setTimeout(() => {
      this.pending.delete(id);
      this.disposeWorker();
      this.initWorker();
      this.store.setResult({ output: "", error: "Formatting timed out. Try a smaller query.", statusText: "Worker timed out." });
      this.onOutputChanged("");
    }, timeoutMs);

    this.pending.set(id, { timeoutId });
    try {
      this.worker.postMessage({ id, code: st.input, options: st.options });
    } catch (e: any) {
      clearTimeout(timeoutId);
      this.pending.delete(id);
      this.store.setResult({ output: "", error: `Worker dispatch failed: ${String(e?.message ?? e)}`, statusText: "Dispatch failed." });
      this.onOutputChanged("");
    }
  }

  // ── Navigation ────────────────────────────────────────────────────────────

  onPickTool(toolId: string): void {
    this.resetCopyStates();
    void this.router.navigate(["/dev-tools/db-query", toolId]);
  }

  goDevToolsHome(): void { void this.router.navigate(["/dev-tools"]); }

  loadSample(): void {
    this.store.restoreSampleForActiveTool();
    this.refreshAnalysis(this.store.snapshot.input);
    this.resetCopyStates();
  }

  resetToDefaults(): void {
    this.store.resetOptionsForActiveTool();
    this.store.restoreSampleForActiveTool();
    this.analysis = this.isJsonTool ? null : this.buildAnalysis(this.store.snapshot.input);
    this.resetCopyStates();
    this.expandInput  = false;
    this.expandOutput = false;
    this.inputWrap    = false;
    this.outputWrap   = true;
  }

  // ── Options ───────────────────────────────────────────────────────────────

  setOpt(key: keyof DbQueryOptions, value: any): void {
    this.store.setOption(key, value);
    this.refreshAnalysis(this.store.snapshot.input);
    this.onInputChanged();
  }

  onInputChange(value: string): void {
    this.store.setInput(value);
    if (!this.isPlayground) {
      this.refreshAnalysis(value);
      this.onInputChanged();
    }
  }

  onDialectChange(v: string): void {
    if (v === "mysql" || v === "postgresql" || v === "sqlserver") {
      this.store.setSqlDialect(v as SqlDialect);
      this.refreshAnalysis(this.store.snapshot.input);
      this.onInputChanged();
    }
  }

  async onPickFile(fileInput: HTMLInputElement): Promise<void> {
    try {
      const file = fileInput?.files?.[0];
      if (!file) return;

      if (file.size > 5 * 1024 * 1024) {
        this.store.setResult({ output: "", error: "File too large (max 5MB).", statusText: "Import blocked." });
        fileInput.value = "";
        return;
      }

      const text = await file.text();
      this.store.setInputAndKeepStatus(text, `Loaded ${file.name} locally.`);
      this.refreshAnalysis(text);
      this.onInputChanged();
      fileInput.value = "";
    } catch {
      this.store.setResult({ output: "", error: "Could not read file.", statusText: "Import failed." });
    }
  }

  // ── Layout / expand / split ───────────────────────────────────────────────

  toggleInputWrap():  void { this.inputWrap  = !this.inputWrap; }
  toggleOutputWrap(): void { this.outputWrap = !this.outputWrap; }

  toggleExpand(which: "input" | "output"): void {
    if (which === "input") {
      this.expandInput = !this.expandInput;
      if (this.expandInput) this.expandOutput = false;
    } else {
      this.expandOutput = !this.expandOutput;
      if (this.expandOutput) this.expandInput = false;
    }
  }

  startVDrag(ev: PointerEvent | TouchEvent | MouseEvent): void {
    if (this.expandInput || this.expandOutput) return;
    this.vDragging = true;
    const point = (ev as TouchEvent)?.touches?.[0] ?? (ev as MouseEvent);
    this.vStartY   = Number(point?.clientY ?? 0);
    this.vStartTop = this.splitTopPct;

    this.G.addEventListener?.("mousemove", this.onVDragMove, { passive: false });
    this.G.addEventListener?.("mouseup",   this.onVDragEnd,  { passive: true });
    this.G.addEventListener?.("touchmove", this.onVDragMove, { passive: false });
    this.G.addEventListener?.("touchend",  this.onVDragEnd,  { passive: true });
  }

  private onVDragMove = (ev: MouseEvent | TouchEvent): void => {
    if (!this.vDragging) return;
    ev.preventDefault?.();
    const point = (ev as TouchEvent)?.touches?.[0] ?? (ev as MouseEvent);
    const dy     = Number(point?.clientY ?? 0) - this.vStartY;
    const h      = this.editorsWrap?.nativeElement?.getBoundingClientRect?.().height ?? 720;
    this.splitTopPct = Math.max(24, Math.min(80, this.vStartTop + (dy / h) * 100));
  };

  private onVDragEnd = (): void => { this.vDragging = false; this.detachDragEvents(); };

  private detachDragEvents(): void {
    this.G.removeEventListener?.("mousemove", this.onVDragMove);
    this.G.removeEventListener?.("mouseup",   this.onVDragEnd);
    this.G.removeEventListener?.("touchmove", this.onVDragMove);
    this.G.removeEventListener?.("touchend",  this.onVDragEnd);
  }

  // ── Copy / download ───────────────────────────────────────────────────────

  async copyOutput(): Promise<void> {
    const output = this.store.snapshot.output;
    if (!output) return;
    if (await this.copyText(output)) this.outputCopied = true;
  }

  async copyLink(): Promise<void> {
    const url = this.buildShareUrl();
    if (!url) return;
    if (await this.copyText(url)) this.linkCopied = true;
  }

  async downloadOutput(): Promise<void> {
    const st = this.store.snapshot;
    if (!st.output) return;
    this.saveTextFile(st.output, this.getOutputFileName());
  }

  async downloadInput(): Promise<void> {
    const st = this.store.snapshot;
    if (!st.input) return;
    this.saveTextFile(st.input, this.getInputFileName());
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  countLines(value: string): number {
    if (!value) return 0;
    return value.split(/\r\n|\r|\n/).length;
  }

  formatNumber(value: number): string {
    return new Intl.NumberFormat("en-US").format(value);
  }

  formatTimestamp(ts: number): string {
    const d = new Date(ts);
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  cellPreview(val: string | number | null): string {
    if (val === null || val === undefined) return "NULL";
    const s = String(val);
    return s.length > 80 ? s.slice(0, 80) + "…" : s;
  }

  isNullCell(val: string | number | null): boolean {
    return val === null || val === undefined;
  }

  private refreshAnalysis(input: string): void {
    if (this.isJsonTool) { this.analysis = null; return; }
    const trimmed = String(input ?? "").trim();
    this.analysis = trimmed ? this.buildAnalysis(trimmed) : null;
  }

  private buildAnalysis(sql: string): QueryAnalysis {
    const s     = String(sql ?? "");
    const lower = s.toLowerCase();

    const tables  = new Set<string>();
    const joins   = new Set<string>();
    const aliases = new Set<string>();
    const ctes    = new Set<string>();
    const warnings: string[] = [];
    const hints:    string[] = [];

    const statements = Array.from(
      new Set(
        (lower.match(/\b(select|insert|update|delete|merge|truncate|create|alter|drop|explain)\b/g) ?? [])
          .map(x => x.toUpperCase()),
      ),
    );

    const tableRx =
      /\b(from|join|into|update|merge\s+into|truncate\s+table)\s+([A-Za-z0-9_\.\[\]`"]+)(?:\s+(?:as\s+)?([A-Za-z0-9_\[\]`"]+))?/gi;

    let match: RegExpExecArray | null;
    while ((match = tableRx.exec(s))) {
      const kind  = match[1].toLowerCase();
      const table = (match[2] ?? "").trim();
      const alias = (match[3] ?? "").trim();
      if (table) tables.add(table);
      if (kind.includes("join")) joins.add(table);
      if (alias) aliases.add(alias);
    }

    const cteChunk  = s.match(/\bwith\b([\s\S]*?)\bselect\b/i)?.[1] ?? "";
    const cteNameRx = /\b([A-Za-z_][A-Za-z0-9_]*)\s+as\s*\(/gi;
    while ((match = cteNameRx.exec(cteChunk))) ctes.add(match[1]);

    const duplicateAliases    = this.findDuplicates(Array.from(aliases));
    const nestedSelectCount   = (lower.match(/\(\s*select\b/g) ?? []).length;
    const unionCount          = (lower.match(/\bunion\b/g) ?? []).length;
    const joinCount           = (lower.match(/\bjoin\b/g) ?? []).length;

    if (/\bselect\s+\*/i.test(s)) warnings.push("SELECT * detected. Explicit columns are safer in production.");
    if ((/\bupdate\b/i.test(s) || /\bdelete\b/i.test(s)) && !/\bwhere\b/i.test(s)) warnings.push("UPDATE/DELETE without WHERE detected.");
    if (/\bcross\s+join\b/i.test(s)) warnings.push("CROSS JOIN detected — make sure the row explosion is intentional.");
    if (/\bunion\b/i.test(s) && !/\bunion\s+all\b/i.test(s)) hints.push("UNION without ALL adds an expensive DISTINCT step.");
    if (nestedSelectCount > 0) hints.push(`Nested subqueries detected (${nestedSelectCount}).`);
    if (duplicateAliases.length) warnings.push(`Duplicate alias names: ${duplicateAliases.join(", ")}.`);
    if ((s.match(/\bin\s*\(([^)]+)\)/gi) ?? []).some(c => c.split(",").length >= 15)) {
      hints.push("Long IN-list detected. A temp table or JOIN may be easier to maintain.");
    }
    if (joinCount >= 4) hints.push(`${joinCount} joins — double-check cardinality.`);
    if ((s.match(/;/g) ?? []).length > 1) hints.push("Multiple statements in one input block.");
    if (/\border\s+by\s+\d+\b/i.test(s)) hints.push("ORDER BY position — named columns are easier to maintain.");
    if (/\bexplain\b/i.test(s)) hints.push("EXPLAIN detected — this tool improves SQL readability, not query plan semantics.");

    return {
      statements,
      tables:  Array.from(tables).filter(t => !ctes.has(t.replace(/["`\[\]]/g, ""))),
      joins:   Array.from(joins),
      aliases: Array.from(aliases),
      ctes:    Array.from(ctes),
      warnings,
      hints,
      metrics: {
        lineCount: this.countLines(s),
        charCount: s.length,
        joinCount,
        nestedSelectCount,
        unionCount,
        hasExplain: /\bexplain\b/i.test(s),
      },
    };
  }

  private findDuplicates(values: string[]): string[] {
    const seen  = new Set<string>();
    const dupes = new Set<string>();
    for (const v of values) {
      const k = v.toLowerCase();
      if (seen.has(k)) dupes.add(v);
      seen.add(k);
    }
    return Array.from(dupes);
  }

  // ── Worker init/dispose ───────────────────────────────────────────────────

  private initWorker(): void {
    this.disposeWorker();
    this.clearPending();

    this.worker = new Worker(new URL("./worker/db-query.worker.ts", import.meta.url), {
      type: "module",
    });

    this.worker.onmessage = (evt: MessageEvent<WorkerResponse>) => {
      const res  = evt.data;
      const pend = this.pending.get(res.id);
      if (!pend) return;
      clearTimeout(pend.timeoutId);
      this.pending.delete(res.id);

      if (res.ok) {
        const doneMsg = this.isJsonTool   ? "JSON converted to SQL locally."
          : this.isMinifyTool ? "SQL minified locally."
          : "SQL formatted locally.";
        this.store.setResult({ output: res.code, statusText: doneMsg });
        this.onOutputChanged(res.code ?? "");
        this.analysis = this.buildAnalysis(res.code ?? this.store.snapshot.input);
      } else {
        this.store.setResult({ output: "", error: res.error, statusText: "Worker returned an error." });
        this.onOutputChanged("");
        this.refreshAnalysis(this.store.snapshot.input);
      }
    };

    this.worker.onerror = (e) => {
      this.failAllPending(`Worker failed: ${(e as ErrorEvent).message || "unknown"}`);
    };
  }

  private disposeWorker(): void { this.worker?.terminate(); this.worker = undefined; }

  private clearPending(): void {
    for (const [id, p] of this.pending.entries()) { clearTimeout(p.timeoutId); this.pending.delete(id); }
  }

  private failAllPending(error: string): void {
    this.clearPending();
    this.store.setResult({ output: "", error, statusText: "Worker crashed." });
    this.onOutputChanged("");
  }

  private resetCopyStates(): void {
    this.outputCopied = false;
    this.linkCopied   = false;
    this.lastOutput   = this.store.snapshot.output ?? "";
    this.lastLink     = this.buildShareUrl() ?? "";
  }

  private onOutputChanged(next: string): void {
    if (next !== this.lastOutput) { this.outputCopied = false; this.lastOutput = next; }
  }

  private onInputChanged(): void {
    const next = this.buildShareUrl() ?? "";
    if (next !== this.lastLink) { this.linkCopied = false; this.lastLink = next; }
  }

  // ── URL sharing ───────────────────────────────────────────────────────────

  private async copyText(text: string): Promise<boolean> {
    try {
      if (this.G.navigator?.clipboard?.writeText) {
        await this.G.navigator.clipboard.writeText(text);
        return true;
      }
    } catch { /* fallback */ }
    try {
      const ta = this.G.document?.createElement("textarea");
      if (!ta) return false;
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;left:-9999px;top:0";
      this.G.document.body?.appendChild?.(ta);
      ta.select();
      ta.setSelectionRange?.(0, ta.value.length);
      const ok = !!this.G.document.execCommand?.("copy");
      ta.remove?.();
      return ok;
    } catch { return false; }
  }

  private buildShareUrl(): string | null {
    const st = this.store.snapshot;
    if (!st.input) return null;
    try {
      const encoded = this.base64UrlEncodeUtf8(st.input);
      const tree = this.router.createUrlTree(["/dev-tools/db-query", st.activeTool.id], { queryParams: { i: encoded } });
      const path  = this.router.serializeUrl(tree);
      const loc   = this.G.location;
      const origin = loc?.origin && loc.origin !== "null"
        ? loc.origin
        : `${loc?.protocol ?? "https:"}//${loc?.host ?? "localhost"}`;
      return `${origin}${path}`;
    } catch { return null; }
  }

  private decodeSharedInput(encoded: string | null): string | null {
    if (!encoded) return null;
    try {
      const padded     = encoded.replace(/-/g, "+").replace(/_/g, "/");
      const normalized = padded + "=".repeat((4 - (padded.length % 4 || 4)) % 4);
      const binary     = atob(normalized);
      const bytes      = Uint8Array.from(binary, ch => ch.charCodeAt(0));
      return new TextDecoder().decode(bytes);
    } catch { return null; }
  }

  private base64UrlEncodeUtf8(input: string): string {
    const bytes = new TextEncoder().encode(input);
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }

  // ── File utils ────────────────────────────────────────────────────────────

  private getOutputFileName(): string {
    const id = this.store.snapshot.activeTool.id;
    return `smartutilities-${id}-output.sql`;
  }

  private getInputFileName(): string {
    const st  = this.store.snapshot;
    const ext = st.activeTool.language === "json" ? "json" : "sql";
    return `smartutilities-${st.activeTool.id}-input.${ext}`;
  }

  private saveTextFile(content: string, fileName: string): void {
    const BlobCtor = this.G.Blob;
    const URLCtor  = this.G.URL;
    const doc      = this.G.document;
    if (!BlobCtor || !URLCtor || !doc?.createElement) return;

    const blob = new BlobCtor([content], { type: "text/plain;charset=utf-8" });
    const url  = URLCtor.createObjectURL(blob);
    try {
      const a = doc.createElement("a");
      a.href = url; a.download = fileName; a.rel = "noopener"; a.style.display = "none";
      doc.body?.appendChild?.(a); a.click(); a.remove?.();
    } finally {
      URLCtor.revokeObjectURL(url);
    }
  }

  // ── Tool descriptions / FAQs (unchanged) ─────────────────────────────────

  get activeToolDetails(): { heading: string; intro: string; features: string[]; useCases: string[] } {
    switch (this.activeTool.id) {
      case "sql-playground":
        return {
          heading: "A real SQL IDE, running entirely in your browser",
          intro: "The SQL Playground runs a full SQLite engine via WebAssembly. Create tables, insert data, write complex queries — everything stays local.",
          features: [
            "Full SQLite engine — no server, no signup, no upload",
            "Live schema explorer updates after every query",
            "Sortable results grid with CSV and JSON export",
            "Sample datasets (HR, E-Commerce, Library) load in one click",
            "Query history saved in session for quick replay",
          ],
          useCases: [
            "Prototype and test SQL queries before running them on production",
            "Learn SQL with instant feedback",
            "Quickly validate schema designs or seed scripts",
          ],
        };
      case "sql-minifier":
        return {
          heading: "Compact SQL for tight configs, logs, and wire formats",
          intro: "The SQL Minifier strips comments and collapses whitespace to produce a single-line or minimal SQL string. Useful for embedding SQL in configs or reducing log noise.",
          features: [
            "Removes single-line (--) and block (/* */) comments",
            "Collapses all whitespace to single spaces",
            "Preserves string literal contents exactly",
            "Works on any SQL dialect",
          ],
          useCases: [
            "Compact SQL for embedding in JSON config files",
            "Reduce SQL string size in application code",
            "Clean up query logs before sharing",
          ],
        };
      case "postgresql-formatter":
        return {
          heading: "PostgreSQL formatting that stays readable under real workload",
          intro: "Tuned for PostgreSQL: CTEs, intervals, EXPLAIN, window functions, and complex analytics.",
          features: ["Dialect-aware PostgreSQL formatting", "CTE and window function layout", "EXPLAIN/ANALYZE cleanup", "Identifier casing control"],
          useCases: ["Clean queries from logs or backend code", "Review analytics SQL before optimisation", "Share readable SQL with teammates"],
        };
      case "sqlserver-formatter":
        return {
          heading: "Cleaner T-SQL for maintenance, review, and support work",
          intro: "SQL Server / T-SQL dialect with TOP, CASE, stored procedure fragments, and JOIN handling.",
          features: ["SQL Server / T-SQL dialect", "TOP, CASE, nested query layout", "Identifier and datatype casing", "Local browser-only processing"],
          useCases: ["Review support scripts before production", "Improve stored procedure readability", "Reformat compressed T-SQL"],
        };
      case "sql-explain-helper":
        return {
          heading: "Readable EXPLAIN input before deeper performance work",
          intro: "Cleans and formats EXPLAIN queries so the underlying structure is easier to inspect.",
          features: ["EXPLAIN / ANALYZE cleanup", "WHERE and JOIN readability", "Warnings and lightweight hints", "Useful before tuning sessions"],
          useCases: ["Prepare EXPLAIN ANALYZE input", "Inspect complex sort/filter logic", "Reduce noise before performance discussion"],
        };
      case "json-to-sql":
        return {
          heading: "Fast JSON → SQL inserts for dev and test workflows",
          intro: "Convert JSON objects or arrays into INSERT statements with dialect-aware quoting.",
          features: ["Object and array-of-object JSON", "Dialect-aware identifier quoting", "Schema and table name control", "Formatted SQL output"],
          useCases: ["Create test inserts from sample payloads", "Generate seed scripts", "Move structured JSON into SQL faster"],
        };
      default:
        return {
          heading: "A real daily-use SQL formatter, not just a pretty printer",
          intro: "Format messy SQL into stable, readable output with cleaner clauses, safer defaults, and browser-only privacy.",
          features: ["CTE, union, subquery, CASE formatting", "Advanced casing options", "Copy, save, link, wrap, resize", "Lightweight query analysis"],
          useCases: ["Format pasted SQL from tickets or logs", "Prepare query text for code review", "Inspect risky query patterns quickly"],
        };
    }
  }

  get activeFaqs(): Array<{ q: string; a: string }> {
    const common = [
      { q: "Is my SQL or JSON uploaded to a server?", a: "No. Everything runs locally in your browser via Web Workers and (for the Playground) WebAssembly." },
      { q: "Can I save or share what I'm working on?", a: "Yes — save files locally and copy a shareable URL that embeds the current input." },
    ];
    if (this.activeTool.id === "sql-playground") {
      return [
        { q: "Is this a real SQL database?", a: "Yes. The Playground uses SQLite compiled to WebAssembly via sql.js. You can CREATE TABLE, INSERT, SELECT, JOIN — the full SQLite feature set." },
        { q: "Does the data persist after I refresh?", a: "No — the in-memory database resets on page reload. Use Export to save your data." },
        { q: "What SQL dialect is supported?", a: "SQLite. Most standard SQL works. PostgreSQL-specific syntax (SERIAL, INTERVAL, etc.) is not supported." },
        ...common,
      ];
    }
    if (this.activeTool.id === "sql-minifier") {
      return [
        { q: "Does minification change what the SQL does?", a: "No. Only whitespace and comments are removed. Query logic is unchanged." },
        { q: "Are string literals preserved?", a: "Yes. Content inside single-quoted strings is never modified." },
        ...common,
      ];
    }
    if (this.activeTool.id === "json-to-sql") {
      return [
        { q: "Does JSON → SQL support schema and table names?", a: "Yes. Set both from the options panel; identifiers are quoted for the selected dialect." },
        { q: "Can I paste a single object?", a: "Yes. A single object is treated as a one-row insert." },
        ...common,
      ];
    }
    return [
      { q: "Do the advanced formatting options really change the output?", a: "Yes — all visible controls are wired end-to-end." },
      { q: "Can it handle nested queries and unions?", a: "Yes. CTEs, subqueries, and unions are handled." },
      ...common,
    ];
  }

  // ── SVG icons ─────────────────────────────────────────────────────────────

  uiIcon(
    kind: "copy" | "link" | "check" | "db" | "download" | "expand" | "play" | "upload"
        | "wrap" | "reset" | "spark" | "local" | "keyboard" | "table" | "col"
        | "history" | "sample" | "sort-asc" | "sort-desc" | "trash" | "chevron-right"
        | "chevron-down" | "run" | "csv" | "json-icon",
  ): SafeHtml {
    const wrap = (inner: string) =>
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;

    const svgMap: Record<string, string> = {
      db:       `<ellipse cx="12" cy="5" rx="8" ry="3"></ellipse><path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5"></path><path d="M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"></path>`,
      copy:     `<rect x="9" y="9" width="11" height="11" rx="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>`,
      check:    `<path d="M20 6 9 17l-5-5"></path>`,
      download: `<path d="M12 3v10"></path><path d="m7 10 5 5 5-5"></path><path d="M5 21h14"></path>`,
      expand:   `<path d="M8 3H3v5"></path><path d="M3 3l7 7"></path><path d="M16 21h5v-5"></path><path d="M21 21l-7-7"></path>`,
      link:     `<path d="M10 14a5 5 0 0 0 7.07 0l3.54-3.54a5 5 0 0 0-7.07-7.07l-1.41 1.41"></path><path d="M14 10a5 5 0 0 0-7.07 0l-3.54 3.54a5 5 0 1 0 7.07 7.07l1.41-1.41"></path>`,
      upload:   `<path d="M12 21V9"></path><path d="m7 14 5-5 5 5"></path><path d="M5 3h14"></path>`,
      wrap:     `<path d="M4 7h12a3 3 0 1 1 0 6H11"></path><path d="m11 13 2-2-2-2"></path><path d="M4 17h6"></path>`,
      play:     `<path d="m8 5 12 7-12 7V5z"></path>`,
      reset:    `<path d="M3 12a9 9 0 1 0 3-6.7"></path><path d="M3 3v6h6"></path>`,
      spark:    `<path d="M12 3l1.8 4.8L18 9.6l-4.2 1.8L12 16l-1.8-4.6L6 9.6l4.2-1.8L12 3z"></path>`,
      local:    `<path d="M4 7h16v10H4z"></path><path d="M8 21h8"></path><path d="M12 17v4"></path>`,
      keyboard: `<rect x="3" y="6" width="18" height="12" rx="2"></rect><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h6M16 14h.01"></path>`,
      table:    `<rect x="3" y="3" width="18" height="18" rx="2"></rect><path d="M3 9h18M3 15h18M9 3v18"></path>`,
      col:      `<path d="M9 3H5a2 2 0 0 0-2 2v4m6-6h10a2 2 0 0 1 2 2v4M9 3v18m0 0h10a2 2 0 0 0 2-2V9M9 21H5a2 2 0 0 1-2-2V9m0 0h18"></path>`,
      history:  `<path d="M3 12a9 9 0 1 0 3-6.7"></path><path d="M3 3v6h6"></path><path d="M12 7v5l3 3"></path>`,
      sample:   `<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path>`,
      "sort-asc":  `<path d="M3 6h18M7 12h10M11 18h2"></path>`,
      "sort-desc": `<path d="M3 18h18M7 12h10M11 6h2"></path>`,
      trash:    `<polyline points="3 6 5 6 21 6"></polyline><path d="m19 6-1 14H6L5 6"></path><path d="M10 11v6M14 11v6"></path><path d="M9 6V4h6v2"></path>`,
      "chevron-right": `<path d="m9 18 6-6-6-6"></path>`,
      "chevron-down":  `<path d="m6 9 6 6 6-6"></path>`,
      run:      `<path d="m8 5 12 7-12 7V5z"></path>`,
      csv:      `<rect x="3" y="3" width="18" height="18" rx="2"></rect><path d="M3 9h18M9 21V9"></path>`,
      "json-icon": `<path d="M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5c0 1.1.9 2 2 2h1"></path><path d="M16 21h1a2 2 0 0 0 2-2v-5c0-1.1.9-2 2-2a2 2 0 0 1-2-2V5a2 2 0 0 0-2-2h-1"></path>`,
    };

    return this.sanitizer.bypassSecurityTrustHtml(wrap(svgMap[kind] ?? `<circle cx="12" cy="12" r="8"></circle>`));
  }

  private applySeo(): void { void this.seo; }
}
