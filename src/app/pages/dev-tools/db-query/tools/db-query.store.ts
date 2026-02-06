import { Injectable } from "@angular/core";
import { BehaviorSubject } from "rxjs";
import { DB_QUERY_TOOLS } from "../tools/tool-registry";
import type { DbQueryOptions, DbTool, SqlDialect } from "../types";

type State = {
  tools: DbTool[];
  activeTool: DbTool;
  input: string;
  output: string;
  busy: boolean;
  error?: string;
  options: DbQueryOptions;
};

function initialState(): State {
  const activeTool = DB_QUERY_TOOLS[0];

  return {
    tools: DB_QUERY_TOOLS,
    activeTool,
    input: activeTool.defaultInput,
    output: "",
    busy: false,
    error: undefined,
    options: {
      mode: activeTool.mode,
      language: activeTool.language,
      sqlDialect: "postgresql",
      tableName: "my_table",
      schemaName: "public",

      // defaults for advanced formatting UI
      keywordCase: "uppercase",
      tableNameCase: "unchanged",
      columnNameCase: "unchanged",
      functionCase: "unchanged",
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
    },
  };
}

@Injectable()
export class DbQueryStore {
  private readonly _state = new BehaviorSubject<State>(initialState());
  readonly state$ = this._state.asObservable();

  get snapshot(): State {
    return this._state.value;
  }

  setActiveTool(toolId: string): void {
    const st = this.snapshot;
    const tool = st.tools.find((t) => t.id === toolId);
    if (!tool) return;

    // set dialect defaults by tool id
    let sqlDialect: SqlDialect = st.options.sqlDialect ?? "postgresql";
    if (tool.id === "postgresql-formatter") sqlDialect = "postgresql";
    if (tool.id === "sqlserver-formatter") sqlDialect = "sqlserver";

    this._state.next({
      ...st,
      activeTool: tool,
      input: tool.defaultInput,
      output: "",
      error: undefined,
      options: {
        ...st.options,
        mode: tool.mode,
        language: tool.language,
        sqlDialect,
      },
    });
  }

  setInput(input: string): void {
    const st = this.snapshot;
    this._state.next({ ...st, input });
  }

  setSqlDialect(d: SqlDialect): void {
    const st = this.snapshot;
    this._state.next({ ...st, options: { ...st.options, sqlDialect: d } });
  }

  setTableName(v: string): void {
    const st = this.snapshot;
    this._state.next({ ...st, options: { ...st.options, tableName: v } });
  }

  setSchemaName(v: string): void {
    const st = this.snapshot;
    this._state.next({ ...st, options: { ...st.options, schemaName: v } });
  }

  /** ✅ generic setter used by setOpt() from component + template */
  setOption<K extends keyof DbQueryOptions>(key: K, value: DbQueryOptions[K]): void {
    const st = this.snapshot;
    this._state.next({
      ...st,
      options: {
        ...st.options,
        [key]: value,
      },
    });
  }

  setBusy(busy: boolean): void {
    const st = this.snapshot;
    this._state.next({ ...st, busy, error: undefined });
  }

  setResult(out: { output: string; error?: string }): void {
    const st = this.snapshot;
    this._state.next({ ...st, output: out.output, error: out.error, busy: false });
  }
}
