/// <reference lib="webworker" />

import type {
  CaseOpt,
  CommaBreak,
  DbQueryOptions,
  SqlDialect,
} from "../types";

type WorkerRequest = {
  id: string;
  code: string;
  options: DbQueryOptions;
};

type WorkerResponse =
  | { id: string; ok: true; code: string }
  | { id: string; ok: false; error: string };

const postOk = (id: string, code: string) =>
  postMessage({ id, ok: true, code } satisfies WorkerResponse);

const postErr = (id: string, error: string) =>
  postMessage({ id, ok: false, error } satisfies WorkerResponse);

const KEYWORDS = new Set(
  [
    "select", "from", "where", "and", "or", "not", "insert", "into", "values",
    "update", "set", "delete", "join", "inner", "left", "right", "full", "outer",
    "cross", "on", "group", "by", "order", "having", "limit", "offset", "union",
    "all", "distinct", "as", "case", "when", "then", "else", "end", "with", "recursive",
    "exists", "in", "is", "null", "like", "between", "create", "alter", "drop", "table",
    "view", "index", "constraint", "primary", "foreign", "key", "references",
    "default", "check", "unique", "returning", "truncate", "merge", "using",
    "top", "over", "partition", "row_number", "dense_rank", "rank", "fetch",
    "next", "rows", "only", "asc", "desc", "explain", "analyze", "buffers",
    "if", "begin", "commit", "rollback", "declare", "exec", "execute", "cast",
    "convert", "intersect", "except"
  ],
);

const DATA_TYPES = new Set(
  [
    "int", "integer", "bigint", "smallint", "tinyint", "decimal", "numeric",
    "float", "real", "double", "double precision", "money", "smallmoney",
    "varchar", "nvarchar", "char", "nchar", "text", "ntext", "uuid", "json",
    "jsonb", "xml", "date", "datetime", "datetime2", "smalldatetime", "time",
    "timestamp", "timestamptz", "boolean", "bool", "bit", "bytea", "blob",
    "varbinary", "binary", "serial", "bigserial"
  ],
);

const TABLE_CONTEXT_KEYWORDS = new Set([
  "from",
  "join",
  "into",
  "update",
  "table",
  "using",
]);

type TokenType = "ws" | "comment" | "string" | "quoted" | "word" | "number" | "symbol";
type Token = { type: TokenType; value: string };

function mapKeywordCase(opt?: CaseOpt): "upper" | "lower" | "preserve" {
  switch (opt) {
    case "lowercase":
      return "lower";
    case "unchanged":
      return "preserve";
    case "initcap":
    case "uppercase":
    default:
      return "upper";
  }
}

function mapFormatterCase(opt?: CaseOpt): "upper" | "lower" | "preserve" | undefined {
  switch (opt) {
    case "uppercase":
      return "upper";
    case "lowercase":
      return "lower";
    case "unchanged":
      return "preserve";
    default:
      return undefined;
  }
}

function applyCase(value: string, opt?: CaseOpt): string {
  switch (opt) {
    case "uppercase":
      return value.toUpperCase();
    case "lowercase":
      return value.toLowerCase();
    case "initcap":
      return value
        .toLowerCase()
        .replace(/(^|[_\s])([a-z])/g, (_, sep: string, ch: string) => `${sep}${ch.toUpperCase()}`);
    case "unchanged":
    default:
      return value;
  }
}

function quoteIdentifier(identifier: string, dialect: SqlDialect): string {
  if (!identifier) return identifier;
  if (dialect === "mysql") return `\`${identifier.replace(/`/g, "``")}\``;
  if (dialect === "sqlserver") return `[${identifier.replace(/]/g, "]]")}]`;
  return `"${identifier.replace(/"/g, '""')}"`;
}

function collapseWhitespaceOutsideLiterals(input: string): string {
  let out = "";
  let i = 0;
  let inSingle = false;
  let inDouble = false;
  let inBacktick = false;
  let inBracket = false;
  let lastWasSpace = false;

  while (i < input.length) {
    const ch = input[i];
    const next = input[i + 1];

    if (inSingle) {
      out += ch;
      if (ch === "'" && next === "'") {
        out += next;
        i += 2;
        continue;
      }
      if (ch === "'") inSingle = false;
      i += 1;
      lastWasSpace = false;
      continue;
    }

    if (inDouble) {
      out += ch;
      if (ch === '"' && next === '"') {
        out += next;
        i += 2;
        continue;
      }
      if (ch === '"') inDouble = false;
      i += 1;
      lastWasSpace = false;
      continue;
    }

    if (inBacktick) {
      out += ch;
      if (ch === "`") inBacktick = false;
      i += 1;
      lastWasSpace = false;
      continue;
    }

    if (inBracket) {
      out += ch;
      if (ch === "]") inBracket = false;
      i += 1;
      lastWasSpace = false;
      continue;
    }

    if (ch === "'" ) {
      inSingle = true;
      out += ch;
      i += 1;
      lastWasSpace = false;
      continue;
    }

    if (ch === '"') {
      inDouble = true;
      out += ch;
      i += 1;
      lastWasSpace = false;
      continue;
    }

    if (ch === "`") {
      inBacktick = true;
      out += ch;
      i += 1;
      lastWasSpace = false;
      continue;
    }

    if (ch === "[") {
      inBracket = true;
      out += ch;
      i += 1;
      lastWasSpace = false;
      continue;
    }

    if (/\s/.test(ch)) {
      if (!lastWasSpace) out += " ";
      lastWasSpace = true;
      i += 1;
      continue;
    }

    out += ch;
    lastWasSpace = false;
    i += 1;
  }

  return out.trim();
}

function explainPolish(sql: string): string {
  const s = String(sql ?? "").trim();
  if (!/^explain\b/i.test(s)) return s;

  return s
    .replace(/\bEXPLAIN\s+ANALYZE\s+BUFFERS\b/i, "EXPLAIN\nANALYZE\nBUFFERS")
    .replace(/\bEXPLAIN\s+ANALYZE\b/i, "EXPLAIN\nANALYZE")
    .replace(/\bEXPLAIN\s+BUFFERS\b/i, "EXPLAIN\nBUFFERS");
}

function normalizeInput(sql: string, options: DbQueryOptions): string {
  let out = String(sql ?? "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .trim();

  if (!out) return out;
  if (options.removeLinebreakBeforeBeautify) out = collapseWhitespaceOutsideLiterals(out);
  out = explainPolish(out);

  if (out.length > 600_000) {
    throw new Error("Query is too large for safe browser formatting. Try a smaller file or format one section at a time.");
  }

  return out;
}

function isClauseLine(line: string): boolean {
  const t = line.trim().toUpperCase();
  return /^(WITH|SELECT|FROM|WHERE|GROUP BY|ORDER BY|HAVING|LIMIT|OFFSET|UNION|EXCEPT|INTERSECT|RETURNING|INSERT INTO|UPDATE|DELETE FROM|SET|VALUES|JOIN|LEFT JOIN|RIGHT JOIN|FULL JOIN|INNER JOIN|CROSS JOIN|ON|MERGE INTO|TRUNCATE TABLE|EXPLAIN|ANALYZE|BUFFERS)\b/.test(
    t,
  );
}

function flattenClauseLists(sql: string): string {
  const lines = sql.split("\n");
  const out: string[] = [];

  let i = 0;
  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim().toUpperCase();

    if (/^(SELECT|GROUP BY|ORDER BY|PARTITION BY|SET|RETURNING|VALUES)$/.test(trimmed)) {
      const indent = raw.match(/^\s*/)?.[0] ?? "";
      const clause = raw.trim();
      const items: string[] = [];

      i += 1;
      while (i < lines.length) {
        const next = lines[i];
        if (!next.trim()) break;
        if (isClauseLine(next)) break;
        items.push(next.trim());
        i += 1;
      }

      if (items.length) {
        const joined = items
          .join(" ")
          .replace(/\s*,\s*/g, ", ")
          .replace(/\(\s+/g, "(")
          .replace(/\s+\)/g, ")")
          .replace(/\s+/g, " ")
          .trim();

        out.push(`${indent}${clause} ${joined}`);
        continue;
      }

      out.push(raw);
      continue;
    }

    out.push(raw);
    i += 1;
  }

  return out.join("\n");
}

function applyCommaStyle(sql: string, mode: CommaBreak): string {
  if (mode === "after") return sql;

  const prefix = mode === "before_space" ? " , " : ", ";
  return sql.replace(/,\n(\s*)/g, (_m, indent: string) => `\n${indent}${prefix}`);
}

function applyWhereStyle(sql: string): string {
  return sql.replace(
    /\bWHERE\b([\s\S]*?)(?=\n(?:GROUP BY|ORDER BY|HAVING|LIMIT|OFFSET|UNION|EXCEPT|INTERSECT|RETURNING|;|$))/gi,
    (match, group) => {
      const body = String(group ?? "")
        .replace(/\s+(AND|OR)\s+/gi, "\n  $1 ")
        .replace(/\n{3,}/g, "\n\n");

      return `WHERE${body}`;
    },
  );
}

function normalizeBlankLines(sql: string): string {
  return sql
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function tokenizeSql(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i];
    const next = input[i + 1];

    if (/\s/.test(ch)) {
      let j = i + 1;
      while (j < input.length && /\s/.test(input[j])) j += 1;
      tokens.push({ type: "ws", value: input.slice(i, j) });
      i = j;
      continue;
    }

    if (ch === "-" && next === "-") {
      let j = i + 2;
      while (j < input.length && input[j] !== "\n") j += 1;
      tokens.push({ type: "comment", value: input.slice(i, j) });
      i = j;
      continue;
    }

    if (ch === "/" && next === "*") {
      let j = i + 2;
      while (j < input.length && !(input[j] === "*" && input[j + 1] === "/")) j += 1;
      j = Math.min(j + 2, input.length);
      tokens.push({ type: "comment", value: input.slice(i, j) });
      i = j;
      continue;
    }

    if (ch === "'") {
      let j = i + 1;
      while (j < input.length) {
        if (input[j] === "'" && input[j + 1] === "'") {
          j += 2;
          continue;
        }
        if (input[j] === "'") {
          j += 1;
          break;
        }
        j += 1;
      }
      tokens.push({ type: "string", value: input.slice(i, j) });
      i = j;
      continue;
    }

    if (ch === '"' || ch === "`") {
      const closer = ch;
      let j = i + 1;
      while (j < input.length) {
        if (input[j] === closer && input[j + 1] === closer) {
          j += 2;
          continue;
        }
        if (input[j] === closer) {
          j += 1;
          break;
        }
        j += 1;
      }
      tokens.push({ type: "quoted", value: input.slice(i, j) });
      i = j;
      continue;
    }

    if (ch === "[") {
      let j = i + 1;
      while (j < input.length) {
        if (input[j] === "]" && input[j + 1] === "]") {
          j += 2;
          continue;
        }
        if (input[j] === "]") {
          j += 1;
          break;
        }
        j += 1;
      }
      tokens.push({ type: "quoted", value: input.slice(i, j) });
      i = j;
      continue;
    }

    if (/[0-9]/.test(ch)) {
      let j = i + 1;
      while (j < input.length && /[0-9._]/.test(input[j])) j += 1;
      tokens.push({ type: "number", value: input.slice(i, j) });
      i = j;
      continue;
    }

    if (/[A-Za-z_@$:#]/.test(ch)) {
      let j = i + 1;
      while (j < input.length && /[A-Za-z0-9_$@:#.]/.test(input[j])) j += 1;
      tokens.push({ type: "word", value: input.slice(i, j) });
      i = j;
      continue;
    }

    tokens.push({ type: "symbol", value: ch });
    i += 1;
  }

  return tokens;
}

function previousSignificant(tokens: Token[], index: number): Token | undefined {
  for (let i = index - 1; i >= 0; i -= 1) {
    const t = tokens[i];
    if (t.type !== "ws" && t.type !== "comment") return t;
  }
  return undefined;
}

function nextSignificant(tokens: Token[], index: number): Token | undefined {
  for (let i = index + 1; i < tokens.length; i += 1) {
    const t = tokens[i];
    if (t.type !== "ws" && t.type !== "comment") return t;
  }
  return undefined;
}

function isVariableToken(value: string): boolean {
  return /^[@:$#]/.test(value);
}

function isDatatypeToken(value: string): boolean {
  return DATA_TYPES.has(value.toLowerCase());
}

function applyCaseToQuotedIdentifier(value: string, opt?: CaseOpt): string {
  if (!value || opt === "unchanged" || !opt) return value;

  const start = value[0];
  const end = value[value.length - 1];
  const inner = value.slice(1, -1);

  return `${start}${applyCase(inner, opt)}${end}`;
}

function applyCaseToPath(
  value: string,
  firstOpt: CaseOpt | undefined,
  restOpt: CaseOpt | undefined,
): string {
  if (!value.includes(".")) return applyCase(value, restOpt ?? firstOpt);

  const parts = value.split(".");
  return parts
    .map((part, idx) => {
      if (part === "*") return part;
      return applyCase(part, idx === 0 ? firstOpt : restOpt);
    })
    .join(".");
}

function applyIdentifierCasing(sql: string, options: DbQueryOptions): string {
  const tokens = tokenizeSql(sql);

  let expectingTable = false;
  let awaitingAlias = false;

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];

    if (token.type === "ws" || token.type === "comment" || token.type === "string" || token.type === "number") {
      continue;
    }

    if (token.type === "symbol") {
      if (token.value === ")") awaitingAlias = true;
      if (token.value === "," || token.value === ";") awaitingAlias = false;
      continue;
    }

    if (token.type === "quoted") {
      if (awaitingAlias) {
        token.value = applyCaseToQuotedIdentifier(token.value, options.aliasCase);
        awaitingAlias = false;
        continue;
      }

      if (expectingTable) {
        token.value = applyCaseToQuotedIdentifier(token.value, options.tableNameCase);
        expectingTable = false;
        awaitingAlias = true;
        continue;
      }

      token.value = applyCaseToQuotedIdentifier(token.value, options.quotedIdentifierCase);
      continue;
    }

    const lower = token.value.toLowerCase();

    if (KEYWORDS.has(lower)) {
      if (TABLE_CONTEXT_KEYWORDS.has(lower)) expectingTable = true;
      awaitingAlias = lower === "as";
      continue;
    }

    if (isVariableToken(token.value)) {
      token.value = applyCase(token.value, options.variableCase);
      continue;
    }

    if (isDatatypeToken(lower)) {
      token.value = applyCase(token.value, options.datatypeCase);
      continue;
    }

    const next = nextSignificant(tokens, i);
    const prev = previousSignificant(tokens, i);

    if (next?.type === "symbol" && next.value === "(") {
      token.value = applyCase(token.value, options.functionCase);
      awaitingAlias = false;
      continue;
    }

    if (awaitingAlias) {
      token.value = applyCaseToPath(token.value, options.aliasCase, options.aliasCase);
      awaitingAlias = false;
      continue;
    }

    if (expectingTable) {
      token.value = applyCaseToPath(token.value, options.otherIdentifierCase, options.tableNameCase);
      expectingTable = false;
      awaitingAlias = true;
      continue;
    }

    if (prev?.type === "symbol" && prev.value === ".") {
      token.value = applyCase(token.value, options.columnNameCase);
      continue;
    }

    if (token.value.includes(".")) {
      token.value = applyCaseToPath(token.value, options.otherIdentifierCase, options.columnNameCase);
      continue;
    }

    token.value = applyCase(token.value, options.columnNameCase ?? options.otherIdentifierCase);
  }

  return tokens.map((t) => t.value).join("");
}

function sqlValue(v: unknown, dialect: SqlDialect): string {
  if (v === null || v === undefined) return "NULL";

  if (typeof v === "number") {
    if (!Number.isFinite(v)) return "NULL";
    return String(v);
  }

  if (typeof v === "boolean") {
    if (dialect === "postgresql") return v ? "TRUE" : "FALSE";
    return v ? "1" : "0";
  }

  if (typeof v === "string") return `'${v.replace(/'/g, "''")}'`;

  return `'${JSON.stringify(v).replace(/'/g, "''")}'`;
}

function jsonToSqlInsert(jsonText: string, options: DbQueryOptions): string {
  const raw = String(jsonText ?? "").trim();
  if (!raw) return "";

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error("Invalid JSON. Please provide a valid object or array of objects.");
  }

  const rows = Array.isArray(data) ? data : [data];
  if (!rows.length) return "";

  const dialect = options.sqlDialect ?? "postgresql";
  const table = (options.tableName ?? "my_table").trim() || "my_table";
  const schema = (options.schemaName ?? "").trim();

  const keys: string[] = [];
  const seen = new Set<string>();

  for (const row of rows) {
    if (!row || typeof row !== "object" || Array.isArray(row)) {
      throw new Error("JSON must be an object or an array of objects.");
    }

    for (const key of Object.keys(row)) {
      if (!seen.has(key)) {
        seen.add(key);
        keys.push(key);
      }
    }
  }

  const qualifiedTable = schema
    ? `${quoteIdentifier(schema, dialect)}.${quoteIdentifier(table, dialect)}`
    : quoteIdentifier(table, dialect);

  const cols = keys.map((k) => quoteIdentifier(k, dialect)).join(", ");

  const valuesLines = rows
    .map((row) => {
      const record = row as Record<string, unknown>;
      return `(${keys.map((k) => sqlValue(record[k], dialect)).join(", ")})`;
    })
    .join(",\n");

  return `INSERT INTO ${qualifiedTable} (${cols})\nVALUES\n${valuesLines};`;
}

async function formatSql(code: string, options: DbQueryOptions): Promise<string> {
  const mod = await import("sql-formatter");
  const formatFn: (sql: string, cfg: Record<string, unknown>) => string =
    (mod as any).format ?? (mod as any).default?.format;

  if (!formatFn) throw new Error("Could not load sql-formatter in the browser worker.");

  const dialect = options.sqlDialect ?? "postgresql";
  const language = dialect === "sqlserver" ? "tsql" : dialect;

  const cfg: Record<string, unknown> = {
    language,
    tabWidth: 2,
    keywordCase: mapKeywordCase(options.keywordCase),
  };

  const fnCase = mapFormatterCase(options.functionCase);
  const dtCase = mapFormatterCase(options.datatypeCase);

if (fnCase) cfg["functionCase"] = fnCase;
if (dtCase) cfg["dataTypeCase"] = dtCase;

  let out = formatFn(code, cfg);

  out = applyIdentifierCasing(out, options);

  if (options.listAndParamsStyle === "not_stacked") {
    out = flattenClauseLists(out);
  }

  if (options.linebreakWithComma && options.linebreakWithComma !== "after") {
    out = applyCommaStyle(out, options.linebreakWithComma);
  }

  if (options.andOrUnderWhere) {
    out = applyWhereStyle(out);
  }

  out = normalizeBlankLines(out);

  return `${out}\n`;
}

// ─── SQL Minifier ─────────────────────────────────────────────────────────────

function minifySql(input: string): string {
  const s = String(input ?? "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");

  let out = "";
  let i = 0;
  let lastWasSpace = false;

  while (i < s.length) {
    const ch = s[i];
    const next = s[i + 1];

    // Block comment /* ... */
    if (ch === "/" && next === "*") {
      let j = i + 2;
      while (j < s.length && !(s[j] === "*" && s[j + 1] === "/")) j++;
      i = j + 2;
      if (!lastWasSpace && out.length && out[out.length - 1] !== " ") {
        out += " ";
        lastWasSpace = true;
      }
      continue;
    }

    // Line comment -- ...
    if (ch === "-" && next === "-") {
      let j = i + 2;
      while (j < s.length && s[j] !== "\n") j++;
      i = j;
      if (!lastWasSpace && out.length && out[out.length - 1] !== " ") {
        out += " ";
        lastWasSpace = true;
      }
      continue;
    }

    // String literal — preserve exactly
    if (ch === "'") {
      let j = i + 1;
      let lit = "'";
      while (j < s.length) {
        if (s[j] === "'" && s[j + 1] === "'") { lit += "''"; j += 2; continue; }
        if (s[j] === "'") { lit += "'"; j++; break; }
        lit += s[j++];
      }
      out += lit;
      i = j;
      lastWasSpace = false;
      continue;
    }

    // Quoted identifier " ... "
    if (ch === '"' || ch === "`") {
      const closer = ch;
      let j = i + 1;
      let lit = ch;
      while (j < s.length) {
        if (s[j] === closer && s[j + 1] === closer) { lit += closer + closer; j += 2; continue; }
        if (s[j] === closer) { lit += closer; j++; break; }
        lit += s[j++];
      }
      out += lit;
      i = j;
      lastWasSpace = false;
      continue;
    }

    // Whitespace → collapse to single space
    if (/\s/.test(ch)) {
      if (!lastWasSpace && out.length) { out += " "; lastWasSpace = true; }
      i++;
      continue;
    }

    out += ch;
    lastWasSpace = false;
    i++;
  }

  return out.trim();
}

// ─────────────────────────────────────────────────────────────────────────────

async function run(req: WorkerRequest): Promise<string> {
  const { code, options } = req;

  if (options.mode === "minify") {
    const norm = String(code ?? "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
    if (!norm) return "";
    return minifySql(norm);
  }

  const normalized = normalizeInput(code, options);

  if (!normalized) return "";

  if (options.mode === "convert" && options.language === "json") {
    const sql = jsonToSqlInsert(normalized, options);
    return formatSql(sql, {
      ...options,
      mode: "format",
      language: "sql",
    });
  }

  return formatSql(normalized, options);
}

addEventListener("message", (evt: MessageEvent<WorkerRequest>) => {
  const req = evt.data;

  (async () => {
    try {
      const out = await run(req);
      postOk(req.id, out);
    } catch (e) {
      postErr(req.id, e instanceof Error ? e.message : String(e));
    }
  })();
});