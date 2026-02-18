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

        <textarea
          [(ngModel)]="input"
          spellcheck="false"
          class="ta"
          placeholder='{"name":"SmartUtilities"}'
        ></textarea>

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

        <textarea
          [(ngModel)]="output"
          spellcheck="false"
          class="ta out"
          placeholder="Formatted JSON output..."
        ></textarea>
      </div>
    </div>
  </div>
  `,
  styles: [`
  :host{
    display:block;

    /* =========================================================
       ✅ THEMEABLE EDITOR TOKENS (override from page/theme)
       ========================================================= */
    --df-editor-bg: var(--surface, rgba(8,10,20,.92));
    --df-editor-fg: rgba(245,248,255,.92);
    --df-editor-border: rgba(255,255,255,.12);
    --df-pane-bg: rgba(10,14,30,.45);
    --df-pane-border: rgba(255,255,255,.10);

    /* ✅ standard tall workspace target */
    --df-editorH: clamp(520px, 58vh, 860px);
  }

  /* =========================================================
     Tool shell (less box-in-box)
     ========================================================= */
  .toolCard{
    --fg: var(--fg, rgba(245,248,255,.92));
    --fg2: var(--fg2, rgba(245,248,255,.74));
    --line: var(--line, rgba(255,255,255,.12));
    --glass: var(--glass, rgba(255,255,255,.045));
    --glass2: var(--glass2, rgba(255,255,255,.028));
    --accent: var(--accent, rgba(92,255,178,.78));
    --accentBg: var(--accentBg, rgba(92,255,178,.16));
    --accentText: var(--accentText, rgba(232,255,246,.98));

    /* ✅ flatter */
    border: 0;
    background: transparent;
    border-radius: 18px;
    padding: 0;
    backdrop-filter: none;

    /* ✅ height context so inner can stretch */
    height: 100%;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }

  .toolHead{
    display:flex;
    gap:12px;
    align-items:flex-start;
    justify-content:space-between;
    flex-wrap:wrap;
    margin-bottom:10px;
  }

  .toolTitle{
    font-weight: 950;
    color: var(--fg);
    font-size: 15px;
    letter-spacing: .2px;
  }
  .toolDesc{
    color: rgba(226,232,240,.72);
    font-size: 12px;
    margin-top: 3px;
    line-height: 1.5;
  }

  .actions{
    display:flex;
    gap:8px;
    flex-wrap:wrap;
    align-items:center;
    justify-content:flex-end;
  }

  .btn{
    height: 34px;
    display:inline-flex;
    align-items:center;
    justify-content:center;
    gap:8px;
    border: 1px solid rgba(255,255,255,.12);
    background: rgba(255,255,255,.04);
    color: rgba(226,232,240,.92);
    padding: 0 12px;
    border-radius: 999px;
    font-size: 12px;
    font-weight: 900;
    letter-spacing: .2px;
    cursor: pointer;
    user-select:none;
    white-space: nowrap;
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
    color: rgba(255,255,235,.96);
  }
  .btn.danger:hover{ background: rgba(239,68,68,.20); }

  /* =========================================================
     ✅ GRID becomes tall + stretchable
     ========================================================= */
  .grid{
    flex: 1 1 auto;
    min-height: var(--df-editorH);
    min-height: min(var(--df-editorH), 920px);
    display:grid;
    gap:12px;
    min-height: 0;
  }
  @media (min-width: 960px){
    .grid{ grid-template-columns: 1fr 1fr; }
  }

  /* each pane is header + fill body */
  .pane{
    border: 1px solid var(--df-pane-border);
    background: var(--df-pane-bg);
    border-radius: 16px;
    padding: 10px;

    display:flex;
    flex-direction: column;
    min-height: 0;
  }

  .paneTitle{
    color: rgba(245,248,255,.88);
    font-size: 12px;
    font-weight: 900;
    letter-spacing: .12em;
    text-transform: uppercase;
    margin-bottom: 8px;
  }

  /* ✅ textarea now fills pane height (no tiny min-height) */
  .ta{
    width: 100%;
    flex: 1 1 auto;
    min-height: 0;
    height: auto;
    resize: none;

    border-radius: 14px;
    border: 1px solid var(--df-editor-border);
    background: var(--df-editor-bg);
    color: var(--df-editor-fg);
    padding: 12px;
    outline: none;

    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono","Courier New", monospace;
    font-size: 13px;
    line-height: 1.55;
  }
  .ta:focus{
    border-color: rgba(92,255,178,.55);
    box-shadow: 0 0 0 3px rgba(92,255,178,.12);
  }

  /* options sit below editor without shrinking it */
  .opts{
    display:flex;
    flex-wrap:wrap;
    gap:12px;
    margin-top:10px;
    padding-top: 10px;
    border-top: 1px solid rgba(255,255,255,.08);
  }

  .chk{
    display:flex;
    gap:8px;
    align-items:center;
    color: rgba(226,232,240,.78);
    font-size: 12px;
    font-weight: 700;
    user-select:none;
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

  /* =========================================================
     ✅ smaller screens: still tall but not crazy
     ========================================================= */
  @media (max-width: 980px){
    :host{ --df-editorH: clamp(440px, 52vh, 680px); }
  }
  @media (max-height: 760px){
    :host{ --df-editorH: clamp(480px, 64vh, 740px); }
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
