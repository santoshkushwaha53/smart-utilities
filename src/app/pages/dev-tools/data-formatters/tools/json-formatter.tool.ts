import { CommonModule, DOCUMENT } from '@angular/common';
import {
  Component,
  ElementRef,
  Inject,
  OnDestroy,
  OnInit,
  ViewChild,
  ViewEncapsulation,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DataFormattersStore } from '../data-formatters.store';

type ProcessMode = 'beautify' | 'minify' | 'validate';
type OutputMode = 'formatted' | 'minified' | 'tree';

@Component({
  selector: 'app-json-formatter-tool',
  standalone: true,
  imports: [CommonModule, FormsModule],
  encapsulation: ViewEncapsulation.None,
  template: `
    <div class="jsonProcessTool">
<div class="stepFlow"><div class="stepNode" [class.done]="!!input"><span class="stepCircle">1</span><span class="stepText">Add data</span></div><span class="stepConnector" aria-hidden="true"></span><div class="stepNode" [class.done]="!!renderedOutput"><span class="stepCircle">2</span><span class="stepText">Format</span></div><span class="stepConnector" aria-hidden="true"></span><div class="stepNode" [class.done]="!!renderedOutput"><span class="stepCircle">3</span><span class="stepText">Copy</span></div></div>
      <section class="statsGrid" aria-label="JSON formatter summary">
        <article class="statCard statCard--status" [class.bad]="!!error">
          <div class="statLabel">Status</div>
          <div class="statValue">
            {{ error ? 'Invalid JSON' : (statusText || 'Ready') }}
          </div>
          <div class="statMeta" *ngIf="error && errorLine">
            line {{ errorLine }}, col {{ errorColumn }}
          </div>
          <div class="statMeta" *ngIf="!error && hasProcessed">
            {{ processMode === 'validate' ? 'Validation complete' : 'Output ready' }}
          </div>
        </article>

        <article class="statCard">
          <div class="statLabel">Input lines</div>
          <div class="statValue">{{ inputLineCount }}</div>
          <div class="statMeta">Readable line count</div>
        </article>

        <article class="statCard">
          <div class="statLabel">Input chars</div>
          <div class="statValue">{{ input.length }}</div>
          <div class="statMeta">Raw input size</div>
        </article>

        <article class="statCard">
          <div class="statLabel">Output chars</div>
          <div class="statValue">{{ outputCharCount }}</div>
          <div class="statMeta">{{ outputModeLabel }}</div>
        </article>
      </section>

      <section class="panel inputPanel" #inputBlock>
        <div class="panelTop">
          <div class="panelCopy">
            <div class="panelTitle">Input JSON</div>
            <div class="panelHint">Paste raw JSON or load a file from the parent page.</div>
          </div>

          <label class="toggle">
            <input type="checkbox" [(ngModel)]="showLineNumbers" />
            <span>Line numbers</span>
          </label>
        </div>

        <div class="editorShell">
          <pre
            class="lineNums"
            *ngIf="showLineNumbers"
            [style.transform]="'translateY(-' + inputScrollTop + 'px)'"
            aria-hidden="true"
          >{{ inputLineNumbers }}</pre>

          <textarea
            class="editor"
            [(ngModel)]="input"
            (ngModelChange)="onInputChange()"
            (scroll)="onInputScroll($event)"
            spellcheck="false"
            placeholder='{
  "site": "SmartUtilitiesAI",
  "features": ["beautify", "minify", "validate"],
  "private": true
}'
          ></textarea>
        </div>
      </section>

      <section class="processPanel" aria-label="Process controls">
        <div class="toolbarRow toolbarRowMain">
          <div class="modeGroup">
            <button
              type="button"
              class="modeBtn"
              [class.active]="processMode === 'beautify'"
              (click)="setProcessMode('beautify')"
            >
              Beautify
            </button>

            <button
              type="button"
              class="modeBtn"
              [class.active]="processMode === 'minify'"
              (click)="setProcessMode('minify')"
            >
              Minify
            </button>

            <button
              type="button"
              class="modeBtn"
              [class.active]="processMode === 'validate'"
              (click)="setProcessMode('validate')"
            >
              Validate
            </button>
          </div>

          <button class="processBtn" type="button" (click)="process()">
            Process JSON
          </button>

          <div class="viewGroup" *ngIf="hasProcessed && !error">
            <button
              type="button"
              class="tabBtn"
              [class.active]="outputMode === 'formatted'"
              (click)="setOutputMode('formatted')"
            >
              Formatted
            </button>

            <button
              type="button"
              class="tabBtn"
              [class.active]="outputMode === 'minified'"
              (click)="setOutputMode('minified')"
            >
              Minified
            </button>

            <button
              type="button"
              class="tabBtn"
              [class.active]="outputMode === 'tree'"
              (click)="setOutputMode('tree')"
            >
              Tree
            </button>
          </div>
        </div>

        <div class="toolbarRow toolbarRowSub">
          <div class="optionsRow">
            <label class="check">
              <input type="checkbox" [(ngModel)]="sortKeys" />
              <span>Sort keys</span>
            </label>

            <label class="check">
              <input type="checkbox" [(ngModel)]="allowTrailingCommas" />
              <span>Fix trailing commas</span>
            </label>

            <label class="check">
              <input type="checkbox" [(ngModel)]="allowSingleQuotes" />
              <span>Fix single quotes</span>
            </label>
          </div>

          <div class="actionGroup">
            <button class="ghostBtn" type="button" (click)="loadSample()">Sample</button>
            <button
              class="ghostBtn"
              type="button"
              [disabled]="!canCopyOutput"
              (click)="copyOutput()"
            >
              Copy output
            </button>
            <button class="ghostBtn dangerBtn" type="button" (click)="clearAll()">Clear</button>
          </div>
        </div>

        <div class="toolbarHint">
          {{ statusText || 'Paste JSON, choose a mode, and process.' }}
        </div>
      </section>

      <section class="panel resultPanel" #resultBlock>
        <div class="panelTop">
          <div class="panelCopy">
            <div class="panelTitle">Result</div>
            <div class="panelHint">{{ resultHint }}</div>
          </div>

          <button
            class="ghostBtn smallBtn"
            type="button"
            *ngIf="hasProcessed"
            (click)="scrollToInput()"
          >
            Back to input
          </button>
        </div>

        <div
          class="statusBanner"
          *ngIf="hasProcessed"
          [class.good]="isValid && !error"
          [class.bad]="!!error"
        >
          <span *ngIf="error">
            Invalid JSON
            <ng-container *ngIf="errorLine"> · line {{ errorLine }}, col {{ errorColumn }}</ng-container>
          </span>

          <span *ngIf="!error && isValid">
            {{ processMode === 'validate' ? 'JSON is valid.' : 'Processed successfully.' }}
          </span>
        </div>

        <div class="resultPlaceholder" *ngIf="!hasProcessed">
          Processed output will appear here.
        </div>

        <ng-container *ngIf="hasProcessed && !error">
          <div class="editorShell resultEditorShell">
            <pre
              class="lineNums"
              *ngIf="showLineNumbers"
              [style.transform]="'translateY(-' + outputScrollTop + 'px)'"
              aria-hidden="true"
            >{{ outputLineNumbers }}</pre>

            <textarea
              *ngIf="outputMode !== 'tree'"
              #resultFocusTarget
              class="editor resultEditor"
              [value]="renderedOutput"
              (scroll)="onOutputScroll($event)"
              spellcheck="false"
              readonly
            ></textarea>

            <pre
              *ngIf="outputMode === 'tree'"
              #resultFocusTarget
              class="treeOutput resultFocusTarget"
              tabindex="0"
              (scroll)="onOutputScroll($event)"
            >{{ treeOutput }}</pre>
          </div>
        </ng-container>

        <div class="errorBox" *ngIf="hasProcessed && error">
          <div class="errorTitle">Validation details</div>
          <pre class="errorPreview">{{ errorExcerpt || error }}</pre>
        </div>
      </section>
    </div>
  `,
  styles: [`
    .jsonProcessTool{
  display:grid;
  gap:12px;
  width:100%;
  min-width:0;
  color:var(--text);
}

.jsonProcessTool *{
  box-sizing:border-box;
  min-width:0;
}

.statsGrid{
  display:grid;
  grid-template-columns:repeat(4, minmax(0, 1fr));
  gap:10px;
  width:100%;
}

.statCard{
  border:1px solid color-mix(in oklab, var(--borderSoft) 75%, transparent);
  background:color-mix(in oklab, var(--surface) 96%, transparent);
  border-radius:16px;
  padding:14px 16px;
  box-shadow:none;
}

.statCard--status.bad{
  border-color:rgba(245,158,11,.20);
  background:linear-gradient(180deg, rgba(251,191,36,.10), rgba(251,191,36,.04));
}

.statLabel{
  display:block;
  font-size:11px;
  font-weight:950;
  letter-spacing:.14em;
  text-transform:uppercase;
  color:var(--muted2);
}

.statValue{
  display:block;
  margin-top:8px;
  font-size:18px;
  line-height:1.15;
  font-weight:980;
  color:var(--text);
  overflow:hidden;
  text-overflow:ellipsis;
  white-space:nowrap;
}

.statMeta{
  margin-top:6px;
  font-size:12px;
  font-weight:700;
  color:var(--muted2);
  overflow:hidden;
  text-overflow:ellipsis;
  white-space:nowrap;
}

.panel{
  border:1px solid color-mix(in oklab, var(--borderSoft) 75%, transparent);
  background:color-mix(in oklab, var(--surface) 96%, transparent);
  border-radius:16px;
  padding:12px;
  display:grid;
  gap:10px;
  overflow:visible;
  box-shadow:none;
  backdrop-filter:blur(8px);
}

.processPanel{
  display:grid;
  gap:10px;
  padding:12px;
  border:1px solid color-mix(in oklab, var(--borderSoft) 75%, transparent);
  background:color-mix(in oklab, var(--surface) 96%, transparent);
  border-radius:16px;
  box-shadow:none;
}

.panelTop{
  display:flex;
  align-items:flex-start;
  justify-content:space-between;
  gap:12px;
  flex-wrap:wrap;
}

.panelCopy{
  min-width:0;
}

.panelTitle{
  font-size:12px;
  font-weight:950;
  letter-spacing:.16em;
  text-transform:uppercase;
  color:var(--text);
}

.panelHint{
  margin-top:4px;
  font-size:12px;
  line-height:1.45;
  color:var(--muted2);
}

.toggle,
.check{
  display:inline-flex;
  align-items:center;
  gap:8px;
  font-size:12px;
  font-weight:800;
  color:var(--text);
  user-select:none;
  white-space:nowrap;
}

.toggle input,
.check input{
  accent-color:#7ef0be;
}

.editorShell{
  display:flex;
  align-items:stretch;
  gap:10px;
  min-width:0;
  width:100%;
  overflow:visible;
}

.lineNums{
  flex:0 0 34px;
  width:34px;
  min-width:34px;
  max-width:34px;
  margin:0;
  padding:12px 8px 12px 0;
  text-align:right;
  white-space:pre;
  overflow:hidden;
  color:var(--muted2);
  border-right:1px solid color-mix(in oklab, var(--borderSoft) 72%, transparent);
  font-family:ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
  font-size:12px;
  line-height:1.65;
  font-weight:800;
  user-select:none;
}

.editor,
.treeOutput{
  flex:1 1 auto;
  width:auto;
  max-width:100%;
  min-width:0;
  height:260px;
  min-height:260px;
  max-height:260px;
  border:1px solid color-mix(in oklab, var(--borderSoft) 72%, transparent);
  background:color-mix(in oklab, var(--surface) 99%, transparent);
  color:var(--text);
  border-radius:14px;
  padding:14px;
  font-family:ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
  font-size:13px;
  line-height:1.65;
  font-weight:700;
  outline:none;
  overflow:auto;
  box-shadow:none;
}

.editor{
  resize:none;
}

.editor::placeholder{
  color:var(--muted2);
  opacity:1;
}

.treeOutput{
  margin:0;
  white-space:pre-wrap;
  word-break:break-word;
}

.toolbarRow{
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:10px;
  flex-wrap:wrap;
}

.modeGroup,
.viewGroup,
.actionGroup,
.optionsRow{
  display:flex;
  align-items:center;
  gap:8px;
  flex-wrap:wrap;
}

.viewGroup{
  justify-content:flex-end;
  margin-left:auto;
}

.modeBtn,
.tabBtn,
.processBtn,
.ghostBtn{
  border:1px solid color-mix(in oklab, var(--borderSoft) 75%, transparent);
  color:inherit;
  cursor:pointer;
  transition:transform .14s ease, border-color .14s ease, background .14s ease, opacity .14s ease;
  font-weight:900;
  white-space:nowrap;
}

.modeBtn:hover,
.tabBtn:hover,
.processBtn:hover,
.ghostBtn:hover{
  transform:translateY(-1px);
  border-color:rgba(99,102,241,.26);
}

.ghostBtn:disabled{
  opacity:.5;
  cursor:not-allowed;
  transform:none;
}

.modeBtn,
.tabBtn,
.ghostBtn{
  height:36px;
  padding:0 12px;
  border-radius:999px;
  font-size:12px;
  background:color-mix(in oklab, var(--surface) 98%, transparent);
  color:var(--text);
}

.processBtn{
  height:42px;
  padding:0 18px;
  border-radius:14px;
  font-size:14px;
  color:#073b2a;
  border-color:rgba(158,243,200,.42);
  background:linear-gradient(180deg, rgba(227,255,240,.98), rgba(201,248,220,.95));
  box-shadow:0 10px 28px rgba(16,185,129,.10);
}

.modeBtn.active,
.tabBtn.active{
  color:#073b2a;
  border-color:rgba(158,243,200,.36);
  background:linear-gradient(180deg, rgba(227,255,240,.98), rgba(201,248,220,.95));
}

.dangerBtn{
  border-color:rgba(255,128,128,.22);
  background:rgba(255,128,128,.08);
}

.smallBtn{
  height:34px;
  padding:0 12px;
}

.toolbarHint{
  font-size:12px;
  font-weight:800;
  color:var(--muted2);
}

.statusBanner{
  border:1px solid color-mix(in oklab, var(--borderSoft) 72%, transparent);
  border-radius:12px;
  padding:10px 12px;
  font-size:12px;
  font-weight:900;
  line-height:1.5;
  margin-bottom:10px;
}

.statusBanner.good{
  color:#14532d;
  background:rgba(110,231,183,.14);
  border-color:rgba(110,231,183,.24);
}

.statusBanner.bad{
  color:#92400e;
  background:rgba(251,191,36,.12);
  border-color:rgba(251,191,36,.20);
}

.resultPlaceholder{
  min-height:120px;
  display:grid;
  place-items:center;
  text-align:center;
  border:1px dashed color-mix(in oklab, var(--borderSoft) 72%, transparent);
  border-radius:12px;
  color:var(--muted2);
  font-size:13px;
  font-weight:800;
  padding:18px;
  background:color-mix(in oklab, var(--surface) 98%, transparent);
}

.resultEditorShell{
  min-height:280px;
}

.resultEditor{
  min-height:280px;
  max-height:420px;
}

.errorBox{
  border:1px solid rgba(245,158,11,.18);
  background:linear-gradient(180deg, rgba(251,191,36,.08), rgba(251,191,36,.03));
  border-radius:14px;
  padding:12px;
}

.errorTitle{
  font-size:12px;
  font-weight:950;
  color:#d97706;
  margin-bottom:8px;
  letter-spacing:.12em;
  text-transform:uppercase;
}

.errorPreview{
  margin:0;
  white-space:pre-wrap;
  word-break:break-word;
  font-family:ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
  font-size:12px;
  line-height:1.6;
  color:var(--text);
  background:color-mix(in oklab, var(--surface) 98%, transparent);
  border:1px solid color-mix(in oklab, var(--borderSoft) 72%, transparent);
  border-radius:12px;
  padding:12px;
  overflow:auto;
}

@media (max-width: 1080px){
  .statsGrid{
    grid-template-columns:repeat(2, minmax(0, 1fr));
  }

  .toolbarRowMain{
    align-items:flex-start;
  }

  .viewGroup{
    margin-left:0;
    width:100%;
    justify-content:flex-start;
  }
}

@media (max-width: 720px){
  .lineNums{
    flex:0 0 28px;
    width:28px;
    min-width:28px;
    max-width:28px;
    padding-right:6px;
  }

  .editor,
  .treeOutput{
    height:220px;
    min-height:220px;
    max-height:220px;
    padding:12px;
  }

  .resultEditor{
    min-height:220px;
    max-height:340px;
    padding:12px;
  }

  .resultEditorShell{
    min-height:220px;
  }

  .modeGroup,
  .viewGroup,
  .actionGroup,
  .optionsRow{
    width:100%;
  }

  .modeBtn{
    flex:1 1 calc(33.33% - 8px);
  }

  .tabBtn{
    flex:1 1 calc(33.33% - 8px);
  }

  .processBtn{
    width:100%;
  }
}

@media (max-width: 560px){
  .statsGrid{
    grid-template-columns:1fr;
  }

  .modeBtn,
  .tabBtn,
  .ghostBtn{
    flex:1 1 100%;
  }

  .panel,
  .processPanel{
    padding:10px;
    border-radius:14px;
  }

  .editor,
  .treeOutput{
    height:200px;
    min-height:200px;
    max-height:200px;
  }

  .resultEditor{
    min-height:200px;
    max-height:300px;
  }
}
  `],
})
export class JsonFormatterToolComponent implements OnInit, OnDestroy {
  @ViewChild('inputBlock') inputBlock?: ElementRef<HTMLElement>;
  @ViewChild('resultBlock') resultBlock?: ElementRef<HTMLElement>;
  @ViewChild('resultFocusTarget') resultFocusTarget?: ElementRef<HTMLElement>;

  constructor(
    @Inject(DOCUMENT) private doc: Document,
    private store: DataFormattersStore
  ) {}

  input = '';
  processMode: ProcessMode = 'beautify';
  outputMode: OutputMode = 'formatted';

  formattedOutput = '';
  minifiedOutput = '';
  treeOutput = '';

  hasProcessed = false;
  isValid = false;
  isDirty = false;

  error = '';
  errorLine: number | null = null;
  errorColumn: number | null = null;
  errorExcerpt = '';

  statusText = 'Paste or load JSON, then click Process.';
  sortKeys = false;
  allowTrailingCommas = true;
  allowSingleQuotes = true;
  showLineNumbers = true;

  inputScrollTop = 0;
  outputScrollTop = 0;

  private off: (() => void) | null = null;
  private statusTimer: ReturnType<typeof setTimeout> | null = null;

  get inputLineCount(): number {
    return this.countLines(this.input);
  }

  get outputCharCount(): number {
    return this.renderedOutput.length;
  }

  get inputLineNumbers(): string {
    return this.buildLineNumbers(this.input);
  }

  get outputLineNumbers(): string {
    return this.buildLineNumbers(this.renderedOutput);
  }

  get renderedOutput(): string {
    if (this.outputMode === 'minified') return this.minifiedOutput || '';
    if (this.outputMode === 'tree') return this.treeOutput || '';
    return this.formattedOutput || '';
  }

  get outputModeLabel(): string {
    if (this.outputMode === 'minified') return 'Minified';
    if (this.outputMode === 'tree') return 'Tree';
    return 'Formatted';
  }

  get resultHint(): string {
    if (!this.hasProcessed) return 'Result appears here after processing.';
    if (this.error) return 'Validation or parsing result';
    return 'Processed JSON output';
  }

  get canCopyOutput(): boolean {
    return !this.error && !!this.renderedOutput.trim();
  }

  ngOnInit(): void {
    const win: any = this.doc?.defaultView || window;

    const handler = (ev: any) => {
      const d = ev?.detail;
      if (!d || d.id !== 'json') return;

      this.input = String(d.text ?? '');
      this.resetResultState();
      this.statusText = this.input
        ? 'Input file loaded. Click Process JSON.'
        : 'Paste or load JSON, then click Process.';
      this.isDirty = !!this.input;
    };

    try {
      win?.addEventListener?.('su:df:loadInput', handler);
      this.off = () => win?.removeEventListener?.('su:df:loadInput', handler);
    } catch {
      this.off = null;
    }
  }

  ngOnDestroy(): void {
    try {
      this.off?.();
    } catch {}
    this.off = null;

    if (this.statusTimer) {
      clearTimeout(this.statusTimer);
      this.statusTimer = null;
    }
  }

  setProcessMode(mode: ProcessMode): void {
    this.processMode = mode;
  }

  setOutputMode(mode: OutputMode): void {
    this.outputMode = mode;
    this.scrollToResult(false);
  }

  onInputChange(): void {
    this.resetResultState();
    this.isDirty = !!this.input;
    this.statusText = this.input
      ? 'Input changed. Click Process JSON again.'
      : 'Paste or load JSON, then click Process.';
    this.publish('');
  }

  onInputScroll(event: Event): void {
    this.inputScrollTop = (event.target as HTMLElement)?.scrollTop || 0;
  }

  onOutputScroll(event: Event): void {
    this.outputScrollTop = (event.target as HTMLElement)?.scrollTop || 0;
  }

  loadSample(): void {
    this.input = `{
  "appName": "SmartUtilitiesAI",
  "version": "1.0.0",
  "isActive": true,
  "users": [
    {
      "id": 1,
      "name": "Santosh",
      "role": "Admin"
    }
  ]
}`;
    this.onInputChange();
  }

  process(): void {
    const raw = String(this.input || '');

    if (!raw.trim()) {
      this.hasProcessed = true;
      this.isValid = false;
      this.error = 'Please paste JSON first.';
      this.errorExcerpt = '';
      this.statusText = 'Please paste JSON first.';
      this.publish('');
      this.scrollToResult(true);
      return;
    }

    try {
      const parsed = this.parseInput();
      const value = this.sortKeys ? this.deepSortKeys(parsed.value) : parsed.value;

      this.formattedOutput = JSON.stringify(value, null, 2);
      this.minifiedOutput = JSON.stringify(value);
      this.treeOutput = this.buildTreeView(value);

      this.error = '';
      this.errorLine = null;
      this.errorColumn = null;
      this.errorExcerpt = '';
      this.hasProcessed = true;
      this.isValid = true;
      this.isDirty = false;

      if (this.processMode === 'minify') {
        this.outputMode = 'minified';
        this.statusText = parsed.autoFixed
          ? 'Minified successfully after auto-fixing common issues.'
          : 'Minified successfully.';
      } else if (this.processMode === 'validate') {
        this.outputMode = 'formatted';
        this.statusText = parsed.autoFixed
          ? 'JSON is valid after auto-fixing common issues.'
          : 'JSON is valid.';
      } else {
        this.outputMode = 'formatted';
        this.statusText = parsed.autoFixed
          ? 'Beautified successfully after auto-fixing common issues.'
          : 'Beautified successfully.';
      }

      this.publish(this.renderedOutput || this.formattedOutput);
      this.scrollToResult(true);
    } catch (e) {
      this.hasProcessed = true;
      this.isValid = false;
      this.handleParseError(e);
      this.publish('');
      this.scrollToResult(true);
    }
  }

  clearAll(): void {
    this.input = '';
    this.resetResultState();
    this.statusText = 'Paste or load JSON, then click Process.';
    this.isDirty = false;
    this.publish('');
  }

  async copyOutput(): Promise<void> {
    const text = this.renderedOutput;
    if (!text.trim()) return;

    const ok = await this.copyText(text);
    this.setStatus(ok ? 'Output copied to clipboard.' : 'Copy failed. Please copy manually from the result area.');
  }

  scrollToInput(): void {
    this.inputBlock?.nativeElement?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  }

  scrollToResult(shouldFocus: boolean = true): void {
    setTimeout(() => {
      this.resultBlock?.nativeElement?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });

      if (!shouldFocus) return;

      setTimeout(() => {
        try {
          this.resultFocusTarget?.nativeElement?.focus?.();
        } catch {}
      }, 180);
    }, 40);
  }

  private async copyText(text: string): Promise<boolean> {
    const value = (text ?? '').toString();
    if (!value.trim()) return false;

    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(value);
        return true;
      }
    } catch {}

    try {
      const ta = this.doc.createElement('textarea');
      ta.value = value;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      ta.style.top = '-9999px';
      ta.setAttribute('readonly', 'true');

      this.doc.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, ta.value.length);

      const ok = this.doc.execCommand('copy');
      this.doc.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }

  private parseInput(): { value: any; autoFixed: boolean } {
    let prepared = String(this.input || '').replace(/^\uFEFF/, '');
    let autoFixed = false;

    if (this.allowSingleQuotes) {
      const next = this.fixSingleQuotedJson(prepared);
      autoFixed = autoFixed || next !== prepared;
      prepared = next;
    }

    if (this.allowTrailingCommas) {
      const next = prepared.replace(/,\s*([}\]])/g, '$1');
      autoFixed = autoFixed || next !== prepared;
      prepared = next;
    }

    return {
      value: JSON.parse(prepared),
      autoFixed,
    };
  }

  private fixSingleQuotedJson(value: string): string {
    let next = value;

    next = next.replace(
      /([{,]\s*)'([^'\\]*(?:\\.[^'\\]*)*)'\s*:/g,
      (_m, prefix, key) => `${prefix}"${this.escapeJsonString(key)}":`
    );

    next = next.replace(
      /:\s*'([^'\\]*(?:\\.[^'\\]*)*)'(\s*[,}\]])/g,
      (_m, str, tail) => `: "${this.escapeJsonString(str)}"${tail}`
    );

    next = next.replace(
      /([\[,]\s*)'([^'\\]*(?:\\.[^'\\]*)*)'(?=\s*[,}\]])/g,
      (_m, prefix, str) => `${prefix}"${this.escapeJsonString(str)}"`
    );

    return next;
  }

  private escapeJsonString(value: string): string {
    return value
      .replace(/\\/g, '\\\\')
      .replace(/"/g, '\\"');
  }

  private deepSortKeys(value: any): any {
    if (Array.isArray(value)) {
      return value.map((item) => this.deepSortKeys(item));
    }

    if (value && typeof value === 'object') {
      return Object.keys(value)
        .sort((a, b) => a.localeCompare(b))
        .reduce((acc: any, key) => {
          acc[key] = this.deepSortKeys(value[key]);
          return acc;
        }, {});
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
    this.error = line && column
      ? `Invalid JSON at line ${line}, column ${column}. ${this.simplifyError(message)}`
      : `Invalid JSON. ${this.simplifyError(message)}`;

    this.formattedOutput = '';
    this.minifiedOutput = '';
    this.treeOutput = '';
    this.statusText = 'Please fix the JSON and process again.';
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
        out.push(' '.repeat(prefix.length + Math.max(0, column - 1)) + '^');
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

    for (let i = 1; i <= total; i++) {
      out.push(String(i));
    }

    return out.join('\n');
  }

  private countLines(text: string): number {
    if (!text) return 0;
    return text.split('\n').length;
  }

  private resetResultState(): void {
    this.formattedOutput = '';
    this.minifiedOutput = '';
    this.treeOutput = '';
    this.hasProcessed = false;
    this.isValid = false;
    this.error = '';
    this.errorLine = null;
    this.errorColumn = null;
    this.errorExcerpt = '';
    this.outputMode = 'formatted';
    this.inputScrollTop = 0;
    this.outputScrollTop = 0;
  }

  private setStatus(message: string): void {
    this.statusText = message;

    if (this.statusTimer) {
      clearTimeout(this.statusTimer);
    }

    this.statusTimer = setTimeout(() => {
      if (!this.error && !this.isDirty) {
        this.statusText = 'Ready';
      }
    }, 2200);
  }

  private publish(content: string): void {
    this.store.set({
      id: 'json',
      title: 'JSON Formatter / Beautifier',
      ext: 'json',
      mime: 'application/json',
      content,
    });
  }
}