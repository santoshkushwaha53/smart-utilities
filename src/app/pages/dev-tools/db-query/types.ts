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

export type DbQueryOptions = {
  mode: DbToolMode;
  language: DbToolLanguage;

  // SQL formatting
  sqlDialect: SqlDialect;

  // JSON->SQL conversion
  tableName?: string;  // used when language=json and mode=convert
  schemaName?: string; // optional
};
