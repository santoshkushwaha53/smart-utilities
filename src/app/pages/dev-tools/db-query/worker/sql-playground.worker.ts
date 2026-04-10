/// <reference lib="webworker" />
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore — sql.js exports are resolved at runtime via locateFile
import initSqlJs from 'sql.js';

// ─── Message types ────────────────────────────────────────────────────────────

export type PlaygroundRequest =
  | { id: string; type: 'exec'; sql: string }
  | { id: string; type: 'schema' }
  | { id: string; type: 'reset' }
  | { id: string; type: 'load-sample'; sql: string };

export type PlaygroundColumnInfo = { name: string; type: string; pk: boolean; notnull: boolean };
export type PlaygroundTableInfo  = { name: string; columns: PlaygroundColumnInfo[]; rowCount: number };
export type PlaygroundSchema     = { tables: PlaygroundTableInfo[] };

export type PlaygroundResultSet = {
  columns: string[];
  rows: (string | number | null)[][];
  rowCount: number;
  affectedRows?: number;
};

export type PlaygroundResponse =
  | { id: string; ok: true;  results: PlaygroundResultSet[]; execTimeMs: number; schema: PlaygroundSchema }
  | { id: string; ok: false; error: string; line?: number };

// ─── State ────────────────────────────────────────────────────────────────────

let SQL: any = null;
let db: any  = null;

async function ensureInit() {
  if (!SQL) {
    // Construct the WASM file path relative to the worker script location
    // This ensures the path works correctly in dev and production builds
    const wasmDir = new URL('../../../../assets/sql-wasm', import.meta.url).href;
    
    SQL = await initSqlJs({
      locateFile: (file: string) => `${wasmDir}/${file}`,
    });
  }
  if (!db) {
    db = new SQL.Database();
  }
}

// ─── Schema introspection ─────────────────────────────────────────────────────

function getSchema(): PlaygroundSchema {
  if (!db) return { tables: [] };
  try {
    const tablesRes = db.exec(
      `SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name`,
    );
    const names: string[] = (tablesRes[0]?.values ?? []).map((r: any[]) => String(r[0]));

    const tables: PlaygroundTableInfo[] = names.map(name => {
      const safe = name.replace(/"/g, '""');
      const colsRes = db.exec(`PRAGMA table_info("${safe}")`);
      const columns: PlaygroundColumnInfo[] = (colsRes[0]?.values ?? []).map((r: any[]) => ({
        name:    String(r[1]),
        type:    String(r[2] || 'TEXT').toUpperCase(),
        notnull: r[3] === 1,
        pk:      r[5] === 1,
      }));

      let rowCount = 0;
      try {
        const cnt = db.exec(`SELECT COUNT(*) FROM "${safe}"`);
        rowCount = Number(cnt[0]?.values?.[0]?.[0] ?? 0);
      } catch { /* non-fatal */ }

      return { name, columns, rowCount };
    });

    return { tables };
  } catch {
    return { tables: [] };
  }
}

// ─── Execute ──────────────────────────────────────────────────────────────────

function execSql(sql: string): { results: PlaygroundResultSet[]; execTimeMs: number } {
  if (!db) throw new Error('Database not initialised');

  const start = performance.now();
  const rawResults: any[] = db.exec(sql);
  const execTimeMs = +(performance.now() - start).toFixed(2);

  const results: PlaygroundResultSet[] = rawResults.map(r => ({
    columns:  r.columns as string[],
    rows:     r.values  as (string | number | null)[][],
    rowCount: r.values.length,
  }));

  // DML (INSERT / UPDATE / DELETE) returns no rows — report affected rows
  if (rawResults.length === 0) {
    const changed: number = db.getRowsModified?.() ?? 0;
    results.push({
      columns:      ['info'],
      rows:         [[`Query OK — ${changed} row(s) affected`]],
      rowCount:     1,
      affectedRows: changed,
    });
  }

  return { results, execTimeMs };
}

// ─── Worker message loop ──────────────────────────────────────────────────────

addEventListener('message', async (evt: MessageEvent<PlaygroundRequest>) => {
  const req = evt.data;
  try {
    await ensureInit();

    switch (req.type) {
      case 'reset': {
        try { db?.close(); } catch { /* ignore */ }
        db = new SQL.Database();
        const res: PlaygroundResponse = { id: req.id, ok: true, results: [], execTimeMs: 0, schema: getSchema() };
        postMessage(res);
        return;
      }

      case 'load-sample': {
        try { db?.close(); } catch { /* ignore */ }
        db = new SQL.Database();
        db.run(req.sql);
        const res: PlaygroundResponse = { id: req.id, ok: true, results: [], execTimeMs: 0, schema: getSchema() };
        postMessage(res);
        return;
      }

      case 'schema': {
        const res: PlaygroundResponse = { id: req.id, ok: true, results: [], execTimeMs: 0, schema: getSchema() };
        postMessage(res);
        return;
      }

      case 'exec': {
        const { results, execTimeMs } = execSql(req.sql);
        const res: PlaygroundResponse = { id: req.id, ok: true, results, execTimeMs, schema: getSchema() };
        postMessage(res);
        return;
      }

      default: {
        const anyReq = req as any;
        const res: PlaygroundResponse = { id: anyReq.id, ok: true, results: [], execTimeMs: 0, schema: getSchema() };
        postMessage(res);
      }
    }
  } catch (e: any) {
    const msg = String(e instanceof Error ? e.message : e);
    const lineMatch = msg.match(/at line (\d+)/);
    const res: PlaygroundResponse = {
      id:   req.id,
      ok:   false,
      error: msg,
      line: lineMatch ? parseInt(lineMatch[1], 10) : undefined,
    };
    postMessage(res);
  }
});
