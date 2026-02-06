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
  toolKey = 0; // ✅ forces tool remount when changed

  q = '';
private forceToolReload(): void {
  this.toolKey++;
  this.zone.runOutsideAngular(() => {
    setTimeout(() => this.zone.run(() => this.toolKey++), 0);
  });
}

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

    try { if (this.copyResetTimer) clearTimeout(this.copyResetTimer); } catch {}
    this.copyResetTimer = null;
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
  // Copy Output (robust + fallback)
  // ===========================
  copyLabel = 'Copy';
  copyHint = ''; // optional: show why it failed (bind it in HTML if you want)
  private copyResetTimer: any = null;

  async copyCurrentOutput(): Promise<void> {
    const out = this.store.get(this.activeId);
    const text = String(out?.content || '').trim();

    if (!text) {
      this.copyLabel = 'No output';
      this.copyHint = 'Generate output first (Format/Convert), then Copy.';
      this.resetCopyLabelSoon(1600);
      return;
    }

    const ok = await this.copyText(text);
    if (ok) {
      this.copyLabel = 'Copied ✓';
      this.copyHint = '';
      this.resetCopyLabelSoon(1200);
    } else {
      this.copyLabel = 'Copy failed';
      this.copyHint = 'Browser blocked clipboard. Try HTTPS/localhost.';
      this.resetCopyLabelSoon(2200);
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

  // =========================================================
  // ✅ APPENDED: Robust Copy util (fallback included)
  // =========================================================
  async copyText(text: string): Promise<boolean> {
    const value = (text ?? "").toString();
    if (!value.trim()) return false;

    // Modern API
    try {
      if ((navigator as any).clipboard && (window as any).isSecureContext) {
        await (navigator as any).clipboard.writeText(value);
        return true;
      }
    } catch {}

    // Fallback
    try {
      const ta = this.doc.createElement("textarea");
      ta.value = value;
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      ta.style.top = "-9999px";
      ta.setAttribute("readonly", "true");
      this.doc.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      const ok = this.doc.execCommand("copy");
      this.doc.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }

  // =========================================================
  // ✅ APPENDED: Browse/Load input from file (JSON/XML/YAML/CSV/INI/MD/TXT)
  // =========================================================
  fileLabel = 'Browse File';
  fileHint = '';
  private fileResetTimer: any = null;

  openFilePicker(fileInput: HTMLInputElement): void {
    try { fileInput?.click?.(); } catch {}
  }

  onFilePicked(evt: Event): void {
  const input = evt.target as HTMLInputElement;
  const file = input?.files?.[0];
  if (!file) return;

  // size guard
  if (file.size > 2 * 1024 * 1024) {
    this.fileLabel = 'Too large';
    this.fileHint = 'Max 2MB file allowed.';
    this.resetFileLabelSoon(1800);
    input.value = '';
    return;
  }

  const reader = new FileReader();

  reader.onload = () => {
    const text = String(reader.result ?? '');
    const id = this.activeId;

    // ✅ 1) Put text into store input (try multiple method names)
    let written = false;
    try {
      if ((this.store as any).setInput) {
        (this.store as any).setInput(id, text);
        written = true;
      } else if ((this.store as any).setRaw) {
        (this.store as any).setRaw(id, text);
        written = true;
      } else if ((this.store as any).setSource) {
        (this.store as any).setSource(id, text);
        written = true;
      } else if ((this.store as any).setText) {
        (this.store as any).setText(id, text);
        written = true;
      } else if ((this.store as any).update) {
        (this.store as any).update(id, { input: text });
        written = true;
      } else {
        const cur = (this.store as any).get?.(id) || { id };
        cur.input = text; // ✅ important key
        if ((this.store as any).set) {
          (this.store as any).set(id, cur);
          written = true;
        }
      }
    } catch {}

    // ✅ 1b) Broadcast to active tool (so textarea/editor updates immediately)
    try {
      const win: any = this.doc?.defaultView || window;
      win?.dispatchEvent?.(
        new CustomEvent('su:df:loadInput', { detail: { id, text } })
      );
    } catch {}

    // ✅ 2) FORCE tool reload (only if you truly need it)
    // NOTE: remounting can clear output store if tool doesn't publish
    this.forceToolReload();

    // UI feedback
    this.fileLabel = written ? 'Loaded ✓' : 'Loaded (check store)';
    this.fileHint = file.name;
    this.resetFileLabelSoon(1400);

    // reset input so same file can be picked again
    input.value = '';
  };

  reader.onerror = () => {
    this.fileLabel = 'Read failed';
    this.fileHint = 'Could not read file.';
    this.resetFileLabelSoon(2000);
    input.value = '';
  };

  reader.readAsText(file);
}


  private resetFileLabelSoon(ms: number = 1200): void {
    try { if (this.fileResetTimer) clearTimeout(this.fileResetTimer); } catch {}
    this.fileResetTimer = setTimeout(() => {
      this.fileLabel = 'Browse File';
      this.fileHint = '';
    }, ms);
  }
  private publish(content: string) {
  try {
    this.store.set({
      id: 'csv',
      title: 'CSV Viewer / Formatter',
      ext: 'csv',
      mime: 'text/csv',
      content: content || ''
    });
  } catch {}
}

}
