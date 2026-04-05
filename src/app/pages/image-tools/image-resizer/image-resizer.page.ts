// =========================================================
// FILE: src/app/pages/image-tools/image-resizer/image-resizer.page.ts
// (FULL REPLACE)
// =========================================================

import { CommonModule } from "@angular/common";
import { Component, computed, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterModule } from "@angular/router";
import { ShareWidgetComponent, SharePayload } from "../../../shared/share-widget.component";
import { ActivatedRoute } from "@angular/router";

type Seg = "popular" | "social" | "docs" | "market" | "all";
type Badge = "Popular" | "New";
type ItemState = "queued" | "processing" | "done" | "error";
type FitMode = "contain" | "cover" | "stretch";
type OutFmt = "keep" | "jpg" | "png" | "webp";

type Preset = {
  id: string;
  title: string;
  desc: string;
  icon: string;
  badge?: Badge;
  seg: Seg;
  kind: "Social" | "Document" | "Product" | "Custom";
  w: number;
  h: number;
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
  templateUrl: "./image-resizer.page.html",
  styleUrls: ["./image-resizer.page.scss"],
})
export class ImageResizerPage {
  pageUrl = typeof window !== "undefined" ? window.location.href : "";
private route = inject(ActivatedRoute);
constructor() {
  this.route.params.subscribe((p) => {
    const type = (p["type"] || "custom").toString();

    // ✅ Reload editor state when switching type
    this.busy.set(false);
    this.progress.set(0);
    this.clearAll(); // clears list + revokes urls

    // ✅ Apply preset if exists, else "custom"
    const exists = this.presets().some((x) => x.id === type);
    const nextId = exists ? type : "custom";

    this.activeId.set(nextId);

    const preset = this.presets().find((x) => x.id === nextId);
    if (preset) {
      this.targetW.set(preset.w);
      this.targetH.set(preset.h);
      this.aspectRatio.set(preset.w / Math.max(1, preset.h));
      this.lockAspect.set(true);
      this.fitMode.set("contain");
    }

    // update share URL
    this.pageUrl = typeof window !== "undefined" ? window.location.href : "";
  });
}

  // --- new pro signals ---
  compareMode = signal(false);
  fileInfo = signal<{ name: string; size: string; w: number; h: number } | null>(null);
  copyDone = signal(false);

  // hub UI
  q = signal("");
  seg = signal<Seg>("popular");

  // active preset
  activeId = signal<string>("ig-square");

  // workspace
  items = signal<ImgItem[]>([]);
  busy = signal(false);
  progress = signal(0);

  // settings
  targetW = signal(1080);
  targetH = signal(1080);

  lockAspect = signal(true);
  // used when lockAspect is ON
  aspectRatio = signal(1); // w/h

  noUpscale = signal(true);
  fitMode = signal<FitMode>("contain");

  outFormat = signal<OutFmt>("keep");

  // quality (only for lossy outputs)
  useQuality = signal(true);
  quality = signal(0.92);

  // background for JPG when input has alpha
  bgMode = signal<"white" | "black" | "checker">("white");

  presets = signal<Preset[]>([
    // Popular
    {
      id: "ig-square",
      title: "Instagram Square",
      desc: "Perfect square post size (safe default).",
      icon: "🟪",
      badge: "Popular",
      seg: "popular",
      kind: "Social",
      w: 1080,
      h: 1080,
      keywords: ["instagram", "square", "1080", "post"],
    },
    {
      id: "ig-story",
      title: "Instagram Story",
      desc: "Story / reel canvas (9:16).",
      icon: "📱",
      badge: "Popular",
      seg: "popular",
      kind: "Social",
      w: 1080,
      h: 1920,
      keywords: ["instagram", "story", "reel", "1080", "1920", "9:16"],
    },
    {
      id: "li-banner",
      title: "LinkedIn Banner",
      desc: "Professional banner size for profiles.",
      icon: "💼",
      badge: "Popular",
      seg: "popular",
      kind: "Social",
      w: 1584,
      h: 396,
      keywords: ["linkedin", "banner", "cover", "1584", "396"],
    },
    {
      id: "a4-300",
      title: "A4 @ 300 DPI",
      desc: "Print-ready A4 (approx pixels).",
      icon: "📄",
      badge: "Popular",
      seg: "popular",
      kind: "Document",
      w: 2480,
      h: 3508,
      keywords: ["a4", "print", "document", "2480", "3508"],
    },

    // Social
    {
      id: "fb-cover",
      title: "Facebook Cover",
      desc: "Cover photo size for pages/profiles.",
      icon: "🟦",
      seg: "social",
      kind: "Social",
      w: 820,
      h: 312,
      keywords: ["facebook", "cover", "820", "312"],
    },
    {
      id: "yt-thumb",
      title: "YouTube Thumbnail",
      desc: "Standard 16:9 thumbnail canvas.",
      icon: "▶️",
      seg: "social",
      kind: "Social",
      w: 1280,
      h: 720,
      keywords: ["youtube", "thumbnail", "1280", "720", "16:9"],
    },
    {
      id: "x-header",
      title: "X / Twitter Header",
      desc: "Header size for profiles.",
      icon: "🖤",
      seg: "social",
      kind: "Social",
      w: 1500,
      h: 500,
      keywords: ["twitter", "x", "header", "1500", "500"],
    },

    // Docs
    {
      id: "passport",
      title: "Passport Photo",
      desc: "Common passport photo canvas (varies by country).",
      icon: "🪪",
      badge: "New",
      seg: "docs",
      kind: "Document",
      w: 600,
      h: 600,
      keywords: ["passport", "photo", "id", "600"],
    },
    {
      id: "id-card",
      title: "ID Card (Landscape)",
      desc: "Generic ID card ratio for templates.",
      icon: "🧾",
      seg: "docs",
      kind: "Document",
      w: 1012,
      h: 638,
      keywords: ["id", "card", "1012", "638"],
    },

    // Marketplace
    {
      id: "amazon-main",
      title: "Marketplace Main Image",
      desc: "Clean square product canvas.",
      icon: "🛒",
      seg: "market",
      kind: "Product",
      w: 2000,
      h: 2000,
      keywords: ["amazon", "product", "square", "2000"],
    },
    {
      id: "shopify-hero",
      title: "Shop Hero Banner",
      desc: "Wide banner for store hero sections.",
      icon: "🏷️",
      seg: "market",
      kind: "Product",
      w: 1920,
      h: 800,
      keywords: ["shop", "hero", "banner", "1920", "800"],
    },
  ]);

  activePreset = computed(() => this.presets().find((p) => p.id === this.activeId()));

  heroTitle = computed(() => "Resize Image");
  heroPill = computed(() => "Image Resizer Pro • Batch ready • Runs locally • Privacy-first");

  filtered = computed(() => {
    const q = (this.q() || "").trim().toLowerCase();
    const seg = this.seg();

    const base = this.presets().filter((p) => {
      if (seg === "all") return true;
      if (seg === "popular") return p.badge === "Popular";
      return p.seg === seg;
    });

    if (!q) return base;

    return base.filter((p) => {
      const hay = [p.title, p.desc, p.kind, `${p.w}x${p.h}`, ...(p.keywords || [])].join(" ").toLowerCase();
      return hay.includes(q);
    });
  });

  totalOriginalBytes = computed(() => this.items().reduce((a, b) => a + (b.originalBytes || 0), 0));
  canDownloadAll = computed(() => this.items().some((x) => x.state === "done" && x.outBlob));

  // ----- output helpers -----
  private mimeFor(fmt: OutFmt, fallback: string) {
    if (fmt === "keep") return fallback;
    if (fmt === "jpg") return "image/jpeg";
    if (fmt === "png") return "image/png";
    if (fmt === "webp") return "image/webp";
    return fallback;
  }
  private extFor(fmt: OutFmt, fallbackExt: string) {
    if (fmt === "keep") return fallbackExt;
    if (fmt === "jpg") return "jpg";
    if (fmt === "png") return "png";
    if (fmt === "webp") return "webp";
    return fallbackExt;
  }

  outFormatLabel = computed(() => {
    const f = this.outFormat();
    return f === "keep" ? "Keep original" : f.toUpperCase();
  });

  isLossyOutput = computed(() => {
    const f = this.outFormat();
    return f === "jpg" || f === "webp" || f === "keep"; // keep might be jpg/webp; we handle per-file in encoder
  });

  needsBgOutput = computed(() => {
    const f = this.outFormat();
    return f === "jpg";
  });

  supportedOutput = computed(() => {
    // If "keep", we encode using original mime when possible; if original mime unsupported, we fallback to png.
    // So "keep" is always OK. But explicit jpg/png/webp should be checked.
    const f = this.outFormat();
    if (f === "keep") return true;
    const mime = this.mimeFor(f, "image/png");
    return this.canEncode(mime);
  });

  // ✅ Share payloads (no template spread)
  shareOne = computed(() => {
    const first = this.items().find((x) => x.state === "done" && x.outBlob && x.outName);
    if (!first) return { enabled: false, payload: { title: "Image Resizer", text: "Resized locally" } as SharePayload };

    const file = new File([first.outBlob!], first.outName!, { type: first.outBlob!.type });
    return {
      enabled: true,
      payload: {
        title: "Image Resizer",
        text: "Resized locally using SmartUtilitiesAI",
        url: this.pageUrl,
        file,
      } as SharePayload,
    };
  });

  shareAll = computed(() => {
    const doneCount = this.items().filter((x) => x.state === "done" && x.outBlob).length;
    if (!doneCount) return { enabled: false, payload: { title: "Image Resizer", text: "Resized locally" } as SharePayload };

    return {
      enabled: true,
      payload: {
        title: "Image Resizer",
        text: `Resized ${doneCount} file(s) locally using SmartUtilitiesAI.`,
        url: this.pageUrl,
        file: null,
      } as SharePayload,
    };
  });

  shareOneEnabled = computed(() => this.shareOne().enabled);
  shareOnePayload = computed<SharePayload>(() => (this.shareOne().payload as SharePayload) || { title: "Image Resizer" });

  shareAllEnabled = computed(() => this.shareAll().enabled);
  shareAllPayload = computed<SharePayload>(() => (this.shareAll().payload as SharePayload) || { title: "Image Resizer" });

  // ----- Hub actions -----
  setQ(v: string) {
    this.q.set(v || "");
    if ((v || "").trim().length > 0) this.seg.set("all");
  }
  setSeg(s: Seg) {
    this.seg.set(s);
  }

  usePreset(id: string) {
    const p = this.presets().find((x) => x.id === id);
    if (!p) return;

    this.activeId.set(id);

    // apply size + ratio
    this.targetW.set(p.w);
    this.targetH.set(p.h);
    this.aspectRatio.set(p.w / Math.max(1, p.h));

    // default: lock aspect for presets
    this.lockAspect.set(true);

    // nice default
    this.fitMode.set("contain");
  }

  toggleLockAspect(on: boolean) {
    this.lockAspect.set(!!on);
    if (on) {
      // re-calc ratio from current targets
      this.aspectRatio.set(this.targetW() / Math.max(1, this.targetH()));
    }
  }

  setTargetW(v: any) {
    const w = Math.max(16, Math.floor(this.toNumber(v, this.targetW())));
    this.targetW.set(w);

    if (this.lockAspect()) {
      const r = this.aspectRatio() || 1;
      const h = Math.max(16, Math.round(w / Math.max(0.0001, r)));
      this.targetH.set(h);
    } else {
      this.aspectRatio.set(this.targetW() / Math.max(1, this.targetH()));
    }
  }

  setTargetH(v: any) {
    const h = Math.max(16, Math.floor(this.toNumber(v, this.targetH())));
    this.targetH.set(h);

    if (this.lockAspect()) {
      const r = this.aspectRatio() || 1;
      const w = Math.max(16, Math.round(h * r));
      this.targetW.set(w);
    } else {
      this.aspectRatio.set(this.targetW() / Math.max(1, this.targetH()));
    }
  }

  setOutFormat(fmt: OutFmt) {
    this.outFormat.set(fmt);
    // If user chooses lossless output, quality toggle doesn’t matter (but we keep state).
    // If user chooses explicit format, update supported check automatically via computed.
  }

  // ----- File handling -----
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
      };

      try {
        const dim = await this.getImageDims(previewUrl);
        it.w = dim.w;
        it.h = dim.h;

        // if first item, set aspect ratio for lock + populate fileInfo
        if (this.items().length === 0 && next.length === 0 && dim.w && dim.h) {
          const r = dim.w / Math.max(1, dim.h);
          if (Number.isFinite(r) && r > 0) this.aspectRatio.set(r);

          this.fileInfo.set({
            name: f.name,
            size: this.prettyBytes(f.size),
            w: dim.w,
            h: dim.h,
          });
        }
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
    this.fileInfo.set(null);
  }

  // ----- Resize engine -----
  async resizeAll() {
    const list = this.items();
    if (!list.length) return;
    if (!this.supportedOutput()) return;

    this.busy.set(true);
    this.progress.set(0);

    this.items.set(
      list.map((x) => ({
        ...x,
        state: "queued",
        error: undefined,
        progress: 0,
        statusText: "",
        shareFile: undefined,
      }))
    );

    const total = this.items().length;

    for (let i = 0; i < total; i++) {
      const it = this.items()[i];
      const next = await this.resizeOne(it);
      this.items.set(this.items().map((x) => (x.id === next.id ? next : x)));

      const avg = this.items().reduce((a, x) => a + (x.progress ?? 0), 0) / Math.max(1, total);
      this.progress.set(Math.round(avg));
    }

    this.busy.set(false);
  }

  async resizeOne(it: ImgItem): Promise<ImgItem> {
    if (it.outUrl) URL.revokeObjectURL(it.outUrl);

    const start: ImgItem = {
      ...it,
      state: "processing",
      error: undefined,
      progress: 10,
      statusText: "Preparing…",
      shareFile: undefined,
    };

    try {
      const img = await this.loadImage(it.previewUrl);

      const inW = img.naturalWidth || it.w || 1;
      const inH = img.naturalHeight || it.h || 1;

      const outW = Math.max(16, Math.floor(this.targetW()));
      const outH = Math.max(16, Math.floor(this.targetH()));

      const canvas = document.createElement("canvas");
      canvas.width = outW;
      canvas.height = outH;

      const ctx = canvas.getContext("2d", { alpha: true });
      if (!ctx) throw new Error("Canvas not supported in this browser.");

      ctx.imageSmoothingEnabled = true;
      // @ts-ignore
      ctx.imageSmoothingQuality = "high";

      // Decide output mime/ext
      const originalExt = this.guessExt(it.name, it.type);
      const fmt = this.outFormat();
      let outMime = this.mimeFor(fmt, it.type || "image/png");
      let outExt = this.extFor(fmt, originalExt);

      // If keeping original but browser can’t encode that mime, fallback to PNG
      if (fmt === "keep" && outMime && !this.canEncode(outMime)) {
        outMime = "image/png";
        outExt = "png";
      }

      // For jpg output (explicit or keep->jpg), fill bg if input might have alpha
      const needsBg = outMime === "image/jpeg";
      if (needsBg) this.fillBackground(ctx, outW, outH);
      else ctx.clearRect(0, 0, outW, outH);

      this.patchItem(it.id, { progress: 32, statusText: "Resizing…" });
      await this.sleep(0);

      // draw according to mode
      const mode = this.fitMode();
      this.patchItem(it.id, { progress: 55, statusText: "Rendering…" });

      if (mode === "stretch") {
        ctx.drawImage(img, 0, 0, outW, outH);
      } else {
        const scaleContain = Math.min(outW / inW, outH / inH);
        const scaleCover = Math.max(outW / inW, outH / inH);
        let scale = mode === "cover" ? scaleCover : scaleContain;

        if (this.noUpscale()) scale = Math.min(scale, 1);

        const drawW = Math.round(inW * scale);
        const drawH = Math.round(inH * scale);
        const dx = Math.round((outW - drawW) / 2);
        const dy = Math.round((outH - drawH) / 2);

        ctx.drawImage(img, dx, dy, drawW, drawH);
      }

      await this.sleep(0);

      this.patchItem(it.id, { progress: 78, statusText: "Encoding…" });

      // quality only for lossy
      const q = this.useQuality() ? this.quality() : 0.92;
      const useQ = outMime === "image/jpeg" || outMime === "image/webp";
      const outBlob = await this.canvasToBlob(canvas, outMime, useQ ? q : 0.92);

      const outUrl = URL.createObjectURL(outBlob);
      const outName = this.makeOutName(it.name, outExt);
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
      return {
        ...start,
        state: "error",
        error: e?.message || "Resize failed.",
        progress: 0,
        statusText: "",
      };
    }
  }

  // ----- Background fill (for JPG) -----
  private fillBackground(ctx: CanvasRenderingContext2D, w: number, h: number) {
    const mode = this.bgMode();
    if (mode === "checker") {
      const s = 14;
      for (let y = 0; y < h; y += s) {
        for (let x = 0; x < w; x += s) {
          const odd = ((x / s) + y / s) % 2;
          ctx.fillStyle = odd ? "rgba(255,255,255,1)" : "rgba(225,225,225,1)";
          ctx.fillRect(x, y, s, s);
        }
      }
      return;
    }
    ctx.fillStyle = mode === "black" ? "#000" : "#fff";
    ctx.fillRect(0, 0, w, h);
  }

  // ----- Download helpers -----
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
      await new Promise((r) => setTimeout(r, 120));
    }
  }

  async copyToClipboard(it?: ImgItem) {
    // If no item passed, pick the first done item
    const target = it ?? this.items().find((x) => x.state === "done" && x.outBlob);
    if (!target?.outBlob) return;
    try {
      if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
        const pngBlob = target.outBlob.type === "image/png"
          ? target.outBlob
          : await this.blobToPng(target.outBlob);
        await navigator.clipboard.write([new ClipboardItem({ "image/png": pngBlob })]);
      } else {
        await this.downloadOne(target);
      }
      this.copyDone.set(true);
      setTimeout(() => this.copyDone.set(false), 2000);
    } catch {
      await this.downloadOne(target);
    }
  }

  private blobToPng(blob: Blob): Promise<Blob> {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext("2d");
        if (!ctx) { URL.revokeObjectURL(url); return reject(new Error("No canvas")); }
        ctx.drawImage(img, 0, 0);
        URL.revokeObjectURL(url);
        canvas.toBlob((b) => b ? resolve(b) : reject(new Error("toBlob failed")), "image/png");
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("img load failed")); };
      img.src = url;
    });
  }

  // ----- Small utils -----
  private patchItem(id: string, patch: Partial<ImgItem>) {
    this.items.set(this.items().map((x) => (x.id === id ? { ...x, ...patch } : x)));
  }

  private sleep(ms: number) {
    return new Promise<void>((r) => setTimeout(r, ms));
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
    const clamped = Math.max(0.6, Math.min(1, n));
    this.quality.set(clamped);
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

  private guessExt(name: string, mime: string) {
    const m = (name || "").match(/\.([a-zA-Z0-9]+)$/);
    if (m?.[1]) return m[1].toLowerCase();
    if (mime === "image/jpeg") return "jpg";
    if (mime === "image/png") return "png";
    if (mime === "image/webp") return "webp";
    if (mime === "image/gif") return "gif";
    if (mime === "image/bmp") return "bmp";
    if (mime === "image/avif") return "avif";
    if (mime === "image/svg+xml") return "svg";
    return "png";
  }

  private makeOutName(original: string, ext: string) {
    const base = (original || "image").replace(/\.[^/.]+$/, "");
    return `${base}.suai.${ext}`;
  }

  // ----- Image IO -----
  private loadImage(url: string) {
    return new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Unable to read image (unsupported or corrupted)."));
      img.src = url;
    });
  }

  private getImageDims(url: string) {
    return new Promise<{ w: number; h: number }>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
      img.onerror = () => reject(new Error("Unable to read image."));
      img.src = url;
    });
  }

  private canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number) {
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
}
