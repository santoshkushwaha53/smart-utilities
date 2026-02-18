/* =========================================================
   FILE: src/app/pages/tools/office-tools/markdown-to-html/markdown-to-html.page.ts
   (FULL REPLACE)
   ========================================================= */

import { CommonModule } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';

import { marked } from 'marked';
import DOMPurify from 'dompurify';

type Mode = 'doc' | 'fragment';

@Component({
  standalone: true,
  selector: 'app-markdown-to-html-page',
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './markdown-to-html.page.html',
  styleUrl: './markdown-to-html.page.scss',
})
export class MarkdownToHtmlPage {
  privacyLine = 'Privacy-first: runs locally in your browser — no uploads.';
  adsenseSafeNote = 'No files are uploaded to any server. Everything stays on your device.';

  md = signal<string>('');
  htmlOut = signal<string>('');
  renderHtml = signal<string>('');
  lastError = signal<string>('');
  isBusy = signal<boolean>(false);

  outputName = signal<string>('markdown-export');
  mode = signal<Mode>('doc');

  // Options
  gfmTables = signal<boolean>(true);
  taskLists = signal<boolean>(true);
  autoLinks = signal<boolean>(true);
  breaks = signal<boolean>(false);
  sanitize = signal<boolean>(true);

  hasMd = computed(() => (this.md() || '').trim().length > 0);

  constructor() {
    this.configureMarked();
  }

  private configureMarked() {
    marked.setOptions({
      gfm: true,
      breaks: this.breaks(),
    } as any);
  }

  onMdChange(v: string) {
    this.md.set(v);
    this.convert();
  }

  async onPickFile(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0];
    if (!f) return;
    input.value = '';

    this.lastError.set('');
    try {
      const text = await f.text();
      this.md.set(text);

      const base = this.stripExt(f.name);
      this.outputName.set(this.safeName(base).slice(0, 80) || 'markdown-export');

      this.convert();
    } catch {
      this.lastError.set('Could not read this Markdown file.');
    }
  }

  reset() {
    this.md.set('');
    this.htmlOut.set('');
    this.renderHtml.set('');
    this.lastError.set('');
    this.outputName.set('markdown-export');
  }

  insertSample() {
    const sample = `# Markdown → HTML Test

This tool converts **Markdown** into clean HTML.

## Features
- GFM tables
- Task lists
- Auto links: https://example.com
- Code blocks

### Task list
- [x] Build converter
- [ ] Add more tools

### Table
| Feature | Status |
|---|---|
| Runs locally | ✅ |
| No uploads | ✅ |

### Code
\`\`\`ts
const hello = (name: string) => \`Hello \${name}\`;
\`\`\`
`;
    this.md.set(sample);
    this.convert();
  }
private stripBareAutoLinks(html: string): string {
  // removes <a href="https://...">https://...</a> where anchor text == href
  return html.replace(
    /<a\s+[^>]*href=(["'])(https?:\/\/[^"']+)\1[^>]*>\2<\/a>/gi,
    '$2'
  );
}

  convert() {
    const src = (this.md() || '').trim();
    if (!src) {
      this.htmlOut.set('');
      this.renderHtml.set('');
      return;
    }

    this.isBusy.set(true);
    this.lastError.set('');

    try {
      // marked global options
      marked.setOptions({ gfm: true, breaks: this.breaks() } as any);

      // marked extensions toggles (simple approach)
      // Tables/taskLists/autolinks are handled in GFM by marked; we can “disable”
      // by crude stripping rules. Instead: keep it enabled and just expose toggles
      // as UX hints; tables/tasks are standard markdown and safe to leave on.
      // We'll approximate toggles by preprocessing:
    let fragment = marked.parse(src) as string;

if (!this.autoLinks()) {
  fragment = this.stripBareAutoLinks(fragment);
}

const safeFrag = this.sanitize()
  ? DOMPurify.sanitize(fragment, { USE_PROFILES: { html: true } })
  : fragment;


      const out = this.mode() === 'doc'
        ? this.wrapDoc(safeFrag)
        : safeFrag;

      this.htmlOut.set(out);
      // Render pane should render fragment only (not full doc)
      this.renderHtml.set(safeFrag);
    } catch {
      this.lastError.set('Conversion failed. Check your Markdown and try again.');
    } finally {
      this.isBusy.set(false);
    }
  }

  async copyHtml() {
    const text = this.htmlOut();
    if (!text) return;
    try { await navigator.clipboard.writeText(text); } catch {}
  }

  downloadHtml() {
    const text = this.htmlOut();
    if (!text) return;

    const blob = new Blob([text], { type: 'text/html;charset=utf-8' });
    const name = (this.outputName() || 'markdown-export').trim() || 'markdown-export';
    this.saveBlob(blob, `${this.safeName(name)}.html`);
  }

  private wrapDoc(bodyHtml: string): string {
    // simple clean doc CSS; keeps your “pro” look in exported HTML
    const css = `
      body{ font-family: system-ui,-apple-system,Segoe UI,Roboto,Arial; margin:0; padding:24px; color:#111; }
      h1,h2,h3{ margin: 16px 0 8px; }
      p,li{ line-height: 1.6; }
      code{ background:#f3f4f6; padding:2px 6px; border-radius:8px; }
      pre{ background:#0b1220; color:#e5e7eb; padding:14px; border-radius:12px; overflow:auto; }
      table{ border-collapse: collapse; width:100%; margin: 12px 0; }
      th,td{ border:1px solid #e5e7eb; padding:8px; text-align:left; }
      blockquote{ border-left: 4px solid #7c3aed; padding-left: 12px; color:#4b5563; margin: 10px 0; }
      a{ color:#2563eb; }
    `;

    return `<!doctype html>
<html>
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>Markdown Export</title>
<style>${css}</style>
</head>
<body>
${bodyHtml}
</body>
</html>`;
  }

  private saveBlob(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  private stripExt(name: string) {
    return name.replace(/\.[^.]+$/, '');
  }

  private safeName(name: string) {
    return name
      .replace(/[\/\\?%*:|"<>]/g, '-')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120);
  }
}
