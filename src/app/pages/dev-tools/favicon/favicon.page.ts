import { CommonModule } from '@angular/common';
import { Component, ViewEncapsulation } from '@angular/core';
import { FormsModule } from '@angular/forms';

type GenFile = { name: string; blob: Blob; type: string };
type CopyKey =
  | 'head'
  | 'manifest'
  | 'browserconfig'
  | 'install'
  | 'guide'
  | 'folder';
type InstallPreset = 'angular' | 'html' | 'react' | 'next';

@Component({
  standalone: true,
  selector: 'app-favicon-generator',
  imports: [CommonModule, FormsModule],
  templateUrl: './favicon.page.html',
  styleUrls: ['./favicon.page.scss'],
  encapsulation: ViewEncapsulation.Emulated,
})
export class FaviconGeneratorPage {
  theme: 'dark' | 'light' =
    (localStorage.getItem('theme') as 'dark' | 'light') || 'dark';

  busy = false;
  err = '';
  srcName = '';
  img: HTMLImageElement | null = null;
  srcUrl: string | null = null;

  // Brand + output options
  appName = 'SmartUtilitiesAI';
  appShort = 'SmartUtilitiesAI';
  appDescription =
    'Privacy-first browser tools that run locally with secure install-ready app icons.';
  siteUrl = '/';
  assetPath = '/assets/favicon';

  themeColor = '#0b1220';
  bgColor = '#0b1220';
  background = '#0b1220';
  paddingPct = 12;
  roundCorners = 0;

  installPreset: InstallPreset = 'angular';

  // Outputs
  files: GenFile[] = [];
  headSnippet = '';
  manifestText = '';
  browserConfigText = '';
  installGuideText = '';
  folderTreeSnippet = '';
  angularInstallSnippet = '';
  htmlInstallSnippet = '';
  reactInstallSnippet = '';
  nextInstallSnippet = '';

  // Live previews
  showPreview = true;
  previewAny192 = '';
  previewAny512 = '';
  previewMask192 = '';
  previewMask512 = '';
  previewApple180 = '';

  copied: Record<CopyKey, boolean> = {
    head: false,
    manifest: false,
    browserconfig: false,
    install: false,
    guide: false,
    folder: false,
  };

  private copyTimers: Partial<Record<CopyKey, ReturnType<typeof setTimeout>>> =
    {};
  private previewTimer: ReturnType<typeof setTimeout> | null = null;

  get currentStep(): number {
    if (this.files.length) return 4;
    if (this.img) return 3;
    return 1;
  }

  get assetBasePath(): string {
    return this.normalizeAssetPath(this.assetPath);
  }

  get installTitle(): string {
    switch (this.installPreset) {
      case 'angular':
        return 'Angular / Ionic install';
      case 'react':
        return 'React / Vite install';
      case 'next':
        return 'Next.js install';
      default:
        return 'Static HTML install';
    }
  }

  get installFolderLabel(): string {
    switch (this.installPreset) {
      case 'angular':
        return `src${this.assetBasePath}`;
      case 'react':
        return `public${this.assetBasePath}`;
      case 'next':
        return `public${this.assetBasePath}`;
      default:
        return this.assetBasePath;
    }
  }

  get currentInstallSnippet(): string {
    switch (this.installPreset) {
      case 'angular':
        return this.angularInstallSnippet;
      case 'react':
        return this.reactInstallSnippet;
      case 'next':
        return this.nextInstallSnippet;
      default:
        return this.htmlInstallSnippet;
    }
  }

  setInstallPreset(preset: InstallPreset) {
    this.installPreset = preset;
    this.folderTreeSnippet = this.buildFolderTreeSnippet();
    this.installGuideText = this.buildInstallGuide();
  }

  safeHex(v: string, fallback = '#0b1220'): string {
    if (!v) return fallback;
    let x = String(v).trim();
    if (x[0] !== '#') x = `#${x}`;

    if (/^#[0-9a-fA-F]{3}$/.test(x)) {
      x = `#${x[1]}${x[1]}${x[2]}${x[2]}${x[3]}${x[3]}`;
    }

    if (!/^#[0-9a-fA-F]{6}$/.test(x)) return fallback;
    return x.toLowerCase();
  }

  normalizeHexInPlace() {
    this.themeColor = this.safeHex(this.themeColor);
    this.bgColor = this.safeHex(this.bgColor);
    this.background = this.safeHex(this.background);
  }

  onThemeColorChange(v: string) {
    this.themeColor = String(v ?? '').trim();
    this.schedulePreview();
  }

  onBgColorChange(v: string) {
    this.bgColor = String(v ?? '').trim();
    this.schedulePreview();
  }

  onMaskBgChange(v: string) {
    this.background = String(v ?? '').trim();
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

  onAssetPathChange(v: string) {
    this.assetPath = this.normalizeAssetPath(String(v ?? '').trim() || '/assets/favicon');
    this.rebuildTextOutputs();
  }

  togglePreview() {
    this.showPreview = !this.showPreview;
    if (this.showPreview) this.schedulePreview(true);
  }

  onPickFile(ev: Event) {
    this.err = '';
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0];
    if (!f) return;

    this.srcName = f.name;

    if (this.srcUrl) URL.revokeObjectURL(this.srcUrl);
    this.srcUrl = URL.createObjectURL(f);

    this.previewAny192 = '';
    this.previewAny512 = '';
    this.previewMask192 = '';
    this.previewMask512 = '';
    this.previewApple180 = '';

    const img = new Image();
    img.onload = () => {
      this.img = img;
      this.schedulePreview(true);
    };
    img.onerror = () => {
      this.err = 'Could not read image. Please use PNG, JPG, or WebP.';
      this.img = null;
    };
    img.src = this.srcUrl;
  }

  clearAll() {
    this.err = '';
    this.srcName = '';
    this.img = null;
    this.files = [];

    this.headSnippet = '';
    this.manifestText = '';
    this.browserConfigText = '';
    this.installGuideText = '';
    this.folderTreeSnippet = '';
    this.angularInstallSnippet = '';
    this.htmlInstallSnippet = '';
    this.reactInstallSnippet = '';
    this.nextInstallSnippet = '';

    this.previewAny192 = '';
    this.previewAny512 = '';
    this.previewMask192 = '';
    this.previewMask512 = '';
    this.previewApple180 = '';

    (Object.keys(this.copied) as CopyKey[]).forEach((key) => {
      this.copied[key] = false;
    });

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
    this.err = '';
    this.normalizeHexInPlace();
    this.assetPath = this.normalizeAssetPath(this.assetPath);

    if (!this.img) {
      this.err =
        'Please choose a source image first. Recommended: square 1024×1024 PNG.';
      return;
    }

    this.busy = true;
    this.files = [];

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

      this.rebuildTextOutputs();

      this.files = [
        { name: 'favicon.ico', blob: ico, type: 'image/x-icon' },
        { name: 'favicon-16x16.png', blob: png16, type: 'image/png' },
        { name: 'favicon-32x32.png', blob: png32, type: 'image/png' },
        { name: 'apple-touch-icon.png', blob: apple180, type: 'image/png' },
        {
          name: 'android-chrome-192x192.png',
          blob: android192,
          type: 'image/png',
        },
        {
          name: 'android-chrome-512x512.png',
          blob: android512,
          type: 'image/png',
        },
        { name: 'mstile-150x150.png', blob: ms150, type: 'image/png' },
        { name: 'icon-192-maskable.png', blob: mask192, type: 'image/png' },
        { name: 'icon-512-maskable.png', blob: mask512, type: 'image/png' },
        {
          name: 'site.webmanifest',
          blob: new Blob([this.manifestText], {
            type: 'application/manifest+json',
          }),
          type: 'application/manifest+json',
        },
        {
          name: 'browserconfig.xml',
          blob: new Blob([this.browserConfigText], {
            type: 'application/xml',
          }),
          type: 'application/xml',
        },
        {
          name: 'INSTALL-GUIDE.txt',
          blob: new Blob([this.installGuideText], {
            type: 'text/plain;charset=utf-8',
          }),
          type: 'text/plain',
        },
        {
          name: 'HEAD-TAGS.txt',
          blob: new Blob([this.headSnippet], { type: 'text/plain;charset=utf-8' }),
          type: 'text/plain',
        },
      ];
    } catch (e: unknown) {
      this.err = e instanceof Error ? e.message : 'Failed to generate icons.';
    } finally {
      this.busy = false;
    }
  }

  async copyText(key: CopyKey, text: string) {
    if (!text) return;

    try {
      await navigator.clipboard.writeText(text);
      this.copied[key] = true;
      if (this.copyTimers[key]) clearTimeout(this.copyTimers[key]);
      this.copyTimers[key] = setTimeout(() => {
        this.copied[key] = false;
      }, 1800);
    } catch {
      this.err = 'Copy failed. Please copy manually from the code box.';
    }
  }

  downloadFile(f: GenFile) {
    const url = URL.createObjectURL(f.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = f.name;
    a.click();
    URL.revokeObjectURL(url);
  }

  downloadInstallGuide() {
    if (!this.installGuideText) return;
    this.downloadTextFile('favicon-install-guide.txt', this.installGuideText);
  }

  downloadHeadTags() {
    if (!this.headSnippet) return;
    this.downloadTextFile('favicon-head-tags.html', this.headSnippet);
  }

  downloadFolderTree() {
    if (!this.folderTreeSnippet) return;
    this.downloadTextFile('favicon-folder-structure.txt', this.folderTreeSnippet);
  }

  downloadManifest() {
    if (!this.manifestText) return;
    this.downloadTextFile('site.webmanifest', this.manifestText);
  }

  downloadBrowserConfig() {
    if (!this.browserConfigText) return;
    this.downloadTextFile('browserconfig.xml', this.browserConfigText);
  }

  async downloadAllZip() {
    if (!this.files.length) return;
    const zipBlob = await this.buildZipStore(this.files);
    const url = URL.createObjectURL(zipBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'favicon-pack.zip';
    a.click();
    URL.revokeObjectURL(url);
  }

  getFileDescription(name: string): string {
    const map: Record<string, string> = {
      'favicon.ico': 'Main browser favicon for wide compatibility',
      'favicon-16x16.png': 'Small browser tab icon',
      'favicon-32x32.png': 'Standard browser favicon PNG',
      'apple-touch-icon.png':
        'Used by iPhone and iPad when added to Home Screen',
      'android-chrome-192x192.png': 'Android and PWA icon (192×192)',
      'android-chrome-512x512.png': 'Android and PWA icon (512×512)',
      'mstile-150x150.png': 'Windows tile icon',
      'icon-192-maskable.png': 'Android maskable icon with safe-zone support',
      'icon-512-maskable.png': 'Large Android maskable icon',
      'site.webmanifest': 'PWA manifest file',
      'browserconfig.xml': 'Optional Microsoft tile configuration',
      'INSTALL-GUIDE.txt': 'Complete install guide for website and app flows',
      'HEAD-TAGS.txt': 'Copy-ready head tags for your page head section',
    };

    return map[name] || 'Generated asset';
  }

  private rebuildTextOutputs() {
    this.headSnippet = this.buildHeadSnippet();
    this.manifestText = this.buildManifest();
    this.browserConfigText = this.buildBrowserConfig();
    this.folderTreeSnippet = this.buildFolderTreeSnippet();
    this.angularInstallSnippet = this.buildAngularInstallSnippet();
    this.htmlInstallSnippet = this.buildHtmlInstallSnippet();
    this.reactInstallSnippet = this.buildReactInstallSnippet();
    this.nextInstallSnippet = this.buildNextInstallSnippet();
    this.installGuideText = this.buildInstallGuide();
  }

  private schedulePreview(forceNow = false) {
    if (!this.img) return;
    if (!this.showPreview && !forceNow) return;

    if (this.previewTimer) clearTimeout(this.previewTimer);
    this.previewTimer = setTimeout(() => this.refreshPreviews(), 120);
  }

  private async refreshPreviews() {
    if (!this.img || !this.showPreview) return;

    try {
      this.previewAny192 = await this.renderPngDataUrl(this.img, 192, 0, false);
      this.previewAny512 = await this.renderPngDataUrl(this.img, 512, 0, false);
      this.previewMask192 = await this.renderPngDataUrl(
        this.img,
        192,
        this.paddingPct,
        true
      );
      this.previewMask512 = await this.renderPngDataUrl(
        this.img,
        512,
        this.paddingPct,
        true
      );
      this.previewApple180 = await this.renderPngDataUrl(this.img, 180, 0, false);
    } catch {
      // Ignore preview rendering errors.
    }
  }

  private async renderPngDataUrl(
    img: HTMLImageElement,
    size: number,
    paddingPct: number,
    useBg: boolean
  ): Promise<string> {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;

    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas not supported.');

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
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, sSize, sSize, x, y, inner, inner);

    return canvas.toDataURL('image/png');
  }

  private async renderPng(
    img: HTMLImageElement,
    size: number,
    paddingPct: number,
    useBg: boolean
  ): Promise<Blob> {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;

    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas not supported.');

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
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, sSize, sSize, x, y, inner, inner);

    return new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error('PNG export failed.'));
        },
        'image/png',
        1
      );
    });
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

  private async buildIcoFromPngBlobs(
    items: Array<{ size: number; blob: Blob }>
  ): Promise<Blob> {
    const pngBuffers = await Promise.all(
      items.map(async (item) => ({
        size: item.size,
        buf: new Uint8Array(await item.blob.arrayBuffer()),
      }))
    );

    const count = pngBuffers.length;
    const header = new Uint8Array(6);
    header[2] = 1;
    header[4] = count & 0xff;
    header[5] = (count >> 8) & 0xff;

    const dir = new Uint8Array(16 * count);
    let offset = 6 + dir.length;

    pngBuffers.forEach((png, i) => {
      const w = png.size === 256 ? 0 : png.size;
      const h = png.size === 256 ? 0 : png.size;
      const entryOff = i * 16;

      dir[entryOff + 0] = w & 0xff;
      dir[entryOff + 1] = h & 0xff;
      dir[entryOff + 4] = 1;
      dir[entryOff + 6] = 32;

      const bytes = png.buf.length;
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

    const total = 6 + dir.length + pngBuffers.reduce((sum, png) => sum + png.buf.length, 0);
    const out = new Uint8Array(total);
    out.set(header, 0);
    out.set(dir, 6);

    let pointer = 6 + dir.length;
    pngBuffers.forEach((png) => {
      out.set(png.buf, pointer);
      pointer += png.buf.length;
    });

    return new Blob([out], { type: 'image/x-icon' });
  }

  private buildManifest(): string {
    const name = this.appName.trim() || 'App';
    const short = this.appShort.trim() || name;
    const start = this.siteUrl.trim() || '/';
    const desc = this.appDescription.trim();
    const theme = this.safeHex(this.themeColor || '#0b1220');
    const bg = this.safeHex(this.bgColor || '#0b1220');

    return JSON.stringify(
      {
        name,
        short_name: short,
        description: desc,
        start_url: start,
        scope: '/',
        display: 'standalone',
        display_override: ['standalone', 'browser'],
        background_color: bg,
        theme_color: theme,
        icons: [
          {
            src: 'android-chrome-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'android-chrome-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'icon-192-maskable.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: 'icon-512-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      null,
      2
    );
  }

  private buildBrowserConfig(): string {
    const tile = this.safeHex(this.themeColor || '#0b1220');
    return `<?xml version="1.0" encoding="utf-8"?>
<browserconfig>
  <msapplication>
    <tile>
      <square150x150logo src="mstile-150x150.png"/>
      <TileColor>${tile}</TileColor>
    </tile>
  </msapplication>
</browserconfig>`;
  }

  private buildHeadSnippet(): string {
    const base = this.assetBasePath;
    const theme = this.safeHex(this.themeColor || '#0b1220');
    const name = this.escapeHtml(this.appName.trim() || 'App');

    return `<!-- Favicon + app icons -->
<link rel="icon" href="${base}/favicon.ico" sizes="any">
<link rel="shortcut icon" href="${base}/favicon.ico">
<link rel="icon" type="image/png" sizes="32x32" href="${base}/favicon-32x32.png">
<link rel="icon" type="image/png" sizes="16x16" href="${base}/favicon-16x16.png">
<link rel="apple-touch-icon" sizes="180x180" href="${base}/apple-touch-icon.png">
<link rel="manifest" href="${base}/site.webmanifest">
<meta name="theme-color" content="${theme}">
<meta name="application-name" content="${name}">
<meta name="apple-mobile-web-app-title" content="${name}">
<meta name="msapplication-config" content="${base}/browserconfig.xml">
<meta name="msapplication-TileColor" content="${theme}">`;
  }

  private buildFolderTreeSnippet(): string {
    const folder = this.installFolderLabel;
    return `${folder}/
├── favicon.ico
├── favicon-16x16.png
├── favicon-32x32.png
├── apple-touch-icon.png
├── android-chrome-192x192.png
├── android-chrome-512x512.png
├── icon-192-maskable.png
├── icon-512-maskable.png
├── mstile-150x150.png
├── site.webmanifest
└── browserconfig.xml`;
  }

  private buildAngularInstallSnippet(): string {
    return `Angular / Ionic plug-and-play install

1. Download the ZIP from this tool.
2. Extract everything into:
   ${this.installPreset === 'angular' ? this.installFolderLabel : `src${this.assetBasePath}`}
3. Open:
   src/index.html
4. Paste this inside <head>:

${this.buildHeadSnippet()}

5. Rebuild and deploy.
6. Hard refresh the browser once after deploy.

Tip:
If you use Ionic + Capacitor, this same web setup is enough for the web app / PWA icon flow.`;
  }

  private buildHtmlInstallSnippet(): string {
    return `Static HTML website plug-and-play install

1. Upload all generated files to:
   ${this.installPreset === 'html' ? this.installFolderLabel : this.assetBasePath}
2. Paste this inside your page <head>:

${this.buildHeadSnippet()}

3. Upload site.webmanifest and browserconfig.xml with the same folder.
4. Redeploy or refresh cache.
5. Verify in a new tab or incognito window.`;
  }

  private buildReactInstallSnippet(): string {
    return `React / Vite plug-and-play install

1. Put all generated files inside:
   ${this.installPreset === 'react' ? this.installFolderLabel : `public${this.assetBasePath}`}
2. Open your main HTML shell:
   - Vite: index.html
   - CRA: public/index.html
3. Paste this inside <head>:

${this.buildHeadSnippet()}

4. Build and redeploy.
5. Hard refresh the browser after deploy.`;
  }

  private buildNextInstallSnippet(): string {
    return `Next.js plug-and-play install

1. Put all generated files inside:
   ${this.installPreset === 'next' ? this.installFolderLabel : `public${this.assetBasePath}`}
2. Add the head tags in your global layout or document head.
3. Use these paths exactly:

${this.buildHeadSnippet()}

4. Redeploy your app.
5. Clear cache if the old icon still shows.`;
  }

  private buildInstallGuide(): string {
    return `Favicon Generator - Complete Install Guide

Brand name: ${this.appName || 'App'}
Asset path: ${this.assetBasePath}
Recommended source image: square PNG, 1024x1024, centered logo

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

Folder structure:
${this.buildFolderTreeSnippet()}

Angular / Ionic:
${this.buildAngularInstallSnippet()}

React / Vite:
${this.buildReactInstallSnippet()}

Next.js:
${this.buildNextInstallSnippet()}

Static HTML:
${this.buildHtmlInstallSnippet()}

Verification checklist:
- Open the site in a fresh browser tab
- Confirm the tab icon changed
- On iPhone/iPad, test Add to Home Screen
- On Android / PWA install, confirm the launcher icon is not cropped
- If you still see the old icon, clear favicon cache or use an incognito window

Troubleshooting:
- Old favicon still shows: browser cache is the usual reason
- Icon looks blurry: use a larger or cleaner logo source
- Android icon gets cut off: increase maskable padding to 12-16%
- iOS icon feels too tight: use a logo with more empty space around it`;
  }

  private normalizeAssetPath(path: string): string {
    const trimmed = (path || '').trim();
    const cleaned = trimmed || '/assets/favicon';
    const withLeadingSlash = cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
    return withLeadingSlash.replace(/\/+$/, '') || '/assets/favicon';
  }

  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  private downloadTextFile(name: string, text: string) {
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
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
      return (~crc >>> 0) >>> 0;
    };

    for (const file of files) {
      const nameBytes = enc.encode(file.name);
      const data = new Uint8Array(await file.blob.arrayBuffer());
      const crc = crc32(data);

      const local = new Uint8Array(30 + nameBytes.length);
      const dvLocal = new DataView(local.buffer);
      dvLocal.setUint32(0, 0x04034b50, true);
      dvLocal.setUint16(4, 20, true);
      dvLocal.setUint16(6, 0, true);
      dvLocal.setUint16(8, 0, true);
      dvLocal.setUint16(10, 0, true);
      dvLocal.setUint16(12, 0, true);
      dvLocal.setUint32(14, crc, true);
      dvLocal.setUint32(18, data.length, true);
      dvLocal.setUint32(22, data.length, true);
      dvLocal.setUint16(26, nameBytes.length, true);
      dvLocal.setUint16(28, 0, true);
      local.set(nameBytes, 30);

      chunks.push(local, data);

      const cen = new Uint8Array(46 + nameBytes.length);
      const dvCentral = new DataView(cen.buffer);
      dvCentral.setUint32(0, 0x02014b50, true);
      dvCentral.setUint16(4, 20, true);
      dvCentral.setUint16(6, 20, true);
      dvCentral.setUint16(8, 0, true);
      dvCentral.setUint16(10, 0, true);
      dvCentral.setUint16(12, 0, true);
      dvCentral.setUint16(14, 0, true);
      dvCentral.setUint32(16, crc, true);
      dvCentral.setUint32(20, data.length, true);
      dvCentral.setUint32(24, data.length, true);
      dvCentral.setUint16(28, nameBytes.length, true);
      dvCentral.setUint16(30, 0, true);
      dvCentral.setUint16(32, 0, true);
      dvCentral.setUint16(34, 0, true);
      dvCentral.setUint16(36, 0, true);
      dvCentral.setUint32(38, 0, true);
      dvCentral.setUint32(42, offset, true);
      cen.set(nameBytes, 46);

      central.push(cen);
      offset += local.length + data.length;
    }

    const centralStart = offset;
    central.forEach((c) => {
      chunks.push(c);
      offset += c.length;
    });

    const end = new Uint8Array(22);
    const dvEnd = new DataView(end.buffer);
    dvEnd.setUint32(0, 0x06054b50, true);
    dvEnd.setUint16(8, central.length, true);
    dvEnd.setUint16(10, central.length, true);
    dvEnd.setUint32(12, offset - centralStart, true);
    dvEnd.setUint32(16, centralStart, true);
    dvEnd.setUint16(20, 0, true);
    chunks.push(end);

    return new Blob(chunks, { type: 'application/zip' });
  }
}
