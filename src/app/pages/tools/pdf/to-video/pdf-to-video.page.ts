// FILE: src/app/pages/tools/pdf/to-video/pdf-to-video.page.ts
/// <reference lib="dom" />

import { CommonModule } from "@angular/common";
import { Component, OnDestroy, computed, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterLink } from "@angular/router";
import {
  Output,
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  WebMOutputFormat,
  AudioBufferSource,
  getFirstEncodableVideoCodec,
  getFirstEncodableAudioCodec,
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
  render: (o: { canvasContext: CanvasRenderingContext2D; viewport: any }) => {
    promise: Promise<any>;
  };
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

  resultUrl = signal<string | null>(null);
  resultName = signal("");
  resultSizeLabel = signal("");
  resultExtension = signal("mp4");
  usedFallbackFormat = signal(false);

  private cancelRequested = false;

  private _pdfjs: PdfJsModule | null = null;
  private sharedAudioCtx: AudioContext | null = null;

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

  // Past this many total frames, export gets slow/memory-heavy in a browser tab.
  private static readonly LARGE_EXPORT_FRAME_THRESHOLD = 1800; // ~60s of 30fps video

  estimatedFrameCount = computed(() => Math.round(this.totalDurationSeconds() * this.fps));

  isLargeExport = computed(
    () => this.estimatedFrameCount() > PdfToVideoPage.LARGE_EXPORT_FRAME_THRESHOLD
  );

  private largeExportConfirmedForFrames = signal(0);

  showLargeExportWarning = computed(
    () => this.isLargeExport() && this.largeExportConfirmedForFrames() !== this.estimatedFrameCount()
  );

  confirmLargeExport(): void {
    this.largeExportConfirmedForFrames.set(this.estimatedFrameCount());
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

    this.file.set(file);
    this.fileName.set(file.name);
    this.fileSizeLabel.set(this.formatBytes(file.size));
    this.pageCount.set(0);
    this.pageThumbs.set([]);
    this.isLoadingPdf.set(true);
    this.stageText.set("Reading PDF…");

    try {
      const { pdfjs } = await this.loadPdfJs();
      const buf = await file.arrayBuffer();
      const doc = await pdfjs.getDocument({ data: buf }).promise;
      this.pageCount.set(doc.numPages);

      const first = await doc.getPage(1);
      const v1 = first.getViewport({ scale: 1 });
      this.pageAspect.set(v1.width / v1.height);

      const thumbs: string[] = [];
      const thumbPages = Math.min(doc.numPages, 24);
      for (let i = 1; i <= thumbPages; i++) {
        const page = await doc.getPage(i);
        const viewport = page.getViewport({ scale: 0.35 });
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));
        const ctx = canvas.getContext("2d")!;
        await page.render({ canvasContext: ctx, viewport }).promise;
        thumbs.push(canvas.toDataURL("image/jpeg", 0.72));
      }
      this.pageThumbs.set(thumbs);

      void doc.destroy?.();
    } catch (err) {
      console.error(err);
      this.errorText.set("Could not read this PDF. Try another file.");
      this.file.set(null);
      this.pageCount.set(0);
    } finally {
      this.isLoadingPdf.set(false);
      this.stageText.set("");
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
  }

  async generateVideo(): Promise<void> {
    if (!this.canGenerate()) return;
    if (this.showLargeExportWarning()) return; // UI shows a confirm step instead

    this.isBusy.set(true);
    this.progress.set(0);
    this.errorText.set("");
    this.usedFallbackFormat.set(false);
    this.cancelRequested = false;
    this.revokeResultUrl();
    this.stageText.set("Preparing export…");

    let output: Output<any, BufferTarget> | undefined;

    try {
      const { pdfjs } = await this.loadPdfJs();
      const file = this.file()!;
      const buf = await file.arrayBuffer();
      const doc = await pdfjs.getDocument({ data: buf }).promise;

      const { width, height } = this.outputDimensions();
      const fps = this.fps;
      const secondsPerPage = Math.max(0.5, this.secondsPerPage());

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d")!;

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

      const bitrate = width * height >= 1920 * 1080 ? 6_000_000 : 3_500_000;
      const videoSource = new CanvasSource(canvas, { codec: videoCodec, bitrate });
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

      const totalPages = doc.numPages;
      const frameDuration = 1 / fps;
      const framesPerPage = Math.max(1, Math.round(secondsPerPage * fps));
      let timestamp = 0;
      let frameIndex = 0;

      for (let p = 1; p <= totalPages; p++) {
        if (this.cancelRequested) {
          await output.cancel().catch(() => undefined);
          this.isBusy.set(false);
          this.stageText.set("");
          this.progress.set(0);
          void doc.destroy?.();
          return;
        }

        this.stageText.set(`Rendering page ${p} of ${totalPages}…`);

        const page = await doc.getPage(p);
        const srcScale = this.computeRenderScale(page, width, height);
        const viewport = page.getViewport({ scale: srcScale });

        const pageCanvas = document.createElement("canvas");
        pageCanvas.width = Math.max(1, Math.round(viewport.width));
        pageCanvas.height = Math.max(1, Math.round(viewport.height));
        const pageCtx = pageCanvas.getContext("2d")!;
        await page.render({ canvasContext: pageCtx, viewport }).promise;

        // Draw letterboxed onto the fixed-size export canvas ("contain" fit).
        ctx.fillStyle = "#000000";
        ctx.fillRect(0, 0, width, height);
        const scale = Math.min(width / pageCanvas.width, height / pageCanvas.height);
        const drawW = pageCanvas.width * scale;
        const drawH = pageCanvas.height * scale;
        const dx = (width - drawW) / 2;
        const dy = (height - drawH) / 2;
        ctx.drawImage(pageCanvas, dx, dy, drawW, drawH);

        for (let f = 0; f < framesPerPage; f++) {
          await videoSource.add(timestamp, frameDuration, {
            keyFrame: frameIndex % fps === 0,
          });
          timestamp += frameDuration;
          frameIndex += 1;
        }

        this.progress.set(Math.round((p / totalPages) * (audioSource ? 85 : 95)));
        await this.sleep(0);
      }

      if (audioSource) {
        this.stageText.set("Mixing background audio…");
        const mixed = await this.buildAudioTrack(this.audioFile()!, timestamp);
        if (mixed) {
          await audioSource.add(mixed);
        }
        this.progress.set(95);
      }

      this.stageText.set("Finalizing video…");
      await output.finalize();

      const mimeType = await output.getMimeType().catch(() => (this.usedFallbackFormat() ? "video/webm" : "video/mp4"));
      const blob = new Blob([target.buffer!], { type: mimeType || "video/mp4" });
      const ext = this.usedFallbackFormat() ? "webm" : "mp4";

      this.resultExtension.set(ext);
      this.resultUrl.set(URL.createObjectURL(blob));
      this.resultSizeLabel.set(this.formatBytes(blob.size));
      this.resultName.set(this.buildOutputName(ext));
      this.progress.set(100);
      this.stageText.set("Done");

      void doc.destroy?.();
    } catch (err) {
      console.error(err);
      this.errorText.set(
        "Video export failed in this browser. Try a shorter PDF, a smaller size preset, or a different browser (recent Chrome/Edge work best)."
      );
      if (output) {
        await output.cancel().catch(() => undefined);
      }
    } finally {
      this.isBusy.set(false);
    }
  }

  // ===================== Helpers =====================

  private computeRenderScale(page: PdfPage, targetW: number, targetH: number): number {
    const base = page.getViewport({ scale: 1 });
    const scaleToFit = Math.max(targetW / base.width, targetH / base.height);
    // Render a bit sharper than the output so downscaling stays crisp, capped for memory.
    return Math.min(3, Math.max(1, scaleToFit * 1.15));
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

      const out = ctx.createBuffer(source.numberOfChannels, targetLength, sampleRate);

      for (let ch = 0; ch < source.numberOfChannels; ch++) {
        const srcData = source.getChannelData(ch);
        const outData = out.getChannelData(ch);
        const srcLen = srcData.length;

        for (let i = 0; i < targetLength; i++) {
          // Loop the track if the video is longer than the audio.
          outData[i] = srcData[i % srcLen] * volume;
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
