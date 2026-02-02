// FILE: src/app/pages/dev-tools/code-beautifiers/types.ts
export type BeautifierLang =
  | "javascript"
  | "typescript"
  | "html"
  | "css"
  | "sql"
  | "csharp"
  | "java"
  | "python";

export type BeautifierMode = "format" | "minify";

export type SqlDialect = "mysql" | "postgresql" | "sqlserver";

export type PrettierOptions = {
  printWidth?: number;
  tabWidth?: number;
  useTabs?: boolean;
  semi?: boolean;
  singleQuote?: boolean;
};

export type BeautifierOptions = {
  mode: BeautifierMode;
  language: BeautifierLang;
  prettier?: PrettierOptions;
  sqlDialect?: SqlDialect;
  minifyPretty?: boolean;
  jsModule?: boolean;
};

export type BeautifierTool = {
  id: string;
  title: string;
  description: string;
  language: BeautifierLang;
  mode: BeautifierMode;
  keywords: string[];
  defaultInput: string;
};