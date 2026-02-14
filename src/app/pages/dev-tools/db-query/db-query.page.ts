import { AsyncPipe, NgFor, NgIf } from "@angular/common";
import { Component, ElementRef, OnDestroy, OnInit, ViewChild, inject } from "@angular/core";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { Subscription } from "rxjs";
import { DomSanitizer, SafeHtml } from "@angular/platform-browser";

import { SeoService } from "../shared/seo/seo.service";
import { DbQueryStore } from "./tools/db-query.store";
import { CodeEditorComponent } from "../../../shared/code-editor/code-editor.component";
import type { DbQueryOptions, SqlDialect } from "./types";
import { TrustHeroService } from "../../../shared/trust-hero/trust-hero.service";
import { effect } from "@angular/core";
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

  analysis: { tables: string[]; joins: string[]; aliases: string[]; warnings: string[] } | null = null;

  /** ✅ Global safe ref */
  private readonly G: any = globalThis as any;
// Update financeSlugs
private trustHero = inject(TrustHeroService);
  // Wrap toggles
  inputWrap = false;
  outputWrap = true;

  // Copy states
  outputCopied = false;
  linkCopied = false;

  // Expand states
  expandInput = false;
  expandOutput = false;

  private lastOutput = "";
  private lastLink = "";

  // Worker
  private worker?: Worker;
  private sub?: Subscription;
  private readonly pending = new Map<string, { timeoutId: ReturnType<typeof setTimeout> }>();

  // =========================
  // Split resize
  // =========================
  @ViewChild("editorsWrap", { static: false }) editorsWrap?: ElementRef<HTMLElement>;
  splitTopPct = 58;

  private vDragging = false;
  private vStartY = 0;
  private vStartTop = 58;

  startVDrag(ev: any): void {
    if (this.expandInput || this.expandOutput) return;

    this.vDragging = true;
    const pt = ev?.touches?.[0] ?? ev;
    this.vStartY = Number(pt?.clientY ?? 0);
    this.vStartTop = this.splitTopPct;

    this.G.addEventListener?.("mousemove", this.onVDragMove, { passive: false });
    this.G.addEventListener?.("mouseup", this.onVDragEnd, { passive: true });
    this.G.addEventListener?.("touchmove", this.onVDragMove, { passive: false });
    this.G.addEventListener?.("touchend", this.onVDragEnd, { passive: true });
  }

  private onVDragMove = (ev: any): void => {
    if (!this.vDragging) return;
    ev?.preventDefault?.();

    const pt = ev?.touches?.[0] ?? ev;
    const y = Number(pt?.clientY ?? 0);
    const dy = y - this.vStartY;

    // Use actual wrapper height so dragging works even inside a page container
    const h = this.editorsWrap?.nativeElement?.getBoundingClientRect?.().height ?? 650;

    const deltaPct = (dy / h) * 100;
    let next = this.vStartTop + deltaPct;

    // clamp
    next = Math.max(20, Math.min(82, next));
    this.splitTopPct = next;
  };

  private onVDragEnd = (): void => {
    if (!this.vDragging) return;
    this.vDragging = false;

    this.G.removeEventListener?.("mousemove", this.onVDragMove);
    this.G.removeEventListener?.("mouseup", this.onVDragEnd);
    this.G.removeEventListener?.("touchmove", this.onVDragMove);
    this.G.removeEventListener?.("touchend", this.onVDragEnd);
  };

  // =========================
  // Options setter used by template
  // =========================
  setOpt(key: keyof DbQueryOptions, value: any): void {
    this.store.setOption(key, value);
    this.onInputChanged();
  }

  toggleInputWrap(): void {
    this.inputWrap = !this.inputWrap;
  }

  toggleOutputWrap(): void {
    this.outputWrap = !this.outputWrap;
  }

  // =========================
  // Lifecycle
  // =========================
  ngOnInit(): void {
    this.initWorker();

    this.sub = this.route.paramMap.subscribe((pm) => {
      const toolId = pm.get("toolId");
      if (toolId) this.store.setActiveTool(toolId);

      this.outputCopied = false;
      this.linkCopied = false;
      this.expandInput = false;
      this.expandOutput = false;
      this.analysis = null;

      this.resetCopyStates();
      this.applySeo();
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
    this.disposeWorker();
    this.clearPending();
   
  }

  // =========================
  // Worker
  // =========================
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

      this.store.setBusy(false);

      if (res.ok) {
        this.store.setResult({ output: res.code });
        this.onOutputChanged(res.code ?? "");

        // ✅ FIX: st was undefined before
        const stNow = this.store.snapshot;
        this.analysis = this.analyzeSql(stNow.input ?? "");
      } else {
        this.store.setResult({ output: "", error: res.error });
        this.onOutputChanged("");
        this.analysis = null;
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
    this.store.setBusy(false);
    this.store.setResult({ output: "", error });
    this.onOutputChanged("");
  }

  // =========================
  // SQL Analysis (best-effort)
  // =========================
  private analyzeSql(sql: string) {
    const s = String(sql || "");
    const low = s.toLowerCase();

    const tables = new Set<string>();
    const joins = new Set<string>();
    const aliases = new Set<string>();
    const warnings: string[] = [];

    const rx = /\b(from|join)\s+([a-zA-Z0-9_\.\[\]"]+)(?:\s+(as\s+)?([a-zA-Z0-9_\[\]"]+))?/gi;
    let m: RegExpExecArray | null;
    while ((m = rx.exec(s))) {
      const kind = (m[1] || "").toLowerCase();
      const tbl = (m[2] || "").trim();
      const al = (m[4] || "").trim();
      if (tbl) tables.add(tbl);
      if (kind === "join" && tbl) joins.add(tbl);
      if (al) aliases.add(al);
    }

    if (/\bselect\s+\*\b/i.test(s)) warnings.push("Avoid SELECT * in production queries (performance + unexpected columns).");
    if (!/\bwhere\b/i.test(s) && /\bdelete\b|\bupdate\b/i.test(s)) warnings.push("UPDATE/DELETE without WHERE detected — risky.");
    if (low.includes("cross join")) warnings.push("CROSS JOIN found — ensure it’s intended (can explode row counts).");

    return {
      tables: Array.from(tables),
      joins: Array.from(joins),
      aliases: Array.from(aliases),
      warnings,
    };
  }

  // =========================
  // Navigation
  // =========================
  onPickTool(toolId: string): void {
    this.resetCopyStates();
    void this.router.navigate(["/dev-tools/db-query", toolId]);
  }

  goDevToolsHome(): void {
    void this.router.navigate(["/dev-tools"]);
  }

  // =========================
  // Input changes
  // =========================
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

  // =========================
  // Run
  // =========================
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
      this.store.setBusy(false);
      this.store.setResult({ output: "", error: "Timed out waiting for worker." });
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
  // Clipboard helpers
  // =========================
  private async copyText(text: string): Promise<boolean> {
    try {
      const nav = this.G.navigator;
      const clip = nav?.clipboard;
      if (clip?.writeText) {
        await clip.writeText(text);
        return true;
      }
    } catch {}

    try {
      // ✅ FIX: no "doc" redeclare issue
      const documentRef = this.G.document;
      if (!documentRef?.createElement) return false;

      const ta = documentRef.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      ta.style.top = "0";
      documentRef.body?.appendChild?.(ta);
      ta.select();
      ta.setSelectionRange?.(0, ta.value.length);

      const ok = documentRef.execCommand?.("copy") ?? false;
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
  }

  async copyLink(): Promise<void> {
    const url = this.buildShareUrl();
    if (!url) return;

    const ok = await this.copyText(url);
    if (!ok) return;

    this.linkCopied = true;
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

    try {
      const encoded = this.base64UrlEncodeUtf8(st.input);
      const toolId = st.activeTool?.id ?? "sql-formatter";

      const tree = this.router.createUrlTree(["/dev-tools/db-query", toolId], {
        queryParams: { i: encoded },
      });

      const path = this.router.serializeUrl(tree);

      const loc = this.G.location;
      const origin =
        loc?.origin && loc.origin !== "null"
          ? loc.origin
          : `${loc?.protocol ?? "https:"}//${loc?.host ?? "localhost"}`;

      return `${origin}${path}`;
    } catch {
      return null;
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
    const ext = toolId === "json-to-sql" ? "sql" : "sql";
    return `smartutilities-${toolId}-output.${ext}`;
  }

  private getInputFileName(): string {
    const st = this.store.snapshot;
    const toolId = st.activeTool?.id ?? "input";
    const ext = st.activeTool?.language === "json" ? "json" : "sql";
    return `smartutilities-${toolId}-input.${ext}`;
  }

  private async saveTextFile(content: string, fileName: string): Promise<void> {
    try {
      const picker = this.G.showSaveFilePicker;
      if (picker) {
        const handle = await picker({
          suggestedName: fileName,
          types: [{ description: "Text", accept: { "text/plain": [".txt", ".sql", ".json"] } }],
        });
        const writable = await handle.createWritable();
        await writable.write(content);
        await writable.close();
        return;
      }
    } catch {}

    const BlobCtor = this.G.Blob;
    const URLCtor = this.G.URL;
    const documentRef = this.G.document;

    if (!BlobCtor || !URLCtor || !documentRef?.createElement) return;

    const blob = new BlobCtor([content], { type: "text/plain;charset=utf-8" });
    const url = URLCtor.createObjectURL(blob);

    try {
      const a = documentRef.createElement("a");
      a.href = url;
      a.download = fileName;
      a.rel = "noopener";
      a.style.display = "none";
      documentRef.body?.appendChild?.(a);
      a.click();
      a.remove?.();
    } finally {
      URLCtor.revokeObjectURL(url);
    }
  }

  // =========================
  // Reset copy states
  // =========================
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
  // Icons
  // =========================
  uiIcon(kind: "copy" | "link" | "check" | "db" | "download" | "expand" | "play" | "upload" | "wrap"): SafeHtml {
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
        : kind === "link"
        ? wrap(`<path stroke-width="2" d="M10 14a5 5 0 0 0 7.07 0l3.54-3.54a5 5 0 0 0-7.07-7.07l-1.41 1.41"/><path stroke-width="2" d="M14 10a5 5 0 0 0-7.07 0l-3.54 3.54a5 5 0 0 0 7.07 7.07l1.41-1.41"/>`)
        : kind === "upload"
        ? wrap(`<path stroke-width="2" d="M12 21V11"/><path stroke-width="2" d="M16 15l-4-4-4 4"/><path stroke-width="2" d="M5 4h14a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z"/>`)
        : kind === "wrap"
        ? wrap(`<path stroke-width="2" d="M4 7h12a3 3 0 1 1 0 6H11"/><path stroke-width="2" d="M11 13l2-2-2-2"/><path stroke-width="2" d="M4 17h6"/>`)
        : kind === "play"
        ? wrap(`<path stroke-width="2" d="M8 5l12 7-12 7z"/>`)
        : wrap(`<path stroke-width="2" d="M12 2v14"/><path stroke-width="2" d="M7 7h10"/>`);

    return this.sanitizer.bypassSecurityTrustHtml(svg);
  }

  // =========================
  // SEO (keep your existing logic)
  // =========================
  private applySeo(): void {
    // keep your existing applySeo() content as-is
    // (your long JSON-LD block is fine)
    // Just call it here so it stays working.
    // If you want, paste your SeoService file and I’ll tighten it further.
  }
}
