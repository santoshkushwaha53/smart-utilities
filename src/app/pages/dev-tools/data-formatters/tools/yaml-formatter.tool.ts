import { CommonModule, DOCUMENT } from '@angular/common';
import { Component, HostListener, Inject, ViewEncapsulation } from '@angular/core';
import { FormsModule } from '@angular/forms';
import * as jsyaml from 'js-yaml';

type ActionType = 'format' | 'toJson' | 'copy' | 'clear' | '';

@Component({
  selector: 'app-yaml-formatter-tool',
  standalone: true,
  imports: [CommonModule, FormsModule],
  encapsulation: ViewEncapsulation.None,
  template: `
  <div class="toolCard yamlFormatterTool">
<div class="stepFlow"><div class="stepNode" [class.done]="!!input"><span class="stepCircle">1</span><span class="stepText">Add data</span></div><span class="stepConnector" aria-hidden="true"></span><div class="stepNode" [class.done]="!!output"><span class="stepCircle">2</span><span class="stepText">Format</span></div><span class="stepConnector" aria-hidden="true"></span><div class="stepNode" [class.done]="!!output"><span class="stepCircle">3</span><span class="stepText">Copy</span></div></div>
    <div class="toolHead">
      <div>
        <div class="toolTitle">YAML Formatter</div>
        <div class="toolDesc">Format YAML with consistent indentation, validate parsing errors, and convert YAML to JSON.</div>
      </div>

      <div class="actions">
        <button
          class="btn primary"
          type="button"
          [class.isActive]="activeAction === 'format'"
          (click)="format()"
        >
          <span>{{ activeAction === 'format' ? '✅' : '✨' }}</span>
          <span>{{ activeAction === 'format' ? 'Formatted' : 'Format' }}</span>
        </button>

        <button
          class="btn primary"
          type="button"
          [class.isActive]="activeAction === 'toJson'"
          (click)="toJson()"
        >
          <span>{{ activeAction === 'toJson' ? '✅' : '🔁' }}</span>
          <span>{{ activeAction === 'toJson' ? 'Converted' : 'To JSON' }}</span>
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

    <div class="statusBar" *ngIf="statusText || isDirty || error">
      <div class="statusMsg" [class.errorMsg]="!!error" [class.warnMsg]="isDirty && !error">
        <span *ngIf="error">⚠️ {{ error }}</span>
        <span *ngIf="!error && isDirty">✍️ Input changed. Click Format or To JSON to refresh the output.</span>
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
            <div class="paneHint">Paste raw YAML here</div>
          </div>

          <textarea
            [(ngModel)]="input"
            (ngModelChange)="onInputChange()"
            class="ta"
            spellcheck="false"
            placeholder="name: SmartUtilities
enabled: true"
          ></textarea>
        </div>

        <div class="pane" [class.flashPane]="flashOutput">
          <div class="paneTop">
            <div class="paneTitle">Output</div>
            <div class="paneHint">
              {{ output ? 'Formatted result ready' : 'Formatted YAML / JSON output...' }}
            </div>
          </div>

          <textarea
            [(ngModel)]="output"
            class="ta out"
            [class.hasOutput]="!!output"
            spellcheck="false"
            placeholder="Formatted YAML / JSON output will appear here..."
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
  .yamlFormatterTool{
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

  .yamlFormatterTool .toolHead{
    display:flex;
    gap:12px;
    align-items:flex-start;
    justify-content:space-between;
    flex-wrap:wrap;
    margin-bottom:10px;
  }

  .yamlFormatterTool .toolTitle{
    color: var(--df-pane-title);
    font-weight: 950;
    font-size: 15px;
    letter-spacing: .2px;
    text-shadow: none;
  }

  .yamlFormatterTool .toolDesc{
    color: var(--df-pane-hint);
    font-size: 12px;
    margin-top: 3px;
    line-height: 1.5;
    text-shadow: none;
  }

  .yamlFormatterTool .actions{
    display:flex;
    gap:8px;
    flex-wrap:wrap;
    align-items:center;
    justify-content:flex-end;
  }

  .yamlFormatterTool .btn{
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

  .yamlFormatterTool .btn:hover{
    transform: translateY(-1px);
    border-color: rgba(255,255,255,.20);
    background: rgba(255,255,255,.09);
  }

  .yamlFormatterTool .btn:active{
    transform: translateY(0);
  }

  .yamlFormatterTool .btn:disabled{
    opacity: .48;
    cursor: not-allowed;
    transform: none;
    box-shadow: none;
  }

  .yamlFormatterTool .btn.primary{
    color: #073b2a;
    border-color: rgba(158,243,200,.36);
    background: linear-gradient(180deg, rgba(227,255,240,.98), rgba(201,248,220,.95));
  }

  .yamlFormatterTool .btn.ghost{
    background: rgba(255,255,255,.10);
    color: rgba(239,244,255,.96);
  }

  .yamlFormatterTool .btn.danger{
    color: #6f1024;
    border-color: rgba(255,138,160,.32);
    background: linear-gradient(180deg, rgba(255,227,233,.96), rgba(248,205,216,.92));
  }

  .yamlFormatterTool .btn.isActive{
    box-shadow:
      0 0 0 3px rgba(158,243,200,.14),
      0 10px 28px rgba(117,82,255,.22);
    border-color: rgba(158,243,200,.45);
  }

  .yamlFormatterTool .statusBar{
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

  .yamlFormatterTool .statusMsg{
    color: #15803d;
    font-size: 12px;
    font-weight: 800;
    text-shadow: none;
  }

  .yamlFormatterTool .statusMsg.errorMsg{ color: #b45309; }
  .yamlFormatterTool .statusMsg.warnMsg{ color: #92400e; }

  .yamlFormatterTool .metaPills{
    display:flex;
    gap:8px;
    flex-wrap:wrap;
  }

  .yamlFormatterTool .pill{
    padding: 6px 10px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 800;
    color: var(--df-pill-text);
    background: var(--df-pill-bg);
    border: 1px solid rgba(255,255,255,.08);
  }

  .yamlFormatterTool .editorWrap{
    position: relative;
    height: 60vh;
    min-height: 360px;
    max-height: 90vh;
    display: flex;
    flex-direction: column;
  }

  .yamlFormatterTool .editorWrap.resizing{
    user-select: none;
  }

  .yamlFormatterTool .grid{
    flex: 1 1 auto;
    min-height: 0;
    height: 100%;
    display:grid;
    gap:14px;
  }

  @media (min-width: 960px){
    .yamlFormatterTool .grid{ grid-template-columns: 1fr 1fr; }
  }

  .yamlFormatterTool .pane{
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

  .yamlFormatterTool .pane:hover{
    border-color: rgba(255,255,255,.18);
    box-shadow:
      inset 0 1px 0 rgba(255,255,255,.05),
      var(--df-shadow-3);
  }

  .yamlFormatterTool .paneTop{
    display:flex;
    align-items:center;
    justify-content:space-between;
    gap:10px;
    flex-wrap:wrap;
    margin-bottom: 10px;
  }

  .yamlFormatterTool .paneTitle{
    color: var(--df-pane-title);
    font-size: 12px;
    font-weight: 950;
    letter-spacing: .18em;
    text-transform: uppercase;
    text-shadow: none;
  }

  .yamlFormatterTool .paneHint{
    color: var(--df-pane-hint);
    font-size: 11px;
    font-weight: 800;
    text-shadow: none;
  }

  .yamlFormatterTool .ta{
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

  .yamlFormatterTool .ta::placeholder{
    color: var(--df-editor-placeholder);
    opacity: 1;
    font-weight: 700;
  }

  .yamlFormatterTool .ta:focus{
    border-color: rgba(158,243,200,.42);
    box-shadow:
      0 0 0 3px rgba(158,243,200,.10),
      0 8px 30px rgba(117,82,255,.10);
  }

  .yamlFormatterTool .out.hasOutput{
    background: var(--df-editor-bg);
    color: var(--df-editor-fg);
  }

  .yamlFormatterTool .flashPane{
    animation: yamlFormatterPaneFlash .55s ease;
  }

  @keyframes yamlFormatterPaneFlash{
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

  .yamlFormatterTool .error{
    margin-top: 10px;
    color: rgba(255,200,140,.95);
    font-size: 12px;
    font-weight: 800;
    border: 1px solid rgba(255,200,140,.22);
    background: rgba(255,200,140,.08);
    padding: 10px;
    border-radius: 14px;
    white-space: pre-wrap;
  }

  .yamlFormatterTool .resizeHandle{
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

  .yamlFormatterTool .resizeHandle:hover{
    transform: translateY(-1px);
    border-color: rgba(158,243,200,.28);
    box-shadow: 0 14px 30px rgba(117,82,255,.18);
  }

  .yamlFormatterTool .resizeHandle span{
    width: 6px;
    height: 6px;
    border-radius: 999px;
    background: rgba(231,237,255,.72);
    display:block;
  }

  .theme.theme-light .yamlFormatterTool .toolTitle,
  .theme-light .yamlFormatterTool .toolTitle{
    color: #24324d !important;
  }

  .theme.theme-light .yamlFormatterTool .toolDesc,
  .theme-light .yamlFormatterTool .toolDesc{
    color: #62708d !important;
  }

  .theme.theme-light .yamlFormatterTool .paneTitle,
  .theme-light .yamlFormatterTool .paneTitle{
    color: #1f2a44 !important;
  }

  .theme.theme-light .yamlFormatterTool .paneHint,
  .theme-light .yamlFormatterTool .paneHint{
    color: #5b6786 !important;
  }

  .theme.theme-light .yamlFormatterTool .btn.ghost,
  .theme-light .yamlFormatterTool .btn.ghost{
    color: #334155;
  }

  .theme.theme-light .yamlFormatterTool .resizeHandle,
  .theme-light .yamlFormatterTool .resizeHandle{
    border-color: rgba(74,88,132,.14);
    background: linear-gradient(180deg, rgba(255,255,255,.92), rgba(244,247,255,.88));
  }

  .theme.theme-light .yamlFormatterTool .resizeHandle span,
  .theme-light .yamlFormatterTool .resizeHandle span{
    background: rgba(76,87,125,.55);
  }

  .theme.theme-light .yamlFormatterTool .pane,
  .theme-light .yamlFormatterTool .pane{
    box-shadow:
      inset 0 1px 0 rgba(255,255,255,.18),
      0 12px 30px rgba(76,87,125,.10) !important;
  }

  @media (max-width: 980px){
    .yamlFormatterTool .statusBar{
      align-items:flex-start;
    }

    .yamlFormatterTool .editorWrap{
      min-height: 420px;
      height: 60vh;
    }
  }
`]
})
export class YamlFormatterToolComponent {
  constructor(@Inject(DOCUMENT) private doc: any) {}

  input = '';
  output = '';
  error = '';
  statusText = '';

  activeAction: ActionType = '';
  isDirty = false;
  flashOutput = false;

  panelHeightPx = Math.round((typeof window !== 'undefined' ? window.innerHeight : 900) * 0.6);
  isResizing = false;

  private actionTimer: any = null;
  private flashTimer: any = null;
  private statusTimer: any = null;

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

  onInputChange(): void {
    this.error = '';
    this.statusText = '';
    this.activeAction = '';
    this.isDirty = !!this.input;
  }

  clear(): void {
    this.input = '';
    this.output = '';
    this.error = '';
    this.statusText = '🧹 Input and output cleared.';
    this.isDirty = false;
    this.setAction('clear', this.statusText);
  }

  format(): void {
    this.error = '';
    try {
      const obj = jsyaml.load(this.input || '');
      this.output = jsyaml.dump(obj, { indent: 2, lineWidth: 120, noRefs: true });
      this.isDirty = false;
      this.setAction('format', '✨ YAML formatted successfully.');
      this.flashOutputPane();
    } catch (e: any) {
      this.error = `Invalid YAML: ${e?.message || e}`;
      this.output = '';
      this.activeAction = '';
      this.isDirty = true;
    }
  }

  toJson(): void {
    this.error = '';
    try {
      const obj = jsyaml.load(this.input || '');
      this.output = JSON.stringify(obj, null, 2);
      this.isDirty = false;
      this.setAction('toJson', '🔁 YAML converted to JSON successfully.');
      this.flashOutputPane();
    } catch (e: any) {
      this.error = `Invalid YAML: ${e?.message || e}`;
      this.output = '';
      this.activeAction = '';
      this.isDirty = true;
    }
  }

  async copy(): Promise<void> {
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
    const el = this.doc?.querySelector?.('app-yaml-formatter-tool .editorWrap');
    if (el?.getBoundingClientRect) {
      return el.getBoundingClientRect().top;
    }
    return 0;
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
}