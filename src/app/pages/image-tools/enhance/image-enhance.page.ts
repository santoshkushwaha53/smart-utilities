/// <reference lib="dom" />

import { CommonModule } from "@angular/common";
import { Component, ElementRef, computed, signal, viewChild } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterModule } from "@angular/router";

type OutFormat = "image/png" | "image/jpeg" | "image/webp";

@Component({
  standalone: true,
  selector: "app-image-enhance",
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: "./image-enhance.page.html",
  styleUrls: ["./image-enhance.page.scss"],
})
export class ImageEnhancePage {
  private canvasRef = viewChild<ElementRef<HTMLCanvasElement>>("canvas");

  busy = signal(false);
  fileName = signal("");
  srcImg = signal<HTMLImageElement | null>(null);
  srcW = 0;
  srcH = 0;

  // adjustments
  brightness = signal(0); // -100..100
  contrast = signal(0); // -100..100
  saturation = signal(0); // -100..100
  sharpen = signal(0); // 0..100
  denoise = signal(0); // 0..100

  outFormat = signal<OutFormat>("image/jpeg");
  quality = signal(0.92);

  outUrl = signal<string | null>(null);
  outBytes = signal(0);
  originalBytes = signal(0);

  hasFile = computed(() => !!this.srcImg());
  isAdjusted = computed(
    () =>
      this.brightness() !== 0 ||
      this.contrast() !== 0 ||
      this.saturation() !== 0 ||
      this.sharpen() !== 0 ||
      this.denoise() !== 0
  );
  hasOutput = computed(() => !!this.outUrl());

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
      this.resetAdjustments();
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

  resetAdjustments() {
    this.brightness.set(0);
    this.contrast.set(0);
    this.saturation.set(0);
    this.sharpen.set(0);
    this.denoise.set(0);
    this.outUrl.set(null);
  }

  autoEnhance() {
    this.brightness.set(6);
    this.contrast.set(12);
    this.saturation.set(14);
    this.sharpen.set(35);
    this.denoise.set(0);
    this.render();
  }

  resetAll() {
    this.srcImg.set(null);
    this.srcW = 0;
    this.srcH = 0;
    this.fileName.set("");
    this.resetAdjustments();
  }

  // Debounced-ish re-render trigger used by slider (change) events.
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

    // Brightness/contrast/saturation via the canvas CSS-style filter pipeline —
    // fast, GPU-accelerated and exactly how browsers already do these ops.
    const b = 100 + this.brightness();
    const c = 100 + this.contrast();
    const s = 100 + this.saturation();
    ctx.filter = `brightness(${b}%) contrast(${c}%) saturate(${s}%)`;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    ctx.filter = "none";

    // Denoise (smoothing) and sharpen are true pixel-convolution passes —
    // CSS filters have no equivalent, so we do them by hand on the ImageData.
    if (this.denoise() > 0) {
      const amt = this.denoise() / 100;
      const data = ctx.getImageData(0, 0, w, h);
      const blurred = this.boxBlur3x3(data);
      this.blendInto(data, blurred, amt);
      ctx.putImageData(data, 0, 0);
    }

    if (this.sharpen() > 0) {
      const amt = this.sharpen() / 100;
      const data = ctx.getImageData(0, 0, w, h);
      const sharpened = this.convolve3x3(data, [0, -1, 0, -1, 5, -1, 0, -1, 0]);
      this.blendInto(data, sharpened, amt);
      ctx.putImageData(data, 0, 0);
    }

    await this.exportOut(canvas);
  }

  private boxBlur3x3(src: ImageData): ImageData {
    return this.convolve3x3(src, [1, 1, 1, 1, 1, 1, 1, 1, 1], 9);
  }

  /** 3x3 convolution over RGB channels; alpha is passed through untouched. */
  private convolve3x3(src: ImageData, kernel: number[], divisor = 1): ImageData {
    const { width: w, height: h, data } = src;
    const out = new ImageData(w, h);
    const outData = out.data;
    const k = kernel;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const o = (y * w + x) * 4;
        let r = 0,
          g = 0,
          bch = 0;
        let ki = 0;
        for (let ky = -1; ky <= 1; ky++) {
          const yy = Math.min(h - 1, Math.max(0, y + ky));
          for (let kx = -1; kx <= 1; kx++) {
            const xx = Math.min(w - 1, Math.max(0, x + kx));
            const idx = (yy * w + xx) * 4;
            const weight = k[ki++];
            r += data[idx] * weight;
            g += data[idx + 1] * weight;
            bch += data[idx + 2] * weight;
          }
        }
        outData[o] = this.clamp255(r / divisor);
        outData[o + 1] = this.clamp255(g / divisor);
        outData[o + 2] = this.clamp255(bch / divisor);
        outData[o + 3] = data[o + 3];
      }
    }
    return out;
  }

  /** Linearly blend `processed` into `base` in place, by factor `amt` (0..1). */
  private blendInto(base: ImageData, processed: ImageData, amt: number) {
    const a = base.data;
    const b = processed.data;
    for (let i = 0; i < a.length; i += 4) {
      a[i] = a[i] + (b[i] - a[i]) * amt;
      a[i + 1] = a[i + 1] + (b[i + 1] - a[i + 1]) * amt;
      a[i + 2] = a[i + 2] + (b[i + 2] - a[i + 2]) * amt;
    }
  }

  private clamp255(v: number) {
    return v < 0 ? 0 : v > 255 ? 255 : v;
  }

  private async exportOut(canvas: HTMLCanvasElement) {
    const mime = this.outFormat();
    const q = mime === "image/png" ? undefined : this.quality();
    const blob: Blob = await new Promise((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Export failed."))),
        mime,
        q
      )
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
    const base = this.fileName().replace(/\.[^/.]+$/, "") || "enhanced";
    const a = document.createElement("a");
    a.href = url;
    a.download = `${base}-enhanced.${ext}`;
    a.click();
  }

  prettyBytes(n: number) {
    if (!n) return "0 B";
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  }
}
