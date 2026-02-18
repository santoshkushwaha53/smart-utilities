/* =========================================================
   FILE: src/app/pages/tools/office-tools/file-renaming/file-renaming.page.ts
   (FULL REPLACE)
   ========================================================= */

import { CommonModule } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';

import JSZip from 'jszip';

type Mode = 'pattern' | 'replace';

type Row = {
  id: string;
  idx: number;
  file: File;
  origName: string;
  origBase: string;
  origExt: string; // without dot
  newName: string;
  problem: string;
  manual: boolean;
};

@Component({
  standalone: true,
  selector: 'app-file-renaming-page',
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './file-renaming.page.html',
  styleUrl: './file-renaming.page.scss',
})
export class FileRenamingPage {
  privacyLine = 'Privacy-first: runs locally in your browser — no uploads.';
  adsenseSafeNote = 'No files are uploaded to any server. Everything stays on your device.';
// Limits
MAX_FILES = 100;

// Uniqueness
autoUnique = signal<boolean>(true);
uniqueOnlyOnConflict = signal<boolean>(true);
uniqueDateMode = signal<'YYYYMMDD_HHMMSS' | 'YYYYMMDD_HHMMSSmmm'>('YYYYMMDD_HHMMSS');
uniquePad = signal<number>(3);

  q = '';

  files = signal<Row[]>([]);
  lastError = signal<string>('');
  isDragging = signal<boolean>(false);
  isBusy = signal<boolean>(false);

  // Rules
  mode = signal<Mode>('pattern');

  // pattern
template = signal<string>('file-{date}_{time}-{n}-{name}');

  startAt = signal<number>(1);
  pad = signal<number>(3);

  // replace
  findText = signal<string>('');
  replaceText = signal<string>('');
  useRegex = signal<boolean>(false);
  caseSensitive = signal<boolean>(false);

  // polish
  keepExt = signal<boolean>(true);
  trim = signal<boolean>(true);
  collapseSpaces = signal<boolean>(true);
  slugify = signal<boolean>(true);
  caseMode = signal<'none'|'lower'|'upper'|'title'>('none');

  // Derived
  filtered = computed(() => {
    const qq = (this.q || '').toLowerCase().trim();
    const all = this.files();
    if (!qq) return all;
    return all.filter(r =>
      r.origName.toLowerCase().includes(qq) ||
      (r.newName || '').toLowerCase().includes(qq)
    );
  });

  duplicateCount = computed(() => this.getDuplicates().length);
  invalidCount = computed(() => this.files().filter(r => !!r.problem).length);
  readyCount = computed(() => this.files().filter(r => !r.problem).length);

  canDownload = computed(() => this.files().length > 0 && this.invalidCount() === 0 && !this.isBusy());

  // --- Drag drop
  onDrop(ev: DragEvent) {
    ev.preventDefault();
    this.isDragging.set(false);
    const list = Array.from(ev.dataTransfer?.files || []);
    if (!list.length) return;
    this.addFiles(list);
  }
  onDragOver(ev: DragEvent) { ev.preventDefault(); this.isDragging.set(true); }
  onDragLeave(ev: DragEvent) { ev.preventDefault(); this.isDragging.set(false); }

  onPickFiles(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const list = Array.from(input.files || []);
    input.value = '';
    if (!list.length) return;
    this.addFiles(list);
  }

  reset() {
    this.lastError.set('');
    this.files.set([]);
    this.q = '';
  }

  remove(id: string) {
    this.files.set(this.files().filter(r => r.id !== id));
    this.applyRules();
  }

  onManualRename(id: string, name: string) {
    const rows = this.files().map(r => {
      if (r.id !== id) return r;
      return { ...r, newName: name, manual: true };
    });
    this.files.set(this.validate(rows));
  }

  private addFiles(list: File[]) {
  this.lastError.set('');

  const existing = this.files();
  if (existing.length >= this.MAX_FILES) {
    this.lastError.set(`Limit: maximum ${this.MAX_FILES} files at a time.`);
    return;
  }

  // trim to remaining slots
  const remaining = this.MAX_FILES - existing.length;
  const incoming = list.slice(0, remaining);

  if (incoming.length < list.length) {
    this.lastError.set(`Only the first ${remaining} files were added (limit ${this.MAX_FILES}).`);
  }

  const startIdx = existing.length;

  const rows: Row[] = incoming.map((f, i) => {
    const { base, ext } = this.splitName(f.name);
    return {
      id: this.uid(),
      idx: startIdx + i,
      file: f,
      origName: f.name,
      origBase: base,
      origExt: ext,
      newName: f.name,
      problem: '',
      manual: false,
    };
  });

  const merged = [...existing, ...rows];
  this.files.set(merged);
  this.applyRules();
}


  applyRules() {
    const rows = this.files();
    if (!rows.length) return;

    const now = new Date();
    const date = this.formatDate(now);
    const time = this.formatTime(now);

    const updated = rows.map((r, i) => {
      // Respect manual edits: only re-apply rules if not manual OR if user is searching (still keep manual)
      if (r.manual) return r;

      const extWithDot = r.origExt ? `.${r.origExt}` : '';
      const n = this.padNum(this.startAt() + i, this.pad());

      let baseName = r.origBase;

      let newBase = baseName;

      if (this.mode() === 'replace') {
        newBase = this.applyFindReplace(baseName);
      } else {
        const tpl = this.template() || '{name}';
        newBase = tpl
          .replaceAll('{n}', n)
          .replaceAll('{orig}', r.origName)
          .replaceAll('{name}', r.origBase)
          .replaceAll('{ext}', r.origExt)
          .replaceAll('{date}', date)
          .replaceAll('{time}', time);
      }

      newBase = this.polish(newBase);

    let finalName = this.keepExt()
  ? this.ensureExt(newBase, extWithDot)
  : newBase;

// --- Auto-unique (quality) ---
if (this.autoUnique()) {
  const stamp = this.uniqueStamp(now);

  // If "only on conflict" is true, we’ll add suffix only when duplicate happens.
  // We can't know duplicates until we build the whole list, so we’ll do a second pass below.
  // For now, keep finalName as-is.
}

return { ...r, newName: finalName, manual: false };

    });

    this.files.set(this.validate(updated));
    // After updated is built:
let out = updated;

// Second pass to resolve duplicates if autoUnique is enabled
if (this.autoUnique()) {
  const stamp = this.uniqueStamp(now);

  // count occurrences
  const counts = new Map<string, number>();
  for (const r of out) {
    const k = (r.newName || '').trim();
    counts.set(k, (counts.get(k) || 0) + 1);
  }

  // apply suffix
  const seen = new Map<string, number>();
  out = out.map(r => {
    if (r.manual) return r; // respect manual names

    const name = (r.newName || '').trim();
    const isDup = (counts.get(name) || 0) > 1;

    if (this.uniqueOnlyOnConflict() && !isDup) return r;

    // increment per base collision group
    const n = (seen.get(name) || 0) + 1;
    seen.set(name, n);

    // split base/ext for suffixing
    const { base, ext } = this.splitName(name);
    const extWithDot = ext ? `.${ext}` : '';
    const withSuffix = this.addUniqueSuffix(base, stamp, n) + extWithDot;

    return { ...r, newName: withSuffix };
  });
}

this.files.set(this.validate(out));

  }

  // --- Downloads
  async downloadZip() {
    if (!this.canDownload()) return;
    this.isBusy.set(true);
    this.lastError.set('');

    try {
      const zip = new JSZip();
      const rows = this.files();

      for (const r of rows) {
        zip.file(r.newName, r.file); // JSZip accepts Blob/File
      }

      const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
      this.saveBlob(blob, `renamed-files-${this.formatDate(new Date())}.zip`);
    } catch {
      this.lastError.set('ZIP generation failed. Try fewer files or smaller files.');
    } finally {
      this.isBusy.set(false);
    }
  }
private uniqueStamp(now: Date) {
  const y = now.getFullYear();
  const mo = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  const ms = String(now.getMilliseconds()).padStart(3, '0');

  const base = `${y}${mo}${d}_${hh}${mm}${ss}`;
  return this.uniqueDateMode() === 'YYYYMMDD_HHMMSSmmm' ? `${base}${ms}` : base;
}

private addUniqueSuffix(base: string, stamp: string, counter: number) {
  const c = this.padNum(counter, this.uniquePad());
  return `${base}-${stamp}-${c}`;
}

  exportMapCsv() {
    const rows = this.files();
    if (!rows.length) return;

    const lines = [
      'index,original,new',
      ...rows.map(r => `${r.idx + 1},"${this.csvEsc(r.origName)}","${this.csvEsc(r.newName)}"`)
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    this.saveBlob(blob, 'rename-map.csv');
  }

  exportPlanJson() {
    const plan = {
      tool: 'file-renaming',
      createdAt: new Date().toISOString(),
      rules: {
        mode: this.mode(),
        template: this.template(),
        startAt: this.startAt(),
        pad: this.pad(),
        findText: this.findText(),
        replaceText: this.replaceText(),
        useRegex: this.useRegex(),
        caseSensitive: this.caseSensitive(),
        keepExt: this.keepExt(),
        trim: this.trim(),
        collapseSpaces: this.collapseSpaces(),
        slugify: this.slugify(),
        caseMode: this.caseMode(),
      },
      mapping: this.files().map(r => ({ original: r.origName, renamed: r.newName })),
    };

    const text = JSON.stringify(plan, null, 2);
    // copy to clipboard
    navigator.clipboard?.writeText(text).catch(() => {});
    // also download as file for sharing
    const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
    this.saveBlob(blob, 'rename-plan.json');
  }

  // --- Validation
  private validate(rows: Row[]): Row[] {
    const badChars = /[\/\\?%*:|"<>]/g;

    // compute duplicates
    const nameCounts = new Map<string, number>();
    for (const r of rows) {
      const key = (r.newName || '').trim();
      nameCounts.set(key, (nameCounts.get(key) || 0) + 1);
    }

    return rows.map(r => {
      const n = (r.newName || '').trim();

      let problem = '';
      if (!n) problem = 'Name is empty';
      else if (n.length > 180) problem = 'Name too long';
      else if (badChars.test(n)) problem = 'Contains invalid filename characters';
      else if (n === '.' || n === '..') problem = 'Invalid name';
      else if ((nameCounts.get(n) || 0) > 1) problem = 'Duplicate name';

      // reset regex lastIndex behavior safety
      badChars.lastIndex = 0;

      return { ...r, newName: n, problem };
    });
  }

  private getDuplicates() {
    const rows = this.files();
    const map = new Map<string, Row[]>();
    for (const r of rows) {
      const k = (r.newName || '').trim();
      if (!k) continue;
      map.set(k, [...(map.get(k) || []), r]);
    }
    return Array.from(map.entries()).filter(([, arr]) => arr.length > 1);
  }

  // --- Helpers
  private applyFindReplace(name: string) {
    const find = this.findText() || '';
    const rep = this.replaceText() || '';
    if (!find) return name;

    if (this.useRegex()) {
      try {
        const flags = this.caseSensitive() ? 'g' : 'gi';
        const re = new RegExp(find, flags);
        return name.replace(re, rep);
      } catch {
        // invalid regex
        this.lastError.set('Invalid regex pattern in Find. Fix it or disable regex.');
        return name;
      }
    }

    if (this.caseSensitive()) {
      return name.split(find).join(rep);
    }

    // case-insensitive replace without regex
    const re = new RegExp(this.escapeRegExp(find), 'gi');
    return name.replace(re, rep);
  }

  private polish(s: string) {
    let out = s;

    if (this.trim()) out = out.trim();
    if (this.collapseSpaces()) out = out.replace(/\s+/g, ' ');

    // remove trailing dots/spaces (windows-safe)
    out = out.replace(/[.\s]+$/g, '');

    // case conversion (for base)
    if (this.caseMode() === 'lower') out = out.toLowerCase();
    else if (this.caseMode() === 'upper') out = out.toUpperCase();
    else if (this.caseMode() === 'title') out = out.replace(/\w\S*/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());

    if (this.slugify()) {
      out = out
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '') // remove diacritics
        .replace(/[\/\\?%*:|"<>]/g, '-') // illegal chars
        .replace(/[^a-zA-Z0-9._ -]/g, '-') // keep safe set
        .replace(/\s+/g, '-') // spaces to hyphen
        .replace(/-+/g, '-') // collapse
        .replace(/^[.-]+/g, '') // trim leading
        .replace(/[.-]+$/g, ''); // trim trailing
    }

    return out;
  }

  private ensureExt(base: string, extWithDot: string) {
    if (!extWithDot) return base;
    // if template already included extension, keep it
    if (base.toLowerCase().endsWith(extWithDot.toLowerCase())) return base;
    return base + extWithDot;
  }

  private splitName(full: string) {
    const idx = full.lastIndexOf('.');
    if (idx <= 0) return { base: full, ext: '' };
    return { base: full.slice(0, idx), ext: full.slice(idx + 1) };
  }

  private padNum(n: number, width: number) {
    const s = String(Math.max(0, Math.floor(n)));
    return s.length >= width ? s : '0'.repeat(width - s.length) + s;
  }

  private formatDate(d: Date) {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  private formatTime(d: Date) {
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    const ss = String(d.getSeconds()).padStart(2, '0');
    return `${hh}${mm}${ss}`;
  }

  private uid() {
    return Math.random().toString(16).slice(2) + Date.now().toString(16);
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

  private csvEsc(s: string) {
    return String(s || '').replace(/"/g, '""');
  }

  private escapeRegExp(s: string) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
}
