/// <reference lib="dom" />

import { CommonModule } from "@angular/common";
import {
  Component,
  OnDestroy,
  computed,
  inject,
  signal,
} from "@angular/core";
import { DomSanitizer, SafeResourceUrl } from "@angular/platform-browser";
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

type PdfJsModule = {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument: (src: any) => { promise: Promise<PdfDoc> };
};

type PdfDoc = {
  numPages: number;
  getPage: (n: number) => Promise<PdfPage>;
  cleanup?: () => void;
  destroy?: () => Promise<void> | void;
};

type PdfPage = {
  getViewport: (o: { scale: number }) => { width: number; height: number };
  render: (o: {
    canvasContext: CanvasRenderingContext2D;
    viewport: any;
  }) => { promise: Promise<any> };
  cleanup?: () => void;
};

const uid = () => Math.random().toString(16).slice(2) + Date.now().toString(16);

@Component({
  standalone: true,
  selector: "app-pdf-to-images",
  imports: [CommonModule, RouterLink],
  templateUrl: "./pdf-to-images.page.html",
  styleUrls: ["./pdf-to-images.page.scss"],
})
export class PdfToImagesPage implements OnDestroy {
  private sanitizer = inject(DomSanitizer);

  format = signal<ImgFormat>("png");
  scale = signal<number>(2);
  jpgQuality = signal<number>(0.85);

  toast = signal<Toast | null>(null);

  isMobile = signal(false);
  maxFiles = signal(10);
  maxPerFileMB = signal(100);

  items = signal<PdfItem[]>([]);
  busyAll = computed(() => this.items().some((i) => i.state === "processing"));
  canConvertAll = computed(() => this.items().length > 0 && !this.busyAll());

  mobileDone = signal(false);
  mobileStatus = signal("Preparing…");
  doneAll = signal(0);
  totalAll = signal(0);

  doneAny = computed(() => {
    return this.mobileDone() || this.items().some((i) => i.state === "done");
  });

  progressAllPct = computed(() => {
    const t = this.totalAll();
    const pct = t ? Math.round((this.doneAll() / t) * 100) : 0;
    if (this.busyAll() && pct < 5) return 5;
    return pct;
  });

  settingsOpen = signal(false);
  draftFormat = signal<ImgFormat>("png");
  draftScale = signal<number>(1.5);
  draftJpgQuality = signal<number>(0.85);

  firstPreviewUrl = signal<SafeResourceUrl | null>(null);
  private rawFirstPreviewUrl = "";

  processModalOpen = signal(false);
  processDone = signal(false);
  processStatus = signal("Preparing…");
  processDoneText = signal(
    "Your image ZIP is ready. Click the button below to download it."
  );
  processDoneBlob = signal<Blob | null>(null);
  processDoneUrl = signal("");
  processDoneName = signal("pdf-images.zip");

  processProgressPct = computed(() => {
    const t = this.totalAll();
    const pct = t ? Math.round((this.doneAll() / t) * 100) : 0;
    if (this.processModalOpen() && !this.processDone() && pct < 5) return 5;
    return pct;
  });

  private _pdfjsLoaded: PdfJsModule | null = null;
  private onResize = () => this.detectDeviceLimits();

  constructor() {
    this.detectDeviceLimits();
    this.syncDraftFromMain();
    window.addEventListener("resize", this.onResize, { passive: true });
  }

  ngOnDestroy() {
    window.removeEventListener("resize", this.onResize);
    this.revokePreviewUrl();
    this.revokeProcessDoneUrl();
    for (const it of this.items()) this.revokeItemUrls(it.id);
  }

  private detectDeviceLimits() {
    const m = window.matchMedia?.("(max-width: 820px)")?.matches ?? false;
    this.isMobile.set(!!m);

    this.maxFiles.set(10);
    this.maxPerFileMB.set(m ? 30 : 100);

    if (m) {
      if (this.scale() > 1.5) this.scale.set(1.5);
      if (this.scale() < 1) this.scale.set(1);
      this.jpgQuality.set(this.clamp(this.jpgQuality(), 0.6, 1));
    }
  }

  openSettings() {
    this.syncDraftFromMain();
    this.settingsOpen.set(true);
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

  applySettings() {
    this.format.set(this.draftFormat());
    this.scale.set(this.clamp(this.draftScale(), 1, this.isMobile() ? 1.5 : 3));
    this.jpgQuality.set(this.clamp(this.draftJpgQuality(), 0.6, 1));
    this.closeSettings();
    this.showToast("ok", "Settings applied ✅");
  }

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

  async onPickMulti(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const list = Array.from(input.files || []);
    input.value = "";
    if (!list.length) return;

    this.detectDeviceLimits();

    const pdfs = list.filter(
      (f) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf")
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

    const current = this.items();
    const room = Math.max(0, maxN - current.length);
    const toAdd = ok.slice(0, room);

    if (!toAdd.length) {
      this.showToast("warn", `Already at limit (${maxN} PDFs).`);
      return;
    }

    const newItems: PdfItem[] = toAdd.map((f) => ({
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

    if (!this.rawFirstPreviewUrl && toAdd.length > 0) {
      this.rawFirstPreviewUrl = URL.createObjectURL(toAdd[0]);
      this.firstPreviewUrl.set(
        this.sanitizer.bypassSecurityTrustResourceUrl(this.rawFirstPreviewUrl)
      );
    }

    try {
      const { pdfjs } = await this.loadPdfJs();

      for (const it of newItems) {
        try {
          const buf = await it.file.arrayBuffer();
          const loadingTask = pdfjs.getDocument({ data: buf });
          const doc = await this.withTimeout(loadingTask.promise, 25000, "Open PDF");
          this.patchItem(it.id, { pages: doc.numPages });
          doc.cleanup?.();
          await doc.destroy?.();
        } catch {
          this.patchItem(it.id, { pages: null });
        }

        await this.yieldUI(0);
      }

      this.showToast("ok", `Loaded ✅ (${this.items().length} file(s))`);
    } catch {
      this.showToast("warn", "Files loaded. Page count unavailable (still can convert).");
    }
  }

  async convertOne(id: string): Promise<void> {
    if (this.busyAll()) return;

    const it = this.items().find((x) => x.id === id);
    if (!it) return;

    this.doneAll.set(0);
    this.totalAll.set(Math.max(1, it.pages || 1));

    this.openProcessModal(
      `Converting ${it.name}…`,
      `${this.baseName(it.name)}-${this.format()}.zip`,
      "Your image ZIP is ready. Click the button below to download it."
    );

    const startedAt = performance.now();

    try {
      await this.convertSingleItemDesktop(it);

      this.processDoneBlob.set(it.outZipBlob || null);
      this.processDoneUrl.set(it.outZipUrl || "");
      this.processDoneName.set(
        it.outZipName || `${this.baseName(it.name)}-${this.format()}.zip`
      );

      await this.ensureMinModalTime(startedAt, 2000);

      this.processStatus.set("Ready");
      this.processDone.set(true);
      this.showToast("ok", "Converted ✅");
    } catch (e: any) {
      this.handleProcessFailure(e?.message || "Conversion failed.");
    }
  }

  async convertAllMobile() {
    if (!this.canConvertAll()) return;

    this.mobileDone.set(false);
    this.mobileStatus.set("Preparing…");
    this.doneAll.set(0);

    const totalPages = this.items().reduce((a, it) => a + (it.pages || 0), 0);
    this.totalAll.set(totalPages || 1);

    const MAX_TOTAL_PAGES_MOBILE = 80;
    if (this.isMobile() && totalPages && totalPages > MAX_TOTAL_PAGES_MOBILE) {
      this.showToast(
        "bad",
        `Too many pages for mobile (${totalPages}). Reduce PDFs/pages or lower scale.`
      );
      return;
    }

    this.openProcessModal(
      "Preparing files…",
      `pdf-images-${this.format()}.zip`,
      "Your image ZIP is ready. Click the button below to download it."
    );

    const startedAt = performance.now();

    try {
      this.mobileStatus.set("Converting…");

      const zip = new JSZip();

      for (const it of this.items()) {
        if (it.state !== "ready" && it.state !== "error") continue;
        this.processStatus.set(`Converting ${it.name}…`);
        await this.convertIntoZip(zip, it.id);
        await this.yieldUI(0);
      }

      this.processStatus.set("Building ZIP…");

      const zipBlob = await this.withTimeout(
        zip.generateAsync({
          type: "blob",
          compression: "DEFLATE",
          compressionOptions: { level: 6 },
        }),
        60000,
        "Build ZIP"
      );

      const zipName = `pdf-images-${this.format()}.zip`;
      const zipUrl = URL.createObjectURL(zipBlob);

      for (const it of this.items()) this.revokeItemUrls(it.id);

      if (this.items()[0]) {
        this.patchItem(this.items()[0].id, {
          outZipBlob: zipBlob,
          outZipUrl: zipUrl,
          outZipName: zipName,
        });
      }

      this.processDoneBlob.set(zipBlob);
      this.processDoneUrl.set(zipUrl);
      this.processDoneName.set(zipName);

      await this.ensureMinModalTime(startedAt, 2000);

      this.processStatus.set("Ready");
      this.processDone.set(true);
      this.mobileStatus.set("Ready ✅");
      this.mobileDone.set(true);

      this.showToast("ok", "Converted ✅ Download your ZIP");
    } catch (e: any) {
      this.mobileStatus.set("Failed");
      this.items.set(
        this.items().map((x) =>
          x.state === "processing" ? { ...x, state: "ready", progressPct: 0, done: 0 } : x
        )
      );
      this.handleProcessFailure(e?.message || "Conversion failed.");
    }
  }

  async convertAll() {
    if (!this.canConvertAll()) return;

    this.doneAll.set(0);

    const targets = this.items().filter((it) => it.state === "ready" || it.state === "error");
    const totalPages = targets.reduce((a, it) => a + (it.pages || 0), 0);
    this.totalAll.set(totalPages || Math.max(1, targets.length));

    this.openProcessModal(
      "Preparing files…",
      "",
      "All files are ready. Use the Download ZIP buttons in the file list below."
    );

    const startedAt = performance.now();

    try {
      for (const it of targets) {
        this.processStatus.set(`Converting ${it.name}…`);
        await this.convertSingleItemDesktop(it);
        await this.yieldUI(0);
      }

      await this.ensureMinModalTime(startedAt, 2000);

      this.processDoneBlob.set(null);
      this.processDoneUrl.set("");
      this.processDoneName.set("");
      this.processStatus.set("Ready");
      this.processDone.set(true);

      this.showToast("ok", "All converted ✅");
    } catch (e: any) {
      this.handleProcessFailure(e?.message || "Conversion failed.");
    }
  }

  private async convertSingleItemDesktop(it: PdfItem) {
    this.revokeItemUrls(it.id);

    const zip = new JSZip();
    await this.convertIntoZip(zip, it.id);

    this.processStatus.set("Building ZIP…");

    const zipBlob = await this.withTimeout(
      zip.generateAsync({
        type: "blob",
        compression: "DEFLATE",
        compressionOptions: { level: 6 },
      }),
      60000,
      "Build ZIP"
    );

    const zipName = `${this.baseName(it.name)}-${this.format()}.zip`;
    const zipUrl = URL.createObjectURL(zipBlob);

    this.patchItem(it.id, {
      outZipBlob: zipBlob,
      outZipUrl: zipUrl,
      outZipName: zipName,
      state: "done",
    });
  }

  private async convertIntoZip(zip: JSZip, id: string) {
    const it = this.items().find((x) => x.id === id);
    if (!it) return;

    this.patchItem(id, {
      state: "processing",
      error: undefined,
      done: 0,
      total: 0,
      progressPct: 5,
    });

    try {
      const { pdfjs } = await this.loadPdfJs();

      const buf = await it.file.arrayBuffer();
      const loadingTask = pdfjs.getDocument({ data: buf });
      const pdf: PdfDoc = await this.withTimeout(
        loadingTask.promise as Promise<PdfDoc>,
        30000,
        "Open PDF"
      );

      const totalPages = pdf.numPages;
      this.patchItem(id, {
        total: totalPages,
        pages: it.pages ?? totalPages,
        progressPct: 5,
      });

      const fmt = this.format();
      const scale = this.clamp(this.scale(), 1, this.isMobile() ? 1.5 : 3);
      const quality = this.clamp(this.jpgQuality(), 0.6, 1);

      for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
        const prePct = Math.max(
          5,
          Math.min(95, Math.round((((pageNum - 1) + 0.15) / totalPages) * 100))
        );

        this.patchItem(id, { progressPct: prePct });
        await this.yieldUI(0);

        const page: PdfPage = await this.withTimeout(
          pdf.getPage(pageNum),
          20000,
          "Load page"
        );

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

        await this.withTimeout(
          page.render({ canvasContext: ctx as any, viewport }).promise,
          30000,
          "Render"
        );

        const blob = await this.canvasToBlobSafe(canvas, fmt, quality);

        const ext = fmt === "png" ? "png" : "jpg";
        const name = `${this.baseName(it.name)}/page-${String(pageNum).padStart(3, "0")}.${ext}`;
        zip.file(name, blob);

        const pct = Math.round((pageNum / totalPages) * 100);
        this.patchItem(id, {
          done: pageNum,
          progressPct: pct,
        });

        this.doneAll.set(this.doneAll() + 1);

        page.cleanup?.();
        canvas.width = 0;
        canvas.height = 0;

        await this.yieldUI(0);
      }

      pdf.cleanup?.();
      await pdf.destroy?.();

      this.patchItem(id, { state: "done", progressPct: 100 });
    } catch (e: any) {
      this.patchItem(id, {
        state: "error",
        error: e?.message || "Conversion failed.",
      });
      throw e;
    }
  }
downloadMobile() {
  const first = this.items()[0];
  if (!first?.outZipUrl) return;

  this.downloadUrl(first.outZipUrl, first.outZipName || "pdf-images.zip");

  window.setTimeout(() => {
    this.processModalOpen.set(false);
    this.processDone.set(false);
  }, 180);
}
downloadProcessedZip() {
  const url = this.processDoneUrl();
  const name = this.processDoneName();
  if (!url) return;

  this.downloadUrl(url, name);

  // close modal after download is triggered
  window.setTimeout(() => {
    this.processModalOpen.set(false);
    this.processDone.set(false);
  }, 180);
}

  closeProcessModal() {
    if (this.busyAll()) return;
    this.processModalOpen.set(false);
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
    a.download = name && name.trim() ? name : "download";
    a.click();
  }

  removeItem(id: string) {
    if (this.busyAll()) return;

    this.revokeItemUrls(id);
    this.items.set(this.items().filter((x) => x.id !== id));

    if (!this.items().length) {
      this.revokePreviewUrl();
      this.firstPreviewUrl.set(null);
    }
  }

  resetAll(clearItems = true) {
    for (const it of this.items()) this.revokeItemUrls(it.id);

    this.revokePreviewUrl();
    this.firstPreviewUrl.set(null);

    this.revokeProcessDoneUrl();
    this.processDoneBlob.set(null);
    this.processDoneUrl.set("");
    this.processDoneName.set("pdf-images.zip");
    this.processModalOpen.set(false);
    this.processDone.set(false);
    this.processStatus.set("Preparing…");
    this.processDoneText.set(
      "Your image ZIP is ready. Click the button below to download it."
    );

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
    const it = this.items().find((x) => x.id === id);
    if (!it) return;

    if (it.outZipUrl) URL.revokeObjectURL(it.outZipUrl);

    this.patchItem(id, {
      outZipUrl: undefined,
      outZipBlob: undefined,
      outZipName: undefined,
    });
  }

  private revokePreviewUrl() {
    if (this.rawFirstPreviewUrl) {
      URL.revokeObjectURL(this.rawFirstPreviewUrl);
      this.rawFirstPreviewUrl = "";
    }
  }

  private revokeProcessDoneUrl() {
    const u = this.processDoneUrl();
    if (u) URL.revokeObjectURL(u);
  }

  private patchItem(id: string, patch: Partial<PdfItem>) {
    this.items.set(this.items().map((x) => (x.id === id ? { ...x, ...patch } : x)));
  }

  trackById = (_: number, it: PdfItem) => it.id;

  private async loadPdfJs(): Promise<{ pdfjs: PdfJsModule }> {
    if (this._pdfjsLoaded) return { pdfjs: this._pdfjsLoaded };

    const mod: any = await import("pdfjs-dist/build/pdf.mjs");
    const pdfjs = mod as PdfJsModule;

    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      "assets/pdfjs/pdf.worker.min.mjs",
      document.baseURI
    ).toString();

    this._pdfjsLoaded = pdfjs;
    return { pdfjs };
  }

  private openProcessModal(status: string, fileName: string, doneText: string) {
    this.processModalOpen.set(true);
    this.processDone.set(false);
    this.processStatus.set(status);
    this.processDoneText.set(doneText);

    this.revokeProcessDoneUrl();
    this.processDoneBlob.set(null);
    this.processDoneUrl.set("");
    this.processDoneName.set(fileName || "pdf-images.zip");
  }

  private async ensureMinModalTime(startedAt: number, minMs = 2000) {
    const elapsed = performance.now() - startedAt;
    if (elapsed < minMs) {
      await this.sleep(minMs - elapsed);
    }
  }

  private handleProcessFailure(message: string) {
    this.processModalOpen.set(false);
    this.processDone.set(false);
    this.processDoneBlob.set(null);
    this.processDoneUrl.set("");
    this.showToast("bad", message);
  }

  private baseName(filename: string) {
    return (filename || "file").replace(/\.pdf$/i, "") || "file";
  }

  private clamp(v: number, a: number, b: number) {
    return Math.max(a, Math.min(b, v));
  }

  private sleep(ms: number) {
    return new Promise<void>((r) => setTimeout(r, ms));
  }

  private async canvasToBlobSafe(
    canvas: HTMLCanvasElement,
    fmt: ImgFormat,
    quality: number
  ) {
    const mime = fmt === "png" ? "image/png" : "image/jpeg";

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((b) => resolve(b), mime, fmt === "jpg" ? quality : undefined);
    });

    if (blob) return blob;

    const dataUrl = canvas.toDataURL(mime, fmt === "jpg" ? quality : (undefined as any));
    const res = await fetch(dataUrl);
    return await res.blob();
  }

  private showToast(kind: ToastKind, msg: string) {
    this.toast.set({ kind, msg });
    window.clearTimeout((this as any)._t);
    (this as any)._t = window.setTimeout(() => this.toast.set(null), 2600);
  }

  private async yieldUI(ms = 0) {
    await new Promise<void>((r) => setTimeout(r, ms));
  }

  private async withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
    let t: any;

    const timeout = new Promise<T>((_, rej) => {
      t = setTimeout(() => rej(new Error(`${label} timed out`)), ms);
    });

    try {
      return await Promise.race([p, timeout]);
    } finally {
      clearTimeout(t);
    }
  }
}