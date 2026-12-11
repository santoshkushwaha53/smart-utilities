// FILE: src/app/pages/tools/pdf/to-video/pdf-to-video.page.ts
/// <reference lib="dom" />

import { CommonModule } from "@angular/common";
import { Component, OnDestroy, computed, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterLink } from "@angular/router";
import { PDFDocument } from "pdf-lib";
import {
  Output,
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  WebMOutputFormat,
  AudioBufferSource,
  getFirstEncodableVideoCodec,
  getFirstEncodableAudioCodec,
  canEncodeVideo,
} from "mediabunny";

type SizePresetId = "original" | "shorts" | "youtube" | "square" | "instagram";

type SizePreset = {
  id: SizePresetId;
  label: string;
  sub: string;
  width: number;
  height: number;
  emoji: string;
};

type PdfJsModule = {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument: (src: any) => { promise: Promise<PdfDoc> };
};

type PdfDoc = {
  numPages: number;
  getPage: (n: number) => Promise<PdfPage>;
  destroy?: () => Promise<void> | void;
};

type PdfPage = {
  getViewport: (o: { scale: number }) => { width: number; height: number };
  render: (o: {
    canvasContext: CanvasRenderingContext2D;
    viewport: any;
    transform?: [number, number, number, number, number, number];
    annotationMode?: number;
  }) => {
    promise: Promise<any>;
    cancel?: () => void;
  };
  cleanup?: () => boolean;
};

const SIZE_PRESETS: SizePreset[] = [
  {
    id: "original",
    label: "Real Size",
    sub: "Matches your PDF page shape",
    width: 0,
    height: 0,
    emoji: "📄",
  },
  {
    id: "shorts",
    label: "YouTube Shorts",
    sub: "1080 × 1920 · 9:16 vertical",
    width: 1080,
    height: 1920,
    emoji: "📱",
  },
  {
    id: "youtube",
    label: "YouTube Desktop",
    sub: "1920 × 1080 · 16:9 widescreen",
    width: 1920,
    height: 1080,
    emoji: "🖥️",
  },
  {
    id: "square",
    label: "Square",
    sub: "1080 × 1080 · Instagram feed",
    width: 1080,
    height: 1080,
    emoji: "🔳",
  },
];

@Component({
  standalone: true,
  selector: "app-pdf-to-video-page",
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: "./pdf-to-video.page.html",
  styleUrls: ["./pdf-to-video.page.scss"],
})
export class PdfToVideoPage implements OnDestroy {
  presets = SIZE_PRESETS;

  // --- PDF state ---
  file = signal<File | null>(null);
  fileName = signal("");
  fileSizeLabel = signal("");
  pageCount = signal(0);
  pageThumbs = signal<string[]>([]);
  pageAspect = signal(1.4142); // A4 portrait default, updated from first page

  // --- Settings ---
  sizePreset = signal<SizePresetId>("shorts");
  secondsPerPage = signal(3);
  fps = 30;

  // --- Audio ---
  audioFile = signal<File | null>(null);
  audioName = signal("");
  audioVolume = signal(80);
  private decodedAudio: AudioBuffer | null = null;

  // --- Progress / result ---
  isLoadingPdf = signal(false);
  isBusy = signal(false);
  progress = signal(0);
  stageText = signal("");
  errorText = signal("");
  readonly pipelineSteps = [
    "Reading the file",
    "Compressing the PDF",
    "Splitting into pages",
    "Converting pages to images",
    "Making the video",
  ];
  pipelineIndex = signal(-1);

  resultUrl = signal<string | null>(null);
  resultName = signal("");
  resultSizeLabel = signal("");
  resultExtension = signal("mp4");
  usedFallbackFormat = signal(false);

  private cancelRequested = false;

  private _pdfjs: PdfJsModule | null = null;
  private sharedAudioCtx: AudioContext | null = null;
  private activeOutput: Output<any, BufferTarget> | null = null;
  private activeRenderTask: ReturnType<PdfPage["render"]> | null = null;
  private previewGeneration = 0;
  private static readonly MAX_RASTER_EDGE = 960;
  static readonly MAX_PDF_BYTES = 50 * 1024 * 1024;

  hasPdf = computed(() => !!this.file() && this.pageCount() > 0);

  activePreset = computed(
    () => this.presets.find((p) => p.id === this.sizePreset()) ?? this.presets[1]
  );

  outputDimensions = computed(() => {
    const preset = this.activePreset();
    if (preset.id !== "original") {
      return { width: preset.width, height: preset.height };
    }
    const aspect = this.pageAspect() || 1.4142;
    // Portrait page -> portrait video, capped at a sane max resolution.
    if (aspect >= 1) {
      // wider than tall
      return { width: 1920, height: Math.round(1920 / aspect) };
    }
    return { width: Math.round(1920 * aspect), height: 1920 };
  });

  totalDurationSeconds = computed(() => this.pageCount() * this.secondsPerPage());

  totalDurationLabel = computed(() => this.formatSeconds(this.totalDurationSeconds()));

  canGenerate = computed(() => this.hasPdf() && !this.isBusy());

  // Each page costs one PDF render + one encoded frame, regardless of how long
  // it stays on screen. So cost scales with page count, not frames x fps x seconds.
  // Past this many pages, rendering + buffering the whole file in one tab gets slow/memory-heavy.
  private static readonly LARGE_EXPORT_PAGE_THRESHOLD = 300;

  isLargeExport = computed(() => this.pageCount() > PdfToVideoPage.LARGE_EXPORT_PAGE_THRESHOLD);

  private largeExportConfirmedForPages = signal(0);

  showLargeExportWarning = computed(
    () => this.isLargeExport() && this.largeExportConfirmedForPages() !== this.pageCount()
  );

  confirmLargeExport(): void {
    this.largeExportConfirmedForPages.set(this.pageCount());
  }

  // ===================== PDF upload =====================

  async onPdfSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input?.files?.[0];
    this.errorText.set("");
    this.revokeResultUrl();
    if (!file) return;

    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      this.errorText.set("Please choose a valid PDF file.");
      return;
    }
    if (file.size > PdfToVideoPage.MAX_PDF_BYTES) {
      this.errorText.set("This PDF is over the 50 MB limit. Choose a smaller file.");
      return;
    }

    this.file.set(file);
    this.fileName.set(file.name);
    this.fileSizeLabel.set(this.formatBytes(file.size));
    this.pageCount.set(0);
    this.pageThumbs.set([]);
    this.isLoadingPdf.set(true);
    this.stageText.set("Reading PDF…");
    const generation = ++this.previewGeneration;

    let doc: PdfDoc | null = null;

    try {
      const { pdfjs } = await this.loadPdfJs();
      const buf = await file.arrayBuffer();
      doc = await pdfjs.getDocument({
        data: buf,
        disableAutoFetch: true,
        disableStream: true,
        isEvalSupported: false,
      }).promise;
      if (generation !== this.previewGeneration) return;
      this.pageCount.set(doc.numPages);

      const first = await doc.getPage(1);
      const v1 = first.getViewport({ scale: 1 });
      this.pageAspect.set(v1.width / v1.height);

      const thumbs: string[] = [];
      const thumbPages = Math.min(doc.numPages, 4);
      for (let i = 1; i <= thumbPages; i++) {
        if (generation !== this.previewGeneration || this.isBusy()) break;
        const page = await doc.getPage(i);
        const viewport = page.getViewport({ scale: 0.18 });
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));
        const ctx = canvas.getContext("2d")!;
        const renderTask = page.render({ canvasContext: ctx, viewport, annotationMode: 0 });
        this.activeRenderTask = renderTask;
        try {
          await renderTask.promise;
        } finally {
          if (this.activeRenderTask === renderTask) this.activeRenderTask = null;
          page.cleanup?.();
        }
        if (generation !== this.previewGeneration) break;
        thumbs.push(canvas.toDataURL("image/jpeg", 0.6));
        this.pageThumbs.set([...thumbs]);
      }
    } catch (err) {
      console.error(err);
      this.errorText.set("Could not read this PDF. Try another file.");
      this.file.set(null);
      this.pageCount.set(0);
    } finally {
      await this.destroyPdf(doc);
      if (generation === this.previewGeneration) {
        this.isLoadingPdf.set(false);
        if (!this.isBusy()) this.stageText.set("");
      }
    }
  }

  removePdf(): void {
    this.file.set(null);
    this.fileName.set("");
    this.pageCount.set(0);
    this.pageThumbs.set([]);
    this.revokeResultUrl();
  }

  // ===================== Audio upload =====================

  async onAudioSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input?.files?.[0];
    this.errorText.set("");
    if (!file) return;

    if (!file.type.startsWith("audio/")) {
      this.errorText.set("Please choose a valid audio file.");
      return;
    }

    this.audioFile.set(file);
    this.audioName.set(file.name);
    this.decodedAudio = null; // re-decode lazily at export time
  }

  removeAudio(): void {
    this.audioFile.set(null);
    this.audioName.set("");
    this.decodedAudio = null;
  }

  // ===================== Export pipeline =====================

  cancelGeneration(): void {
    this.cancelRequested = true;
    this.stageText.set("Cancelling…");
    this.activeRenderTask?.cancel?.();
    if (this.activeOutput) {
      void this.activeOutput.cancel().catch(() => undefined);
    }
  }

  async generateVideo(): Promise<void> {
    if (!this.canGenerate()) return;
    if (this.showLargeExportWarning()) return; // UI shows a confirm step instead

    this.isBusy.set(true);
    this.progress.set(0);
    this.errorText.set("");
    this.usedFallbackFormat.set(false);
    this.cancelRequested = false;
    this.previewGeneration++;
    this.activeRenderTask?.cancel?.();
    this.isLoadingPdf.set(false);
    this.revokeResultUrl();
    this.setPipeline(0, "Reading the file…", 2);

    let output: Output<any, BufferTarget> | undefined;
    let doc: PdfDoc | null = null;

    try {
      const file = this.file()!;
      if (file.size > PdfToVideoPage.MAX_PDF_BYTES) {
        throw new Error("PDF is larger than 50 MB.");
      }
      const raw = await file.arrayBuffer();
      this.setPipeline(0, `Reading the file… ${this.formatBytes(raw.byteLength)}`, 8);
      await this.sleep(0);
      if (this.cancelRequested) return;

      this.setPipeline(1, "Compressing the PDF…", 10);
      const compressed = await this.withMovingProgress(10, 17, this.compressPdf(raw));
      this.setPipeline(
        1,
        `PDF compressed to ${this.formatBytes(compressed.byteLength)}. Continuing…`,
        18
      );
      await this.sleep(0);
      if (this.cancelRequested) return;

      this.setPipeline(2, "Splitting the PDF into pages…", 20);
      const { pdfjs } = await this.loadPdfJs();
      doc = await pdfjs.getDocument({
        data: compressed,
        disableAutoFetch: true,
        disableStream: true,
        isEvalSupported: false,
      }).promise;

      const totalPages = doc.numPages;
      this.setPipeline(2, `Split into ${totalPages} page${totalPages === 1 ? "" : "s"}`, 28);
      await this.sleep(0);

      const { width, height } = this.outputDimensions();
      const secondsPerPage = Math.max(0.5, this.secondsPerPage());

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d")!;
      const bitrate = width * height > 1920 * 1080 ? 4_000_000 : 2_500_000;

      // Prefer a true MP4 (H.264) when this browser's WebCodecs can encode it,
      // otherwise fall back to a WebM container so export never hard-fails.
      let format: Mp4OutputFormat | WebMOutputFormat = new Mp4OutputFormat();
      let videoCodec = await getFirstEncodableVideoCodec(format.getSupportedVideoCodecs(), {
        width,
        height,
      });

      if (!videoCodec) {
        format = new WebMOutputFormat();
        this.usedFallbackFormat.set(true);
        videoCodec =
          (await getFirstEncodableVideoCodec(format.getSupportedVideoCodecs(), {
            width,
            height,
          })) ?? "vp8";
      }

      const target = new BufferTarget();
      output = new Output({ format, target });
      this.activeOutput = output;

      const hardwareAcceleration = (await canEncodeVideo(videoCodec, {
        width,
        height,
        bitrate,
        hardwareAcceleration: "prefer-hardware",
      }))
        ? "prefer-hardware"
        : "no-preference";
      const videoSource = new CanvasSource(canvas, {
        codec: videoCodec,
        bitrate,
        hardwareAcceleration,
      });
      output.addVideoTrack(videoSource);

      const wantsAudio = !!this.audioFile();
      let audioSource: InstanceType<typeof AudioBufferSource> | null = null;

      if (wantsAudio) {
        this.stageText.set("Preparing audio…");
        const audioCodec = await getFirstEncodableAudioCodec(format.getSupportedAudioCodecs());
        if (audioCodec) {
          audioSource = new AudioBufferSource({ codec: audioCodec, bitrate: 128_000 });
          output.addAudioTrack(audioSource);
        }
      }

      await output.start();

      let timestamp = 0;
      let convertedPages = 0;

      for (let p = 1; p <= totalPages; p++) {
        if (this.cancelRequested) {
          await output.cancel().catch(() => undefined);
          return;
        }

        const pageStart = 28 + ((p - 1) / totalPages) * 64;
        this.setPipeline(
          3,
          `Converting page ${p} of ${totalPages} into a compressed image…`,
          Math.round(pageStart)
        );
        const page = await doc.getPage(p);
        const image = await this.pageToCompressedImage(page, width, height);
        page.cleanup?.();
        if (this.cancelRequested) {
          image?.close();
          await output.cancel().catch(() => undefined);
          return;
        }

        this.setPipeline(
          4,
          `Making the video — adding page ${p} of ${totalPages}…`,
          Math.round(pageStart + (32 / totalPages))
        );
        if (image) {
          this.drawContained(ctx, image, width, height);
          image.close();
          convertedPages++;
        } else {
          this.drawSkippedPage(ctx, width, height, p);
        }
        await videoSource.add(timestamp, secondsPerPage, { keyFrame: true });
        timestamp += secondsPerPage;
        this.progress.set(Math.round(28 + (p / totalPages) * 64));
        await this.sleep(0);
      }

      if (!convertedPages) {
        throw new Error("No PDF pages could be converted.");
      }

      if (audioSource) {
        this.setPipeline(4, "Adding background audio to the video…", 94);
        const mixed = await this.buildAudioTrack(this.audioFile()!, timestamp);
        if (this.cancelRequested) {
          await output.cancel().catch(() => undefined);
          return;
        }
        if (mixed) {
          await audioSource.add(mixed);
        }
        this.progress.set(95);
      }

      this.setPipeline(4, "Finalizing the video…", 97);
      await output.finalize();

      const mimeType = await output.getMimeType().catch(() => (this.usedFallbackFormat() ? "video/webm" : "video/mp4"));
      const blob = new Blob([target.buffer!], { type: mimeType || "video/mp4" });
      const ext = this.usedFallbackFormat() ? "webm" : "mp4";

      this.resultExtension.set(ext);
      this.resultUrl.set(URL.createObjectURL(blob));
      this.resultSizeLabel.set(this.formatBytes(blob.size));
      this.resultName.set(this.buildOutputName(ext));
      this.progress.set(100);
      this.pipelineIndex.set(this.pipelineSteps.length);
      this.stageText.set("Done — your video is ready");
    } catch (err) {
      console.error(err);
      if (this.cancelRequested) {
        this.progress.set(0);
        this.pipelineIndex.set(-1);
        this.stageText.set("");
      } else {
        this.errorText.set(
          "Video export failed in this browser. Try a shorter PDF, a smaller size preset, or a different browser (recent Chrome/Edge work best)."
        );
      }
      if (output && output === this.activeOutput) {
        await output.cancel().catch(() => undefined);
      }
    } finally {
      this.activeRenderTask = null;
      this.activeOutput = null;
      await this.destroyPdf(doc);
      this.isBusy.set(false);
    }
  }

  // ===================== Helpers =====================

  private setPipeline(index: number, text: string, percent: number): void {
    this.pipelineIndex.set(index);
    this.stageText.set(text);
    this.progress.set(Math.max(this.progress(), Math.min(100, percent)));
  }

  private async withMovingProgress<T>(from: number, to: number, work: Promise<T>): Promise<T> {
    let current = from;
    const timer = setInterval(() => {
      current = Math.min(to - 1, current + 1);
      this.progress.set(current);
    }, 350);
    try {
      return await work;
    } finally {
      clearInterval(timer);
    }
  }

  private async compressPdf(data: ArrayBuffer): Promise<Uint8Array> {
    try {
      const source = await PDFDocument.load(data, {
        ignoreEncryption: true,
        updateMetadata: false,
      });
      const saved = await source.save({ useObjectStreams: true, addDefaultPage: false });
      return saved.byteLength > 0 && saved.byteLength < data.byteLength ? saved : new Uint8Array(data);
    } catch (err) {
      console.warn("PDF compression could not shrink this file; continuing.", err);
      return new Uint8Array(data);
    }
  }

  private async pageToCompressedImage(
    page: PdfPage,
    targetW: number,
    targetH: number
  ): Promise<ImageBitmap | null> {
    const baseScale = this.computeRenderScale(page, targetW, targetH);
    const scales = [baseScale, Math.max(0.35, baseScale * 0.55)];

    for (let attempt = 0; attempt < scales.length; attempt++) {
      if (this.cancelRequested) throw new Error("Export cancelled.");
      const viewport = page.getViewport({ scale: scales[attempt] });
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const pageCtx = canvas.getContext("2d", { alpha: false });
      if (!pageCtx) continue;

      const renderTask = page.render({ canvasContext: pageCtx, viewport, annotationMode: 0 });
      this.activeRenderTask = renderTask;
      let timeout: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([
          renderTask.promise,
          new Promise<never>((_, reject) => {
            timeout = setTimeout(() => {
              renderTask.cancel?.();
              reject(new Error("PDF page render timed out."));
            }, attempt === 0 ? 4000 : 5000);
          }),
        ]);
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, "image/jpeg", 0.62)
        );
        return blob ? await createImageBitmap(blob) : null;
      } catch (err) {
        renderTask.cancel?.();
        page.cleanup?.();
        if (this.cancelRequested) throw err;
      } finally {
        canvas.width = 1;
        canvas.height = 1;
        if (timeout) clearTimeout(timeout);
        if (this.activeRenderTask === renderTask) this.activeRenderTask = null;
      }
    }
    return null;
  }

  private drawContained(
    ctx: CanvasRenderingContext2D,
    image: CanvasImageSource,
    targetW: number,
    targetH: number
  ): void {
    const source = image as { width?: number; height?: number };
    const sourceW = source.width || targetW;
    const sourceH = source.height || targetH;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, targetW, targetH);
    const scale = Math.min(targetW / sourceW, targetH / sourceH);
    const drawW = sourceW * scale;
    const drawH = sourceH * scale;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(image, (targetW - drawW) / 2, (targetH - drawH) / 2, drawW, drawH);
  }

  private drawSkippedPage(
    ctx: CanvasRenderingContext2D,
    targetW: number,
    targetH: number,
    pageNumber: number
  ): void {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#111827";
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 42px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`Page ${pageNumber} skipped`, targetW / 2, targetH / 2);
    ctx.font = "24px sans-serif";
    ctx.fillText("Continuing with the next page", targetW / 2, targetH / 2 + 48);
  }

  private computeRenderScale(page: PdfPage, targetW: number, targetH: number): number {
    const base = page.getViewport({ scale: 1 });
    const contain = Math.min(targetW / base.width, targetH / base.height);
    const longest = Math.max(base.width, base.height);
    const capped = PdfToVideoPage.MAX_RASTER_EDGE / longest;
    return Math.max(0.35, Math.min(contain, capped));
  }

  private async renderPdfPage(
    page: PdfPage,
    ctx: CanvasRenderingContext2D,
    targetW: number,
    targetH: number,
    scale: number,
    pageNumber: number,
    totalPages: number
  ): Promise<void> {
    const scales = [scale, Math.max(0.35, scale * 0.55)];

    for (let attempt = 0; attempt < scales.length; attempt++) {
      if (this.cancelRequested) {
        throw new Error("Export cancelled.");
      }

      if (attempt > 0) {
        this.stageText.set(
          `Simplifying page ${pageNumber} of ${totalPages} to keep export moving…`
        );
      }

      const viewport = page.getViewport({ scale: scales[attempt] });
      const pageCanvas = document.createElement("canvas");
      pageCanvas.width = Math.max(1, Math.round(viewport.width));
      pageCanvas.height = Math.max(1, Math.round(viewport.height));
      const pageCtx = pageCanvas.getContext("2d", { alpha: false });
      if (!pageCtx) throw new Error("Could not render this PDF page.");

      const renderTask = page.render({
        canvasContext: pageCtx,
        viewport,
        annotationMode: 0,
      });
      this.activeRenderTask = renderTask;
      let timeout: ReturnType<typeof setTimeout> | undefined;

      try {
        await Promise.race([
          renderTask.promise,
          new Promise<never>((_, reject) => {
            timeout = setTimeout(() => {
              renderTask.cancel?.();
              reject(new Error("PDF page render timed out."));
            }, attempt === 0 ? 4000 : 5000);
          }),
        ]);

        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = "#000000";
        ctx.fillRect(0, 0, targetW, targetH);
        const drawScale = Math.min(targetW / pageCanvas.width, targetH / pageCanvas.height);
        const drawW = pageCanvas.width * drawScale;
        const drawH = pageCanvas.height * drawScale;
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(pageCanvas, (targetW - drawW) / 2, (targetH - drawH) / 2, drawW, drawH);
        return;
      } catch (err) {
        renderTask.cancel?.();
        page.cleanup?.();
        if (this.cancelRequested || attempt === scales.length - 1) throw err;
        await this.sleep(0);
      } finally {
        pageCanvas.width = 1;
        pageCanvas.height = 1;
        if (timeout) clearTimeout(timeout);
        if (this.activeRenderTask === renderTask) {
          this.activeRenderTask = null;
        }
      }
    }
  }

  private async destroyPdf(doc: PdfDoc | null): Promise<void> {
    if (!doc?.destroy) return;
    await Promise.resolve(doc.destroy()).catch(() => undefined);
  }

  private async ensureAudioContext(): Promise<AudioContext> {
    if (!this.sharedAudioCtx) {
      this.sharedAudioCtx = new AudioContext();
    }
    if (this.sharedAudioCtx.state === "suspended") {
      await this.sharedAudioCtx.resume().catch(() => undefined);
    }
    return this.sharedAudioCtx;
  }

  private async buildAudioTrack(file: File, targetSeconds: number): Promise<AudioBuffer | null> {
    try {
      if (!this.decodedAudio) {
        const ctx = await this.ensureAudioContext();
        const arrayBuf = await file.arrayBuffer();
        this.decodedAudio = await ctx.decodeAudioData(arrayBuf);
      }

      const source = this.decodedAudio;
      const ctx = await this.ensureAudioContext();
      const sampleRate = source.sampleRate;
      const targetLength = Math.max(1, Math.round(targetSeconds * sampleRate));
      const volume = Math.max(0, Math.min(1, this.audioVolume() / 100));
      const channelCount = Math.min(2, source.numberOfChannels);

      const out = ctx.createBuffer(channelCount, targetLength, sampleRate);

      for (let ch = 0; ch < channelCount; ch++) {
        const srcData = source.getChannelData(ch);
        const outData = out.getChannelData(ch);
        const srcLen = srcData.length;
        const loopData = volume === 1 ? srcData : Float32Array.from(srcData, (sample) => sample * volume);

        for (let offset = 0; offset < targetLength; offset += srcLen) {
          const length = Math.min(srcLen, targetLength - offset);
          outData.set(loopData.subarray(0, length), offset);
          if (offset > 0 && offset % (srcLen * 100) === 0) {
            await this.sleep(0);
          }
        }

        // Short fade-out over the last 0.6s so a loop point never clicks.
        const fadeSamples = Math.min(targetLength, Math.round(0.6 * sampleRate));
        for (let i = 0; i < fadeSamples; i++) {
          const idx = targetLength - fadeSamples + i;
          outData[idx] *= i / fadeSamples;
        }
      }

      return out;
    } catch (err) {
      console.error("Audio mix failed, continuing without audio", err);
      return null;
    }
  }

  private buildOutputName(ext: string): string {
    const base = (this.fileName() || "document").replace(/\.pdf$/i, "");
    return `${base}-video-${Date.now()}.${ext}`;
  }

  private async loadPdfJs(): Promise<{ pdfjs: PdfJsModule }> {
    if (this._pdfjs) return { pdfjs: this._pdfjs };
    const mod: any = await import("pdfjs-dist/build/pdf.mjs");
    const pdfjs = mod as PdfJsModule;
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      "assets/pdfjs/pdf.worker.min.mjs",
      document.baseURI
    ).toString();
    this._pdfjs = pdfjs;
    return { pdfjs };
  }

  formatBytes(bytes: number): string {
    if (!bytes) return "0 KB";
    const mb = bytes / (1024 * 1024);
    if (mb >= 1) return `${mb.toFixed(mb < 10 ? 2 : 1)} MB`;
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  formatSeconds(totalSeconds: number): string {
    const total = Math.max(0, Math.round(totalSeconds));
    const min = Math.floor(total / 60);
    const sec = total % 60;
    return min > 0 ? `${min}m ${sec.toString().padStart(2, "0")}s` : `${sec}s`;
  }

  private revokeResultUrl(): void {
    const url = this.resultUrl();
    if (url) URL.revokeObjectURL(url);
    this.resultUrl.set(null);
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  resetAll(): void {
    this.removePdf();
    this.removeAudio();
    this.sizePreset.set("shorts");
    this.secondsPerPage.set(3);
    this.audioVolume.set(80);
    this.errorText.set("");
  }

  ngOnDestroy(): void {
    this.revokeResultUrl();
    if (this.sharedAudioCtx) {
      this.sharedAudioCtx.close().catch(() => undefined);
    }
  }
}
