/// <reference lib="dom" />

import { CommonModule } from "@angular/common";
import { Component, ElementRef, computed, signal, viewChild } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { ActivatedRoute, Router, RouterModule } from "@angular/router";

type FilterId = "grayscale" | "sepia" | "invert" | "pixelate" | "vignette" | "blur" | "duotone";
type OutFormat = "image/png" | "image/jpeg" | "image/webp";

type FilterDef = { id: FilterId; label: string; icon: string; hasIntensity: boolean };

@Component({
  standalone: true,
  selector: "app-image-filters",
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: "./image-filters.page.html",
  styleUrls: ["./image-filters.page.scss"],
})
export class ImageFiltersPage {
  private canvasRef = viewChild<ElementRef<HTMLCanvasElement>>("canvas");

  readonly filters: FilterDef[] = [
    { id: "grayscale", label: "Grayscale", icon: "⚫", hasIntensity: true },
    { id: "sepia", label: "Sepia", icon: "🟤", hasIntensity: true },
    { id: "invert", label: "Invert", icon: "🌓", hasIntensity: false },
    { id: "pixelate", label: "Pixelate", icon: "🔲", hasIntensity: true },
    { id: "vignette", label: "Vignette", icon: "🖤", hasIntensity: true },
    { id: "blur", label: "Blur", icon: "💧", hasIntensity: true },
    { id: "duotone", label: "Duotone", icon: "🎨", hasIntensity: true },
  ];

  activeId = signal<FilterId>("grayscale");
  intensity = signal(70); // 0..100, meaning depends on filter
  duotoneA = signal("#1e1b4b");
  duotoneB = signal("#f97316");

  busy = signal(false);
  fileName = signal("");
  srcImg = signal<HTMLImageElement | null>(null);
  srcW = 0;
  srcH = 0;

  outFormat = signal<OutFormat>("image/jpeg");
  quality = signal(0.92);
  outUrl = signal<string | null>(null);
  outBytes = signal(0);
  originalBytes = signal(0);

  hasFile = computed(() => !!this.srcImg());
  hasOutput = computed(() => !!this.outUrl());

  constructor(private route: ActivatedRoute, private router: Router) {
    const requested = (this.route.snapshot.paramMap.get("mode") || "") as FilterId;
    if (this.filters.some((f) => f.id === requested)) {
      this.activeId.set(requested);
    }
  }

  selectFilter(id: FilterId) {
    this.activeId.set(id);
    this.router.navigate(["/tools/image-tools/filters", id], { replaceUrl: true });
    this.render();
  }

  async onPick(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0] || null;
    input.value = "";
    if (!file) return;

    this.busy.set(true);
    try {
      const url = URL.createObjectURL(file);
      const img = await this.loadImage(url);
      this.srcImg.set(img);
      this.srcW = img.naturalWidth;
      this.srcH = img.naturalHeight;
      this.fileName.set(file.name);
      this.originalBytes.set(file.size);
      this.outFormat.set(file.type === "image/png" ? "image/png" : "image/jpeg");
      // Let Angular create the <canvas>, which only exists once a photo is loaded.
      await new Promise((r) => setTimeout(r));
      await this.render();
      URL.revokeObjectURL(url);
    } finally {
      this.busy.set(false);
    }
  }

  private loadImage(url: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Could not read this image."));
      img.src = url;
    });
  }

  resetAll() {
    this.srcImg.set(null);
    this.srcW = 0;
    this.srcH = 0;
    this.fileName.set("");
    this.outUrl.set(null);
  }

  activeDef(): FilterDef {
    return this.filters.find((f) => f.id === this.activeId())!;
  }

  async onAdjust() {
    await this.render();
  }

  private async render() {
    const img = this.srcImg();
    const canvas = this.canvasRef()?.nativeElement;
    if (!img || !canvas) return;

    const w = this.srcW;
    const h = this.srcH;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.filter = "none";
    ctx.clearRect(0, 0, w, h);

    const id = this.activeId();
    const amt = this.intensity() / 100;

    if (id === "blur") {
      ctx.filter = `blur(${(amt * 12).toFixed(1)}px)`;
      ctx.drawImage(img, 0, 0, w, h);
      ctx.filter = "none";
    } else if (id === "pixelate") {
      const block = Math.max(2, Math.round(2 + amt * 38));
      const sw = Math.max(1, Math.round(w / block));
      const sh = Math.max(1, Math.round(h / block));
      const tmp = document.createElement("canvas");
      tmp.width = sw;
      tmp.height = sh;
      const tctx = tmp.getContext("2d")!;
      tctx.imageSmoothingEnabled = true;
      tctx.drawImage(img, 0, 0, sw, sh);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tmp, 0, 0, sw, sh, 0, 0, w, h);
      ctx.imageSmoothingEnabled = true;
    } else {
      ctx.drawImage(img, 0, 0, w, h);
    }

    if (id === "grayscale" || id === "sepia" || id === "invert" || id === "duotone") {
      const data = ctx.getImageData(0, 0, w, h);
      this.applyPixelFilter(data, id, amt);
      ctx.putImageData(data, 0, 0);
    }

    if (id === "vignette") {
      const grad = ctx.createRadialGradient(
        w / 2,
        h / 2,
        Math.min(w, h) * 0.3,
        w / 2,
        h / 2,
        Math.max(w, h) * 0.72
      );
      grad.addColorStop(0, "rgba(0,0,0,0)");
      grad.addColorStop(1, `rgba(0,0,0,${(0.15 + amt * 0.65).toFixed(2)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    await this.exportOut(canvas);
  }

  private hexToRgb(hex: string): [number, number, number] {
    const m = hex.replace("#", "");
    return [parseInt(m.slice(0, 2), 16), parseInt(m.slice(2, 4), 16), parseInt(m.slice(4, 6), 16)];
  }

  private applyPixelFilter(data: ImageData, id: FilterId, amt: number) {
    const d = data.data;
    const [da0, da1, da2] = id === "duotone" ? this.hexToRgb(this.duotoneA()) : [0, 0, 0];
    const [db0, db1, db2] = id === "duotone" ? this.hexToRgb(this.duotoneB()) : [255, 255, 255];

    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];

      if (id === "invert") {
        d[i] = r + (255 - r - r) * amt;
        d[i + 1] = g + (255 - g - g) * amt;
        d[i + 2] = b + (255 - b - b) * amt;
        continue;
      }

      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      if (id === "grayscale") {
        d[i] = r + (lum - r) * amt;
        d[i + 1] = g + (lum - g) * amt;
        d[i + 2] = b + (lum - b) * amt;
      } else if (id === "sepia") {
        const sr = Math.min(255, 0.393 * r + 0.769 * g + 0.189 * b);
        const sg = Math.min(255, 0.349 * r + 0.686 * g + 0.168 * b);
        const sb = Math.min(255, 0.272 * r + 0.534 * g + 0.131 * b);
        d[i] = r + (sr - r) * amt;
        d[i + 1] = g + (sg - g) * amt;
        d[i + 2] = b + (sb - b) * amt;
      } else if (id === "duotone") {
        const t = lum / 255;
        const tr = da0 + (db0 - da0) * t;
        const tg = da1 + (db1 - da1) * t;
        const tb = da2 + (db2 - da2) * t;
        d[i] = r + (tr - r) * amt;
        d[i + 1] = g + (tg - g) * amt;
        d[i + 2] = b + (tb - b) * amt;
      }
    }
  }

  private async exportOut(canvas: HTMLCanvasElement) {
    const mime = this.outFormat();
    const q = mime === "image/png" ? undefined : this.quality();
    const blob: Blob = await new Promise((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Export failed."))), mime, q)
    );
    const prev = this.outUrl();
    if (prev) URL.revokeObjectURL(prev);
    this.outUrl.set(URL.createObjectURL(blob));
    this.outBytes.set(blob.size);
  }

  download() {
    const url = this.outUrl();
    if (!url) return;
    const ext = this.outFormat() === "image/png" ? "png" : this.outFormat() === "image/webp" ? "webp" : "jpg";
    const base = this.fileName().replace(/\.[^/.]+$/, "") || "filtered";
    const a = document.createElement("a");
    a.href = url;
    a.download = `${base}-${this.activeId()}.${ext}`;
    a.click();
  }

  prettyBytes(n: number) {
    if (!n) return "0 B";
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  }
}
