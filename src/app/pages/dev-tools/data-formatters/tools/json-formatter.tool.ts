import { CommonModule, DOCUMENT } from '@angular/common';
import { Component, HostListener, Inject, OnDestroy, OnInit, ViewEncapsulation } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DataFormattersStore } from '../data-formatters.store';

type ActionType = 'beautify' | 'minify' | 'copy' | 'clear' | '';

@Component({
  selector: 'app-json-formatter-tool',
  standalone: true,
  imports: [CommonModule, FormsModule],
  encapsulation: ViewEncapsulation.None,
  template: `
  <div class="toolCard jsonFormatterTool">
    <div class="toolHead">
      <div>
        <div class="toolTitle">JSON Formatter / Beautifier</div>
        <div class="toolDesc">Pretty print, minify, validate JSON, and instantly see what changed.</div>
      </div>

      <div class="actions">
        <button
          class="btn primary"
          type="button"
          [class.isActive]="activeAction === 'beautify'"
          (click)="format()"
        >
          <span>{{ activeAction === 'beautify' ? '✅' : '✨' }}</span>
          <span>{{ activeAction === 'beautify' ? 'Beautified' : 'Beautify' }}</span>
        </button>

        <button
          class="btn primary"
          type="button"
          [class.isActive]="activeAction === 'minify'"
          (click)="minify()"
        >
          <span>{{ activeAction === 'minify' ? '✅' : '🗜️' }}</span>
          <span>{{ activeAction === 'minify' ? 'Minified' : 'Minify' }}</span>
        </button>

        <button
          class="btn ghost"
          type="button"
          [disabled]="!output"
          [class.isActive]="activeAction === 'copy'"
          (click)="copy()"
        >
          <span>{{ activeAction === 'copy' ? '✅' : '📋' }}</span>
          <span>{{ activeAction === 'copy' ? 'Copied' : 'Copy' }}</span>
        </button>

        <button
          class="btn danger"
          type="button"
          [disabled]="!input && !output"
          [class.isActive]="activeAction === 'clear'"
          (click)="clear()"
        >
          <span>{{ activeAction === 'clear' ? '✅' : '🧹' }}</span>
          <span>{{ activeAction === 'clear' ? 'Cleared' : 'Clear' }}</span>
        </button>
      </div>
    </div>

    <div class="statusBar" *ngIf="statusText || isDirty">
      <div class="statusMsg" [class.errorMsg]="!!error" [class.warnMsg]="isDirty && !error">
        <span *ngIf="error">⚠️ {{ error }}</span>
        <span *ngIf="!error && isDirty">✍️ Input changed. Click Beautify or Minify to refresh the output.</span>
        <span *ngIf="!error && !isDirty && statusText">{{ statusText }}</span>
      </div>

      <div class="metaPills">
        <span class="pill" *ngIf="input">Input: {{ input.length | number }} chars</span>
        <span class="pill" *ngIf="output">Output: {{ output.length | number }} chars</span>
        <span class="pill">Panel: {{ panelHeightPx }}px</span>
      </div>
    </div>

    <div
      class="editorWrap"
      [style.height.px]="panelHeightPx"
      [class.resizing]="isResizing"
    >
      <div class="grid">
        <div class="pane">
          <div class="paneTop">
            <div class="paneTitle">Input</div>
            <div class="paneHint">Paste raw or messy JSON here</div>
          </div>

          <textarea
            [(ngModel)]="input"
            (ngModelChange)="onInputChange()"
            spellcheck="false"
            class="ta"
            placeholder='{
  "name": "SmartUtilities"
}'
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
        </div>

        <div class="pane" [class.flashPane]="flashOutput">
          <div class="paneTop">
            <div class="paneTitle">Output</div>
            <div class="paneHint">
              {{ output ? 'Formatted result ready' : 'Formatted JSON output...' }}
            </div>
          </div>

          <textarea
            [(ngModel)]="output"
            spellcheck="false"
            class="ta out"
            [class.hasOutput]="!!output"
            placeholder="Formatted JSON output will appear here..."
            readonly
          ></textarea>
        </div>
      </div>

      <button
        type="button"
        class="resizeHandle"
        (mousedown)="startResize($event)"
        (touchstart)="startResizeTouch($event)"
        aria-label="Resize editor panel"
        title="Drag to resize"
      >
        <span></span>
        <span></span>
        <span></span>
      </button>
    </div>
  </div>
  `,
  styles: [`
  .jsonFormatterTool{
    display:block;

    --df-editor-bg: var(--df-editor-bg, linear-gradient(180deg, rgba(255,255,255,.08), rgba(255,255,255,.05)));
    --df-editor-fg: var(--df-editor-fg, rgba(239,244,255,.96));
    --df-editor-muted: var(--df-editor-muted, rgba(201,210,230,.74));
    --df-editor-placeholder: var(--df-editor-placeholder, rgba(220,226,240,.58));
    --df-editor-border: var(--df-editor-border, rgba(255,255,255,.12));

    --df-pane-bg: var(--df-pane-bg, linear-gradient(180deg, rgba(10,20,48,.72), rgba(17,20,54,.62)));
    --df-pane-border: var(--df-pane-border, rgba(255,255,255,.10));
    --df-pane-title: var(--df-pane-title, rgba(245,248,255,.96));
    --df-pane-hint: var(--df-pane-hint, rgba(204,213,232,.74));

    --df-status-bg: var(--df-status-bg, linear-gradient(180deg, rgba(255,255,255,.06), rgba(255,255,255,.035)));
    --df-status-border: var(--df-status-border, rgba(255,255,255,.10));
    --df-pill-bg: var(--df-pill-bg, rgba(255,255,255,.06));
    --df-pill-text: var(--df-pill-text, rgba(235,240,255,.88));
    --df-option-text: var(--df-option-text, rgba(235,240,255,.92));

    --df-shadow-1: 0 8px 24px rgba(2,6,23,.18);
    --df-shadow-2: 0 14px 36px rgba(3,8,28,.24);
    --df-shadow-3: 0 18px 42px rgba(3,8,28,.24);

    border: 0;
    background: transparent;
    border-radius: 18px;
    padding: 0;
    height: 100%;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }

  .jsonFormatterTool .toolHead{
    display:flex;
    gap:12px;
    align-items:flex-start;
    justify-content:space-between;
    flex-wrap:wrap;
    margin-bottom:10px;
  }

  .jsonFormatterTool .toolTitle{
    color: var(--df-pane-title);
    font-weight: 950;
    font-size: 15px;
    letter-spacing: .2px;
    text-shadow: none;
  }

  .jsonFormatterTool .toolDesc{
    color: var(--df-pane-hint);
    font-size: 12px;
    margin-top: 3px;
    line-height: 1.5;
    text-shadow: none;
  }

  .jsonFormatterTool .actions{
    display:flex;
    gap:8px;
    flex-wrap:wrap;
    align-items:center;
    justify-content:flex-end;
  }

  .jsonFormatterTool .btn{
    height: 38px;
    display:inline-flex;
    align-items:center;
    justify-content:center;
    gap:8px;
    border: 1px solid rgba(255,255,255,.12);
    background: rgba(255,255,255,.06);
    color: rgba(239,244,255,.94);
    padding: 0 16px;
    border-radius: 999px;
    font-size: 12px;
    font-weight: 900;
    letter-spacing: .2px;
    cursor: pointer;
    user-select:none;
    white-space: nowrap;
    transition: transform .16s ease, box-shadow .16s ease, border-color .16s ease, background .16s ease, opacity .16s ease;
    box-shadow: var(--df-shadow-1);
    backdrop-filter: blur(10px);
  }

  .jsonFormatterTool .btn:hover{
    transform: translateY(-1px);
    border-color: rgba(255,255,255,.20);
    background: rgba(255,255,255,.09);
  }

  .jsonFormatterTool .btn:active{
    transform: translateY(0);
  }

  .jsonFormatterTool .btn:disabled{
    opacity: .48;
    cursor: not-allowed;
    transform: none;
    box-shadow: none;
  }

  .jsonFormatterTool .btn.primary{
    color: #073b2a;
    border-color: rgba(158,243,200,.36);
    background: linear-gradient(180deg, rgba(227,255,240,.98), rgba(201,248,220,.95));
  }

  .jsonFormatterTool .btn.ghost{
    background: rgba(255,255,255,.10);
    color: rgba(239,244,255,.96);
  }

  .jsonFormatterTool .btn.danger{
    color: #6f1024;
    border-color: rgba(255,138,160,.32);
    background: linear-gradient(180deg, rgba(255,227,233,.96), rgba(248,205,216,.92));
  }

  .jsonFormatterTool .btn.isActive{
    box-shadow:
      0 0 0 3px rgba(158,243,200,.14),
      0 10px 28px rgba(117,82,255,.22);
    border-color: rgba(158,243,200,.45);
  }

  .jsonFormatterTool .statusBar{
    display:flex;
    align-items:center;
    justify-content:space-between;
    gap:12px;
    flex-wrap:wrap;
    margin: 2px 0 12px;
    padding: 10px 12px;
    border: 1px solid var(--df-status-border);
    border-radius: 14px;
    background: var(--df-status-bg);
    backdrop-filter: blur(8px);
  }

  .jsonFormatterTool .statusMsg{
    color: #15803d;
    font-size: 12px;
    font-weight: 800;
    text-shadow: none;
  }

  .jsonFormatterTool .statusMsg.errorMsg{ color: #b45309; }
  .jsonFormatterTool .statusMsg.warnMsg{ color: #92400e; }

  .jsonFormatterTool .metaPills{
    display:flex;
    gap:8px;
    flex-wrap:wrap;
  }

  .jsonFormatterTool .pill{
    padding: 6px 10px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 800;
    color: var(--df-pill-text);
    background: var(--df-pill-bg);
    border: 1px solid rgba(255,255,255,.08);
  }

  .jsonFormatterTool .editorWrap{
    position: relative;
    height: 60vh;
    min-height: 360px;
    max-height: 90vh;
    display: flex;
    flex-direction: column;
  }

  .jsonFormatterTool .editorWrap.resizing{
    user-select: none;
  }

  .jsonFormatterTool .grid{
    flex: 1 1 auto;
    min-height: 0;
    height: 100%;
    display:grid;
    gap:14px;
  }

  @media (min-width: 960px){
    .jsonFormatterTool .grid{ grid-template-columns: 1fr 1fr; }
  }

  .jsonFormatterTool .pane{
    border: 1px solid var(--df-pane-border);
    background: var(--df-pane-bg);
    border-radius: 20px;
    padding: 12px;
    display:flex;
    flex-direction: column;
    min-height: 0;
    box-shadow:
      inset 0 1px 0 rgba(255,255,255,.05),
      var(--df-shadow-2);
    backdrop-filter: blur(10px);
    transition: box-shadow .22s ease, border-color .22s ease, transform .22s ease;
  }

  .jsonFormatterTool .pane:hover{
    border-color: rgba(255,255,255,.18);
    box-shadow:
      inset 0 1px 0 rgba(255,255,255,.05),
      var(--df-shadow-3);
  }

  .jsonFormatterTool .paneTop{
    display:flex;
    align-items:center;
    justify-content:space-between;
    gap:10px;
    flex-wrap:wrap;
    margin-bottom: 10px;
  }

  .jsonFormatterTool .paneTitle{
    color: var(--df-pane-title);
    font-size: 12px;
    font-weight: 950;
    letter-spacing: .18em;
    text-transform: uppercase;
    text-shadow: none;
  }

  .jsonFormatterTool .paneHint{
    color: var(--df-pane-hint);
    font-size: 11px;
    font-weight: 800;
    text-shadow: none;
  }

  .jsonFormatterTool .ta{
    width: 100%;
    flex: 1 1 auto;
    min-height: 0;
    height: auto;
    resize: none;
    border-radius: 16px;
    border: 1px solid var(--df-editor-border);
    background: var(--df-editor-bg);
    color: var(--df-editor-fg);
    padding: 14px;
    outline: none;
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
    font-size: 13px;
    line-height: 1.65;
    font-weight: 700;
    letter-spacing: .01em;
    -webkit-font-smoothing: antialiased;
    text-rendering: optimizeLegibility;
    text-shadow: none;
    filter: none;
    caret-color: #2563eb;
    box-shadow:
      inset 0 1px 0 rgba(255,255,255,.20),
      0 1px 2px rgba(15,23,42,.04);
    transition: border-color .16s ease, box-shadow .16s ease, background .16s ease;
  }

  .jsonFormatterTool .ta::placeholder{
    color: var(--df-editor-placeholder);
    opacity: 1;
    font-weight: 700;
  }

  .jsonFormatterTool .ta:focus{
    border-color: rgba(158,243,200,.42);
    box-shadow:
      0 0 0 3px rgba(158,243,200,.10),
      0 8px 30px rgba(117,82,255,.10);
  }

  .jsonFormatterTool .out.hasOutput{
    background: var(--df-editor-bg);
    color: var(--df-editor-fg);
  }

  .jsonFormatterTool .flashPane{
    animation: jsonFormatterPaneFlash .55s ease;
  }

  @keyframes jsonFormatterPaneFlash{
    0%{
      box-shadow:
        inset 0 1px 0 rgba(255,255,255,.05),
        0 0 0 0 rgba(158,243,200,0);
      border-color: rgba(158,243,200,.18);
    }
    45%{
      box-shadow:
        inset 0 1px 0 rgba(255,255,255,.05),
        0 0 0 4px rgba(158,243,200,.12),
        0 16px 38px rgba(117,82,255,.18);
      border-color: rgba(158,243,200,.40);
    }
    100%{
      box-shadow:
        inset 0 1px 0 rgba(255,255,255,.05),
        var(--df-shadow-2);
      border-color: var(--df-pane-border);
    }
  }

  .jsonFormatterTool .opts{
    display:flex;
    flex-wrap:wrap;
    gap:12px;
    margin-top:10px;
    padding-top: 12px;
    border-top: 1px solid rgba(255,255,255,.08);
  }

  .jsonFormatterTool .chk{
    display:flex;
    gap:8px;
    align-items:center;
    color: var(--df-option-text);
    font-size: 12px;
    font-weight: 800;
    user-select:none;
    text-shadow: none;
  }

  .jsonFormatterTool .chk span{
    color: inherit;
  }

  .jsonFormatterTool .chk input{
    accent-color: #7ef0be;
  }

  .jsonFormatterTool .resizeHandle{
    margin: 10px auto 0;
    width: 78px;
    height: 18px;
    border: 1px solid rgba(255,255,255,.11);
    border-radius: 999px;
    background: linear-gradient(180deg, rgba(255,255,255,.10), rgba(255,255,255,.05));
    display:flex;
    align-items:center;
    justify-content:center;
    gap:4px;
    cursor: ns-resize;
    box-shadow: 0 10px 24px rgba(3,8,28,.18);
    transition: transform .16s ease, box-shadow .16s ease, border-color .16s ease;
    touch-action: none;
    backdrop-filter: blur(8px);
  }

  .jsonFormatterTool .resizeHandle:hover{
    transform: translateY(-1px);
    border-color: rgba(158,243,200,.28);
    box-shadow: 0 14px 30px rgba(117,82,255,.18);
  }

  .jsonFormatterTool .resizeHandle span{
    width: 6px;
    height: 6px;
    border-radius: 999px;
    background: rgba(231,237,255,.72);
    display:block;
  }

  .theme.theme-light .jsonFormatterTool .toolTitle,
  .theme-light .jsonFormatterTool .toolTitle{
    color: #24324d !important;
  }

  .theme.theme-light .jsonFormatterTool .toolDesc,
  .theme-light .jsonFormatterTool .toolDesc{
    color: #62708d !important;
  }

  .theme.theme-light .jsonFormatterTool .paneTitle,
  .theme-light .jsonFormatterTool .paneTitle{
    color: #1f2a44 !important;
  }

  .theme.theme-light .jsonFormatterTool .paneHint,
  .theme-light .jsonFormatterTool .paneHint{
    color: #5b6786 !important;
  }

  .theme.theme-light .jsonFormatterTool .chk,
  .theme-light .jsonFormatterTool .chk{
    color: #334155 !important;
  }

  .theme.theme-light .jsonFormatterTool .chk span,
  .theme-light .jsonFormatterTool .chk span{
    color: #334155 !important;
  }

  .theme.theme-light .jsonFormatterTool .opts,
  .theme-light .jsonFormatterTool .opts{
    border-top-color: rgba(74,88,132,.14) !important;
  }

  .theme.theme-light .jsonFormatterTool .btn.ghost,
  .theme-light .jsonFormatterTool .btn.ghost{
    color: #334155;
  }

  .theme.theme-light .jsonFormatterTool .resizeHandle,
  .theme-light .jsonFormatterTool .resizeHandle{
    border-color: rgba(74,88,132,.14);
    background: linear-gradient(180deg, rgba(255,255,255,.92), rgba(244,247,255,.88));
  }

  .theme.theme-light .jsonFormatterTool .resizeHandle span,
  .theme-light .jsonFormatterTool .resizeHandle span{
    background: rgba(76,87,125,.55);
  }

  .theme.theme-light .jsonFormatterTool .pane,
  .theme-light .jsonFormatterTool .pane{
    box-shadow:
      inset 0 1px 0 rgba(255,255,255,.18),
      0 12px 30px rgba(76,87,125,.10) !important;
  }

  @media (max-width: 980px){
    .jsonFormatterTool .statusBar{
      align-items:flex-start;
    }

    .jsonFormatterTool .editorWrap{
      min-height: 420px;
      height: 60vh;
    }
  }
`]
})
export class JsonFormatterToolComponent implements OnInit, OnDestroy {
  constructor(@Inject(DOCUMENT) private doc: any, private store: DataFormattersStore) {}

  input = '';
  output = '';
  error = '';
  statusText = '';

  sortKeys = false;
  allowTrailingCommas = true;
  allowSingleQuotes = true;

  activeAction: ActionType = '';
  isDirty = false;
  flashOutput = false;

  panelHeightPx = Math.round((typeof window !== 'undefined' ? window.innerHeight : 900) * 0.6);
  isResizing = false;

  private off: any = null;
  private actionTimer: any = null;
  private flashTimer: any = null;
  private statusTimer: any = null;

  ngOnInit(): void {
    const win: any = this.doc?.defaultView || window;
    this.panelHeightPx = this.getDefaultHeight();

    const handler = (ev: any) => {
      const d = ev?.detail;
      if (!d || d.id !== 'json') return;

      this.input = String(d.text ?? '');
      this.output = '';
      this.error = '';
      this.statusText = this.input ? '📥 Input file loaded. Ready to beautify or minify.' : '';
      this.isDirty = !!this.input;
      this.publish();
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

    clearTimeout(this.actionTimer);
    clearTimeout(this.flashTimer);
    clearTimeout(this.statusTimer);
  }

  @HostListener('window:mouseup')
  stopResizeMouse(): void {
    this.isResizing = false;
  }

  @HostListener('window:touchend')
  stopResizeTouch(): void {
    this.isResizing = false;
  }

  @HostListener('window:mousemove', ['$event'])
  onMouseMove(event: MouseEvent): void {
    if (!this.isResizing) return;
    this.applyResize(event.clientY);
  }

  @HostListener('window:touchmove', ['$event'])
  onTouchMove(event: TouchEvent): void {
    if (!this.isResizing || !event.touches?.length) return;
    this.applyResize(event.touches[0].clientY);
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    const max = this.getMaxHeight();
    if (this.panelHeightPx > max) {
      this.panelHeightPx = max;
    }
  }

  startResize(event: MouseEvent): void {
    event.preventDefault();
    this.isResizing = true;
  }

  startResizeTouch(event: TouchEvent): void {
    event.preventDefault();
    this.isResizing = true;
  }

  private applyResize(pointerY: number): void {
    const topOffset = this.getEditorTopOffset();
    const nextHeight = pointerY - topOffset;
    const min = 360;
    const max = this.getMaxHeight();
    this.panelHeightPx = Math.max(min, Math.min(nextHeight, max));
  }

  private getEditorTopOffset(): number {
    const el = this.doc?.querySelector?.('app-json-formatter-tool .editorWrap');
    if (el?.getBoundingClientRect) {
      return el.getBoundingClientRect().top;
    }
    return 0;
  }

  private getDefaultHeight(): number {
    const h = typeof window !== 'undefined' ? window.innerHeight : 900;
    return Math.max(360, Math.round(h * 0.6));
  }

  private getMaxHeight(): number {
    const h = typeof window !== 'undefined' ? window.innerHeight : 900;
    return Math.round(h * 0.9);
  }

  onInputChange(): void {
    this.error = '';
    this.statusText = '';
    this.activeAction = '';
    this.isDirty = !!this.input;

    if (!this.input && !this.output) {
      this.publish();
    }
  }

  private setAction(action: ActionType, message = ''): void {
    this.activeAction = action;
    this.statusText = message;

    clearTimeout(this.actionTimer);
    this.actionTimer = setTimeout(() => {
      this.activeAction = '';
    }, 1400);
  }

  private flashOutputPane(): void {
    this.flashOutput = false;
    clearTimeout(this.flashTimer);

    setTimeout(() => {
      this.flashOutput = true;
      this.flashTimer = setTimeout(() => {
        this.flashOutput = false;
      }, 600);
    });
  }

  private setTempStatus(message: string, ms = 2400): void {
    this.statusText = message;
    clearTimeout(this.statusTimer);
    this.statusTimer = setTimeout(() => {
      if (!this.error && !this.isDirty) {
        this.statusText = '';
      }
    }, ms);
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
    this.statusText = '🧹 Input and output cleared.';
    this.isDirty = false;
    this.setAction('clear', this.statusText);
    this.publish();
  }

  private normalizeJsonText(s: string): string {
    let t = s;

    if (this.allowSingleQuotes) {
      t = t.replace(
        /'([^'\\\\]*(?:\\\\.[^'\\\\]*)*)'/g,
        (_m, g1) => '"' + String(g1).replace(/"/g, '\\"') + '"'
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
      this.isDirty = false;
      this.setAction('beautify', '✨ JSON beautified successfully.');
      this.flashOutputPane();
    } catch (e: any) {
      this.error = 'Invalid JSON: ' + (e?.message || e);
      this.output = '';
      this.activeAction = '';
      this.isDirty = true;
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
      this.isDirty = false;
      this.setAction('minify', '🗜️ JSON minified successfully.');
      this.flashOutputPane();
    } catch (e: any) {
      this.error = 'Invalid JSON: ' + (e?.message || e);
      this.output = '';
      this.activeAction = '';
      this.isDirty = true;
    }
    this.publish();
  }

  async copy() {
    const text = this.output || '';
    if (!text) return;

    try {
      if (typeof navigator !== 'undefined' && (navigator as any)?.clipboard?.writeText) {
        await (navigator as any).clipboard.writeText(text);
        this.setAction('copy', '📋 Output copied to clipboard.');
        this.setTempStatus('📋 Output copied to clipboard.');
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

      this.setAction('copy', '📋 Output copied to clipboard.');
      this.setTempStatus('📋 Output copied to clipboard.');
    } catch {
      this.error = 'Copy failed. Please copy manually from the output box.';
    }
  }
}