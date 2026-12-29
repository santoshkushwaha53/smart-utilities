import { CommonModule } from '@angular/common';
import { Component, HostListener, ViewEncapsulation } from '@angular/core';
import { FormsModule } from '@angular/forms';

type ActionType = 'format' | 'copy' | 'clear' | '';

@Component({
  selector: 'app-markdown-preview-tool',
  standalone: true,
  imports: [CommonModule, FormsModule],
  encapsulation: ViewEncapsulation.None,
  template: `
  <div class="toolCard markdownPreviewTool">
<div class="stepFlow"><div class="stepNode" [class.done]="!!input"><span class="stepCircle">1</span><span class="stepText">Add data</span></div><span class="stepConnector" aria-hidden="true"></span><div class="stepNode" [class.done]="!!input"><span class="stepCircle">2</span><span class="stepText">Preview</span></div><span class="stepConnector" aria-hidden="true"></span><div class="stepNode" [class.done]="!!input"><span class="stepCircle">3</span><span class="stepText">Copy</span></div></div>
    <div class="toolHead">
      <div>
        <div class="toolTitle">Markdown Preview + Formatter</div>
        <div class="toolDesc">Live preview with basic markdown support. HTML is escaped for safety.</div>
      </div>

      <div class="actions">
        <button
          class="btn primary"
          type="button"
          [class.isActive]="activeAction === 'format'"
          (click)="format()"
        >
          <span>{{ activeAction === 'format' ? '✅' : '✨' }}</span>
          <span>{{ activeAction === 'format' ? 'Formatted' : 'Format (basic)' }}</span>
        </button>

        <button
          class="btn ghost"
          type="button"
          [disabled]="!input"
          [class.isActive]="activeAction === 'copy'"
          (click)="copy()"
        >
          <span>{{ activeAction === 'copy' ? '✅' : '📋' }}</span>
          <span>{{ activeAction === 'copy' ? 'Copied' : 'Copy' }}</span>
        </button>

        <button
          class="btn danger"
          type="button"
          [disabled]="!input"
          [class.isActive]="activeAction === 'clear'"
          (click)="clear()"
        >
          <span>{{ activeAction === 'clear' ? '✅' : '🧹' }}</span>
          <span>{{ activeAction === 'clear' ? 'Cleared' : 'Clear' }}</span>
        </button>
      </div>
    </div>

    <div class="statusBar" *ngIf="statusText || isDirty">
      <div class="statusMsg" [class.warnMsg]="isDirty">
        <span *ngIf="isDirty">✍️ Markdown changed. Preview updates live, and Format will normalize spacing.</span>
        <span *ngIf="!isDirty && statusText">{{ statusText }}</span>
      </div>

      <div class="metaPills">
        <span class="pill" *ngIf="input">Input: {{ input.length | number }} chars</span>
        <span class="pill" *ngIf="rendered">Preview HTML: {{ rendered.length | number }} chars</span>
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
            <div class="paneTitle">Markdown</div>
            <div class="paneHint">Write markdown here</div>
          </div>

          <textarea
            [(ngModel)]="input"
            (ngModelChange)="onInputChange()"
            class="ta"
            spellcheck="false"
            placeholder="# Title

**bold** _italic_ \`code\`

- item 1
- item 2"
          ></textarea>
        </div>

        <div class="pane">
          <div class="paneTop">
            <div class="paneTitle">Preview</div>
            <div class="paneHint">
              {{ rendered ? 'Rendered preview ready' : 'Live markdown preview...' }}
            </div>
          </div>

          <div class="preview" [innerHTML]="rendered"></div>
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
  .markdownPreviewTool{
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

  .markdownPreviewTool .toolHead{
    display:flex;
    gap:12px;
    align-items:flex-start;
    justify-content:space-between;
    flex-wrap:wrap;
    margin-bottom:10px;
  }

  .markdownPreviewTool .toolTitle{
    color: var(--df-pane-title);
    font-weight: 950;
    font-size: 15px;
    letter-spacing: .2px;
  }

  .markdownPreviewTool .toolDesc{
    color: var(--df-pane-hint);
    font-size: 12px;
    margin-top: 3px;
    line-height: 1.5;
  }

  .markdownPreviewTool .actions{
    display:flex;
    gap:8px;
    flex-wrap:wrap;
    align-items:center;
    justify-content:flex-end;
  }

  .markdownPreviewTool .btn{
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

  .markdownPreviewTool .btn:hover{
    transform: translateY(-1px);
    border-color: rgba(255,255,255,.20);
    background: rgba(255,255,255,.09);
  }

  .markdownPreviewTool .btn:active{
    transform: translateY(0);
  }

  .markdownPreviewTool .btn:disabled{
    opacity: .48;
    cursor: not-allowed;
    transform: none;
    box-shadow: none;
  }

  .markdownPreviewTool .btn.primary{
    color: #073b2a;
    border-color: rgba(158,243,200,.36);
    background: linear-gradient(180deg, rgba(227,255,240,.98), rgba(201,248,220,.95));
  }

  .markdownPreviewTool .btn.ghost{
    background: rgba(255,255,255,.10);
    color: rgba(239,244,255,.96);
  }

  .markdownPreviewTool .btn.danger{
    color: #6f1024;
    border-color: rgba(255,138,160,.32);
    background: linear-gradient(180deg, rgba(255,227,233,.96), rgba(248,205,216,.92));
  }

  .markdownPreviewTool .btn.isActive{
    box-shadow:
      0 0 0 3px rgba(158,243,200,.14),
      0 10px 28px rgba(117,82,255,.22);
    border-color: rgba(158,243,200,.45);
  }

  .markdownPreviewTool .statusBar{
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

  .markdownPreviewTool .statusMsg{
    color: #15803d;
    font-size: 12px;
    font-weight: 800;
  }

  .markdownPreviewTool .statusMsg.warnMsg{ color: #92400e; }

  .markdownPreviewTool .metaPills{
    display:flex;
    gap:8px;
    flex-wrap:wrap;
  }

  .markdownPreviewTool .pill{
    padding: 6px 10px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 800;
    color: var(--df-pill-text);
    background: var(--df-pill-bg);
    border: 1px solid rgba(255,255,255,.08);
  }

  .markdownPreviewTool .editorWrap{
    position: relative;
    height: 60vh;
    min-height: 360px;
    max-height: 90vh;
    display: flex;
    flex-direction: column;
  }

  .markdownPreviewTool .editorWrap.resizing{
    user-select: none;
  }

  .markdownPreviewTool .grid{
    flex: 1 1 auto;
    min-height: 0;
    height: 100%;
    display:grid;
    gap:14px;
  }

  @media (min-width: 960px){
    .markdownPreviewTool .grid{ grid-template-columns: 1fr 1fr; }
  }

  .markdownPreviewTool .pane{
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
    overflow: hidden;
  }

  .markdownPreviewTool .pane:hover{
    border-color: rgba(255,255,255,.18);
    box-shadow:
      inset 0 1px 0 rgba(255,255,255,.05),
      var(--df-shadow-3);
  }

  .markdownPreviewTool .paneTop{
    display:flex;
    align-items:center;
    justify-content:space-between;
    gap:10px;
    flex-wrap:wrap;
    margin-bottom: 10px;
  }

  .markdownPreviewTool .paneTitle{
    color: var(--df-pane-title);
    font-size: 12px;
    font-weight: 950;
    letter-spacing: .18em;
    text-transform: uppercase;
  }

  .markdownPreviewTool .paneHint{
    color: var(--df-pane-hint);
    font-size: 11px;
    font-weight: 800;
  }

  .markdownPreviewTool .ta{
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
    caret-color: #2563eb;
    box-shadow:
      inset 0 1px 0 rgba(255,255,255,.20),
      0 1px 2px rgba(15,23,42,.04);
  }

  .markdownPreviewTool .ta::placeholder{
    color: var(--df-editor-placeholder);
    opacity: 1;
    font-weight: 700;
  }

  .markdownPreviewTool .ta:focus{
    border-color: rgba(158,243,200,.42);
    box-shadow:
      0 0 0 3px rgba(158,243,200,.10),
      0 8px 30px rgba(117,82,255,.10);
  }

  .markdownPreviewTool .preview{
    flex: 1 1 auto;
    min-height: 0;
    border: 1px solid var(--df-editor-border);
    background: var(--df-editor-bg);
    border-radius: 16px;
    padding: 14px;
    color: var(--df-editor-fg);
    font-size: 13px;
    line-height: 1.7;
    overflow:auto;
    box-shadow:
      inset 0 1px 0 rgba(255,255,255,.20),
      0 1px 2px rgba(15,23,42,.04);
  }

  .markdownPreviewTool .preview :where(h1,h2,h3){
    margin: 12px 0 8px;
    color: var(--df-pane-title);
    letter-spacing: .2px;
  }

  .markdownPreviewTool .preview h1{ font-size: 20px; }
  .markdownPreviewTool .preview h2{ font-size: 17px; }
  .markdownPreviewTool .preview h3{ font-size: 15px; }

  .markdownPreviewTool .preview p{ margin: 10px 0; }

  .markdownPreviewTool .preview code{
    background: rgba(255,255,255,.06);
    border: 1px solid rgba(255,255,255,.10);
    padding: 2px 6px;
    border-radius: 10px;
    font-size: 12px;
  }

  .markdownPreviewTool .preview pre{
    background: rgba(0,0,0,.28);
    border: 1px solid rgba(255,255,255,.10);
    padding: 10px;
    border-radius: 14px;
    overflow:auto;
  }

  .markdownPreviewTool .preview pre code{
    border: 0;
    background: transparent;
    padding: 0;
  }

  .markdownPreviewTool .preview a{
    color: rgba(232,255,246,.96);
    text-decoration: none;
    border-bottom: 1px dashed rgba(92,255,178,.45);
  }

  .markdownPreviewTool .preview a:hover{
    border-bottom-color: rgba(92,255,178,.85);
  }

  .markdownPreviewTool .preview ul{
    padding-left: 18px;
    margin: 10px 0;
  }

  .markdownPreviewTool .preview li{
    margin: 6px 0;
  }

  .markdownPreviewTool .resizeHandle{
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

  .markdownPreviewTool .resizeHandle:hover{
    transform: translateY(-1px);
    border-color: rgba(158,243,200,.28);
    box-shadow: 0 14px 30px rgba(117,82,255,.18);
  }

  .markdownPreviewTool .resizeHandle span{
    width: 6px;
    height: 6px;
    border-radius: 999px;
    background: rgba(231,237,255,.72);
    display:block;
  }

  .theme.theme-light .markdownPreviewTool .toolTitle,
  .theme-light .markdownPreviewTool .toolTitle{
    color: #24324d !important;
  }

  .theme.theme-light .markdownPreviewTool .toolDesc,
  .theme-light .markdownPreviewTool .toolDesc{
    color: #62708d !important;
  }

  .theme.theme-light .markdownPreviewTool .paneTitle,
  .theme-light .markdownPreviewTool .paneTitle{
    color: #1f2a44 !important;
  }

  .theme.theme-light .markdownPreviewTool .paneHint,
  .theme-light .markdownPreviewTool .paneHint{
    color: #5b6786 !important;
  }

  .theme.theme-light .markdownPreviewTool .btn.ghost,
  .theme-light .markdownPreviewTool .btn.ghost{
    color: #334155;
  }

  .theme.theme-light .markdownPreviewTool .preview :where(h1,h2,h3),
  .theme-light .markdownPreviewTool .preview :where(h1,h2,h3){
    color: #1f2a44 !important;
  }

  .theme.theme-light .markdownPreviewTool .resizeHandle,
  .theme-light .markdownPreviewTool .resizeHandle{
    border-color: rgba(74,88,132,.14);
    background: linear-gradient(180deg, rgba(255,255,255,.92), rgba(244,247,255,.88));
  }

  .theme.theme-light .markdownPreviewTool .resizeHandle span,
  .theme-light .markdownPreviewTool .resizeHandle span{
    background: rgba(76,87,125,.55);
  }

  .theme.theme-light .markdownPreviewTool .pane,
  .theme-light .markdownPreviewTool .pane{
    box-shadow:
      inset 0 1px 0 rgba(255,255,255,.18),
      0 12px 30px rgba(76,87,125,.10) !important;
  }

  @media (max-width: 980px){
    .markdownPreviewTool .statusBar{
      align-items:flex-start;
    }

    .markdownPreviewTool .editorWrap{
      min-height: 420px;
      height: 60vh;
    }
  }
`]
})
export class MarkdownPreviewToolComponent {
  input = '';
  rendered = '';

  activeAction: ActionType = '';
  statusText = '';
  isDirty = false;

  panelHeightPx = Math.round((typeof window !== 'undefined' ? window.innerHeight : 900) * 0.6);
  isResizing = false;

  private actionTimer: any = null;
  private statusTimer: any = null;

  ngOnInit() {
    this.update();
  }

  ngDoCheck() {
    this.update();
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

  onInputChange(): void {
    this.statusText = '';
    this.activeAction = '';
    this.isDirty = !!this.input;
    this.update();
  }

  clear(): void {
    this.input = '';
    this.update();
    this.statusText = '🧹 Markdown and preview cleared.';
    this.isDirty = false;
    this.setAction('clear', this.statusText);
  }

  format(): void {
    this.input = (this.input || '').replace(/[ \t]+$/gm, '').trim() + '\n';
    this.update();
    this.isDirty = false;
    this.setAction('format', '✨ Markdown normalized successfully.');
  }

  async copy(): Promise<void> {
    const text = this.input || '';
    if (!text) return;

    try {
      if (typeof navigator !== 'undefined' && (navigator as any)?.clipboard?.writeText) {
        await (navigator as any).clipboard.writeText(text);
        this.setAction('copy', '📋 Markdown copied to clipboard.');
        this.setTempStatus('📋 Markdown copied to clipboard.');
        return;
      }
    } catch {}

    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      ta.style.top = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);

      this.setAction('copy', '📋 Markdown copied to clipboard.');
      this.setTempStatus('📋 Markdown copied to clipboard.');
    } catch {}
  }

  private escapeHtml(s: string): string {
    return s
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  private mdToHtml(md: string): string {
    const esc = this.escapeHtml(md);

    let html = esc.replace(/```([\s\S]*?)```/g, (_m, g1) => `<pre><code>${g1.trim()}</code></pre>`);
    html = html.replace(/^### (.*)$/gm, '<h3>$1</h3>');
    html = html.replace(/^## (.*)$/gm, '<h2>$1</h2>');
    html = html.replace(/^# (.*)$/gm, '<h1>$1</h1>');
    html = html.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
    html = html.replace(/_(.+?)_/g, '<i>$1</i>');
    html = html.replace(/`(.+?)`/g, '<code>$1</code>');
    html = html.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    html = html.replace(/^(?:- |\* )(.*)$/gm, '<li>$1</li>');
    html = html.replace(/(<li>[\s\S]*?<\/li>)/g, '<ul>$1</ul>');

    html = html
      .split(/\n{2,}/)
      .map(block => {
        if (block.startsWith('<h') || block.startsWith('<ul>') || block.startsWith('<pre>')) return block;
        const withBr = block.replace(/\n/g, '<br/>');
        return `<p>${withBr}</p>`;
      })
      .join('');

    return html;
  }

  private update(): void {
    const md = this.input || '';
    this.rendered = this.mdToHtml(md);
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
    const el = document.querySelector('app-markdown-preview-tool .editorWrap') as HTMLElement | null;
    const topOffset = el?.getBoundingClientRect?.().top ?? 0;
    const nextHeight = pointerY - topOffset;
    const min = 360;
    const max = this.getMaxHeight();
    this.panelHeightPx = Math.max(min, Math.min(nextHeight, max));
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
      if (!this.isDirty) {
        this.statusText = '';
      }
    }, ms);
  }
}