import { AsyncPipe, NgFor, NgIf } from "@angular/common";
import { Component, OnDestroy, OnInit, inject } from "@angular/core";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { Subscription } from "rxjs";
import { SeoService } from "../shared/seo/seo.service";
import { DbQueryStore } from "./tools/db-query.store";
import { DomSanitizer, SafeHtml } from "@angular/platform-browser";
import { CodeEditorComponent } from "../../../shared/code-editor/code-editor.component";
import type { SqlDialect } from "./types";

type WorkerResponse =
  | { id: string; ok: true; code: string }
  | { id: string; ok: false; error: string };

@Component({
  selector: "app-db-query-page",
  standalone: true,
  imports: [NgFor, NgIf, AsyncPipe, RouterLink, CodeEditorComponent],
  providers: [DbQueryStore],
  templateUrl: "./db-query.page.html",
  styleUrl: "./db-query.page.scss",
})
export class DbQueryPage implements OnInit, OnDestroy {
  private readonly store = inject(DbQueryStore);
  private readonly seo = inject(SeoService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly sanitizer = inject(DomSanitizer);

  readonly state$ = this.store.state$;

  private worker?: Worker;
  private sub?: Subscription;
  private readonly pending = new Map<string, { timeoutId: ReturnType<typeof setTimeout> }>();

  outputCopied = false;
  linkCopied = false;

  expandInput = false;
  expandOutput = false;

  private lastOutput = "";
  private lastLink = "";

  // ✅ safest: no DOM typings needed
  private readonly G: any = globalThis as any;

  ngOnInit(): void {
    this.initWorker();

    this.sub = this.route.paramMap.subscribe((pm) => {
      const toolId = pm.get("toolId");
      if (toolId) this.store.setActiveTool(toolId);

      this.outputCopied = false;
      this.linkCopied = false;
      this.expandInput = false;
      this.expandOutput = false;

      this.resetCopyStates();
      this.applySeo();
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
    this.disposeWorker();
    this.clearPending();
  }

  private initWorker(): void {
    this.disposeWorker();
    this.clearPending();

    this.worker = new Worker(new URL("./worker/db-query.worker.ts", import.meta.url), { type: "module" });

    this.worker.onmessage = (evt: MessageEvent<WorkerResponse>) => {
      const res = evt.data;
      const pend = this.pending.get(res.id);
      if (!pend) return;

      clearTimeout(pend.timeoutId);
      this.pending.delete(res.id);

      if (res.ok) {
        this.store.setResult({ output: res.code });
        this.onOutputChanged(res.code ?? "");
      } else {
        this.store.setResult({ output: "", error: res.error });
        this.onOutputChanged("");
      }
    };

    this.worker.onerror = (e) => {
      this.failAllPending(`Worker failed: ${(e as ErrorEvent).message || "unknown error"}`);
    };
  }

  private disposeWorker(): void {
    if (this.worker) this.worker.terminate();
    this.worker = undefined;
  }

  private clearPending(): void {
    for (const [id, p] of this.pending.entries()) {
      clearTimeout(p.timeoutId);
      this.pending.delete(id);
    }
  }

  private failAllPending(error: string): void {
    this.clearPending();
    this.store.setResult({ output: "", error });
    this.onOutputChanged("");
  }

  onPickTool(toolId: string): void {
    void this.router.navigate(["/dev-tools/db-query", toolId]);
  }

  onInputChange(v: string): void {
    this.store.setInput(v);
    this.onInputChanged();
  }

  onDialectChange(v: string): void {
    if (v === "mysql" || v === "postgresql" || v === "sqlserver") this.store.setSqlDialect(v as SqlDialect);
    this.onInputChanged();
  }

  onTableNameChange(v: string): void {
    this.store.setTableName(v);
    this.onInputChanged();
  }

  onSchemaNameChange(v: string): void {
    this.store.setSchemaName(v);
    this.onInputChanged();
  }

  run(): void {
    const st = this.store.snapshot;

    if (!this.worker) this.initWorker();
    if (!this.worker) {
      this.store.setResult({ output: "", error: "Worker not available." });
      return;
    }

    this.store.setBusy(true);

    const id = this.G.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;

    const timeoutId = setTimeout(() => {
      this.pending.delete(id);
      this.store.setResult({ output: "", error: "Timed out waiting for worker." });
      this.onOutputChanged("");
    }, 15000);

    this.pending.set(id, { timeoutId });

    this.worker.postMessage({
      id,
      code: st.input,
      options: st.options,
    });
  }

  // =========================
  // Expand / Collapse
  // =========================
  toggleExpand(which: "input" | "output"): void {
    if (which === "input") {
      this.expandInput = !this.expandInput;
      if (this.expandInput) this.expandOutput = false;
    } else {
      this.expandOutput = !this.expandOutput;
      if (this.expandOutput) this.expandInput = false;
    }
  }

  // =========================
  // Copy / Link
  // =========================
 // =========================
// Copy helper (clipboard + fallback)
// =========================
private async copyText(text: string): Promise<boolean> {
  try {
    const nav = this.G.navigator;
    const clip = nav?.clipboard;

    // ✅ Modern clipboard (requires https or localhost)
    if (clip?.writeText) {
      await clip.writeText(text);
      return true;
    }
  } catch {
    // fall through to fallback
  }

  // ✅ Fallback copy (works more widely)
  try {
    const doc = this.G.document;
    if (!doc?.createElement) return false;

    const ta = doc.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    ta.style.top = "0";
    doc.body?.appendChild?.(ta);
    ta.select();
    ta.setSelectionRange?.(0, ta.value.length);

    const ok = doc.execCommand?.("copy") ?? false;
    ta.remove?.();
    return !!ok;
  } catch {
    return false;
  }
}


  async copyOutput(): Promise<void> {
    const st = this.store.snapshot;
    if (!st.output) return;
    const ok = await this.copyText(st.output);
    if (!ok) return;
    this.outputCopied = true;
    setTimeout(() => (this.outputCopied = false), 1200);
  }

  async copyLink(): Promise<void> {
    const url = this.buildShareUrl();
    if (!url) return;
    const ok = await this.copyText(url);
    if (!ok) return;
    this.linkCopied = true;
    setTimeout(() => (this.linkCopied = false), 1200);
  }

  private base64UrlEncodeUtf8(input: string): string {
    const bytes = new TextEncoder().encode(input);
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    const b64 = btoa(bin);
    return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }

  private buildShareUrl(): string | null {
  const st = this.store.snapshot;
  if (!st.input) return null;

  const encoded = this.base64UrlEncodeUtf8(st.input);
  const toolId = st.activeTool?.id ?? "sql-beautifier";

  const tree = this.router.createUrlTree(["/dev-tools/db-query", toolId], {
    queryParams: { i: encoded },
  });

  const path = this.router.serializeUrl(tree);

  // ✅ Works in more cases (SSR / origin missing / file://)
  const loc = this.G.location;
  const origin =
    loc?.origin && loc.origin !== "null"
      ? loc.origin
      : `${loc?.protocol ?? "https:"}//${loc?.host ?? "localhost"}`;

  return `${origin}${path}`;
}
async onPickFile(fileInput: any): Promise<void> {
  try {
    const file = fileInput?.files?.[0];
    if (!file) return;

    const maxBytes = 2 * 1024 * 1024; // 2MB
    if (file.size > maxBytes) {
      this.store.setResult({ output: "", error: "File too large (max 2MB)." });
      return;
    }

    const text = await file.text();
    this.store.setInput(text);
    this.onInputChanged();

    fileInput.value = "";
  } catch {
    this.store.setResult({ output: "", error: "Could not read file." });
  }
}


  goDevToolsHome(): void {
    void this.router.navigate(["/dev-tools"]);
  }

  private resetCopyStates(): void {
    this.outputCopied = false;
    this.linkCopied = false;
    this.lastOutput = this.store.snapshot.output ?? "";
    this.lastLink = this.buildShareUrl() ?? "";
  }

  private onOutputChanged(next: string): void {
    if (next !== this.lastOutput) {
      this.outputCopied = false;
      this.lastOutput = next;
    }
  }

  private onInputChanged(): void {
    const nextLink = this.buildShareUrl() ?? "";
    if (nextLink !== this.lastLink) {
      this.linkCopied = false;
      this.lastLink = nextLink;
    }
  }

  // =========================
  // Download
  // =========================
  async downloadOutput(): Promise<void> {
    const st = this.store.snapshot;
    if (!st.output) return;
    await this.saveTextFile(st.output, this.getOutputFileName());
  }

  async downloadInput(): Promise<void> {
    const st = this.store.snapshot;
    if (!st.input) return;
    await this.saveTextFile(st.input, this.getInputFileName());
  }

  private getOutputFileName(): string {
    const toolId = this.store.snapshot.activeTool?.id ?? "output";
    return `smartutilities-${toolId}.sql`;
  }

  private getInputFileName(): string {
    const st = this.store.snapshot;
    const toolId = st.activeTool?.id ?? "input";
    const ext = st.activeTool?.language === "json" ? "json" : "sql";
    return `smartutilities-${toolId}.${ext}`;
  }

  private async saveTextFile(content: string, fileName: string): Promise<void> {
    // ✅ File System Access API (Chrome/Edge)
    try {
      const picker = this.G.showSaveFilePicker;
      if (picker) {
        const handle = await picker({
          suggestedName: fileName,
          types: [
            { description: "Text", accept: { "text/plain": [".txt", ".sql", ".json"] } },
          ],
        });
        const writable = await handle.createWritable();
        await writable.write(content);
        await writable.close();
        return;
      }
    } catch {
      // ignore and fallback
    }

    // ✅ Fallback: Blob URL + anchor click
    const BlobCtor = this.G.Blob;
    const URLCtor = this.G.URL;
    const doc = this.G.document;

    if (!BlobCtor || !URLCtor || !doc?.createElement) return;

    const blob = new BlobCtor([content], { type: "text/plain;charset=utf-8" });
    const url = URLCtor.createObjectURL(blob);

    try {
      const a = doc.createElement("a");
      a.href = url;
      a.download = fileName;
      a.rel = "noopener";
      a.style.display = "none";
      doc.body?.appendChild?.(a);
      a.click();
      a.remove?.();
    } finally {
      URLCtor.revokeObjectURL(url);
    }
  }

  // =========================
  // Icons
  // =========================
  uiIcon(kind: "copy" | "link" | "check" | "db" | "download" | "expand" | "play" | "upload"): SafeHtml {
    const wrap = (inner: string) => `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"
           fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
        ${inner}
      </svg>
    `;

    const svg =
      kind === "db"
        ? wrap(`<path stroke-width="2" d="M12 2c4 0 8 1 8 3s-4 3-8 3-8-1-8-3 4-3 8-3z"/><path stroke-width="2" d="M4 5v6c0 2 4 3 8 3s8-1 8-3V5"/>`)
        : kind === "copy"
        ? wrap(`<path stroke-width="2" d="M9 9h10v10H9z"/><path stroke-width="2" d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>`)
        : kind === "check"
        ? wrap(`<path stroke-width="2" d="M20 6L9 17l-5-5"/>`)
        : kind === "download"
        ? wrap(`<path stroke-width="2" d="M12 3v10"/><path stroke-width="2" d="M7 10l5 5 5-5"/><path stroke-width="2" d="M5 21h14"/>`)
        : kind === "expand"
        ? wrap(`<path stroke-width="2" d="M8 3H3v5"/><path stroke-width="2" d="M3 3l7 7"/><path stroke-width="2" d="M16 21h5v-5"/><path stroke-width="2" d="M21 21l-7-7"/>`)
        : kind === "play"
        ? wrap(`<path stroke-width="2" d="M8 5l12 7-12 7z"/>`)
        : wrap(`<path stroke-width="2" d="M10 13a5 5 0 0 1 0-7l1-1a5 5 0 0 1 7 7l-1 1"/><path stroke-width="2" d="M14 11a5 5 0 0 1 0 7l-1 1a5 5 0 0 1-7-7l1-1"/>`);

    return this.sanitizer.bypassSecurityTrustHtml(svg);
  }
  
// =========================
// Vertical resize (Input height vs Output height)
// =========================
private vDragging = false;
private vStartY = 0;
private vStartTop = 0;

// Input takes more height by default
splitTopPct = 58;

startVDrag(ev: any): void {
  if (this.expandInput || this.expandOutput) return;

  this.vDragging = true;

  const pt = ev?.touches?.[0] ?? ev;
  this.vStartY = Number(pt?.clientY ?? 0);
  this.vStartTop = this.splitTopPct;

  const G: any = globalThis as any;
  G.addEventListener?.("mousemove", this.onVDragMove, { passive: false });
  G.addEventListener?.("mouseup", this.onVDragEnd, { passive: true });
  G.addEventListener?.("touchmove", this.onVDragMove, { passive: false });
  G.addEventListener?.("touchend", this.onVDragEnd, { passive: true });
}

private onVDragMove = (ev: any): void => {
  if (!this.vDragging) return;
  ev?.preventDefault?.();

  const pt = ev?.touches?.[0] ?? ev;
  const y = Number(pt?.clientY ?? 0);

  const dy = y - this.vStartY;

  const G: any = globalThis as any;
  const vh = Number(G?.innerHeight ?? 800);

  const deltaPct = (dy / vh) * 100;
  let next = this.vStartTop + deltaPct;

  // clamp: keep both panels usable
  next = Math.max(30, Math.min(75, next));

  this.splitTopPct = next;

  const doc = this.G?.document ?? G?.document;
  const hostEl = doc?.querySelector?.("app-db-query-page");
  hostEl?.style?.setProperty?.("--splitTop", `${this.splitTopPct}%`);
};

private onVDragEnd = (): void => {
  if (!this.vDragging) return;
  this.vDragging = false;

  const G: any = globalThis as any;
  G.removeEventListener?.("mousemove", this.onVDragMove);
  G.removeEventListener?.("mouseup", this.onVDragEnd);
  G.removeEventListener?.("touchmove", this.onVDragMove);
  G.removeEventListener?.("touchend", this.onVDragEnd);
};

  // =========================
  // SEO
  // =========================
  private applySeo(): void {
    const st = this.store.snapshot;
    const tool = st.activeTool;

    const title = `${tool.title} – SQL Formatter, Query Tools (PostgreSQL, SQL Server) | SmartUtilities`;

    const description =
      "Free in-browser Database & Query Utilities: SQL beautifier, PostgreSQL formatter, SQL Server T-SQL formatter, EXPLAIN helper, and JSON→SQL converter. Fast, private, no uploads.";

    this.seo.setPage({
      title,
      description,
      canonicalPath: `/dev-tools/db-query/${tool.id}`,
      keywords: [
        ...tool.keywords,
        "sql formatter",
        "postgresql formatter",
        "tsql formatter",
        "explain analyze formatter",
        "json to sql",
        "database query tools",
      ],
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
  
}
