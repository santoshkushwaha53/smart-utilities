import { AsyncPipe, NgFor, NgIf } from "@angular/common";
import {
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  ViewChild,
  ViewEncapsulation,
  inject
} from "@angular/core";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { Subscription } from "rxjs";
import { DomSanitizer, SafeHtml } from "@angular/platform-browser";

import { SeoService } from "../shared/seo/seo.service";
import { DbQueryStore } from "./tools/db-query.store";
import { CodeEditorComponent } from "../../../shared/code-editor/code-editor.component";
import type { DbQueryOptions, SqlDialect } from "./types";
import { TrustHeroService } from "../../../shared/trust-hero/trust-hero.service";
import { effect } from "@angular/core";

type WorkerResponse =
  | { id: string; ok: true; code: string }
  | { id: string; ok: false; error: string };

@Component({
  selector: "app-db-query-page",
  standalone: true,
  imports: [NgFor, NgIf, AsyncPipe, RouterLink, CodeEditorComponent],
  providers: [DbQueryStore],
  templateUrl: "./db-query.page.html",
  styleUrl: "./db-query.page.scss",
  encapsulation: ViewEncapsulation.None
})
export class DbQueryPage implements OnInit, OnDestroy {
  private readonly store = inject(DbQueryStore);
  private readonly seo = inject(SeoService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly sanitizer = inject(DomSanitizer);

  readonly state$ = this.store.state$;

  analysis: { tables: string[]; joins: string[]; aliases: string[]; warnings: string[] } | null = null;

  /** ✅ Global safe ref */
  private readonly G: any = globalThis as any;
// Update financeSlugs
private trustHero = inject(TrustHeroService);
  // Wrap toggles
  inputWrap = false;
  outputWrap = true;

  // Copy states
  outputCopied = false;
  linkCopied = false;

  // Expand states
  expandInput = false;
  expandOutput = false;

  private lastOutput = "";
  private lastLink = "";

  // Worker
  private worker?: Worker;
  private sub?: Subscription;
  private readonly pending = new Map<string, { timeoutId: ReturnType<typeof setTimeout> }>();

  // =========================
  // Split resize
  // =========================
  @ViewChild("editorsWrap", { static: false }) editorsWrap?: ElementRef<HTMLElement>;
  splitTopPct = 58;

  private vDragging = false;
  private vStartY = 0;
  private vStartTop = 58;

  startVDrag(ev: any): void {
    if (this.expandInput || this.expandOutput) return;

    this.vDragging = true;
    const pt = ev?.touches?.[0] ?? ev;
    this.vStartY = Number(pt?.clientY ?? 0);
    this.vStartTop = this.splitTopPct;

    this.G.addEventListener?.("mousemove", this.onVDragMove, { passive: false });
    this.G.addEventListener?.("mouseup", this.onVDragEnd, { passive: true });
    this.G.addEventListener?.("touchmove", this.onVDragMove, { passive: false });
    this.G.addEventListener?.("touchend", this.onVDragEnd, { passive: true });
  }

  private onVDragMove = (ev: any): void => {
    if (!this.vDragging) return;
    ev?.preventDefault?.();

    const pt = ev?.touches?.[0] ?? ev;
    const y = Number(pt?.clientY ?? 0);
    const dy = y - this.vStartY;

    // Use actual wrapper height so dragging works even inside a page container
    const h = this.editorsWrap?.nativeElement?.getBoundingClientRect?.().height ?? 650;

    const deltaPct = (dy / h) * 100;
    let next = this.vStartTop + deltaPct;

    // clamp
    next = Math.max(20, Math.min(82, next));
    this.splitTopPct = next;
  };

  private onVDragEnd = (): void => {
    if (!this.vDragging) return;
    this.vDragging = false;

    this.G.removeEventListener?.("mousemove", this.onVDragMove);
    this.G.removeEventListener?.("mouseup", this.onVDragEnd);
    this.G.removeEventListener?.("touchmove", this.onVDragMove);
    this.G.removeEventListener?.("touchend", this.onVDragEnd);
  };

  // =========================
  // Options setter used by template
  // =========================
  setOpt(key: keyof DbQueryOptions, value: any): void {
    this.store.setOption(key, value);
    this.onInputChanged();
  }

  toggleInputWrap(): void {
    this.inputWrap = !this.inputWrap;
  }

  toggleOutputWrap(): void {
    this.outputWrap = !this.outputWrap;
  }

  // =========================
  // Lifecycle
  // =========================
  ngOnInit(): void {
    this.initWorker();

    this.sub = this.route.paramMap.subscribe((pm) => {
      const toolId = pm.get("toolId");
      if (toolId) this.store.setActiveTool(toolId);

      this.outputCopied = false;
      this.linkCopied = false;
      this.expandInput = false;
      this.expandOutput = false;
      this.analysis = null;

      this.resetCopyStates();
      this.applySeo();
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
    this.disposeWorker();
    this.clearPending();
   
  }

  // =========================
  // Worker
  // =========================
  private initWorker(): void {
    this.disposeWorker();
    this.clearPending();

    this.worker = new Worker(new URL("./worker/db-query.worker.ts", import.meta.url), { type: "module" });

    this.worker.onmessage = (evt: MessageEvent<WorkerResponse>) => {
      const res = evt.data;
      const pend = this.pending.get(res.id);
      if (!pend) return;

      clearTimeout(pend.timeoutId);
      this.pending.delete(res.id);

      this.store.setBusy(false);

      if (res.ok) {
        this.store.setResult({ output: res.code });
        this.onOutputChanged(res.code ?? "");

        // ✅ FIX: st was undefined before
        const stNow = this.store.snapshot;
        this.analysis = this.analyzeSql(stNow.input ?? "");
      } else {
        this.store.setResult({ output: "", error: res.error });
        this.onOutputChanged("");
        this.analysis = null;
      }
    };

    this.worker.onerror = (e) => {
      this.failAllPending(`Worker failed: ${(e as ErrorEvent).message || "unknown error"}`);
    };
  }

  private disposeWorker(): void {
    if (this.worker) this.worker.terminate();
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
    this.store.setBusy(false);
    this.store.setResult({ output: "", error });
    this.onOutputChanged("");
  }

  // =========================
  // SQL Analysis (best-effort)
  // =========================
  private analyzeSql(sql: string) {
    const s = String(sql || "");
    const low = s.toLowerCase();

    const tables = new Set<string>();
    const joins = new Set<string>();
    const aliases = new Set<string>();
    const warnings: string[] = [];

    const rx = /\b(from|join)\s+([a-zA-Z0-9_\.\[\]"]+)(?:\s+(as\s+)?([a-zA-Z0-9_\[\]"]+))?/gi;
    let m: RegExpExecArray | null;
    while ((m = rx.exec(s))) {
      const kind = (m[1] || "").toLowerCase();
      const tbl = (m[2] || "").trim();
      const al = (m[4] || "").trim();
      if (tbl) tables.add(tbl);
      if (kind === "join" && tbl) joins.add(tbl);
      if (al) aliases.add(al);
    }

    if (/\bselect\s+\*\b/i.test(s)) warnings.push("Avoid SELECT * in production queries (performance + unexpected columns).");
    if (!/\bwhere\b/i.test(s) && /\bdelete\b|\bupdate\b/i.test(s)) warnings.push("UPDATE/DELETE without WHERE detected — risky.");
    if (low.includes("cross join")) warnings.push("CROSS JOIN found — ensure it’s intended (can explode row counts).");

    return {
      tables: Array.from(tables),
      joins: Array.from(joins),
      aliases: Array.from(aliases),
      warnings,
    };
  }

  // =========================
  // Navigation
  // =========================
  onPickTool(toolId: string): void {
    this.resetCopyStates();
    void this.router.navigate(["/dev-tools/db-query", toolId]);
  }

  goDevToolsHome(): void {
    void this.router.navigate(["/dev-tools"]);
  }

  // =========================
  // Input changes
  // =========================
  onInputChange(v: string): void {
    this.store.setInput(v);
    this.onInputChanged();
  }

  onDialectChange(v: string): void {
    if (v === "mysql" || v === "postgresql" || v === "sqlserver") this.store.setSqlDialect(v as SqlDialect);
    this.onInputChanged();
  }

  onTableNameChange(v: string): void {
    this.store.setTableName(v);
    this.onInputChanged();
  }

  onSchemaNameChange(v: string): void {
    this.store.setSchemaName(v);
    this.onInputChanged();
  }

  async onPickFile(fileInput: any): Promise<void> {
    try {
      const file = fileInput?.files?.[0];
      if (!file) return;

      const maxBytes = 2 * 1024 * 1024; // 2MB
      if (file.size > maxBytes) {
        this.store.setResult({ output: "", error: "File too large (max 2MB)." });
        return;
      }

      const text = await file.text();
      this.store.setInput(text);
      this.onInputChanged();

      fileInput.value = "";
    } catch {
      this.store.setResult({ output: "", error: "Could not read file." });
    }
  }

  // =========================
  // Run
  // =========================
  run(): void {
    const st = this.store.snapshot;

    if (!this.worker) this.initWorker();
    if (!this.worker) {
      this.store.setResult({ output: "", error: "Worker not available." });
      return;
    }

    this.store.setBusy(true);

    const id = this.G.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;

    const timeoutId = setTimeout(() => {
      this.pending.delete(id);
      this.store.setBusy(false);
      this.store.setResult({ output: "", error: "Timed out waiting for worker." });
      this.onOutputChanged("");
    }, 15000);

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
      this.store.setBusy(false);
      this.store.setResult({ output: "", error: `postMessage failed: ${String(e?.message ?? e)}` });
      this.onOutputChanged("");
    }
  }

  // =========================
  // Expand / Collapse
  // =========================
  toggleExpand(which: "input" | "output"): void {
    if (which === "input") {
      this.expandInput = !this.expandInput;
      if (this.expandInput) this.expandOutput = false;
    } else {
      this.expandOutput = !this.expandOutput;
      if (this.expandOutput) this.expandInput = false;
    }
  }

  // =========================
  // Clipboard helpers
  // =========================
  private async copyText(text: string): Promise<boolean> {
    try {
      const nav = this.G.navigator;
      const clip = nav?.clipboard;
      if (clip?.writeText) {
        await clip.writeText(text);
        return true;
      }
    } catch {}

    try {
      // ✅ FIX: no "doc" redeclare issue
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

  async copyOutput(): Promise<void> {
    const st = this.store.snapshot;
    if (!st.output) return;

    const ok = await this.copyText(st.output);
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

  private base64UrlEncodeUtf8(input: string): string {
    const bytes = new TextEncoder().encode(input);
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    const b64 = btoa(bin);
    return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }

  private buildShareUrl(): string | null {
    const st = this.store.snapshot;
    if (!st.input) return null;

    try {
      const encoded = this.base64UrlEncodeUtf8(st.input);
      const toolId = st.activeTool?.id ?? "sql-formatter";

      const tree = this.router.createUrlTree(["/dev-tools/db-query", toolId], {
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

  // =========================
  // Download
  // =========================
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

  private getOutputFileName(): string {
    const toolId = this.store.snapshot.activeTool?.id ?? "output";
    const ext = toolId === "json-to-sql" ? "sql" : "sql";
    return `smartutilities-${toolId}-output.${ext}`;
  }

  private getInputFileName(): string {
    const st = this.store.snapshot;
    const toolId = st.activeTool?.id ?? "input";
    const ext = st.activeTool?.language === "json" ? "json" : "sql";
    return `smartutilities-${toolId}-input.${ext}`;
  }

  private async saveTextFile(content: string, fileName: string): Promise<void> {
    try {
      const picker = this.G.showSaveFilePicker;
      if (picker) {
        const handle = await picker({
          suggestedName: fileName,
          types: [{ description: "Text", accept: { "text/plain": [".txt", ".sql", ".json"] } }],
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

  // =========================
  // Reset copy states
  // =========================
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

  // =========================
  // Icons
  // =========================
  uiIcon(kind: "copy" | "link" | "check" | "db" | "download" | "expand" | "play" | "upload" | "wrap"): SafeHtml {
    const wrap = (inner: string) => `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"
           fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
        ${inner}
      </svg>
    `;

    const svg =
      kind === "db"
        ? wrap(`<path stroke-width="2" d="M12 2c4 0 8 1 8 3s-4 3-8 3-8-1-8-3 4-3 8-3z"/><path stroke-width="2" d="M4 5v6c0 2 4 3 8 3s8-1 8-3V5"/>`)
        : kind === "copy"
        ? wrap(`<path stroke-width="2" d="M9 9h10v10H9z"/><path stroke-width="2" d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>`)
        : kind === "check"
        ? wrap(`<path stroke-width="2" d="M20 6L9 17l-5-5"/>`)
        : kind === "download"
        ? wrap(`<path stroke-width="2" d="M12 3v10"/><path stroke-width="2" d="M7 10l5 5 5-5"/><path stroke-width="2" d="M5 21h14"/>`)
        : kind === "expand"
        ? wrap(`<path stroke-width="2" d="M8 3H3v5"/><path stroke-width="2" d="M3 3l7 7"/><path stroke-width="2" d="M16 21h5v-5"/><path stroke-width="2" d="M21 21l-7-7"/>`)
        : kind === "link"
        ? wrap(`<path stroke-width="2" d="M10 14a5 5 0 0 0 7.07 0l3.54-3.54a5 5 0 0 0-7.07-7.07l-1.41 1.41"/><path stroke-width="2" d="M14 10a5 5 0 0 0-7.07 0l-3.54 3.54a5 5 0 0 0 7.07 7.07l1.41-1.41"/>`)
        : kind === "upload"
        ? wrap(`<path stroke-width="2" d="M12 21V11"/><path stroke-width="2" d="M16 15l-4-4-4 4"/><path stroke-width="2" d="M5 4h14a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z"/>`)
        : kind === "wrap"
        ? wrap(`<path stroke-width="2" d="M4 7h12a3 3 0 1 1 0 6H11"/><path stroke-width="2" d="M11 13l2-2-2-2"/><path stroke-width="2" d="M4 17h6"/>`)
        : kind === "play"
        ? wrap(`<path stroke-width="2" d="M8 5l12 7-12 7z"/>`)
        : wrap(`<path stroke-width="2" d="M12 2v14"/><path stroke-width="2" d="M7 7h10"/>`);

    return this.sanitizer.bypassSecurityTrustHtml(svg);
  }

  // =========================
  // SEO (keep your existing logic)
  // =========================
  private applySeo(): void {
    // keep your existing applySeo() content as-is
    // (your long JSON-LD block is fine)
    // Just call it here so it stays working.
    // If you want, paste your SeoService file and I’ll tighten it further.
  }
  get activeToolDetails(): {
  heading: string;
  intro: string;
  features: string[];
  useCases: string[];
} {
  const toolId = this.store.snapshot.activeTool?.id ?? "sql-beautifier";

  switch (toolId) {
    case "postgresql-formatter":
      return {
        heading: "What can the PostgreSQL Query Formatter do?",
        intro:
          "This utility formats PostgreSQL queries into a cleaner, easier-to-read structure. It helps developers and analysts review PostgreSQL statements faster by improving spacing, indentation, clause layout, and overall readability.",
        features: [
          "Formats PostgreSQL SELECT, JOIN, WHERE, GROUP BY, ORDER BY and nested queries",
          "Makes interval-based, date-based, and reporting queries easier to scan",
          "Improves readability for team reviews, debugging, and documentation",
          "Useful for pasted SQL from logs, tickets, or backend code"
        ],
        useCases: [
          "Clean up PostgreSQL reports and dashboard queries",
          "Review complex filters and join logic more easily",
          "Prepare readable SQL before code review or handover"
        ]
      };

    case "sqlserver-formatter":
      return {
        heading: "What can the SQL Server Query Formatter do?",
        intro:
          "This tool formats Microsoft SQL Server and T-SQL queries into a clean, work-ready layout. It is especially useful for improving the readability of stored procedure logic, SELECT statements, joins, conditions, and maintenance scripts.",
        features: [
          "Formats T-SQL queries with better line breaks and indentation",
          "Helps make TOP, JOIN, WHERE, CASE, and ORDER BY logic easier to read",
          "Useful for stored procedures, scripts, and support investigation queries",
          "Reduces visual clutter in long SQL Server statements"
        ],
        useCases: [
          "Review T-SQL during debugging and issue fixes",
          "Prepare readable SQL Server scripts for documentation",
          "Improve maintainability of support and production queries"
        ]
      };

    case "sql-explain-helper":
      return {
        heading: "What can the SQL EXPLAIN Helper do?",
        intro:
          "This helper makes EXPLAIN and EXPLAIN ANALYZE queries easier to read by formatting the SQL clearly before performance review. It helps you inspect joins, filters, and ordering logic before diving into execution-plan details.",
        features: [
          "Cleans up EXPLAIN and EXPLAIN ANALYZE query text",
          "Improves readability of performance-analysis SQL",
          "Makes joins, sort logic, and filter conditions easier to inspect",
          "Helps identify query structure before deeper tuning work"
        ],
        useCases: [
          "Read and review performance-focused SQL more clearly",
          "Prepare queries before execution plan analysis",
          "Inspect heavy joins and filtering conditions"
        ]
      };

    case "json-to-sql":
      return {
        heading: "What can the JSON → SQL Converter do?",
        intro:
          "This utility converts JSON array data into SQL INSERT statements. It is helpful for creating test data, preparing sample records, generating seed scripts, and quickly moving simple structured data into SQL format.",
        features: [
          "Converts JSON array rows into SQL INSERT statements",
          "Supports optional schema and table name values",
          "Useful for test data, proof-of-concept work, and quick setup scripts",
          "Helps reduce manual INSERT writing for structured JSON"
        ],
        useCases: [
          "Generate test data inserts from JSON samples",
          "Create quick seed scripts for development",
          "Transform simple exported JSON into SQL-ready data"
        ]
      };

    case "sql-beautifier":
    default:
      return {
        heading: "What can the SQL Beautifier do?",
        intro:
          "The SQL Beautifier formats messy SQL into a cleaner and more readable structure. It improves indentation, line breaks, spacing, and clause layout so queries are easier to understand, debug, review, and share with teammates.",
        features: [
          "Beautifies SELECT, FROM, JOIN, WHERE, GROUP BY, HAVING, and ORDER BY clauses",
          "Makes nested queries and long conditions easier to read",
          "Useful for debugging, review, handover, and documentation",
          "Helps turn compact or poorly formatted SQL into work-ready output"
        ],
        useCases: [
          "Clean up pasted SQL from tickets or logs",
          "Review query logic before testing or optimization",
          "Prepare readable SQL for team discussion"
        ]
      };
  }
}

get activeFaqs(): Array<{ q: string; a: string }> {
  const toolId = this.store.snapshot.activeTool?.id ?? "sql-beautifier";

  const common = [
    {
      q: "Is my SQL or JSON uploaded to a server?",
      a: "No. This page works locally in your browser, so your SQL and JSON are processed client-side."
    },
    {
      q: "Can I save the input or output?",
      a: "Yes. You can use the Save buttons to download the current input or generated output."
    },
    {
      q: "Can I share the same input with someone else?",
      a: "Yes. The Link button creates a shareable URL that includes the current input."
    }
  ];

  switch (toolId) {
    case "postgresql-formatter":
      return [
        {
          q: "What does the PostgreSQL Query Formatter do?",
          a: "It formats PostgreSQL SQL into a cleaner and more readable layout, helping you review query logic faster."
        },
        {
          q: "Is it useful for long PostgreSQL queries?",
          a: "Yes. It helps especially with larger queries containing joins, filters, intervals, sorting, and nested logic."
        },
        {
          q: "Who is this useful for?",
          a: "It is useful for backend developers, analysts, DB users, support teams, and learners working with PostgreSQL."
        },
        ...common
      ];

    case "sqlserver-formatter":
      return [
        {
          q: "What does the SQL Server Query Formatter do?",
          a: "It formats SQL Server and T-SQL queries into a cleaner structure for easier reading and maintenance."
        },
        {
          q: "Can it help with stored procedure readability?",
          a: "Yes. It is useful for reviewing procedure queries, joins, filters, conditions, and support scripts."
        },
        {
          q: "Who is this useful for?",
          a: "It is useful for SQL developers, support engineers, DB teams, and anyone maintaining SQL Server scripts."
        },
        ...common
      ];

    case "sql-explain-helper":
      return [
        {
          q: "What does the SQL EXPLAIN Helper do?",
          a: "It formats EXPLAIN-style SQL into a clearer layout so joins, filters, and query structure are easier to inspect."
        },
        {
          q: "Does it replace a database execution plan?",
          a: "No. It improves the readability of the SQL text before or during performance review, but it does not replace the actual execution plan."
        },
        {
          q: "Who is this useful for?",
          a: "It is useful for developers, DBAs, and analysts investigating query performance."
        },
        ...common
      ];

    case "json-to-sql":
      return [
        {
          q: "What does the JSON → SQL Converter do?",
          a: "It converts JSON array data into SQL INSERT statements for quick setup, testing, and data seeding."
        },
        {
          q: "Can I set a schema and table name?",
          a: "Yes. You can provide optional schema and table values from the settings panel."
        },
        {
          q: "Who is this useful for?",
          a: "It is useful for developers, testers, learners, and support teams who need sample SQL inserts from structured JSON."
        },
        ...common
      ];

    case "sql-beautifier":
    default:
      return [
        {
          q: "What does the SQL Beautifier do?",
          a: "It reformats messy SQL into a cleaner, more readable structure with improved indentation and clause layout."
        },
        {
          q: "When is it most useful?",
          a: "It is useful when SQL is pasted from logs, old scripts, tickets, or compressed code blocks that are hard to read."
        },
        {
          q: "Who is this useful for?",
          a: "It is useful for developers, analysts, DB users, testers, and support engineers working with SQL regularly."
        },
        ...common
      ];
  }
}
}
