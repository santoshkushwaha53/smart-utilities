export type SqlDialect = "postgresql" | "mysql" | "sqlserver";

export type DbToolLanguage = "sql" | "json";
export type DbToolMode = "format" | "convert" | "minify" | "playground";

export type DbTool = {
  id: string;
  title: string;
  description: string;
  keywords: string[];
  language: DbToolLanguage;
  mode: DbToolMode;
  defaultInput: string;
};

/** Formatting option enums */
export type CaseOpt = "uppercase" | "lowercase" | "initcap" | "unchanged";
export type CommaBreak = "after" | "before" | "before_space";
export type ListStyle = "stacked" | "not_stacked";
export type AlignOpt = "left" | "right";

export type DbQueryOptions = {
  mode: DbToolMode;
  language: DbToolLanguage;

  // SQL formatting
  sqlDialect: SqlDialect;

  // JSON->SQL conversion
  tableName?: string;
  schemaName?: string;

  // SQL formatting options
  keywordCase?: CaseOpt;
  tableNameCase?: CaseOpt;
  columnNameCase?: CaseOpt;
  functionCase?: CaseOpt;
  datatypeCase?: CaseOpt;
  variableCase?: CaseOpt;
  aliasCase?: CaseOpt;
  quotedIdentifierCase?: CaseOpt;
  otherIdentifierCase?: CaseOpt;

  linebreakWithComma?: CommaBreak;
  listAndParamsStyle?: ListStyle;
  stackedAlign?: AlignOpt; // retained for backwards compatibility, hidden in UI
  andOrUnderWhere?: boolean;
  removeLinebreakBeforeBeautify?: boolean;
};

// ─── Playground types ─────────────────────────────────────────────────────────

export type PlaygroundColumnInfo = {
  name: string;
  type: string;
  pk: boolean;
  notnull: boolean;
};

export type PlaygroundTableInfo = {
  name: string;
  columns: PlaygroundColumnInfo[];
  rowCount: number;
};

export type PlaygroundSchema = {
  tables: PlaygroundTableInfo[];
};

export type PlaygroundResultSet = {
  columns: string[];
  rows: (string | number | null)[][];
  rowCount: number;
  affectedRows?: number;
};

export type PlaygroundHistoryEntry = {
  id: string;
  sql: string;
  ts: number;
  rowCount?: number;
  execTimeMs?: number;
  error?: string;
};
