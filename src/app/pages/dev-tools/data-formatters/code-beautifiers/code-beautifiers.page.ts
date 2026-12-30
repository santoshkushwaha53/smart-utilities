/* =========================================================
   FILE: src/app/pages/dev-tools/code-beautifiers/code-beautifiers.page.ts
   (FULL REPLACE)
   ========================================================= */
import { AsyncPipe, NgFor, NgIf } from "@angular/common";
import { Component, OnDestroy, OnInit, inject } from "@angular/core";
import { ActivatedRoute, Router } from "@angular/router";
import { Subscription } from "rxjs";
import { SeoService } from "../../shared/seo/seo.service";
import { CodeBeautifiersStore } from "./code-beautifiers.store";
import { DomSanitizer, SafeHtml } from "@angular/platform-browser";
import { CodeEditorComponent } from "../../../../shared/code-editor/code-editor.component";

type WorkerResponse =
  | { id: string; ok: true; code: string }
  | { id: string; ok: false; error: string };

type Lang =
  | "javascript"
  | "typescript"
  | "html"
  | "css"
  | "sql"
  | "python"
  | "java"
  | "csharp";

// NOTE: keep this loose so it compiles even if DOM lib typings are missing
type AnyGlobals = any;

@Component({
  selector: "app-code-beautifiers-page",
  standalone: true,
  imports: [NgFor, NgIf, AsyncPipe, CodeEditorComponent],
  providers: [CodeBeautifiersStore],
  templateUrl: "./code-beautifiers.page.html",
  styleUrl: "./code-beautifiers.page.scss",
})
export class CodeBeautifiersPage implements OnInit, OnDestroy {
  private readonly store = inject(CodeBeautifiersStore);
  private readonly seo = inject(SeoService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly sanitizer = inject(DomSanitizer);

  readonly state$ = this.store.state$;

  readonly popularLanguages: readonly Lang[] = [
    "javascript",
    "typescript",
    "html",
    "css",
    "sql",
    "python",
    "java",
    "csharp",
  ];

  private worker?: Worker;
  private sub?: Subscription;
  private readonly pending = new Map<string, { timeoutId: ReturnType<typeof setTimeout> }>();

  // ✅ Copy/link visual state (NO alerts)
  outputCopied = false;
  linkCopied = false;

  // reset flags when content changes
  private lastOutput = "";
  private lastLink = "";

  // ✅ fullscreen editor
  fullscreen: null | "input" | "output" = null;

  // "globals" (kept as any so DOM typings aren't required)
  private readonly g: AnyGlobals = globalThis as AnyGlobals;

  // ✅ SEO: allow template to show tool details blocks (indexable content)
  get toolSeoContent(): { h2: string; bullets: string[]; paragraph: string } {
    const st = this.store.snapshot;
    return this.getSeoContentForTool(st.activeTool?.id ?? "", st.activeTool?.language as any, st.activeTool?.mode as any);
  }

  ngOnInit(): void {
    this.initWorker();

    this.sub = this.route.paramMap.subscribe((pm) => {
      const toolId = pm.get("toolId");
      if (toolId) this.store.setActiveTool(toolId);

      this.resetCopyStates();
      this.applySeo(); // ✅ uses current active tool
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
    this.terminateWorker();
    this.clearPending();
  }

  // ---------------- Worker lifecycle ----------------

  private initWorker(): void {
    this.terminateWorker();
    this.clearPending();

    try {
      this.worker = new Worker(
        new URL("./worker/code-beautifier.worker.ts", import.meta.url),
        { type: "module" }
      );

      this.worker.onmessage = (evt: MessageEvent<WorkerResponse>) => {
        const res = evt.data;
        const pend = this.pending.get(res.id);
        if (!pend) return;

        clearTimeout(pend.timeoutId);
        this.pending.delete(res.id);

        this.store.setBusy(false);

        if (res.ok) {
          this.store.setResult({ output: res.code });
          this.onOutputChanged(res.code ?? "");
        } else {
          this.store.setResult({ output: "", error: res.error });
          this.onOutputChanged("");
        }
      };

      this.worker.onmessageerror = () => this.failAllPending("Worker message error.");
      this.worker.onerror = (e: any) => {
        this.failAllPending(`Worker failed: ${e?.message || "unknown error"}`);
      };
    } catch (e: any) {
      this.worker = undefined;
      this.store.setBusy(false);
      this.store.setResult({
        output: "",
        error: `Failed to start worker: ${String(e?.message ?? e)}`,
      });
      this.onOutputChanged("");
    }
  }

  private terminateWorker(): void {
    if (this.worker) this.worker.terminate();
    this.worker = undefined;
  }

  private clearPending(): void {
    for (const [id, pend] of this.pending.entries()) {
      clearTimeout(pend.timeoutId);
      this.pending.delete(id);
    }
  }

  private failAllPending(error: string): void {
    this.clearPending();
    this.store.setBusy(false);
    this.store.setResult({ output: "", error });
    this.onOutputChanged("");
  }

  // ---------------- Navigation ----------------

  onPickTool(toolId: string): void {
    this.resetCopyStates();
    void this.router.navigate(["/dev-tools/code-beautifiers", toolId]);
  }

  onPickLanguage(lang: Lang): void {
    const st = this.store.snapshot;
    const tool =
      st.tools.find((t) => t.language === lang && t.mode === "format") ??
      st.tools.find((t) => t.language === lang) ??
      st.activeTool;

    this.resetCopyStates();
    void this.router.navigate(["/dev-tools/code-beautifiers", tool.id]);
  }

  // ---------------- Inputs ----------------

  onInputChange(v: string): void {
    this.store.setInput(v);
    this.onInputChanged();
  }

  onDialectChange(v: string): void {
    if (v === "mysql" || v === "postgresql" || v === "sqlserver") this.store.setSqlDialect(v as any);
    this.onInputChanged();
  }

  onPrettierNumber(key: "printWidth" | "tabWidth", raw: string): void {
    const n = Number(raw);
    if (!Number.isFinite(n)) return;
    this.store.setPrettierOption(key, n as any);
    this.onInputChanged();
  }

  onPrettierBool(key: "useTabs" | "semi" | "singleQuote", raw: boolean): void {
    this.store.setPrettierOption(key, raw as any);
    this.onInputChanged();
  }

  onMinifyPretty(v: boolean): void {
    this.store.setMinifyPretty(v);
    this.onInputChanged();
  }

  onJsModule(v: boolean): void {
    this.store.setJsModule(v);
    this.onInputChanged();
  }

  run(): void {
    const st = this.store.snapshot;

    if (!this.worker) this.initWorker();
    if (!this.worker) {
      this.store.setBusy(false);
      this.store.setResult({ output: "", error: "Worker not available." });
      this.onOutputChanged("");
      return;
    }

    this.store.setBusy(true);

    const id = this.g?.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;

    const timeoutId = setTimeout(() => {
      this.pending.delete(id);
      this.store.setBusy(false);
      this.store.setResult({
        output: "",
        error: "Timed out waiting for formatter worker. (Worker import/runtime error likely.)",
      });
      this.onOutputChanged("");
    }, 15000);

    this.pending.set(id, { timeoutId });

    try {
      this.worker.postMessage({
        id,
        code: st.input,
        options: st.options,
      });
    } catch (e: any) {
      clearTimeout(timeoutId);
      this.pending.delete(id);
      this.store.setBusy(false);
      this.store.setResult({
        output: "",
        error: `postMessage failed: ${String(e?.message ?? e)}`,
      });
      this.onOutputChanged("");
    }
  }

  // ---------------- Fullscreen editor ----------------

  openFullscreen(which: "input" | "output"): void {
    this.fullscreen = which;
  }

  closeFullscreen(): void {
    this.fullscreen = null;
  }

  // ---------------- Copy / Link (NO alerts, button becomes green + text changes) ----------------

  private async copyToClipboard(text: string): Promise<boolean> {
    try {
      const writeText = this.g?.navigator?.clipboard?.writeText;
      if (writeText) {
        await writeText.call(this.g.navigator.clipboard, text);
        return true;
      }
    } catch {}

    try {
      const doc = this.g?.document;
      if (!doc?.createElement || !doc?.body?.appendChild || !doc?.body?.removeChild) return false;

      const ta = doc.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      ta.style.top = "0";
      ta.style.opacity = "0";

      doc.body.appendChild(ta);
      ta.focus();
      ta.select();

      const ok = !!doc.execCommand?.("copy");
      doc.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }

  async copyOutput(): Promise<void> {
    const st = this.store.snapshot;
    if (!st.output) return;
    const ok = await this.copyToClipboard(st.output);
    if (!ok) return;
    this.outputCopied = true;
  }

  async copyShareLink(): Promise<void> {
    const url = this.buildShareUrl();
    if (!url) return;
    const ok = await this.copyToClipboard(url);
    if (!ok) return;
    this.linkCopied = true;
  }

  private base64UrlEncodeUtf8(input: string): string {
    const TextEncoderCtor = this.g?.TextEncoder;
    const btoaFn = this.g?.btoa;
    if (!TextEncoderCtor || !btoaFn) throw new Error("Encoding APIs not available.");

    const bytes = new TextEncoderCtor().encode(String(input ?? ""));
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    const b64 = btoaFn(bin);
    return String(b64).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }

  private buildShareUrl(): string | null {
    const st = this.store.snapshot;
    if (!st.input) return null;

    try {
      const encoded = this.base64UrlEncodeUtf8(st.input);
      const toolId = st.activeTool?.id ?? "code-beautifiers";

      const tree = this.router.createUrlTree(
        ["/dev-tools/code-beautifiers", toolId],
        { queryParams: { i: encoded } }
      );

      const path = this.router.serializeUrl(tree);
      const origin = this.g?.location?.origin ?? "";
      return `${origin}${path}`;
    } catch {
      return null;
    }
  }

  // ---------------- Download ----------------

  private downloadTextFile(filename: string, text: string): void {
    try {
      const BlobCtor = this.g?.Blob;
      const URLApi = this.g?.URL;
      const doc = this.g?.document;
      if (!BlobCtor || !URLApi?.createObjectURL || !URLApi?.revokeObjectURL || !doc?.createElement) return;

      const blob = new BlobCtor([text], { type: "text/plain;charset=utf-8" });
      const url = URLApi.createObjectURL(blob);

      const a = doc.createElement("a");
      a.href = url;
      a.download = filename;
      a.rel = "noopener";
      a.style.display = "none";

      doc.body?.appendChild?.(a);
      a.click();
      doc.body?.removeChild?.(a);

      URLApi.revokeObjectURL(url);
    } catch {}
  }

  private extForLanguage(lang: Lang): string {
    switch (lang) {
      case "javascript": return "js";
      case "typescript": return "ts";
      case "html": return "html";
      case "css": return "css";
      case "sql": return "sql";
      case "python": return "py";
      case "java": return "java";
      case "csharp": return "cs";
    }
  }

  downloadOutput(): void {
    const st = this.store.snapshot;
    if (!st.output) return;
    const ext = this.extForLanguage(st.activeTool.language as Lang);
    this.downloadTextFile(`smartutilities-${st.activeTool.id}-output.${ext}`, st.output);
  }

  downloadInput(): void {
    const st = this.store.snapshot;
    if (!st.input) return;
    const ext = this.extForLanguage(st.activeTool.language as Lang);
    this.downloadTextFile(`smartutilities-${st.activeTool.id}-input.${ext}`, st.input);
  }

  // ---------------- Reset logic (your requirement) ----------------

  private resetCopyStates(): void {
    this.outputCopied = false;
    this.linkCopied = false;
    this.lastOutput = this.store.snapshot.output ?? "";
    this.lastLink = this.buildShareUrl() ?? "";
  }

  private onOutputChanged(newOutput: string): void {
    if (newOutput !== this.lastOutput) {
      this.outputCopied = false;
      this.lastOutput = newOutput;
    }
  }

  private onInputChanged(): void {
    const nextLink = this.buildShareUrl() ?? "";
    if (nextLink !== this.lastLink) {
      this.linkCopied = false;
      this.lastLink = nextLink;
    }
  }

  // ---------------- Labels / Icons ----------------

  langLabel(lang: Lang): string {
    switch (lang) {
      case "javascript": return "JavaScript";
      case "typescript": return "TypeScript";
      case "html": return "HTML";
      case "css": return "CSS";
      case "sql": return "SQL";
      case "python": return "Python";
      case "java": return "Java";
      case "csharp": return "C#";
    }
  }

  placeholderFor(lang: Lang): string {
    return `Paste ${this.langLabel(lang)} here…`;
  }

  langIconSvg(lang: Lang): SafeHtml {
    const wrap = (inner: string) => `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"
           fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
        ${inner}
      </svg>
    `;

    let svg = "";
    switch (lang) {
      case "javascript":
        svg = wrap(`<path stroke-width="2" d="M7 17l3-10h4l3 10M9 13h6"/>`);
        break;
      case "typescript":
        svg = wrap(`<path stroke-width="2" d="M6 7h12v10H6V7z"/><path stroke-width="2" d="M10 10h4M12 10v7"/>`);
        break;
      case "html":
        svg = wrap(`<path stroke-width="2" d="M6 4h12l-1 16-5 2-5-2L6 4z"/><path stroke-width="2" d="M9 8h6M9 12h6M9 16h6"/>`);
        break;
      case "css":
        svg = wrap(`<path stroke-width="2" d="M6 4h12l-1 16-5 2-5-2L6 4z"/><path stroke-width="2" d="M9 8h6M9 12h4M9 16h5"/>`);
        break;
      case "sql":
        svg = wrap(`<path stroke-width="2" d="M12 2c4 0 8 1 8 3s-4 3-8 3-8-1-8-3 4-3 8-3z"/><path stroke-width="2" d="M4 5v6c0 2 4 3 8 3s8-1 8-3V5"/>`);
        break;
      case "python":
        svg = wrap(`<path stroke-width="2" d="M9 4h6a3 3 0 013 3v4H9a3 3 0 01-3-3V7a3 3 0 013-3z"/><path stroke-width="2" d="M15 20H9a3 3 0 01-3-3v-4h9a3 3 0 013 3v1a3 3 0 01-3 3z"/>`);
        break;
      case "java":
        svg = wrap(`<path stroke-width="2" d="M8 19c2 1 6 1 8 0"/><path stroke-width="2" d="M9 15c2 1 4 1 6 0"/><path stroke-width="2" d="M12 3c2 2-2 3 0 5s-2 3 0 5"/>`);
        break;
      case "csharp":
        svg = wrap(`<path stroke-width="2" d="M10 7a5 5 0 100 10"/><path stroke-width="2" d="M14 10h4M14 14h4"/>`);
        break;
    }

    return this.sanitizer.bypassSecurityTrustHtml(svg);
  }

  uiIcon(kind: "copy" | "link" | "download" | "check" | "expand" | "minimize"): SafeHtml {
    const wrap = (inner: string) => `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"
           fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
        ${inner}
      </svg>
    `;

    const svg =
      kind === "copy"
        ? wrap(`<path stroke-width="2" d="M9 9h10v10H9z"/><path stroke-width="2" d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>`)
        : kind === "download"
        ? wrap(`<path stroke-width="2" d="M12 3v10"/><path stroke-width="2" d="M8 9l4 4 4-4"/><path stroke-width="2" d="M4 17v3h16v-3"/>`)
        : kind === "check"
        ? wrap(`<path stroke-width="2" d="M20 6L9 17l-5-5"/>`)
        : kind === "expand"
        ? wrap(`<path stroke-width="2" d="M8 3H3v5"/><path stroke-width="2" d="M3 3l7 7"/><path stroke-width="2" d="M16 21h5v-5"/><path stroke-width="2" d="M21 21l-7-7"/>`)
        : kind === "minimize"
        ? wrap(`<path stroke-width="2" d="M4 14h6v6"/><path stroke-width="2" d="M4 20l7-7"/><path stroke-width="2" d="M20 10h-6V4"/><path stroke-width="2" d="M20 4l-7 7"/>`)
        : wrap(`<path stroke-width="2" d="M10 13a5 5 0 0 1 0-7l1-1a5 5 0 0 1 7 7l-1 1"/><path stroke-width="2" d="M14 11a5 5 0 0 1 0 7l-1 1a5 5 0 0 1-7-7l1-1"/>`);

    return this.sanitizer.bypassSecurityTrustHtml(svg);
  }

  get heading(): string {
    return this.store.snapshot.activeTool?.title ?? "Code Beautifiers";
  }

  // ---------------- SEO (PRODUCTION READY) ----------------

  private applySeo(): void {
    const st = this.store.snapshot;
    const tool = st.activeTool;

    const origin = this.g?.location?.origin ?? "";
    const baseTitle = "SmartUtilities";
    const toolTitle = tool?.title ?? "Code Beautifiers";
    const canonicalPath = `/dev-tools/code-beautifiers/${tool?.id ?? "code-beautifiers"}`;
    const canonicalUrl = origin ? `${origin}${canonicalPath}` : canonicalPath;

    const langLabel = this.langLabel(tool.language as any);
    const modeLabel = tool.mode === "minify" ? "Minify" : "Format";

    // ✅ Long, real, SEO-friendly description (AdSense reviewers also like this)
    const seoText = this.getSeoTextForTool(tool.id, tool.language as any, tool.mode as any);

    // ✅ Strong keyword set per tool + generic variants
    const keywords = this.buildKeywords(tool.id, tool.language as any, tool.mode as any, tool.keywords ?? []);

    // ✅ FAQ must match visible FAQ on page (keep stable)
    const faq = this.buildFaqForTool(tool.language as any, tool.mode as any);

    this.seo.setPage({
      title: seoText.title,
      description: seoText.description,
      canonicalPath,
      keywords,
      jsonLd: {
        "@context": "https://schema.org",
        "@graph": [
          // Website entity + SearchAction
          {
            "@type": "WebSite",
            name: baseTitle,
            url: origin || "/",
            potentialAction: {
              "@type": "SearchAction",
              target: `${origin || ""}/tools?query={search_term_string}`,
              "query-input": "required name=search_term_string",
            },
          },

          // Breadcrumbs
          {
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: origin ? `${origin}/` : "/" },
              { "@type": "ListItem", position: 2, name: "Dev Tools", item: origin ? `${origin}/dev-tools` : "/dev-tools" },
              { "@type": "ListItem", position: 3, name: "Code Beautifiers", item: origin ? `${origin}/dev-tools/code-beautifiers` : "/dev-tools/code-beautifiers" },
              { "@type": "ListItem", position: 4, name: toolTitle, item: canonicalUrl },
            ],
          },

          // Tool application schema
          {
            "@type": "SoftwareApplication",
            name: seoText.appName,
            applicationCategory: "DeveloperApplication",
            operatingSystem: "Web",
            description: seoText.description,
            isAccessibleForFree: true,
            offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
            url: canonicalUrl,
            featureList: seoText.features,
          },

          // List all tools on this page so crawlers see them
          {
            "@type": "ItemList",
            name: "Code Beautifier Tools",
            itemListElement: (st.tools ?? []).map((t, idx) => ({
              "@type": "ListItem",
              position: idx + 1,
              name: t.title,
              url: origin ? `${origin}/dev-tools/code-beautifiers/${t.id}` : `/dev-tools/code-beautifiers/${t.id}`,
            })),
          },

          // FAQ schema
          {
            "@type": "FAQPage",
            mainEntity: faq.map((x) => ({
              "@type": "Question",
              name: x.q,
              acceptedAnswer: { "@type": "Answer", text: x.a },
            })),
          },
        ],
      },
    });
  }

  private buildKeywords(toolId: string, language: Lang, mode: "format" | "minify", toolKeywords: string[]): string[] {
    const lang = this.langLabel(language);
    const isMin = mode === "minify";

    const base = [
      "SmartUtilities",
      "developer tools",
      "online tools",
      "code beautifier",
      "code formatter",
      "code minifier",
      "format code online",
      "minify code online",
      "beautify code online",
      "privacy first",
      "no upload",
      "runs locally",
      "in browser",
      "web worker",
      `${lang} tool`,
      `${lang} online`,
      `${lang} formatter`,
      `${lang} beautifier`,
      `${lang} minifier`,
      isMin ? `${lang} minify` : `${lang} format`,
      toolId,
    ];

    // Add common intent variants (helps SEO)
    const variants =
      language === "sql"
        ? ["SQL formatter online", "format SQL online", "SQL beautifier", "PostgreSQL formatter", "MySQL formatter", "SQL Server formatter"]
        : language === "html"
        ? ["HTML formatter online", "beautify HTML", "minify HTML", "HTML minifier online"]
        : language === "css"
        ? ["CSS formatter online", "beautify CSS", "minify CSS", "CSS minifier online"]
        : language === "typescript"
        ? ["TypeScript formatter online", "TS formatter", "minify TypeScript", "beautify TypeScript"]
        : language === "javascript"
        ? ["JavaScript formatter online", "JS formatter", "minify JavaScript", "beautify JavaScript"]
        : language === "python"
        ? ["Python formatter online", "beautify Python", "Python code formatter"]
        : language === "java"
        ? ["Java formatter online", "beautify Java", "Java code formatter"]
        : ["C# formatter online", "beautify C#", "C# code formatter"];

    return Array.from(new Set([...(toolKeywords ?? []), ...base, ...variants]));
  }

  private getSeoTextForTool(toolId: string, language: Lang, mode: "format" | "minify"): {
    title: string;
    description: string;
    appName: string;
    features: string[];
  } {
    const baseTitle = "SmartUtilities";
    const lang = this.langLabel(language);
    const isMin = mode === "minify";

    // Highly SEO-friendly page titles (55–65 chars style)
    const title = isMin
      ? `${lang} Minifier Online — Fast, Private | ${baseTitle}`
      : `${lang} Formatter / Beautifier — Fast, Private | ${baseTitle}`;

    // Long description (AdSense + SEO)
    const description =
      isMin
        ? `Minify ${lang} code instantly in your browser. This ${lang} minifier removes extra whitespace and produces compact output for quick size checks and sharing. No uploads — your code stays on your device. Copy results, download files, or share a reproducible link.`
        : `Format and beautify ${lang} code instantly in your browser. This ${lang} formatter applies clean indentation and readable structure for reviews, debugging, and reuse. No uploads — privacy-first. Copy output, download as a file, or share a reproducible link that opens the same input.`;

    const features = [
      ` ${isMin ? "Minify" : "Format"} ${lang} locally in the browser`,
      "No uploads (privacy-first)",
      "Fast Web Worker processing",
      "Copy output to clipboard",
      "Download input/output as files",
      "Share link with encoded input",
      "Fullscreen editor mode",
    ];

    // Tool-specific improvement
    if (language === "sql") features.push("Choose SQL dialect: PostgreSQL, MySQL, SQL Server");
    if (language === "html" && isMin) features.push("Safe HTML minify without Node-only dependencies");

    return { title, description, appName: `${lang} ${isMin ? "Minifier" : "Formatter"}`, features };
  }

  private getSeoContentForTool(toolId: string, language: Lang, mode: "format" | "minify"): {
    h2: string;
    paragraph: string;
    bullets: string[];
  } {
    const lang = this.langLabel(language);
    const isMin = mode === "minify";

    const h2 = isMin ? `${lang} Minifier (Browser-based)` : `${lang} Formatter / Beautifier (Browser-based)`;

    const paragraph =
      isMin
        ? `Use this ${lang} minifier to create compact output for faster sharing and quick size checks. Everything runs locally in your browser — your code never gets uploaded.`
        : `Use this ${lang} formatter to beautify code with consistent indentation and structure. It’s ideal for cleaning pasted snippets, code reviews, and debugging — and it runs locally in your browser.`;

    const bullets: string[] = [
      isMin ? `Minify ${lang} to reduce whitespace and size.` : `Beautify ${lang} for clean, readable formatting.`,
      "Runs locally (privacy-first) — no uploads.",
      "Copy output instantly or download as a file.",
      "Share a link that opens the same input again.",
    ];

    if (language === "sql") bullets.push("Choose PostgreSQL / MySQL / SQL Server dialect formatting.");
    if (language === "html" && isMin) bullets.push("HTML minify uses a browser-safe fallback (no Node-only libs).");

    return { h2, paragraph, bullets };
  }

  private buildFaqForTool(language: Lang, mode: "format" | "minify"): Array<{ q: string; a: string }> {
    const lang = this.langLabel(language);
    const isMin = mode === "minify";

    const faq: Array<{ q: string; a: string }> = [
      {
        q: `Is my ${lang} code uploaded to a server?`,
        a: `No. This tool runs locally in your browser using a Web Worker. Your code is not uploaded.`,
      },
      {
        q: `What does ${isMin ? "Minify" : "Format"} do?`,
        a: isMin
          ? `Minify removes extra whitespace and produces compact output. It’s useful for quick size checks and compact snippets.`
          : `Format beautifies code by applying consistent indentation and readable structure.`,
      },
      {
        q: `Can I download the output?`,
        a: `Yes. Use the Save button to download Input or Output as a file.`,
      },
      {
        q: `How does the share link work?`,
        a: `The Link button encodes your input into the URL so the same tool opens with the same input. This helps share reproducible examples.`,
      },
      {
        q: `Is this tool free to use?`,
        a: `Yes. SmartUtilities tools are free to use.`,
      },
    ];

    if (language === "sql") {
      faq.push({
        q: "Which SQL dialects are supported?",
        a: "You can choose PostgreSQL, MySQL, or SQL Server from the Dialect dropdown.",
      });
    }
    if (language === "html" && isMin) {
      faq.push({
        q: "Is HTML minify safe in the browser?",
        a: "Yes. HTML minify runs using a browser-safe minifier approach (no Node-only dependencies required).",
      });
    }

    return faq;
  }

  goDevToolsHome(): void {
    void this.router.navigate(["/dev-tools"]);
  }
}
