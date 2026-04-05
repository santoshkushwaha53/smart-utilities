import { CommonModule } from "@angular/common";
import { Component, ElementRef, ViewChild, computed, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterModule } from "@angular/router";

import JSZip from "jszip";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import { renderAsync } from "docx-preview";

type ItemState = "queued" | "processing" | "done" | "error";

type DocItem = {
  id: string;
  file: File;
  name: string;
  originalBytes: number;

  state: ItemState;
  error?: string;

  progress?: number;
  statusText?: string;

  outBlob?: Blob;
  outUrl?: string;
  outName?: string;
  outBytes?: number;
};

const uid = () => Math.random().toString(16).slice(2) + Date.now().toString(16);

@Component({
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: "./word-to-pdf.page.html",
  styleUrls: ["./word-to-pdf.page.scss"],
})
export class WordToPdfPage {
  @ViewChild("previewHost", { static: false }) previewHost?: ElementRef<HTMLDivElement>;

  items = signal<DocItem[]>([]);
  busy = signal(false);
  progress = signal(0);

  processModalOpen = signal(false);
  processDone = signal(false);
  progressPct = signal(0);
  statusText = signal("");

  pageSize = signal<"a4" | "letter">("a4");
  orientation = signal<"portrait" | "landscape">("portrait");
  marginMm = signal(12);
  highQuality = signal(true);

  doneItems = computed(() =>
    this.items().filter((x) => x.state === "done" && !!x.outBlob && !!x.outName)
  );
  doneCount = computed(() => this.doneItems().length);
  canDownloadAll = computed(() => this.doneCount() > 0);
  downloadAllLabel = computed(() => (this.doneCount() > 1 ? "Download ZIP" : "Download PDF"));

  totalOriginalBytes = computed(() =>
    this.items().reduce((a, b) => a + (b.originalBytes || 0), 0)
  );

  setMargin(v: any) {
    const n = Math.floor(Number(v));
    this.marginMm.set(Number.isFinite(n) ? Math.max(0, Math.min(40, n)) : 12);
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
    const next: DocItem[] = [];

    for (const f of files) {
      const isDocx =
        f.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
        f.name.toLowerCase().endsWith(".docx");

      if (!isDocx) continue;

      next.push({
        id: uid(),
        file: f,
        name: f.name,
        originalBytes: f.size,
        state: "queued",
        progress: 0,
        statusText: "",
      });
    }

    if (!next.length) return;

    const merged = [...this.items(), ...next];
    this.items.set(merged);

    // Auto preview only for single file mode
    await this.sleep(0);
    if (merged.length === 1) {
      await this.renderPreviewDocx(merged[0].file);
    } else {
      const host = this.previewHost?.nativeElement;
      if (host) host.innerHTML = "";
    }
  }

  async renderPreviewDocx(file: File) {
    const host = this.previewHost?.nativeElement;
    if (!host) return;

    host.innerHTML = "";
    const buf = await file.arrayBuffer();

    await renderAsync(buf, host, undefined, {
      inWrapper: true,
      breakPages: true,
      ignoreWidth: false,
      ignoreHeight: false,
      ignoreFonts: false,
      useBase64URL: true,
      renderHeaders: true,
      renderFooters: true,
      renderFootnotes: true,
      renderEndnotes: true,
    });

    await this.waitForImages(host);
    await this.waitForLayout();
  }

  private patchItem(id: string, patch: Partial<DocItem>) {
    this.items.set(this.items().map((x) => (x.id === id ? { ...x, ...patch } : x)));
  }

  private makeOutName(original: string) {
    const base = original.replace(/\.[^/.]+$/, "");
    return `${base}.pdf`;
  }

  private async waitForImages(root: HTMLElement) {
    const imgs = Array.from(root.querySelectorAll("img"));
    await Promise.all(
      imgs.map((img) => {
        if (img.complete) return Promise.resolve();
        return new Promise<void>((resolve) => {
          img.onload = () => resolve();
          img.onerror = () => resolve();
        });
      })
    );
  }

  private async waitForLayout() {
    await new Promise<void>((r) => requestAnimationFrame(() => r()));
    await new Promise<void>((r) => requestAnimationFrame(() => r()));
    await new Promise<void>((r) => setTimeout(() => r(), 220));
  }

  private yieldUI() {
    return new Promise<void>((r) => setTimeout(r, 0));
  }

  async convertAll() {
    if (!this.items().length) return;

    this.busy.set(true);
    this.progress.set(0);

    this.processModalOpen.set(true);
    this.processDone.set(false);
    this.progressPct.set(8);
    this.statusText.set("Preparing documents…");

    const startedAt = Date.now();
    const minModalMs = 2000;

    this.items.set(
      this.items().map((x) => ({
        ...x,
        state: "queued" as ItemState,
        error: undefined,
        progress: 0,
        statusText: "",
        outBlob: undefined,
        outUrl: undefined,
        outName: undefined,
        outBytes: undefined,
      }))
    );

    try {
      const total = this.items().length;

      for (let i = 0; i < total; i++) {
        const it = this.items()[i];

        this.patchItem(it.id, {
          state: "processing",
          progress: 10,
          statusText: `Reading ${it.name}…`,
        });

        this.statusText.set(`Converting ${i + 1} of ${total}…`);

        const next = await this.convertOne({ ...it });
        this.items.set(this.items().map((x) => (x.id === next.id ? next : x)));

        const avg = this.items().reduce((a, x) => a + (x.progress ?? 0), 0) / Math.max(1, total);
        const pct = Math.max(12, Math.min(96, Math.round(avg)));
        this.progress.set(pct);
        this.progressPct.set(pct);
      }

      this.progress.set(100);
      this.progressPct.set(100);
      this.statusText.set("Done");

      const elapsed = Date.now() - startedAt;
      if (elapsed < minModalMs) {
        await this.sleep(minModalMs - elapsed);
      }

      this.processDone.set(true);
    } catch (e) {
      console.error(e);
      const elapsed = Date.now() - startedAt;
      if (elapsed < minModalMs) {
        await this.sleep(minModalMs - elapsed);
      }
      this.processModalOpen.set(false);
    } finally {
      this.busy.set(false);
    }
  }

  async convertItem(id: string) {
    const it = this.items().find((x) => x.id === id);
    if (!it) return;

    this.busy.set(true);
    this.processModalOpen.set(true);
    this.processDone.set(false);
    this.progressPct.set(8);
    this.statusText.set("Preparing document…");

    const startedAt = Date.now();
    const minModalMs = 2000;

    this.patchItem(id, {
      state: "queued",
      error: undefined,
      progress: 0,
      statusText: "",
      outBlob: undefined,
      outUrl: undefined,
      outName: undefined,
      outBytes: undefined,
    });

    try {
      const next = await this.convertOne({ ...it });
      this.items.set(this.items().map((x) => (x.id === next.id ? next : x)));

      this.progressPct.set(100);
      this.statusText.set("Done");

      const elapsed = Date.now() - startedAt;
      if (elapsed < minModalMs) await this.sleep(minModalMs - elapsed);

      this.processDone.set(true);
    } catch (e: any) {
      this.patchItem(id, {
        state: "error",
        progress: 0,
        statusText: "",
        error: e?.message || "Conversion failed.",
      });
      const elapsed = Date.now() - startedAt;
      if (elapsed < minModalMs) await this.sleep(minModalMs - elapsed);
      this.processModalOpen.set(false);
    } finally {
      this.busy.set(false);
    }
  }
  private async convertOne(it: DocItem): Promise<DocItem> {
    if (it.outUrl) URL.revokeObjectURL(it.outUrl);

    const start: DocItem = {
      ...it,
      state: "processing",
      progress: 12,
      statusText: "Rendering DOCX…",
    };
    this.patchItem(it.id, start);

    // Page dimensions in px (96dpi). A4=794px, Letter=816px.
    const pageWidthPx = this.pageSize() === "a4" ? 794 : 816;
    let renderWrap: HTMLDivElement | null = null;

    try {
      // Use position:absolute at far-left off-screen.
      // This lets the element grow to full natural height (unlike position:fixed
      // where scrollHeight stays 0 with overflow:visible), while staying invisible
      // to the user. No opacity tricks needed — html2canvas captures it correctly
      // because the element is still "visible" (not hidden/display:none).
      renderWrap = document.createElement("div");
      renderWrap.style.cssText =
        `position:absolute;left:-9999px;top:0;` +
        `width:${pageWidthPx}px;` +
        `background:#ffffff;color:#111111;` +
        `padding:${this.marginMm()}mm;box-sizing:border-box;` +
        `word-break:break-word;`;
      document.body.appendChild(renderWrap);

      const ab = await it.file.arrayBuffer();
      this.patchItem(it.id, { progress: 24, statusText: "Building Word preview…" });

      await renderAsync(ab, renderWrap, undefined, {
        inWrapper: true,
        breakPages: true,
        ignoreWidth: false,
        ignoreHeight: false,
        ignoreFonts: false,
        useBase64URL: true,
        renderHeaders: true,
        renderFooters: true,
        renderFootnotes: true,
        renderEndnotes: true,
      });

      await this.waitForImages(renderWrap);
      await this.waitForLayout();

      // Fix tables that collapse to 0-width inside off-screen containers
      renderWrap.querySelectorAll<HTMLElement>("table").forEach((el) => {
        el.style.width = "100%";
      });

      this.patchItem(it.id, { progress: 50, statusText: "Capturing pages…" });
      await this.yieldUI();

      const scale = this.highQuality() ? 2 : 1.5;
      const quality = this.highQuality() ? 0.97 : 0.88;

      // Capture the full rendered element as one big canvas.
      // html2canvas on a position:absolute element reads its full scrollHeight.
      const fullCanvas = await html2canvas(renderWrap, {
        scale,
        useCORS: true,
        logging: false,
        backgroundColor: "#ffffff",
        // width/height must be set explicitly to the element's layout size
        width: pageWidthPx,
        height: renderWrap.scrollHeight,
        windowWidth: pageWidthPx,
        windowHeight: renderWrap.scrollHeight,
        x: 0,
        y: 0,
      });

      this.patchItem(it.id, { progress: 78, statusText: "Building PDF…" });
      await this.yieldUI();

      // PDF page dimensions in mm
      const pdf = new jsPDF({
        unit: "mm",
        format: this.pageSize(),
        orientation: this.orientation(),
      });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();

      // How tall is the full canvas image when fitted to page width (in mm)?
      const imgTotalH = (fullCanvas.height / fullCanvas.width) * pageW;
      const totalPages = Math.ceil(imgTotalH / pageH);

      for (let p = 0; p < totalPages; p++) {
        if (p > 0) pdf.addPage();

        // Source y-slice in canvas pixels
        const srcY = Math.round((p * pageH / imgTotalH) * fullCanvas.height);
        const srcH = Math.round((pageH / imgTotalH) * fullCanvas.height);
        const actualSrcH = Math.min(srcH, fullCanvas.height - srcY);

        // Slice the canvas for this page
        const sliceCanvas = document.createElement("canvas");
        sliceCanvas.width = fullCanvas.width;
        sliceCanvas.height = actualSrcH;
        const ctx = sliceCanvas.getContext("2d")!;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
        ctx.drawImage(fullCanvas, 0, srcY, fullCanvas.width, actualSrcH, 0, 0, fullCanvas.width, actualSrcH);

        const sliceImgH = (actualSrcH / fullCanvas.height) * imgTotalH;
        pdf.addImage(sliceCanvas.toDataURL("image/jpeg", quality), "JPEG", 0, 0, pageW, sliceImgH);
      }

      const pdfBlob = pdf.output("blob");

      if (!pdfBlob || pdfBlob.size < 800) {
        throw new Error("PDF looks empty — the document may have no renderable content.");
      }

      const outName = this.makeOutName(it.name);
      const outUrl = URL.createObjectURL(pdfBlob);

      return {
        ...start,
        state: "done",
        progress: 100,
        statusText: "",
        outBlob: pdfBlob,
        outUrl,
        outName,
        outBytes: pdfBlob.size,
      };
    } catch (e: any) {
      return {
        ...start,
        state: "error",
        progress: 0,
        statusText: "",
        error: e?.message || "Conversion failed.",
      };
    } finally {
      if (renderWrap?.parentNode) {
        renderWrap.parentNode.removeChild(renderWrap);
      }
    }
  }

  async openPrintPreview() {
    if (this.items().length !== 1) return;
    const it = this.items()[0];

    try {
      const ab = await it.file.arrayBuffer();
      const w = window.open("", "_blank");
      if (!w) throw new Error("Popup blocked. Allow popups to use print preview.");

      w.document.open();
      w.document.write(`
        <!doctype html>
        <html>
          <head>
            <meta charset="utf-8" />
            <title>Print Preview</title>
            <style>
              body{ margin:0; background:#fff; color:#111; font-family: Arial, sans-serif; }
              .bar{ padding:12px; background:#111; color:#fff; font-weight:700; }
              .page{ max-width:900px; margin:0 auto; padding:${this.marginMm()}mm; }
            </style>
          </head>
          <body>
            <div class="bar">Use browser: Print → Save as PDF</div>
            <div id="host" class="page"></div>
          </body>
        </html>
      `);
      w.document.close();

      const host = w.document.getElementById("host") as HTMLDivElement;
      await renderAsync(ab, host, undefined, {
        inWrapper: true,
        breakPages: true,
        ignoreWidth: false,
        ignoreHeight: false,
        ignoreFonts: false,
        useBase64URL: true,
      });

      setTimeout(() => w.print(), 500);
    } catch (e: any) {
      alert(e?.message || "Unable to open print preview.");
    }
  }

  async downloadOne(it: DocItem) {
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
    for (const it of done) zip.file(it.outName!, it.outBlob!);

    const blob = await zip.generateAsync({ type: "blob" });
    const zipName = `word-to-pdf.suai.zip`;

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = zipName;
    document.body.appendChild(a);
    a.click();
    a.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  downloadAndCloseModal() {
    void this.downloadAll();
    this.processModalOpen.set(false);
  }

  closeProcessModal() {
    if (this.busy()) return;
    this.processModalOpen.set(false);
  }

  removeItem(id: string) {
    const arr = this.items();
    const it = arr.find((x) => x.id === id);
    if (it?.outUrl) URL.revokeObjectURL(it.outUrl);
    this.items.set(arr.filter((x) => x.id !== id));

    const remaining = this.items();
    if (remaining.length === 1) {
      void this.sleep(0).then(() => this.renderPreviewDocx(remaining[0].file));
    } else if (remaining.length === 0 && this.previewHost?.nativeElement) {
      this.previewHost.nativeElement.innerHTML = "";
    }
  }

  clearAll() {
    for (const it of this.items()) {
      if (it.outUrl) URL.revokeObjectURL(it.outUrl);
    }
    this.items.set([]);
    this.progress.set(0);
    this.processModalOpen.set(false);
    this.processDone.set(false);
    this.progressPct.set(0);
    this.statusText.set("");

    const host = this.previewHost?.nativeElement;
    if (host) host.innerHTML = "";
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

  private sleep(ms: number) {
    return new Promise<void>((resolve) => setTimeout(resolve, ms));
  }
}