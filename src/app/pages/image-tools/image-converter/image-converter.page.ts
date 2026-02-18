// =========================================================
// FILE: src/app/pages/image-tools/image-converter/image-converter.page.ts
// (FULL REPLACE)
// =========================================================

import { CommonModule } from "@angular/common";
import { Component, computed, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { ActivatedRoute, Router, RouterModule } from "@angular/router";
import { ShareWidgetComponent } from "../../../shared/share-widget.component";

import JSZip from "jszip";

// ✅ GIF encoder (single-frame GIF)
import { GIFEncoder, quantize, applyPalette } from "gifenc";

type Seg = "popular" | "to" | "from" | "special" | "all";
type Badge = "Popular" | "New";
type ItemState = "queued" | "processing" | "done" | "error";

type Tool = {
  id: string;
  title: string;
  desc: string;
  badge?: Badge;
  icon: string;

  kind: "Convert" | "Export" | "Create";
  mode: "Single" | "Batch";
  seg: Seg;

  accept: string;
  toMime?: string;
  toExt?: string;
  lossy?: boolean;
  needsBg?: boolean;
  keywords: string[];
};

type ImgItem = {
  id: string;
  file: File;
  name: string;
  type: string;
  originalBytes: number;
  previewUrl: string;

  shareFile?: File;

  state: ItemState;
  error?: string;

  outBlob?: Blob;
  outUrl?: string;
  outName?: string;
  outBytes?: number;
outMime?: string;

  savingsBytes?: number;
  savingsPct?: number;

  w?: number;
  h?: number;
  outW?: number;
  outH?: number;

  progress?: number;
  statusText?: string;
};

const uid = () => Math.random().toString(16).slice(2) + Date.now().toString(16);

@Component({
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule, ShareWidgetComponent],
  templateUrl: "./image-converter.page.html",
  styleUrls: ["./image-converter.page.scss"],
})
export class ImageConverterPage {
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  pageUrl = typeof window !== "undefined" ? window.location.href : "";

  q = signal("");
  seg = signal<Seg>("popular");
  activeId = signal<string>("jpg-to-png");

  items = signal<ImgItem[]>([]);
  busy = signal(false);
  progress = signal(0);

  resizeEnabled = signal(true);
  maxWidth = signal(1600);
  maxHeight = signal(1600);

  useQuality = signal(true);
  quality = signal(0.92);

  bgMode = signal<"white" | "black" | "checker">("white");

  // ---- ffmpeg.wasm cache (for GIF->MP4) ----
  private ffmpegInst: any | null = null;
  private ffmpegLoading: Promise<any> | null = null;

  tools = signal<Tool[]>([
    // Popular
    {
      id: "jpg-to-png",
      title: "JPG → PNG",
      desc: "Convert JPG photos to PNG (sharp edges / compatibility).",
      badge: "Popular",
      icon: "🧩",
      kind: "Convert",
      mode: "Batch",
      seg: "popular",
      accept: "image/jpeg,image/jpg",
      toMime: "image/png",
      toExt: "png",
      lossy: false,
      needsBg: false,
      keywords: ["jpg", "jpeg", "png", "convert", "batch"],
    },
    {
      id: "png-to-jpg",
      title: "PNG → JPG",
      desc: "Turn heavy PNG into smaller JPG (web + email).",
      badge: "Popular",
      icon: "🗜️",
      kind: "Convert",
      mode: "Batch",
      seg: "popular",
      accept: "image/png",
      toMime: "image/jpeg",
      toExt: "jpg",
      lossy: true,
      needsBg: true,
      keywords: ["png", "jpg", "jpeg", "convert", "smaller"],
    },
    {
      id: "to-webp",
      title: "To WebP",
      desc: "Export images to WebP for modern web size savings.",
      badge: "Popular",
      icon: "🌐",
      kind: "Export",
      mode: "Batch",
      seg: "popular",
      accept: "image/*",
      toMime: "image/webp",
      toExt: "webp",
      lossy: true,
      needsBg: false,
      keywords: ["webp", "export", "convert"],
    },
    {
      id: "to-avif",
      title: "To AVIF",
      desc: "Export to AVIF (browser support varies).",
      badge: "New",
      icon: "✨",
      kind: "Export",
      mode: "Batch",
      seg: "popular",
      accept: "image/*",
      toMime: "image/avif",
      toExt: "avif",
      lossy: true,
      needsBg: false,
      keywords: ["avif", "export", "convert"],
    },

    // ✅ Image → GIF (single-frame) — enabled with gifenc
    {
      id: "to-gif",
      title: "Image → GIF",
      desc: "Convert an image to GIF (single-frame).",
      badge: "Popular",
      icon: "🎞️",
      kind: "Export",
      mode: "Single",
      seg: "popular",
      accept: "image/*",
      toMime: "image/gif",
      toExt: "gif",
      lossy: false,
      needsBg: false,
      keywords: ["gif", "export", "convert", "image"],
    },

    // To…
    {
      id: "to-png",
      title: "To PNG",
      desc: "Export to PNG (best for UI assets & sharp text).",
      icon: "🧊",
      kind: "Export",
      mode: "Batch",
      seg: "to",
      accept: "image/*",
      toMime: "image/png",
      toExt: "png",
      lossy: false,
      needsBg: false,
      keywords: ["png", "export", "convert"],
    },
    {
      id: "to-jpg",
      title: "To JPG",
      desc: "Export to JPG (best for photos & smaller size).",
      icon: "📷",
      kind: "Export",
      mode: "Batch",
      seg: "to",
      accept: "image/*",
      toMime: "image/jpeg",
      toExt: "jpg",
      lossy: true,
      needsBg: true,
      keywords: ["jpg", "jpeg", "export", "convert"],
    },
    {
      id: "to-bmp",
      title: "To BMP",
      desc: "Export to BMP for legacy compatibility.",
      icon: "🧱",
      kind: "Export",
      mode: "Single",
      seg: "to",
      accept: "image/*",
      toMime: "image/bmp",
      toExt: "bmp",
      lossy: false,
      needsBg: true,
      keywords: ["bmp", "export", "convert"],
    },

    // From…
    {
      id: "webp-to-png",
      title: "WebP → PNG",
      desc: "Convert WebP to PNG for editing compatibility.",
      badge: "Popular",
      icon: "🧼",
      kind: "Convert",
      mode: "Batch",
      seg: "from",
      accept: "image/webp",
      toMime: "image/png",
      toExt: "png",
      lossy: false,
      needsBg: false,
      keywords: ["webp", "png", "convert"],
    },
    {
      id: "webp-to-jpg",
      title: "WebP → JPG",
      desc: "Convert WebP to JPG for older software support.",
      badge: "Popular",
      icon: "🧰",
      kind: "Convert",
      mode: "Batch",
      seg: "from",
      accept: "image/webp",
      toMime: "image/jpeg",
      toExt: "jpg",
      lossy: true,
      needsBg: true,
      keywords: ["webp", "jpg", "jpeg", "convert"],
    },
    {
      id: "avif-to-jpg",
      title: "AVIF → JPG",
      desc: "Convert AVIF to JPG for wider app support.",
      icon: "📤",
      kind: "Convert",
      mode: "Batch",
      seg: "from",
      accept: "image/avif",
      toMime: "image/jpeg",
      toExt: "jpg",
      lossy: true,
      needsBg: true,
      keywords: ["avif", "jpg", "jpeg", "convert"],
    },
    {
      id: "avif-to-png",
      title: "AVIF → PNG",
      desc: "Convert AVIF to PNG for editing workflows.",
      icon: "🧯",
      kind: "Convert",
      mode: "Batch",
      seg: "from",
      accept: "image/avif",
      toMime: "image/png",
      toExt: "png",
      lossy: false,
      needsBg: false,
      keywords: ["avif", "png", "convert"],
    },

    // Special
    {
      id: "svg-to-png",
      title: "SVG → PNG",
      desc: "Rasterize SVG to PNG at chosen size.",
      badge: "Popular",
      icon: "🧾",
      kind: "Convert",
      mode: "Single",
      seg: "special",
      accept: "image/svg+xml",
      toMime: "image/png",
      toExt: "png",
      lossy: false,
      needsBg: false,
      keywords: ["svg", "png", "rasterize"],
    },
    {
      id: "png-to-webp",
      title: "PNG → WebP",
      desc: "Convert PNG to WebP (smaller; keeps alpha if supported).",
      badge: "Popular",
      icon: "🫧",
      kind: "Convert",
      mode: "Batch",
      seg: "special",
      accept: "image/png",
      toMime: "image/webp",
      toExt: "webp",
      lossy: true,
      needsBg: false,
      keywords: ["png", "webp", "convert"],
    },
    {
      id: "jpg-to-webp",
      title: "JPG → WebP",
      desc: "Convert JPG to WebP for modern web performance.",
      badge: "Popular",
      icon: "⚡",
      kind: "Convert",
      mode: "Batch",
      seg: "special",
      accept: "image/jpeg,image/jpg",
      toMime: "image/webp",
      toExt: "webp",
      lossy: true,
      needsBg: false,
      keywords: ["jpg", "jpeg", "webp", "convert"],
    },
    {
      id: "png-to-avif",
      title: "PNG → AVIF",
      desc: "Convert PNG to AVIF (browser support varies).",
      icon: "🪄",
      kind: "Convert",
      mode: "Batch",
      seg: "special",
      accept: "image/png",
      toMime: "image/avif",
      toExt: "avif",
      lossy: true,
      needsBg: false,
      keywords: ["png", "avif", "convert"],
    },
    {
      id: "jpg-to-avif",
      title: "JPG → AVIF",
      desc: "Convert JPG to AVIF (browser support varies).",
      icon: "🚀",
      kind: "Convert",
      mode: "Batch",
      seg: "special",
      accept: "image/jpeg,image/jpg",
      toMime: "image/avif",
      toExt: "avif",
      lossy: true,
      needsBg: false,
      keywords: ["jpg", "jpeg", "avif", "convert"],
    },
    {
      id: "heic-to-jpg",
      title: "HEIC → JPG",
      desc: "Convert iPhone HEIC photos to JPG (browser support varies).",
      badge: "Popular",
      icon: "🍏",
      kind: "Convert",
      mode: "Batch",
      seg: "special",
      accept: "image/heic,image/heif",
      toMime: "image/jpeg",
      toExt: "jpg",
      lossy: true,
      needsBg: true,
      keywords: ["heic", "heif", "jpg", "iphone", "convert"],
    },
    {
      id: "heic-to-png",
      title: "HEIC → PNG",
      desc: "Convert HEIC/HEIF to PNG (browser support varies).",
      badge: "New",
      icon: "🍏",
      kind: "Convert",
      mode: "Batch",
      seg: "special",
      accept: "image/heic,image/heif",
      toMime: "image/png",
      toExt: "png",
      lossy: false,
      needsBg: false,
      keywords: ["heic", "heif", "png", "iphone", "convert"],
    },

    // ✅ GIF → MP4 (ENABLED) — uses ffmpeg.wasm
    {
      id: "gif-to-mp4",
      title: "GIF → MP4",
      desc: "Convert GIF to MP4 (runs locally using ffmpeg.wasm).",
      badge: "Popular",
      icon: "🎬",
      kind: "Convert",
      mode: "Single",
      seg: "popular",
      accept: "image/gif",
      toMime: "video/mp4",
      toExt: "mp4",
      lossy: true,
      needsBg: false,
      keywords: ["gif", "mp4", "video", "convert", "ffmpeg"],
    },
  ]);

  activeTool = computed(() => this.tools().find((t) => t.id === this.activeId()));

  heroTitle = computed(() => (this.activeTool()?.title ? this.activeTool()!.title : "Image Converter"));
  heroPill = computed(() => "Image Converter Pro • Batch ready • Runs locally • Privacy-first");
  heroSubtitle = computed(() => {
    const t = this.activeTool();
    return t ? `${t.desc} Convert privately in your browser.` : "Convert between JPG, PNG, WebP, AVIF and more.";
  });
isGifToMp4 = computed(() => this.activeId() === "gif-to-mp4");

  filtered = computed(() => {
    const q = (this.q() || "").trim().toLowerCase();
    const seg = this.seg();

    const base = this.tools().filter((t) => {
      if (seg === "all") return true;
      if (seg === "popular") return t.badge === "Popular";
      return t.seg === seg;
    });

    if (!q) return base;

    const hayFor = (t: Tool) => [t.title, t.desc, t.kind, t.mode, ...(t.keywords || [])].join(" ").toLowerCase();
    return base.filter((t) => hayFor(t).includes(q));
  });

  // ✅ computed used in template (NO arrow functions in HTML)
  doneItems = computed(() => this.items().filter((x) => x.state === "done" && !!x.outBlob && !!x.outName));
  doneCount = computed(() => this.doneItems().length);
  canDownloadAll = computed(() => this.doneCount() > 0);
  downloadAllLabel = computed(() => (this.doneCount() > 1 ? "Download ZIP" : "Download"));

  totalOriginalBytes = computed(() => this.items().reduce((a, b) => a + (b.originalBytes || 0), 0));

  // ✅ support check (encoders)
  activeSupported = computed(() => {
    const t = this.activeTool();
    if (!t?.toMime) return false;

    // handled by libraries
    if (t.toMime === "image/gif") return true;     // gifenc
    if (t.toMime === "video/mp4") return true;     // ffmpeg.wasm

    // handled by browser canvas encoders
    if (t.toMime === "image/avif") return this.canEncode("image/avif");
    if (t.toMime === "image/webp") return this.canEncode("image/webp");
    if (t.toMime === "image/jpeg") return this.canEncode("image/jpeg");
    if (t.toMime === "image/png") return this.canEncode("image/png");
    if (t.toMime === "image/bmp") return this.canEncode("image/bmp");

    return true;
  });

  constructor() {
    this.route.params.subscribe((p) => {
      const type = (p["type"] || "jpg-to-png").toString();
      const exists = this.tools().some((t) => t.id === type);
      this.activeId.set(exists ? type : "jpg-to-png");

      this.pageUrl = typeof window !== "undefined" ? window.location.href : "";
      this.clearAll();

      const t = this.activeTool();
      this.useQuality.set(!!t?.lossy);
    });
  }

  setQ(v: string) {
    this.q.set(v || "");
    if ((v || "").trim().length > 0) this.seg.set("all");
  }
  setSeg(s: Seg) {
    this.seg.set(s);
  }
  go(id: string) {
    this.router.navigateByUrl(`/tools/image-tools/${id}`);
  }

  acceptMime() {
    return this.activeTool()?.accept || "image/*";
  }

  private canEncode(mime: string) {
    try {
      const c = document.createElement("canvas");
      c.width = 1;
      c.height = 1;
      const data = c.toDataURL(mime);
      return typeof data === "string" && data.startsWith(`data:${mime}`);
    } catch {
      return false;
    }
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
    const accept = this.acceptMime();
    const accepted = accept === "image/*" ? null : accept.split(",").map((s) => s.trim());

    const next: ImgItem[] = [];
    for (const f of files) {
      if (accepted) {
        if (!accepted.includes(f.type)) continue;
      } else {
        // allow images only (gif->mp4 still comes as image/gif, so ok)
        if (!f.type.startsWith("image/")) continue;
      }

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
      };

      // dims (works for images; for GIF it still loads)
      try {
        const dim = await this.getImageDims(previewUrl);
        it.w = dim.w;
        it.h = dim.h;
      } catch {}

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

  toNumber(v: any, fallback = 0) {
    const n = typeof v === "number" ? v : Number(v);
    return Number.isFinite(n) ? n : fallback;
  }
  toPercent(q: number) {
    return Math.round(q * 100);
  }

  setQualityFromInput(v: any) {
    const n = this.toNumber(v, this.quality());
    this.quality.set(Math.max(0.6, Math.min(1, n)));
  }
  setMaxWidth(v: any) {
    this.maxWidth.set(Math.max(320, Math.floor(this.toNumber(v, this.maxWidth()))));
  }
  setMaxHeight(v: any) {
    this.maxHeight.set(Math.max(320, Math.floor(this.toNumber(v, this.maxHeight()))));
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

  // ✅ Convert ALL (existing)
  async convertAll() {
    const t = this.activeTool();
    if (!t?.toMime || !t.toExt) return;
    if (!this.activeSupported()) return;
    if (!this.items().length) return;

    this.busy.set(true);
    this.progress.set(0);

    const base = this.items().map((x) => ({
      ...x,
      state: "queued" as ItemState,
      error: undefined,
      progress: 0,
      statusText: "",
      shareFile: undefined,
      outBlob: undefined,
      outUrl: undefined,
      outName: undefined,
      outBytes: undefined,
      savingsBytes: undefined,
      savingsPct: undefined,
      outW: undefined,
      outH: undefined,
    }));
    this.items.set(base);

    const total = this.items().length;

    for (let i = 0; i < total; i++) {
      const it = this.items()[i];
      const next = await this.convertOne(it, t);
      this.items.set(this.items().map((x) => (x.id === next.id ? next : x)));

      const avg = this.items().reduce((a, x) => a + (x.progress ?? 0), 0) / Math.max(1, total);
      this.progress.set(Math.round(avg));
    }

    this.busy.set(false);
  }

  // ✅ Convert single row (requested)
  async convertItem(id: string) {
    const t = this.activeTool();
    if (!t?.toMime || !t.toExt) return;
    if (!this.activeSupported()) return;

    const it = this.items().find((x) => x.id === id);
    if (!it) return;

    this.busy.set(true);
    try {
      // reset only that item
      this.patchItem(id, {
        state: "queued",
        error: undefined,
        progress: 0,
        statusText: "",
        shareFile: undefined,
        outBlob: undefined,
        outUrl: undefined,
        outName: undefined,
        outBytes: undefined,
        savingsBytes: undefined,
        savingsPct: undefined,
        outW: undefined,
        outH: undefined,
      });

      const next = await this.convertOne({ ...it }, t);
      this.items.set(this.items().map((x) => (x.id === next.id ? next : x)));
      this.progress.set(next.progress ?? 0);
    } finally {
      this.busy.set(false);
    }
  }

  private computeResize(w: number, h: number) {
    if (!this.resizeEnabled()) return { outW: w, outH: h };
    const mw = Math.max(1, this.maxWidth());
    const mh = Math.max(1, this.maxHeight());
    const r = Math.min(mw / w, mh / h, 1);
    return { outW: Math.round(w * r), outH: Math.round(h * r) };
  }

  private fillBackground(ctx: CanvasRenderingContext2D, w: number, h: number) {
    const mode = this.bgMode();
    if (mode === "checker") {
      const s = 14;
      for (let y = 0; y < h; y += s) {
        for (let x = 0; x < w; x += s) {
          const odd = (x / s + y / s) % 2;
          ctx.fillStyle = odd ? "rgba(255,255,255,1)" : "rgba(225,225,225,1)";
          ctx.fillRect(x, y, s, s);
        }
      }
      return;
    }
    ctx.fillStyle = mode === "black" ? "#000" : "#fff";
    ctx.fillRect(0, 0, w, h);
  }

  async convertOne(it: ImgItem, tool: Tool): Promise<ImgItem> {
    if (it.outUrl) URL.revokeObjectURL(it.outUrl);

    const start: ImgItem = {
      ...it,
      state: "processing",
      error: undefined,
      progress: 12,
      statusText: "Preparing…",
      shareFile: undefined,
    };

    try {
      if (!tool.toMime || !tool.toExt) {
        return { ...start, state: "error", error: "This conversion is coming soon.", progress: 0, statusText: "" };
      }

      const outMime = tool.toMime;
      const quality = tool.lossy && this.useQuality() ? this.quality() : 0.92;

      // Special: GIF -> MP4 (ffmpeg.wasm)
      if (tool.id === "gif-to-mp4") {
        this.patchItem(it.id, { progress: 35, statusText: "Loading video engine…" });
        const outBlob = await this.gifToMp4(it.file);

        const outUrl = URL.createObjectURL(outBlob);
        const outName = this.makeOutName(it.name, tool.toExt);
        const shareFile = new File([outBlob], outName, { type: outMime });

        const outBytes = outBlob.size;
        const savingsBytes = Math.max(0, it.originalBytes - outBytes);
        const savingsPct = it.originalBytes > 0 ? Math.round((savingsBytes / it.originalBytes) * 100) : 0;

        return {
          ...start,
          state: "done",
          progress: 100,
          statusText: "",
          outBlob,
          outUrl,
          outName,
          outBytes,
            outMime: outMime,
          savingsBytes,
          savingsPct,
          outW: it.w,
          outH: it.h,
          shareFile,
        };
      }

      // Default: load image into canvas
      const img = await this.loadImage(it.previewUrl);
      const { outW, outH } = this.computeResize(img.naturalWidth, img.naturalHeight);

      const canvas = document.createElement("canvas");
      canvas.width = outW;
      canvas.height = outH;

      const ctx = canvas.getContext("2d", { alpha: true });
      if (!ctx) throw new Error("Canvas not supported in this browser.");

      ctx.imageSmoothingEnabled = true;
      // @ts-ignore
      ctx.imageSmoothingQuality = "high";

      if (tool.needsBg && (outMime === "image/jpeg" || outMime === "image/bmp")) {
        this.fillBackground(ctx, outW, outH);
      } else {
        ctx.clearRect(0, 0, outW, outH);
      }

      this.patchItem(it.id, { progress: 40, statusText: "Resizing…" });
      await this.sleep(0);

      this.patchItem(it.id, { progress: 60, statusText: "Rendering…" });
      ctx.drawImage(img, 0, 0, outW, outH);
      await this.sleep(0);

      this.patchItem(it.id, { progress: 80, statusText: "Encoding…" });

      // ✅ Output blob
      let outBlob: Blob;

      if (outMime === "image/gif") {
        // single-frame GIF via gifenc (NOT canvas)
        outBlob = await this.canvasToGifBlob(canvas);
      } else {
        outBlob = await this.canvasToBlob(canvas, outMime, quality);
      }

      const outUrl = URL.createObjectURL(outBlob);
      const outName = this.makeOutName(it.name, tool.toExt);
      const shareFile = new File([outBlob], outName, { type: outMime });

      const outBytes = outBlob.size;
      const savingsBytes = Math.max(0, it.originalBytes - outBytes);
      const savingsPct = it.originalBytes > 0 ? Math.round((savingsBytes / it.originalBytes) * 100) : 0;

      return {
        ...start,
        state: "done",
        progress: 100,
        statusText: "",
        outBlob,
        outUrl,
        outName,
        outBytes,
        savingsBytes,
        savingsPct,
        outW,
        outH,
        shareFile,
      };
    } catch (e: any) {
      return { ...start, state: "error", error: e?.message || "Conversion failed.", progress: 0, statusText: "" };
    }
  }

  // ✅ Fix for your Uint8ClampedArray issue: convert to Uint8Array
  private async canvasToGifBlob(canvas: HTMLCanvasElement): Promise<Blob> {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas not supported.");

    const w = canvas.width;
    const h = canvas.height;
    const imgData = ctx.getImageData(0, 0, w, h);

    // imgData.data is Uint8ClampedArray → convert to Uint8Array
    const pixels = new Uint8Array(imgData.data.buffer);

    const palette = quantize(pixels, 256);
    const indexed = applyPalette(pixels, palette);

    const enc = GIFEncoder();
    enc.writeHeader();
    enc.writeFrame(indexed, w, h, { palette });
    enc.finish();

    const bytes = enc.bytes();
    return new Blob([bytes], { type: "image/gif" });
  }

  // ✅ ffmpeg.wasm: GIF -> MP4
  private async getFFmpeg(): Promise<any> {
  if (this.ffmpegInst) return this.ffmpegInst;

  if (!this.ffmpegLoading) {
    this.ffmpegLoading = (async () => {
      const mod = await import("@ffmpeg/ffmpeg");
      const util = await import("@ffmpeg/util");
      const { toBlobURL } = util;

      const ff = new mod.FFmpeg();

      // ✅ Important for Vite/Angular: explicit core URLs
      // Pick ONE CDN base (unpkg works well)
      const baseURL = "https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd";

      await ff.load({
        coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, "text/javascript"),
        wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, "application/wasm"),
        workerURL: await toBlobURL(`${baseURL}/ffmpeg-core.worker.js`, "text/javascript"),
      });

      this.ffmpegInst = ff;
      return ff;
    })();
  }

  return this.ffmpegLoading;
}


  private async gifToMp4(file: File): Promise<Blob> {
    try {
      const ff = await this.getFFmpeg();
      const util = await import("@ffmpeg/util");
      const fetchFile = util.fetchFile;

      const inName = `in_${Date.now()}.gif`;
      const outName = `out_${Date.now()}.mp4`;

      // write input
      await ff.writeFile(inName, await fetchFile(file));

      // convert
      // - scale to even dimensions (mp4 requirement sometimes)
      await ff.exec([
        "-i",
        inName,
        "-movflags",
        "faststart",
        "-pix_fmt",
        "yuv420p",
        "-vf",
        "scale=trunc(iw/2)*2:trunc(ih/2)*2",
        outName,
      ]);

      const data = await ff.readFile(outName); // Uint8Array
      // cleanup
      try {
        await ff.deleteFile(inName);
        await ff.deleteFile(outName);
      } catch {}

      return new Blob([data], { type: "video/mp4" });
    } catch (e: any) {
      // Most common: packages not installed OR wasm blocked
      throw new Error(
        e?.message ||
          "MP4 conversion failed. Make sure @ffmpeg/ffmpeg and @ffmpeg/util are installed, and try again on desktop Chrome/Edge."
      );
    }
  }

  private sleep(ms: number) {
    return new Promise<void>((r) => setTimeout(r, ms));
  }

  private patchItem(id: string, patch: Partial<ImgItem>) {
    this.items.set(this.items().map((x) => (x.id === id ? { ...x, ...patch } : x)));
  }

  private makeOutName(original: string, ext: string) {
    const base = original.replace(/\.[^/.]+$/, "");
    return `${base}.suai.${ext}`;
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
    const done = this.doneItems();
    if (!done.length) return;

    if (done.length === 1) {
      await this.downloadOne(done[0]);
      return;
    }

    const zip = new JSZip();
    for (const it of done) {
      zip.file(it.outName!, it.outBlob!);
    }

    const blob = await zip.generateAsync({ type: "blob" });
    const zipName = `${this.activeId()}.suai.zip`;

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = zipName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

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
          if (!b) return reject(new Error(`Encoding failed for ${mime}.`));
          resolve(b);
        },
        mime,
        quality
      );
    });
  }
}
