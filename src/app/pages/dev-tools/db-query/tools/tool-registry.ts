import type { DbTool } from "../types";

export const DB_QUERY_TOOLS: DbTool[] = [
  {
    id: "sql-beautifier",
    title: "SQL Beautifier",
    description: "Format SQL (SELECT / JOIN / WHERE) with clean indentation.",
    keywords: ["sql formatter", "sql beautifier", "sql pretty print", "sql format online"],
    language: "sql",
    mode: "format",
    defaultInput: `select u.id,u.name from users u where u.id=1 order by u.name;`,
  },
  {
    id: "postgresql-formatter",
    title: "PostgreSQL Query Formatter",
    description: "Format PostgreSQL SQL with readable indentation and keyword casing.",
    keywords: ["postgresql formatter", "postgres query formatter", "pg sql formatter", "format postgres sql"],
    language: "sql",
    mode: "format",
    defaultInput: `select * from orders where created_at >= now() - interval '7 days' order by created_at desc;`,
  },
  {
    id: "sqlserver-formatter",
    title: "SQL Server Query Formatter",
    description: "Format SQL Server (T-SQL) queries for readability.",
    keywords: ["sql server formatter", "tsql formatter", "format sqlserver", "mssql formatter"],
    language: "sql",
    mode: "format",
    defaultInput: `select top 10 id, name from dbo.Users where isActive=1 order by createdAt desc;`,
  },
  {
    id: "sql-explain-helper",
    title: "SQL EXPLAIN Helper",
    description: "Makes EXPLAIN queries easier to read: formats the SQL and adds clause breaks.",
    keywords: ["sql explain", "explain analyze", "postgres explain", "sql query plan helper"],
    language: "sql",
    mode: "format",
    defaultInput: `explain analyze select u.id, u.name from users u join orders o on o.user_id=u.id where o.total>100 order by o.created_at desc;`,
  },
  {
    id: "json-to-sql",
    title: "JSON → SQL Converter",
    description: "Convert JSON array into INSERT statements (basic helper).",
    keywords: ["json to sql", "json insert generator", "convert json to sql", "sql insert from json"],
    language: "json",
    mode: "convert",
    defaultInput: `[
  { "id": 1, "name": "Alice", "active": true },
  { "id": 2, "name": "Bob", "active": false }
]`,
  },
];
