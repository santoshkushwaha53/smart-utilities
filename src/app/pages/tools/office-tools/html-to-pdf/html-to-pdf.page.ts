/* =========================================================
   FILE: src/app/pages/tools/office-tools/html-to-pdf/html-to-pdf.page.ts
   (FULL REPLACE)
   ========================================================= */

import { CommonModule } from '@angular/common';
import { Component, ElementRef, ViewChild, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';

import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';

type Orientation = 'portrait' | 'landscape';
type MarginPreset = 'normal' | 'narrow' | 'wide' | 'custom';

@Component({
  standalone: true,
  selector: 'app-html-to-pdf-page',
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './html-to-pdf.page.html',
  styleUrl: './html-to-pdf.page.scss',
})
export class HtmlToPdfPage {
  privacyLine = 'Privacy-first: runs locally in your browser — no uploads.';
  adsenseSafeNote = 'No files are uploaded to any server. Everything stays on your device.';

  html = signal<string>('');
  lastError = signal<string>('');

  outputName = signal<string>('document');

  pageSize = signal<'A4' | 'Letter'>('A4');
  orientation = signal<Orientation>('portrait');
  marginPreset = signal<MarginPreset>('normal');
  scale = signal<number>(100);

  // custom margins (mm)
  mTop = signal<number>(10);
  mRight = signal<number>(10);
  mBottom = signal<number>(10);
  mLeft = signal<number>(10);

  hideLinks = signal<boolean>(false);
  monospaceCode = signal<boolean>(true);
  useCORS = signal<boolean>(true);

  quality = signal<number>(2); // 1,2,3

  previewDoc = signal<string>('');
  isBusy = signal<boolean>(false);
  progress = signal<number>(0);

  @ViewChild('renderRoot', { static: false }) renderRoot?: ElementRef<HTMLElement>;

  hasContent = computed(() => (this.html() || '').trim().length > 0);
  canExport = computed(() => this.hasContent() && !this.isBusy());

  // HTML used in hidden render container (with print-ish CSS + scale)
  renderHtml = computed(() => {
    const raw = this.html();
    return this.wrapFragmentForRender(raw);
  });

  constructor() {
    this.refreshPreview();
  }

  onHtmlChange(v: string) {
    this.html.set(v);
    this.refreshPreview();
  }

  async onPickFile(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0];
    if (!f) return;
    input.value = '';

    this.lastError.set('');
    try {
      const text = await f.text();
      this.html.set(text);

      const base = this.stripExt(f.name);
      this.outputName.set(this.safeName(base).slice(0, 80) || 'document');

      this.refreshPreview();
    } catch {
      this.lastError.set('Could not read this HTML file. Try again.');
    }
  }

  reset() {
    this.html.set('');
    this.lastError.set('');
    this.outputName.set('document');
    this.pageSize.set('A4');
    this.orientation.set('portrait');
    this.marginPreset.set('normal');
    this.scale.set(100);
    this.mTop.set(10);
    this.mRight.set(10);
    this.mBottom.set(10);
    this.mLeft.set(10);
    this.hideLinks.set(false);
    this.monospaceCode.set(true);
    this.useCORS.set(true);
    this.quality.set(2);
    this.refreshPreview();
  }

  insertTemplate() {
    const tpl = `<!doctype html>
<html>
<head>
  <meta charset="utf-8"/>
  <title>Document</title>
  <style>
    body{ font-family: system-ui, -apple-system, Segoe UI, Roboto, Arial; margin:0; }
    .page{ padding: 24px; }
    h1{ margin: 0 0 8px; font-size: 24px; }
    p{ margin: 0 0 10px; line-height: 1.5; }
    .muted{ color: #666; }
    .box{ border: 1px solid #ddd; border-radius: 10px; padding: 12px; margin-top: 12px; }
    .pageBreak{ break-before: page; page-break-before: always; }
  </style>
</head>
<body>
  <div class="page">
    <h1>HTML to PDF</h1>
    <p class="muted">Edit this template. Then click “Download PDF”.</p>

    <div class="box">
      <b>Tip:</b> Add <code>break-before: page;</code> to force a new PDF page.
    </div>

    <div class="pageBreak"></div>

    <div class="page">
      <h1>Second page</h1>
      <p>More content…</p>
    </div>
  </div>
</body>
</html>`;
    this.html.set(tpl);
    this.refreshPreview();
  }

  async copyHtml() {
    const text = this.html();
    if (!text.trim()) return;
    try { await navigator.clipboard.writeText(text); } catch {}
  }

  refreshPreview() {
    this.lastError.set('');
    this.previewDoc.set(this.buildPreviewDoc(this.html()));
  }

  // ✅ Real PDF download (no print dialog)
  async downloadPdf() {
    if (!this.hasContent()) return;
    this.lastError.set('');
    this.isBusy.set(true);
    this.progress.set(5);

    try {
      // Ensure render element exists (Angular view)
      await this.nextTick();
      const el = this.renderRoot?.nativeElement;
      if (!el) throw new Error('Render host not ready');

      this.progress.set(15);

      // Canvas render
      const canvas = await html2canvas(el, {
        backgroundColor: '#ffffff',
        scale: this.quality(), // 1/2/3
        useCORS: this.useCORS(),
        allowTaint: false,
        logging: false,
        windowWidth: el.scrollWidth || 1024,
      });

      this.progress.set(55);

      // Build PDF
      const { format, unit, orientation } = this.pdfConfig();
      const pdf = new jsPDF({ orientation, unit, format, compress: true });

      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();

      // Margins in points/mm depending on unit
      const m = this.computeMarginsForUnit(unit);

      // Convert canvas to image
      const imgData = canvas.toDataURL('image/jpeg', 0.92);

      // Fit image into printable area
      const printableW = pageW - m.left - m.right;
      const printableH = pageH - m.top - m.bottom;

      // Image dimensions in PDF units
      const imgW = printableW;
      const imgH = (canvas.height * imgW) / canvas.width;

      // Multi-page slicing
      let y = m.top;
      let remainingH = imgH;

      // First page
      pdf.addImage(imgData, 'JPEG', m.left, y, imgW, imgH, undefined, 'FAST');

      // If content exceeds one page, add more pages by shifting Y (classic trick)
      remainingH -= printableH;

      let offsetY = 0;
      while (remainingH > 0) {
        pdf.addPage();
        offsetY += printableH;

        // Draw same full image but move it up so next section shows
        pdf.addImage(imgData, 'JPEG', m.left, m.top - offsetY, imgW, imgH, undefined, 'FAST');

        remainingH -= printableH;
      }

      this.progress.set(90);

      const name = (this.outputName() || 'document').trim() || 'document';
      pdf.save(`${this.safeName(name)}.pdf`);

      this.progress.set(100);
    } catch (e: any) {
      this.lastError.set(
        'PDF export failed. If your HTML loads external images/fonts, try enabling “Try to load external images (CORS)” or use embedded/base64 images.'
      );
    } finally {
      setTimeout(() => {
        this.isBusy.set(false);
        this.progress.set(0);
      }, 200);
    }
  }

  // -------- Helpers: preview + render wrappers --------

  private buildPreviewDoc(userHtml: string): string {
    const printCss = this.previewCss();
    const hasHtmlTag = /<html[\s>]/i.test(userHtml);
    const hasHead = /<head[\s>]/i.test(userHtml);

    if (hasHtmlTag) {
      if (hasHead) {
        return userHtml.replace(/<head[\s>]/i, (m0) => `${m0}\n<style>${printCss}</style>\n`);
      }
      return userHtml.replace(/<html[\s>]*>/i, (m0) => `${m0}\n<head><style>${printCss}</style></head>\n`);
    }

    return `<!doctype html>
<html>
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>HTML Preview</title>
<style>${printCss}</style>
</head>
<body>
${userHtml || ''}
</body>
</html>`;
  }

  // For html2canvas: we want a clean, white background and controlled width
  private wrapFragmentForRender(userHtml: string): string {
    const css = this.previewCss(true);
    const hasHtmlTag = /<html[\s>]/i.test(userHtml);
    const hasHead = /<head[\s>]/i.test(userHtml);

    // If full doc, inject css; if fragment, wrap.
    if (hasHtmlTag) {
      if (hasHead) {
        return userHtml.replace(/<head[\s>]/i, (m0) => `${m0}\n<style>${css}</style>\n`);
      }
      return userHtml.replace(/<html[\s>]*>/i, (m0) => `${m0}\n<head><style>${css}</style></head>\n`);
    }

    return `<style>${css}</style>${userHtml || ''}`;
  }

  // Common CSS injected into preview and render
  private previewCss(forCanvas = false): string {
    const sc = this.scale() / 100;
    const m = this.computeMarginsMm();

    // We simulate margins inside render (jsPDF also applies margins)
    // For canvas rendering, add padding so the captured image already includes margins.
    const pad = forCanvas ? `${m.top}mm ${m.right}mm ${m.bottom}mm ${m.left}mm` : `0`;

    return `
      html, body { margin:0; padding:0; background:#fff; color:#111; }
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .__suai_wrap { padding: ${pad}; box-sizing: border-box; }
      .__suai_scale { transform: scale(${sc}); transform-origin: top left; width: ${100 / sc}%; }
      ${this.hideLinks() ? 'a[href]::after{ content:""; }' : ''}
      ${this.monospaceCode() ? 'code, pre { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace; }' : ''}
    `;
  }

  private pdfConfig(): { format: 'a4' | 'letter'; unit: 'pt'; orientation: 'p' | 'l' } {
    const format = this.pageSize() === 'A4' ? 'a4' : 'letter';
    const orientation = this.orientation() === 'portrait' ? 'p' : 'l';
    return { format, unit: 'pt', orientation };
  }

  // Convert mm to points (pt): 1 in = 25.4mm, 1 in = 72pt => 1mm = 72/25.4 pt
  private mmToPt(mm: number) {
    return (Number(mm) || 0) * (72 / 25.4);
  }

  private computeMarginsMm(): { top: number; right: number; bottom: number; left: number } {
    const preset = this.marginPreset();
    if (preset === 'narrow') return { top: 6, right: 6, bottom: 6, left: 6 };
    if (preset === 'wide') return { top: 16, right: 16, bottom: 16, left: 16 };
    if (preset === 'custom') {
      return {
        top: Number(this.mTop()) || 0,
        right: Number(this.mRight()) || 0,
        bottom: Number(this.mBottom()) || 0,
        left: Number(this.mLeft()) || 0,
      };
    }
    return { top: 10, right: 10, bottom: 10, left: 10 };
  }

  private computeMarginsForUnit(unit: 'pt') {
    const mm = this.computeMarginsMm();
    return {
      top: this.mmToPt(mm.top),
      right: this.mmToPt(mm.right),
      bottom: this.mmToPt(mm.bottom),
      left: this.mmToPt(mm.left),
    };
  }

  private stripExt(name: string) {
    return name.replace(/\.[^.]+$/, '');
  }

  private safeName(name: string) {
    return name
      .replace(/[\/\\?%*:|"<>]/g, '-')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120);
  }

  private nextTick() {
    return new Promise<void>((resolve) => setTimeout(() => resolve(), 0));
  }
}
