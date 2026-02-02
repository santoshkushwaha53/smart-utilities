/* =========================================================
   FILE: src/app/pages/dev-tools/code-beautifiers/code-beautifiers.page.ts
   (FULL REPLACE)
   ========================================================= */
import { AsyncPipe, NgFor, NgIf, UpperCasePipe } from "@angular/common";
import { Component, OnDestroy, OnInit, inject } from "@angular/core";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { Subscription } from "rxjs";
import { SeoService } from "../../shared/seo/seo.service";
import { CodeBeautifiersStore } from "./code-beautifiers.store";
import { DomSanitizer, SafeHtml } from "@angular/platform-browser";
import { CodeEditorComponent } from "../../../../shared/code-editor/code-editor.component";

type WorkerResponse =
  | { id: string; ok: true; code: string }
  | { id: string; ok: false; error: string };

type Lang = "javascript" | "typescript" | "html" | "css" | "sql" | "python" | "java" | "csharp";

// NOTE: keep this loose so it compiles even if DOM lib typings are missing
type AnyGlobals = any;

@Component({
  selector: "app-code-beautifiers-page",
  standalone: true,
  imports: [NgFor, NgIf, AsyncPipe, RouterLink, CodeEditorComponent, UpperCasePipe],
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

  ngOnInit(): void {
    this.initWorker();

    this.sub = this.route.paramMap.subscribe((pm) => {
      const toolId = pm.get("toolId");
      if (toolId) this.store.setActiveTool(toolId);

      this.resetCopyStates();
      this.applySeo();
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
      this.worker = new Worker(new URL("./worker/code-beautifier.worker.ts", import.meta.url), {
        type: "module",
      });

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
      this.store.setResult({ output: "", error: `Failed to start worker: ${String(e?.message ?? e)}` });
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
      this.store.setResult({ output: "", error: `postMessage failed: ${String(e?.message ?? e)}` });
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
      // 1) Clipboard API
      const writeText = this.g?.navigator?.clipboard?.writeText;
      if (writeText) {
        await writeText.call(this.g.navigator.clipboard, text);
        return true;
      }
    } catch {
      // continue to fallback
    }

    // 2) Fallback: textarea + execCommand('copy')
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

    // ✅ turn chip green + label "Copied"
    this.outputCopied = true;
  }

  async copyShareLink(): Promise<void> {
    const url = this.buildShareUrl();
    if (!url) return;

    const ok = await this.copyToClipboard(url);
    if (!ok) return;

    // ✅ turn chip green + label "Copied"
    this.linkCopied = true;
  }

  private base64UrlEncodeUtf8(input: string): string {
    // safest even without DOM typings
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

      const tree = this.router.createUrlTree(["/dev-tools/code-beautifiers", toolId], {
        queryParams: { i: encoded },
      });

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
    } catch {
      // ignore
    }
  }

  private extForLanguage(lang: Lang): string {
    switch (lang) {
      case "javascript":
        return "js";
      case "typescript":
        return "ts";
      case "html":
        return "html";
      case "css":
        return "css";
      case "sql":
        return "sql";
      case "python":
        return "py";
      case "java":
        return "java";
      case "csharp":
        return "cs";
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
      case "javascript":
        return "JavaScript";
      case "typescript":
        return "TypeScript";
      case "html":
        return "HTML";
      case "css":
        return "CSS";
      case "sql":
        return "SQL";
      case "python":
        return "Python";
      case "java":
        return "Java";
      case "csharp":
        return "C#";
    }
  }

  placeholderFor(lang: Lang): string {
    // ✅ avoids relying on UpperCasePipe if it breaks in some setups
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

  // ---------------- SEO ----------------

  private applySeo(): void {
    const st = this.store.snapshot;
    const tool = st.activeTool;

    const title = `${tool.title} | Smart Utilities`;
    const description = tool.description + " Fast, private formatting/minifying. No data leaves your browser.";

    this.seo.setPage({
      title,
      description,
      canonicalPath: `/dev-tools/code-beautifiers/${tool.id}`,
      keywords: tool.keywords,
      jsonLd: {
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        name: tool.title,
        applicationCategory: "DeveloperApplication",
        operatingSystem: "Web",
        description,
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      },
    });
  }
  goDevToolsHome(): void {
  void this.router.navigate(["/dev-tools"]);
}

}
