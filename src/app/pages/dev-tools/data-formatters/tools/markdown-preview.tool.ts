import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-markdown-preview-tool',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
  <div class="toolCard">
    <div class="toolHead">
      <div>
        <div class="toolTitle">Markdown Preview + Formatter</div>
        <div class="toolDesc">Live preview (basic markdown). HTML is escaped for safety.</div>
      </div>

      <div class="actions">
        <button class="btn" type="button" (click)="format()">Format (basic)</button>
        <button class="btn danger" type="button" (click)="clear()">Clear</button>
      </div>
    </div>

    <div class="grid">
      <div class="pane">
        <div class="paneTitle">Markdown</div>
        <textarea [(ngModel)]="input" class="ta" spellcheck="false"
          placeholder="# Title&#10;&#10;**bold** _italic_ \`code\`&#10;&#10;- item 1&#10;- item 2"></textarea>
      </div>

      <div class="pane">
        <div class="paneTitle">Preview</div>
        <div class="preview" [innerHTML]="rendered"></div>
      </div>
    </div>
  </div>
  `,
 styles: [`
  :host{ display:block; }

  /* inherits page tokens; includes fallbacks */
  .toolCard{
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

  /* Buttons */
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
  .btn:hover{
    background: rgba(255,255,255,.08);
    border-color: rgba(255,255,255,.20);
  }

  /* Primary (Format) */
  .btn:not(.danger){
    border-color: rgba(92,255,178,.55);
    background: rgba(92,255,178,.10);
    color: var(--accentText);
  }
  .btn:not(.danger):hover{
    border-color: rgba(92,255,178,.75);
    background: rgba(92,255,178,.14);
  }

  /* Danger */
  .btn.danger{
    border-color: rgba(255,255,255,.14);
    background: rgba(239,68,68,.14);
    color: rgba(255,235,235,.96);
  }
  .btn.danger:hover{ background: rgba(239,68,68,.20); }

  /* Two panes */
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

  /* Markdown editor */
  .ta{
    width:100%;
    min-height: 240px;
    resize: vertical;

    border-radius: 14px;
    border: 1px solid rgba(255,255,255,.12);
    background: rgba(8,10,20,.92);
    color: rgba(245,248,255,.92);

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

  /* Preview pane */
  .preview{
    border: 1px solid rgba(255,255,255,.12);
    background: rgba(8,10,20,.92);
    border-radius: 14px;
    padding: 12px;

    min-height: 240px;
    color: rgba(226,232,240,.88);
    font-size: 13px;
    line-height: 1.7;
    overflow:auto;
  }

  /* Markdown render styling */
  .preview :where(h1,h2,h3){
    margin: 12px 0 8px;
    color: rgba(245,248,255,.96);
    letter-spacing: .2px;
  }
  .preview h1{ font-size: 20px; }
  .preview h2{ font-size: 17px; }
  .preview h3{ font-size: 15px; }

  .preview p{ margin: 10px 0; }

  .preview code{
    background: rgba(255,255,255,.06);
    border: 1px solid rgba(255,255,255,.10);
    padding: 2px 6px;
    border-radius: 10px;
    font-size: 12px;
  }

  .preview pre{
    background: rgba(0,0,0,.28);
    border: 1px solid rgba(255,255,255,.10);
    padding: 10px;
    border-radius: 14px;
    overflow:auto;
  }
  .preview pre code{
    border: 0;
    background: transparent;
    padding: 0;
  }

  .preview a{
    color: rgba(232,255,246,.96);
    text-decoration: none;
    border-bottom: 1px dashed rgba(92,255,178,.45);
  }
  .preview a:hover{
    border-bottom-color: rgba(92,255,178,.85);
  }

  .preview ul{ padding-left: 18px; margin: 10px 0; }
  .preview li{ margin: 6px 0; }
`]

})
export class MarkdownPreviewToolComponent {
  input = '';
  rendered = '';

  ngOnInit() {
    this.update();
  }

  clear() {
    this.input = '';
    this.update();
  }

  format() {
    // simple normalization: trim trailing spaces & ensure newline at end
    this.input = (this.input || '').replace(/[ \t]+$/gm, '').trim() + '\n';
    this.update();
  }

  ngDoCheck() {
    // simple live update without Rx
    this.update();
  }

  private escapeHtml(s: string) {
    return s
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  private mdToHtml(md: string) {
    const esc = this.escapeHtml(md);

    // code blocks ```
    let html = esc.replace(/```([\s\S]*?)```/g, (_m, g1) => `<pre><code>${g1.trim()}</code></pre>`);

    // headings
    html = html.replace(/^### (.*)$/gm, '<h3>$1</h3>');
    html = html.replace(/^## (.*)$/gm, '<h2>$1</h2>');
    html = html.replace(/^# (.*)$/gm, '<h1>$1</h1>');

    // bold/italic/inline code
    html = html.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
    html = html.replace(/_(.+?)_/g, '<i>$1</i>');
    html = html.replace(/`(.+?)`/g, '<code>$1</code>');

    // links [text](url)
    html = html.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');

    // unordered lists
    html = html.replace(/^(?:- |\* )(.*)$/gm, '<li>$1</li>');
    html = html.replace(/(<li>[\s\S]*?<\/li>)/g, '<ul>$1</ul>');

    // paragraphs + line breaks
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

  private update() {
    const md = this.input || '';
    this.rendered = this.mdToHtml(md);
  }
}
