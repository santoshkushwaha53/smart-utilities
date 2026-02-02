// FILE: src/app/pages/dev-tools/code-beautifiers/tools/tool-registry.ts
import type { BeautifierTool } from "../types";

const JS_SAMPLE = `function  hello (name){console.log("hi",name)}\nhello("world")\n`;
const TS_SAMPLE = `type User={id:number;name:string}\nconst u:User={id:1,name:"A"}\n`;
const HTML_SAMPLE = `<div>   <span>hi</span> </div>\n<script>function  x(){return 1}</script>\n`;
const CSS_SAMPLE = `body{  margin:0;padding:0}\n.container{display:flex;gap:12px}\n`;
const SQL_SAMPLE = `select u.id,u.name from users u where u.id=1 order by u.name;`;

export const CODE_BEAUTIFIER_TOOLS: BeautifierTool[] = [
  {
    id: "js-formatter",
    title: "JavaScript Formatter",
    description: "Format JavaScript using Prettier (client-side).",
    language: "javascript",
    mode: "format",
    keywords: ["javascript formatter", "prettier", "beautify js", "format js"],
    defaultInput: JS_SAMPLE
  },
  {
    id: "js-minifier",
    title: "JavaScript Minifier",
    description: "Minify JavaScript using terser (client-side).",
    language: "javascript",
    mode: "minify",
    keywords: ["javascript minify", "terser", "minify js"],
    defaultInput: JS_SAMPLE
  },
  {
    id: "ts-formatter",
    title: "TypeScript Formatter",
    description: "Format TypeScript using Prettier (client-side).",
    language: "typescript",
    mode: "format",
    keywords: ["typescript formatter", "prettier", "format ts"],
    defaultInput: TS_SAMPLE
  },
  {
    id: "ts-minifier",
    title: "TypeScript Minifier",
    description: "Minify TypeScript (transpile-aware minify) using terser (client-side).",
    language: "typescript",
    mode: "minify",
    keywords: ["typescript minify", "terser", "minify ts"],
    defaultInput: TS_SAMPLE
  },
  {
    id: "html-formatter",
    title: "HTML Formatter",
    description: "Format HTML using Prettier (client-side).",
    language: "html",
    mode: "format",
    keywords: ["html formatter", "prettier", "format html"],
    defaultInput: HTML_SAMPLE
  },
  {
    id: "html-minifier",
    title: "HTML Minifier",
    description: "Minify HTML using html-minifier-terser (client-side).",
    language: "html",
    mode: "minify",
    keywords: ["html minify", "minify html"],
    defaultInput: HTML_SAMPLE
  },
  {
    id: "css-formatter",
    title: "CSS Formatter",
    description: "Format CSS using Prettier (client-side).",
    language: "css",
    mode: "format",
    keywords: ["css formatter", "prettier", "format css"],
    defaultInput: CSS_SAMPLE
  },
  {
    id: "css-minifier",
    title: "CSS Minifier",
    description: "Minify CSS using csso (client-side).",
    language: "css",
    mode: "minify",
    keywords: ["css minify", "csso", "minify css"],
    defaultInput: CSS_SAMPLE
  },
  {
    id: "sql-formatter",
    title: "SQL Formatter",
    description: "Format SQL using sql-formatter (MySQL / PostgreSQL / SQL Server).",
    language: "sql",
    mode: "format",
    keywords: ["sql formatter", "mysql formatter", "postgres formatter", "sql server formatter"],
    defaultInput: SQL_SAMPLE
  },

  // Stubs (client-only “official” accuracy is not practical; see page UI)
  {
    id: "csharp-formatter",
    title: "C# Formatter",
    description: "Stub. For 100% accuracy use CSharpier server-side or optional WASM later.",
    language: "csharp",
    mode: "format",
    keywords: ["csharp formatter", "csharpier"],
    defaultInput: "class  A{static void Main(){System.Console.WriteLine(\"hi\");}}"
  },
  {
    id: "java-formatter",
    title: "Java Formatter",
    description: "Stub. For 100% accuracy use google-java-format server-side or optional WASM later.",
    language: "java",
    mode: "format",
    keywords: ["java formatter", "google java format"],
    defaultInput: "class  A{public static void main(String[] args){System.out.println(\"hi\");}}"
  },
  {
    id: "python-formatter",
    title: "Python Formatter",
    description: "Stub. For 100% accuracy use Black server-side or optional Pyodide later.",
    language: "python",
    mode: "format",
    keywords: ["python formatter", "black formatter"],
    defaultInput: "def  f(x):\n  return  x+1\n"
  }
];