// =========================================================
// FILE: src/app/pages/image-tools/remove-background/remove-background.page.ts
// (FULL REPLACE)
// =========================================================

import { CommonModule } from "@angular/common";
import { Component, OnDestroy, computed, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { ActivatedRoute, Router, RouterModule } from "@angular/router";

import * as tf from "@tensorflow/tfjs-core";
import "@tensorflow/tfjs-converter";
import "@tensorflow/tfjs-backend-webgl";
import * as bodySegmentation from "@tensorflow-models/body-segmentation";

type Seg = "popular" | "edit" | "all";
type Badge = "Popular" | "New";
type ItemState = "queued" | "processing" | "done" | "error";
type ModelState = "idle" | "downloading" | "ready" | "fallback";

type Tool = {
  id: "remove-bg" | "blur-bg";
  title: string;
  desc: string;
  badge?: Badge;
  icon: string;
  kind: "Edit";
  mode: "Single" | "Batch";
  seg: Seg;
  outLabel: string;
  cta: string;
  keywords: string[];
};

type ImgItem = {
  id: string;
  file: File;
  name: string;
  type: string;
  originalBytes: number;
  previewUrl: string;

  state: ItemState;
  error?: string;

  w?: number;
  h?: number;
  outW?: number;
  outH?: number;

  outBlob?: Blob;
  outUrl?: string;
  outName?: string;
  outBytes?: number;

  progress?: number;
  statusText?: string;
  afterRevealPct?: number;
};

const uid = () => Math.random().toString(16).slice(2) + Date.now().toString(16);

@Component({
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: "./remove-background.page.html",
  styleUrls: ["./remove-background.page.scss"],
})
export class RemoveBackgroundPage implements OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  pageUrl = typeof window !== "undefined" ? window.location.href : "";

  // Preview background
  previewBg = signal<"checker" | "white" | "dark">("checker");

  // Hub UI
  q = signal("");
  seg = signal<Seg>("popular");
  activeId = signal<Tool["id"]>("remove-bg");

  // Workspace
  items = signal<ImgItem[]>([]);
  busy = signal(false);
  progress = signal(0);

  // Detection tuning
  tolerance = signal(34);
  feather = signal(2);
  refineEdges = signal(true);

  // Blur tool
  blurPx = signal(10);

  // Output
  outBgMode = signal<"transparent" | "color">("transparent");
  outBgColor = signal<string>("#ffffff");
  outFormat = signal<"png" | "jpg">("png");

  // Copy to clipboard
  copyDone = signal(false);

  // Before/after compare slider
  comparePct = signal(50);
  showCompare = signal(false);
  private isDraggingCompare = false;

  // Model error
  modelError = signal("");

  // Model modal UI
  modelModalOpen = signal(false);
  modelProgress = signal(0);
  modelStage = signal("Preparing AI background engine…");
  modelState = signal<ModelState>("idle");

  modelTitle = computed(() => {
    switch (this.modelState()) {
      case "ready":
        return "AI background model ready";
      case "fallback":
        return "Using fast local fallback";
      default:
        return "Downloading AI background model";
    }
  });

  modelMetaText = computed(() => {
    switch (this.modelState()) {
      case "ready":
        return "Loaded for this session";
      case "fallback":
        return "Still processed locally";
      default:
        return "One-time local setup";
    }
  });

  modelBadgeText = computed(() => {
    switch (this.modelState()) {
      case "ready":
        return "Ready";
      case "fallback":
        return "Fallback";
      default:
        return "Loads on first run";
    }
  });

  // ML state
  private segReady = false;
  private segFailed = false;
  private segmenter: bodySegmentation.BodySegmenter | null = null;
  private modelTimer: ReturnType<typeof setInterval> | null = null;
  private modelHideTimer: ReturnType<typeof setTimeout> | null = null;

  tools = signal<Tool[]>([
    {
      id: "remove-bg",
      title: "Remove Background",
      desc: "Detect subject and remove background with transparent or color output.",
      badge: "Popular",
      icon: "🧼",
      kind: "Edit",
      mode: "Batch",
      seg: "popular",
      outLabel: "PNG / JPG",
      cta: "Remove BG",
      keywords: ["remove", "background", "transparent", "png", "portrait", "product"],
    },
    {
      id: "blur-bg",
      title: "Blur Background",
      desc: "Detect subject and blur the background while keeping the subject sharp.",
      badge: "New",
      icon: "🌫️",
      kind: "Edit",
      mode: "Batch",
      seg: "edit",
      outLabel: "PNG / JPG",
      cta: "Blur BG",
      keywords: ["blur", "background", "portrait", "bokeh"],
    },
  ]);

  activeTool = computed(() => this.tools().find((t) => t.id === this.activeId()));
  heroTitle = computed(() => this.activeTool()?.title || "Remove Background");
  heroPill = computed(() => "Image Tools Pro • Remove / Blur BG • Local AI • Privacy-first");
  heroSubtitle = computed(() => this.activeTool()?.desc || "Remove image backgrounds locally.");

  filtered = computed(() => {
    const q = (this.q() || "").trim().toLowerCase();
    const seg = this.seg();

    const base = this.tools().filter((t) => {
      if (seg === "all") return true;
      if (seg === "popular") return t.badge === "Popular";
      return t.seg === seg;
    });

    if (!q) return base;
    return base.filter((t) => [t.title, t.desc, ...(t.keywords || [])].join(" ").toLowerCase().includes(q));
  });

  totalOriginalBytes = computed(() => this.items().reduce((a, b) => a + (b.originalBytes || 0), 0));
  canDownloadAll = computed(() => this.items().some((x) => x.state === "done" && x.outBlob));

  constructor() {
    this.route.params.subscribe((p) => {
      const type = (p["type"] || "remove-bg").toString();
      const exists = this.tools().some((t) => t.id === (type as Tool["id"]));
      this.activeId.set((exists ? type : "remove-bg") as Tool["id"]);
      this.pageUrl = typeof window !== "undefined" ? window.location.href : "";
      this.clearAll();
    });
  }

  ngOnDestroy(): void {
    this.clearModelTimers();
    this.clearAll();
  }

  async copyToClipboard(it: ImgItem) {
    if (!it.outBlob) return;
    try {
      const pngBlob = it.outBlob.type === "image/png"
        ? it.outBlob
        : await (async () => {
            const bmp = await createImageBitmap(it.outBlob!);
            const c = document.createElement("canvas");
            c.width = bmp.width;
            c.height = bmp.height;
            c.getContext("2d")!.drawImage(bmp, 0, 0);
            bmp.close();
            return this.canvasToBlob(c, "image/png", 1);
          })();
      await (navigator.clipboard as any).write([
        new ClipboardItem({ "image/png": pngBlob }),
      ]);
      this.copyDone.set(true);
      setTimeout(() => this.copyDone.set(false), 2000);
    } catch {
      // clipboard not supported silently
    }
  }

  startCompare(ev: PointerEvent) {
    this.isDraggingCompare = true;
    (ev.target as HTMLElement).setPointerCapture(ev.pointerId);
    this.onCompareDrag(ev);
  }

  onCompareDrag(ev: PointerEvent) {
    if (!this.isDraggingCompare) return;
    const el = (ev.currentTarget as HTMLElement);
    const rect = el.getBoundingClientRect();
    const pct = Math.max(0, Math.min(100, ((ev.clientX - rect.left) / rect.width) * 100));
    this.comparePct.set(Math.round(pct));
  }

  endCompare() {
    this.isDraggingCompare = false;
  }

  setQ(v: string) {
    this.q.set(v || "");
    if ((v || "").trim().length > 0) this.seg.set("all");
  }

  setSeg(s: Seg) {
    this.seg.set(s);
  }

  go(id: Tool["id"]) {
    this.router.navigateByUrl(`/tools/image-tools/remove-background/${id}`);
  }

  setTolerance(v: unknown) {
    this.tolerance.set(this.clampInt(v, 5, 120, this.tolerance()));
  }

  setFeather(v: unknown) {
    this.feather.set(this.clampInt(v, 0, 12, this.feather()));
  }

  setBlurPx(v: unknown) {
    this.blurPx.set(this.clampInt(v, 2, 40, this.blurPx()));
  }

  setReveal(id: string, v: unknown) {
    const pct = this.clampInt(v, 0, 100, 55);
    this.items.set(this.items().map((x) => (x.id === id ? { ...x, afterRevealPct: pct } : x)));
  }

  closeModelModal() {
    this.modelModalOpen.set(false);
  }

  async preloadModel() {
    if (this.busy() || this.segReady) return;
    await this.ensureSegmenterWithTimeout(9000);
  }

  private clampInt(v: unknown, min: number, max: number, fallback: number) {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, Math.round(n)));
  }

  prettyBytes(n: number) {
    if (!Number.isFinite(n) || n <= 0) return "0 B";
    const units = ["B", "KB", "MB", "GB"];
    let i = 0;
    let v = n;
    while (v >= 1024 && i < units.length - 1) {
      v /= 1024;
      i++;
    }
    return `${v.toFixed(i === 0 ? 0 : 2)} ${units[i]}`;
  }

  async onPickFiles(ev: Event) {
    const input = ev.target as HTMLInputElement;
    if (!input.files?.length) return;
    await this.addFiles(Array.from(input.files));
    input.value = "";
  }

  async onDrop(ev: DragEvent) {
    ev.preventDefault();
    const files = Array.from(ev.dataTransfer?.files || []);
    if (!files.length) return;
    await this.addFiles(files);
  }

  onDragOver(ev: DragEvent) {
    ev.preventDefault();
  }

  async addFiles(files: File[]) {
    const next: ImgItem[] = [];

    for (const f of files) {
      if (!f.type.startsWith("image/")) continue;

      const previewUrl = URL.createObjectURL(f);
      const it: ImgItem = {
        id: uid(),
        file: f,
        name: f.name,
        type: f.type,
        originalBytes: f.size,
        previewUrl,
        state: "queued",
        progress: 0,
        statusText: "",
        afterRevealPct: 55,
      };

      try {
        const dim = await this.getImageDims(previewUrl);
        it.w = dim.w;
        it.h = dim.h;
      } catch {
        // ignore
      }

      next.push(it);
    }

    this.items.set([...this.items(), ...next]);
  }

  removeItem(id: string) {
    const arr = this.items();
    const it = arr.find((x) => x.id === id);

    if (it?.previewUrl) URL.revokeObjectURL(it.previewUrl);
    if (it?.outUrl) URL.revokeObjectURL(it.outUrl);

    this.items.set(arr.filter((x) => x.id !== id));
  }

  clearAll() {
    for (const it of this.items()) {
      if (it.previewUrl) URL.revokeObjectURL(it.previewUrl);
      if (it.outUrl) URL.revokeObjectURL(it.outUrl);
    }
    this.items.set([]);
    this.progress.set(0);
  }

  async processAll() {
    const list = this.items();
    if (!list.length) return;

    this.busy.set(true);
    this.progress.set(0);

    this.items.set(
      list.map((x) => ({
        ...x,
        state: "queued",
        error: undefined,
        progress: 0,
        statusText: "",
      }))
    );

    await this.ensureSegmenterWithTimeout(9000);

    const total = this.items().length;
    for (let i = 0; i < total; i++) {
      const it = this.items()[i];
      const next = await this.processOne(it);
      this.items.set(this.items().map((x) => (x.id === next.id ? next : x)));

      const avg = this.items().reduce((a, x) => a + (x.progress ?? 0), 0) / Math.max(1, total);
      this.progress.set(Math.round(avg));

      // Show compare slider after first successful item
      if (next.state === "done" && !this.showCompare()) {
        this.showCompare.set(true);
        this.comparePct.set(50);
      }
    }

    this.busy.set(false);
  }

  private clearModelTimers() {
    if (this.modelTimer) {
      clearInterval(this.modelTimer);
      this.modelTimer = null;
    }
    if (this.modelHideTimer) {
      clearTimeout(this.modelHideTimer);
      this.modelHideTimer = null;
    }
  }

  private startModelLoaderUi() {
    if (this.segReady || this.segFailed) return;

    this.clearModelTimers();
    this.modelModalOpen.set(true);
    this.modelState.set("downloading");
    this.modelProgress.set(Math.max(this.modelProgress(), 4));
    this.modelStage.set("Preparing WebGL backend…");

    this.modelTimer = setInterval(() => {
      if (this.modelState() !== "downloading") return;

      const curr = this.modelProgress();
      const inc = curr < 20 ? 4 : curr < 45 ? 3 : curr < 72 ? 2 : 1;
      const next = Math.min(92, curr + inc);

      this.modelProgress.set(next);

      if (next < 18) {
        this.modelStage.set("Preparing WebGL backend…");
      } else if (next < 48) {
        this.modelStage.set("Loading local segmentation weights…");
      } else if (next < 78) {
        this.modelStage.set("Warming up subject detection…");
      } else {
        this.modelStage.set("Almost ready…");
      }
    }, 220);
  }

  private finishModelReadyUi() {
    this.clearModelTimers();
    this.modelState.set("ready");
    this.modelProgress.set(100);
    this.modelStage.set("AI model is ready in this browser session.");
    this.modelModalOpen.set(true);

    this.modelHideTimer = setTimeout(() => {
      this.modelModalOpen.set(false);
    }, 1000);
  }

  private finishModelFallbackUi() {
    this.clearModelTimers();
    this.modelState.set("fallback");
    this.modelProgress.set(100);
    this.modelStage.set("AI took too long, so SmartUtilitiesAI switched to fast local edge detection.");
    this.modelModalOpen.set(true);
    this.modelError.set("Browser doesn't support AI background removal. Try Chrome or Edge.");

    this.modelHideTimer = setTimeout(() => {
      this.modelModalOpen.set(false);
    }, 1800);
  }

  private async ensureSegmenterWithTimeout(timeoutMs: number) {
    if (this.segReady || this.segFailed) return;

    this.startModelLoaderUi();

    this.items.set(
      this.items().map((x) => ({
        ...x,
        statusText: "Loading AI model…",
        progress: Math.max(x.progress ?? 0, 6),
      }))
    );

    const work = this.ensureSegmenter();
    const timeout = new Promise<void>((resolve) => setTimeout(resolve, timeoutMs));

    await Promise.race([work, timeout]);

    if (this.segReady) {
      this.finishModelReadyUi();
      return;
    }

    this.segFailed = true;
    this.segmenter = null;
    this.finishModelFallbackUi();

    this.items.set(
      this.items().map((x) => ({
        ...x,
        statusText: "AI unavailable — using fast edge detection",
        progress: Math.max(x.progress ?? 0, 8),
      }))
    );
  }

  private async ensureSegmenter() {
    if (this.segReady || this.segFailed) return;

    try {
      await tf.setBackend("webgl");
      await tf.ready();

      const nextSegmenter = await bodySegmentation.createSegmenter(
        bodySegmentation.SupportedModels.MediaPipeSelfieSegmentation,
        { runtime: "tfjs", modelType: "general" }
      );

      if (this.segFailed) {
        this.segmenter = null;
        return;
      }

      this.segmenter = nextSegmenter;
      this.segReady = true;
    } catch {
      this.segFailed = true;
      this.segmenter = null;
    }
  }

  async processOne(it: ImgItem): Promise<ImgItem> {
    if (it.outUrl) URL.revokeObjectURL(it.outUrl);

    const start: ImgItem = {
      ...it,
      state: "processing",
      error: undefined,
      progress: 10,
      statusText: "Preparing…",
    };

    try {
      const tool = this.activeTool();
      if (!tool) throw new Error("Tool not found.");

      if (this.outBgMode() === "transparent") this.outFormat.set("png");
      if (this.outBgMode() === "transparent" && this.outFormat() === "jpg") this.outFormat.set("png");

      const img = await this.loadImage(it.previewUrl);
      const w = img.naturalWidth;
      const h = img.naturalHeight;

      const srcCanvas = document.createElement("canvas");
      srcCanvas.width = w;
      srcCanvas.height = h;

      const sctx = srcCanvas.getContext("2d", { willReadFrequently: true });
      if (!sctx) throw new Error("Canvas not supported.");

      sctx.drawImage(img, 0, 0);

      this.patchItem(it.id, { progress: 28, statusText: "Detecting subject…" });
      await this.sleep(0);

      let alpha: Uint8Array | null = null;

      if (this.segmenter && this.segReady && !this.segFailed) {
        alpha = await this.tryMlAlphaMask(img, w, h);
      }

      if (!alpha) {
        const src = sctx.getImageData(0, 0, w, h);
        alpha = this.buildEdgeFloodAlpha(src, w, h, this.tolerance());
      }

      this.patchItem(it.id, { progress: 55, statusText: "Refining edges…" });
      await this.sleep(0);

      if (this.refineEdges()) alpha = this.erodeAlpha(alpha, w, h, 1);

      const f = this.feather();
      if (f > 0) alpha = this.boxBlurAlpha(alpha, w, h, f);

      this.patchItem(it.id, {
        progress: 72,
        statusText: tool.id === "blur-bg" ? "Blurring background…" : "Compositing…",
      });
      await this.sleep(0);

      const outCanvas = document.createElement("canvas");
      outCanvas.width = w;
      outCanvas.height = h;

      const octx = outCanvas.getContext("2d", { willReadFrequently: true });
      if (!octx) throw new Error("Canvas not supported.");

      if (tool.id === "blur-bg") {
        const blurCanvas = document.createElement("canvas");
        blurCanvas.width = w;
        blurCanvas.height = h;

        const bctx = blurCanvas.getContext("2d");
        if (!bctx) throw new Error("Canvas not supported.");

        bctx.filter = `blur(${this.blurPx()}px)`;
        bctx.drawImage(img, 0, 0);
        octx.drawImage(blurCanvas, 0, 0);

        const src = sctx.getImageData(0, 0, w, h);
        for (let p = 0, i = 0; p < alpha.length; p++, i += 4) {
          src.data[i + 3] = alpha[p];
        }
        octx.putImageData(src, 0, 0);
      } else {
        if (this.outBgMode() === "color") {
          octx.fillStyle = this.outBgColor();
          octx.fillRect(0, 0, w, h);
        } else {
          octx.clearRect(0, 0, w, h);
        }

        const src = sctx.getImageData(0, 0, w, h);
        for (let p = 0, i = 0; p < alpha.length; p++, i += 4) {
          src.data[i + 3] = alpha[p];
        }
        octx.putImageData(src, 0, 0);
      }

      this.patchItem(it.id, { progress: 88, statusText: "Encoding…" });

      const mime = this.outFormat() === "jpg" ? "image/jpeg" : "image/png";
      const quality = 0.92;

      const outBlob = await this.canvasToBlob(outCanvas, mime, quality);
      const outUrl = URL.createObjectURL(outBlob);

      const suffix =
        tool.id === "blur-bg"
          ? "blur"
          : this.outBgMode() === "transparent"
            ? "nobg"
            : "bgcolor";

      const ext = this.outFormat();
      const outName = this.makeOutName(it.name, `${suffix}.${ext}`);

      return {
        ...start,
        state: "done",
        progress: 100,
        statusText: "",
        outBlob,
        outUrl,
        outName,
        outBytes: outBlob.size,
        outW: w,
        outH: h,
        afterRevealPct: it.afterRevealPct ?? 55,
      };
    } catch (e: unknown) {
      const err = e instanceof Error ? e.message : "Failed.";
      return { ...start, state: "error", error: err, progress: 0, statusText: "" };
    }
  }

  private async tryMlAlphaMask(imgEl: HTMLImageElement, w: number, h: number): Promise<Uint8Array | null> {
    if (!this.segmenter) return null;

    const segs = await this.segmenter.segmentPeople(imgEl);
    if (!segs || segs.length === 0) return null;

    const seg = segs[0] as { mask?: { data?: ArrayLike<number> } };
    const data = seg.mask?.data;
    if (!data) return null;

    const alpha = new Uint8Array(w * h);
    for (let i = 0; i < alpha.length; i++) {
      const v = Number(data[i] ?? 0);
      alpha[i] = v >= 0.5 ? 255 : 0;
    }
    return alpha;
  }

  private patchItem(id: string, patch: Partial<ImgItem>) {
    this.items.set(this.items().map((x) => (x.id === id ? { ...x, ...patch } : x)));
  }

  private sleep(ms: number) {
    return new Promise<void>((resolve) => setTimeout(resolve, ms));
  }

  private makeOutName(original: string, suffix: string) {
    const base = original.replace(/\.[^/.]+$/, "");
    return `${base}.suai.${suffix}`;
  }

  async downloadOne(it: ImgItem) {
    if (!it.outBlob || !it.outName) return;

    const a = document.createElement("a");
    a.href = it.outUrl || URL.createObjectURL(it.outBlob);
    a.download = it.outName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async downloadAll() {
    const done = this.items().filter((x) => x.state === "done" && x.outBlob);
    for (const it of done) {
      await this.downloadOne(it);
      await new Promise((resolve) => setTimeout(resolve, 120));
    }
  }

  // ---------- fallback ----------
  private buildEdgeFloodAlpha(img: ImageData, w: number, h: number, tol: number): Uint8Array {
    const bg = this.estimateEdgeColor(img, w, h);

    const visited = new Uint8Array(w * h);
    const bgMask = new Uint8Array(w * h);

    const qx = new Int32Array(w * h);
    const qy = new Int32Array(w * h);
    let qs = 0;
    let qe = 0;

    const push = (x: number, y: number) => {
      const idx = y * w + x;
      if (visited[idx]) return;
      visited[idx] = 1;
      qx[qe] = x;
      qy[qe] = y;
      qe++;
    };

    const seedIfBg = (x: number, y: number) => {
      const idx = y * w + x;
      if (visited[idx]) return;
      if (this.isBg(img, idx, bg, tol)) push(x, y);
    };

    for (let x = 0; x < w; x++) {
      seedIfBg(x, 0);
      seedIfBg(x, h - 1);
    }
    for (let y = 0; y < h; y++) {
      seedIfBg(0, y);
      seedIfBg(w - 1, y);
    }

    while (qs < qe) {
      const x = qx[qs];
      const y = qy[qs];
      qs++;

      const idx = y * w + x;
      bgMask[idx] = 1;

      const neighbors: Array<[number, number]> = [
        [x + 1, y],
        [x - 1, y],
        [x, y + 1],
        [x, y - 1],
      ];

      for (const [nx, ny] of neighbors) {
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const nidx = ny * w + nx;
        if (visited[nidx]) continue;
        if (this.isBg(img, nidx, bg, tol)) push(nx, ny);
      }
    }

    const alpha = new Uint8Array(w * h);
    for (let i = 0; i < alpha.length; i++) alpha[i] = bgMask[i] ? 0 : 255;
    return alpha;
  }

  private estimateEdgeColor(img: ImageData, w: number, h: number) {
    const samples: number[][] = [];
    const step = Math.max(1, Math.floor(Math.min(w, h) / 80));

    const add = (x: number, y: number) => {
      const i = (y * w + x) * 4;
      samples.push([img.data[i], img.data[i + 1], img.data[i + 2]]);
    };

    for (let x = 0; x < w; x += step) {
      add(x, 0);
      add(x, h - 1);
    }
    for (let y = 0; y < h; y += step) {
      add(0, y);
      add(w - 1, y);
    }

    let r = 0;
    let g = 0;
    let b = 0;

    for (const s of samples) {
      r += s[0];
      g += s[1];
      b += s[2];
    }

    const n = Math.max(1, samples.length);
    return { r: r / n, g: g / n, b: b / n };
  }

  private isBg(img: ImageData, pixIndex: number, bg: { r: number; g: number; b: number }, tol: number) {
    const i = pixIndex * 4;
    const r = img.data[i];
    const g = img.data[i + 1];
    const b = img.data[i + 2];
    const a = img.data[i + 3];

    if (a < 10) return true;

    const dr = r - bg.r;
    const dg = g - bg.g;
    const db = b - bg.b;
    const dist = Math.sqrt(dr * dr + dg * dg + db * db);

    return dist <= tol;
  }

  private erodeAlpha(alpha: Uint8Array, w: number, h: number, radius: number) {
    if (radius <= 0) return alpha;

    const out = new Uint8Array(alpha.length);
    out.set(alpha);

    const idx = (x: number, y: number) => y * w + x;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = idx(x, y);
        if (alpha[i] === 0) continue;

        let touchesBg = false;

        for (let dy = -radius; dy <= radius && !touchesBg; dy++) {
          for (let dx = -radius; dx <= radius && !touchesBg; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            if (alpha[idx(nx, ny)] === 0) touchesBg = true;
          }
        }

        if (touchesBg) out[i] = Math.max(0, out[i] - 25);
      }
    }

    return out;
  }

  private boxBlurAlpha(alpha: Uint8Array, w: number, h: number, radius: number) {
    const tmp = new Uint8Array(alpha.length);
    const out = new Uint8Array(alpha.length);
    tmp.set(alpha);

    const idx = (x: number, y: number) => y * w + x;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let sum = 0;
        let count = 0;

        for (let dx = -radius; dx <= radius; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= w) continue;
          sum += tmp[idx(nx, y)];
          count++;
        }

        out[idx(x, y)] = Math.round(sum / Math.max(1, count));
      }
    }

    const out2 = new Uint8Array(alpha.length);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let sum = 0;
        let count = 0;

        for (let dy = -radius; dy <= radius; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= h) continue;
          sum += out[idx(x, ny)];
          count++;
        }

        out2[idx(x, y)] = Math.round(sum / Math.max(1, count));
      }
    }

    return out2;
  }

  // ---------- helpers ----------
  loadImage(url: string) {
    return new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Unable to read image (unsupported or corrupted)."));
      img.src = url;
    });
  }

  getImageDims(url: string) {
    return new Promise<{ w: number; h: number }>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
      img.onerror = () => reject(new Error("Unable to read image."));
      img.src = url;
    });
  }

  canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number) {
    return new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => {
          if (!b) {
            reject(new Error(`Encoding failed for ${mime}.`));
            return;
          }
          resolve(b);
        },
        mime,
        quality
      );
    });
  }
}