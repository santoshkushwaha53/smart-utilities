export type SqlDialect = "postgresql" | "mysql" | "sqlserver";

export type DbToolLanguage = "sql" | "json";
export type DbToolMode = "format" | "convert";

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
  tableName?: string; // used when language=json and mode=convert
  schemaName?: string; // optional

  // ===== Advanced SQL formatting options (UI)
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
  stackedAlign?: AlignOpt;

  andOrUnderWhere?: boolean;
  removeLinebreakBeforeBeautify?: boolean;
};
