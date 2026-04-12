import { CommonModule } from "@angular/common";
import {
  Component,
  ElementRef,
  ViewChild,
  signal,
  computed,
  AfterViewInit,
  OnDestroy,
} from "@angular/core";
import { RouterLink } from "@angular/router";
import { PDFJS_LEGACY_WORKER_SRC } from "../../../../core/pdf/pdfjs-worker";

import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import { PDFDocument, rgb, StandardFonts, degrees } from "pdf-lib";

type ToastKind = "ok" | "bad";
type Toast = { kind: ToastKind; msg: string };

type HighlightColor = "yellow" | "green" | "blue" | "pink";

type BoxHighlight = {
  id: string;
  kind: "box";
  page: number;
  x: number;
  y: number;
  w: number;
  h: number;
  remark: string;
  color: HighlightColor;
};

type PenStroke = {
  id: string;
  kind: "pen";
  page: number;
  color: HighlightColor;
  width: number;
  pts: { x: number; y: number }[];
  remark: string;
};

type Mark = BoxHighlight | PenStroke;

(pdfjsLib as any).GlobalWorkerOptions.workerSrc = PDFJS_LEGACY_WORKER_SRC;

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: "./pdf-highlight.page.html",
  styleUrls: ["./pdf-highlight.page.scss"],
})
export class PdfHighlightPage implements AfterViewInit, OnDestroy {
  helpOpen = signal(false);
  busy = signal(false);

  file = signal<File | null>(null);
  fileName = signal("");
  fileBytes = signal<number>(0);

  pageCount = signal<number>(0);
  pageNo = signal<number>(1);

  currentColor = signal<HighlightColor>("yellow");

  boxMode = signal(false);
  penMode = signal(false);
  penWidth = signal(24);
  pickedReady = signal(false);

  eraserMode = signal(false);

  editorOpen = signal(false);
  editingId = signal<string | null>(null);
  editorRemark = signal("");
  editorColor = signal<HighlightColor>("yellow");
  private draftId: string | null = null;

  private pickedBytes: Uint8Array | null = null;
  private pdfJsDoc: any = null;

  @ViewChild("frame", { static: false }) frame?: ElementRef<HTMLDivElement>;
  @ViewChild("canvas", { static: false }) canvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild("overlay", { static: false }) overlay?: ElementRef<HTMLDivElement>;

  marks = signal<Mark[]>([]);
  draftBox = signal<{ x: number; y: number; w: number; h: number } | null>(null);
  tip = signal<{ x: number; y: number; text: string } | null>(null);

  toast = signal<Toast | null>(null);
  private toastTimer: any = null;

  canPrev = computed(() => this.pageNo() > 1 && !this.busy());
  canNext = computed(() => this.pageNo() < this.pageCount() && !this.busy());

  pageBoxes = computed(() =>
    this.marks().filter((m): m is BoxHighlight => m.kind === "box" && m.page === this.pageNo())
  );

  pageStrokes = computed(() =>
    this.marks().filter((m): m is PenStroke => m.kind === "pen" && m.page === this.pageNo())
  );

  exportUrl = signal<string | null>(null);
  exportName = signal<string>("edited.pdf");
  private exportBytes: Uint8Array | null = null;
  exportBytesReady = computed(() => !!this.exportBytes);

  processModalOpen = signal(false);
  processDone = signal(false);
  statusText = signal("");

  wmEnabled = signal(false);
  wmText = signal("CONFIDENTIAL");
  wmOpacity = signal(0.38);
  wmRotate = signal(-25);
  wmX = signal(0.5);
  wmY = signal(0.5);
  wmSize = signal(52);

  canExport = computed(() => !!this.pickedBytes && (this.marks().length > 0 || this.wmEnabled()));

  private wmDragging = false;
  private wmPointerId: number | null = null;

  private activePointerId: number | null = null;

  private dragging = false;
  private startX = 0;
  private startY = 0;

  private penDrawing = false;
  private curPenId: string | null = null;
  private lastPenPt: { x: number; y: number } | null = null;

  private ro?: ResizeObserver;
  private renderQueued = false;

  ngAfterViewInit(): void {
    const frame = this.frame?.nativeElement;
    if (frame && "ResizeObserver" in window) {
      this.ro = new ResizeObserver(() => this.queueRender());
      this.ro.observe(frame);
    }
  }

  ngOnDestroy(): void {
    try {
      this.ro?.disconnect();
    } catch {}
    this.ro = undefined;
    this.clearExport();
  }

  toggleEraser() {
    const next = !this.eraserMode();
    this.eraserMode.set(next);
    if (next) {
      this.boxMode.set(false);
      this.penMode.set(false);
    }
    this.tip.set(null);
  }

  toggleBoxMode() {
    this.tip.set(null);
    this.draftBox.set(null);
    this.editorOpen.set(false);

    const next = !this.boxMode();
    this.boxMode.set(next);
    if (next) {
      this.penMode.set(false);
      this.eraserMode.set(false);
    }
  }

  togglePenMode() {
    this.tip.set(null);
    this.draftBox.set(null);
    this.editorOpen.set(false);

    const next = !this.penMode();
    this.penMode.set(next);
    if (next) {
      this.boxMode.set(false);
      this.eraserMode.set(false);
    }
  }

  incPenWidth() {
    this.penWidth.set(Math.min(80, this.penWidth() + 6));
    this.clearExport();
  }

  decPenWidth() {
    this.penWidth.set(Math.max(8, this.penWidth() - 6));
    this.clearExport();
  }

  toggleWatermark() {
    this.wmEnabled.set(!this.wmEnabled());
    this.clearExport();
    this.showToast("ok", this.wmEnabled() ? "Watermark enabled. Drag it to position." : "Watermark off.");
  }

  cycleWatermarkText() {
    const cur = this.wmText().trim().toUpperCase();
    const next = cur === "CONFIDENTIAL" ? "DRAFT" : cur === "DRAFT" ? "SAMPLE" : "CONFIDENTIAL";
    this.wmText.set(next);
    this.clearExport();
    this.showToast("ok", `Watermark: ${next}`);
  }

  private queueRender() {
    if (this.renderQueued) return;
    this.renderQueued = true;
    requestAnimationFrame(() => {
      this.renderQueued = false;
      this.renderPage();
    });
  }

  clearExport() {
    const u = this.exportUrl();
    if (u) URL.revokeObjectURL(u);
    this.exportUrl.set(null);
    this.exportBytes = null;
  }

  async onPick(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0] || null;

    this.resetAll(false);
    if (!f) return;

    if (!/\.pdf$/i.test(f.name) && f.type !== "application/pdf") {
      this.showToast("bad", "Please choose a PDF file.");
      return;
    }

    this.file.set(f);
    this.fileName.set(f.name);
    this.fileBytes.set(f.size);

    this.busy.set(true);
    try {
      const buf = await f.arrayBuffer();

      // Separate copies for export and viewer
      this.pickedBytes = new Uint8Array(buf.slice(0));
      this.pickedReady.set(true);

      const viewerBytes = new Uint8Array(buf.slice(0));
      const task = (pdfjsLib as any).getDocument({ data: viewerBytes });
      this.pdfJsDoc = await task.promise;

      this.pageCount.set(this.pdfJsDoc.numPages || 0);
      this.pageNo.set(1);

      this.queueRender();
      this.showToast("ok", "PDF loaded. Turn on Box/Pen/Watermark.");
    } catch (e) {
      console.error(e);
      this.showToast("bad", "Could not open this PDF. Try another file.");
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
    const ctx = canvas.getContext("2d");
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
    this.queueRender();
  }

  next() {
    if (!this.canNext()) return;
    this.pageNo.set(this.pageNo() + 1);
    this.queueRender();
  }

  openDefaultColorPicker() {
    this.tip.set(null);
    this.draftId = null;
    this.editingId.set(null);
    this.editorRemark.set("");
    this.editorColor.set(this.currentColor());
    this.editorOpen.set(true);
  }

  wmDragDown(ev: PointerEvent) {
    const host = this.overlay?.nativeElement;
    if (!host || !this.wmEnabled() || this.busy()) return;

    this.wmDragging = true;
    this.wmPointerId = ev.pointerId;

    try {
      (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);
    } catch {}

    ev.preventDefault();
    ev.stopPropagation();

    const move = (e: PointerEvent) => {
      if (!this.wmDragging || this.wmPointerId !== e.pointerId) return;

      const r = host.getBoundingClientRect();
      const nx = (e.clientX - r.left) / host.clientWidth;
      const ny = (e.clientY - r.top) / host.clientHeight;

      this.wmX.set(Math.max(0, Math.min(1, nx)));
      this.wmY.set(Math.max(0, Math.min(1, ny)));
      this.clearExport();
    };

    const up = (e: PointerEvent) => {
      if (this.wmPointerId !== e.pointerId) return;
      this.wmDragging = false;
      this.wmPointerId = null;
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
    };

    window.addEventListener("pointermove", move, { passive: false, capture: true } as any);
    window.addEventListener("pointerup", up, { passive: true, capture: true } as any);
  }

  onPointerDown(ev: PointerEvent) {
    if (this.busy() || this.editorOpen()) return;
    if (!this.boxMode() && !this.penMode() && !this.eraserMode()) return;
    if (this.activePointerId !== null) return;

    this.activePointerId = ev.pointerId;

    const host = this.overlay?.nativeElement;
    if (!host) return;

    try {
      host.setPointerCapture(ev.pointerId);
    } catch {}

    ev.preventDefault();

    if (this.eraserMode()) {
      this.eraseAtEvent(ev);
      return;
    }

    if (this.penMode()) this.penDown(ev);
    else this.boxDown(ev);
  }

  onPointerMove(ev: PointerEvent) {
    if (this.activePointerId !== ev.pointerId) return;
    ev.preventDefault();

    if (this.eraserMode()) {
      this.eraseAtEvent(ev);
      return;
    }

    if (this.penMode()) this.penMove(ev);
    else this.boxMove(ev);
  }

  onPointerUp(ev: PointerEvent) {
    if (this.activePointerId !== ev.pointerId) return;
    this.activePointerId = null;
    ev.preventDefault();

    if (this.eraserMode()) return;
    if (this.penMode()) this.penUp();
    else this.boxUp();
  }

  onMarkTap(ev: PointerEvent, m: Mark) {
    if (ev.pointerType !== "touch") return;
    const text = (m.remark || "").trim();
    if (!text) return;

    const host = this.overlay?.nativeElement;
    if (!host) return;

    const r = host.getBoundingClientRect();
    const x = Math.min(host.clientWidth - 240, Math.max(10, ev.clientX - r.left + 12));
    const y = Math.min(host.clientHeight - 80, Math.max(10, ev.clientY - r.top + 12));
    this.tip.set({ x, y, text });
    setTimeout(() => this.tip.set(null), 1600);
  }

  private eraseAtEvent(ev: PointerEvent) {
    const host = this.overlay?.nativeElement;
    if (!host) return;

    const r = host.getBoundingClientRect();
    const nx = (ev.clientX - r.left) / host.clientWidth;
    const ny = (ev.clientY - r.top) / host.clientHeight;

    const page = this.pageNo();
    const all = this.marks();

    let removedId: string | null = null;

    for (const m of all) {
      if (m.page !== page || m.kind !== "box") continue;
      if (nx >= m.x && nx <= m.x + m.w && ny >= m.y && ny <= m.y + m.h) {
        removedId = m.id;
        break;
      }
    }

    if (!removedId) {
      const thr = 0.02;
      for (const m of all) {
        if (m.page !== page || m.kind !== "pen" || !m.pts || m.pts.length < 2) continue;
        for (let i = 1; i < m.pts.length; i++) {
          const a = m.pts[i - 1];
          const b = m.pts[i];
          const d = this.distPointToSeg(nx, ny, a.x, a.y, b.x, b.y);
          if (d <= thr) {
            removedId = m.id;
            break;
          }
        }
        if (removedId) break;
      }
    }

    if (removedId) {
      this.marks.set(this.marks().filter((m) => m.id !== removedId));
      this.clearExport();
    }
  }

  private distPointToSeg(px: number, py: number, x1: number, y1: number, x2: number, y2: number) {
    const vx = x2 - x1;
    const vy = y2 - y1;
    const wx = px - x1;
    const wy = py - y1;
    const c1 = vx * wx + vy * wy;
    if (c1 <= 0) return Math.hypot(px - x1, py - y1);
    const c2 = vx * vx + vy * vy;
    if (c2 <= c1) return Math.hypot(px - x2, py - y2);
    const t = c1 / c2;
    const bx = x1 + t * vx;
    const by = y1 + t * vy;
    return Math.hypot(px - bx, py - by);
  }

  private boxDown(ev: PointerEvent) {
    const host = this.overlay?.nativeElement;
    if (!host) return;

    this.tip.set(null);
    this.dragging = true;

    const r = host.getBoundingClientRect();
    this.startX = ev.clientX - r.left;
    this.startY = ev.clientY - r.top;

    this.draftBox.set({ x: this.startX, y: this.startY, w: 0, h: 0 });
  }

  private boxMove(ev: PointerEvent) {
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

  private boxUp() {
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

    const temp: BoxHighlight = {
      id,
      kind: "box",
      page: this.pageNo(),
      x: d.x / W,
      y: d.y / H,
      w: d.w / W,
      h: d.h / H,
      remark: "",
      color: this.currentColor(),
    };

    this.marks.set([temp, ...this.marks()]);
    this.draftBox.set(null);
    this.editMark(temp, true);
    this.clearExport();
  }

  private penDown(ev: PointerEvent) {
    const host = this.overlay?.nativeElement;
    if (!host) return;

    const r = host.getBoundingClientRect();
    const x = (ev.clientX - r.left) / host.clientWidth;
    const y = (ev.clientY - r.top) / host.clientHeight;

    this.tip.set(null);
    this.penDrawing = true;

    const id = crypto?.randomUUID?.() ?? String(Date.now());
    this.curPenId = id;
    this.lastPenPt = { x, y };

    const s: PenStroke = {
      id,
      kind: "pen",
      page: this.pageNo(),
      color: this.currentColor(),
      width: this.penWidth(),
      pts: [{ x, y }],
      remark: "",
    };

    this.marks.set([s, ...this.marks()]);
    this.clearExport();
  }

  private penMove(ev: PointerEvent) {
    if (!this.penDrawing) return;

    const host = this.overlay?.nativeElement;
    if (!host) return;

    const r = host.getBoundingClientRect();
    const x = (ev.clientX - r.left) / host.clientWidth;
    const y = (ev.clientY - r.top) / host.clientHeight;

    const id = this.curPenId;
    if (!id) return;

    const lp = this.lastPenPt;
    if (lp) {
      const dx = x - lp.x;
      const dy = y - lp.y;
      if (dx * dx + dy * dy < 0.00004) return;
    }
    this.lastPenPt = { x, y };

    this.marks.set(
      this.marks().map((m) => {
        if (m.kind === "pen" && m.id === id) return { ...m, pts: [...m.pts, { x, y }] };
        return m;
      })
    );
  }

  private penUp() {
    if (!this.penDrawing) return;

    this.penDrawing = false;
    this.lastPenPt = null;

    const id = this.curPenId;
    this.curPenId = null;

    if (id) {
      const s = this.marks().find((m) => m.kind === "pen" && m.id === id) as PenStroke | undefined;
      if (s && s.pts.length < 3) {
        this.marks.set(this.marks().filter((m) => m.id !== id));
      }
    }
  }

  editMark(m: Mark, isNew = false) {
    this.tip.set(null);
    this.editorOpen.set(true);

    this.editingId.set(m.id);
    this.draftId = isNew ? m.id : null;

    this.editorColor.set(m.color);
    this.editorRemark.set(m.remark || "");
  }

  pickColor(c: HighlightColor) {
    this.editorColor.set(c);

    const id = this.editingId();
    if (!id) {
      this.currentColor.set(c);
      this.clearExport();
      return;
    }

    this.marks.set(this.marks().map((m) => (m.id === id ? { ...m, color: c } : m)));
    this.clearExport();
  }

  saveMark() {
    const id = this.editingId();
    if (!id) {
      this.currentColor.set(this.editorColor());
      this.editorOpen.set(false);
      this.clearExport();
      return;
    }

    const remark = (this.editorRemark() || "").trim();
    const color = this.editorColor();

    this.marks.set(this.marks().map((m) => (m.id === id ? { ...m, remark, color } : m)));
    this.editorOpen.set(false);
    this.editingId.set(null);
    this.draftId = null;

    this.clearExport();
    this.showToast("ok", "Saved.");
  }

  cancelEditor() {
    const id = this.editingId();

    if (id && this.draftId && id === this.draftId) {
      this.marks.set(this.marks().filter((m) => m.id !== id));
    }

    this.editorOpen.set(false);
    this.editingId.set(null);
    this.draftId = null;
    this.tip.set(null);
  }

  removeMark(id: string) {
    this.marks.set(this.marks().filter((m) => m.id !== id));
    this.tip.set(null);
    this.clearExport();
    this.showToast("ok", "Removed.");
  }

  strokeCssColor(c: HighlightColor) {
    if (c === "yellow") return "#facc15";
    if (c === "green") return "#22c55e";
    if (c === "blue") return "#3b82f6";
    return "#ec4899";
  }

  strokePath(s: PenStroke) {
    if (!s.pts || s.pts.length < 2) return "";
    const pts = s.pts.map((p) => ({
      x: Math.max(0, Math.min(1, p.x)) * 1000,
      y: Math.max(0, Math.min(1, p.y)) * 1000,
    }));

    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 1; i < pts.length; i++) {
      d += ` L ${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)}`;
    }
    return d;
  }

  private buildExportName() {
    return (this.fileName() || "edited.pdf").replace(/\.pdf$/i, "") + "-edited.pdf";
  }

  async prepareExport() {
  if (!this.pickedBytes) {
    this.showToast("bad", "Pick a PDF first.");
    return;
  }

  if (!this.canExport()) {
    this.showToast("bad", "Add highlights or enable watermark first.");
    return;
  }

  this.editorOpen.set(false);
  this.tip.set(null);

  this.busy.set(true);
  this.processModalOpen.set(true);
  this.processDone.set(false);
  this.statusText.set("Preparing export…");

  const startedAt = Date.now();
  const minModalMs = 2000;

  try {
    const safeBytes = new Uint8Array(this.pickedBytes.slice(0));
    const pdfDoc = await PDFDocument.load(safeBytes, { ignoreEncryption: true });
    const pages = pdfDoc.getPages();

    const colorMap: Record<HighlightColor, { r: number; g: number; b: number }> = {
      yellow: { r: 0.98, g: 0.82, b: 0.08 },
      green: { r: 0.13, g: 0.77, b: 0.37 },
      blue: { r: 0.23, g: 0.51, b: 0.96 },
      pink: { r: 0.93, g: 0.28, b: 0.60 },
    };

    this.statusText.set("Applying highlights…");

    for (const m of this.marks()) {
      const page = pages[m.page - 1];
      if (!page) continue;

      const { width, height } = page.getSize();
      const c = colorMap[m.color];

      if (m.kind === "box") {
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
          opacity: 0.38,
          borderColor: rgb(c.r, c.g, c.b),
          borderWidth: 1.2,
        });

        const remark = (m.remark || "").trim();
        if (remark) {
          const text = remark.length > 120 ? remark.slice(0, 120) + "…" : remark;
          page.drawText(text, {
            x: x + 4,
            y: Math.min(height - 12, y + hPx + 4),
            size: 9,
            color: rgb(0.92, 0.92, 0.95),
            opacity: 0.95,
          });
        }
      }

      if (m.kind === "pen" && m.pts.length >= 2) {
        // More reliable than drawSvgPath in some PDF viewers
        const pts = m.pts.map((p) => ({
          x: Math.max(0, Math.min(1, p.x)) * width,
          y: height - Math.max(0, Math.min(1, p.y)) * height,
        }));

        const minDim = Math.min(width, height);
        const strokeW = Math.max(2, (m.width / 1000) * minDim);

        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1];
          const b = pts[i];

          page.drawLine({
            start: { x: a.x, y: a.y },
            end: { x: b.x, y: b.y },
            thickness: strokeW,
            color: rgb(c.r, c.g, c.b),
            opacity: 0.42,
          });
        }

        const remark = (m.remark || "").trim();
        if (remark && pts.length) {
          const end = pts[pts.length - 1];
          const text = remark.length > 120 ? remark.slice(0, 120) + "…" : remark;
          page.drawText(text, {
            x: Math.min(width - 120, end.x + 6),
            y: Math.min(height - 12, end.y + 6),
            size: 9,
            color: rgb(0.92, 0.92, 0.95),
            opacity: 0.95,
          });
        }
      }
    }

    if (this.wmEnabled()) {
      this.statusText.set("Applying watermark…");

      const font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
      const text = (this.wmText() || "").trim() || "WATERMARK";
      const opacity = Math.max(0.05, Math.min(1, this.wmOpacity()));
      const angle = this.wmRotate();
      const size = Math.max(10, Math.min(160, this.wmSize()));

      for (const page of pages) {
        const { width, height } = page.getSize();
        const x = this.wmX() * width;
        const y = height - this.wmY() * height;

        page.drawText(text, {
          x,
          y,
          size,
          font,
          color: rgb(0.98, 0.82, 0.08),
          opacity,
          rotate: degrees(angle),
        });
      }
    }

    this.statusText.set("Finalizing PDF…");

    const outBytes = await pdfDoc.save({ useObjectStreams: false });

    const oldUrl = this.exportUrl();
    if (oldUrl) URL.revokeObjectURL(oldUrl);

    this.exportBytes = outBytes;

    const blob = new Blob([outBytes], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);

    this.exportName.set(this.buildExportName());
    this.exportUrl.set(url);

    const elapsed = Date.now() - startedAt;
    if (elapsed < minModalMs) {
      await this.sleep(minModalMs - elapsed);
    }

    this.processDone.set(true);
    this.statusText.set("Done");
    this.showToast("ok", "Export prepared. Download is ready.");
  } catch (e: any) {
    console.error(e);

    const elapsed = Date.now() - startedAt;
    if (elapsed < minModalMs) {
      await this.sleep(minModalMs - elapsed);
    }

    const msg = (e?.message || String(e || "")).slice(0, 160);
    this.showToast("bad", `Export failed: ${msg || "Unknown error"}`);
    this.processModalOpen.set(false);
    this.processDone.set(false);
    this.statusText.set("");
  } finally {
    this.busy.set(false);
  }
}
private sleep(ms: number) {
  return new Promise<void>((resolve) => window.setTimeout(resolve, ms));
}
  downloadAndCloseModal() {
    if (!this.exportBytes) {
      this.showToast("bad", "No export ready.");
      return;
    }

    const blob = new Blob([this.exportBytes], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = this.exportName();
    document.body.appendChild(a);
    a.click();
    a.remove();

    setTimeout(() => URL.revokeObjectURL(url), 5000);

    this.showToast("ok", "Download started ✅");
    this.processModalOpen.set(false);
  }

  closeProcessModal() {
    if (this.busy()) return;
    this.processModalOpen.set(false);
  }

  openExportTab() {
    const url = this.exportUrl();
    if (!url) return;
    try {
      window.open(url, "_blank", "noopener,noreferrer");
    } catch {}
  }

  forceDownload() {
    if (!this.exportBytes) {
      this.showToast("bad", "Prepare export first.");
      return;
    }

    const blob = new Blob([this.exportBytes], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = this.exportName();
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  resetAll(keepHelp = true) {
    const keep = keepHelp ? this.helpOpen() : false;

    this.helpOpen.set(keep);
    this.busy.set(false);

    this.file.set(null);
    this.fileName.set("");
    this.fileBytes.set(0);

    this.pageCount.set(0);
    this.pageNo.set(1);

    this.pdfJsDoc = null;
    this.pickedBytes = null;
    this.pickedReady.set(false);

    this.marks.set([]);
    this.boxMode.set(false);
    this.penMode.set(false);
    this.eraserMode.set(false);

    this.draftBox.set(null);
    this.tip.set(null);

    this.editorOpen.set(false);
    this.editingId.set(null);
    this.draftId = null;

    this.penDrawing = false;
    this.curPenId = null;

    this.activePointerId = null;
    this.lastPenPt = null;

    this.wmEnabled.set(false);
    this.wmText.set("CONFIDENTIAL");
    this.wmOpacity.set(0.38);
    this.wmRotate.set(-25);
    this.wmX.set(0.5);
    this.wmY.set(0.5);
    this.wmSize.set(52);

    this.processModalOpen.set(false);
    this.processDone.set(false);
    this.statusText.set("");

    this.clearExport();
  }

  fmtBytes(n: number) {
    if (!n) return "";
    const units = ["B", "KB", "MB", "GB"];
    let v = n, i = 0;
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
