import { CommonModule } from "@angular/common";
import { Component, ViewEncapsulation } from "@angular/core";
import { FormsModule } from "@angular/forms";

type GenFile = { name: string; blob: Blob; type: string };
type CopyKey = "head" | "manifest" | "browserconfig";

@Component({
  standalone: true,
  selector: "app-favicon-generator",
  imports: [CommonModule, FormsModule],
  templateUrl: "./favicon.page.html",
  styleUrls: ["./favicon.page.scss"],
  encapsulation: ViewEncapsulation.Emulated,
})
export class FaviconGeneratorPage {
  theme: "dark" | "light" = (localStorage.getItem("theme") as "dark" | "light") || "dark";

  busy = false;
  err = "";
  srcName = "";
  img: HTMLImageElement | null = null;
  srcUrl: string | null = null;

  // Options
  background = "#0b1220"; // maskable background
  paddingPct = 12;
  roundCorners = 0;

  appName = "SmartUtilitiesAI";
  appShort = "SmartUtilitiesAI";
  siteUrl = "https://smartutilitiesai.com";

  themeColor = "#0b1220";
  bgColor = "#0b1220";

  // Outputs
  files: GenFile[] = [];
  headSnippet = "";
  manifestText = "";
  browserConfigText = "";
  installGuideText = "";
  angularInstallSnippet = "";
  htmlInstallSnippet = "";

  // Preview toggle
  showPreview = false;

  // Live previews
  previewAny192 = "";
  previewAny512 = "";
  previewMask192 = "";
  previewMask512 = "";
  previewApple180 = "";

  copied: Record<CopyKey, boolean> = {
    head: false,
    manifest: false,
    browserconfig: false,
  };

  private copyTimers: Partial<Record<CopyKey, ReturnType<typeof setTimeout>>> = {};
  private previewTimer: ReturnType<typeof setTimeout> | null = null;

  safeHex(v: string, fallback = "#0b1220"): string {
    if (!v) return fallback;
    let x = String(v).trim();
    if (x[0] !== "#") x = "#" + x;

    if (/^#[0-9a-fA-F]{3}$/.test(x)) {
      x = "#" + x[1] + x[1] + x[2] + x[2] + x[3] + x[3];
    }

    if (!/^#[0-9a-fA-F]{6}$/.test(x)) return fallback;
    return x.toLowerCase();
  }

  normalizeHexInPlace() {
    this.themeColor = this.safeHex(this.themeColor);
    this.bgColor = this.safeHex(this.bgColor);
    this.background = this.safeHex(this.background);
  }

  private schedulePreview(forceNow = false) {
    if (!this.img) return;
    if (!this.showPreview && !forceNow) return;

    if (this.previewTimer) clearTimeout(this.previewTimer);
    this.previewTimer = setTimeout(() => this.refreshPreviews(), 120);
  }

  togglePreview() {
    this.showPreview = !this.showPreview;
    if (this.showPreview) this.schedulePreview(true);
  }

  onThemeColorChange(v: string) {
    this.themeColor = String(v ?? "").trim();
    this.schedulePreview();
  }

  onBgColorChange(v: string) {
    this.bgColor = String(v ?? "").trim();
    this.schedulePreview();
  }

  onMaskBgChange(v: string) {
    this.background = String(v ?? "").trim();
    this.schedulePreview();
  }

  onPaddingChange() {
    this.paddingPct = Math.max(0, Math.min(30, Number(this.paddingPct) || 0));
    this.schedulePreview();
  }

  onCornerChange() {
    this.roundCorners = Math.max(0, Math.min(40, Number(this.roundCorners) || 0));
    this.schedulePreview();
  }

  onPickFile(ev: Event) {
    this.err = "";
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0];
    if (!f) return;

    this.srcName = f.name;

    if (this.srcUrl) URL.revokeObjectURL(this.srcUrl);
    this.srcUrl = URL.createObjectURL(f);

    this.previewAny192 = "";
    this.previewAny512 = "";
    this.previewMask192 = "";
    this.previewMask512 = "";
    this.previewApple180 = "";

    const img = new Image();
    img.onload = () => {
      this.img = img;
      if (this.showPreview) this.schedulePreview(true);
    };
    img.onerror = () => {
      this.err = "Could not read image. Please use PNG, JPG, or WebP.";
      this.img = null;
    };
    img.src = this.srcUrl;
  }

  clearAll() {
    this.err = "";
    this.srcName = "";
    this.img = null;

    this.files = [];
    this.headSnippet = "";
    this.manifestText = "";
    this.browserConfigText = "";
    this.installGuideText = "";
    this.angularInstallSnippet = "";
    this.htmlInstallSnippet = "";

    this.showPreview = false;
    this.previewAny192 = "";
    this.previewAny512 = "";
    this.previewMask192 = "";
    this.previewMask512 = "";
    this.previewApple180 = "";

    this.copied.head = false;
    this.copied.manifest = false;
    this.copied.browserconfig = false;

    Object.values(this.copyTimers).forEach((timer) => {
      if (timer) clearTimeout(timer);
    });
    this.copyTimers = {};

    if (this.previewTimer) clearTimeout(this.previewTimer);
    this.previewTimer = null;

    if (this.srcUrl) URL.revokeObjectURL(this.srcUrl);
    this.srcUrl = null;
  }

  async generate() {
    this.err = "";
    this.normalizeHexInPlace();

    if (!this.img) {
      this.err = "Please choose a source image first. Recommended: square 1024×1024 PNG.";
      return;
    }

    this.busy = true;
    this.files = [];

    this.copied.head = false;
    this.copied.manifest = false;
    this.copied.browserconfig = false;

    try {
      const png16 = await this.renderPng(this.img, 16, 0, false);
      const png32 = await this.renderPng(this.img, 32, 0, false);
      const png48 = await this.renderPng(this.img, 48, 0, false);

      const apple180 = await this.renderPng(this.img, 180, 0, false);
      const android192 = await this.renderPng(this.img, 192, 0, false);
      const android512 = await this.renderPng(this.img, 512, 0, false);
      const ms150 = await this.renderPng(this.img, 150, 0, false);

      const mask192 = await this.renderPng(this.img, 192, this.paddingPct, true);
      const mask512 = await this.renderPng(this.img, 512, this.paddingPct, true);

      const ico = await this.buildIcoFromPngBlobs([
        { size: 16, blob: png16 },
        { size: 32, blob: png32 },
        { size: 48, blob: png48 },
      ]);

      this.manifestText = this.buildManifest();
      this.browserConfigText = this.buildBrowserConfig();
      this.headSnippet = this.buildHeadSnippet();
      this.angularInstallSnippet = this.buildAngularInstallSnippet();
      this.htmlInstallSnippet = this.buildHtmlInstallSnippet();
      this.installGuideText = this.buildInstallGuide();

      this.files = [
        { name: "favicon.ico", blob: ico, type: "image/x-icon" },
        { name: "favicon-16x16.png", blob: png16, type: "image/png" },
        { name: "favicon-32x32.png", blob: png32, type: "image/png" },
        { name: "apple-touch-icon.png", blob: apple180, type: "image/png" },
        { name: "android-chrome-192x192.png", blob: android192, type: "image/png" },
        { name: "android-chrome-512x512.png", blob: android512, type: "image/png" },
        { name: "mstile-150x150.png", blob: ms150, type: "image/png" },
        { name: "icon-192-maskable.png", blob: mask192, type: "image/png" },
        { name: "icon-512-maskable.png", blob: mask512, type: "image/png" },
        {
          name: "site.webmanifest",
          blob: new Blob([this.manifestText], { type: "application/manifest+json" }),
          type: "application/manifest+json",
        },
        {
          name: "browserconfig.xml",
          blob: new Blob([this.browserConfigText], { type: "application/xml" }),
          type: "application/xml",
        },
        {
          name: "INSTALL-GUIDE.txt",
          blob: new Blob([this.installGuideText], { type: "text/plain;charset=utf-8" }),
          type: "text/plain",
        },
      ];
    } catch (e: unknown) {
      this.err = e instanceof Error ? e.message : "Failed to generate icons.";
    } finally {
      this.busy = false;
    }
  }

  private async refreshPreviews() {
    if (!this.img || !this.showPreview) return;

    try {
      this.previewAny192 = await this.renderPngDataUrl(this.img, 192, 0, false);
      this.previewAny512 = await this.renderPngDataUrl(this.img, 512, 0, false);
      this.previewMask192 = await this.renderPngDataUrl(this.img, 192, this.paddingPct, true);
      this.previewMask512 = await this.renderPngDataUrl(this.img, 512, this.paddingPct, true);
      this.previewApple180 = await this.renderPngDataUrl(this.img, 180, 0, false);
    } catch {
      // ignore preview errors
    }
  }

  private async renderPngDataUrl(
    img: HTMLImageElement,
    size: number,
    paddingPct: number,
    useBg: boolean
  ): Promise<string> {
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;

    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas not supported.");

    if (useBg) {
      ctx.fillStyle = this.safeHex(this.background);
      if (this.roundCorners > 0) {
        this.roundRect(ctx, 0, 0, size, size, Math.min(this.roundCorners, size / 2));
        ctx.fill();
      } else {
        ctx.fillRect(0, 0, size, size);
      }
    } else {
      ctx.clearRect(0, 0, size, size);
    }

    const pad = Math.max(0, Math.min(30, paddingPct)) / 100;
    const inner = Math.round(size * (1 - pad * 2));
    const x = Math.round((size - inner) / 2);
    const y = Math.round((size - inner) / 2);

    const { sx, sy, sSize } = this.squareCrop(img);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, sx, sy, sSize, sSize, x, y, inner, inner);

    return canvas.toDataURL("image/png");
  }

  private async renderPng(
    img: HTMLImageElement,
    size: number,
    paddingPct: number,
    useBg: boolean
  ): Promise<Blob> {
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;

    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas not supported.");

    if (useBg) {
      ctx.fillStyle = this.safeHex(this.background);
      if (this.roundCorners > 0) {
        this.roundRect(ctx, 0, 0, size, size, Math.min(this.roundCorners, size / 2));
        ctx.fill();
      } else {
        ctx.fillRect(0, 0, size, size);
      }
    } else {
      ctx.clearRect(0, 0, size, size);
    }

    const pad = Math.max(0, Math.min(30, paddingPct)) / 100;
    const inner = Math.round(size * (1 - pad * 2));
    const x = Math.round((size - inner) / 2);
    const y = Math.round((size - inner) / 2);

    const { sx, sy, sSize } = this.squareCrop(img);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, sx, sy, sSize, sSize, x, y, inner, inner);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => {
        if (b) resolve(b);
        else reject(new Error("PNG export failed."));
      }, "image/png");
    });

    return blob;
  }

  private squareCrop(img: HTMLImageElement) {
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    const sSize = Math.min(w, h);
    const sx = Math.floor((w - sSize) / 2);
    const sy = Math.floor((h - sSize) / 2);
    return { sx, sy, sSize };
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  private async buildIcoFromPngBlobs(items: Array<{ size: number; blob: Blob }>): Promise<Blob> {
    const pngBuffers = await Promise.all(
      items.map(async (it) => ({
        size: it.size,
        buf: new Uint8Array(await it.blob.arrayBuffer()),
      }))
    );

    const count = pngBuffers.length;
    const header = new Uint8Array(6);
    header[2] = 1;
    header[4] = count & 0xff;
    header[5] = (count >> 8) & 0xff;

    const dir = new Uint8Array(16 * count);
    let offset = 6 + dir.length;

    pngBuffers.forEach((p, i) => {
      const w = p.size === 256 ? 0 : p.size;
      const h = p.size === 256 ? 0 : p.size;
      const entryOff = i * 16;

      dir[entryOff + 0] = w & 0xff;
      dir[entryOff + 1] = h & 0xff;
      dir[entryOff + 4] = 1;
      dir[entryOff + 6] = 32;

      const bytes = p.buf.length;
      dir[entryOff + 8] = bytes & 0xff;
      dir[entryOff + 9] = (bytes >> 8) & 0xff;
      dir[entryOff + 10] = (bytes >> 16) & 0xff;
      dir[entryOff + 11] = (bytes >> 24) & 0xff;

      dir[entryOff + 12] = offset & 0xff;
      dir[entryOff + 13] = (offset >> 8) & 0xff;
      dir[entryOff + 14] = (offset >> 16) & 0xff;
      dir[entryOff + 15] = (offset >> 24) & 0xff;

      offset += bytes;
    });

    const total = 6 + dir.length + pngBuffers.reduce((sum, p) => sum + p.buf.length, 0);
    const out = new Uint8Array(total);
    out.set(header, 0);
    out.set(dir, 6);

    let pOff = 6 + dir.length;
    pngBuffers.forEach((p) => {
      out.set(p.buf, pOff);
      pOff += p.buf.length;
    });

    return new Blob([out], { type: "image/x-icon" });
  }

  private buildManifest(): string {
    const name = this.appName.trim() || "App";
    const short = this.appShort.trim() || name;
    const start = this.siteUrl.trim() || "/";

    const theme = this.safeHex(this.themeColor || "#0b1220");
    const bg = this.safeHex(this.bgColor || "#0b1220");

    return JSON.stringify(
      {
        name,
        short_name: short,
        start_url: start,
        display: "standalone",
        background_color: bg,
        theme_color: theme,
        icons: [
          { src: "android-chrome-192x192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "android-chrome-512x512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "icon-192-maskable.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
          { src: "icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      null,
      2
    );
  }

  private buildBrowserConfig(): string {
    const tile = this.safeHex(this.themeColor || "#0b1220");
    return `<?xml version="1.0" encoding="utf-8"?>
<browserconfig>
  <msapplication>
    <tile>
      <square150x150logo src="mstile-150x150.png"/>
      <TileColor>${tile}</TileColor>
    </tile>
  </msapplication>
</browserconfig>
`;
  }

  private buildHeadSnippet(): string {
    const theme = this.safeHex(this.themeColor || "#0b1220");
    return `<!-- Favicons -->
<link rel="icon" href="/assets/favicon/favicon.ico" sizes="any">
<link rel="icon" type="image/png" href="/assets/favicon/favicon-32x32.png" sizes="32x32">
<link rel="icon" type="image/png" href="/assets/favicon/favicon-16x16.png" sizes="16x16">
<link rel="apple-touch-icon" href="/assets/favicon/apple-touch-icon.png" sizes="180x180">
<link rel="manifest" href="/assets/favicon/site.webmanifest">
<meta name="theme-color" content="${theme}">
<meta name="msapplication-config" content="/assets/favicon/browserconfig.xml">`;
  }

  private buildAngularInstallSnippet(): string {
    return `Angular setup

1. Put all generated files inside:
   src/assets/favicon/

2. Open:
   src/index.html

3. Paste these tags inside <head>:

${this.buildHeadSnippet()}

4. Rebuild or redeploy your app.
`;
  }

  private buildHtmlInstallSnippet(): string {
    return `Normal HTML website setup

1. Upload all generated files to:
   /assets/favicon/

2. Paste these tags inside your HTML <head>:

${this.buildHeadSnippet()}

3. Upload site.webmanifest and browserconfig.xml too.

4. Deploy and refresh browser cache.
`;
  }

  private buildInstallGuide(): string {
    return `Favicon & App Icon Installation Guide

Recommended folder:
src/assets/favicon/

Generated files:
- favicon.ico
- favicon-16x16.png
- favicon-32x32.png
- apple-touch-icon.png
- android-chrome-192x192.png
- android-chrome-512x512.png
- icon-192-maskable.png
- icon-512-maskable.png
- mstile-150x150.png
- site.webmanifest
- browserconfig.xml

Angular setup:
1. Extract ZIP.
2. Copy all files to src/assets/favicon/.
3. Open src/index.html.
4. Paste the generated head tags in the <head>.
5. Deploy your app.

Normal HTML setup:
1. Upload files to /assets/favicon/.
2. Paste the generated head tags in your HTML <head>.
3. Upload manifest and browserconfig too.
4. Redeploy or refresh cache.

Verification checklist:
- Browser tab shows the new favicon
- iOS home screen icon works
- Android install icon looks correct
- Maskable icon is not cropped
`;
  }

  getFileDescription(name: string): string {
    const map: Record<string, string> = {
      "favicon.ico": "Main browser favicon for wide compatibility",
      "favicon-16x16.png": "Small browser tab icon",
      "favicon-32x32.png": "Standard browser favicon PNG",
      "apple-touch-icon.png": "Used by iPhone/iPad when added to home screen",
      "android-chrome-192x192.png": "Android / PWA icon (192×192)",
      "android-chrome-512x512.png": "Android / PWA icon (512×512)",
      "mstile-150x150.png": "Windows tile icon",
      "icon-192-maskable.png": "Android maskable icon with safe-zone support",
      "icon-512-maskable.png": "Large Android maskable icon",
      "site.webmanifest": "PWA manifest file",
      "browserconfig.xml": "Optional Microsoft tile configuration",
      "INSTALL-GUIDE.txt": "Quick setup instructions for Angular and HTML sites",
    };

    return map[name] || "Generated asset";
  }

  downloadFile(f: GenFile) {
    const url = URL.createObjectURL(f.blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = f.name;
    a.click();
    URL.revokeObjectURL(url);
  }

  downloadInstallGuide() {
    if (!this.installGuideText) return;
    const blob = new Blob([this.installGuideText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "favicon-install-guide.txt";
    a.click();
    URL.revokeObjectURL(url);
  }

  async downloadAllZip() {
    if (!this.files.length) return;
    const zipBlob = await this.buildZipStore(this.files);
    const url = URL.createObjectURL(zipBlob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "favicon-pack.zip";
    a.click();
    URL.revokeObjectURL(url);
  }

  private async buildZipStore(files: GenFile[]): Promise<Blob> {
    const enc = new TextEncoder();
    const chunks: Uint8Array[] = [];
    const central: Uint8Array[] = [];
    let offset = 0;

    const crc32 = (data: Uint8Array) => {
      let crc = ~0;
      for (let i = 0; i < data.length; i++) {
        crc ^= data[i];
        for (let k = 0; k < 8; k++) {
          crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
        }
      }
      return ~crc >>> 0;
    };

    for (const f of files) {
      const nameBytes = enc.encode(f.name);
      const data = new Uint8Array(await f.blob.arrayBuffer());
      const crc = crc32(data);

      const local = new Uint8Array(30 + nameBytes.length);
      const dvL = new DataView(local.buffer);

      dvL.setUint32(0, 0x04034b50, true);
      dvL.setUint16(4, 20, true);
      dvL.setUint16(6, 0, true);
      dvL.setUint16(8, 0, true);
      dvL.setUint16(10, 0, true);
      dvL.setUint16(12, 0, true);
      dvL.setUint32(14, crc, true);
      dvL.setUint32(18, data.length, true);
      dvL.setUint32(22, data.length, true);
      dvL.setUint16(26, nameBytes.length, true);
      dvL.setUint16(28, 0, true);
      local.set(nameBytes, 30);

      chunks.push(local, data);

      const cen = new Uint8Array(46 + nameBytes.length);
      const dvC = new DataView(cen.buffer);

      dvC.setUint32(0, 0x02014b50, true);
      dvC.setUint16(4, 20, true);
      dvC.setUint16(6, 20, true);
      dvC.setUint16(8, 0, true);
      dvC.setUint16(10, 0, true);
      dvC.setUint16(12, 0, true);
      dvC.setUint16(14, 0, true);
      dvC.setUint32(16, crc, true);
      dvC.setUint32(20, data.length, true);
      dvC.setUint32(24, data.length, true);
      dvC.setUint16(28, nameBytes.length, true);
      dvC.setUint32(42, offset, true);
      cen.set(nameBytes, 46);

      central.push(cen);
      offset += local.length + data.length;
    }

    const centralStart = offset;
    central.forEach((c) => {
      chunks.push(c);
      offset += c.length;
    });
    const centralSize = offset - centralStart;

    const end = new Uint8Array(22);
    const dvE = new DataView(end.buffer);
    dvE.setUint32(0, 0x06054b50, true);
    dvE.setUint16(8, files.length, true);
    dvE.setUint16(10, files.length, true);
    dvE.setUint32(12, centralSize, true);
    dvE.setUint32(16, centralStart, true);
    chunks.push(end);

    const total = chunks.reduce((sum, c) => sum + c.length, 0);
    const out = new Uint8Array(total);
    let p = 0;
    chunks.forEach((c) => {
      out.set(c, p);
      p += c.length;
    });

    return new Blob([out], { type: "application/zip" });
  }

  async copyText(key: CopyKey, text: string) {
    if (!text) return;

    try {
      await navigator.clipboard.writeText(text);
      this.showCopiedState(key);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      this.showCopiedState(key);
    }
  }

  private showCopiedState(key: CopyKey) {
    this.copied[key] = true;
    if (this.copyTimers[key]) clearTimeout(this.copyTimers[key]!);
    this.copyTimers[key] = setTimeout(() => {
      this.copied[key] = false;
    }, 1600);
  }
}