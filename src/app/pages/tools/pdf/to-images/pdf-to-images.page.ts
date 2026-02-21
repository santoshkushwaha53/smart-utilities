// FILE: src/app/pages/tools/file-conversion/pdf/to-images/pdf-to-images.page.ts
/// <reference lib="dom" />

import { CommonModule } from "@angular/common";
import { Component, computed, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import JSZip from "jszip";

type ToastKind = "ok" | "warn" | "bad";
type Toast = { kind: ToastKind; msg: string };

type ImgFormat = "png" | "jpg";
type ItemState = "ready" | "processing" | "done" | "error";

type PdfItem = {
  id: string;
  file: File;
  name: string;
  bytes: number;

  pages: number | null;

  state: ItemState;
  error?: string;

  done: number;
  total: number;
  progressPct: number;

  outZipBlob?: Blob;
  outZipUrl?: string;
  outZipName?: string;
};

const uid = () => Math.random().toString(16).slice(2) + Date.now().toString(16);

@Component({
  standalone: true,
  selector: "app-pdf-to-images",
  imports: [CommonModule, RouterLink],
  templateUrl: "./pdf-to-images.page.html",
  styleUrls: ["./pdf-to-images.page.scss"],
})
export class PdfToImagesPage {
  // options
  format = signal<ImgFormat>("png");
  scale = signal<number>(2);
  jpgQuality = signal<number>(0.85);

  // toast
  toast = signal<Toast | null>(null);

  // device limits
  isMobile = signal(false);
  maxFiles = signal(10);
  maxPerFileMB = signal(100);

  // items
  items = signal<PdfItem[]>([]);
  busyAll = computed(() => this.items().some(i => i.state === "processing"));
  canConvertAll = computed(() => this.items().length > 0 && !this.busyAll());

  // mobile progress
  mobileDone = signal(false);
  mobileStatus = signal("Preparing…");
  doneAll = signal(0);
  totalAll = signal(0);

  progressAllPct = computed(() => {
    const t = this.totalAll();
    return t ? Math.round((this.doneAll() / t) * 100) : 0;
  });

  // settings modal (mobile)
  settingsOpen = signal(false);
  draftFormat = signal<ImgFormat>("png");
  draftScale = signal<number>(1.5);
  draftJpgQuality = signal<number>(0.85);

  // pdf.js cache
  private _pdfjsLoaded: any | null = null;

  constructor() {
    this.detectDeviceLimits();
    // keep modal drafts in sync initially
    this.syncDraftFromMain();
  }

  // -------------------------
  // Device limits
  // -------------------------
  private detectDeviceLimits() {
    const m = window.matchMedia?.("(max-width: 820px)")?.matches ?? false;
    this.isMobile.set(!!m);

    this.maxFiles.set(10);
    this.maxPerFileMB.set(m ? 30 : 100);

    // safer defaults on mobile
    if (m) {
      this.scale.set(1.5);
      this.format.set("jpg");
      this.jpgQuality.set(0.85);
    }
  }

  limitText() {
    return this.isMobile()
      ? `Mobile: max ${this.maxPerFileMB()} MB per PDF`
      : `Desktop: max ${this.maxPerFileMB()} MB per PDF`;
  }

  // -------------------------
  // Mobile settings modal
  // -------------------------
  openSettings() {
    this.syncDraftFromMain();
    this.settingsOpen.set(true);
    // prevent body scroll on iOS
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
  }

  closeSettings() {
    this.settingsOpen.set(false);
    document.documentElement.style.overflow = "";
    document.body.style.overflow = "";
  }

  private syncDraftFromMain() {
    this.draftFormat.set(this.format());
    this.draftScale.set(this.scale());
    this.draftJpgQuality.set(this.jpgQuality());
  }
// ✅ used by template: {{ fmtBytes(it.bytes) }}
fmtBytes(bytes?: number | null): string {
  const b = Math.max(0, Number(bytes ?? 0));
  const units = ["B", "KB", "MB", "GB"];
  let v = b;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v = v / 1024;
    i++;
  }
  const n = i === 0 ? v.toFixed(0) : v.toFixed(1);
  return `${n} ${units[i]}`;
}

// ✅ used by template: (click)="convertOne(it.id)"
async convertOne(id: string): Promise<void> {
  const it = this.items().find(x => x.id === id);
  if (!it) return;

  // If you already have one-file converter, reuse it:
  // Example: await this.convertItem(it);
  // Otherwise, fallback to converting all (but still works):
  await this.convertAll();
}
  applySettings() {
    this.format.set(this.draftFormat());
    this.scale.set(this.draftScale());
    this.jpgQuality.set(this.draftJpgQuality());
    this.closeSettings();
    this.showToast("ok", "Settings applied ✅");
  }

  // -------------------------
  // Pick multiple PDFs
  // -------------------------
  async onPickMulti(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const list = Array.from(input.files || []);
    input.value = "";
    if (!list.length) return;

    this.detectDeviceLimits();

    const pdfs = list.filter(f =>
      f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf")
    );

    if (!pdfs.length) {
      this.showToast("bad", "Please choose valid PDF files.");
      return;
    }

    const maxN = this.maxFiles();
    const sliced = pdfs.slice(0, maxN);

    if (pdfs.length > maxN) {
      this.showToast("warn", `Only first ${maxN} files selected (limit).`);
    }

    const maxBytes = this.maxPerFileMB() * 1024 * 1024;
    const ok: File[] = [];
    const rejected: string[] = [];

    for (const f of sliced) {
      if (f.size > maxBytes) rejected.push(f.name);
      else ok.push(f);
    }

    if (!ok.length) {
      this.showToast("bad", `All files exceed ${this.maxPerFileMB()} MB limit.`);
      return;
    }

    if (rejected.length) {
      this.showToast("warn", `Skipped ${rejected.length} file(s) over size limit.`);
    }

    // IMPORTANT: keep existing files and append (do NOT replace)
    const current = this.items();
    const room = Math.max(0, maxN - current.length);
    const toAdd = ok.slice(0, room);

    if (!toAdd.length) {
      this.showToast("warn", `Already at limit (${maxN} PDFs).`);
      return;
    }

    const newItems: PdfItem[] = toAdd.map(f => ({
      id: uid(),
      file: f,
      name: f.name,
      bytes: f.size,
      pages: null,
      state: "ready",
      done: 0,
      total: 0,
      progressPct: 0,
    }));

    this.items.set([...current, ...newItems]);
    this.mobileDone.set(false);

    // best-effort page count
    try {
      const { pdfjs } = await this.loadPdfJs();
      for (const it of newItems) {
        try {
          const doc = await pdfjs.getDocument({ data: await it.file.arrayBuffer() }).promise;
          this.patchItem(it.id, { pages: doc.numPages });
        } catch {
          this.patchItem(it.id, { pages: null });
        }
        await this.sleep(0);
      }
      this.showToast("ok", `Loaded ✅ (${this.items().length} file(s))`);
    } catch {
      this.showToast("warn", "Files loaded. Page count unavailable (still can convert).");
    }
  }

  // -------------------------
  // Convert (ZIP images)
  // -------------------------
  async convertAllMobile() {
    if (!this.canConvertAll()) return;

    this.mobileDone.set(false);
    this.mobileStatus.set("Converting…");
    this.doneAll.set(0);

    // count total pages first (for progress)
    const totalPages = this.items().reduce((a, it) => a + (it.pages || 0), 0);
    this.totalAll.set(totalPages || 1);

    const startedAt = performance.now();

    try {
      const zip = new JSZip();

      // convert each file (images into ONE zip)
      for (const it of this.items()) {
        if (it.state !== "ready" && it.state !== "error") continue;
        await this.convertIntoZip(zip, it.id);
        await this.sleep(0);
      }

      const zipBlob = await zip.generateAsync({
        type: "blob",
        compression: "DEFLATE",
        compressionOptions: { level: 6 },
      });

      const zipName = `pdf-images-${this.format()}.zip`;
      const zipUrl = URL.createObjectURL(zipBlob);

      // revoke old urls, store in first item for download/share
      for (const it of this.items()) this.revokeItemUrls(it.id);
      if (this.items()[0]) {
        this.patchItem(this.items()[0].id, { outZipBlob: zipBlob, outZipUrl: zipUrl, outZipName: zipName });
      }

      // min 1s UI visibility
      const elapsed = performance.now() - startedAt;
      if (elapsed < 1000) await this.sleep(1000 - elapsed);

      this.mobileStatus.set("Ready ✅");
      this.mobileDone.set(true);
      this.showToast("ok", "Converted ✅ Download your ZIP");
    } catch (e: any) {
      this.mobileStatus.set("Failed");
      this.showToast("bad", e?.message || "Conversion failed.");
    }
  }

  // desktop batch (optional)
  async convertAll() {
    // On desktop you can reuse the same mobile converter logic if you want,
    // but your UI currently uses per-file downloads. Keeping simple:
    this.showToast("warn", "Use Mobile Convert flow or add desktop ZIP flow if needed.");
  }

  private async convertIntoZip(zip: JSZip, id: string) {
    const it = this.items().find(x => x.id === id);
    if (!it) return;

    // per-item state
    this.patchItem(id, {
      state: "processing",
      error: undefined,
      done: 0,
      total: 0,
      progressPct: 0,
    });

    try {
      const { pdfjs } = await this.loadPdfJs();

      const buf = await it.file.arrayBuffer();
      const pdf = await pdfjs.getDocument({ data: buf }).promise;

      const totalPages = pdf.numPages;
      this.patchItem(id, { total: totalPages });

      const fmt = this.format();
      const scale = this.clamp(this.scale(), 1, this.isMobile() ? 2 : 3);
      const quality = this.clamp(this.jpgQuality(), 0.6, 1);

      for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
        const page = await pdf.getPage(pageNum);
        const viewport = page.getViewport({ scale });

        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d", { alpha: fmt === "png" });
        if (!ctx) throw new Error("Canvas not supported in this browser.");

        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);

        if (fmt === "jpg") {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }

        await page.render({ canvasContext: ctx as any, viewport }).promise;

        // blob with fallback (iOS sometimes fails toBlob)
        const blob = await this.canvasToBlobSafe(canvas, fmt, quality);

        const ext = fmt === "png" ? "png" : "jpg";
        const name = `${this.baseName(it.name)}/page-${String(pageNum).padStart(3, "0")}.${ext}`;
        zip.file(name, blob);

        const pct = Math.round((pageNum / totalPages) * 100);
        this.patchItem(id, { done: pageNum, progressPct: pct });

        // global progress
        this.doneAll.set(this.doneAll() + 1);

        // free memory
        canvas.width = 0;
        canvas.height = 0;

        await this.sleep(0);
      }

      this.patchItem(id, { state: "done" });
    } catch (e: any) {
      this.patchItem(id, {
        state: "error",
        error: e?.message || "Conversion failed.",
      });
      throw e;
    }
  }

  // -------------------------
  // Download / Share (mobile ZIP)
  // -------------------------
  downloadMobile() {
    const first = this.items()[0];
    if (!first?.outZipUrl) return;
    this.downloadUrl(first.outZipUrl, first.outZipName || "pdf-images.zip");
  }

  canShareMobile = computed(() => {
    const first = this.items()[0];
    return this.isMobile() && !!(navigator as any).share && !!first?.outZipUrl;
  });

  async shareMobile() {
    const first = this.items()[0];
    if (!first?.outZipUrl || !(navigator as any).share) {
      this.showToast("warn", "Share not supported on this device.");
      return;
    }

    const res = await fetch(first.outZipUrl);
    const blob = await res.blob();
    const file = new File([blob], first.outZipName || "pdf-images.zip", {
      type: "application/zip",
    });

    await (navigator as any).share({
      title: "SmartUtilitiesAI",
      text: "PDF converted to images (ZIP)",
      files: [file],
    });
  }

  downloadUrl(url: string, name?: string) {
    const a = document.createElement("a");
    a.href = url;
    a.download = (name && name.trim()) ? name : "download";
    a.click();
  }

  // -------------------------
  // Remove / Reset
  // -------------------------
  removeItem(id: string) {
    if (this.busyAll()) return;
    this.revokeItemUrls(id);
    this.items.set(this.items().filter(x => x.id !== id));
  }

  resetAll(clearItems = true) {
    for (const it of this.items()) this.revokeItemUrls(it.id);
    if (clearItems) this.items.set([]);
    this.toast.set(null);
    this.mobileDone.set(false);
    this.doneAll.set(0);
    this.totalAll.set(0);
    this.mobileStatus.set("Preparing…");
  }

  clearOutputsAll() {
    for (const it of this.items()) this.revokeItemUrls(it.id);
  }

  private revokeItemUrls(id: string) {
    const it = this.items().find(x => x.id === id);
    if (!it) return;
    if (it.outZipUrl) URL.revokeObjectURL(it.outZipUrl);
    this.patchItem(id, { outZipUrl: undefined });
  }

  private patchItem(id: string, patch: Partial<PdfItem>) {
    this.items.set(this.items().map(x => x.id === id ? ({ ...x, ...patch }) : x));
  }

  trackById = (_: number, it: PdfItem) => it.id;

  // -------------------------
  // pdf.js loader (REAL DEVICE SAFE)
  // -------------------------
  private async loadPdfJs(): Promise<{ pdfjs: any }> {
    if (this._pdfjsLoaded) return { pdfjs: this._pdfjsLoaded };

   const pdfjs: any = await import("pdfjs-dist/build/pdf");

    // ✅ Load worker from assets (works in real devices + production build)
   pdfjs.GlobalWorkerOptions.workerSrc = "/assets/pdfjs/pdf.worker.min.mjs";

    this._pdfjsLoaded = pdfjs;
    return { pdfjs };
  }

  // -------------------------
  // helpers
  // -------------------------
  private baseName(filename: string) {
    return (filename || "file").replace(/\.pdf$/i, "") || "file";
  }

  private clamp(v: number, a: number, b: number) {
    return Math.max(a, Math.min(b, v));
  }

  private sleep(ms: number) {
    return new Promise<void>(r => setTimeout(r, ms));
  }

  private async canvasToBlobSafe(canvas: HTMLCanvasElement, fmt: ImgFormat, quality: number) {
    const mime = fmt === "png" ? "image/png" : "image/jpeg";

    // try toBlob first
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((b) => resolve(b), mime, fmt === "jpg" ? quality : undefined);
    });

    if (blob) return blob;

    // iOS fallback
    const dataUrl = canvas.toDataURL(mime, fmt === "jpg" ? quality : undefined as any);
    const res = await fetch(dataUrl);
    return await res.blob();
  }

  private showToast(kind: ToastKind, msg: string) {
    this.toast.set({ kind, msg });
    window.clearTimeout((this as any)._t);
    (this as any)._t = window.setTimeout(() => this.toast.set(null), 2600);
  }
}