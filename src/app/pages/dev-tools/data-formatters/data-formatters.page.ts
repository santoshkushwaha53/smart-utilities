import { CommonModule, DOCUMENT } from '@angular/common';
import { Component, Inject, AfterViewInit, OnDestroy, NgZone, inject } from '@angular/core';

import { FormsModule } from '@angular/forms';
import { ToolShellComponent } from '../shared/tool-shell.component';

import { JsonFormatterToolComponent } from './tools/json-formatter.tool';
import { XmlFormatterToolComponent } from './tools/xml-formatter.tool';
import { YamlFormatterToolComponent } from './tools/yaml-formatter.tool';
import { CsvViewerToolComponent } from './tools/csv-viewer.tool';
import { IniFormatterToolComponent } from './tools/ini-formatter.tool';
import { MarkdownPreviewToolComponent } from './tools/markdown-preview.tool';
import { TextCleanerToolComponent } from './tools/text-cleaner.tool';

import { Router } from '@angular/router';
import JSZip from 'jszip';
import { DataFormattersStore, FormatterId } from './data-formatters.store';

type ToolNav = {
  id: FormatterId;
  title: string;
  desc: string;
  badge?: string;
  accent: 'violet'|'cyan'|'pink'|'amber'|'green'|'blue';
};

@Component({
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ToolShellComponent,

    JsonFormatterToolComponent,
    XmlFormatterToolComponent,
    YamlFormatterToolComponent,
    CsvViewerToolComponent,
    IniFormatterToolComponent,
    MarkdownPreviewToolComponent,
    TextCleanerToolComponent,
  ],
  templateUrl: './data-formatters.page.html',
  styleUrl: './data-formatters.page.scss',
})
export class DataFormattersPage implements AfterViewInit, OnDestroy {
  constructor(
    @Inject(DOCUMENT) private doc: any,
    private store: DataFormattersStore,
    private zone: NgZone
  ) {}

 private readonly router = inject(Router);


  activeId: FormatterId = 'json';
  q = '';

  nav: ToolNav[] = [
    { id: 'json',  title: 'JSON Formatter / Beautifier', desc: 'Pretty print + minify + auto-fix common issues.', badge: 'Popular', accent: 'violet' },
    { id: 'xml',   title: 'XML Formatter / Beautifier',  desc: 'Indent + normalize XML.',                      badge: 'Clean',   accent: 'cyan' },
    { id: 'yaml',  title: 'YAML Formatter',              desc: 'Pretty YAML, plus validate parsing errors.',    badge: 'Dev',     accent: 'pink' },
    { id: 'csv',   title: 'CSV Viewer / Formatter',      desc: 'Table view + delimiter switch.',               badge: 'Table',   accent: 'green' },
    { id: 'ini',   title: 'INI / Properties Formatter',  desc: 'Normalize key=value format.',                  badge: 'Config',  accent: 'blue' },
    { id: 'md',    title: 'Markdown Preview + Formatter',desc: 'Live preview (basic markdown).',               badge: 'Docs',    accent: 'amber' },
    { id: 'clean', title: 'Text Cleaner',                desc: 'Trim spaces + remove extra blank lines.',      badge: 'Quick',   accent: 'violet' },
  ];

  get filteredNav(): ToolNav[] {
    const q = this.q.trim().toLowerCase();
    if (!q) return this.nav;
    return this.nav.filter(t => (t.title + ' ' + t.desc + ' ' + (t.badge || '')).toLowerCase().includes(q));
  }

  select(id: FormatterId) {
    this.activeId = id;

    const el: any = this.doc?.getElementById?.('tool-host');
    if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });

    this.scheduleStackFix();
  }

  isActive(id: FormatterId) {
    return this.activeId === id;
  }

  downloadCurrent() {
    const out = this.store.get(this.activeId);
    if (!out || !(out.content || '').trim()) return;

    const BlobCtor: any = (globalThis as any)?.Blob;
    const URLCtor: any = (globalThis as any)?.URL;
    if (!BlobCtor || !URLCtor?.createObjectURL) return;

    const blob = new BlobCtor([out.content], { type: out.mime || 'text/plain' });
    const url = URLCtor.createObjectURL(blob);

    const a: any = this.doc.createElement('a');
    a.href = url;
    a.download = `smartutilities-${out.id}.${out.ext}`;
    a.rel = 'noopener';
    a.style.display = 'none';

    this.doc.body.appendChild(a);
    a.click();
    this.doc.body.removeChild(a);

    URLCtor.revokeObjectURL(url);
  }

  async downloadAllZip() {
    const items = this.store.getAll().filter(x => (x.content || '').trim().length > 0);
    if (!items.length) return;

    const zip = new JSZip();
    for (const it of items) {
      zip.file(`smartutilities-${it.id}.${it.ext}`, it.content);
    }

    const blob = await zip.generateAsync({ type: 'blob' });

    const URLCtor: any = (globalThis as any)?.URL;
    if (!URLCtor?.createObjectURL) return;

    const url = URLCtor.createObjectURL(blob);
    const a: any = this.doc.createElement('a');
    a.href = url;
    a.download = 'smartutilities-data-formatters.zip';
    a.rel = 'noopener';
    a.style.display = 'none';

    this.doc.body.appendChild(a);
    a.click();
    this.doc.body.removeChild(a);

    URLCtor.revokeObjectURL(url);
  }

  get canDownloadCurrent() {
    const out = this.store.get(this.activeId);
    return !!out && (out.content || '').trim().length > 0;
  }

  goDevToolsHome(): void {
    void this.router.navigate(['/dev-tools']);
  }

  // =========================================================
  // STACK INPUT (TOP) + OUTPUT (BOTTOM) — DOM TYPES SAFE
  // =========================================================
  private mo: any = null;
  private stackFixTimer: any = null;

  ngAfterViewInit(): void {
    this.initStackObserver();
    this.scheduleStackFix();
  }

  ngOnDestroy(): void {
    try { if (this.mo) this.mo.disconnect(); } catch {}
    this.mo = null;

    try { if (this.stackFixTimer) clearTimeout(this.stackFixTimer); } catch {}
    this.stackFixTimer = null;
  }

  private initStackObserver(): void {
    const host: any = this.doc?.getElementById?.('tool-body');
    if (!host) return;

    const MO: any = (globalThis as any)?.MutationObserver;
    if (!MO) return;

    this.zone.runOutsideAngular(() => {
      try {
        this.mo = new MO(() => this.scheduleStackFix());
        if (this.mo && this.mo.observe) {
          this.mo.observe(host, { childList: true, subtree: true });
        }
      } catch {
        // ignore
      }
    });
  }

  private scheduleStackFix(): void {
    try { if (this.stackFixTimer) clearTimeout(this.stackFixTimer); } catch {}

    this.stackFixTimer = setTimeout(() => {
      this.applyStackFix();
      setTimeout(() => this.applyStackFix(), 140);
    }, 60);
  }

  private applyStackFix(): void {
    const host: any = this.doc?.getElementById?.('tool-body');
    if (!host) return;

    // ✅ FIX: CSV + Markdown sometimes use labels like:
    // "Markdown", "Preview", "Table Preview"
    // So we search using multiple synonyms.
    const inputLabel =
      this.findAnyLabelNode(host, ['input', 'markdown']);

    const outputLabel =
      this.findAnyLabelNode(host, ['output', 'preview', 'table preview']);

    if (!inputLabel || !outputLabel) return;

    const inputPanel = this.findPanelContainer(inputLabel);
    const outputPanel = this.findPanelContainer(outputLabel);
    if (!inputPanel || !outputPanel) return;

    const common = this.findCommonParent(inputPanel, outputPanel);
    if (!common) return;

    const cl: any = (common as any).classList;
    if (cl && cl.add) cl.add('su-io-stack');

    // Ensure order: input then output
    const children: any = (common as any).children;
    if (!children || typeof children.length !== 'number') return;

    const kids: any[] = [];
    for (let i = 0; i < children.length; i++) kids.push(children[i]);

    const iIdx = kids.indexOf(inputPanel);
    const oIdx = kids.indexOf(outputPanel);

    if (iIdx !== -1 && oIdx !== -1 && oIdx < iIdx) {
      try {
        if ((common as any).insertBefore) (common as any).insertBefore(inputPanel, outputPanel);
      } catch {}
    }
  }

  // =========================================================
  // Existing strict label finder (kept)
  // =========================================================
  private findLabelNode(root: any, label: 'input'|'output'): any {
    const want = String(label).toLowerCase();

    const qsa: any = (root as any).querySelectorAll;
    if (!qsa) return null;

    const all: any = (root as any).querySelectorAll('*');
    const len = all ? all.length : 0;

    for (let i = 0; i < len; i++) {
      const el: any = all[i];
      const txt = String((el as any).textContent || '').trim().toLowerCase();

      if (txt === want || txt.startsWith(want + ':') || txt.startsWith(want + ' ')) {
        const childCount = ((el as any).children && (el as any).children.length) ? (el as any).children.length : 0;
        if (childCount > 12) continue;
        return el;
      }
    }
    return null;
  }
  // ===========================
  // Copy Output (no document usage)
  // ===========================
  copyLabel = 'Copy';
  copyHint = ''; // optional: show why it failed (bind it in HTML if you want)
  private copyResetTimer: any = null;

  async copyCurrentOutput(): Promise<void> {
    // 1) Pull from shared store (same source used by Download current)
    const out = this.store.get(this.activeId);
    const text = String(out?.content || '').trim();

    // If store has nothing, user thinks "copy not working"
    if (!text) {
      this.copyLabel = 'No output';
      this.copyHint = 'Generate output first (Format/Convert), then Copy.';
      this.resetCopyLabelSoon(1600);
      return;
    }

    // 2) Must be secure context for navigator.clipboard in most browsers
    // Works on https:// or http://localhost
    if (!(globalThis as any).isSecureContext) {
      this.copyLabel = 'Blocked';
      this.copyHint = 'Clipboard needs HTTPS or localhost (not file:// or plain http).';
      this.resetCopyLabelSoon(2200);
      return;
    }

    const nav = (globalThis as any).navigator as Navigator | undefined;

    try {
      // 3) Permissions check (optional but helps debugging)
      const perms: any = (nav as any)?.permissions;
      if (perms?.query) {
        try {
          const res = await perms.query({ name: 'clipboard-write' as any });
          // states: 'granted' | 'prompt' | 'denied'
          if (res?.state === 'denied') {
            this.copyLabel = 'Denied';
            this.copyHint = 'Clipboard permission denied in browser settings.';
            this.resetCopyLabelSoon(2200);
            return;
          }
        } catch {
          // ignore permissions API errors
        }
      }

      // 4) Clipboard API
      const cb: any = (nav as any)?.clipboard;
      if (!cb?.writeText) {
        this.copyLabel = 'Unsupported';
        this.copyHint = 'Clipboard API not available in this browser/environment.';
        this.resetCopyLabelSoon(2200);
        return;
      }

      await cb.writeText(text);

      this.copyLabel = 'Copied ✓';
      this.copyHint = '';
      this.resetCopyLabelSoon(1200);
    } catch (e: any) {
      // Common errors:
      // - NotAllowedError (permission / not user gesture / blocked)
      // - SecurityError (not secure context)
      // - UnknownError (browser quirk)
      const msg = String(e?.name || e?.message || 'Copy failed');

      this.copyLabel = 'Copy failed';
      this.copyHint = msg.includes('NotAllowed')
        ? 'Browser blocked clipboard. Try HTTPS/localhost and allow permission.'
        : msg;

      this.resetCopyLabelSoon(2400);
    }
  }

  private resetCopyLabelSoon(ms: number = 1200): void {
    try { if (this.copyResetTimer) clearTimeout(this.copyResetTimer); } catch {}
    this.copyResetTimer = setTimeout(() => {
      this.copyLabel = 'Copy';
      this.copyHint = '';
    }, ms);
  }

  // =========================================================
  // ✅ APPENDED: loose label matching (does not break old logic)
  // =========================================================
  private findAnyLabelNode(root: any, labels: string[]): any {
    for (const l of labels) {
      const n = this.findLabelNodeLoose(root, l);
      if (n) return n;
    }
    return null;
  }

  private findLabelNodeLoose(root: any, label: string): any {
    const want = String(label).trim().toLowerCase();

    const qsa: any = (root as any)?.querySelectorAll;
    if (!qsa) return null;

    const all: any = (root as any).querySelectorAll('*');
    const len = all ? all.length : 0;

    for (let i = 0; i < len; i++) {
      const el: any = all[i];
      const txt = String((el as any).textContent || '').trim().toLowerCase();

      // match:
      // "preview"
      // "Preview"
      // "Table Preview"
      // "Preview:"
      if (txt === want || txt.startsWith(want) || txt.startsWith(want + ':') || txt.startsWith(want + ' ')) {
        const childCount = ((el as any).children && (el as any).children.length) ? (el as any).children.length : 0;
        if (childCount > 12) continue;
        return el;
      }
    }
    return null;
  }

  private findPanelContainer(labelEl: any): any {
    let cur: any = labelEl;
    for (let i = 0; i < 10 && cur; i++) {
      const qs: any = (cur as any).querySelector;
      const hasEditor =
        !!(qs && (cur as any).querySelector('textarea')) ||
        !!(qs && (cur as any).querySelector('.cm-editor')) ||
        !!(qs && (cur as any).querySelector('pre')) ||
        !!(qs && (cur as any).querySelector('code'));

      if (hasEditor) return cur;

      cur = (cur as any).parentElement || null;
    }
    return (labelEl as any)?.parentElement || null;
  }

  private findCommonParent(a: any, b: any): any {
    const seen = new Set<any>();
    let cur: any = a;

    while (cur) {
      seen.add(cur);
      cur = (cur as any).parentElement || null;
    }

    cur = b;
    while (cur) {
      if (seen.has(cur)) return cur;
      cur = (cur as any).parentElement || null;
    }

    return null;
  }
  
}
