import type { DbTool } from "../types";

export const DB_QUERY_TOOLS: DbTool[] = [
  // ── Playground ────────────────────────────────────────────────────────────
  {
    id: "sql-playground",
    title: "SQL Playground",
    description: "Run real SQLite queries in your browser — no server, no setup.",
    keywords: ["sql playground", "sqlite browser", "run sql online", "sql sandbox", "in-browser sqlite"],
    language: "sql",
    mode: "playground",
    defaultInput: "",
  },

  // ── Formatters ────────────────────────────────────────────────────────────
  {
    id: "sql-beautifier",
    title: "SQL Beautifier",
    description: "Format SQL (SELECT / JOIN / WHERE) with clean indentation.",
    keywords: ["sql formatter", "sql beautifier", "sql pretty print", "sql format online"],
    language: "sql",
    mode: "format",
    defaultInput: `select u.id,u.name,u.email from users u inner join orders o on o.user_id=u.id where u.active=1 and o.total>100 order by o.created_at desc limit 25;`,
  },
  {
    id: "postgresql-formatter",
    title: "PostgreSQL Formatter",
    description: "Format PostgreSQL SQL with readable indentation and keyword casing.",
    keywords: ["postgresql formatter", "postgres query formatter", "pg sql formatter", "format postgres sql"],
    language: "sql",
    mode: "format",
    defaultInput: `select u.id,u.name,extract(year from u.created_at) as join_year,count(o.id) as total_orders,sum(o.total) as lifetime_value from users u left join orders o on o.user_id=u.id where u.created_at >= now() - interval '1 year' group by u.id,u.name,join_year having count(o.id)>0 order by lifetime_value desc;`,
  },
  {
    id: "sqlserver-formatter",
    title: "SQL Server Formatter",
    description: "Format SQL Server (T-SQL) queries for readability.",
    keywords: ["sql server formatter", "tsql formatter", "format sqlserver", "mssql formatter"],
    language: "sql",
    mode: "format",
    defaultInput: `select top 10 u.id,u.name,d.name as dept,count(o.id) as orders from dbo.Users u inner join dbo.Departments d on d.id=u.dept_id left join dbo.Orders o on o.user_id=u.id where u.isActive=1 group by u.id,u.name,d.name order by orders desc;`,
  },
  {
    id: "sql-explain-helper",
    title: "EXPLAIN Helper",
    description: "Makes EXPLAIN queries easier to read: formats the SQL and adds clause breaks.",
    keywords: ["sql explain", "explain analyze", "postgres explain", "sql query plan helper"],
    language: "sql",
    mode: "format",
    defaultInput: `explain analyze select u.id, u.name from users u join orders o on o.user_id=u.id where o.total>100 order by o.created_at desc;`,
  },

  // ── Converter ─────────────────────────────────────────────────────────────
  {
    id: "json-to-sql",
    title: "JSON → SQL",
    description: "Convert JSON array into INSERT statements for any dialect.",
    keywords: ["json to sql", "json insert generator", "convert json to sql", "sql insert from json"],
    language: "json",
    mode: "convert",
    defaultInput: `[
  { "id": 1, "name": "Alice Chen",   "email": "alice@corp.io", "active": true,  "score": 98.5 },
  { "id": 2, "name": "Bob Martinez", "email": "bob@corp.io",   "active": false, "score": 74.0 },
  { "id": 3, "name": "Carol Park",   "email": null,            "active": true,  "score": 88.2 }
]`,
  },

  // ── Minifier ──────────────────────────────────────────────────────────────
  {
    id: "sql-minifier",
    title: "SQL Minifier",
    description: "Strip comments and collapse whitespace to produce minimal SQL.",
    keywords: ["sql minifier", "sql compress", "minify sql", "compact sql", "sql one-liner"],
    language: "sql",
    mode: "minify",
    defaultInput: `-- Get top customers
SELECT
  u.id,
  u.name,        -- full name
  COUNT(o.id)    AS total_orders,
  SUM(o.total)   AS lifetime_value  /* revenue */
FROM users   u
JOIN orders  o ON o.user_id = u.id
WHERE u.active = 1
  AND o.created_at >= '2024-01-01'
GROUP BY u.id, u.name
HAVING COUNT(o.id) > 2
ORDER BY lifetime_value DESC
LIMIT 20;`,
  },
];
