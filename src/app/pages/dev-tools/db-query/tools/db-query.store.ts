import { Injectable } from "@angular/core";
import { BehaviorSubject } from "rxjs";
import { DB_QUERY_TOOLS } from "../tools/tool-registry";
import type {
  DbQueryOptions,
  DbTool,
  PlaygroundHistoryEntry,
  PlaygroundResultSet,
  PlaygroundSchema,
  SqlDialect,
} from "../types";

type RunState = "idle" | "busy" | "success" | "error";

type State = {
  tools: DbTool[];
  activeTool: DbTool;
  input: string;
  output: string;
  busy: boolean;
  error?: string;
  runState: RunState;
  statusText: string;
  options: DbQueryOptions;

  // Playground-specific
  pgResults: PlaygroundResultSet[];
  pgSchema: PlaygroundSchema;
  pgExecTimeMs: number;
  pgHistory: PlaygroundHistoryEntry[];
};

const HISTORY_KEY = "su_dbquery_history_v1";
const MAX_HISTORY = 50;

function loadHistory(): PlaygroundHistoryEntry[] {
  try {
    const raw = sessionStorage.getItem(HISTORY_KEY);
    return raw ? (JSON.parse(raw) as PlaygroundHistoryEntry[]) : [];
  } catch {
    return [];
  }
}

function saveHistory(history: PlaygroundHistoryEntry[]): void {
  try {
    sessionStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, MAX_HISTORY)));
  } catch { /* ignore */ }
}

function buildDefaultOptions(tool: DbTool): DbQueryOptions {
  let sqlDialect: SqlDialect = "postgresql";
  if (tool.id === "sqlserver-formatter") sqlDialect = "sqlserver";
  else if (tool.id === "postgresql-formatter" || tool.id === "sql-explain-helper") sqlDialect = "postgresql";
  else if (tool.id === "json-to-sql") sqlDialect = "postgresql";

  return {
    mode: tool.mode,
    language: tool.language,
    sqlDialect,
    tableName: "my_table",
    schemaName: tool.id === "json-to-sql" ? "public" : "",

    keywordCase: "uppercase",
    tableNameCase: "unchanged",
    columnNameCase: "unchanged",
    functionCase: "uppercase",
    datatypeCase: "uppercase",
    variableCase: "unchanged",
    aliasCase: "unchanged",
    quotedIdentifierCase: "unchanged",
    otherIdentifierCase: "unchanged",

    linebreakWithComma: "after",
    listAndParamsStyle: "stacked",
    stackedAlign: "left",

    andOrUnderWhere: false,
    removeLinebreakBeforeBeautify: false,
  };
}

function initialState(): State {
  const activeTool = DB_QUERY_TOOLS[0];
  return {
    tools: DB_QUERY_TOOLS,
    activeTool,
    input: activeTool.defaultInput,
    output: "",
    busy: false,
    error: undefined,
    runState: "idle",
    statusText: "Ready — all processing runs locally in your browser.",
    options: buildDefaultOptions(activeTool),
    pgResults: [],
    pgSchema: { tables: [] },
    pgExecTimeMs: 0,
    pgHistory: loadHistory(),
  };
}

@Injectable()
export class DbQueryStore {
  private readonly _state = new BehaviorSubject<State>(initialState());
  readonly state$ = this._state.asObservable();

  get snapshot(): State { return this._state.value; }

  // ── Tool switching ───────────────────────────────────────────────────────

  setActiveTool(toolId: string): void {
    const st = this.snapshot;
    const tool = st.tools.find(t => t.id === toolId);
    if (!tool) return;

    this._state.next({
      ...st,
      activeTool: tool,
      input: tool.defaultInput,
      output: "",
      error: undefined,
      busy: false,
      runState: "idle",
      statusText: `${tool.title} ready.`,
      options: buildDefaultOptions(tool),
      pgResults: [],
      pgExecTimeMs: 0,
    });
  }

  resetOptionsForActiveTool(): void {
    const st = this.snapshot;
    this._state.next({
      ...st,
      options: buildDefaultOptions(st.activeTool),
      runState: "idle",
      error: undefined,
      statusText: "Formatting options reset to smart defaults.",
    });
  }

  restoreSampleForActiveTool(): void {
    const st = this.snapshot;
    this._state.next({
      ...st,
      input: st.activeTool.defaultInput,
      output: "",
      error: undefined,
      runState: "idle",
      statusText: "Sample loaded.",
      pgResults: [],
      pgExecTimeMs: 0,
    });
  }

  setInput(input: string): void {
    const st = this.snapshot;
    this._state.next({
      ...st,
      input,
      error: undefined,
      runState: st.runState === "error" ? "idle" : st.runState,
    });
  }

  setInputAndKeepStatus(input: string, statusText: string): void {
    const st = this.snapshot;
    this._state.next({ ...st, input, statusText, error: undefined, runState: "idle" });
  }

  setSqlDialect(d: SqlDialect): void {
    const st = this.snapshot;
    this._state.next({ ...st, options: { ...st.options, sqlDialect: d } });
  }

  setOption<K extends keyof DbQueryOptions>(key: K, value: DbQueryOptions[K]): void {
    const st = this.snapshot;
    this._state.next({ ...st, options: { ...st.options, [key]: value } });
  }

  setBusy(statusText = "Processing…"): void {
    const st = this.snapshot;
    this._state.next({ ...st, busy: true, error: undefined, runState: "busy", statusText });
  }

  setResult(out: { output: string; error?: string; statusText?: string }): void {
    const st = this.snapshot;
    const hasError = !!out.error;
    this._state.next({
      ...st,
      output: out.output,
      error: out.error,
      busy: false,
      runState: hasError ? "error" : "success",
      statusText: out.statusText ?? (hasError ? "Something needs attention." : "Done. Output generated locally."),
    });
  }

  // ── Playground ───────────────────────────────────────────────────────────

  setPlaygroundResult(
    results: PlaygroundResultSet[],
    schema: PlaygroundSchema,
    execTimeMs: number,
    error?: string,
  ): void {
    const st = this.snapshot;
    this._state.next({
      ...st,
      busy: false,
      runState: error ? "error" : "success",
      error,
      statusText: error
        ? error
        : `Done in ${execTimeMs}ms · ${results.reduce((n, r) => n + r.rowCount, 0)} rows`,
      pgResults: results,
      pgSchema: schema,
      pgExecTimeMs: execTimeMs,
    });
  }

  setPlaygroundSchema(schema: PlaygroundSchema): void {
    const st = this.snapshot;
    this._state.next({ ...st, pgSchema: schema });
  }

  pushHistory(entry: PlaygroundHistoryEntry): void {
    const st = this.snapshot;
    const existing = st.pgHistory.filter(h => h.sql.trim() !== entry.sql.trim());
    const next = [entry, ...existing].slice(0, MAX_HISTORY);
    saveHistory(next);
    this._state.next({ ...st, pgHistory: next });
  }

  clearHistory(): void {
    const st = this.snapshot;
    saveHistory([]);
    this._state.next({ ...st, pgHistory: [] });
  }
}
