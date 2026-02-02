import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DOCUMENT } from '@angular/common';
import { Inject } from '@angular/core';

@Component({
  selector: 'app-ini-formatter-tool',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
  <div class="toolCard">
    <div class="toolHead">
      <div>
        <div class="toolTitle">INI / Properties Formatter</div>
        <div class="toolDesc">Normalize key=value lines (keeps comments and sections).</div>
      </div>

      <div class="actions">
        <button class="btn" type="button" (click)="format()">Format</button>
        <button class="btn ghost" type="button" (click)="copy()">Copy</button>
        <button class="btn danger" type="button" (click)="clear()">Clear</button>
      </div>
    </div>

    <div class="grid">
      <div class="pane">
        <div class="paneTitle">Input</div>
        <textarea [(ngModel)]="input" class="ta" spellcheck="false"
          placeholder="[app]&#10;name = SmartUtilities&#10;enabled=true"></textarea>
      </div>

      <div class="pane">
        <div class="paneTitle">Output</div>
        <textarea [(ngModel)]="output" class="ta out" spellcheck="false"
          placeholder="Formatted INI output..."></textarea>
      </div>
    </div>
  </div>
  `,
  styles: [`
  :host{
    display:block;

    /* inherit from your page/tool-shell if available */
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

  /* Outer container: clean glass, not too heavy */
  .toolCard{
    border: 1px solid var(--line);
    background: var(--glass2);
    border-radius: 18px;
    padding: 14px;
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
    color: var(--fg);
    font-size:14px;
    letter-spacing:.2px;
  }

  .toolDesc{
    color: var(--fg2);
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

  /* Buttons: primary (Format) uses accent, others ghost/red */
  .btn{
    border: 1px solid rgba(255,255,255,.14);
    background: rgba(255,255,255,.04);
    color: var(--fg);
    padding: 8px 12px;
    border-radius: 999px;
    font-size: 12px;
    font-weight: 900;
    cursor: pointer;
    user-select: none;
    white-space: nowrap;
    transition: background 120ms ease, border-color 120ms ease, transform 120ms ease;
  }
  .btn:hover{
    background: rgba(255,255,255,.08);
    border-color: rgba(255,255,255,.22);
    transform: translateY(-1px);
  }
  .btn:disabled{
    opacity:.55;
    cursor:not-allowed;
    transform:none;
  }

  /* ✅ Primary = the first button "Format" */
  .actions .btn:first-child{
    border-color: rgba(92,255,178,.55);
    background: rgba(92,255,178,.10);
    color: var(--accentText);
  }
  .actions .btn:first-child:hover{
    border-color: rgba(92,255,178,.75);
    background: rgba(92,255,178,.14);
  }

  /* Ghost */
  .btn.ghost{
    border-color: rgba(255,255,255,.16);
    background: rgba(255,255,255,.03);
    color: var(--fg);
  }
  .btn.ghost:hover{
    background: rgba(255,255,255,.08);
    border-color: rgba(255,255,255,.24);
  }

  /* Danger */
  .btn.danger{
    border-color: rgba(239,68,68,.35);
    background: rgba(239,68,68,.10);
    color: rgba(255,210,210,.98);
  }
  .btn.danger:hover{
    border-color: rgba(239,68,68,.55);
    background: rgba(239,68,68,.14);
  }

  /* Layout */
  .grid{
    display:grid;
    gap:12px;
  }
  @media (min-width: 960px){
    .grid{ grid-template-columns: 1fr 1fr; }
  }

  /* Panels: solid (less transparent) like your latest request */
  .pane{
    border: 1px solid rgba(255,255,255,.12);
    background: rgba(10, 14, 30, 0.92);
    border-radius: 18px;
    padding: 12px;
    box-shadow: 0 14px 34px rgba(0,0,0,.18);
    overflow:hidden;
  }

  .paneTitle{
    color: var(--fg);
    font-size: 12px;
    font-weight: 950;
    letter-spacing: .2px;
    margin-bottom: 10px;
    opacity: .92;
  }

  /* Textarea editor styling */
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
    outline: 2px solid rgba(124,58,237,.20);
    outline-offset: 2px;
  }

  /* Output textarea: subtle hint it is output */
  .ta.out{
    border-color: rgba(92,255,178,.22);
    background: rgba(8,10,20,.92);
  }
`]

})
export class IniFormatterToolComponent {
  constructor(@Inject(DOCUMENT) private doc: any) {}

  input = '';
  output = '';

  clear(){ this.input=''; this.output=''; }

  format() {
    const lines = (this.input || '').split(/\r?\n/);
    const out: string[] = [];

    for (const raw of lines) {
      const line = raw.trimEnd();

      // keep empty, comments, sections
      if (!line.trim() || line.trim().startsWith(';') || line.trim().startsWith('#') || /^\[.*\]$/.test(line.trim())) {
        out.push(line.trim());
        continue;
      }

      // key=value normalization
      const idx = line.indexOf('=');
      const idx2 = line.indexOf(':'); // for properties style "key: value"
      const splitAt =
        idx >= 0 && (idx2 < 0 || idx < idx2) ? idx :
        idx2 >= 0 ? idx2 : -1;

      if (splitAt < 0) {
        out.push(line.trim());
        continue;
      }

      const key = line.slice(0, splitAt).trim();
      const val = line.slice(splitAt + 1).trim();

      out.push(`${key} = ${val}`);
    }

    this.output = out.join('\n').trim() + '\n';
  }

 async copy() {
  const text = this.output || '';
  if (!text) return;

  // ✅ Modern clipboard (only if available)
 try {
  const nav: any = navigator;
  if (nav?.clipboard?.writeText) {
    await nav.clipboard.writeText(text);
    return;
  }
} catch {}


  // ✅ Fallback copy (older browsers)
  try {
   const ta = this.doc.createElement('textarea');
ta.value = text;
ta.setAttribute('readonly', '');
ta.style.position = 'fixed';
ta.style.left = '-9999px';
this.doc.body.appendChild(ta);
ta.select();
this.doc.execCommand('copy');
this.doc.body.removeChild(ta);

  } catch {}
}

}
