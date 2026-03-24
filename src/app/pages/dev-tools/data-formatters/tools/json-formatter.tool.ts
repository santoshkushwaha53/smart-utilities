import { CommonModule, DOCUMENT } from '@angular/common';
import {
  Component,
  HostListener,
  Inject,
  OnDestroy,
  OnInit,
  ViewEncapsulation,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DataFormattersStore } from '../data-formatters.store';

type ActionType =
  | 'beautify'
  | 'minify'
  | 'validate'
  | 'copy'
  | 'clear'
  | 'sample'
  | '';

type OutputMode = 'formatted' | 'minified' | 'tree';

@Component({
  selector: 'app-json-formatter-tool',
  standalone: true,
  imports: [CommonModule, FormsModule],
  encapsulation: ViewEncapsulation.None,
  template: `
    <div class="toolCard jsonFormatterTool">
      <div class="toolHead">
        <div class="headCopy">
          <div class="toolTitle">JSON Formatter / Beautifier</div>
          <div class="toolDesc">
            Beautify, minify, validate, inspect structure, and copy clean JSON instantly.
          </div>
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
            [class.isActive]="activeAction === 'validate'"
            (click)="validateOnly()"
          >
            <span>{{ activeAction === 'validate' ? '✅' : '✔️' }}</span>
            <span>{{ activeAction === 'validate' ? 'Validated' : 'Validate' }}</span>
          </button>

          <button
            class="btn ghost"
            type="button"
            [class.isActive]="activeAction === 'sample'"
            (click)="loadSample()"
          >
            <span>{{ activeAction === 'sample' ? '✅' : '🧪' }}</span>
            <span>{{ activeAction === 'sample' ? 'Loaded' : 'Sample' }}</span>
          </button>

          <button
            class="btn ghost"
            type="button"
            [disabled]="!hasAnyOutput"
            [class.isActive]="activeAction === 'copy'"
            (click)="copy()"
          >
            <span>{{ activeAction === 'copy' ? '✅' : '📋' }}</span>
            <span>{{ activeAction === 'copy' ? 'Copied' : 'Copy' }}</span>
          </button>

          <button
            class="btn danger"
            type="button"
            [disabled]="!input && !hasAnyOutput"
            [class.isActive]="activeAction === 'clear'"
            (click)="clear()"
          >
            <span>{{ activeAction === 'clear' ? '✅' : '🧹' }}</span>
            <span>{{ activeAction === 'clear' ? 'Cleared' : 'Clear' }}</span>
          </button>
        </div>
      </div>

      <div class="helperStrip">
        <span class="helperPill good">Private</span>
        <span class="helperPill">No upload</span>
        <span class="helperPill">2-space indent</span>
        <span class="helperPill">Exact error location</span>
        <span class="helperPill">Tree view</span>
      </div>

      <div class="statusBar" *ngIf="statusText || error || isDirty || input">
        <div class="statusMsg" [class.errorMsg]="!!error" [class.warnMsg]="isDirty && !error">
          <span *ngIf="error">⚠️ {{ error }}</span>
          <span *ngIf="!error && isDirty">✍️ Input changed. Run Beautify, Minify, or Validate to refresh the result.</span>
          <span *ngIf="!error && !isDirty && statusText">{{ statusText }}</span>
        </div>

        <div class="metaPills">
          <span class="pill" [class.ok]="isValid" [class.bad]="!!error">
            {{ error ? 'Invalid JSON' : (isValid ? 'Valid JSON' : 'Ready') }}
          </span>
          <span class="pill" *ngIf="input">Input: {{ input.length | number }} chars</span>
          <span class="pill" *ngIf="input">Lines: {{ inputLineCount | number }}</span>
          <span class="pill" *ngIf="hasAnyOutput">Output: {{ renderedOutput.length | number }} chars</span>
          <span class="pill" *ngIf="hasAnyOutput">Mode: {{ outputModeLabel }}</span>
          <span class="pill" *ngIf="errorLine">Line {{ errorLine }}, Col {{ errorColumn }}</span>
          <span class="pill">Panel: {{ panelHeightPx }}px</span>
        </div>
      </div>

      <div class="errorCard" *ngIf="error && errorExcerpt">
        <div class="errorTitle">Validation details</div>
        <pre class="errorPreview">{{ errorExcerpt }}</pre>
      </div>

      <div class="editorWrap" [style.height.px]="panelHeightPx" [class.resizing]="isResizing">
        <div class="grid">
          <div class="pane">
            <div class="paneTop">
              <div>
                <div class="paneTitle">Input</div>
                <div class="paneHint">Paste raw or messy JSON here</div>
              </div>

              <button class="miniAction" type="button" (click)="loadSample()">Use sample</button>
            </div>

            <div class="editorWithLines">
              <pre
                class="lineNums"
                *ngIf="showLineNumbers"
                [style.transform]="'translateY(-' + inputScrollTop + 'px)'"
              >{{ inputLineNumbers }}</pre>

              <textarea
                [(ngModel)]="input"
                (ngModelChange)="onInputChange()"
                (scroll)="onInputScroll($event)"
                spellcheck="false"
                class="ta"
                placeholder='{
  "site": "SmartUtilitiesAI",
  "features": ["beautify", "minify", "validate"],
  "private": true
}'
              ></textarea>
            </div>

            <div class="opts">
              <label class="chk">
                <input type="checkbox" [(ngModel)]="sortKeys" />
                <span>Sort keys</span>
              </label>

              <label class="chk">
                <input type="checkbox" [(ngModel)]="allowTrailingCommas" />
                <span>Fix trailing commas</span>
              </label>

              <label class="chk">
                <input type="checkbox" [(ngModel)]="allowSingleQuotes" />
                <span>Fix single quotes</span>
              </label>

              <label class="chk">
                <input type="checkbox" [(ngModel)]="showLineNumbers" />
                <span>Show line numbers</span>
              </label>
            </div>
          </div>

          <div class="pane" [class.flashPane]="flashOutput">
            <div class="paneTop">
              <div>
                <div class="paneTitle">Output</div>
                <div class="paneHint">
                  {{ hasAnyOutput ? 'Formatted result ready' : 'Validated JSON output will appear here' }}
                </div>
              </div>

              <div class="modeTabs" *ngIf="hasAnyOutput">
                <button
                  type="button"
                  class="modeTab"
                  [class.active]="outputMode === 'formatted'"
                  (click)="setOutputMode('formatted')"
                >
                  Formatted
                </button>
                <button
                  type="button"
                  class="modeTab"
                  [class.active]="outputMode === 'minified'"
                  (click)="setOutputMode('minified')"
                >
                  Minified
                </button>
                <button
                  type="button"
                  class="modeTab"
                  [class.active]="outputMode === 'tree'"
                  (click)="setOutputMode('tree')"
                >
                  Tree
                </button>
              </div>
            </div>

            <ng-container *ngIf="outputMode !== 'tree'; else treeTpl">
              <div class="editorWithLines">
                <pre
                  class="lineNums"
                  *ngIf="showLineNumbers"
                  [style.transform]="'translateY(-' + outputScrollTop + 'px)'"
                >{{ outputLineNumbers }}</pre>

                <textarea
                  spellcheck="false"
                  class="ta out"
                  [value]="renderedOutput"
                  (scroll)="onOutputScroll($event)"
                  placeholder="Output will appear here..."
                  readonly
                ></textarea>
              </div>
            </ng-container>

            <ng-template #treeTpl>
              <div class="editorWithLines">
                <pre
                  class="lineNums"
                  *ngIf="showLineNumbers"
                  [style.transform]="'translateY(-' + outputScrollTop + 'px)'"
                >{{ outputLineNumbers }}</pre>

                <pre class="treeView" (scroll)="onOutputScroll($event)">{{ treeOutput || 'Tree summary will appear here...' }}</pre>
              </div>
            </ng-template>

            <div class="outputFooter" *ngIf="hasAnyOutput && autoFixedLastRun">
              Auto-fixed common issues before parsing.
            </div>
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
          <span></span><span></span><span></span>
        </button>
      </div>
    </div>
  `,
  styles: [`
    .jsonFormatterTool{
      display:block;
      border:0;
      background:transparent;
      border-radius:20px;
      padding:0;
      min-height:0;
      display:flex;
      flex-direction:column;
      gap:10px;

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
    }

    .jsonFormatterTool .toolHead{
      display:flex;
      gap:14px;
      align-items:flex-start;
      justify-content:space-between;
      flex-wrap:wrap;
    }

    .jsonFormatterTool .headCopy{
      min-width:260px;
      flex:1 1 420px;
    }

    .jsonFormatterTool .toolTitle{
      color: var(--df-pane-title);
      font-weight:950;
      font-size:18px;
      letter-spacing:.2px;
      line-height:1.2;
    }

    .jsonFormatterTool .toolDesc{
      color: var(--df-pane-hint);
      font-size:13px;
      margin-top:6px;
      line-height:1.6;
    }

    .jsonFormatterTool .actions{
      display:flex;
      gap:8px;
      flex-wrap:wrap;
      align-items:center;
      justify-content:flex-end;
    }

    .jsonFormatterTool .btn,
    .jsonFormatterTool .modeTab,
    .jsonFormatterTool .miniAction{
      height:38px;
      display:inline-flex;
      align-items:center;
      justify-content:center;
      gap:8px;
      border:1px solid rgba(255,255,255,.12);
      background:rgba(255,255,255,.06);
      color:rgba(239,244,255,.96);
      padding:0 14px;
      border-radius:999px;
      font-size:12px;
      font-weight:900;
      cursor:pointer;
      white-space:nowrap;
      transition:transform .16s ease, border-color .16s ease, background .16s ease, opacity .16s ease;
      backdrop-filter:blur(10px);
    }

    .jsonFormatterTool .btn:hover,
    .jsonFormatterTool .modeTab:hover,
    .jsonFormatterTool .miniAction:hover{
      transform:translateY(-1px);
      border-color:rgba(255,255,255,.20);
      background:rgba(255,255,255,.09);
    }

    .jsonFormatterTool .btn:disabled{
      opacity:.48;
      cursor:not-allowed;
      transform:none;
    }

    .jsonFormatterTool .btn.primary{
      color:#073b2a;
      border-color:rgba(158,243,200,.36);
      background:linear-gradient(180deg, rgba(227,255,240,.98), rgba(201,248,220,.95));
    }

    .jsonFormatterTool .btn.danger{
      color:#6f1024;
      border-color:rgba(255,138,160,.32);
      background:linear-gradient(180deg, rgba(255,227,233,.96), rgba(248,205,216,.92));
    }

    .jsonFormatterTool .btn.isActive{
      box-shadow:0 0 0 3px rgba(158,243,200,.14), 0 10px 28px rgba(117,82,255,.22);
      border-color:rgba(158,243,200,.45);
    }

    .jsonFormatterTool .helperStrip{
      display:flex;
      gap:8px;
      flex-wrap:wrap;
    }

    .jsonFormatterTool .helperPill{
      padding:6px 10px;
      border-radius:999px;
      border:1px solid rgba(255,255,255,.10);
      background:rgba(255,255,255,.05);
      color:var(--df-pill-text);
      font-size:11px;
      font-weight:800;
    }

    .jsonFormatterTool .helperPill.good{
      color:#0f5132;
      border-color:rgba(110,231,183,.34);
      background:linear-gradient(180deg, rgba(230,255,243,.96), rgba(205,251,227,.94));
    }

    .jsonFormatterTool .statusBar{
      display:flex;
      align-items:center;
      justify-content:space-between;
      gap:12px;
      flex-wrap:wrap;
      padding:12px;
      border:1px solid var(--df-status-border);
      border-radius:14px;
      background:var(--df-status-bg);
      backdrop-filter:blur(8px);
    }

    .jsonFormatterTool .statusMsg{
      color:#15803d;
      font-size:12px;
      font-weight:800;
      line-height:1.5;
    }

    .jsonFormatterTool .statusMsg.errorMsg{ color:#b45309; }
    .jsonFormatterTool .statusMsg.warnMsg{ color:#92400e; }

    .jsonFormatterTool .metaPills{
      display:flex;
      gap:8px;
      flex-wrap:wrap;
    }

    .jsonFormatterTool .pill{
      padding:6px 10px;
      border-radius:999px;
      font-size:11px;
      font-weight:800;
      color:var(--df-pill-text);
      background:var(--df-pill-bg);
      border:1px solid rgba(255,255,255,.08);
    }

    .jsonFormatterTool .pill.ok{
      color:#0f5132;
      background:rgba(110,231,183,.16);
      border-color:rgba(110,231,183,.28);
    }

    .jsonFormatterTool .pill.bad{
      color:#92400e;
      background:rgba(251,191,36,.14);
      border-color:rgba(251,191,36,.24);
    }

    .jsonFormatterTool .errorCard{
      border:1px solid rgba(245,158,11,.18);
      background:linear-gradient(180deg, rgba(251,191,36,.08), rgba(251,191,36,.03));
      border-radius:16px;
      padding:12px;
    }

    .jsonFormatterTool .errorTitle{
      font-size:12px;
      font-weight:950;
      color:#d97706;
      margin-bottom:8px;
      letter-spacing:.12em;
      text-transform:uppercase;
    }

    .jsonFormatterTool .errorPreview{
      margin:0;
      white-space:pre-wrap;
      word-break:break-word;
      font-family:ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
      font-size:12px;
      line-height:1.6;
      color:var(--df-editor-fg);
      background:rgba(15,23,42,.24);
      border:1px solid rgba(255,255,255,.08);
      border-radius:14px;
      padding:12px;
      overflow:auto;
    }

    .jsonFormatterTool .editorWrap{
      position:relative;
      height:60vh;
      min-height:400px;
      max-height:90vh;
      display:flex;
      flex-direction:column;
    }

    .jsonFormatterTool .grid{
      flex:1 1 auto;
      min-height:0;
      height:100%;
      display:grid;
      gap:14px;
    }

    @media (min-width:960px){
      .jsonFormatterTool .grid{ grid-template-columns:1fr 1fr; }
    }

    .jsonFormatterTool .pane{
      border:1px solid var(--df-pane-border);
      background:var(--df-pane-bg);
      border-radius:20px;
      padding:12px;
      display:flex;
      flex-direction:column;
      min-height:0;
      backdrop-filter:blur(10px);
      transition:border-color .22s ease;
    }

    .jsonFormatterTool .pane:hover{
      border-color:rgba(255,255,255,.18);
    }

    .jsonFormatterTool .paneTop{
      display:flex;
      align-items:center;
      justify-content:space-between;
      gap:10px;
      flex-wrap:wrap;
      margin-bottom:10px;
    }

    .jsonFormatterTool .paneTitle{
      color:var(--df-pane-title);
      font-size:12px;
      font-weight:950;
      letter-spacing:.18em;
      text-transform:uppercase;
    }

    .jsonFormatterTool .paneHint{
      color:var(--df-pane-hint);
      font-size:11px;
      font-weight:800;
      margin-top:2px;
    }

    .jsonFormatterTool .modeTabs{
      display:flex;
      gap:8px;
      flex-wrap:wrap;
    }

    .jsonFormatterTool .modeTab{
      height:32px;
      padding:0 12px;
      box-shadow:none;
    }

    .jsonFormatterTool .modeTab.active{
      color:#073b2a;
      border-color:rgba(158,243,200,.36);
      background:linear-gradient(180deg, rgba(227,255,240,.98), rgba(201,248,220,.95));
    }

    .jsonFormatterTool .miniAction{
      height:32px;
      padding:0 12px;
    }

    .jsonFormatterTool .editorWithLines{
      width:100%;
      flex:1 1 auto;
      min-height:0;
      display:flex;
      gap:8px;
      align-items:stretch;
    }

    .jsonFormatterTool .lineNums{
      width:46px;
      min-width:46px;
      margin:0;
      padding:14px 10px 14px 0;
      text-align:right;
      white-space:pre;
      overflow:hidden;
      color:rgba(220,226,240,.56);
      user-select:none;
      font-family:ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
      font-size:12px;
      line-height:1.65;
      font-weight:800;
      border-right:1px solid rgba(255,255,255,.08);
    }

    .jsonFormatterTool .ta,
    .jsonFormatterTool .treeView{
      width:100%;
      flex:1 1 auto;
      min-height:0;
      resize:none;
      border-radius:16px;
      border:1px solid var(--df-editor-border);
      background:var(--df-editor-bg);
      color:var(--df-editor-fg);
      padding:14px;
      outline:none;
      font-family:ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
      font-size:13px;
      line-height:1.65;
      font-weight:700;
      caret-color:#2563eb;
      overflow:auto;
    }

    .jsonFormatterTool .ta::placeholder{
      color:var(--df-editor-placeholder);
      opacity:1;
    }

    .jsonFormatterTool .treeView{
      margin:0;
      white-space:pre-wrap;
      word-break:break-word;
    }

    .jsonFormatterTool .flashPane{
      animation:jsonFormatterPaneFlash .55s ease;
    }

    @keyframes jsonFormatterPaneFlash{
      0%{ box-shadow:0 0 0 0 rgba(158,243,200,0); }
      45%{ box-shadow:0 0 0 4px rgba(158,243,200,.12), 0 16px 38px rgba(117,82,255,.18); }
      100%{ box-shadow:none; }
    }

    .jsonFormatterTool .opts{
      display:flex;
      flex-wrap:wrap;
      gap:12px;
      margin-top:10px;
      padding-top:12px;
      border-top:1px solid rgba(255,255,255,.08);
    }

    .jsonFormatterTool .chk{
      display:flex;
      gap:8px;
      align-items:center;
      color:rgba(235,240,255,.92);
      font-size:12px;
      font-weight:800;
      user-select:none;
    }

    .jsonFormatterTool .chk input{
      accent-color:#7ef0be;
    }

    .jsonFormatterTool .outputFooter{
      margin-top:10px;
      font-size:11px;
      font-weight:800;
      color:var(--df-pane-hint);
    }

    .jsonFormatterTool .resizeHandle{
      margin:10px auto 0;
      width:78px;
      height:18px;
      border:1px solid rgba(255,255,255,.11);
      border-radius:999px;
      background:linear-gradient(180deg, rgba(255,255,255,.10), rgba(255,255,255,.05));
      display:flex;
      align-items:center;
      justify-content:center;
      gap:4px;
      cursor:ns-resize;
      touch-action:none;
    }

    .jsonFormatterTool .resizeHandle span{
      width:6px;
      height:6px;
      border-radius:999px;
      background:rgba(231,237,255,.72);
      display:block;
    }

    .theme.theme-light .jsonFormatterTool .toolTitle,
    .theme-light .jsonFormatterTool .toolTitle{
      color:#24324d !important;
    }

    .theme.theme-light .jsonFormatterTool .toolDesc,
    .theme.theme-light .jsonFormatterTool .toolDesc{
      color:#62708d !important;
    }

    .theme.theme-light .jsonFormatterTool .paneTitle,
    .theme-light .jsonFormatterTool .paneTitle{
      color:#1f2a44 !important;
    }

    .theme.theme-light .jsonFormatterTool .paneHint,
    .theme-light .jsonFormatterTool .paneHint{
      color:#5b6786 !important;
    }

    .theme.theme-light .jsonFormatterTool .chk,
    .theme-light .jsonFormatterTool .chk{
      color:#334155 !important;
    }

    .theme.theme-light .jsonFormatterTool .btn.ghost,
    .theme.theme-light .jsonFormatterTool .modeTab,
    .theme.theme-light .jsonFormatterTool .miniAction,
    .theme-light .jsonFormatterTool .btn.ghost,
    .theme-light .jsonFormatterTool .modeTab,
    .theme-light .jsonFormatterTool .miniAction{
      color:#334155;
      background:rgba(255,255,255,.9);
      border-color:rgba(74,88,132,.18);
    }

    .theme.theme-light .jsonFormatterTool .helperPill,
    .theme-light .jsonFormatterTool .helperPill{
      color:#334155;
      border-color:rgba(74,88,132,.14);
      background:rgba(255,255,255,.88);
    }

    .theme.theme-light .jsonFormatterTool .errorPreview,
    .theme-light .jsonFormatterTool .errorPreview{
      color:#172033;
      background:rgba(255,255,255,.86);
      border-color:rgba(74,88,132,.12);
    }

    .theme.theme-light .jsonFormatterTool .lineNums,
    .theme-light .jsonFormatterTool .lineNums{
      color:rgba(76,87,125,.66);
      border-right-color:rgba(74,88,132,.12);
    }

    @media (max-width:980px){
      .jsonFormatterTool .statusBar{
        align-items:flex-start;
      }

      .jsonFormatterTool .editorWrap{
        min-height:420px;
        height:60vh;
      }
    }

    @media (max-width:640px){
      .jsonFormatterTool .toolTitle{
        font-size:16px;
      }

      .jsonFormatterTool .actions{
        width:100%;
        justify-content:flex-start;
      }

      .jsonFormatterTool .btn{
        flex:1 1 calc(50% - 8px);
      }

      .jsonFormatterTool .modeTabs{
        width:100%;
      }

      .jsonFormatterTool .modeTab{
        flex:1 1 auto;
      }

      .jsonFormatterTool .editorWithLines{
        gap:6px;
      }

      .jsonFormatterTool .lineNums{
        width:38px;
        min-width:38px;
        padding-right:6px;
      }
    }
  `],
})
export class JsonFormatterToolComponent implements OnInit, OnDestroy {
  constructor(
    @Inject(DOCUMENT) private doc: any,
    private store: DataFormattersStore
  ) {}

  input = '';
  formattedOutput = '';
  minifiedOutput = '';
  treeOutput = '';

  error = '';
  errorLine: number | null = null;
  errorColumn: number | null = null;
  errorExcerpt = '';

  statusText = '';
  isValid = false;
  isDirty = false;
  autoFixedLastRun = false;

  sortKeys = false;
  allowTrailingCommas = true;
  allowSingleQuotes = true;
  showLineNumbers = true;

  outputMode: OutputMode = 'formatted';
  activeAction: ActionType = '';
  flashOutput = false;

  panelHeightPx = Math.round((typeof window !== 'undefined' ? window.innerHeight : 900) * 0.6);
  isResizing = false;

  inputScrollTop = 0;
  outputScrollTop = 0;

  private off: any = null;
  private actionTimer: any = null;
  private flashTimer: any = null;
  private statusTimer: any = null;

  get hasAnyOutput(): boolean {
    return !!(this.formattedOutput || this.minifiedOutput || this.treeOutput);
  }

  get renderedOutput(): string {
    if (this.outputMode === 'minified') return this.minifiedOutput || '';
    if (this.outputMode === 'tree') return this.treeOutput || '';
    return this.formattedOutput || '';
  }

  get outputModeLabel(): string {
    if (this.outputMode === 'formatted') return 'Formatted';
    if (this.outputMode === 'minified') return 'Minified';
    return 'Tree';
  }

  get inputLineCount(): number {
    return this.countLines(this.input);
  }

  get inputLineNumbers(): string {
    return this.buildLineNumbers(this.input);
  }

  get outputLineNumbers(): string {
    return this.buildLineNumbers(this.renderedOutput);
  }

  ngOnInit(): void {
    const win: any = this.doc?.defaultView || window;
    this.panelHeightPx = this.getDefaultHeight();

    const handler = (ev: any) => {
      const d = ev?.detail;
      if (!d || d.id !== 'json') return;

      this.input = String(d.text ?? '');
      this.resetOutputState();
      this.error = '';
      this.statusText = this.input
        ? '📥 Input file loaded. Ready to beautify, minify, or validate.'
        : '';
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

  onInputScroll(event: Event): void {
    this.inputScrollTop = (event.target as HTMLElement)?.scrollTop || 0;
  }

  onOutputScroll(event: Event): void {
    this.outputScrollTop = (event.target as HTMLElement)?.scrollTop || 0;
  }

  onInputChange(): void {
    this.error = '';
    this.errorLine = null;
    this.errorColumn = null;
    this.errorExcerpt = '';
    this.isValid = false;
    this.statusText = '';
    this.activeAction = '';
    this.isDirty = !!this.input;

    if (!this.input) {
      this.resetOutputState();
      this.publish();
    }
  }

  setOutputMode(mode: OutputMode): void {
    this.outputMode = mode;
    this.publish();
  }

  loadSample(): void {
    this.input = `{
  "site": "SmartUtilitiesAI",
  "module": "JSON Formatter",
  "features": [
    "beautify",
    "minify",
    "validate",
    "tree view"
  ],
  "privacy": {
    "uploads": false,
    "browserOnly": true
  },
  "stats": {
    "users": 1240,
    "rating": 4.9
  }
}`;
    this.onInputChange();
    this.setAction('sample', '🧪 Sample JSON loaded.');
    this.setTempStatus('🧪 Sample JSON loaded. Try Beautify, Minify, or Validate.');
  }

  format(): void {
    this.runTransform('beautify');
  }

  minify(): void {
    this.runTransform('minify');
  }

  validateOnly(): void {
    this.runTransform('validate');
  }

  clear(): void {
    this.input = '';
    this.resetOutputState();
    this.error = '';
    this.errorLine = null;
    this.errorColumn = null;
    this.errorExcerpt = '';
    this.statusText = '🧹 Input and output cleared.';
    this.isDirty = false;
    this.isValid = false;
    this.inputScrollTop = 0;
    this.outputScrollTop = 0;
    this.setAction('clear', this.statusText);
    this.publish();
  }

  async copy(): Promise<void> {
    const text =
      this.outputMode === 'tree'
        ? this.treeOutput || ''
        : this.outputMode === 'minified'
        ? this.minifiedOutput || ''
        : this.formattedOutput || '';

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

  private runTransform(mode: 'beautify' | 'minify' | 'validate'): void {
    this.error = '';
    this.errorLine = null;
    this.errorColumn = null;
    this.errorExcerpt = '';
    this.isValid = false;
    this.autoFixedLastRun = false;

    try {
      const parsed = this.parseInput();
      const finalObj = this.sortKeys ? this.deepSortKeys(parsed.value) : parsed.value;

      this.formattedOutput = JSON.stringify(finalObj, null, 2);
      this.minifiedOutput = JSON.stringify(finalObj);
      this.treeOutput = this.buildTreeView(finalObj);

      this.isDirty = false;
      this.isValid = true;
      this.autoFixedLastRun = parsed.autoFixed;

      if (mode === 'beautify') {
        this.outputMode = 'formatted';
        this.setAction(
          'beautify',
          parsed.autoFixed
            ? '✨ JSON beautified. Common issues were auto-fixed first.'
            : '✨ JSON beautified successfully.'
        );
      } else if (mode === 'minify') {
        this.outputMode = 'minified';
        this.setAction(
          'minify',
          parsed.autoFixed
            ? '🗜️ JSON minified. Common issues were auto-fixed first.'
            : '🗜️ JSON minified successfully.'
        );
      } else {
        this.outputMode = 'formatted';
        this.setAction(
          'validate',
          parsed.autoFixed
            ? '✔️ JSON is valid after auto-fixing common issues.'
            : '✔️ JSON is valid.'
        );
      }

      this.flashOutputPane();
      this.publish();
    } catch (e: any) {
      this.handleParseError(e);
      this.publish();
    }
  }

  private parseInput(): { value: any; autoFixed: boolean } {
    const raw = String(this.input || '');

    if (!raw.trim()) {
      throw new Error('Please paste JSON first.');
    }

    try {
      return { value: JSON.parse(raw), autoFixed: false };
    } catch (rawErr: any) {
      const normalized = this.normalizeJsonText(raw);

      if (normalized !== raw) {
        try {
          return { value: JSON.parse(normalized), autoFixed: true };
        } catch {}
      }

      throw rawErr;
    }
  }

  private normalizeJsonText(source: string): string {
    let text = source;

    if (this.allowSingleQuotes) {
      text = text.replace(
        /'([^'\\\\]*(?:\\\\.[^'\\\\]*)*)'/g,
        (_m, g1) => '"' + String(g1).replace(/"/g, '\\"') + '"'
      );
    }

    if (this.allowTrailingCommas) {
      text = text.replace(/,\s*([}\]])/g, '$1');
    }

    return text;
  }

  private deepSortKeys(value: any): any {
    if (Array.isArray(value)) {
      return value.map((item) => this.deepSortKeys(item));
    }

    if (value && typeof value === 'object') {
      const out: Record<string, any> = {};
      Object.keys(value)
        .sort((a, b) => a.localeCompare(b))
        .forEach((key) => {
          out[key] = this.deepSortKeys(value[key]);
        });
      return out;
    }

    return value;
  }

  private buildTreeView(value: any): string {
    const lines: string[] = [];
    this.walkTree(value, '$', 0, lines);
    return lines.join('\n');
  }

  private walkTree(value: any, label: string, depth: number, lines: string[]): void {
    const pad = '  '.repeat(depth);

    if (Array.isArray(value)) {
      lines.push(`${pad}${label}: [${value.length}]`);
      value.forEach((item, index) => {
        this.walkTree(item, `[${index}]`, depth + 1, lines);
      });
      return;
    }

    if (value && typeof value === 'object') {
      const keys = Object.keys(value);
      lines.push(`${pad}${label}: {${keys.length}}`);
      keys.forEach((key) => {
        this.walkTree(value[key], key, depth + 1, lines);
      });
      return;
    }

    lines.push(`${pad}${label}: ${this.describeLeaf(value)}`);
  }

  private describeLeaf(value: any): string {
    if (value === null) return 'null';
    if (typeof value === 'string') return `"${value}"`;
    return String(value);
  }

  private handleParseError(err: any): void {
    const message = String(err?.message || err || 'Invalid JSON');
    const text = String(this.input || '');

    let line: number | null = null;
    let column: number | null = null;

    const lineColMatch = /line\s+(\d+)\s+column\s+(\d+)/i.exec(message);
    const posMatch = /position\s+(\d+)/i.exec(message);

    if (lineColMatch) {
      line = Number(lineColMatch[1]);
      column = Number(lineColMatch[2]);
    } else if (posMatch) {
      const index = Number(posMatch[1]);
      const lc = this.getLineColumnFromIndex(text, index);
      line = lc.line;
      column = lc.column;
    }

    this.errorLine = line;
    this.errorColumn = column;
    this.errorExcerpt = this.buildErrorExcerpt(text, line, column);
    this.isValid = false;
    this.isDirty = true;
    this.formattedOutput = '';
    this.minifiedOutput = '';
    this.treeOutput = '';
    this.activeAction = '';

    if (line && column) {
      this.error = `Invalid JSON at line ${line}, column ${column}. ${this.simplifyError(message)}`;
    } else {
      this.error = `Invalid JSON. ${this.simplifyError(message)}`;
    }
  }

  private simplifyError(message: string): string {
    return message
      .replace(/\s*at position\s+\d+/i, '')
      .replace(/\s*\(line\s+\d+\s+column\s+\d+\)/i, '')
      .trim();
  }

  private buildErrorExcerpt(text: string, line: number | null, column: number | null): string {
    if (!text || !line || !column) return '';

    const rows = text.split('\n');
    const start = Math.max(0, line - 2);
    const end = Math.min(rows.length, line + 1);
    const out: string[] = [];

    for (let i = start; i < end; i++) {
      const n = i + 1;
      const prefix = String(n).padStart(3, ' ') + ' | ';
      out.push(prefix + rows[i]);

      if (n === line) {
        const pointer = ' '.repeat(prefix.length + Math.max(0, column - 1)) + '^';
        out.push(pointer);
      }
    }

    return out.join('\n');
  }

  private getLineColumnFromIndex(text: string, index: number): { line: number; column: number } {
    const safe = Math.max(0, Math.min(index, text.length));
    const chunk = text.slice(0, safe);
    const rows = chunk.split('\n');
    return {
      line: rows.length,
      column: rows[rows.length - 1].length + 1,
    };
  }

  private buildLineNumbers(text: string): string {
    const total = Math.max(1, this.countLines(text));
    const out: string[] = [];
    for (let i = 1; i <= total; i++) out.push(String(i));
    return out.join('\n');
  }

  private countLines(text: string): number {
    if (!text) return 0;
    return text.split('\n').length;
  }

  private resetOutputState(): void {
    this.formattedOutput = '';
    this.minifiedOutput = '';
    this.treeOutput = '';
    this.outputMode = 'formatted';
    this.autoFixedLastRun = false;
    this.outputScrollTop = 0;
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
      if (!this.error && !this.isDirty) {
        this.statusText = '';
      }
    }, ms);
  }

  private flashOutputPane(): void {
    this.flashOutput = false;
    clearTimeout(this.flashTimer);

    setTimeout(() => {
      this.flashOutput = true;
      this.flashTimer = setTimeout(() => {
        this.flashOutput = false;
      }, 520);
    }, 20);
  }

  private publish(): void {
    const content =
      this.outputMode === 'minified'
        ? this.minifiedOutput || this.formattedOutput || ''
        : this.formattedOutput || this.minifiedOutput || '';

    this.store.set({
      id: 'json',
      title: 'JSON Formatter / Beautifier',
      ext: 'json',
      mime: 'application/json',
      content,
    });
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
    return Math.max(400, Math.round(h * 0.62));
  }

  private getMaxHeight(): number {
    const h = typeof window !== 'undefined' ? window.innerHeight : 900;
    return Math.round(h * 0.9);
  }
}