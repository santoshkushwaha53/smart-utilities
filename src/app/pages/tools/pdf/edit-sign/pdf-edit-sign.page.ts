import {
  AfterViewInit, Component, ElementRef, HostListener,
  OnDestroy, signal, ViewChild
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { PDFDocument, rgb, StandardFonts, degrees } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';

const PDFJS_WORKER_SRC = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url
).toString();
(pdfjsLib as any).GlobalWorkerOptions.workerSrc = PDFJS_WORKER_SRC;

export type Tool = 'select' | 'text' | 'highlight' | 'draw' | 'rect' | 'sign' | 'erase';

export type AnnotType = 'highlight' | 'text' | 'draw' | 'rect' | 'sign';

export interface Annot {
  id: string;
  page: number;     // 1-indexed
  type: AnnotType;
  // Fractional coords (0–1) of the render canvas at time of creation
  x: number; y: number;       // top-left or anchor
  x2?: number; y2?: number;   // bottom-right (rect / highlight)
  // Tool-specific
  text?: string;
  fontSize?: number;
  color?: string;
  strokeWidth?: number;
  points?: [number, number][]; // draw tool: fractional path points
  dataUrl?: string;             // sign tool: PNG data URL
}

const uid = () => Math.random().toString(16).slice(2) + Date.now().toString(16);

@Component({
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: './pdf-edit-sign.page.html',
  styleUrls: ['./pdf-edit-sign.page.scss'],
})
export class PdfEditSignPage implements AfterViewInit, OnDestroy {
  @ViewChild('renderCanvas') renderCanvasRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild('annotCanvas') annotCanvasRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild('sigCanvas') sigCanvasRef!: ElementRef<HTMLCanvasElement>;

  // File state
  file = signal<File | null>(null);
  pdfBytes = signal<Uint8Array | null>(null);
  pageCount = signal(0);
  currentPage = signal(1);
  rendering = signal(false);
  saving = signal(false);
  saveProgress = signal(0);
  savedUrl = signal<string | null>(null);
  savedName = signal<string>('');
  saveError = signal<string>('');

  // Tool state
  activeTool = signal<Tool>('select');
  textColor = signal('#000000');
  strokeColor = signal('#e74c3c');
  highlightColor = signal('#ffd700');
  fontSize = signal(14);
  strokeWidth = signal(3);

  // Annotations: pageIndex (1-based) → list
  private annotMap = new Map<number, Annot[]>();
  annotations = signal<Annot[]>([]);   // current page view

  // Image cache for signature annotations (avoids async onload issues)
  private imageCache = new Map<string, HTMLImageElement>();

  // In-progress drawing state (not persisted)
  private drawing = false;
  private dragStart: [number, number] = [0, 0];
  private currentPath: [number, number][] = [];

  // Drag-to-move (select tool)
  private dragAnnotId: string | null = null;
  private dragLastFrac: [number, number] = [0, 0];

  // Text input overlay
  showTextInput = signal(false);
  textInputValue = signal('');
  textInputX = signal(0);
  textInputY = signal(0);
  private pendingTextFrac: [number, number] = [0, 0];

  // Signature modal
  showSigModal = signal(false);
  private sigDrawing = false;
  private sigLastPt: [number, number] = [0, 0];
  private pendingSignFrac: [number, number] | null = null;

  // Internal pdf.js document cache
  private pdfDoc: any = null;
  private renderTask: any = null;
  private renderViewport: any = null;

  ngAfterViewInit() {}

  ngOnDestroy() {
    if (this.savedUrl()) URL.revokeObjectURL(this.savedUrl()!);
  }

  // ── File pick ────────────────────────────────────────
  async onPickFile(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0];
    if (!f || !/\.pdf$/i.test(f.name)) return;
    input.value = '';
    await this.loadFile(f);
  }

  async onDrop(ev: DragEvent) {
    ev.preventDefault();
    const f = ev.dataTransfer?.files[0];
    if (!f || !/\.pdf$/i.test(f.name)) return;
    await this.loadFile(f);
  }

  onDragOver(ev: DragEvent) { ev.preventDefault(); }

  private async loadFile(f: File) {
    this.file.set(f);
    this.annotMap.clear();
    this.annotations.set([]);
    this.currentPage.set(1);
    this.savedUrl.set(null);
    this.savedName.set('');

    const buf = await f.arrayBuffer();
    // Keep a separate copy for pdf-lib — pdfjs transfers the ArrayBuffer to its
    // worker (neutering it), so we must give each library its own buffer.
    this.pdfBytes.set(new Uint8Array(buf.slice(0)));
    this.pdfDoc = await (pdfjsLib as any).getDocument({ data: buf }).promise;
    this.pageCount.set(this.pdfDoc.numPages);

    setTimeout(() => this.renderPage(), 80);
  }

  // ── Page navigation ──────────────────────────────────
  goPage(n: number) {
    const p = Math.max(1, Math.min(this.pageCount(), n));
    this.currentPage.set(p);
    this.annotations.set(this.annotMap.get(p) || []);
    setTimeout(() => this.renderPage(), 20);
  }

  prevPage() { this.goPage(this.currentPage() - 1); }
  nextPage() { this.goPage(this.currentPage() + 1); }

  setTool(t: Tool) {
    this.activeTool.set(t);
    this.showTextInput.set(false);
    if (t === 'sign') {
      // Tool set — user will click on canvas to place
    }
    this.updateAnnotOverlay();
  }

  // ── Canvas rendering ─────────────────────────────────
  private get rc(): HTMLCanvasElement { return this.renderCanvasRef?.nativeElement; }
  private get ac(): HTMLCanvasElement { return this.annotCanvasRef?.nativeElement; }

  private async renderPage() {
    if (!this.pdfDoc || !this.rc) return;
    if (this.renderTask) { try { this.renderTask.cancel(); } catch {} }

    this.rendering.set(true);
    const page = await this.pdfDoc.getPage(this.currentPage());
    const container = this.rc.parentElement!;
    const availW = Math.max(400, container.clientWidth - 4);
    const vpBase = page.getViewport({ scale: 1 });
    const scale = availW / vpBase.width;
    this.renderViewport = page.getViewport({ scale });

    const w = Math.floor(this.renderViewport.width);
    const h = Math.floor(this.renderViewport.height);

    this.rc.width = w; this.rc.height = h;
    this.ac.width = w; this.ac.height = h;

    const ctx = this.rc.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);

    this.renderTask = page.render({ canvasContext: ctx, viewport: this.renderViewport });
    try { await this.renderTask.promise; } catch {}

    this.rendering.set(false);
    this.updateAnnotOverlay();
  }

  private updateAnnotOverlay() {
    const ac = this.ac;
    if (!ac) return;
    const ctx = ac.getContext('2d')!;
    ctx.clearRect(0, 0, ac.width, ac.height);
    const annots = this.annotations();
    for (const a of annots) this.drawAnnot(ctx, a, ac.width, ac.height);
  }

  private drawAnnot(ctx: CanvasRenderingContext2D, a: Annot, cw: number, ch: number) {
    const x = a.x * cw, y = a.y * ch;
    const x2 = (a.x2 ?? a.x) * cw, y2 = (a.y2 ?? a.y) * ch;
    const w = x2 - x, h = y2 - y;

    ctx.save();
    switch (a.type) {
      case 'highlight':
        ctx.globalAlpha = 0.40;
        ctx.fillStyle = a.color || '#ffd700';
        ctx.fillRect(x, y, w, h);
        ctx.globalAlpha = 1;
        break;
      case 'rect':
        ctx.strokeStyle = a.color || '#e74c3c';
        ctx.lineWidth = a.strokeWidth || 2;
        ctx.strokeRect(x, y, w, h);
        break;
      case 'text':
        ctx.font = `${a.fontSize || 14}px Arial, sans-serif`;
        ctx.fillStyle = a.color || '#000000';
        ctx.textBaseline = 'top';
        ctx.fillText(a.text || '', x, y);
        break;
      case 'draw':
        if (a.points && a.points.length > 1) {
          ctx.strokeStyle = a.color || '#e74c3c';
          ctx.lineWidth = a.strokeWidth || 3;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(a.points[0][0] * cw, a.points[0][1] * ch);
          for (let i = 1; i < a.points.length; i++) {
            ctx.lineTo(a.points[i][0] * cw, a.points[i][1] * ch);
          }
          ctx.stroke();
        }
        break;
      case 'sign':
        if (a.dataUrl) {
          const cached = this.imageCache.get(a.dataUrl);
          if (cached) {
            ctx.drawImage(cached, x, y, w || 200, h || 80);
          } else {
            // Fallback: load and cache, then re-render (should not happen normally)
            const img = new Image();
            img.onload = () => { this.imageCache.set(a.dataUrl!, img); this.updateAnnotOverlay(); };
            img.src = a.dataUrl;
          }
        }
        break;
    }
    ctx.restore();
  }

  // ── Canvas mouse events ──────────────────────────────
  onCanvasMouseDown(ev: MouseEvent) {
    const [fx, fy] = this.canvasFrac(ev);
    const tool = this.activeTool();
    this.showTextInput.set(false);

    if (tool === 'erase') {
      this.eraseAt(fx, fy);
      return;
    }
    if (tool === 'select') {
      // Find topmost annotation at click position and start drag
      const annots = this.annotations();
      for (let i = annots.length - 1; i >= 0; i--) {
        const a = annots[i];
        const ax1 = Math.min(a.x, a.x2 ?? a.x);
        const ay1 = Math.min(a.y, a.y2 ?? a.y);
        const ax2 = Math.max(a.x, a.x2 ?? a.x);
        const ay2 = Math.max(a.y, a.y2 ?? a.y);
        const hit = fx >= ax1 - 0.02 && fx <= ax2 + 0.02 && fy >= ay1 - 0.02 && fy <= ay2 + 0.02;
        if (hit) {
          this.dragAnnotId = a.id;
          this.dragLastFrac = [fx, fy];
          this.drawing = true;
          break;
        }
      }
      return;
    }
    if (tool === 'text') {
      this.pendingTextFrac = [fx, fy];
      this.textInputX.set(ev.offsetX);
      this.textInputY.set(ev.offsetY);
      this.textInputValue.set('');
      this.showTextInput.set(true);
      return;
    }
    if (tool === 'sign') {
      this.pendingSignFrac = [fx, fy];
      this.showSigModal.set(true);
      setTimeout(() => this.initSigCanvas(), 60);
      return;
    }

    this.drawing = true;
    this.dragStart = [fx, fy];
    this.currentPath = [[fx, fy]];
  }

  onCanvasMouseMove(ev: MouseEvent) {
    if (!this.drawing) return;
    const [fx, fy] = this.canvasFrac(ev);
    const tool = this.activeTool();

    // Select-mode drag: move annotation
    if (tool === 'select' && this.dragAnnotId) {
      const dx = fx - this.dragLastFrac[0];
      const dy = fy - this.dragLastFrac[1];
      this.dragLastFrac = [fx, fy];
      const page = this.currentPage();
      const updated = (this.annotMap.get(page) || []).map(a => {
        if (a.id !== this.dragAnnotId) return a;
        return {
          ...a,
          x: a.x + dx, y: a.y + dy,
          x2: a.x2 !== undefined ? a.x2 + dx : undefined,
          y2: a.y2 !== undefined ? a.y2 + dy : undefined,
          points: a.points?.map(([px, py]) => [px + dx, py + dy] as [number, number]),
        };
      });
      this.annotMap.set(page, updated);
      this.annotations.set(updated);
      this.updateAnnotOverlay();
      return;
    }

    const ac = this.ac;
    const ctx = ac.getContext('2d')!;

    if (tool === 'draw') {
      this.currentPath.push([fx, fy]);
      // Live draw
      ctx.clearRect(0, 0, ac.width, ac.height);
      const annots = this.annotations();
      for (const a of annots) this.drawAnnot(ctx, a, ac.width, ac.height);
      // Draw current stroke
      ctx.save();
      ctx.strokeStyle = this.strokeColor();
      ctx.lineWidth = this.strokeWidth();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(this.currentPath[0][0] * ac.width, this.currentPath[0][1] * ac.height);
      for (const pt of this.currentPath) ctx.lineTo(pt[0] * ac.width, pt[1] * ac.height);
      ctx.stroke();
      ctx.restore();
    } else if (tool === 'highlight' || tool === 'rect') {
      // Live rectangle preview
      ctx.clearRect(0, 0, ac.width, ac.height);
      const annots = this.annotations();
      for (const a of annots) this.drawAnnot(ctx, a, ac.width, ac.height);
      const sx = this.dragStart[0] * ac.width, sy = this.dragStart[1] * ac.height;
      const ex = fx * ac.width, ey = fy * ac.height;
      ctx.save();
      if (tool === 'highlight') {
        ctx.globalAlpha = 0.4;
        ctx.fillStyle = this.highlightColor();
        ctx.fillRect(sx, sy, ex - sx, ey - sy);
      } else {
        ctx.strokeStyle = this.strokeColor();
        ctx.lineWidth = this.strokeWidth();
        ctx.strokeRect(sx, sy, ex - sx, ey - sy);
      }
      ctx.restore();
    }
  }

  onCanvasMouseUp(ev: MouseEvent) {
    if (!this.drawing) return;
    this.drawing = false;
    // End drag
    if (this.dragAnnotId) { this.dragAnnotId = null; return; }
    const [fx, fy] = this.canvasFrac(ev);
    const tool = this.activeTool();
    const page = this.currentPage();

    let annot: Annot | null = null;

    if (tool === 'highlight') {
      const [sx, sy] = this.dragStart;
      if (Math.abs(fx - sx) > 0.005 || Math.abs(fy - sy) > 0.005) {
        annot = {
          id: uid(), page, type: 'highlight',
          x: Math.min(sx, fx), y: Math.min(sy, fy),
          x2: Math.max(sx, fx), y2: Math.max(sy, fy),
          color: this.highlightColor(),
        };
      }
    } else if (tool === 'rect') {
      const [sx, sy] = this.dragStart;
      if (Math.abs(fx - sx) > 0.005 || Math.abs(fy - sy) > 0.005) {
        annot = {
          id: uid(), page, type: 'rect',
          x: Math.min(sx, fx), y: Math.min(sy, fy),
          x2: Math.max(sx, fx), y2: Math.max(sy, fy),
          color: this.strokeColor(), strokeWidth: this.strokeWidth(),
        };
      }
    } else if (tool === 'draw' && this.currentPath.length > 1) {
      annot = {
        id: uid(), page, type: 'draw',
        x: 0, y: 0,
        points: [...this.currentPath],
        color: this.strokeColor(), strokeWidth: this.strokeWidth(),
      };
    }

    if (annot) this.pushAnnot(annot);
    this.currentPath = [];
    this.updateAnnotOverlay();
  }

  @HostListener('document:mouseup')
  onGlobalMouseUp() {
    if (this.drawing) {
      this.drawing = false;
      this.dragAnnotId = null;
      this.updateAnnotOverlay();
    }
  }

  // ── Text input ───────────────────────────────────────
  commitText() {
    const text = this.textInputValue().trim();
    if (text) {
      const [fx, fy] = this.pendingTextFrac;
      const annot: Annot = {
        id: uid(), page: this.currentPage(), type: 'text',
        x: fx, y: fy, text, fontSize: this.fontSize(), color: this.textColor(),
      };
      this.pushAnnot(annot);
    }
    this.showTextInput.set(false);
    this.updateAnnotOverlay();
  }

  cancelText() { this.showTextInput.set(false); }

  // ── Signature modal ──────────────────────────────────
  openSigModal() { this.showSigModal.set(true); setTimeout(() => this.initSigCanvas(), 50); }

  initSigCanvas() {
    const sc = this.sigCanvasRef?.nativeElement;
    if (!sc) return;
    const ctx = sc.getContext('2d')!;
    // Clear to transparent — CSS provides the visual background
    ctx.clearRect(0, 0, sc.width, sc.height);
    // Guide line only (no white fill, so captured PNG is transparent)
    ctx.strokeStyle = 'rgba(173,181,189,0.6)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(20, sc.height / 2); ctx.lineTo(sc.width - 20, sc.height / 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(173,181,189,0.7)'; ctx.font = '13px Arial';
    ctx.textAlign = 'center'; ctx.fillText('Sign here', sc.width / 2, sc.height / 2 - 14);
    ctx.textAlign = 'start';
  }

  onSigMouseDown(ev: MouseEvent) {
    this.sigDrawing = true;
    this.sigLastPt = this.sigPt(ev);
    const ctx = this.sigCanvasRef.nativeElement.getContext('2d')!;
    ctx.beginPath(); ctx.moveTo(this.sigLastPt[0], this.sigLastPt[1]);
  }

  onSigMouseMove(ev: MouseEvent) {
    if (!this.sigDrawing) return;
    const pt = this.sigPt(ev);
    const sc = this.sigCanvasRef.nativeElement;
    const ctx = sc.getContext('2d')!;
    ctx.strokeStyle = '#1a1a2e';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(this.sigLastPt[0], this.sigLastPt[1]);
    ctx.lineTo(pt[0], pt[1]);
    ctx.stroke();
    this.sigLastPt = pt;
  }

  onSigMouseUp() { this.sigDrawing = false; }

  onSigTouchStart(ev: TouchEvent) {
    ev.preventDefault();
    const touch = ev.touches[0];
    const rect = this.sigCanvasRef.nativeElement.getBoundingClientRect();
    this.sigLastPt = [touch.clientX - rect.left, touch.clientY - rect.top];
    this.sigDrawing = true;
  }

  onSigTouchMove(ev: TouchEvent) {
    ev.preventDefault();
    if (!this.sigDrawing) return;
    const touch = ev.touches[0];
    const rect = this.sigCanvasRef.nativeElement.getBoundingClientRect();
    const pt: [number, number] = [touch.clientX - rect.left, touch.clientY - rect.top];
    const sc = this.sigCanvasRef.nativeElement;
    const ctx = sc.getContext('2d')!;
    ctx.strokeStyle = '#1a1a2e';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(this.sigLastPt[0], this.sigLastPt[1]);
    ctx.lineTo(pt[0], pt[1]);
    ctx.stroke();
    this.sigLastPt = pt;
  }

  onSigTouchEnd() { this.sigDrawing = false; }

  clearSig() { this.initSigCanvas(); }

  applySignature() {
    const sc = this.sigCanvasRef?.nativeElement;
    if (!sc) return;
    const dataUrl = sc.toDataURL('image/png');
    this.showSigModal.set(false);

    // Push annotation IMMEDIATELY so it's in annotMap before any save attempt
    const [fx, fy] = this.pendingSignFrac || [0.3, 0.7];
    const ac = this.ac;
    const annot: Annot = {
      id: uid(), page: this.currentPage(), type: 'sign',
      x: fx, y: fy,
      x2: fx + 200 / (ac?.width || 800),
      y2: fy + 80 / (ac?.height || 1000),
      dataUrl,
    };
    this.pushAnnot(annot);
    this.pendingSignFrac = null;

    // Load image into cache; when ready, re-render overlay so signature becomes visible
    const img = new Image();
    img.onload = () => {
      this.imageCache.set(dataUrl, img);
      this.updateAnnotOverlay();
    };
    img.src = dataUrl;
  }

  exportSig() {
    const sc = this.sigCanvasRef?.nativeElement;
    if (!sc) return;
    const url = sc.toDataURL('image/png');
    const a = Object.assign(document.createElement('a'), { href: url, download: 'signature.png' });
    document.body.appendChild(a); a.click(); a.remove();
  }

  cancelSig() { this.showSigModal.set(false); this.pendingSignFrac = null; }

  // ── Undo / Clear ─────────────────────────────────────
  undoLast() {
    const page = this.currentPage();
    const arr = [...(this.annotMap.get(page) || [])];
    arr.pop();
    this.annotMap.set(page, arr);
    this.annotations.set(arr);
    this.updateAnnotOverlay();
  }

  clearPage() {
    const page = this.currentPage();
    this.annotMap.set(page, []);
    this.annotations.set([]);
    this.updateAnnotOverlay();
  }

  clearAll() {
    this.annotMap.clear();
    this.annotations.set([]);
    this.updateAnnotOverlay();
  }

  get hasAnnots(): boolean {
    for (const v of this.annotMap.values()) if (v.length) return true;
    return false;
  }

  // ── Save PDF ─────────────────────────────────────────
  async savePdf() {
    const bytes = this.pdfBytes();
    if (!bytes) return;
    this.saving.set(true);
    this.saveProgress.set(0);
    this.saveError.set('');
    if (this.savedUrl()) { URL.revokeObjectURL(this.savedUrl()!); this.savedUrl.set(null); }

    try {
      // Try standard load first; fall back to ignoreEncryption for protected PDFs
      let pdfDoc: PDFDocument;
      try {
        pdfDoc = await PDFDocument.load(bytes);
      } catch {
        pdfDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
      }

      const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
      const pages = pdfDoc.getPages();
      const totalAnnotated = [...this.annotMap.values()].filter(a => a.length).length || 1;
      let processed = 0;

      for (const [pageNum, annots] of this.annotMap.entries()) {
        if (!annots.length) continue;
        const page = pages[pageNum - 1];
        if (!page) continue;
        const { width: pdfW, height: pdfH } = page.getSize();

        for (const a of annots) {
          // Fractional canvas coords → PDF coords (Y flipped: PDF origin is bottom-left)
          const pdfX  = a.x  * pdfW;
          const pdfY  = pdfH - a.y  * pdfH;   // top edge in PDF coords
          const pdfX2 = (a.x2 ?? a.x) * pdfW;
          const pdfY2 = pdfH - (a.y2 ?? a.y) * pdfH;  // bottom edge in PDF coords
          const rW = Math.abs(pdfX2 - pdfX);
          const rH = Math.abs(pdfY  - pdfY2);

          try {
            switch (a.type) {
              case 'highlight': {
                const c = this.hexToRgb(a.color || '#ffd700');
                page.drawRectangle({ x: Math.min(pdfX, pdfX2), y: Math.min(pdfY, pdfY2), width: rW, height: rH, color: rgb(c[0], c[1], c[2]), opacity: 0.40 });
                break;
              }
              case 'rect': {
                const c = this.hexToRgb(a.color || '#e74c3c');
                page.drawRectangle({ x: Math.min(pdfX, pdfX2), y: Math.min(pdfY, pdfY2), width: rW, height: rH, borderColor: rgb(c[0], c[1], c[2]), borderWidth: a.strokeWidth || 2, opacity: 0 });
                break;
              }
              case 'text': {
                const c = this.hexToRgb(a.color || '#000000');
                const safeText = (a.text || '').replace(/[^\x00-\x7F]/g, '?');
                page.drawText(safeText, {
                  x: pdfX, y: pdfY2 + 2,   // pdfY2 is lower Y (closer to bottom) → text baseline
                  size: a.fontSize || 14, font,
                  color: rgb(c[0], c[1], c[2]),
                });
                break;
              }
              case 'draw': {
                if (a.points && a.points.length > 1) {
                  const c = this.hexToRgb(a.color || '#e74c3c');
                  for (let i = 0; i < a.points.length - 1; i++) {
                    const p1 = a.points[i], p2 = a.points[i + 1];
                    page.drawLine({
                      start: { x: p1[0] * pdfW, y: pdfH - p1[1] * pdfH },
                      end:   { x: p2[0] * pdfW, y: pdfH - p2[1] * pdfH },
                      thickness: a.strokeWidth || 3,
                      color: rgb(c[0], c[1], c[2]),
                    });
                  }
                }
                break;
              }
              case 'sign': {
                if (a.dataUrl && rW > 0 && rH > 0) {
                  // Decode base64 data URL → raw bytes
                  const b64 = a.dataUrl.replace(/^data:image\/[^;]+;base64,/, '');
                  const bin = atob(b64);
                  const pngBytes = new Uint8Array(bin.length);
                  for (let i = 0; i < bin.length; i++) pngBytes[i] = bin.charCodeAt(i);
                  const img = await pdfDoc.embedPng(pngBytes);
                  page.drawImage(img, { x: Math.min(pdfX, pdfX2), y: Math.min(pdfY, pdfY2), width: rW, height: rH });
                }
                break;
              }
            }
          } catch (annotErr) {
            console.warn('Annotation render error (skipped):', annotErr);
          }
        }
        processed++;
        this.saveProgress.set(Math.round((processed / totalAnnotated) * 88));
      }

      this.saveProgress.set(95);
      const outBytes = await pdfDoc.save();
      const blob = new Blob([outBytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const name = (this.file()?.name || 'document').replace(/\.pdf$/i, '') + '.edited.pdf';
      this.savedUrl.set(url);
      this.savedName.set(name);
      this.saveProgress.set(100);

      // Auto-download immediately
      setTimeout(() => this.downloadSaved(), 200);
    } catch (e: any) {
      console.error('Save failed:', e);
      this.saveError.set(e?.message || 'Save failed — the PDF may be protected or corrupted.');
    } finally {
      this.saving.set(false);
    }
  }

  downloadSaved() {
    const url = this.savedUrl();
    if (!url) return;
    const a = Object.assign(document.createElement('a'), { href: url, download: this.savedName() });
    document.body.appendChild(a); a.click(); a.remove();
  }

  // ── Helpers ──────────────────────────────────────────
  private canvasFrac(ev: MouseEvent): [number, number] {
    const ac = this.ac;
    if (!ac) return [0, 0];
    const rect = ac.getBoundingClientRect();
    return [
      Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width)),
      Math.max(0, Math.min(1, (ev.clientY - rect.top) / rect.height)),
    ];
  }

  private sigPt(ev: MouseEvent): [number, number] {
    const sc = this.sigCanvasRef?.nativeElement;
    if (!sc) return [0, 0];
    const rect = sc.getBoundingClientRect();
    return [ev.clientX - rect.left, ev.clientY - rect.top];
  }

  private pushAnnot(a: Annot) {
    const p = a.page;
    const arr = [...(this.annotMap.get(p) || []), a];
    this.annotMap.set(p, arr);
    if (p === this.currentPage()) this.annotations.set(arr);
  }

  private eraseAt(fx: number, fy: number) {
    const page = this.currentPage();
    const arr = (this.annotMap.get(page) || []).filter(a => {
      const inX = fx >= a.x - 0.02 && fx <= (a.x2 ?? a.x) + 0.02;
      const inY = fy >= a.y - 0.02 && fy <= (a.y2 ?? a.y) + 0.02;
      return !(inX && inY);
    });
    this.annotMap.set(page, arr);
    this.annotations.set(arr);
    this.updateAnnotOverlay();
  }

  private hexToRgb(hex: string): [number, number, number] {
    const h = hex.replace('#', '');
    return [
      parseInt(h.slice(0, 2), 16) / 255,
      parseInt(h.slice(2, 4), 16) / 255,
      parseInt(h.slice(4, 6), 16) / 255,
    ];
  }

  get pageNums(): number[] {
    return Array.from({ length: this.pageCount() }, (_, i) => i + 1);
  }

  get totalAnnotCount(): number {
    let n = 0;
    for (const v of this.annotMap.values()) n += v.length;
    return n;
  }

  @HostListener('window:resize')
  onResize() {
    if (this.file()) setTimeout(() => this.renderPage(), 100);
  }
}
