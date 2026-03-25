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
import type { DbQueryOptions, DbTool, SqlDialect } from "./types";

type WorkerResponse =
  | { id: string; ok: true; code: string }
  | { id: string; ok: false; error: string };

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
  private readonly store = inject(DbQueryStore);
  private readonly seo = inject(SeoService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly sanitizer = inject(DomSanitizer);

  readonly state$ = this.store.state$;

  analysis: QueryAnalysis | null = null;

  inputWrap = false;
  outputWrap = true;

  outputCopied = false;
  linkCopied = false;

  expandInput = false;
  expandOutput = false;

  private readonly G: any = globalThis as any;
  private sub?: Subscription;
  private worker?: Worker;
  private readonly pending = new Map<string, { timeoutId: ReturnType<typeof setTimeout> }>();

  private lastOutput = "";
  private lastLink = "";

  @ViewChild("editorsWrap", { static: false }) editorsWrap?: ElementRef<HTMLElement>;
  splitTopPct = 54;

  private vDragging = false;
  private vStartY = 0;
  private vStartTop = 54;

  ngOnInit(): void {
    this.initWorker();

    this.sub = combineLatest([this.route.paramMap, this.route.queryParamMap]).subscribe(
      ([paramMap, queryMap]) => {
        const toolId = paramMap.get("toolId");
        if (toolId) this.store.setActiveTool(toolId);

        const shared = this.decodeSharedInput(queryMap.get("i"));
        if (shared !== null) {
          this.store.setInputAndKeepStatus(shared, "Shared input loaded from URL.");
        }

        this.outputCopied = false;
        this.linkCopied = false;
        this.expandInput = false;
        this.expandOutput = false;

        this.refreshAnalysis(this.store.snapshot.input);
        this.resetCopyStates();
        this.applySeo();
      },
    );
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
    this.disposeWorker();
    this.clearPending();
    this.detachDragEvents();
  }

  @HostListener("window:keydown", ["$event"])
  onWindowKeydown(event: KeyboardEvent): void {
    const mod = event.metaKey || event.ctrlKey;
    if (!mod) return;

    const key = event.key.toLowerCase();

    if (key === "enter") {
      event.preventDefault();
      this.run();
      return;
    }

    if (event.shiftKey && key === "r") {
      event.preventDefault();
      this.resetToDefaults();
    }
  }

  get snapshot() {
    return this.store.snapshot;
  }

  get activeTool(): DbTool {
    return this.store.snapshot.activeTool;
  }

  get isJsonTool(): boolean {
    const st = this.store.snapshot;
    return st.activeTool.language === "json" && st.activeTool.mode === "convert";
  }

  get inputLineCount(): number {
    return this.countLines(this.store.snapshot.input);
  }

  get outputLineCount(): number {
    return this.countLines(this.store.snapshot.output);
  }

  get activeToolDetails(): {
    heading: string;
    intro: string;
    features: string[];
    useCases: string[];
  } {
    switch (this.activeTool.id) {
      case "postgresql-formatter":
        return {
          heading: "PostgreSQL formatting that stays readable under real workload",
          intro:
            "This formatter is tuned for day-to-day PostgreSQL work: reporting queries, CTE-heavy analytics, joins, intervals, and EXPLAIN-oriented cleanup.",
          features: [
            "Dialect-aware formatting for PostgreSQL syntax",
            "Readable layout for nested SELECT, CTE, JOIN, and filter logic",
            "Best-effort identifier casing and WHERE cleanup",
            "Useful for code review, debugging, and documentation",
          ],
          useCases: [
            "Clean PostgreSQL queries copied from logs or backend code",
            "Review analytics SQL before optimization",
            "Share readable SQL with teammates quickly",
          ],
        };

      case "sqlserver-formatter":
        return {
          heading: "Cleaner T-SQL for maintenance, review, and support work",
          intro:
            "This tool helps make SQL Server queries and T-SQL scripts easier to scan, especially when reviewing joins, CASE logic, filters, TOP clauses, and stored procedure fragments.",
          features: [
            "SQL Server / T-SQL dialect support",
            "More stable formatting for joins, unions, and nested queries",
            "Best-effort alias, table, and datatype casing",
            "Local browser-only processing",
          ],
          useCases: [
            "Review support scripts before production use",
            "Improve stored procedure readability",
            "Reformat compressed or inconsistent T-SQL",
          ],
        };

      case "sql-explain-helper":
        return {
          heading: "Readable EXPLAIN input before deeper performance work",
          intro:
            "The EXPLAIN helper cleans and formats performance-focused SQL so the underlying query structure is easier to inspect before plan analysis.",
          features: [
            "EXPLAIN / ANALYZE cleanup",
            "Better WHERE and JOIN readability",
            "Useful before deeper tuning or plan review",
            "Helpful warnings and lightweight query hints",
          ],
          useCases: [
            "Prepare EXPLAIN ANALYZE input",
            "Inspect complex sort or filter logic",
            "Reduce noise before performance discussion",
          ],
        };

      case "json-to-sql":
        return {
          heading: "Fast JSON → SQL inserts for dev and test workflows",
          intro:
            "Convert an object or array of objects into INSERT statements, with optional schema and table naming, without sending data anywhere.",
          features: [
            "Supports object and array-of-object JSON",
            "Uses dialect-aware identifier quoting",
            "Works well for test data and seed scripts",
            "Generated SQL is formatted before output",
          ],
          useCases: [
            "Create test inserts from sample payloads",
            "Generate quick seed scripts",
            "Move structured JSON into SQL faster",
          ],
        };

      case "sql-beautifier":
      default:
        return {
          heading: "A real daily-use SQL formatter, not just a pretty printer",
          intro:
            "Use this to turn messy SQL into stable, readable output with cleaner clauses, safer defaults, better query analysis, and browser-only privacy.",
          features: [
            "Better handling for CTEs, unions, subqueries, and CASE blocks",
            "Advanced options that actually affect output",
            "Copy, save, link, wrap, and resize workflow",
            "Lightweight query analysis and warning hints",
          ],
          useCases: [
            "Format pasted SQL from tickets or logs",
            "Prepare query text for code review",
            "Inspect risky query patterns quickly",
          ],
        };
    }
  }

  get activeFaqs(): Array<{ q: string; a: string }> {
    const common = [
      {
        q: "Is my SQL or JSON uploaded to a server?",
        a: "No. Formatting and conversion run locally in your browser through a Web Worker.",
      },
      {
        q: "Can I save or share what I’m working on?",
        a: "Yes. You can save input or output locally, and you can copy a link that embeds the current input.",
      },
      {
        q: "Is the query analysis a full SQL parser?",
        a: "No. It is a best-effort helper for useful patterns and risks, not a full engine-aware parser.",
      },
    ];

    switch (this.activeTool.id) {
      case "json-to-sql":
        return [
          {
            q: "Does JSON → SQL support schema and table names?",
            a: "Yes. You can set both from the options panel, and identifiers are quoted for the selected dialect.",
          },
          {
            q: "Can I paste a single object instead of an array?",
            a: "Yes. A single object is treated as a one-row insert.",
          },
          ...common,
        ];

      case "sql-explain-helper":
        return [
          {
            q: "Does this replace the actual database execution plan?",
            a: "No. It makes the SQL text easier to read before or during plan review.",
          },
          {
            q: "Does it help with EXPLAIN ANALYZE input cleanup?",
            a: "Yes. EXPLAIN, ANALYZE, and BUFFERS sequences are normalized for better readability.",
          },
          ...common,
        ];

      default:
        return [
          {
            q: "Do the advanced formatting options really change the output now?",
            a: "Yes. The visible advanced options are wired into the worker directly or through deterministic post-processing.",
          },
          {
            q: "Can it handle nested queries and unions?",
            a: "Yes. That was one of the main improvement areas in this revision.",
          },
          ...common,
        ];
    }
  }

  startVDrag(ev: PointerEvent | TouchEvent | MouseEvent): void {
    if (this.expandInput || this.expandOutput) return;

    this.vDragging = true;
    const point = (ev as TouchEvent)?.touches?.[0] ?? (ev as MouseEvent);
    this.vStartY = Number(point?.clientY ?? 0);
    this.vStartTop = this.splitTopPct;

    this.G.addEventListener?.("mousemove", this.onVDragMove, { passive: false });
    this.G.addEventListener?.("mouseup", this.onVDragEnd, { passive: true });
    this.G.addEventListener?.("touchmove", this.onVDragMove, { passive: false });
    this.G.addEventListener?.("touchend", this.onVDragEnd, { passive: true });
  }

  private onVDragMove = (ev: MouseEvent | TouchEvent): void => {
    if (!this.vDragging) return;
    ev.preventDefault?.();

    const point = (ev as TouchEvent)?.touches?.[0] ?? (ev as MouseEvent);
    const y = Number(point?.clientY ?? 0);
    const dy = y - this.vStartY;
    const h = this.editorsWrap?.nativeElement?.getBoundingClientRect?.().height ?? 720;

    const deltaPct = (dy / h) * 100;
    this.splitTopPct = Math.max(24, Math.min(80, this.vStartTop + deltaPct));
  };

  private onVDragEnd = (): void => {
    this.vDragging = false;
    this.detachDragEvents();
  };

  private detachDragEvents(): void {
    this.G.removeEventListener?.("mousemove", this.onVDragMove);
    this.G.removeEventListener?.("mouseup", this.onVDragEnd);
    this.G.removeEventListener?.("touchmove", this.onVDragMove);
    this.G.removeEventListener?.("touchend", this.onVDragEnd);
  }

  onPickTool(toolId: string): void {
    this.resetCopyStates();
    void this.router.navigate(["/dev-tools/db-query", toolId]);
  }

  goDevToolsHome(): void {
    void this.router.navigate(["/dev-tools"]);
  }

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
    this.expandInput = false;
    this.expandOutput = false;
    this.inputWrap = false;
    this.outputWrap = true;
  }

  setOpt(key: keyof DbQueryOptions, value: any): void {
    this.store.setOption(key, value);
    this.refreshAnalysis(this.store.snapshot.input);
    this.onInputChanged();
  }

  onInputChange(value: string): void {
    this.store.setInput(value);
    this.refreshAnalysis(value);
    this.onInputChanged();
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

      const maxBytes = 5 * 1024 * 1024;
      if (file.size > maxBytes) {
        this.store.setResult({
          output: "",
          error: "File is too large for a browser-only import here. Please keep it under 5MB.",
          statusText: "Import blocked.",
        });
        fileInput.value = "";
        return;
      }

      const text = await file.text();
      this.store.setInputAndKeepStatus(text, `Loaded ${file.name} locally.`);
      this.refreshAnalysis(text);
      this.onInputChanged();
      fileInput.value = "";
    } catch {
      this.store.setResult({
        output: "",
        error: "Could not read the selected file.",
        statusText: "Import failed.",
      });
    }
  }

  toggleInputWrap(): void {
    this.inputWrap = !this.inputWrap;
  }

  toggleOutputWrap(): void {
    this.outputWrap = !this.outputWrap;
  }

  toggleExpand(which: "input" | "output"): void {
    if (which === "input") {
      this.expandInput = !this.expandInput;
      if (this.expandInput) this.expandOutput = false;
      return;
    }

    this.expandOutput = !this.expandOutput;
    if (this.expandOutput) this.expandInput = false;
  }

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
      this.store.setResult({
        output: "",
        error: "Worker is not available in this browser context.",
        statusText: "Worker unavailable.",
      });
      return;
    }

    this.clearPending();
    this.store.setBusy(this.isJsonTool ? "Converting JSON locally…" : "Formatting SQL locally…");

    const id = this.G.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
    const timeoutMs = Math.min(45_000, Math.max(15_000, Math.ceil(input.length / 12)));

    const timeoutId = setTimeout(() => {
      this.pending.delete(id);
      this.disposeWorker();
      this.initWorker();

      this.store.setResult({
        output: "",
        error: "Formatting timed out in the browser worker. Try a smaller query or simplify the input first.",
        statusText: "Worker timed out and was restarted.",
      });
      this.onOutputChanged("");
    }, timeoutMs);

    this.pending.set(id, { timeoutId });

    try {
      this.worker.postMessage({
        id,
        code: st.input,
        options: st.options,
      });
    } catch (e: any) {
      clearTimeout(timeoutId);
      this.pending.delete(id);
      this.store.setResult({
        output: "",
        error: `Could not send work to the browser worker: ${String(e?.message ?? e)}`,
        statusText: "Worker dispatch failed.",
      });
      this.onOutputChanged("");
    }
  }

  async copyOutput(): Promise<void> {
    const output = this.store.snapshot.output;
    if (!output) return;

    const ok = await this.copyText(output);
    if (!ok) return;
    this.outputCopied = true;
  }

  async copyLink(): Promise<void> {
    const url = this.buildShareUrl();
    if (!url) return;

    const ok = await this.copyText(url);
    if (!ok) return;
    this.linkCopied = true;
  }

  async downloadOutput(): Promise<void> {
    const st = this.store.snapshot;
    if (!st.output) return;
    await this.saveTextFile(st.output, this.getOutputFileName());
  }

  async downloadInput(): Promise<void> {
    const st = this.store.snapshot;
    if (!st.input) return;
    await this.saveTextFile(st.input, this.getInputFileName());
  }

  countLines(value: string): number {
    if (!value) return 0;
    return value.split(/\r\n|\r|\n/).length;
  }

  formatNumber(value: number): string {
    return new Intl.NumberFormat("en-US").format(value);
  }

  private refreshAnalysis(input: string): void {
    if (this.isJsonTool) {
      this.analysis = null;
      return;
    }

    const trimmed = String(input ?? "").trim();
    this.analysis = trimmed ? this.buildAnalysis(trimmed) : null;
  }

  private buildAnalysis(sql: string): QueryAnalysis {
    const s = String(sql ?? "");
    const lower = s.toLowerCase();

    const tables = new Set<string>();
    const joins = new Set<string>();
    const aliases = new Set<string>();
    const ctes = new Set<string>();
    const warnings: string[] = [];
    const hints: string[] = [];
    const statements = Array.from(
      new Set((lower.match(/\b(select|insert|update|delete|merge|truncate|create|alter|drop|explain)\b/g) ?? []).map((x) => x.toUpperCase())),
    );

    const tableRx =
      /\b(from|join|into|update|merge\s+into|truncate\s+table)\s+([A-Za-z0-9_\.\[\]`"]+)(?:\s+(?:as\s+)?([A-Za-z0-9_\[\]`"]+))?/gi;

    let match: RegExpExecArray | null;
    while ((match = tableRx.exec(s))) {
      const sourceKind = match[1].toLowerCase();
      const table = (match[2] ?? "").trim();
      const alias = (match[3] ?? "").trim();

      if (table) tables.add(table);
      if (sourceKind.includes("join")) joins.add(table);
      if (alias) aliases.add(alias);
    }

    const cteRx = /\bwith\b([\s\S]*?)\bselect\b/i;
    const cteChunk = s.match(cteRx)?.[1] ?? "";
    const cteNameRx = /\b([A-Za-z_][A-Za-z0-9_]*)\s+as\s*\(/gi;
    while ((match = cteNameRx.exec(cteChunk))) {
      ctes.add(match[1]);
    }

    const duplicateAliases = this.findDuplicates(Array.from(aliases));
    const nestedSelectCount = (lower.match(/\(\s*select\b/g) ?? []).length;
    const unionCount = (lower.match(/\bunion\b/g) ?? []).length;
    const joinCount = (lower.match(/\bjoin\b/g) ?? []).length;

    if (/\bselect\s+\*/i.test(s)) {
      warnings.push("SELECT * detected. Safer production queries usually select explicit columns.");
    }

    if ((/\bupdate\b/i.test(s) || /\bdelete\b/i.test(s)) && !/\bwhere\b/i.test(s)) {
      warnings.push("UPDATE/DELETE without WHERE detected.");
    }

    if (/\bcross\s+join\b/i.test(s)) {
      warnings.push("CROSS JOIN detected. Make sure the row explosion is intentional.");
    }

    if (/\bunion\b/i.test(s) && !/\bunion\s+all\b/i.test(s)) {
      hints.push("UNION without ALL may add an expensive distinct step.");
    }

    if (nestedSelectCount > 0) {
      hints.push(`Nested subqueries detected (${nestedSelectCount}).`);
    }

    if (duplicateAliases.length) {
      warnings.push(`Duplicate alias names found: ${duplicateAliases.join(", ")}.`);
    }

    const inListMatches = s.match(/\bin\s*\(([^)]+)\)/gi) ?? [];
    const longInList = inListMatches.some((chunk) => chunk.split(",").length >= 15);
    if (longInList) {
      hints.push("Long IN-list detected. Consider whether a temp table or join would be easier to maintain.");
    }

    if (joinCount >= 4) {
      hints.push(`This query has ${joinCount} joins. Double-check cardinality and readability.`);
    }

    if ((s.match(/;/g) ?? []).length > 1) {
      hints.push("Multiple statements detected in one input block.");
    }

    if (/\border\s+by\s+\d+\b/i.test(s)) {
      hints.push("ORDER BY position detected. Named columns are usually easier to maintain.");
    }

    if (/\bexplain\b/i.test(s)) {
      hints.push("EXPLAIN statement detected. This tool improves SQL readability, not execution-plan semantics.");
    }

    return {
      statements,
      tables: Array.from(tables).filter((t) => !ctes.has(t.replace(/["`\[\]]/g, ""))),
      joins: Array.from(joins),
      aliases: Array.from(aliases),
      ctes: Array.from(ctes),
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
    const seen = new Set<string>();
    const dupes = new Set<string>();

    for (const value of values) {
      const key = value.toLowerCase();
      if (seen.has(key)) dupes.add(value);
      seen.add(key);
    }

    return Array.from(dupes);
  }

  private initWorker(): void {
    this.disposeWorker();
    this.clearPending();

    this.worker = new Worker(new URL("./worker/db-query.worker.ts", import.meta.url), {
      type: "module",
    });

    this.worker.onmessage = (evt: MessageEvent<WorkerResponse>) => {
      const res = evt.data;
      const pend = this.pending.get(res.id);
      if (!pend) return;

      clearTimeout(pend.timeoutId);
      this.pending.delete(res.id);

      if (res.ok) {
        this.store.setResult({
          output: res.code,
          statusText: this.isJsonTool
            ? "JSON converted to formatted SQL locally."
            : "SQL formatted locally in the browser.",
        });
        this.onOutputChanged(res.code ?? "");
        this.analysis = this.buildAnalysis(res.code ?? this.store.snapshot.input);
      } else {
        this.store.setResult({
          output: "",
          error: res.error,
          statusText: "Worker returned an error.",
        });
        this.onOutputChanged("");
        this.refreshAnalysis(this.store.snapshot.input);
      }
    };

    this.worker.onerror = (e) => {
      this.failAllPending(`Worker failed: ${(e as ErrorEvent).message || "unknown error"}`);
    };
  }

  private disposeWorker(): void {
    this.worker?.terminate();
    this.worker = undefined;
  }

  private clearPending(): void {
    for (const [id, p] of this.pending.entries()) {
      clearTimeout(p.timeoutId);
      this.pending.delete(id);
    }
  }

  private failAllPending(error: string): void {
    this.clearPending();
    this.store.setResult({
      output: "",
      error,
      statusText: "Worker crashed and pending work was cleared.",
    });
    this.onOutputChanged("");
  }

  private resetCopyStates(): void {
    this.outputCopied = false;
    this.linkCopied = false;
    this.lastOutput = this.store.snapshot.output ?? "";
    this.lastLink = this.buildShareUrl() ?? "";
  }

  private onOutputChanged(next: string): void {
    if (next !== this.lastOutput) {
      this.outputCopied = false;
      this.lastOutput = next;
    }
  }

  private onInputChanged(): void {
    const nextLink = this.buildShareUrl() ?? "";
    if (nextLink !== this.lastLink) {
      this.linkCopied = false;
      this.lastLink = nextLink;
    }
  }

  private async copyText(text: string): Promise<boolean> {
    try {
      const nav = this.G.navigator;
      if (nav?.clipboard?.writeText) {
        await nav.clipboard.writeText(text);
        return true;
      }
    } catch {}

    try {
      const documentRef = this.G.document;
      if (!documentRef?.createElement) return false;

      const ta = documentRef.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      ta.style.top = "0";
      documentRef.body?.appendChild?.(ta);
      ta.select();
      ta.setSelectionRange?.(0, ta.value.length);

      const ok = documentRef.execCommand?.("copy") ?? false;
      ta.remove?.();
      return !!ok;
    } catch {
      return false;
    }
  }

  private buildShareUrl(): string | null {
    const st = this.store.snapshot;
    if (!st.input) return null;

    try {
      const encoded = this.base64UrlEncodeUtf8(st.input);
      const tree = this.router.createUrlTree(["/dev-tools/db-query", st.activeTool.id], {
        queryParams: { i: encoded },
      });

      const path = this.router.serializeUrl(tree);
      const loc = this.G.location;
      const origin =
        loc?.origin && loc.origin !== "null"
          ? loc.origin
          : `${loc?.protocol ?? "https:"}//${loc?.host ?? "localhost"}`;

      return `${origin}${path}`;
    } catch {
      return null;
    }
  }

  private decodeSharedInput(encoded: string | null): string | null {
    if (!encoded) return null;

    try {
      const padded = encoded.replace(/-/g, "+").replace(/_/g, "/");
      const normalized = padded + "=".repeat((4 - (padded.length % 4 || 4)) % 4);
      const binary = atob(normalized);
      const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
      return new TextDecoder().decode(bytes);
    } catch {
      return null;
    }
  }

  private base64UrlEncodeUtf8(input: string): string {
    const bytes = new TextEncoder().encode(input);
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }

  private getOutputFileName(): string {
    const toolId = this.store.snapshot.activeTool.id;
    return `smartutilities-${toolId}-output.sql`;
  }

  private getInputFileName(): string {
    const st = this.store.snapshot;
    const ext = st.activeTool.language === "json" ? "json" : "sql";
    return `smartutilities-${st.activeTool.id}-input.${ext}`;
  }

  private async saveTextFile(content: string, fileName: string): Promise<void> {
    try {
      const picker = this.G.showSaveFilePicker;
      if (picker) {
        const handle = await picker({
          suggestedName: fileName,
          types: [
            {
              description: "Text",
              accept: {
                "text/plain": [".txt", ".sql", ".json"],
              },
            },
          ],
        });
        const writable = await handle.createWritable();
        await writable.write(content);
        await writable.close();
        return;
      }
    } catch {}

    const BlobCtor = this.G.Blob;
    const URLCtor = this.G.URL;
    const documentRef = this.G.document;

    if (!BlobCtor || !URLCtor || !documentRef?.createElement) return;

    const blob = new BlobCtor([content], { type: "text/plain;charset=utf-8" });
    const url = URLCtor.createObjectURL(blob);

    try {
      const a = documentRef.createElement("a");
      a.href = url;
      a.download = fileName;
      a.rel = "noopener";
      a.style.display = "none";
      documentRef.body?.appendChild?.(a);
      a.click();
      a.remove?.();
    } finally {
      URLCtor.revokeObjectURL(url);
    }
  }

  uiIcon(
  kind:
    | "copy"
    | "link"
    | "check"
    | "db"
    | "download"
    | "expand"
    | "play"
    | "upload"
    | "wrap"
    | "reset"
    | "spark"
    | "local"
    | "keyboard",
): SafeHtml {
  const wrap = (inner: string) => `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"
         fill="none" stroke="currentColor" stroke-width="2"
         stroke-linecap="round" stroke-linejoin="round">
      ${inner}
    </svg>
  `;

  let svg = "";

  switch (kind) {
    case "db":
      svg = wrap(`<ellipse cx="12" cy="5" rx="8" ry="3"></ellipse><path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5"></path><path d="M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"></path>`);
      break;

    case "copy":
      svg = wrap(`<rect x="9" y="9" width="11" height="11" rx="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>`);
      break;

    case "check":
      svg = wrap(`<path d="M20 6 9 17l-5-5"></path>`);
      break;

    case "download":
      svg = wrap(`<path d="M12 3v10"></path><path d="m7 10 5 5 5-5"></path><path d="M5 21h14"></path>`);
      break;

    case "expand":
      svg = wrap(`<path d="M8 3H3v5"></path><path d="M3 3l7 7"></path><path d="M16 21h5v-5"></path><path d="M21 21l-7-7"></path>`);
      break;

    case "link":
      svg = wrap(`<path d="M10 14a5 5 0 0 0 7.07 0l3.54-3.54a5 5 0 0 0-7.07-7.07l-1.41 1.41"></path><path d="M14 10a5 5 0 0 0-7.07 0l-3.54 3.54a5 5 0 1 0 7.07 7.07l1.41-1.41"></path>`);
      break;

    case "upload":
      svg = wrap(`<path d="M12 21V9"></path><path d="m7 14 5-5 5 5"></path><path d="M5 3h14"></path>`);
      break;

    case "wrap":
      svg = wrap(`<path d="M4 7h12a3 3 0 1 1 0 6H11"></path><path d="m11 13 2-2-2-2"></path><path d="M4 17h6"></path>`);
      break;

    case "play":
      svg = wrap(`<path d="m8 5 12 7-12 7V5z"></path>`);
      break;

    case "reset":
      svg = wrap(`<path d="M3 12a9 9 0 1 0 3-6.7"></path><path d="M3 3v6h6"></path>`);
      break;

    case "spark":
      svg = wrap(`<path d="M12 3l1.8 4.8L18 9.6l-4.2 1.8L12 16l-1.8-4.6L6 9.6l4.2-1.8L12 3z"></path>`);
      break;

    case "local":
      svg = wrap(`<path d="M4 7h16v10H4z"></path><path d="M8 21h8"></path><path d="M12 17v4"></path>`);
      break;

    case "keyboard":
      svg = wrap(`<rect x="3" y="6" width="18" height="12" rx="2"></rect><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h6M16 14h.01"></path>`);
      break;

    default:
      svg = wrap(`<circle cx="12" cy="12" r="8"></circle>`);
      break;
  }

  return this.sanitizer.bypassSecurityTrustHtml(svg);
}
  private applySeo(): void {
    // Keep your existing SeoService / JSON-LD implementation here.
    // I left this isolated on purpose because your uploaded file already marked SEO as an area to preserve.
    void this.seo;
  }
}