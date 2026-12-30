// =========================================================
// FILE: src/app/pages/dev-tools/sitemap-generator/sitemap-generator.page.ts
// (FULL REPLACE)
// =========================================================

import { CommonModule } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';

type ChangeFreq =
  | 'always'
  | 'hourly'
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'yearly'
  | 'never';

type UrlRow = {
  loc: string;
  lastmod?: string; // YYYY-MM-DD
  changefreq?: ChangeFreq;
  priority?: number; // 0.0 - 1.0
  enabled: boolean;
};

function pad2(n: number) {
  return String(n).padStart(2, '0');
}

function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function safeUrl(url: string): string {
  try {
    // allow either absolute or relative; we normalize later
    return url.trim();
  } catch {
    return url.trim();
  }
}

function escapeXml(s: string): string {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function clamp01(n: number): number {
  if (Number.isNaN(n)) return 0.5;
  return Math.max(0, Math.min(1, n));
}

function normalizeBaseUrl(u: string): string {
  let x = (u || '').trim();
  if (!x) return '';
  if (!/^https?:\/\//i.test(x)) x = 'https://' + x;
  // remove trailing slash
  x = x.replace(/\/+$/, '');
  return x;
}

function normalizePath(p: string): string {
  let x = (p || '').trim();
  if (!x) return '/';
  // ensure starts with /
  if (!x.startsWith('/')) x = '/' + x;
  // collapse multiple slashes
  x = x.replace(/\/{2,}/g, '/');
  return x;
}

function joinUrl(base: string, pathOrUrl: string): string {
  const raw = (pathOrUrl || '').trim();
  if (!raw) return base + '/';
  if (/^https?:\/\//i.test(raw)) {
    // If user pasted full URL, keep it (but normalize slash)
    return raw.replace(/\/{2,}/g, '/').replace(':/', '://');
  }
  const p = normalizePath(raw);
  return base + p;
}

function downloadText(filename: string, content: string, mime = 'application/xml;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}

@Component({
  standalone: true,
  selector: 'app-sitemap-generator-page',
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './sitemap-generator.page.html',
  styleUrl: './sitemap-generator.page.scss',
})
export class SitemapGeneratorPage {
  // ---------- Brand / SEO ----------
  brand = 'SmartUtilitiesAI';

  // ---------- Inputs ----------
  baseUrl = signal<string>('https://www.smartutilitiesai.com');
  includeWww = signal<boolean>(true);
  includeNonWww = signal<boolean>(false);

  // optional: add default paths quickly
  quickAddText = signal<string>('/\n/tools\n/tools/qr\n/tools/calculators\n/dev-tools');

  defaultLastmod = signal<string>(todayISO());
  defaultChangefreq = signal<ChangeFreq>('weekly');
  defaultPriority = signal<number>(0.8);

  // advanced
  maxUrls = 5000; // keep sane for client-side tool
  keepTrailingSlash = signal<boolean>(false);

  // paste/import list
  importText = signal<string>('');
  importMode = signal<'paths' | 'fullUrls'>('paths');

  // ---------- Working rows ----------
  rows = signal<UrlRow[]>([
    { loc: '/', lastmod: todayISO(), changefreq: 'weekly', priority: 1.0, enabled: true },
    { loc: '/tools', lastmod: todayISO(), changefreq: 'weekly', priority: 0.9, enabled: true },
    { loc: '/tools/qr', lastmod: todayISO(), changefreq: 'weekly', priority: 0.85, enabled: true },
    { loc: '/tools/calculators', lastmod: todayISO(), changefreq: 'weekly', priority: 0.85, enabled: true },
    { loc: '/dev-tools', lastmod: todayISO(), changefreq: 'monthly', priority: 0.7, enabled: true },
  ]);

  // ---------- Computed outputs ----------
  baseNormalized = computed(() => normalizeBaseUrl(this.baseUrl()));
  altHostnames = computed(() => {
    const base = this.baseNormalized();
    if (!base) return [];
    const hasWww = /\/\/www\./i.test(base);
    const noWww = base.replace(/\/\/www\./i, '//');
    const www = hasWww ? base : base.replace(/\/\//, '//www.');
    const list: string[] = [];

    // include base always
    list.push(base);

    // optionally include alternate hostnames (some users want both in sitemap)
    if (this.includeWww() && !list.includes(www)) list.push(www);
    if (this.includeNonWww() && !list.includes(noWww)) list.push(noWww);

    // unique
    return Array.from(new Set(list));
  });

  enabledRows = computed(() => this.rows().filter(r => r.enabled && r.loc.trim()));

  warnings = computed(() => {
    const w: string[] = [];
    const base = this.baseNormalized();
    if (!base) w.push('Enter a valid Base URL (example: https://www.smartutilitiesai.com).');
    if (base && !/^https:\/\//i.test(base)) w.push('Tip: Use HTTPS for best SEO (https://...).');

    const count = this.enabledRows().length;
    if (count === 0) w.push('Add at least 1 URL path to generate a sitemap.');
    if (count > this.maxUrls) w.push(`Too many URLs (${count}). Keep it under ${this.maxUrls} for this generator.`);

    // check duplicates (by normalized loc)
    const seen = new Set<string>();
    const dups: string[] = [];
    for (const r of this.enabledRows()) {
      const key = r.loc.trim().toLowerCase();
      if (seen.has(key)) dups.push(r.loc);
      seen.add(key);
    }
    if (dups.length) w.push(`Duplicate paths found: ${Array.from(new Set(dups)).slice(0, 5).join(', ')}${dups.length > 5 ? '…' : ''}`);

    return w;
  });

  sitemapXml = computed(() => {
    const hosts = this.altHostnames();
    const rows = this.enabledRows().slice(0, this.maxUrls);

    if (!hosts.length || !rows.length) return '';

    const keepSlash = this.keepTrailingSlash();

    const urls: string[] = [];
    for (const host of hosts) {
      for (const r of rows) {
        let loc = joinUrl(host, safeUrl(r.loc));
        if (!keepSlash) loc = loc.replace(/\/+$/, ''); // remove trailing slash
        if (loc === host) loc = host + '/'; // root should end with /
        urls.push(
          [
            '  <url>',
            `    <loc>${escapeXml(loc)}</loc>`,
            r.lastmod ? `    <lastmod>${escapeXml(r.lastmod)}</lastmod>` : '',
            r.changefreq ? `    <changefreq>${escapeXml(r.changefreq)}</changefreq>` : '',
            typeof r.priority === 'number' ? `    <priority>${clamp01(r.priority).toFixed(1)}</priority>` : '',
            '  </url>',
          ]
            .filter(Boolean)
            .join('\n')
        );
      }
    }

    return [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...urls,
      '</urlset>',
      '',
    ].join('\n');
  });

  robotsTxt = computed(() => {
    const base = this.baseNormalized();
    if (!base) return '';
    // sitemap URL should match the public path you will host it at
    const sitemapUrl = `${base}/sitemap.xml`;
    return [
      'User-agent: *',
      'Allow: /',
      '',
      `Sitemap: ${sitemapUrl}`,
      '',
      '# Tip: If you want to block pages like /admin, add:',
      '# Disallow: /admin',
      '',
    ].join('\n');
  });

  // ---------- Actions ----------
  addRow() {
    const next: UrlRow = {
      loc: '/new-page',
      lastmod: this.defaultLastmod(),
      changefreq: this.defaultChangefreq(),
      priority: clamp01(this.defaultPriority()),
      enabled: true,
    };
    this.rows.set([next, ...this.rows()]);
  }

  removeRow(i: number) {
    const copy = [...this.rows()];
    copy.splice(i, 1);
    this.rows.set(copy);
  }

  toggleAll(on: boolean) {
    this.rows.set(this.rows().map(r => ({ ...r, enabled: on })));
  }

  applyDefaultsToAll() {
    const lm = this.defaultLastmod();
    const cf = this.defaultChangefreq();
    const pr = clamp01(this.defaultPriority());
    this.rows.set(
      this.rows().map(r => ({
        ...r,
        lastmod: lm,
        changefreq: cf,
        priority: pr,
      }))
    );
  }

  quickAdd() {
    const lines = (this.quickAddText() || '')
      .split('\n')
      .map(x => x.trim())
      .filter(Boolean);

    if (!lines.length) return;

    const existing = new Set(this.rows().map(r => r.loc.trim().toLowerCase()));
    const toAdd: UrlRow[] = [];

    for (const p of lines) {
      const key = p.toLowerCase();
      if (existing.has(key)) continue;
      toAdd.push({
        loc: p.startsWith('http') ? p : normalizePath(p),
        lastmod: this.defaultLastmod(),
        changefreq: this.defaultChangefreq(),
        priority: clamp01(this.defaultPriority()),
        enabled: true,
      });
      existing.add(key);
      if (toAdd.length + this.rows().length >= this.maxUrls) break;
    }

    if (toAdd.length) this.rows.set([...toAdd, ...this.rows()]);
  }

  importFromText() {
    const txt = (this.importText() || '').trim();
    if (!txt) return;

    const lines = txt
      .split('\n')
      .map(x => x.trim())
      .filter(Boolean)
      .slice(0, this.maxUrls);

    const existing = new Set(this.rows().map(r => r.loc.trim().toLowerCase()));
    const add: UrlRow[] = [];

    const mode = this.importMode();
    for (const line of lines) {
      const value = mode === 'fullUrls' ? line : normalizePath(line);
      const key = value.toLowerCase();
      if (existing.has(key)) continue;

      add.push({
        loc: value,
        lastmod: this.defaultLastmod(),
        changefreq: this.defaultChangefreq(),
        priority: clamp01(this.defaultPriority()),
        enabled: true,
      });
      existing.add(key);
    }

    if (add.length) this.rows.set([...add, ...this.rows()]);
  }

  downloadSitemap() {
    const xml = this.sitemapXml();
    if (!xml) return;
    downloadText('sitemap.xml', xml, 'application/xml;charset=utf-8');
  }

  downloadRobots() {
    const txt = this.robotsTxt();
    if (!txt) return;
    downloadText('robots.txt', txt, 'text/plain;charset=utf-8');
  }

  copyToClipboard(text: string) {
    if (!text) return;
    navigator.clipboard?.writeText(text);
  }

  // Helpful on-page guidance text for SEO (AdSense friendly)
  seoTips = [
    'Host your sitemap at https://www.smartutilitiesai.com/sitemap.xml (root).',
    'Submit it in Google Search Console: Indexing → Sitemaps.',
    'Keep URLs clean: avoid query params (?ref=) in sitemaps.',
    'Use canonical tags on pages to prevent duplicates.',
    'For tools, add FAQ and clear “runs locally / no uploads” privacy note.',
    'Don’t block important pages in robots.txt.',
  ];
  // --- Row update helpers (template-safe) ---
setRowEnabled(i: number, checked: boolean) {
  const copy = [...this.rows()];
  if (!copy[i]) return;
  copy[i] = { ...copy[i], enabled: checked };
  this.rows.set(copy);
}

setRowLoc(i: number, value: string) {
  const copy = [...this.rows()];
  if (!copy[i]) return;
  copy[i] = { ...copy[i], loc: value };
  this.rows.set(copy);
}

setRowLastmod(i: number, value: string) {
  const copy = [...this.rows()];
  if (!copy[i]) return;
  copy[i] = { ...copy[i], lastmod: value };
  this.rows.set(copy);
}

setRowChangefreq(i: number, value: ChangeFreq | '') {
  const copy = [...this.rows()];
  if (!copy[i]) return;
  copy[i] = { ...copy[i], changefreq: (value || undefined) as any };
  this.rows.set(copy);
}

setRowPriority(i: number, raw: string) {
  const copy = [...this.rows()];
  if (!copy[i]) return;

  if (raw === '' || raw == null) {
    copy[i] = { ...copy[i], priority: undefined };
  } else {
    const n = Number(raw);
    copy[i] = { ...copy[i], priority: Number.isFinite(n) ? n : undefined };
  }
  this.rows.set(copy);
}
// ---------- CSV Import ----------
csvFileName = signal<string>('');

onCsvPicked(ev: Event) {
  const input = ev.target as HTMLInputElement;
  const file = input?.files?.[0];
  if (!file) return;

  this.csvFileName.set(file.name);

  const reader = new FileReader();
  reader.onload = () => {
    const text = String(reader.result || '');
    this.importFromCsvText(text);
    // reset input so user can re-pick same file
    input.value = '';
  };
  reader.readAsText(file);
}

private importFromCsvText(text: string) {
  const raw = (text || '').trim();
  if (!raw) return;

  // detect delimiter: comma / semicolon / tab
  const firstLine = raw.split(/\r?\n/)[0] || '';
  const delim =
    firstLine.includes('\t') ? '\t' :
    firstLine.includes(';') ? ';' : ',';

  const rows = this.parseCsv(raw, delim).filter(r => r.some(c => String(c || '').trim() !== ''));
  if (!rows.length) return;

  // header detection (auto)
  const head = rows[0].map(x => String(x || '').trim().toLowerCase());
  const hasHeader =
    head.includes('loc') || head.includes('url') || head.includes('path') ||
    head.includes('lastmod') || head.includes('changefreq') || head.includes('priority') || head.includes('enabled');

  const startIndex = hasHeader ? 1 : 0;

  const col = (name: string) => head.indexOf(name);

  const idxLoc = hasHeader ? (col('loc') >= 0 ? col('loc') : col('url') >= 0 ? col('url') : col('path')) : 0;
  const idxLastmod = hasHeader ? col('lastmod') : -1;
  const idxFreq = hasHeader ? (col('changefreq') >= 0 ? col('changefreq') : col('freq')) : -1;
  const idxPri = hasHeader ? (col('priority') >= 0 ? col('priority') : col('pri')) : -1;
  const idxEnabled = hasHeader ? col('enabled') : -1;

  const existing = new Set(this.rows().map(r => r.loc.trim().toLowerCase()));
  const add: UrlRow[] = [];

  for (let i = startIndex; i < rows.length; i++) {
    const r = rows[i];

    const locRaw = String(r[idxLoc] ?? '').trim();
    if (!locRaw) continue;

    const loc = locRaw.startsWith('http') ? locRaw : (locRaw.startsWith('/') ? locRaw : '/' + locRaw);
    const key = loc.toLowerCase();
    if (existing.has(key)) continue;

    const lastmod = idxLastmod >= 0 ? String(r[idxLastmod] ?? '').trim() : '';
    const changefreq = idxFreq >= 0 ? String(r[idxFreq] ?? '').trim() as any : '';
    const priRaw = idxPri >= 0 ? String(r[idxPri] ?? '').trim() : '';
    const enabledRaw = idxEnabled >= 0 ? String(r[idxEnabled] ?? '').trim().toLowerCase() : '';

    const priority = priRaw === '' ? clamp01(this.defaultPriority()) : clamp01(Number(priRaw));
    const enabled =
      enabledRaw === '' ? true :
      (enabledRaw === '1' || enabledRaw === 'true' || enabledRaw === 'yes' || enabledRaw === 'y');

    add.push({
      loc,
      lastmod: lastmod || this.defaultLastmod(),
      changefreq: (changefreq || this.defaultChangefreq()) as any,
      priority,
      enabled,
    });

    existing.add(key);
    if (add.length + this.rows().length >= this.maxUrls) break;
  }

  if (add.length) this.rows.set([...add, ...this.rows()]);
}

private parseCsv(text: string, delim: string): string[][] {
  const out: string[][] = [];
  let row: string[] = [];
  let cur = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (ch === '"') {
      // handle escaped quotes ""
      if (inQuotes && text[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (!inQuotes && (ch === '\n' || ch === '\r')) {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cur);
      out.push(row);
      row = [];
      cur = '';
      continue;
    }

    if (!inQuotes && ch === delim) {
      row.push(cur);
      cur = '';
      continue;
    }

    cur += ch;
  }

  row.push(cur);
  out.push(row);
  return out;
}
downloadCsvTemplate() {
  const template =
`loc,lastmod,changefreq,priority,enabled
/,${todayISO()},weekly,1.0,true
/tools,${todayISO()},weekly,0.9,true
/tools/qr,${todayISO()},weekly,0.85,true
/tools/calculators,${todayISO()},weekly,0.85,true
/dev-tools,${todayISO()},monthly,0.7,true
`;

  downloadText('sitemap-template.csv', template, 'text/csv;charset=utf-8');
}
copyCsvTemplateToClipboard() {
  const sample =
`loc,lastmod,changefreq,priority,enabled
/,${todayISO()},weekly,1.0,true
/tools,${todayISO()},weekly,0.9,true
/tools/qr,${todayISO()},weekly,0.85,true
`;
  this.copyToClipboard(sample);
}

}
