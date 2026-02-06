import { CommonModule, DOCUMENT } from '@angular/common';
import { Component, Inject, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DataFormattersStore } from '../data-formatters.store';

type Row = string[];

@Component({
  selector: 'app-csv-viewer-tool',
  standalone: true,
  imports: [CommonModule, FormsModule,],
  template: `
  <div class="toolCard">
    <div class="toolHead">
      <div>
        <div class="toolTitle">CSV Formatter / Viewer</div>
        <div class="toolDesc">Paste CSV and view it as a table. Switch delimiter.</div>
      </div>

      <div class="actions">
        <select class="sel" [(ngModel)]="delimiter" (change)="parse()">
          <option value=",">Comma (,)</option>
          <option value=";">Semicolon (;)</option>
          <option value="\\t">Tab (\\t)</option>
          <option value="|">Pipe (|)</option>
        </select>

        <button class="btn" type="button" (click)="parse()">Render Table</button>
        <button class="btn danger" type="button" (click)="clear()">Clear</button>
      </div>
    </div>

    <div class="grid">
      <div class="pane">
        <div class="paneTitle">Input</div>
        <textarea [(ngModel)]="input" class="ta" spellcheck="false"
          placeholder="name,age&#10;Santosh,30&#10;Sohum,4"></textarea>
        <div class="error" *ngIf="error">{{ error }}</div>
      </div>

      <div class="pane">
        <div class="paneTitle">Table Preview</div>

        <div class="tableWrap" *ngIf="rows.length; else empty">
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

        <ng-template #empty>
          <div class="empty">Paste CSV and click “Render Table”.</div>
        </ng-template>
      </div>
    </div>
  </div>
  `,
  styles: [`
  :host{
    display:block;

    /* inherits from page/tool-shell if set */
    --fg: var(--fg, rgba(245,248,255,.92));
    --fg2: var(--fg2, rgba(226,232,240,.78));
    --muted: var(--muted, rgba(226,232,240,.65));
    --line: var(--line, rgba(255,255,255,.10));
    --line2: var(--line2, rgba(255,255,255,.14));

    --glass: var(--glass, rgba(255,255,255,.035));
    --glass2: var(--glass2, rgba(255,255,255,.02));

    --accent: var(--accent, rgba(92,255,178,.78));
    --accentBg: var(--accentBg, rgba(92,255,178,.14));
    --accentText: var(--accentText, rgba(232,255,246,.98));
  }

  /* Outer container: lighter, not double-boxed */
  .toolCard{
    border:1px solid var(--line);
    background: var(--glass2);
    border-radius:18px;
    padding:14px;
    backdrop-filter: blur(10px);
  }

  .toolHead{
    display:flex;
    gap:12px;
    align-items:flex-start;
    justify-content:space-between;
    flex-wrap:wrap;
    margin-bottom:12px;
  }

  .toolTitle{
    font-weight:950;
    color:var(--fg);
    font-size:14px;
    letter-spacing:.2px;
  }

  .toolDesc{
    color:var(--fg2);
    font-size:12px;
    margin-top:4px;
    line-height:1.4;
  }

  .actions{
    display:flex;
    gap:8px;
    flex-wrap:wrap;
    align-items:center;
    justify-content:flex-end;
  }

  /* Select matches tool inputs */
  .sel{
    border:1px solid rgba(255,255,255,.12);
    background: rgba(10,12,30,.55);
    color:var(--fg);
    padding:8px 10px;
    border-radius:999px;
    font-size:12px;
    outline:none;
  }
  .sel:focus{
    outline:2px solid rgba(124,58,237,.30);
    outline-offset:2px;
  }

  /* Buttons: primary = green accent, ghost = glass */
  .btn{
    border:1px solid rgba(255,255,255,.14);
    background: rgba(255,255,255,.04);
    color: var(--fg);
    padding:8px 12px;
    border-radius:999px;
    font-size:12px;
    font-weight:900;
    cursor:pointer;
    user-select:none;
    white-space:nowrap;
    transition: background 120ms ease, border-color 120ms ease, transform 120ms ease;
  }
  .btn:hover{
    background: rgba(255,255,255,.08);
    border-color: rgba(255,255,255,.22);
    transform: translateY(-1px);
  }

  /* "Render Table" should look primary (green accent) */
  .btn:not(.danger){
    border-color: rgba(92,255,178,.55);
    background: rgba(92,255,178,.10);
    color: var(--accentText);
  }
  .btn:not(.danger):hover{
    border-color: rgba(92,255,178,.75);
    background: rgba(92,255,178,.14);
  }

  /* Clear stays subtle red */
  .btn.danger{
    border-color: rgba(239,68,68,.35);
    background: rgba(239,68,68,.10);
    color: rgba(255,210,210,.98);
  }
  .btn.danger:hover{
    border-color: rgba(239,68,68,.55);
    background: rgba(239,68,68,.14);
  }

  /* Input + Preview layout */
  .grid{ display:grid; gap:12px; }
  @media (min-width: 960px){
    .grid{ grid-template-columns: 1fr 1fr; }
  }

  /* Pane: solid-ish panels like your latest request */
  .pane{
    border:1px solid rgba(255,255,255,.12);
    background: rgba(10, 14, 30, 0.92);
    border-radius:18px;
    padding:12px;
    box-shadow: 0 14px 34px rgba(0,0,0,.18);
    overflow:hidden;
  }

  .paneTitle{
    color: var(--fg);
    font-size:12px;
    font-weight:950;
    letter-spacing:.2px;
    margin-bottom:10px;
    opacity:.92;
  }

  /* Textarea = editor style */
  .ta{
    width:100%;
    min-height:240px;
    resize:vertical;
    border-radius:14px;
    border:1px solid rgba(255,255,255,.12);
    background: rgba(8,10,20,.95);
    color: var(--fg);
    padding:12px;
    outline:none;

    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono","Courier New", monospace;
    font-size:12px;
    line-height:1.55;
  }
  .ta:focus{
    border-color: rgba(124,58,237,.35);
    outline:2px solid rgba(124,58,237,.20);
    outline-offset:2px;
  }

  /* Table container */
  .tableWrap{
    border:1px solid rgba(255,255,255,.12);
    border-radius:14px;
    overflow:auto;
    max-height: 340px;
    background: rgba(8,10,20,.92);
  }

  .tbl{
    border-collapse:separate;
    border-spacing:0;
    width:100%;
    min-width:520px;
  }

  th, td{
    padding:10px 12px;
    border-bottom:1px solid rgba(255,255,255,.06);
    font-size:12px;
    color: rgba(226,232,240,.85);
    white-space:nowrap;
  }

  th{
    position:sticky;
    top:0;
    background: rgba(12,16,40,.92);
    z-index:1;
    text-align:left;
    font-weight:950;
    letter-spacing:.2px;
    border-bottom:1px solid rgba(255,255,255,.10);
  }

  tr:hover td{
    background: rgba(255,255,255,.03);
  }

  /* Empty state (matches your "emptyText" style) */
  .empty{
    color: rgba(245,248,255,.55);
    font-size:12px;
    padding:12px;
    border:1px dashed rgba(255,255,255,.14);
    border-radius:14px;
    background: rgba(8,10,20,.90);
    font-weight:800;
    letter-spacing:.15px;
  }

  /* Error state */
  .error{
    margin-top:10px;
    color: rgba(253,186,116,.95);
    font-size: 12px;
    border: 1px solid rgba(253,186,116,.25);
    background: rgba(253,186,116,.08);
    padding: 10px;
    border-radius: 14px;
    white-space: pre-wrap;
  }
  /* ===========================
   LIGHT THEME FIX
   If your app uses .theme-light wrapper, this will apply automatically.
   =========================== */
:host-context(.theme-light) .toolCard{
  background: rgba(255,255,255,.75);
  border-color: rgba(0,0,0,.10);
}

:host-context(.theme-light) .toolTitle{
  color: rgba(15,23,42,.96);
}
:host-context(.theme-light) .toolDesc{
  color: rgba(15,23,42,.70);
}

:host-context(.theme-light) .pane{
  background: rgba(255,255,255,.92);
  border-color: rgba(0,0,0,.10);
}

:host-context(.theme-light) .paneTitle{
  color: rgba(15,23,42,.88);
}

:host-context(.theme-light) .ta{
  background: rgba(255,255,255,.98);
  border-color: rgba(0,0,0,.12);
  color: rgba(15,23,42,.95);       /* ✅ text visible */
}

:host-context(.theme-light) .ta::placeholder{
  color: rgba(15,23,42,.45);
}

:host-context(.theme-light) .tableWrap{
  background: rgba(255,255,255,.98);
  border-color: rgba(0,0,0,.10);
}

:host-context(.theme-light) th{
  background: rgba(248,250,252,.98);
  color: rgba(15,23,42,.92);
  border-bottom-color: rgba(0,0,0,.10);
}

:host-context(.theme-light) td{
  color: rgba(15,23,42,.82);
  border-bottom-color: rgba(0,0,0,.06);
}

:host-context(.theme-light) .sel{
  background: rgba(255,255,255,.98);
  border-color: rgba(0,0,0,.12);
  color: rgba(15,23,42,.92);
}

:host-context(.theme-light) .btn{
  border-color: rgba(0,0,0,.12);
  background: rgba(0,0,0,.03);
  color: rgba(15,23,42,.92);
}

:host-context(.theme-light) .btn:not(.danger){
  border-color: rgba(16,185,129,.45);
  background: rgba(16,185,129,.10);
  color: rgba(15,23,42,.92);
}

:host-context(.theme-light) .btn.danger{
  border-color: rgba(239,68,68,.35);
  background: rgba(239,68,68,.08);
  color: rgba(127,29,29,.92);
}

:host-context(.theme-light) .empty{
  background: rgba(255,255,255,.98);
  border-color: rgba(0,0,0,.14);
  color: rgba(15,23,42,.70);
}

:host-context(.theme-light) .error{
  background: rgba(253,186,116,.16);
  border-color: rgba(253,186,116,.40);
  color: rgba(124,45,18,.92);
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

  private off: any = null;

  ngOnInit(): void {
    // ✅ Listen for browse-file load event from DataFormattersPage
    const win: any = this.doc?.defaultView || window;

    const handler = (ev: any) => {
      const d = ev?.detail;
      if (!d || d.id !== 'csv') return;

      this.input = String(d.text ?? '');
      this.error = '';

      // Optional: auto render when file loaded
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
  }

  clear(){
    this.input = '';
    this.headers = [];
    this.rows = [];
     this.error = '';
    this.publish(''); // ✅ so "Download current" disables correctly
   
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
  private splitCsvLine(line: string, delim: string): string[] {
    // minimal CSV parser supporting quotes
    const out: string[] = [];
    let cur = '';
    let inQ = false;

    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
        else inQ = !inQ;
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

  parse() {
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

      // first line headers (keep as-is)
      this.headers = data[0] || [];
      this.rows = data.slice(1);
    } catch (e: any) {
      this.error = `CSV parse failed: ${e?.message || e}`;
    }
  }
}
