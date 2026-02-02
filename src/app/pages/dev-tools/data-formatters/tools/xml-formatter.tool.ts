import { CommonModule, DOCUMENT } from '@angular/common';
import { Component, Inject } from '@angular/core';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-xml-formatter-tool',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
  <div class="toolCard">
    <div class="toolHead">
      <div>
        <div class="toolTitle">XML Formatter / Beautifier</div>
        <div class="toolDesc">Pretty print and validate XML (best effort).</div>
      </div>

      <div class="actions">
        <button class="btn" type="button" (click)="format()">Format</button>
        <button class="btn" type="button" (click)="minify()">Minify</button>
        <button class="btn ghost" type="button" (click)="copy()">Copy</button>
        <button class="btn danger" type="button" (click)="clear()">Clear</button>
      </div>
    </div>

    <div class="grid">
      <div class="pane">
        <div class="paneTitle">Input</div>
        <textarea [(ngModel)]="input" class="ta" spellcheck="false"
          placeholder="<root>\\n  <name>SmartUtilities</name>\\n</root>"></textarea>
        <div class="error" *ngIf="error">{{ error }}</div>
      </div>

      <div class="pane">
        <div class="paneTitle">Output</div>
        <textarea [(ngModel)]="output" class="ta out" spellcheck="false"
          placeholder="Formatted XML output..."></textarea>
      </div>
    </div>
  </div>
  `,
  styles: [`
  :host{ display:block; }

  .toolCard{
    /* inherit page tokens; fallback if used standalone */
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
    display:flex;
    gap:12px;
    align-items:flex-start;
    justify-content:space-between;
    flex-wrap:wrap;
    margin-bottom:12px;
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

  /* Buttons (pill style) */
  .btn{
    height: 34px;
    display:inline-flex;
    align-items:center;
    justify-content:center;
    gap:8px;

    padding: 0 12px;
    border-radius: 999px;

    border: 1px solid rgba(255,255,255,.12);
    background: rgba(255,255,255,.04);
    color: rgba(226,232,240,.92);

    font-size: 12px;
    font-weight: 900;
    letter-spacing: .2px;
    cursor:pointer;
    user-select:none;
    white-space: nowrap;
  }
  .btn:hover{
    background: rgba(255,255,255,.08);
    border-color: rgba(255,255,255,.20);
  }

  /* Primary buttons (Format / Minify) */
  .btn:not(.ghost):not(.danger){
    border-color: rgba(92,255,178,.55);
    background: rgba(92,255,178,.10);
    color: var(--accentText);
  }
  .btn:not(.ghost):not(.danger):hover{
    border-color: rgba(92,255,178,.75);
    background: rgba(92,255,178,.14);
  }

  /* Ghost (Copy) */
  .btn.ghost{
    border-color: rgba(255,255,255,.14);
    background: rgba(255,255,255,.04);
    color: rgba(245,248,255,.92);
  }
  .btn.ghost:hover{
    background: rgba(255,255,255,.08);
    border-color: rgba(255,255,255,.22);
  }

  /* Danger (Clear) */
  .btn.danger{
    border-color: rgba(255,255,255,.14);
    background: rgba(239,68,68,.14);
    color: rgba(255,235,235,.96);
  }
  .btn.danger:hover{
    background: rgba(239,68,68,.20);
  }

  .grid{ display:grid; gap:12px; }
  @media (min-width: 960px){
    .grid{ grid-template-columns: 1fr 1fr; }
  }

  .pane{
    border: 1px solid rgba(255,255,255,.10);
    background: rgba(10,14,30,.62);
    border-radius: 18px;
    padding: 12px;
    min-width: 0;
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
    width:100%;
    min-height:240px;
    resize:vertical;

    border-radius: 14px;
    border: 1px solid rgba(255,255,255,.12);
    background: rgba(8,10,20,.92);
    color: rgba(245,248,255,.92);

    padding: 12px;
    outline:none;

    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono","Courier New", monospace;
    font-size: 13px;
    line-height: 1.55;
  }
  .ta:focus{
    border-color: rgba(92,255,178,.55);
    box-shadow: 0 0 0 3px rgba(92,255,178,.12);
  }

  .error{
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

  /* Mobile: keep buttons tight */
  @media (max-width: 760px){
    .btn{ padding: 0 10px; }
  }
`]

})
export class XmlFormatterToolComponent {
  constructor(@Inject(DOCUMENT) private doc: any) {}

  input = '';
  output = '';
  error = '';

  clear(){ this.input=''; this.output=''; this.error=''; }

  private normalize(s: string) {
    return (s || '').replace(/\r\n/g, '\n').trim();
  }

  format() {
    this.error = '';
    try {
      const xml = this.normalize(this.input);
      if (!xml) { this.output = ''; return; }

      // Parse to validate (best effort)
      const DOMParserCtor = (globalThis as any)?.DOMParser;
if (!DOMParserCtor) {
  this.error = 'DOMParser is not available in this environment.';
  this.output = '';
  return;
}
const parser = new DOMParserCtor();

      const doc = parser.parseFromString(xml, 'application/xml');
      const parseError = doc.getElementsByTagName('parsererror')?.[0];
      if (parseError) {
        this.error = 'Invalid XML: parser error';
        this.output = '';
        return;
      }

      // Basic pretty format (simple indenting)
      this.output = this.prettyXml(xml);
    } catch (e: any) {
      this.error = `Invalid XML: ${e?.message || e}`;
      this.output = '';
    }
  }

  minify() {
    this.error = '';
    try {
      const xml = this.normalize(this.input);
      this.output = xml.replace(/>\s+</g, '><') + '\n';
    } catch (e: any) {
      this.error = `Invalid XML: ${e?.message || e}`;
      this.output = '';
    }
  }

  private prettyXml(xml: string): string {
    // Insert line breaks between tags
    const withBreaks = xml.replace(/(>)(<)(\/*)/g, '$1\n$2$3');
    const lines = withBreaks.split('\n');

    let indent = 0;
    const out: string[] = [];

    for (const line of lines) {
      const l = line.trim();
      if (!l) continue;

      if (/^<\/.+>/.test(l)) indent = Math.max(0, indent - 1);

      out.push('  '.repeat(indent) + l);

      if (/^<[^!?/][^>]*[^/]>$/.test(l)) indent += 1; // opening tag not self-closing
    }

    return out.join('\n') + '\n';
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
