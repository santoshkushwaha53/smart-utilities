import { CommonModule } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import { RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import JSZip from 'jszip';
import { jsPDF } from 'jspdf';

// ─── Types ────────────────────────────────────────────────
type ItemState = 'queued' | 'processing' | 'done' | 'error';

interface PptItem {
  id: string; file: File; name: string; originalBytes: number;
  state: ItemState; error?: string; progress?: number; statusText?: string;
  slideCount?: number; outBlob?: Blob; outUrl?: string; outName?: string; outBytes?: number;
}

type FillDef =
  | { kind: 'solid'; color: string }
  | { kind: 'gradient'; stops: { color: string; pos: number }[]; angle: number }
  | { kind: 'picture'; rId: string }
  | { kind: 'none' };

interface StrokeDef { color: string; width: number; }

interface TextRun {
  text: string; fontSize?: number; bold?: boolean; italic?: boolean;
  underline?: boolean; color?: string; strikethrough?: boolean;
}

interface TextPara {
  runs: TextRun[]; align?: string;
  spaceBefore?: number; spaceAfter?: number;
  indent?: number; bullet?: boolean;
}

interface TextBody {
  paras: TextPara[];
  anchor?: string; // t, ctr, b
  bodyPr?: { lIns?: number; rIns?: number; tIns?: number; bIns?: number };
}

interface ShapeEl {
  kind: 'shape'; x: number; y: number; cx: number; cy: number;
  rot?: number; flipH?: boolean; flipV?: boolean;
  geom: string; // rect | ellipse | roundRect | line | etc.
  fill: FillDef; stroke?: StrokeDef;
  txBody?: TextBody; isPlaceholder?: boolean; phType?: string;
}

interface PicEl {
  kind: 'pic'; x: number; y: number; cx: number; cy: number;
  rot?: number; rId: string;
}

interface TableEl {
  kind: 'table'; x: number; y: number; cx: number; cy: number;
  rows: TableRow[];
}

interface TableRow {
  h: number;
  cells: { text: string; fill?: string; color?: string; bold?: boolean; fontSize?: number; span?: number }[];
}

interface ConnectorEl {
  kind: 'connector'; x1: number; y1: number; x2: number; y2: number;
  stroke?: StrokeDef;
}

type SlideEl = ShapeEl | PicEl | TableEl | ConnectorEl;

interface ParsedSlide {
  elements: SlideEl[]; bg: FillDef;
  widthEmu: number; heightEmu: number; bgImageRId?: string;
}

// ─── Helpers ──────────────────────────────────────────────
const uid = () => Math.random().toString(16).slice(2) + Date.now().toString(16);
const EMU_PER_PT = 12700;

function hexToRgba(hex: string, alpha = 1): string { // eslint-disable-line @typescript-eslint/no-unused-vars
  const h = hex.replace('#', '');
  if (h.length === 6 || h.length === 8) {
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    const a = h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : alpha;
    return `rgba(${r},${g},${b},${(a * alpha).toFixed(3)})`;
  }
  return '#' + h;
}


// ─── Component ────────────────────────────────────────────
@Component({
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: './ppt-to-pdf.page.html',
  styleUrls: ['./ppt-to-pdf.page.scss'],
})
export class PptToPdfPage {
  items = signal<PptItem[]>([]);
  busy = signal(false);
  progress = signal(0);

  renderWidthPx = signal(1280);
  renderScale = signal(2);
  jpegQuality = signal(0.93);

  processModalOpen = signal(false);
  processDone = signal(false);
  progressPct = signal(0);
  modalStatusText = signal('');

  doneItems = computed(() => this.items().filter(x => x.state === 'done' && !!x.outBlob));
  doneCount = computed(() => this.doneItems().length);
  totalOriginalBytes = computed(() => this.items().reduce((a, b) => a + b.originalBytes, 0));

  // ── File picking ──────────────────────────────────────
  async onPickFiles(ev: Event) {
    const input = ev.target as HTMLInputElement;
    if (!input.files?.length) return;
    await this.addFiles(Array.from(input.files));
    input.value = '';
  }
  async onDrop(ev: DragEvent) {
    ev.preventDefault();
    await this.addFiles(Array.from(ev.dataTransfer?.files || []));
  }
  onDragOver(ev: DragEvent) { ev.preventDefault(); }

  async addFiles(files: File[]) {
    const next = files
      .filter(f => /\.(pptx?)$/i.test(f.name))
      .map(f => ({ id: uid(), file: f, name: f.name, originalBytes: f.size, state: 'queued' as ItemState, progress: 0 }));
    this.items.set([...this.items(), ...next]);
  }

  removeItem(id: string) {
    const it = this.items().find(x => x.id === id);
    if (it?.outUrl) URL.revokeObjectURL(it.outUrl);
    this.items.set(this.items().filter(x => x.id !== id));
  }

  clearAll() {
    for (const it of this.items()) if (it.outUrl) URL.revokeObjectURL(it.outUrl);
    this.items.set([]);
    this.progress.set(0);
    this.processModalOpen.set(false);
    this.processDone.set(false);
    this.progressPct.set(0);
    this.modalStatusText.set('');
  }

  prettyBytes(n: number) {
    const units = ['B', 'KB', 'MB', 'GB'];
    let i = 0, v = n;
    while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
    return `${v.toFixed(i === 0 ? 0 : 2)} ${units[i]}`;
  }

  // ── Convert all ───────────────────────────────────────
  async convertAll() {
    if (!this.items().length) return;
    this.busy.set(true);
    this.processModalOpen.set(true);
    this.processDone.set(false);
    this.progressPct.set(0);
    this.modalStatusText.set('Starting…');

    this.items.set(this.items().map(x => ({
      ...x, state: 'queued' as ItemState, error: undefined,
      progress: 0, statusText: '', outBlob: undefined, outUrl: undefined, outBytes: undefined,
    })));

    const total = this.items().length;
    for (let i = 0; i < total; i++) {
      this.modalStatusText.set(`File ${i + 1} of ${total}…`);
      const next = await this.convertOne({ ...this.items()[i] });
      this.items.set(this.items().map(x => x.id === next.id ? next : x));
      this.progressPct.set(Math.round(((i + 1) / total) * 100));
    }

    this.busy.set(false);
    this.processDone.set(true);
    this.progressPct.set(100);
    this.modalStatusText.set('Done!');
  }

  async convertItem(id: string) {
    const it = this.items().find(x => x.id === id);
    if (!it) return;
    this.busy.set(true);
    this.processModalOpen.set(true);
    this.processDone.set(false);
    this.progressPct.set(0);
    this.modalStatusText.set('Converting…');
    this.patchItem(id, { state: 'queued', error: undefined, progress: 0, outBlob: undefined, outUrl: undefined });
    try {
      const next = await this.convertOne({ ...it });
      this.items.set(this.items().map(x => x.id === next.id ? next : x));
      this.progressPct.set(100);
    } finally {
      this.busy.set(false);
      this.processDone.set(true);
    }
  }

  downloadAndCloseModal() { this.closeProcessModal(); this.downloadAll(); }
  closeProcessModal() { this.processModalOpen.set(false); }

  async downloadOne(it: PptItem) {
    if (!it.outBlob || !it.outName) return;
    const url = it.outUrl || URL.createObjectURL(it.outBlob);
    const a = Object.assign(document.createElement('a'), { href: url, download: it.outName });
    document.body.appendChild(a); a.click(); a.remove();
    if (!it.outUrl) setTimeout(() => URL.revokeObjectURL(url), 1200);
  }

  async downloadAll() {
    const done = this.doneItems();
    if (!done.length) return;
    if (done.length === 1) { await this.downloadOne(done[0]); return; }
    const zip = new JSZip();
    for (const it of done) zip.file(it.outName!, it.outBlob!);
    const blob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: 'ppt-to-pdf.suai.zip' });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  // ═══════════════════════════════════════════════════════
  // Core conversion
  // ═══════════════════════════════════════════════════════
  private async convertOne(it: PptItem): Promise<PptItem> {
    if (it.outUrl) URL.revokeObjectURL(it.outUrl);
    this.patchModal(it.id, 4, 'Reading file…');
    try {
      const buf = await it.file.arrayBuffer();
      if (/\.ppt$/i.test(it.name)) {
        const blob = await this.oldPptFallback(it.name);
        return this.finishDone(it, blob);
      }
      const blob = await this.pptxToPdf(buf, it.id);
      return this.finishDone(it, blob);
    } catch (e: any) {
      return { ...it, state: 'error', error: e?.message || 'Conversion failed.', progress: 0, statusText: '' };
    }
  }

  private finishDone(it: PptItem, blob: Blob): PptItem {
    const outName = it.name.replace(/\.[^/.]+$/, '') + '.suai.pdf';
    const outUrl = URL.createObjectURL(blob);
    return { ...it, state: 'done', progress: 100, statusText: '', outBlob: blob, outUrl, outName, outBytes: blob.size };
  }

  // ═══════════════════════════════════════════════════════
  // PPTX → PDF  (canvas-based, preserves design)
  // ═══════════════════════════════════════════════════════
  private async pptxToPdf(buf: ArrayBuffer, itemId: string): Promise<Blob> {
    this.patchModal(itemId, 6, 'Unpacking…');
    const zip = await JSZip.loadAsync(buf);

    // presentation.xml → dimensions + slide list
    const presXml = await this.xml(zip, 'ppt/presentation.xml');
    const { widthEmu, heightEmu } = this.parsePresDims(presXml);

    const slideFiles = await this.getSlideFiles(zip, presXml);
    this.patchItem(itemId, { slideCount: slideFiles.length });
    this.patchModal(itemId, 10, `${slideFiles.length} slide(s) found`);

    // theme colors
    const themeColors = await this.readTheme(zip);

    // render dimensions
    const rW = this.renderWidthPx();
    const rH = Math.round(rW * (heightEmu / widthEmu));

    const pdf = new jsPDF({
      orientation: rW > rH ? 'landscape' : 'portrait',
      unit: 'px', format: [rW, rH], compress: true,
    });

    for (let i = 0; i < slideFiles.length; i++) {
      const pct = 10 + Math.round((i / slideFiles.length) * 84);
      this.patchModal(itemId, pct, `Rendering slide ${i + 1} / ${slideFiles.length}…`);

      const slideXml = await this.xml(zip, slideFiles[i]);
      const relsPath = slideFiles[i].replace(/slides\//, 'slides/_rels/').replace(/\.xml$/, '.xml.rels');
      const relsXml = await this.xmlMaybe(zip, relsPath);

      // Build rId → media data URL map
      const media = await this.buildMediaMap(zip, relsXml, slideFiles[i]);

      const slide = this.parseSlide(slideXml, relsXml, themeColors, widthEmu, heightEmu);
      const canvas = await this.renderSlide(slide, media, themeColors, rW, rH);

      const dataUrl = canvas.toDataURL('image/jpeg', this.jpegQuality());
      if (i > 0) pdf.addPage([rW, rH], rW > rH ? 'landscape' : 'portrait');
      pdf.addImage(dataUrl, 'JPEG', 0, 0, rW, rH);
    }

    this.patchModal(itemId, 97, 'Finalizing PDF…');
    return pdf.output('blob');
  }

  // ─── ZIP helpers ──────────────────────────────────────
  private async xml(zip: JSZip, path: string): Promise<Document> {
    const f = zip.file(path);
    if (!f) throw new Error(`Missing in PPTX: ${path}`);
    return new DOMParser().parseFromString(await f.async('text'), 'application/xml');
  }

  private async xmlMaybe(zip: JSZip, path: string): Promise<Document | null> {
    const f = zip.file(path);
    if (!f) return null;
    return new DOMParser().parseFromString(await f.async('text'), 'application/xml');
  }

  private parsePresDims(doc: Document) {
    const sz = doc.querySelector('sldSz');
    return {
      widthEmu: parseInt(sz?.getAttribute('cx') || '9144000'),
      heightEmu: parseInt(sz?.getAttribute('cy') || '6858000'),
    };
  }

  private async getSlideFiles(zip: JSZip, presXml: Document): Promise<string[]> {
    // Try to read rels to get ordered slide list
    try {
      const relsDoc = await this.xml(zip, 'ppt/_rels/presentation.xml.rels');
      const relMap: Record<string, string> = {};
      relsDoc.querySelectorAll('Relationship').forEach(r => {
        const type = r.getAttribute('Type') || '';
        if (type.includes('/slide') && !type.includes('Master') && !type.includes('Layout') && !type.includes('Notes')) {
          const rId = r.getAttribute('Id') || '';
          const target = (r.getAttribute('Target') || '').replace(/^\.\//, '');
          relMap[rId] = target.startsWith('ppt/') ? target : 'ppt/' + target;
        }
      });
      const ids: string[] = [];
      presXml.querySelectorAll('sldIdLst sldId').forEach(n => {
        const rId = n.getAttribute('r:id') ||
          n.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || '';
        if (relMap[rId]) ids.push(relMap[rId]);
      });
      if (ids.length) return ids;
    } catch {}

    // fallback: enumerate numerically
    return Object.keys(zip.files)
      .filter(f => /^ppt\/slides\/slide\d+\.xml$/.test(f))
      .sort((a, b) => parseInt(a.match(/\d+/)![0]) - parseInt(b.match(/\d+/)![0]));
  }

  // ─── Theme colors ────────────────────────────────────
  private async readTheme(zip: JSZip): Promise<Record<string, string>> {
    const defaults: Record<string, string> = {
      dk1: '000000', lt1: 'FFFFFF', dk2: '1F3864', lt2: 'E7E6E6',
      accent1: '4472C4', accent2: 'ED7D31', accent3: 'A9D18E',
      accent4: 'FFC000', accent5: '5B9BD5', accent6: '70AD47',
    };
    try {
      const f = zip.file('ppt/theme/theme1.xml');
      if (!f) return defaults;
      const doc = new DOMParser().parseFromString(await f.async('text'), 'application/xml');
      doc.querySelector('clrScheme')?.childNodes.forEach((n: any) => {
        if (n.nodeType !== 1) return;
        const name = n.localName as string;
        const srgb = n.querySelector('srgbClr');
        const sys = n.querySelector('sysClr');
        if (srgb) defaults[name] = srgb.getAttribute('val') || defaults[name];
        else if (sys) defaults[name] = sys.getAttribute('lastClr') || defaults[name];
      });
    } catch {}
    return defaults;
  }

  // ─── Media map ───────────────────────────────────────
  private async buildMediaMap(zip: JSZip, relsXml: Document | null, slidePath: string): Promise<Map<string, HTMLImageElement>> {
    const map = new Map<string, HTMLImageElement>();
    if (!relsXml) return map;

    const loaders: Promise<void>[] = [];
    relsXml.querySelectorAll('Relationship').forEach(r => {
      const type = r.getAttribute('Type') || '';
      if (!type.includes('image') && !type.includes('Image')) return;
      const rId = r.getAttribute('Id') || '';
      const target = r.getAttribute('Target') || '';

      // Resolve relative path from slide folder
      const base = slidePath.substring(0, slidePath.lastIndexOf('/'));
      const absPath = target.startsWith('/')
        ? target.slice(1)
        : (base + '/' + target).replace(/\/[^/]+\/\.\.\//g, '/').replace(/\/\.\//g, '/');

      const mediaFile = zip.file(absPath) ||
        zip.file('ppt/media/' + target.replace(/.*\//, '')) ||
        zip.file(target.replace(/^\//, ''));

      if (!mediaFile) return;

      loaders.push(
        mediaFile.async('base64').then(b64 => {
          const ext = (absPath.split('.').pop() || 'png').toLowerCase();
          const mimeMap: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml' };
          const mime = mimeMap[ext] || 'image/png';
          const src = `data:${mime};base64,${b64}`;
          return new Promise<void>(resolve => {
            const img = new Image();
            img.onload = () => { map.set(rId, img); resolve(); };
            img.onerror = () => resolve();
            img.src = src;
          });
        }).catch(() => {})
      );
    });

    await Promise.all(loaders);
    return map;
  }

  // ─── Color resolution ────────────────────────────────
  private resolveColor(node: Element | null, themeColors: Record<string, string>): string | undefined {
    if (!node) return undefined;
    const solid = node.querySelector(':scope > solidFill');
    if (!solid) return undefined;

    const srgb = solid.querySelector('srgbClr');
    if (srgb) {
      let color = '#' + (srgb.getAttribute('val') || '000000');
      color = this.applyColorMods(color, srgb);
      return color;
    }

    const scheme = solid.querySelector('schemeClr');
    if (scheme) {
      const key = scheme.getAttribute('val') || '';
      let color = '#' + (themeColors[key] || '000000');
      color = this.applyColorMods(color, scheme);
      return color;
    }

    const prstClr = solid.querySelector('prstClr');
    if (prstClr) {
      const known: Record<string, string> = {
        white: '#ffffff', black: '#000000', red: '#ff0000', green: '#008000',
        blue: '#0000ff', yellow: '#ffff00', gray: '#808080', grey: '#808080',
        orange: '#ffa500', purple: '#800080', pink: '#ffc0cb', brown: '#a52a2a',
      };
      return known[prstClr.getAttribute('val') || ''] || '#000000';
    }

    return undefined;
  }

  private applyColorMods(color: string, node: Element): string {
    const lumOff = node.querySelector('lumOff');
    const lumMod = node.querySelector('lumMod');
    const alpha = node.querySelector('alpha');

    if (lumOff) {
      const val = parseInt(lumOff.getAttribute('val') || '0') / 100000;
      color = lumOffFn(color, val);
    }
    if (lumMod) {
      const val = parseInt(lumMod.getAttribute('val') || '100000') / 100000;
      color = lumModFn(color, val);
    }
    if (alpha) {
      const val = parseInt(alpha.getAttribute('val') || '100000') / 100000;
      color = hexToRgba(color, val);
    }
    return color;
  }

  private parseFill(spPrOrBgPr: Element | null, themeColors: Record<string, string>): FillDef {
    if (!spPrOrBgPr) return { kind: 'none' };

    const noFill = spPrOrBgPr.querySelector(':scope > noFill');
    if (noFill) return { kind: 'none' };

    const solidFill = spPrOrBgPr.querySelector(':scope > solidFill');
    if (solidFill) {
      const color = this.resolveColor(spPrOrBgPr, themeColors);
      return { kind: 'solid', color: color || '#ffffff' };
    }

    const gradFill = spPrOrBgPr.querySelector(':scope > gradFill');
    if (gradFill) {
      const stops: { color: string; pos: number }[] = [];
      gradFill.querySelectorAll('gs').forEach(gs => {
        const pos = parseInt(gs.getAttribute('pos') || '0') / 100000;
        const srgb = gs.querySelector('srgbClr');
        const scheme = gs.querySelector('schemeClr');
        let color = '#000000';
        if (srgb) color = this.applyColorMods('#' + (srgb.getAttribute('val') || '000000'), srgb);
        else if (scheme) {
          const key = scheme.getAttribute('val') || '';
          color = this.applyColorMods('#' + (themeColors[key] || '000000'), scheme);
        }
        stops.push({ color, pos });
      });
      stops.sort((a, b) => a.pos - b.pos);
      const linEl = gradFill.querySelector('lin');
      const angle = linEl ? parseInt(linEl.getAttribute('ang') || '0') / 60000 : 0;
      if (stops.length >= 2) return { kind: 'gradient', stops, angle };
      return { kind: 'solid', color: stops[0]?.color || '#ffffff' };
    }

    const blipFill = spPrOrBgPr.querySelector(':scope > blipFill');
    if (blipFill) {
      const blip = blipFill.querySelector('blip');
      const rId = blip?.getAttribute('r:embed') ||
        blip?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed') || '';
      if (rId) return { kind: 'picture', rId };
    }

    return { kind: 'none' };
  }

  // ─── Slide parser ────────────────────────────────────
  private parseSlide(
    doc: Document, _rels: Document | null,
    themeColors: Record<string, string>,
    widthEmu: number, heightEmu: number
  ): ParsedSlide {
    // Background
    let bg: FillDef = { kind: 'solid', color: '#ffffff' };
    let bgImageRId: string | undefined;

    const bgPrEl = doc.querySelector('bg bgPr');
    if (bgPrEl) {
      bg = this.parseFill(bgPrEl, themeColors);
      if (bg.kind === 'picture') bgImageRId = bg.rId;
    }

    const elements: SlideEl[] = [];
    const spTree = doc.querySelector('spTree');
    if (!spTree) return { elements, bg, widthEmu, heightEmu, bgImageRId };

    spTree.childNodes.forEach((node: any) => {
      if (node.nodeType !== 1) return;
      const tag = node.localName as string;

      if (tag === 'sp') {
        const el = this.parseSp(node, themeColors);
        if (el) elements.push(el);
      } else if (tag === 'pic') {
        const el = this.parsePic(node);
        if (el) elements.push(el);
      } else if (tag === 'graphicFrame') {
        const el = this.parseGraphicFrame(node, themeColors);
        if (el) elements.push(el);
      } else if (tag === 'cxnSp') {
        const el = this.parseCxnSp(node, themeColors);
        if (el) elements.push(el);
      } else if (tag === 'grpSp') {
        // Group shape — recurse children
        node.childNodes.forEach((child: any) => {
          if (child.nodeType !== 1) return;
          const ct = child.localName as string;
          if (ct === 'sp') { const e = this.parseSp(child, themeColors); if (e) elements.push(e); }
          else if (ct === 'pic') { const e = this.parsePic(child); if (e) elements.push(e); }
        });
      }
    });

    return { elements, bg, widthEmu, heightEmu, bgImageRId };
  }

  private getXfrm(el: Element): { x: number; y: number; cx: number; cy: number; rot: number; flipH: boolean; flipV: boolean } {
    const xfrm = el.querySelector('xfrm, xFrm');
    const off = xfrm?.querySelector('off');
    const ext = xfrm?.querySelector('ext');
    return {
      x: parseInt(off?.getAttribute('x') || '0'),
      y: parseInt(off?.getAttribute('y') || '0'),
      cx: parseInt(ext?.getAttribute('cx') || '0'),
      cy: parseInt(ext?.getAttribute('cy') || '0'),
      rot: parseInt(xfrm?.getAttribute('rot') || '0') / 60000,
      flipH: xfrm?.getAttribute('flipH') === '1',
      flipV: xfrm?.getAttribute('flipV') === '1',
    };
  }

  private parseSp(sp: Element, themeColors: Record<string, string>): ShapeEl | null {
    const spPr = sp.querySelector('spPr');
    if (!spPr) return null;
    const { x, y, cx, cy, rot, flipH, flipV } = this.getXfrm(spPr);

    const geomEl = spPr.querySelector('prstGeom');
    const geom = geomEl?.getAttribute('prst') || 'rect';

    const fill = this.parseFill(spPr, themeColors);

    let stroke: StrokeDef | undefined;
    const lnEl = spPr.querySelector(':scope > ln');
    if (lnEl) {
      const noFill = lnEl.querySelector('noFill');
      if (!noFill) {
        const lnColor = this.resolveColor(lnEl, themeColors);
        const w = parseInt(lnEl.getAttribute('w') || '9525'); // EMU
        if (lnColor) stroke = { color: lnColor, width: w };
      }
    }

    const ph = sp.querySelector('ph');
    const phType = ph?.getAttribute('type') || '';

    const txBody = this.parseTxBody(sp.querySelector('txBody'), themeColors);

    return { kind: 'shape', x, y, cx, cy, rot, flipH, flipV, geom, fill, stroke, txBody: txBody || undefined, isPlaceholder: !!ph, phType };
  }

  private parsePic(pic: Element): PicEl | null {
    const spPr = pic.querySelector('spPr');
    if (!spPr) return null;
    const { x, y, cx, cy, rot } = this.getXfrm(spPr);
    const blip = pic.querySelector('blipFill blip');
    const rId = blip?.getAttribute('r:embed') ||
      blip?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed') || '';
    if (!rId) return null;
    return { kind: 'pic', x, y, cx, cy, rot, rId };
  }

  private parseGraphicFrame(gf: Element, themeColors: Record<string, string>): TableEl | null {
    const tbl = gf.querySelector('tbl');
    if (!tbl) return null;
    const xfrm = gf.querySelector('xfrm');
    const off = xfrm?.querySelector('off');
    const ext = xfrm?.querySelector('ext');
    const x = parseInt(off?.getAttribute('x') || '0');
    const y = parseInt(off?.getAttribute('y') || '0');
    const cx = parseInt(ext?.getAttribute('cx') || '0');
    const cy = parseInt(ext?.getAttribute('cy') || '0');

    const rows: TableRow[] = [];
    tbl.querySelectorAll('tr').forEach(tr => {
      const h = parseInt(tr.getAttribute('h') || '0');
      const cells: TableRow['cells'] = [];
      tr.querySelectorAll('tc').forEach(tc => {
        const txBody = tc.querySelector('txBody');
        let text = '';
        txBody?.querySelectorAll('p').forEach(p => {
          const lineText = Array.from(p.querySelectorAll('t')).map(t => t.textContent || '').join('');
          if (lineText) text += (text ? '\n' : '') + lineText;
        });
        const tcPr = tc.querySelector('tcPr');
        const fillColor = this.resolveColor(tcPr, themeColors);
        const rPr = txBody?.querySelector('rPr') ?? null;
        const bold = rPr?.getAttribute('b') === '1';
        const szStr = rPr?.getAttribute('sz');
        const fontSize = szStr ? parseInt(szStr) / 100 : undefined;
        const runClr = this.resolveColor(rPr, themeColors);
        const span = parseInt(tc.getAttribute('gridSpan') || '1');
        cells.push({ text, fill: fillColor, color: runClr, bold, fontSize, span });
      });
      rows.push({ h, cells });
    });

    return { kind: 'table', x, y, cx, cy, rows };
  }

  private parseCxnSp(cxn: Element, themeColors: Record<string, string>): ConnectorEl | null {
    const spPr = cxn.querySelector('spPr');
    if (!spPr) return null;
    const { x, y, cx, cy } = this.getXfrm(spPr);
    const lnEl = spPr.querySelector('ln');
    let stroke: StrokeDef | undefined;
    if (lnEl) {
      const color = this.resolveColor(lnEl, themeColors);
      const w = parseInt(lnEl.getAttribute('w') || '9525');
      if (color) stroke = { color, width: w };
    }
    return { kind: 'connector', x1: x, y1: y, x2: x + cx, y2: y + cy, stroke };
  }

  private parseTxBody(txBody: Element | null, themeColors: Record<string, string>): TextBody | null {
    if (!txBody) return null;
    const bodyPrEl = txBody.querySelector('bodyPr');
    const bodyPr = bodyPrEl ? {
      lIns: parseInt(bodyPrEl.getAttribute('lIns') || '91440') / EMU_PER_PT,
      rIns: parseInt(bodyPrEl.getAttribute('rIns') || '91440') / EMU_PER_PT,
      tIns: parseInt(bodyPrEl.getAttribute('tIns') || '45720') / EMU_PER_PT,
      bIns: parseInt(bodyPrEl.getAttribute('bIns') || '45720') / EMU_PER_PT,
    } : undefined;
    const anchor = bodyPrEl?.getAttribute('anchor') || 'ctr';

    const paras: TextPara[] = [];
    txBody.querySelectorAll('p').forEach(p => {
      const pPr = p.querySelector('pPr');
      const align = pPr?.getAttribute('algn') || undefined;
      const indent = parseInt(pPr?.getAttribute('indent') || '0') / EMU_PER_PT;
      const spaceBefore = parseInt(pPr?.querySelector('spcBef spcPts')?.getAttribute('val') || '0') / 100;
      const spaceAfter = parseInt(pPr?.querySelector('spcAft spcPts')?.getAttribute('val') || '0') / 100;
      const bullet = !!pPr?.querySelector('buChar, buFont, buNone') || false;

      const runs: TextRun[] = [];
      p.childNodes.forEach((child: any) => {
        if (child.nodeType !== 1) return;
        const tag = child.localName;

        if (tag === 'r') {
          const t = child.querySelector('t')?.textContent || '';
          if (!t && !runs.length) return;
          const rPr = child.querySelector('rPr');
          const szStr = rPr?.getAttribute('sz');
          const fontSize = szStr ? parseInt(szStr) / 100 : undefined;
          const bold = rPr?.getAttribute('b') === '1' || rPr?.getAttribute('b') === 'true';
          const italic = rPr?.getAttribute('i') === '1' || rPr?.getAttribute('i') === 'true';
          const underline = !!(rPr?.getAttribute('u') && rPr.getAttribute('u') !== 'none');
          const strikethrough = rPr?.getAttribute('strike') === 'sngStrike' || rPr?.getAttribute('strike') === 'dblStrike';
          let color = this.resolveColor(rPr, themeColors);
          runs.push({ text: t, fontSize, bold, italic, underline, color: color || undefined, strikethrough });
        } else if (tag === 'br') {
          runs.push({ text: '\n' });
        } else if (tag === 'fld') {
          const t = child.querySelector('t')?.textContent || '';
          if (t) runs.push({ text: t });
        }
      });

      paras.push({ runs, align, indent, spaceBefore, spaceAfter, bullet });
    });

    return { paras, anchor, bodyPr };
  }

  // ═══════════════════════════════════════════════════════
  // Canvas renderer — draws slide directly with Canvas 2D
  // ═══════════════════════════════════════════════════════
  private async renderSlide(
    slide: ParsedSlide,
    media: Map<string, HTMLImageElement>,
    _themeColors: Record<string, string>,
    rW: number, rH: number
  ): Promise<HTMLCanvasElement> {
    const canvas = document.createElement('canvas');
    canvas.width = rW; canvas.height = rH;
    const ctx = canvas.getContext('2d')!;
    const scX = rW / slide.widthEmu;
    const scY = rH / slide.heightEmu;

    // ── Background ──────────────────────────────────────
    this.drawFill(ctx, slide.bg, media, 0, 0, rW, rH, scX, scY);

    // ── Elements ─────────────────────────────────────────
    for (const el of slide.elements) {
      if (el.kind === 'shape') this.drawShape(ctx, el, media, scX, scY);
      else if (el.kind === 'pic') this.drawPic(ctx, el, media, scX, scY);
      else if (el.kind === 'table') this.drawTable(ctx, el, scX, scY);
      else if (el.kind === 'connector') this.drawConnector(ctx, el, scX, scY);
    }

    return canvas;
  }

  private drawFill(
    ctx: CanvasRenderingContext2D, fill: FillDef,
    media: Map<string, HTMLImageElement>,
    x: number, y: number, w: number, h: number,
    _scX: number, _scY: number
  ) {
    if (fill.kind === 'none') return;
    if (fill.kind === 'solid') {
      ctx.fillStyle = fill.color;
      ctx.fillRect(x, y, w, h);
    } else if (fill.kind === 'gradient') {
      const rad = (fill.angle - 90) * (Math.PI / 180);
      const cx = x + w / 2, cy = y + h / 2;
      const len = Math.sqrt(w * w + h * h) / 2;
      const grd = ctx.createLinearGradient(
        cx - Math.cos(rad) * len, cy - Math.sin(rad) * len,
        cx + Math.cos(rad) * len, cy + Math.sin(rad) * len
      );
      for (const s of fill.stops) grd.addColorStop(Math.max(0, Math.min(1, s.pos)), s.color);
      ctx.fillStyle = grd;
      ctx.fillRect(x, y, w, h);
    } else if (fill.kind === 'picture') {
      const img = media.get(fill.rId);
      if (img) ctx.drawImage(img, x, y, w, h);
      else { ctx.fillStyle = '#f0f0f0'; ctx.fillRect(x, y, w, h); }
    }
  }

  private drawShape(
    ctx: CanvasRenderingContext2D, el: ShapeEl,
    media: Map<string, HTMLImageElement>,
    scX: number, scY: number
  ) {
    const x = el.x * scX, y = el.y * scY;
    const w = el.cx * scX, h = el.cy * scY;
    if (w <= 0 || h <= 0) return;

    ctx.save();
    if (el.rot) {
      ctx.translate(x + w / 2, y + h / 2);
      ctx.rotate(el.rot * Math.PI / 180);
      if (el.flipH) ctx.scale(-1, 1);
      if (el.flipV) ctx.scale(1, -1);
      ctx.translate(-(x + w / 2), -(y + h / 2));
    }

    // Clip to shape path
    const path = this.buildPath(ctx, el.geom, x, y, w, h);
    ctx.save();
    ctx.clip(path);

    // Fill
    this.drawFill(ctx, el.fill, media, x, y, w, h, scX, scY);

    ctx.restore();

    // Stroke
    if (el.stroke) {
      const strokeW = Math.max(0.5, el.stroke.width * scX / EMU_PER_PT);
      ctx.strokeStyle = el.stroke.color;
      ctx.lineWidth = strokeW;
      ctx.stroke(path);
    }

    // Text
    if (el.txBody) {
      const bp = el.txBody.bodyPr;
      const padL = (bp?.lIns ?? 7.2) * scX;
      const padR = (bp?.rIns ?? 7.2) * scX;
      const padT = (bp?.tIns ?? 3.6) * scY;
      const padB = (bp?.bIns ?? 3.6) * scY;
      const textX = x + padL;
      const textW = w - padL - padR;
      const textH = h - padT - padB;

      ctx.save();
      ctx.rect(x, y, w, h);
      ctx.clip();
      this.drawTextBody(ctx, el.txBody, textX, y + padT, textW, textH, scX, scY);
      ctx.restore();
    }

    ctx.restore();
  }

  private buildPath(_ctx: CanvasRenderingContext2D, geom: string, x: number, y: number, w: number, h: number): Path2D {
    const path = new Path2D();
    if (geom === 'ellipse') {
      path.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, 2 * Math.PI);
    } else if (geom === 'roundRect') {
      const r = Math.min(w, h) * 0.1;
      path.roundRect(x, y, w, h, r);
    } else if (geom === 'triangle') {
      path.moveTo(x + w / 2, y);
      path.lineTo(x + w, y + h);
      path.lineTo(x, y + h);
      path.closePath();
    } else if (geom === 'rtTriangle') {
      path.moveTo(x, y);
      path.lineTo(x + w, y + h);
      path.lineTo(x, y + h);
      path.closePath();
    } else if (geom === 'diamond') {
      path.moveTo(x + w / 2, y);
      path.lineTo(x + w, y + h / 2);
      path.lineTo(x + w / 2, y + h);
      path.lineTo(x, y + h / 2);
      path.closePath();
    } else if (geom === 'parallelogram') {
      const off = w * 0.2;
      path.moveTo(x + off, y);
      path.lineTo(x + w, y);
      path.lineTo(x + w - off, y + h);
      path.lineTo(x, y + h);
      path.closePath();
    } else if (geom === 'pentagon') {
      const pts = 5;
      for (let i = 0; i < pts; i++) {
        const a = (i * 2 * Math.PI / pts) - Math.PI / 2;
        i === 0 ? path.moveTo(x + w / 2 + (w / 2) * Math.cos(a), y + h / 2 + (h / 2) * Math.sin(a))
                : path.lineTo(x + w / 2 + (w / 2) * Math.cos(a), y + h / 2 + (h / 2) * Math.sin(a));
      }
      path.closePath();
    } else if (geom === 'hexagon') {
      const pts = 6;
      for (let i = 0; i < pts; i++) {
        const a = (i * 2 * Math.PI / pts);
        i === 0 ? path.moveTo(x + w / 2 + (w / 2) * Math.cos(a), y + h / 2 + (h / 2) * Math.sin(a))
                : path.lineTo(x + w / 2 + (w / 2) * Math.cos(a), y + h / 2 + (h / 2) * Math.sin(a));
      }
      path.closePath();
    } else {
      // default: rect (covers rect, roundedRect fallback, custom shapes)
      path.rect(x, y, w, h);
    }
    return path;
  }

  private drawPic(
    ctx: CanvasRenderingContext2D, el: PicEl,
    media: Map<string, HTMLImageElement>,
    scX: number, scY: number
  ) {
    const img = media.get(el.rId);
    if (!img) return;
    const x = el.x * scX, y = el.y * scY, w = el.cx * scX, h = el.cy * scY;
    if (w <= 0 || h <= 0) return;

    ctx.save();
    if (el.rot) {
      ctx.translate(x + w / 2, y + h / 2);
      ctx.rotate(el.rot * Math.PI / 180);
      ctx.translate(-(x + w / 2), -(y + h / 2));
    }
    ctx.drawImage(img, x, y, w, h);
    ctx.restore();
  }

  private drawTable(ctx: CanvasRenderingContext2D, el: TableEl, scX: number, scY: number) {
    const x = el.x * scX, y = el.y * scY, w = el.cx * scX;
    let curY = y;
    const totalRowH = el.rows.reduce((a, r) => a + r.h, 0);

    for (const row of el.rows) {
      const rh = (row.h / totalRowH) * (el.cy * scY);
      const colW = w / (row.cells.length || 1);
      let curX = x;

      for (const cell of row.cells) {
        const cw = colW * (cell.span || 1);
        // Cell background
        if (cell.fill) { ctx.fillStyle = cell.fill; ctx.fillRect(curX, curY, cw, rh); }
        // Cell border
        ctx.strokeStyle = 'rgba(0,0,0,0.18)';
        ctx.lineWidth = 0.75;
        ctx.strokeRect(curX, curY, cw, rh);
        // Cell text
        if (cell.text) {
          const fs = Math.round((cell.fontSize || 12) * scY * 1.33);
          ctx.fillStyle = cell.color || '#000000';
          ctx.font = `${cell.bold ? 'bold' : 'normal'} ${Math.max(8, fs)}px Arial, sans-serif`;
          ctx.textBaseline = 'middle';
          ctx.fillText(cell.text.split('\n')[0], curX + 4, curY + rh / 2, cw - 8);
        }
        curX += cw;
      }
      curY += rh;
    }
  }

  private drawConnector(ctx: CanvasRenderingContext2D, el: ConnectorEl, scX: number, scY: number) {
    if (!el.stroke) return;
    ctx.save();
    ctx.strokeStyle = el.stroke.color;
    ctx.lineWidth = Math.max(0.5, el.stroke.width * scX / EMU_PER_PT);
    ctx.beginPath();
    ctx.moveTo(el.x1 * scX, el.y1 * scY);
    ctx.lineTo(el.x2 * scX, el.y2 * scY);
    ctx.stroke();
    ctx.restore();
  }

  // ─── Text body renderer ─────────────────────────────
  private drawTextBody(
    ctx: CanvasRenderingContext2D,
    txBody: TextBody,
    x: number, y: number, w: number, h: number,
    scX: number, scY: number
  ) {
    // Measure total text height first for vertical anchoring
    const lines = this.layoutTextBody(txBody, w, scX, scY);
    const totalH = lines.reduce((a, l) => a + l.lineH, 0);

    let startY: number;
    const anchor = txBody.anchor || 'ctr';
    if (anchor === 't') startY = y;
    else if (anchor === 'b') startY = y + h - totalH;
    else startY = y + (h - totalH) / 2; // ctr

    startY = Math.max(y, startY);
    let curY = startY;

    for (const line of lines) {
      if (curY + line.lineH > y + h + 2) break;
      this.drawLine(ctx, line, x, curY, w);
      curY += line.lineH;
    }
  }

  private layoutTextBody(txBody: TextBody, _w: number, _scX: number, scY: number) {
    const allLines: { runs: { text: string; font: string; color: string; w: number }[]; lineH: number; align: string }[] = [];

    for (const para of txBody.paras) {
      // Build text chunks for this paragraph
      const chunks: { text: string; font: string; color: string }[] = [];
      const paraFontSize = (para.runs.find(r => r.fontSize)?.fontSize || 18);
      const lineH = Math.round(paraFontSize * scY * 1.6);

      if (para.spaceAfter || para.spaceBefore) {
        // spacing handled via lineH
      }

      let lineRunsText = '';
      for (const run of para.runs) {
        if (run.text === '\n') {
          // soft break — finalize current line and push empty
          const fs = Math.round((run.fontSize || paraFontSize) * scY * 1.33);
          chunks.push({ text: lineRunsText, font: `normal ${Math.max(8, fs)}px Arial`, color: '#000000' });
          lineRunsText = '';
        } else {
          lineRunsText += run.text;
          const fs = Math.round((run.fontSize || paraFontSize) * scY * 1.33);
          chunks.push({
            text: run.text,
            font: `${run.bold ? 'bold' : 'normal'} ${run.italic ? 'italic' : 'normal'} ${Math.max(8, Math.min(fs, 200))}px Arial, sans-serif`,
            color: run.color || '#000000',
          });
        }
      }

      allLines.push({
        runs: chunks.map(c => ({ ...c, w: 0 })),
        lineH,
        align: para.align || 'l',
      });
    }

    return allLines;
  }

  private drawLine(
    ctx: CanvasRenderingContext2D,
    line: { runs: { text: string; font: string; color: string; w: number }[]; lineH: number; align: string },
    x: number, y: number, w: number
  ) {
    // Measure total width first for alignment
    let totalW = 0;
    for (const run of line.runs) {
      ctx.font = run.font;
      run.w = ctx.measureText(run.text).width;
      totalW += run.w;
    }

    let curX: number;
    const alignMap: Record<string, string> = { ctr: 'center', r: 'right', just: 'justify' };
    const align = alignMap[line.align] || 'left';
    if (align === 'center') curX = x + (w - totalW) / 2;
    else if (align === 'right') curX = x + w - totalW;
    else curX = x;

    const baselineY = y + line.lineH * 0.72;
    for (const run of line.runs) {
      ctx.font = run.font;
      ctx.fillStyle = run.color;
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(run.text, curX, baselineY);
      curX += run.w;
    }
  }

  // ─── Fallback for old .ppt ───────────────────────────
  private async oldPptFallback(name: string): Promise<Blob> {
    const rW = this.renderWidthPx(), rH = Math.round(rW * 0.75);
    const pdf = new jsPDF({ orientation: 'landscape', unit: 'px', format: [rW, rH] });
    pdf.setFillColor(30, 30, 50);
    pdf.rect(0, 0, rW, rH, 'F');
    pdf.setTextColor(255, 255, 255);
    pdf.setFontSize(24);
    pdf.text('Old .ppt Format — Not Supported', rW / 2, rH / 2 - 30, { align: 'center' });
    pdf.setFontSize(14); pdf.setTextColor(180, 180, 180);
    pdf.text(`File: ${name}`, rW / 2, rH / 2 + 10, { align: 'center' });
    pdf.text('Please re-save as .pptx in PowerPoint and try again.', rW / 2, rH / 2 + 40, { align: 'center' });
    return pdf.output('blob');
  }

  private patchItem(id: string, patch: Partial<PptItem>) {
    this.items.set(this.items().map(x => x.id === id ? { ...x, ...patch } : x));
  }

  private patchModal(itemId: string, pct: number, text: string) {
    this.patchItem(itemId, { progress: pct, statusText: text });
    this.progressPct.set(pct);
    this.modalStatusText.set(text);
  }
}

// ─── Pure color helpers (module-level) ────────────────────
function lumOffFn(hex: string, val: number): string {
  const h = hex.replace('#', '');
  let r = parseInt(h.slice(0, 2), 16);
  let g = parseInt(h.slice(2, 4), 16);
  let b = parseInt(h.slice(4, 6), 16);
  const d = Math.round(val * 255);
  r = Math.min(255, Math.max(0, r + d));
  g = Math.min(255, Math.max(0, g + d));
  b = Math.min(255, Math.max(0, b + d));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function lumModFn(hex: string, val: number): string {
  const h = hex.replace('#', '');
  let r = Math.round(parseInt(h.slice(0, 2), 16) * val);
  let g = Math.round(parseInt(h.slice(2, 4), 16) * val);
  let b = Math.round(parseInt(h.slice(4, 6), 16) * val);
  r = Math.min(255, r); g = Math.min(255, g); b = Math.min(255, b);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}
