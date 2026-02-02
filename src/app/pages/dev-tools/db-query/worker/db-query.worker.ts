/// <reference lib="webworker" />

import type { DbQueryOptions } from "../types";

type WorkerRequest = {
  id: string;
  code: string;
  options: DbQueryOptions;
};

type WorkerResponse =
  | { id: string; ok: true; code: string }
  | { id: string; ok: false; error: string };

const postOk = (id: string, code: string) => postMessage({ id, ok: true, code } satisfies WorkerResponse);
const postErr = (id: string, error: string) => postMessage({ id, ok: false, error } satisfies WorkerResponse);

async function formatSql(code: string, options: DbQueryOptions): Promise<string> {
  const mod = await import("sql-formatter");
  const formatFn: (sql: string, cfg: any) => string = (mod as any).format ?? (mod as any).default?.format;
  if (!formatFn) throw new Error("sql-formatter import failed.");

  const dialect = options.sqlDialect ?? "postgresql";
  const language = dialect === "sqlserver" ? "tsql" : dialect;

  return formatFn(code ?? "", {
    language,
    tabWidth: 2,
    keywordCase: "upper",
  });
}

// Simple helper: adds breaks for readability if user pasted an EXPLAIN query
function explainPolish(sql: string): string {
  // non-destructive: just ensures EXPLAIN/ANALYZE starts clean
  const s = (sql ?? "").trim();
  if (!/^explain\b/i.test(s)) return s;

  // small readability: put ANALYZE / BUFFERS on their own line if present
  return s
    .replace(/\bEXPLAIN\s+ANALYZE\b/i, "EXPLAIN\nANALYZE")
    .replace(/\bEXPLAIN\s+BUFFERS\b/i, "EXPLAIN\nBUFFERS")
    .replace(/\bANALYZE\s+BUFFERS\b/i, "ANALYZE\nBUFFERS");
}

function jsonToSqlInsert(jsonText: string, options: DbQueryOptions): string {
  const raw = (jsonText ?? "").trim();
  if (!raw) return "";

  let data: any;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error("Invalid JSON.");
  }

  const arr = Array.isArray(data) ? data : [data];
  if (!arr.length) return "";

  const table = (options.tableName ?? "my_table").trim() || "my_table";
  const schema = (options.schemaName ?? "").trim();
  const fullTable = schema ? `${schema}.${table}` : table;

  // Collect union of keys (stable order by first row then others)
  const keys: string[] = [];
  const seen = new Set<string>();

  for (const row of arr) {
    if (row && typeof row === "object" && !Array.isArray(row)) {
      for (const k of Object.keys(row)) {
        if (!seen.has(k)) {
          seen.add(k);
          keys.push(k);
        }
      }
    } else {
      throw new Error("JSON must be an object or an array of objects.");
    }
  }

  const qIdent = (k: string) => `"${String(k).replace(/"/g, '""')}"`;

  const sqlValue = (v: any): string => {
    if (v === null || v === undefined) return "NULL";
    if (typeof v === "number" && Number.isFinite(v)) return String(v);
    if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
    if (typeof v === "string") return `'${v.replace(/'/g, "''")}'`;
    // objects/arrays -> JSON string
    return `'${JSON.stringify(v).replace(/'/g, "''")}'`;
  };

  const cols = keys.map(qIdent).join(", ");
  const valuesLines = arr
    .map((row: any) => `(${keys.map((k) => sqlValue(row?.[k])).join(", ")})`)
    .join(",\n");

  return `INSERT INTO ${fullTable} (${cols})\nVALUES\n${valuesLines};\n`;
}

async function run(req: WorkerRequest): Promise<string> {
  const { code, options } = req;

  if (options.mode === "convert" && options.language === "json") {
    return jsonToSqlInsert(code, options);
  }

  // default: SQL format
  const polished = explainPolish(code);
  return await formatSql(polished, options);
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
