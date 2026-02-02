// FILE: src/app/pages/dev-tools/code-beautifiers/worker/code-beautifier.worker.ts
/// <reference lib="webworker" />

import type { BeautifierOptions, BeautifierLang } from "../types";

type WorkerRequest = {
  id: string;
  code: string;
  options: BeautifierOptions;
};

type WorkerResponse =
  | { id: string; ok: true; code: string }
  | { id: string; ok: false; error: string };

const postOk = (id: string, code: string) => postMessage({ id, ok: true, code } satisfies WorkerResponse);
const postErr = (id: string, error: string) =>
  postMessage({ id, ok: false, error } satisfies WorkerResponse);

type PrettierStandalone = { format(code: string, opts: any): string };

let prettierCached: PrettierStandalone | null = null;
let prettierPluginsCached: any[] | null = null;

async function loadPrettier(): Promise<{ prettier: PrettierStandalone; plugins: any[] }> {
  if (prettierCached && prettierPluginsCached) return { prettier: prettierCached, plugins: prettierPluginsCached };

  const prettierMod = await import("prettier/standalone");
  const babel = await import("prettier/plugins/babel");
  const estree = await import("prettier/plugins/estree");
  const html = await import("prettier/plugins/html");
  const postcss = await import("prettier/plugins/postcss");
  const typescript = await import("prettier/plugins/typescript");

  prettierCached = (prettierMod as any).default ?? (prettierMod as any);
  prettierPluginsCached = [babel, estree, html, postcss, typescript];

  return { prettier: prettierCached!, plugins: prettierPluginsCached! };
}

function prettierParser(lang: BeautifierLang): "babel" | "typescript" | "html" | "css" {
  switch (lang) {
    case "javascript":
      return "babel";
    case "typescript":
      return "typescript";
    case "html":
      return "html";
    case "css":
      return "css";
    default:
      throw new Error(`Prettier parser not available for: ${lang}`);
  }
}

async function formatWithPrettier(code: string, lang: BeautifierLang, opts: BeautifierOptions): Promise<string> {
  const { prettier, plugins } = await loadPrettier();
  const parser = prettierParser(lang);

  const cfg = opts.prettier ?? {};
  return prettier.format(code ?? "", {
    parser,
    plugins,
    printWidth: Number(cfg.printWidth ?? 100),
    tabWidth: Number(cfg.tabWidth ?? 2),
    useTabs: Boolean(cfg.useTabs ?? false),
    semi: Boolean(cfg.semi ?? true),
    singleQuote: Boolean(cfg.singleQuote ?? true),
  });
}

async function formatWithSqlFormatter(code: string, opts: BeautifierOptions): Promise<string> {
  const dialect = opts.sqlDialect ?? "postgresql";
  const language = dialect === "sqlserver" ? "tsql" : dialect;

  const mod = await import("sql-formatter");
  const formatFn: ((sql: string, cfg: any) => string) | undefined =
    (mod as any).format ?? (mod as any).default?.format;

  if (!formatFn) throw new Error("sql-formatter import failed.");

  return formatFn(code ?? "", {
    language,
    tabWidth: opts.prettier?.tabWidth ?? 2,
    keywordCase: "upper",
  });
}

async function minifyJsTs(code: string, opts: BeautifierOptions): Promise<string> {
  const mod = await import("terser");
  const minifyFn: any = (mod as any).minify ?? (mod as any).default?.minify;
  if (!minifyFn) throw new Error("terser import failed.");

  const pretty = Boolean(opts.minifyPretty ?? false);

  const r = await minifyFn(code ?? "", {
    module: Boolean(opts.jsModule ?? false),
    compress: pretty ? false : true,
    mangle: pretty ? false : true,
    format: { beautify: pretty },
  });

  if (!r?.code) throw new Error("Terser returned empty output.");
  return r.code;
}

async function minifyCss(code: string, opts: BeautifierOptions): Promise<string> {
  const mod = await import("csso");
  const cssoAny: any = (mod as any).default ?? (mod as any);
  if (!cssoAny?.minify) throw new Error("csso import failed.");

  const pretty = Boolean(opts.minifyPretty ?? false);
  const r = cssoAny.minify(code ?? "", { restructure: !pretty, comments: false });
  return r?.css ?? "";
}

async function minifyHtml(code: string, opts: BeautifierOptions): Promise<string> {
  const mod = await import("html-minifier-terser");
  const minifyFn: any = (mod as any).minify ?? (mod as any).default?.minify;
  if (!minifyFn) throw new Error("html-minifier-terser import failed.");

  const pretty = Boolean(opts.minifyPretty ?? false);

  return await minifyFn(code ?? "", {
    collapseWhitespace: !pretty,
    removeComments: true,
    removeRedundantAttributes: true,
    removeEmptyAttributes: true,
    keepClosingSlash: true,
    minifyCSS: false,
    minifyJS: false,
  });
}

/**
 * Deterministic brace/semicolon formatter for C#/Java.
 * Not a full AST formatter, but stable and runs 100% locally.
 */
function formatBraceLanguage(code: string, tabWidth: number): string {
  const indentUnit = " ".repeat(Math.max(1, Math.min(8, tabWidth || 2)));

  let out = "";
  let indent = 0;

  let inS = false; // '
  let inD = false; // "
  let inBT = false; // `
  let esc = false;

  let inLineComment = false;
  let inBlockComment = false;

  const pushNewline = () => {
    out = out.replace(/[ \t]+$/g, "");
    out += "\n" + indentUnit.repeat(Math.max(0, indent));
  };

  const isWs = (c: string) => c === " " || c === "\t" || c === "\n" || c === "\r";

  const src = (code ?? "").replace(/\r\n/g, "\n");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    const n = src[i + 1] ?? "";

    if (inLineComment) {
      out += c;
      if (c === "\n") {
        inLineComment = false;
        out += indentUnit.repeat(Math.max(0, indent));
      }
      continue;
    }

    if (inBlockComment) {
      out += c;
      if (c === "*" && n === "/") {
        out += n;
        i++;
        inBlockComment = false;
      }
      continue;
    }

    if (inS || inD || inBT) {
      out += c;
      if (esc) {
        esc = false;
        continue;
      }
      if (c === "\\") {
        esc = true;
        continue;
      }
      if (inS && c === "'") inS = false;
      else if (inD && c === '"') inD = false;
      else if (inBT && c === "`") inBT = false;
      continue;
    }

    // comment open
    if (c === "/" && n === "/") {
      out += "//";
      i++;
      inLineComment = true;
      continue;
    }
    if (c === "/" && n === "*") {
      out += "/*";
      i++;
      inBlockComment = true;
      continue;
    }

    // string open
    if (c === "'") {
      out += c;
      inS = true;
      continue;
    }
    if (c === '"') {
      out += c;
      inD = true;
      continue;
    }
    if (c === "`") {
      out += c;
      inBT = true;
      continue;
    }

    // normalize whitespace outside strings/comments
    if (isWs(c)) {
      // keep explicit newline as formatter newline
      if (c === "\n") pushNewline();
      else if (!out.endsWith(" ") && !out.endsWith("\n")) out += " ";
      continue;
    }

    if (c === "{") {
      out = out.replace(/[ \t]+$/g, "");
      out += " {";
      indent++;
      pushNewline();
      continue;
    }

    if (c === "}") {
      indent = Math.max(0, indent - 1);
      out = out.replace(/[ \t]+$/g, "");
      if (!out.endsWith("\n")) pushNewline();
      // remove extra indent added by pushNewline above, then add correct one
      out = out.replace(/\n[ \t]*$/g, "\n" + indentUnit.repeat(indent));
      out += "}";
      // if next is ; or , keep same line
      if (n !== ";" && n !== "," && n !== ")" && n !== "]") pushNewline();
      continue;
    }

    out += c;

    if (c === ";") {
      pushNewline();
      continue;
    }
  }

  // cleanup: remove trailing spaces and extra newlines
  out = out
    .split("\n")
    .map((l) => l.replace(/[ \t]+$/g, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trimEnd();

  return out + "\n";
}

/**
 * Deterministic Python whitespace formatter (safe local).
 * Keeps code structure, normalizes indentation and trailing spaces.
 */
function formatPython(code: string): string {
  const src = (code ?? "").replace(/\r\n/g, "\n");
  const lines = src.split("\n");

  const out: string[] = [];
  for (const raw of lines) {
    // keep empty lines
    if (!raw.trim()) {
      out.push("");
      continue;
    }

    // normalize tabs to 4 spaces, remove trailing spaces
    const line = raw.replace(/\t/g, "    ").replace(/[ \t]+$/g, "");

    // keep existing leading indentation (but normalize multiple-of-4)
    const m = /^([ ]+)(.*)$/.exec(line);
    if (!m) {
      out.push(line.trimEnd());
      continue;
    }

    const spaces = m[1].length;
    const level = Math.floor(spaces / 4);
    out.push("    ".repeat(level) + m[2]);
  }

  return out.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
}

async function run(req: WorkerRequest): Promise<string> {
  const { code, options } = req;

  const lang = options.language;
  const mode = options.mode;

  // FORMAT
  if (mode === "format") {
    if (lang === "sql") return await formatWithSqlFormatter(code, options);
    if (lang === "javascript" || lang === "typescript" || lang === "html" || lang === "css") {
      return await formatWithPrettier(code, lang, options);
    }

    // ✅ Now supported locally (no stub)
    if (lang === "csharp" || lang === "java") {
      return formatBraceLanguage(code, options.prettier?.tabWidth ?? 2);
    }
    if (lang === "python") {
      return formatPython(code);
    }

    throw new Error(`Format not supported for: ${lang}`);
  }

  // MINIFY (web only)
  if (mode === "minify") {
    if (lang === "javascript" || lang === "typescript") return await minifyJsTs(code, options);
    if (lang === "css") return await minifyCss(code, options);
    if (lang === "html") return await minifyHtml(code, options);
    throw new Error(`Minify not supported for: ${lang}`);
  }

  throw new Error(`Unknown mode: ${String(mode)}`);
}

addEventListener("message", (evt: MessageEvent<WorkerRequest>) => {
  const req = evt.data;

  (async () => {
    try {
      const out = await run(req);
      postOk(req.id, out);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      postErr(req.id, msg);
    }
  })();
});
