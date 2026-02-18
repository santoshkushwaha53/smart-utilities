import { CommonModule } from '@angular/common';
import { Component, ElementRef, ViewChild, signal, computed } from '@angular/core';
import { RouterLink } from '@angular/router';

import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { PDFDocument, rgb } from 'pdf-lib';

type ToastKind = 'ok' | 'bad';
type Toast = { kind: ToastKind; msg: string };

type HighlightColor = 'yellow' | 'green' | 'blue' | 'pink';

type BoxHighlight = {
  id: string;
  kind: 'box';
  page: number;
  x: number; y: number; w: number; h: number; // normalized 0..1
  remark: string; // optional
  color: HighlightColor;
};

type PenStroke = {
  id: string;
  kind: 'pen';
  page: number;
  color: HighlightColor;
  width: number; // in viewBox units (0..1000 space)
  pts: { x: number; y: number }[]; // normalized 0..1
  remark: string; // optional
};

type Mark = BoxHighlight | PenStroke;

(pdfjsLib as any).GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/legacy/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './pdf-highlight.page.html',
  styleUrls: ['./pdf-highlight.page.scss'],
})
export class PdfHighlightPage {
  helpOpen = signal(false);
  busy = signal(false);

  file = signal<File | null>(null);
  fileName = signal('');
  fileBytes = signal<number>(0);

  pageCount = signal<number>(0);
  pageNo = signal<number>(1);

  // default marker color for next marks
  currentColor = signal<HighlightColor>('yellow');

  // modes
  boxMode = signal(false);     // drag rectangle
  penMode = signal(false);     // freehand marker
  penWidth = signal(24);       // viewBox units (0..1000)

  // editor modal (edit box/pen remark + color)
  editorOpen = signal(false);
  editingId = signal<string | null>(null);
  editorRemark = signal('');
  editorColor = signal<HighlightColor>('yellow');

  // if user created a new box and opens editor, cancel removes it
  private draftId: string | null = null;

  // bytes for export
  private pickedBytes: Uint8Array | null = null;

  // pdfjs doc
  private pdfJsDoc: any = null;

  @ViewChild('frame', { static: false }) frame?: ElementRef<HTMLDivElement>;
  @ViewChild('canvas', { static: false }) canvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild('overlay', { static: false }) overlay?: ElementRef<HTMLDivElement>;

  // marks: box highlights + pen strokes
  marks = signal<Mark[]>([]);

  // drawing state
  private dragging = false;
  private startX = 0;
  private startY = 0;

  draftBox = signal<{ x: number; y: number; w: number; h: number } | null>(null);

  // pen draw state
  private penDrawing = false;
  private curPenId: string | null = null;

  // tooltip
  tip = signal<{ show: boolean; x: number; y: number; text: string } | null>(null);

  toast = signal<Toast | null>(null);
  private toastTimer: any = null;

  canPrev = computed(() => this.pageNo() > 1 && !this.busy());
  canNext = computed(() => this.pageNo() < this.pageCount() && !this.busy());

  pageBoxes = computed(() =>
    this.marks().filter((m): m is BoxHighlight => m.kind === 'box' && m.page === this.pageNo())
  );

  pageStrokes = computed(() =>
    this.marks().filter((m): m is PenStroke => m.kind === 'pen' && m.page === this.pageNo())
  );

  async onPick(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0] || null;

    this.resetAll(false);
    if (!f) return;

    if (!/\.pdf$/i.test(f.name) && f.type !== 'application/pdf') {
      this.showToast('bad', 'Please choose a PDF file.');
      return;
    }

    this.file.set(f);
    this.fileName.set(f.name);
    this.fileBytes.set(f.size);

    this.busy.set(true);
    try {
      const buf = await f.arrayBuffer();
      this.pickedBytes = new Uint8Array(buf);

      const task = (pdfjsLib as any).getDocument({ data: this.pickedBytes });
      this.pdfJsDoc = await task.promise;

      this.pageCount.set(this.pdfJsDoc.numPages || 0);
      this.pageNo.set(1);

      requestAnimationFrame(() => this.renderPage());
      this.showToast('ok', 'PDF loaded. Turn on Box or Pen mode to highlight.');
    } catch (e) {
      console.error(e);
      this.showToast('bad', 'Could not open this PDF. Try another file.');
    } finally {
      this.busy.set(false);
    }
  }

  async renderPage() {
    if (!this.pdfJsDoc) return;

    const canvas = this.canvas?.nativeElement;
    const frame = this.frame?.nativeElement;
    if (!canvas || !frame) return;

    this.tip.set(null);
    this.draftBox.set(null);

    const page = await this.pdfJsDoc.getPage(this.pageNo());
    const vp1 = page.getViewport({ scale: 1 });

    const frameWidth = Math.max(280, frame.clientWidth - 24);
    const scale = frameWidth / vp1.width;
    const viewport = page.getViewport({ scale });

    const dpr = window.devicePixelRatio || 1;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = Math.floor(viewport.width * dpr);
    canvas.height = Math.floor(viewport.height * dpr);
    canvas.style.width = `${Math.floor(viewport.width)}px`;
    canvas.style.height = `${Math.floor(viewport.height)}px`;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvasContext: ctx, viewport }).promise;
  }

  prev() {
    if (!this.canPrev()) return;
    this.pageNo.set(this.pageNo() - 1);
    requestAnimationFrame(() => this.renderPage());
  }

  next() {
    if (!this.canNext()) return;
    this.pageNo.set(this.pageNo() + 1);
    requestAnimationFrame(() => this.renderPage());
  }

  toggleBoxMode() {
    this.tip.set(null);
    this.draftBox.set(null);
    this.editorOpen.set(false);

    const next = !this.boxMode();
    this.boxMode.set(next);
    if (next) this.penMode.set(false);
  }

  togglePenMode() {
    this.tip.set(null);
    this.draftBox.set(null);
    this.editorOpen.set(false);

    const next = !this.penMode();
    this.penMode.set(next);
    if (next) this.boxMode.set(false);
  }

  incPenWidth() {
    this.penWidth.set(Math.min(80, this.penWidth() + 6));
  }

  decPenWidth() {
    this.penWidth.set(Math.max(8, this.penWidth() - 6));
  }

  openDefaultColorPicker() {
    this.tip.set(null);
    this.draftId = null;
    this.editingId.set(null); // means "default"
    this.editorRemark.set('');
    this.editorColor.set(this.currentColor());
    this.editorOpen.set(true);
  }

  // ---------- overlay unified handlers ----------
  onOverlayDown(ev: MouseEvent) {
    if (this.busy() || this.editorOpen()) return;

    if (this.penMode()) {
      this.onPenDown(ev);
      return;
    }
    if (this.boxMode()) {
      this.onBoxDown(ev);
      return;
    }
  }

  onOverlayMove(ev: MouseEvent) {
    if (this.penMode()) {
      this.onPenMove(ev);
      return;
    }
    if (this.boxMode()) {
      this.onBoxMove(ev);
      return;
    }
  }

  onOverlayUp() {
    if (this.penMode()) {
      this.onPenUp();
      return;
    }
    if (this.boxMode()) {
      this.onBoxUp();
      return;
    }
  }

  // ---------- BOX (drag rectangle) ----------
  private onBoxDown(ev: MouseEvent) {
    const host = this.overlay?.nativeElement;
    if (!host) return;

    this.tip.set(null);
    this.dragging = true;

    const r = host.getBoundingClientRect();
    this.startX = ev.clientX - r.left;
    this.startY = ev.clientY - r.top;

    this.draftBox.set({ x: this.startX, y: this.startY, w: 0, h: 0 });
  }

  private onBoxMove(ev: MouseEvent) {
    if (!this.dragging) return;
    const host = this.overlay?.nativeElement;
    if (!host) return;

    const r = host.getBoundingClientRect();
    const cx = ev.clientX - r.left;
    const cy = ev.clientY - r.top;

    const x = Math.min(this.startX, cx);
    const y = Math.min(this.startY, cy);
    const w = Math.abs(cx - this.startX);
    const h = Math.abs(cy - this.startY);

    this.draftBox.set({ x, y, w, h });
  }

  private onBoxUp() {
    if (!this.dragging) return;
    this.dragging = false;

    const d = this.draftBox();
    const host = this.overlay?.nativeElement;
    if (!d || !host) return;

    if (d.w < 8 || d.h < 8) {
      this.draftBox.set(null);
      return;
    }

    const W = host.clientWidth;
    const H = host.clientHeight;

    const id = crypto?.randomUUID?.() ?? String(Date.now());
    this.draftId = id;

    const temp: BoxHighlight = {
      id,
      kind: 'box',
      page: this.pageNo(),
      x: d.x / W,
      y: d.y / H,
      w: d.w / W,
      h: d.h / H,
      remark: '',
      color: this.currentColor(),
    };

    this.marks.set([temp, ...this.marks()]);
    this.draftBox.set(null);

    // open editor for optional remark (color already set)
    this.editMark(temp, true);
  }

  // ---------- PEN (freehand) ----------
  private onPenDown(ev: MouseEvent) {
    const host = this.overlay?.nativeElement;
    if (!host) return;

    const r = host.getBoundingClientRect();
    const x = (ev.clientX - r.left) / host.clientWidth;
    const y = (ev.clientY - r.top) / host.clientHeight;

    this.tip.set(null);
    this.penDrawing = true;

    const id = crypto?.randomUUID?.() ?? String(Date.now());
    this.curPenId = id;

    const s: PenStroke = {
      id,
      kind: 'pen',
      page: this.pageNo(),
      color: this.currentColor(),
      width: this.penWidth(),
      pts: [{ x, y }],
      remark: '',
    };

    this.marks.set([s, ...this.marks()]);
  }

  private onPenMove(ev: MouseEvent) {
    if (!this.penDrawing) return;
    const host = this.overlay?.nativeElement;
    if (!host) return;

    const r = host.getBoundingClientRect();
    const x = (ev.clientX - r.left) / host.clientWidth;
    const y = (ev.clientY - r.top) / host.clientHeight;

    const id = this.curPenId;
    if (!id) return;

    this.marks.set(
      this.marks().map(m => {
        if (m.kind === 'pen' && m.id === id) {
          return { ...m, pts: [...m.pts, { x, y }] };
        }
        return m;
      })
    );
  }

  private onPenUp() {
    if (!this.penDrawing) return;
    this.penDrawing = false;

    const id = this.curPenId;
    this.curPenId = null;

    // optional: if stroke is too small, remove
    if (id) {
      const s = this.marks().find(m => m.kind === 'pen' && m.id === id) as PenStroke | undefined;
      if (s && s.pts.length < 3) {
        this.marks.set(this.marks().filter(m => m.id !== id));
      }
    }
  }

  // ---------- EDIT ----------
  editMark(m: Mark, isNew = false) {
    this.tip.set(null);
    this.editorOpen.set(true);

    this.editingId.set(m.id);
    this.draftId = isNew ? m.id : null;

    this.editorColor.set(m.color);
    this.editorRemark.set(m.remark || '');
  }

  pickColor(c: HighlightColor) {
    this.editorColor.set(c);

    const id = this.editingId();
    if (!id) {
      // default color
      this.currentColor.set(c);
      return;
    }

    // apply color to mark being edited (keep modal open)
    this.marks.set(this.marks().map(m => (m.id === id ? { ...m, color: c } : m)));
  }

  saveMark() {
    const id = this.editingId();

    // default mode: just apply default color + close
    if (!id) {
      this.currentColor.set(this.editorColor());
      this.editorOpen.set(false);
      return;
    }

    const remark = (this.editorRemark() || '').trim(); // optional
    const color = this.editorColor();

    this.marks.set(
      this.marks().map(m => (m.id === id ? { ...m, remark, color } : m))
    );

    this.editorOpen.set(false);
    this.editingId.set(null);
    this.draftId = null;

    this.showToast('ok', 'Saved.');
  }

  cancelEditor() {
    const id = this.editingId();

    // if cancel during new box creation -> remove the draft box
    if (id && this.draftId && id === this.draftId) {
      this.marks.set(this.marks().filter(m => m.id !== id));
    }

    this.editorOpen.set(false);
    this.editingId.set(null);
    this.draftId = null;
    this.tip.set(null);
  }

  removeMark(id: string) {
    this.marks.set(this.marks().filter(m => m.id !== id));
    this.tip.set(null);
    this.showToast('ok', 'Removed.');
  }

  // ---------- TOOLTIP ----------
  showTip(ev: MouseEvent, m: Mark) {
    if (this.editorOpen()) return;
    const text = (m.remark || '').trim();
    if (!text) return;

    const host = this.overlay?.nativeElement;
    if (!host) return;

    const r = host.getBoundingClientRect();
    const x = Math.min(host.clientWidth - 240, Math.max(10, ev.clientX - r.left + 12));
    const y = Math.min(host.clientHeight - 80, Math.max(10, ev.clientY - r.top + 12));

    this.tip.set({ show: true, x, y, text });
  }

  hideTip() {
    this.tip.set(null);
  }

  // ---------- PREVIEW helpers for SVG pen ----------
  strokeCssColor(c: HighlightColor) {
    if (c === 'yellow') return '#facc15';
    if (c === 'green') return '#22c55e';
    if (c === 'blue') return '#3b82f6';
    return '#ec4899';
  }

  // path in viewBox space 0..1000 so it scales with overlay automatically
  strokePath(s: PenStroke) {
    if (!s.pts || s.pts.length < 2) return '';
    const pts = s.pts.map(p => ({
      x: Math.max(0, Math.min(1, p.x)) * 1000,
      y: Math.max(0, Math.min(1, p.y)) * 1000,
    }));

    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 1; i < pts.length; i++) {
      d += ` L ${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)}`;
    }
    return d;
  }

  // ---------- DOWNLOAD (fixed) ----------
  private forceDownload(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);

    requestAnimationFrame(() => {
      a.click();
      a.remove();

      // fallback open (in case browser blocks auto-download)
      setTimeout(() => {
        try {
          window.open(url, '_blank', 'noopener,noreferrer');
        } catch {}
        setTimeout(() => URL.revokeObjectURL(url), 15000);
      }, 350);
    });
  }

  async downloadUpdatedPdf() {
    if (!this.pickedBytes) {
      this.showToast('bad', 'Pick a PDF first.');
      return;
    }
    if (!this.marks().length) {
      this.showToast('bad', 'No highlights yet.');
      return;
    }

    this.editorOpen.set(false);
    this.tip.set(null);

    this.busy.set(true);
    try {
      const pdfDoc = await PDFDocument.load(this.pickedBytes, { ignoreEncryption: true });
      const pages = pdfDoc.getPages();

      const colorMap: Record<HighlightColor, { r: number; g: number; b: number }> = {
        yellow: { r: 0.98, g: 0.82, b: 0.08 },
        green:  { r: 0.13, g: 0.77, b: 0.37 },
        blue:   { r: 0.23, g: 0.51, b: 0.96 },
        pink:   { r: 0.93, g: 0.28, b: 0.60 },
      };

      // draw boxes
      for (const m of this.marks()) {
        const page = pages[m.page - 1];
        if (!page) continue;

        const { width, height } = page.getSize();
        const c = colorMap[m.color];

        if (m.kind === 'box') {
          const x = m.x * width;
          const w = m.w * width;

          const yTop = m.y * height;
          const hPx = m.h * height;
          const y = height - (yTop + hPx);

          page.drawRectangle({
            x,
            y,
            width: w,
            height: hPx,
            color: rgb(c.r, c.g, c.b),
            opacity: 0.25,
            borderColor: rgb(c.r, c.g, c.b),
            borderWidth: 1,
          });

          const remark = (m.remark || '').trim();
          if (remark) {
            const text = remark.length > 120 ? remark.slice(0, 120) + '…' : remark;
            page.drawText(text, {
              x: x + 4,
              y: y + hPx + 4,
              size: 9,
              color: rgb(0.92, 0.92, 0.95),
              opacity: 0.95,
            });
          }
        }

        if (m.kind === 'pen') {
          if (m.pts.length < 2) continue;

          const pts = m.pts.map(p => ({
            x: Math.max(0, Math.min(1, p.x)) * width,
            y: height - (Math.max(0, Math.min(1, p.y)) * height),
          }));

          let d = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
          for (let i = 1; i < pts.length; i++) {
            d += ` L ${pts[i].x.toFixed(2)} ${pts[i].y.toFixed(2)}`;
          }

          // scale width (viewBox 1000 -> page min dimension)
          const minDim = Math.min(width, height);
          const strokeW = Math.max(2, (m.width / 1000) * minDim);

          page.drawSvgPath(d, {
            borderColor: rgb(c.r, c.g, c.b),
            borderWidth: strokeW,
            opacity: 0.25,
          });

          const remark = (m.remark || '').trim();
          if (remark) {
            // place remark near first point
            const text = remark.length > 120 ? remark.slice(0, 120) + '…' : remark;
            page.drawText(text, {
              x: pts[0].x + 6,
              y: pts[0].y + 6,
              size: 9,
              color: rgb(0.92, 0.92, 0.95),
              opacity: 0.95,
            });
          }
        }
      }

      const outBytes = await pdfDoc.save();
      const blob = new Blob([outBytes], { type: 'application/pdf' });

      const name =
        (this.fileName() || 'highlighted.pdf').replace(/\.pdf$/i, '') + '-highlighted.pdf';

      this.forceDownload(blob, name);
      this.showToast('ok', 'Export ready.');
    } catch (e) {
      console.error(e);
      this.showToast('bad', 'Download failed. Try a different PDF.');
    } finally {
      this.busy.set(false);
    }
  }

  resetAll(keepHelp = true) {
    const keep = keepHelp ? this.helpOpen() : false;

    this.helpOpen.set(keep);
    this.busy.set(false);

    this.file.set(null);
    this.fileName.set('');
    this.fileBytes.set(0);

    this.pageCount.set(0);
    this.pageNo.set(1);

    this.pdfJsDoc = null;
    this.pickedBytes = null;

    this.marks.set([]);
    this.boxMode.set(false);
    this.penMode.set(false);

    this.draftBox.set(null);
    this.tip.set(null);

    this.editorOpen.set(false);
    this.editingId.set(null);
    this.draftId = null;
    this.penDrawing = false;
    this.curPenId = null;
  }

  fmtBytes(n: number) {
    if (!n) return '';
    const units = ['B', 'KB', 'MB', 'GB'];
    let v = n;
    let i = 0;
    while (v >= 1024 && i < units.length - 1) {
      v /= 1024;
      i++;
    }
    return `${v.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
  }

  private showToast(kind: ToastKind, msg: string) {
    this.toast.set({ kind, msg });
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.set(null), 2600);
  }
}
