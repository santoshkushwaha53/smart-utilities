import { CommonModule, DOCUMENT } from '@angular/common';
import { Component, HostListener, Inject, OnDestroy, OnInit, ViewEncapsulation } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DataFormattersStore } from '../data-formatters.store';

type Row = string[];
type ActionType = 'render' | 'copy' | 'download' | 'clear' | '';

@Component({
  selector: 'app-csv-viewer-tool',
  standalone: true,
  imports: [CommonModule, FormsModule],
  encapsulation: ViewEncapsulation.None,
  template: `
  <div class="toolCard csvViewerTool">
<div class="stepFlow"><div class="stepNode" [class.done]="!!input"><span class="stepCircle">1</span><span class="stepText">Add data</span></div><span class="stepConnector" aria-hidden="true"></span><div class="stepNode" [class.done]="rows.length > 0"><span class="stepCircle">2</span><span class="stepText">View</span></div><span class="stepConnector" aria-hidden="true"></span><div class="stepNode" [class.done]="rows.length > 0"><span class="stepCircle">3</span><span class="stepText">Copy</span></div></div>
    <div class="toolHead">
      <div>
        <div class="toolTitle">CSV Formatter / Viewer</div>
        <div class="toolDesc">Paste CSV, choose delimiter, render preview, copy, and download the current CSV.</div>
      </div>

      <div class="actions">
        <select class="sel" [(ngModel)]="delimiter" (change)="parse()">
          <option value=",">Comma (,)</option>
          <option value=";">Semicolon (;)</option>
          <option value="\\t">Tab (\\t)</option>
          <option value="|">Pipe (|)</option>
        </select>

        <button
          class="btn primary"
          type="button"
          [class.isActive]="activeAction === 'render'"
          (click)="parse()"
        >
          <span>{{ activeAction === 'render' ? '✅' : '📊' }}</span>
          <span>{{ activeAction === 'render' ? 'Rendered' : 'Render Table' }}</span>
        </button>

        <button
          class="btn ghost"
          type="button"
          [disabled]="!hasContent()"
          [class.isActive]="activeAction === 'copy'"
          (click)="copy()"
        >
          <span>{{ activeAction === 'copy' ? '✅' : '📋' }}</span>
          <span>{{ activeAction === 'copy' ? 'Copied' : 'Copy' }}</span>
        </button>

        <button
          class="btn ghost"
          type="button"
          [disabled]="!hasContent()"
          [class.isActive]="activeAction === 'download'"
          (click)="download()"
        >
          <span>{{ activeAction === 'download' ? '✅' : '⬇️' }}</span>
          <span>{{ activeAction === 'download' ? 'Downloaded' : 'Download CSV' }}</span>
        </button>

        <button
          class="btn danger"
          type="button"
          [disabled]="!input && !headers.length && !rows.length"
          [class.isActive]="activeAction === 'clear'"
          (click)="clear()"
        >
          <span>{{ activeAction === 'clear' ? '✅' : '🧹' }}</span>
          <span>{{ activeAction === 'clear' ? 'Cleared' : 'Clear' }}</span>
        </button>
      </div>
    </div>

    <div class="statusBar" *ngIf="statusText || isDirty || error">
      <div class="statusMsg" [class.errorMsg]="!!error" [class.warnMsg]="isDirty && !error">
        <span *ngIf="error">⚠️ {{ error }}</span>
        <span *ngIf="!error && isDirty">✍️ Input changed. Click Render Table to refresh the preview.</span>
        <span *ngIf="!error && !isDirty && statusText">{{ statusText }}</span>
      </div>

      <div class="metaPills">
        <span class="pill" *ngIf="input">Input: {{ input.length | number }} chars</span>
        <span class="pill" *ngIf="headers.length">Columns: {{ headers.length }}</span>
        <span class="pill" *ngIf="rows.length">Rows: {{ rows.length }}</span>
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
            <div class="paneHint">Paste raw CSV here</div>
          </div>

          <textarea
            [(ngModel)]="input"
            (ngModelChange)="onInputChange()"
            class="ta"
            spellcheck="false"
            placeholder="name,age
Santosh,30
Sohum,4"
          ></textarea>
        </div>

        <div class="pane">
          <div class="paneTop">
            <div class="paneTitle">Output Preview</div>
            <div class="paneHint">
              {{ rows.length || headers.length ? 'Rendered table ready' : 'Paste CSV and render the preview' }}
            </div>
          </div>

          <div class="previewCard" *ngIf="rows.length || headers.length; else empty">
            <div class="previewTop">
              <div class="previewBadge">Table View</div>
              <div class="previewMeta">{{ headers.length }} cols · {{ rows.length }} rows</div>
            </div>

            <div class="tableWrap">
              <table class="tbl">
                <thead *ngIf="headers.length">
                  <tr>
                    @for (h of headers; track $index) {
                      <th>{{ h }}</th>
                    }
                  </tr>
                </thead>
                <tbody>
                  @for (r of rows; track $index) {
                    <tr>
                      @for (c of r; track $index) {
                        <td>{{ c }}</td>
                      }
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>

          <ng-template #empty>
            <div class="empty">
              <div class="emptyIcon">📄</div>
              <div class="emptyTitle">No preview yet</div>
              <div class="emptyText">Paste CSV and click “Render Table”.</div>
            </div>
          </ng-template>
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
  .csvViewerTool{
    display:block;

    --df-editor-bg: var(--df-editor-bg, linear-gradient(180deg, rgba(255,255,255,.08), rgba(255,255,255,.05)));
    --df-editor-fg: var(--df-editor-fg, rgba(239,244,255,.96));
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

  .csvViewerTool .toolHead{
    display:flex;
    gap:12px;
    align-items:flex-start;
    justify-content:space-between;
    flex-wrap:wrap;
    margin-bottom:10px;
  }

  .csvViewerTool .toolTitle{
    color: var(--df-pane-title);
    font-weight: 950;
    font-size: 15px;
    letter-spacing: .2px;
  }

  .csvViewerTool .toolDesc{
    color: var(--df-pane-hint);
    font-size: 12px;
    margin-top: 3px;
    line-height: 1.5;
  }

  .csvViewerTool .actions{
    display:flex;
    gap:8px;
    flex-wrap:wrap;
    align-items:center;
    justify-content:flex-end;
  }

  .csvViewerTool .sel{
    height: 38px;
    border: 1px solid rgba(255,255,255,.12);
    background: rgba(255,255,255,.06);
    color: var(--df-editor-fg);
    padding: 0 12px;
    border-radius: 999px;
    font-size: 12px;
    font-weight: 800;
    outline: none;
    box-shadow: var(--df-shadow-1);
    backdrop-filter: blur(10px);
  }

  .csvViewerTool .sel:focus{
    border-color: rgba(158,243,200,.42);
    box-shadow: 0 0 0 3px rgba(158,243,200,.10), var(--df-shadow-1);
  }

  .csvViewerTool .btn{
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
    white-space: nowrap;
    transition: transform .16s ease, box-shadow .16s ease, border-color .16s ease, background .16s ease, opacity .16s ease;
    box-shadow: var(--df-shadow-1);
    backdrop-filter: blur(10px);
  }

  .csvViewerTool .btn:hover{
    transform: translateY(-1px);
    border-color: rgba(255,255,255,.20);
    background: rgba(255,255,255,.09);
  }

  .csvViewerTool .btn:disabled{
    opacity: .48;
    cursor: not-allowed;
    transform: none;
    box-shadow: none;
  }

  .csvViewerTool .btn.primary{
    color: #073b2a;
    border-color: rgba(158,243,200,.36);
    background: linear-gradient(180deg, rgba(227,255,240,.98), rgba(201,248,220,.95));
  }

  .csvViewerTool .btn.ghost{
    background: rgba(255,255,255,.10);
    color: rgba(239,244,255,.96);
  }

  .csvViewerTool .btn.danger{
    color: #6f1024;
    border-color: rgba(255,138,160,.32);
    background: linear-gradient(180deg, rgba(255,227,233,.96), rgba(248,205,216,.92));
  }

  .csvViewerTool .btn.isActive{
    box-shadow: 0 0 0 3px rgba(158,243,200,.14), 0 10px 28px rgba(117,82,255,.22);
    border-color: rgba(158,243,200,.45);
  }

  .csvViewerTool .statusBar{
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

  .csvViewerTool .statusMsg{
    color: #15803d;
    font-size: 12px;
    font-weight: 800;
  }

  .csvViewerTool .statusMsg.errorMsg{ color: #b45309; }
  .csvViewerTool .statusMsg.warnMsg{ color: #92400e; }

  .csvViewerTool .metaPills{
    display:flex;
    gap:8px;
    flex-wrap:wrap;
  }

  .csvViewerTool .pill{
    padding: 6px 10px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 800;
    color: var(--df-pill-text);
    background: var(--df-pill-bg);
    border: 1px solid rgba(255,255,255,.08);
  }

  .csvViewerTool .editorWrap{
    position: relative;
    height: 60vh;
    min-height: 360px;
    max-height: 90vh;
    display: flex;
    flex-direction: column;
  }

  .csvViewerTool .editorWrap.resizing{
    user-select: none;
  }

  .csvViewerTool .grid{
    flex: 1 1 auto;
    min-height: 0;
    height: 100%;
    display:grid;
    gap:14px;
  }

  @media (min-width: 960px){
    .csvViewerTool .grid{ grid-template-columns: 1fr 1fr; }
  }

  .csvViewerTool .pane{
    border: 1px solid var(--df-pane-border);
    background: var(--df-pane-bg);
    border-radius: 20px;
    padding: 12px;
    display:flex;
    flex-direction: column;
    min-height: 0;
    box-shadow: inset 0 1px 0 rgba(255,255,255,.05), var(--df-shadow-2);
    backdrop-filter: blur(10px);
    overflow: hidden;
  }

  .csvViewerTool .paneTop{
    display:flex;
    align-items:center;
    justify-content:space-between;
    gap:10px;
    flex-wrap:wrap;
    margin-bottom: 10px;
  }

  .csvViewerTool .paneTitle{
    color: var(--df-pane-title);
    font-size: 12px;
    font-weight: 950;
    letter-spacing: .18em;
    text-transform: uppercase;
  }

  .csvViewerTool .paneHint{
    color: var(--df-pane-hint);
    font-size: 11px;
    font-weight: 800;
  }

  .csvViewerTool .ta{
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
    box-shadow: inset 0 1px 0 rgba(255,255,255,.20), 0 1px 2px rgba(15,23,42,.04);
  }

  .csvViewerTool .ta::placeholder{
    color: var(--df-editor-placeholder);
    opacity: 1;
    font-weight: 700;
  }

  .csvViewerTool .ta:focus{
    border-color: rgba(158,243,200,.42);
    box-shadow: 0 0 0 3px rgba(158,243,200,.10), 0 8px 30px rgba(117,82,255,.10);
  }

  .csvViewerTool .previewCard{
    flex: 1 1 auto;
    min-height: 0;
    display:flex;
    flex-direction:column;
    border: 1px solid var(--df-editor-border);
    border-radius: 16px;
    background: var(--df-editor-bg);
    overflow: hidden;
    box-shadow: inset 0 1px 0 rgba(255,255,255,.20), 0 1px 2px rgba(15,23,42,.04);
  }

  .csvViewerTool .previewTop{
    display:flex;
    align-items:center;
    justify-content:space-between;
    gap:10px;
    padding: 10px 12px;
    border-bottom: 1px solid var(--df-editor-border);
    background: rgba(255,255,255,.04);
  }

  .csvViewerTool .previewBadge{
    font-size: 11px;
    font-weight: 900;
    padding: 5px 10px;
    border-radius: 999px;
    border: 1px solid rgba(158,243,200,.30);
    background: rgba(158,243,200,.10);
    color: var(--df-editor-fg);
  }

  .csvViewerTool .previewMeta{
    font-size: 11px;
    font-weight: 800;
    color: var(--df-pane-hint);
  }

  .csvViewerTool .tableWrap{
    flex: 1 1 auto;
    min-height: 0;
    overflow: auto;
  }

  .csvViewerTool .tbl{
    border-collapse: separate;
    border-spacing: 0;
    width: 100%;
    min-width: 520px;
  }

  .csvViewerTool th,
  .csvViewerTool td{
    padding: 10px 12px;
    border-bottom: 1px solid rgba(255,255,255,.06);
    font-size: 12px;
    color: var(--df-editor-fg);
    white-space: nowrap;
    text-align: left;
  }

  .csvViewerTool th{
    position: sticky;
    top: 0;
    z-index: 1;
    font-weight: 950;
    letter-spacing: .2px;
    background: color-mix(in oklab, var(--df-editor-bg) 88%, rgba(0,0,0,.12));
    border-bottom: 1px solid rgba(255,255,255,.10);
  }

  .csvViewerTool tr:hover td{
    background: rgba(255,255,255,.03);
  }

  .csvViewerTool .empty{
    flex: 1 1 auto;
    min-height: 0;
    display:grid;
    place-items:center;
    text-align:center;
    border: 1px dashed var(--df-editor-border);
    border-radius: 16px;
    background: var(--df-editor-bg);
    padding: 20px;
  }

  .csvViewerTool .emptyIcon{
    font-size: 28px;
    margin-bottom: 8px;
  }

  .csvViewerTool .emptyTitle{
    color: var(--df-editor-fg);
    font-size: 15px;
    font-weight: 900;
  }

  .csvViewerTool .emptyText{
    color: var(--df-editor-placeholder);
    font-size: 12px;
    font-weight: 700;
    margin-top: 4px;
  }

  .csvViewerTool .resizeHandle{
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
    touch-action: none;
  }

  .csvViewerTool .resizeHandle span{
    width: 6px;
    height: 6px;
    border-radius: 999px;
    background: rgba(231,237,255,.72);
    display:block;
  }

  .theme.theme-light .csvViewerTool .toolTitle,
  .theme-light .csvViewerTool .toolTitle{ color: #24324d !important; }

  .theme.theme-light .csvViewerTool .toolDesc,
  .theme-light .csvViewerTool .toolDesc{ color: #62708d !important; }

  .theme.theme-light .csvViewerTool .paneTitle,
  .theme-light .csvViewerTool .paneTitle{ color: #1f2a44 !important; }

  .theme.theme-light .csvViewerTool .paneHint,
  .theme-light .csvViewerTool .paneHint{ color: #5b6786 !important; }

  .theme.theme-light .csvViewerTool .sel,
  .theme-light .csvViewerTool .sel{ color: #334155; }

  .theme.theme-light .csvViewerTool .btn.ghost,
  .theme-light .csvViewerTool .btn.ghost{ color: #334155; }

  .theme.theme-light .csvViewerTool th,
  .theme-light .csvViewerTool th,
  .theme.theme-light .csvViewerTool td,
  .theme-light .csvViewerTool td{ color: #172033; }

  .theme.theme-light .csvViewerTool .resizeHandle,
  .theme-light .csvViewerTool .resizeHandle{
    border-color: rgba(74,88,132,.14);
    background: linear-gradient(180deg, rgba(255,255,255,.92), rgba(244,247,255,.88));
  }

  .theme.theme-light .csvViewerTool .resizeHandle span,
  .theme-light .csvViewerTool .resizeHandle span{
    background: rgba(76,87,125,.55);
  }

  @media (max-width: 980px){
    .csvViewerTool .statusBar{ align-items:flex-start; }
    .csvViewerTool .editorWrap{ min-height: 420px; height: 60vh; }
  }
`]
})
export class CsvViewerToolComponent implements OnInit, OnDestroy {
  constructor(@Inject(DOCUMENT) private doc: any, private store: DataFormattersStore) {}

  input = '';
  delimiter: ',' | ';' | '\\t' | '|' = ',';

  headers: string[] = [];
  rows: Row[] = [];
  error = '';
  statusText = '';

  activeAction: ActionType = '';
  isDirty = false;

  panelHeightPx = Math.round((typeof window !== 'undefined' ? window.innerHeight : 900) * 0.6);
  isResizing = false;

  private off: any = null;
  private actionTimer: any = null;
  private statusTimer: any = null;

  ngOnInit(): void {
    const win: any = this.doc?.defaultView || window;
    this.panelHeightPx = this.getDefaultHeight();

    const handler = (ev: any) => {
      const d = ev?.detail;
      if (!d || d.id !== 'csv') return;

      this.input = String(d.text ?? '');
      this.error = '';
      this.statusText = this.input ? '📥 CSV file loaded. Ready to render the table.' : '';
      this.isDirty = !!this.input;
      this.parse();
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
    if (this.panelHeightPx > max) this.panelHeightPx = max;
  }

  onInputChange(): void {
    this.error = '';
    this.statusText = '';
    this.activeAction = '';
    this.isDirty = !!this.input;
  }

  clear(): void {
    this.input = '';
    this.headers = [];
    this.rows = [];
    this.error = '';
    this.statusText = '🧹 Input and table preview cleared.';
    this.isDirty = false;
    this.setAction('clear', this.statusText);
    this.publish('');
  }

  parse(): void {
    this.error = '';
    this.headers = [];
    this.rows = [];

    const txt = (this.input || '').trim();
    if (!txt) {
      this.publish('');
      return;
    }

    try {
      const delim = this.delimiter === '\\t' ? '\t' : this.delimiter;
      const lines = txt.split(/\r?\n/).filter(l => l.trim().length > 0);
      const data = lines.map(l => this.splitCsvLine(l, delim));

      this.headers = data[0] || [];
      this.rows = data.slice(1);
      this.isDirty = false;
      this.setAction('render', '📊 CSV rendered successfully.');
      this.publish(txt);
    } catch (e: any) {
      this.error = `CSV parse failed: ${e?.message || e}`;
      this.publish('');
      this.activeAction = '';
      this.isDirty = true;
    }
  }

  hasContent(): boolean {
    return !!this.getCsvText();
  }

  async copy(): Promise<void> {
    const text = this.getCsvText();
    if (!text) return;

    try {
      if (typeof navigator !== 'undefined' && (navigator as any)?.clipboard?.writeText) {
        await (navigator as any).clipboard.writeText(text);
        this.setAction('copy', '📋 CSV copied to clipboard.');
        this.setTempStatus('📋 CSV copied to clipboard.');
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

      this.setAction('copy', '📋 CSV copied to clipboard.');
      this.setTempStatus('📋 CSV copied to clipboard.');
    } catch {
      this.error = 'Copy failed. Please copy manually.';
    }
  }

  download(): void {
    const text = this.getCsvText();
    if (!text) return;

    try {
      const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = this.doc.createElement('a');
      a.href = url;
      a.download = 'formatted-data.csv';
      this.doc.body.appendChild(a);
      a.click();
      this.doc.body.removeChild(a);
      URL.revokeObjectURL(url);

      this.setAction('download', '⬇️ CSV downloaded successfully.');
      this.setTempStatus('⬇️ CSV downloaded successfully.');
    } catch {
      this.error = 'Download failed. Please try again.';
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

  private publish(content: string): void {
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

  private splitCsvLine(line: string, delim: string): string[] {
    const out: string[] = [];
    let cur = '';
    let inQ = false;

    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQ && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQ = !inQ;
        }
        continue;
      }
      if (!inQ && ch === delim) {
        out.push(cur);
        cur = '';
        continue;
      }
      cur += ch;
    }
    out.push(cur);
    return out.map(s => s.trim());
  }

  private getCsvText(): string {
    return (this.input || '').trim();
  }

  private applyResize(pointerY: number): void {
    const topOffset = this.getEditorTopOffset();
    const nextHeight = pointerY - topOffset;
    const min = 360;
    const max = this.getMaxHeight();
    this.panelHeightPx = Math.max(min, Math.min(nextHeight, max));
  }

  private getEditorTopOffset(): number {
    const el = this.doc?.querySelector?.('app-csv-viewer-tool .editorWrap');
    if (el?.getBoundingClientRect) return el.getBoundingClientRect().top;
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

  private setAction(action: ActionType, message = ''): void {
    this.activeAction = action;
    this.statusText = message;

    clearTimeout(this.actionTimer);
    this.actionTimer = setTimeout(() => {
      this.activeAction = '';
    }, 1400);
  }

  private setTempStatus(message: string, ms = 2400): void {
    this.statusText = message;
    clearTimeout(this.statusTimer);
    this.statusTimer = setTimeout(() => {
      if (!this.error && !this.isDirty) this.statusText = '';
    }, ms);
  }
}