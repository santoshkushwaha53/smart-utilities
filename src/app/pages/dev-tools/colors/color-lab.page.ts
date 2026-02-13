import { CommonModule } from "@angular/common";
import { Component, ElementRef, ViewChild } from "@angular/core";
import { FormsModule } from "@angular/forms";

type RGB = { r: number; g: number; b: number };
type HSL = { h: number; s: number; l: number };

@Component({
  standalone: true,
  selector: "app-color-lab-page",
  imports: [CommonModule, FormsModule],
  templateUrl: "./color-lab.page.html",
  styleUrls: ["./color-lab.page.scss"],
})
export class ColorLabPage {
  // UI state
  hex = "#22c55e";
  rgb: RGB = { r: 34, g: 197, b: 94 };
  hsl: HSL = { h: 145, s: 71, l: 45 };

  // Image
  imgName = "";
  imgLoaded = false;
  imgW = 0;
  imgH = 0;

  // Canvas refs
  @ViewChild("canvas", { static: true }) canvasRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild("fileInput", { static: true }) fileInputRef!: ElementRef<HTMLInputElement>;

  // Palette
  paletteSize = 8;
  palette: { hex: string; rgb: RGB; text: "#000" | "#fff"; contrastOnWhite: number; contrastOnBlack: number }[] = [];

  // Eyedropper
  hoveredHex = "";
  hoveredXY = { x: 0, y: 0 };

  // Messages
  toast = "";

  ngAfterViewInit() {
    // init from hex
    this.setFromHex(this.hex);
  }

  // -----------------------------
  // Color conversions
  // -----------------------------
  clampByte(n: number) {
    return Math.max(0, Math.min(255, Math.round(n)));
  }

  hexToRgb(hex: string): RGB | null {
    const h = (hex || "").trim().replace("#", "");
    if (![3, 6].includes(h.length)) return null;
    const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
    const num = Number.parseInt(full, 16);
    if (Number.isNaN(num)) return null;
    return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
  }

  rgbToHex({ r, g, b }: RGB): string {
    const toHex = (n: number) => this.clampByte(n).toString(16).padStart(2, "0");
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }

  rgbToHsl({ r, g, b }: RGB): HSL {
    const rn = r / 255, gn = g / 255, bn = b / 255;
    const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
    const d = max - min;
    let h = 0;
    let s = 0;
    const l = (max + min) / 2;

    if (d !== 0) {
      s = d / (1 - Math.abs(2 * l - 1));
      switch (max) {
        case rn: h = ((gn - bn) / d) % 6; break;
        case gn: h = (bn - rn) / d + 2; break;
        case bn: h = (rn - gn) / d + 4; break;
      }
      h *= 60;
      if (h < 0) h += 360;
    }

    return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
  }

  hslToRgb({ h, s, l }: HSL): RGB {
    const sn = s / 100;
    const ln = l / 100;
    const c = (1 - Math.abs(2 * ln - 1)) * sn;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = ln - c / 2;

    let rp = 0, gp = 0, bp = 0;
    if (0 <= h && h < 60) { rp = c; gp = x; bp = 0; }
    else if (60 <= h && h < 120) { rp = x; gp = c; bp = 0; }
    else if (120 <= h && h < 180) { rp = 0; gp = c; bp = x; }
    else if (180 <= h && h < 240) { rp = 0; gp = x; bp = c; }
    else if (240 <= h && h < 300) { rp = x; gp = 0; bp = c; }
    else { rp = c; gp = 0; bp = x; }

    return {
      r: this.clampByte((rp + m) * 255),
      g: this.clampByte((gp + m) * 255),
      b: this.clampByte((bp + m) * 255),
    };
  }

  // -----------------------------
  // Contrast + accessibility
  // -----------------------------
  relLum({ r, g, b }: RGB) {
    const f = (u: number) => {
      const v = u / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  }

  contrast(a: RGB, b: RGB) {
    const L1 = this.relLum(a);
    const L2 = this.relLum(b);
    const hi = Math.max(L1, L2);
    const lo = Math.min(L1, L2);
    return (hi + 0.05) / (lo + 0.05);
  }

  bestTextColor(bg: RGB): "#000" | "#fff" {
    const black: RGB = { r: 0, g: 0, b: 0 };
    const white: RGB = { r: 255, g: 255, b: 255 };
    return this.contrast(bg, white) >= this.contrast(bg, black) ? "#fff" : "#000";
  }

  // -----------------------------
  // UI handlers
  // -----------------------------
  setFromHex(hex: string) {
    const rgb = this.hexToRgb(hex);
    if (!rgb) return;
    this.hex = this.rgbToHex(rgb);
    this.rgb = rgb;
    this.hsl = this.rgbToHsl(rgb);
  }

  onColorPickerChange(v: string) {
    this.setFromHex(v);
  }

  onRgbChange() {
    const rgb: RGB = { r: this.clampByte(this.rgb.r), g: this.clampByte(this.rgb.g), b: this.clampByte(this.rgb.b) };
    this.setFromHex(this.rgbToHex(rgb));
  }

  onHslChange() {
    const h = ((this.hsl.h % 360) + 360) % 360;
    const s = Math.max(0, Math.min(100, Math.round(this.hsl.s)));
    const l = Math.max(0, Math.min(100, Math.round(this.hsl.l)));
    const rgb = this.hslToRgb({ h, s, l });
    this.setFromHex(this.rgbToHex(rgb));
  }

  async copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      this.showToast("Copied ✅");
    } catch {
      this.showToast("Copy failed (browser blocked clipboard)");
    }
  }

  showToast(msg: string) {
    this.toast = msg;
    window.setTimeout(() => (this.toast = ""), 1600);
  }

  // -----------------------------
  // Image upload + canvas
  // -----------------------------
  triggerUpload() {
    this.fileInputRef.nativeElement.click();
  }

  async onFilePicked(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      this.showToast("Please upload an image file.");
      return;
    }

    this.imgName = file.name;

    const url = URL.createObjectURL(file);
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      this.drawToCanvas(img);
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      this.showToast("Could not load image.");
      URL.revokeObjectURL(url);
    };
    img.src = url;
  }

  drawToCanvas(img: HTMLImageElement) {
    const canvas = this.canvasRef.nativeElement;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;

    // Fit inside max box for performance (keeps aspect ratio)
    const MAX = 900;
    const scale = Math.min(1, MAX / img.width, MAX / img.height);

    this.imgW = Math.max(1, Math.round(img.width * scale));
    this.imgH = Math.max(1, Math.round(img.height * scale));

    canvas.width = this.imgW;
    canvas.height = this.imgH;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    this.imgLoaded = true;
    this.showToast("Image loaded (local-only).");
    this.generatePalette();
  }

  // Eyedropper from canvas
  onCanvasMove(ev: MouseEvent) {
    if (!this.imgLoaded) return;
    const canvas = this.canvasRef.nativeElement;
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor(((ev.clientX - rect.left) / rect.width) * canvas.width);
    const y = Math.floor(((ev.clientY - rect.top) / rect.height) * canvas.height);
    this.hoveredXY = { x, y };
    const rgb = this.samplePixel(x, y);
    if (rgb) this.hoveredHex = this.rgbToHex(rgb);
  }

  onCanvasClick(ev: MouseEvent) {
    if (!this.imgLoaded) return;
    const canvas = this.canvasRef.nativeElement;
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor(((ev.clientX - rect.left) / rect.width) * canvas.width);
    const y = Math.floor(((ev.clientY - rect.top) / rect.height) * canvas.height);
    const rgb = this.samplePixel(x, y);
    if (!rgb) return;
    this.setFromHex(this.rgbToHex(rgb));
    this.showToast(`Picked ${this.hex}`);
  }

  samplePixel(x: number, y: number): RGB | null {
    const canvas = this.canvasRef.nativeElement;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    const d = ctx.getImageData(Math.max(0, x), Math.max(0, y), 1, 1).data;
    return { r: d[0], g: d[1], b: d[2] };
  }

  // -----------------------------
  // Palette extraction (K-means)
  // -----------------------------
  generatePalette() {
    if (!this.imgLoaded) return;
    const canvas = this.canvasRef.nativeElement;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;

    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = img.data;

    // Sample pixels for speed
    const samples: RGB[] = [];
    const step = Math.max(4, Math.floor((canvas.width * canvas.height) / 12000)); // adaptive
    for (let i = 0; i < data.length; i += 4 * step) {
      const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
      if (a < 200) continue; // ignore near-transparent
      // ignore near-white/near-black background noise a bit (still allows if image is mostly that)
      samples.push({ r, g, b });
    }

    const k = Math.max(3, Math.min(12, Math.round(this.paletteSize)));
    const centers = this.kmeans(samples, k, 10);

    // Sort by perceived luminance (nice for designers)
    centers.sort((a, b) => this.relLum(a) - this.relLum(b));

    const white: RGB = { r: 255, g: 255, b: 255 };
    const black: RGB = { r: 0, g: 0, b: 0 };

    this.palette = centers.map((rgb) => {
      const hex = this.rgbToHex(rgb);
      const text = this.bestTextColor(rgb);
      const contrastOnWhite = Number(this.contrast(rgb, white).toFixed(2));
      const contrastOnBlack = Number(this.contrast(rgb, black).toFixed(2));
      return { hex, rgb, text, contrastOnWhite, contrastOnBlack };
    });

    this.showToast("Palette generated ✅");
  }

  // K-means on RGB
  kmeans(points: RGB[], k: number, iterations: number): RGB[] {
    if (!points.length) return [];
    // init centers from random samples
    const centers: RGB[] = [];
    const used = new Set<number>();
    while (centers.length < k && centers.length < points.length) {
      const idx = Math.floor(Math.random() * points.length);
      if (used.has(idx)) continue;
      used.add(idx);
      centers.push({ ...points[idx] });
    }
    if (!centers.length) centers.push({ ...points[0] });

    for (let it = 0; it < iterations; it++) {
      const sums = centers.map(() => ({ r: 0, g: 0, b: 0, n: 0 }));
      for (const p of points) {
        let best = 0;
        let bestD = Infinity;
        for (let c = 0; c < centers.length; c++) {
          const d =
            (p.r - centers[c].r) * (p.r - centers[c].r) +
            (p.g - centers[c].g) * (p.g - centers[c].g) +
            (p.b - centers[c].b) * (p.b - centers[c].b);
          if (d < bestD) {
            bestD = d;
            best = c;
          }
        }
        sums[best].r += p.r;
        sums[best].g += p.g;
        sums[best].b += p.b;
        sums[best].n++;
      }

      // update centers
      for (let c = 0; c < centers.length; c++) {
        if (sums[c].n === 0) continue;
        centers[c] = {
          r: this.clampByte(sums[c].r / sums[c].n),
          g: this.clampByte(sums[c].g / sums[c].n),
          b: this.clampByte(sums[c].b / sums[c].n),
        };
      }
    }

    // de-duplicate near-equal centers
    const out: RGB[] = [];
    const isNear = (a: RGB, b: RGB) =>
      Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b) < 18;

    for (const c of centers) {
      if (!out.some((x) => isNear(x, c))) out.push(c);
    }
    return out;
  }

  // -----------------------------
  // Export helpers
  // -----------------------------
  paletteAsCssVars() {
    const lines = this.palette.map((p, i) => `  --su-palette-${String(i + 1).padStart(2, "0")}: ${p.hex};`);
    return `:root {\n${lines.join("\n")}\n}\n`;
  }

  paletteAsJson() {
    return JSON.stringify(
      {
        brand: "SmartUtilitiesAI",
        generatedAt: new Date().toISOString(),
        palette: this.palette.map((p) => ({
          hex: p.hex,
          rgb: p.rgb,
          suggestedText: p.text,
          contrastOnWhite: p.contrastOnWhite,
          contrastOnBlack: p.contrastOnBlack,
        })),
      },
      null,
      2
    );
  }

  downloadText(filename: string, text: string, mime = "text/plain") {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }
}
