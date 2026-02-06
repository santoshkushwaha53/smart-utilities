import { CommonModule, DOCUMENT } from '@angular/common';
import { Component, Inject, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DataFormattersStore } from '../data-formatters.store';

@Component({
  selector: 'app-json-formatter-tool',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
  <div class="toolCard">
    <div class="toolHead">
      <div>
        <div class="toolTitle">JSON Formatter / Beautifier</div>
        <div class="toolDesc">Pretty print, minify, and validate JSON.</div>
      </div>

      <div class="actions">
        <button class="btn" type="button" (click)="format()">Beautify</button>
        <button class="btn" type="button" (click)="minify()">Minify</button>
        <button class="btn ghost" type="button" (click)="copy()">Copy</button>
        <button class="btn danger" type="button" (click)="clear()">Clear</button>
      </div>
    </div>

    <div class="grid">
      <div class="pane">
        <div class="paneTitle">Input</div>
        <textarea [(ngModel)]="input" spellcheck="false" class="ta" placeholder='{"name":"SmartUtilities"}'></textarea>

        <div class="opts">
          <label class="chk">
            <input type="checkbox" [(ngModel)]="sortKeys" />
            <span>Sort keys</span>
          </label>
          <label class="chk">
            <input type="checkbox" [(ngModel)]="allowTrailingCommas" />
            <span>Fix trailing commas (best effort)</span>
          </label>
          <label class="chk">
            <input type="checkbox" [(ngModel)]="allowSingleQuotes" />
            <span>Fix single quotes (best effort)</span>
          </label>
        </div>

        <div class="error" *ngIf="error">{{ error }}</div>
      </div>

      <div class="pane">
        <div class="paneTitle">Output</div>
        <textarea [(ngModel)]="output" spellcheck="false" class="ta out" placeholder="Formatted JSON output..."></textarea>
      </div>
    </div>
  </div>
  `,
  styles: [`
  :host{ display:block; }
  .toolCard{
    --fg: var(--fg, rgba(245,248,255,.92));
    --fg2: var(--fg2, rgba(245,248,255,.74));
    --line: var(--line, rgba(255,255,255,.12));
    --glass: var(--glass, rgba(255,255,255,.045));
    --glass2: var(--glass2, rgba(255,255,255,.028));
    --accent: var(--accent, rgba(92,255,178,.78));
    --accentBg: var(--accentBg, rgba(92,255,178,.16));
    --accentText: var(--accentText, rgba(232,255,246,.98));
    border: 1px solid rgba(255,255,255,.10);
    background: rgba(255,255,255,.03);
    border-radius: 18px;
    padding: 14px;
    backdrop-filter: blur(10px);
  }
  .toolHead{
    display:flex; gap:12px; align-items:flex-start; justify-content:space-between;
    flex-wrap:wrap; margin-bottom:12px;
  }
  .toolTitle{ font-weight: 950; color: var(--fg); font-size: 15px; letter-spacing: .2px; }
  .toolDesc{ color: rgba(226,232,240,.72); font-size: 12px; margin-top: 3px; line-height: 1.5; }
  .actions{ display:flex; gap:8px; flex-wrap:wrap; align-items:center; justify-content:flex-end; }
  .btn{
    height: 34px; display:inline-flex; align-items:center; justify-content:center; gap:8px;
    border: 1px solid rgba(255,255,255,.12);
    background: rgba(255,255,255,.04);
    color: rgba(226,232,240,.92);
    padding: 0 12px; border-radius: 999px; font-size: 12px; font-weight: 900; letter-spacing: .2px;
    cursor: pointer; user-select:none; white-space: nowrap;
  }
  .btn:hover{ background: rgba(255,255,255,.08); border-color: rgba(255,255,255,.20); }
  .btn:not(.ghost):not(.danger){
    border-color: rgba(92,255,178,.55);
    background: rgba(92,255,178,.10);
    color: var(--accentText);
  }
  .btn:not(.ghost):not(.danger):hover{
    border-color: rgba(92,255,178,.75);
    background: rgba(92,255,178,.14);
  }
  .btn.ghost{ border-color: rgba(255,255,255,.16); background: rgba(255,255,255,.03); }
  .btn.ghost:hover{ background: rgba(255,255,255,.08); }
  .btn.danger{
    border-color: rgba(255,255,255,.14);
    background: rgba(239,68,68,.14);
    color: rgba(255,235,235,.96);
  }
  .btn.danger:hover{ background: rgba(239,68,68,.20); }
  .grid{ display:grid; gap:12px; }
  @media (min-width: 960px){ .grid{ grid-template-columns: 1fr 1fr; } }
  .pane{
    border: 1px solid rgba(255,255,255,.10);
    background: rgba(10,14,30,.62);
    border-radius: 18px;
    padding: 12px;
  }
  .paneTitle{
    color: rgba(245,248,255,.88);
    font-size: 12px;
    font-weight: 900;
    letter-spacing: .12em;
    text-transform: uppercase;
    margin-bottom: 8px;
  }
  .ta{
    width: 100%;
    min-height: 240px;
    resize: vertical;
    border-radius: 14px;
    border: 1px solid rgba(255,255,255,.12);
    background: rgba(8,10,20,.92);
    color: rgba(245,248,255,.92);
    padding: 12px;
    outline: none;
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono","Courier New", monospace;
    font-size: 13px;
    line-height: 1.55;
  }
  .ta:focus{ border-color: rgba(92,255,178,.55); box-shadow: 0 0 0 3px rgba(92,255,178,.12); }
  .opts{
    display:flex; flex-wrap:wrap; gap:12px; margin-top:10px;
    padding-top: 10px; border-top: 1px solid rgba(255,255,255,.08);
  }
  .chk{
    display:flex; gap:8px; align-items:center; color: rgba(226,232,240,.78);
    font-size: 12px; font-weight: 700; user-select:none;
  }
  .chk input{ accent-color: rgba(92,255,178,.85); }
  .error{
    margin-top: 10px;
    color: rgba(253,186,116,.95);
    font-size: 12px;
    font-weight: 700;
    border: 1px solid rgba(253,186,116,.25);
    background: rgba(253,186,116,.08);
    padding: 10px;
    border-radius: 14px;
    white-space: pre-wrap;
  }
`]
})
export class JsonFormatterToolComponent implements OnInit, OnDestroy {
  constructor(@Inject(DOCUMENT) private doc: any, private store: DataFormattersStore) {}

  input = '';
  output = '';
  error = '';

  sortKeys = false;
  allowTrailingCommas = true;
  allowSingleQuotes = true;

  private off: any = null;

  ngOnInit(): void {
    // ✅ Listen for "Browse File" load event from DataFormattersPage
    const win: any = this.doc?.defaultView || window;

    const handler = (ev: any) => {
      const d = ev?.detail;
      if (!d || d.id !== 'json') return;

      this.input = String(d.text ?? '');
      this.output = '';
      this.error = '';
      this.publish(); // keep download store synced
    };

    try {
      win?.addEventListener?.('su:df:loadInput', handler);
      this.off = () => win?.removeEventListener?.('su:df:loadInput', handler);
    } catch {
      this.off = null;
    }
  }

  ngOnDestroy(): void {
    try { this.off?.(); } catch {}
    this.off = null;
  }

  private publish() {
    this.store.set({
      id: 'json',
      title: 'JSON Formatter / Beautifier',
      ext: 'json',
      mime: 'application/json',
      content: this.output || ''
    });
  }

  clear() {
    this.input = '';
    this.output = '';
    this.error = '';
    this.publish();
  }

  private normalizeJsonText(s: string): string {
    let t = s;

    if (this.allowSingleQuotes) {
      t = t.replace(
        /'([^'\\]*(?:\\.[^'\\]*)*)'/g,
        (_m, g1) => `"${String(g1).replace(/"/g, '\\"')}"`
      );
    }

    if (this.allowTrailingCommas) {
      t = t.replace(/,\s*([}\]])/g, '$1');
    }

    return t;
  }

  private deepSortKeys(v: any): any {
    if (Array.isArray(v)) return v.map(x => this.deepSortKeys(x));
    if (v && typeof v === 'object') {
      const out: any = {};
      Object.keys(v).sort().forEach(k => out[k] = this.deepSortKeys(v[k]));
      return out;
    }
    return v;
  }

  format() {
    this.error = '';
    try {
      const normalized = this.normalizeJsonText(this.input || '');
      const parsed = JSON.parse(normalized);
      const finalObj = this.sortKeys ? this.deepSortKeys(parsed) : parsed;
      this.output = JSON.stringify(finalObj, null, 2);
    } catch (e: any) {
      this.error = `Invalid JSON: ${e?.message || e}`;
      this.output = '';
    }
    this.publish();
  }

  minify() {
    this.error = '';
    try {
      const normalized = this.normalizeJsonText(this.input || '');
      const parsed = JSON.parse(normalized);
      const finalObj = this.sortKeys ? this.deepSortKeys(parsed) : parsed;
      this.output = JSON.stringify(finalObj);
    } catch (e: any) {
      this.error = `Invalid JSON: ${e?.message || e}`;
      this.output = '';
    }
    this.publish();
  }

  async copy() {
    const text = this.output || '';
    if (!text) return;

    try {
      if (typeof navigator !== 'undefined' && (navigator as any)?.clipboard?.writeText) {
        await (navigator as any).clipboard.writeText(text);
        return;
      }
    } catch {}

    try {
      const ta = this.doc.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      ta.style.top = '0';
      this.doc.body.appendChild(ta);
      ta.select();
      this.doc.execCommand('copy');
      this.doc.body.removeChild(ta);
    } catch {}
  }
}
