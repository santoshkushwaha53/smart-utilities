// src/app/pages/video-trim-split/video-trim-split.page.ts
import { CommonModule } from "@angular/common";
import { Component, ElementRef, OnDestroy, ViewChild } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterModule } from "@angular/router";
import { FFmpeg } from "@ffmpeg/ffmpeg";
import { fetchFile, toBlobURL } from "@ffmpeg/util";

type Mode = "trim" | "splitParts" | "splitEvery";
type StatusType = "ok" | "warn" | "bad" | "info";

type OutputItem = {
  name: string;
  url: string;
  blob: Blob;
  size: number;
  duration: number;
};

type CoreProbe = {
  needsWorker: boolean;
};

@Component({
  standalone: true,
  selector: "app-video-trim-split-page",
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: "./video-trim-split.page.html",
  styleUrls: ["./video-trim-split.page.scss"],
})
export class VideoTrimSplitPage implements OnDestroy {
  @ViewChild("fileInput") fileInput?: ElementRef<HTMLInputElement>;
  @ViewChild("player") playerRef?: ElementRef<HTMLVideoElement>;
private readonly ffmpegVariant: "st" | "mt" = "st";
  mode: Mode = "trim";

  selectedFile: File | null = null;
  inputObjectUrl = "";
  isDragOver = false;

  videoDuration = 0;
  videoWidth = 0;
  videoHeight = 0;

  trimStart = 0;
  trimEnd = 0;

  splitParts = 3;
  splitEverySeconds = 30;

  outputs: OutputItem[] = [];

  processing = false;
  progress = 0;
  processingText = "";

  statusMessage = "";
  statusType: StatusType = "info";

  private ffmpeg: FFmpeg | null = null;
  private ffmpegLoaded = false;
  private ffmpegLoading = false;
  private ffmpegEventsBound = false;

  private totalJobs = 1;
  private currentJobIndex = 0;

  // Blob URLs used by ffmpeg.load() (keep until destroy; revoking too early can break workers)
  private coreBlobUrl: string | null = null;
  private wasmBlobUrl: string | null = null;
  private workerBlobUrl: string | null = null;

  // Put files here: src/assets/ffmpeg/ffmpeg-core.js + ffmpeg-core.wasm (+ ffmpeg-core.worker.js if MT)
  private readonly FFMPEG_ASSET_DIR = "assets/ffmpeg";

  get hasFile(): boolean {
    return !!this.selectedFile;
  }

  get canTrim(): boolean {
    const start = this.toNum(this.trimStart);
    const end = this.toNum(this.trimEnd);
    return !!this.selectedFile && this.videoDuration > 0 && end > start;
  }

  get expectedSegments(): number {
    if (!this.videoDuration) return 0;

    if (this.mode === "splitParts") {
      return Math.max(2, Math.floor(this.toNum(this.splitParts)));
    }

    const every = Math.max(1, Math.floor(this.toNum(this.splitEverySeconds)));
    return Math.max(1, Math.ceil(this.videoDuration / every));
  }

  openPicker(): void {
    this.fileInput?.nativeElement.click();
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    if (file) this.loadFile(file);
    input.value = "";
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.isDragOver = true;
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.isDragOver = false;
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.isDragOver = false;
    const file = event.dataTransfer?.files?.[0] ?? null;
    if (file) this.loadFile(file);
  }

  loadFile(file: File): void {
    if (!file.type.startsWith("video/")) {
      this.showStatus("Please choose a valid video file.", "warn");
      return;
    }

    this.resetOutputsOnly();

    if (this.inputObjectUrl) {
      URL.revokeObjectURL(this.inputObjectUrl);
    }

    this.selectedFile = file;
    this.inputObjectUrl = URL.createObjectURL(file);

    this.videoDuration = 0;
    this.videoWidth = 0;
    this.videoHeight = 0;
    this.trimStart = 0;
    this.trimEnd = 0;

    this.showStatus("Video loaded. Choose Trim or Split.", "ok");
  }

  onPreviewLoaded(event: Event): void {
    const video = event.target as HTMLVideoElement;
    this.videoDuration = Number.isFinite(video.duration) ? video.duration : 0;
    this.videoWidth = video.videoWidth || 0;
    this.videoHeight = video.videoHeight || 0;
    this.trimStart = 0;
    this.trimEnd = this.videoDuration || 0;
  }

  setMode(mode: Mode): void {
    this.mode = mode;
  }

  clampTrim(): void {
    if (!this.videoDuration) return;

    this.trimStart = this.toNum(this.trimStart);
    this.trimEnd = this.toNum(this.trimEnd);

    this.trimStart = Math.max(0, Math.min(this.trimStart, this.videoDuration));
    this.trimEnd = Math.max(0, Math.min(this.trimEnd, this.videoDuration));

    if (this.trimEnd <= this.trimStart) {
      this.trimEnd = Math.min(this.videoDuration, this.trimStart + 0.5);
    }
  }

  setTrimFromCurrent(kind: "start" | "end"): void {
    const player = this.playerRef?.nativeElement;
    if (!player || !this.videoDuration) return;

    const t = Math.max(0, Math.min(player.currentTime || 0, this.videoDuration));

    if (kind === "start") this.trimStart = t;
    else this.trimEnd = t;

    this.clampTrim();
  }

  jumpTo(seconds: number): void {
    const player = this.playerRef?.nativeElement;
    if (!player || !this.videoDuration) return;
    player.currentTime = Math.max(0, Math.min(this.toNum(seconds), this.videoDuration));
    player.play().catch(() => {});
  }

  async process(): Promise<void> {
    if (!this.selectedFile) {
      this.showStatus("Please upload a video first.", "warn");
      return;
    }

    const ok = await this.ensureFfmpeg();
    if (!ok) return;

    if (this.mode === "trim") await this.runTrim();
    else await this.runSplit();
  }

  private showStatus(message: string, type: StatusType = "info"): void {
    this.statusMessage = message;
    this.statusType = type;
  }

  private toNum(value: unknown): number {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }

  private baseFileName(name: string): string {
    const dot = name.lastIndexOf(".");
    return dot > 0 ? name.slice(0, dot) : name;
  }

  private safeFileName(name: string): string {
    return name.replace(/[^\w.-]+/g, "_");
  }

  private isIsolated(): boolean {
    return (globalThis as any).crossOriginIsolated === true;
  }

  private assetUrl(fileName: string): string {
    // base-href safe (works when app is deployed under a sub-path)
    return new URL(`${this.FFMPEG_ASSET_DIR}/${fileName}`, document.baseURI).toString();
  }

  private async fetchWithTimeout(url: string, timeoutMs = 15000): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      return await fetch(url, {
        method: "GET",
        cache: "no-store",
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  private looksLikeHtml(text: string): boolean {
    const t = (text || "").trim().slice(0, 200).toLowerCase();
    return t.startsWith("<!doctype") || t.startsWith("<html") || t.includes("<head");
  }

  private async probeAssets(): Promise<void> {
  const coreJsUrl = this.assetUrl("ffmpeg-core.js");
  const wasmUrl = this.assetUrl("ffmpeg-core.wasm");

  this.processingText = "Checking FFmpeg core.js...";
  const coreRes = await this.fetchWithTimeout(coreJsUrl, 20000);
  if (!coreRes.ok) {
    throw new Error(`Missing FFmpeg asset: ffmpeg-core.js (${coreRes.status})`);
  }

  const coreText = await coreRes.text();
  if (this.looksLikeHtml(coreText)) {
    throw new Error(
      "ffmpeg-core.js is returning HTML. Your server is likely sending index.html instead of the real asset."
    );
  }

  this.processingText = "Checking FFmpeg core.wasm...";
  const wasmRes = await this.fetchWithTimeout(wasmUrl, 20000);
  if (!wasmRes.ok) {
    throw new Error(`Missing FFmpeg asset: ffmpeg-core.wasm (${wasmRes.status})`);
  }

  const wasmBuf = await wasmRes.arrayBuffer();
  const header = new Uint8Array(wasmBuf.slice(0, 4));
  const isWasm =
    header.length === 4 &&
    header[0] === 0x00 &&
    header[1] === 0x61 &&
    header[2] === 0x73 &&
    header[3] === 0x6d;

  if (!isWasm) {
    throw new Error(
      "ffmpeg-core.wasm is not a real WASM file. Your server is likely returning HTML instead."
    );
  }
}

  private revokeCoreBlobUrls(): void {
    if (this.coreBlobUrl) URL.revokeObjectURL(this.coreBlobUrl);
    if (this.wasmBlobUrl) URL.revokeObjectURL(this.wasmBlobUrl);
    if (this.workerBlobUrl) URL.revokeObjectURL(this.workerBlobUrl);
    this.coreBlobUrl = null;
    this.wasmBlobUrl = null;
    this.workerBlobUrl = null;
  }

  private bindFfmpegEvents(): void {
    if (!this.ffmpeg || this.ffmpegEventsBound) return;

    this.ffmpeg.on("log", ({ message }) => {
      const clean = (message || "").trim();
      if (!clean) return;
      this.processingText = clean.length > 120 ? `${clean.slice(0, 120)}...` : clean;
    });

    this.ffmpeg.on("progress", ({ progress }) => {
      const computed = ((this.currentJobIndex + progress) / Math.max(1, this.totalJobs)) * 100;
      this.progress = Math.max(8, Math.min(99, Math.round(computed)));
    });

    this.ffmpegEventsBound = true;
  }

 async ensureFfmpeg(): Promise<boolean> {
  if (this.ffmpegLoaded && this.ffmpeg) return true;

  if (this.ffmpegLoading) {
    this.showStatus("FFmpeg is already loading…", "info");
    return false;
  }

  this.ffmpegLoading = true;
  this.processing = true;
  this.progress = 5;
  this.processingText = "Loading FFmpeg engine...";

  try {
    await this.probeAssets();

    this.ffmpeg = new FFmpeg();
    this.ffmpegEventsBound = false;
    this.bindFfmpegEvents();

    this.revokeCoreBlobUrls();

    const cacheBust = `v=${Date.now()}`;
    const coreJsUrl = `${this.assetUrl("ffmpeg-core.js")}?${cacheBust}`;
    const wasmUrl = `${this.assetUrl("ffmpeg-core.wasm")}?${cacheBust}`;

    this.processingText = "Preparing FFmpeg core...";
    this.coreBlobUrl = await toBlobURL(coreJsUrl, "text/javascript");
    this.wasmBlobUrl = await toBlobURL(wasmUrl, "application/wasm");

    this.processingText = "Booting FFmpeg...";
    this.progress = 8;

    await Promise.race([
      this.ffmpeg.load({
        coreURL: this.coreBlobUrl,
        wasmURL: this.wasmBlobUrl,
      }),
      new Promise<void>((_, reject) =>
        setTimeout(() => reject(new Error("FFmpeg load timeout after 45 seconds")), 45000)
      ),
    ]);

    this.ffmpegLoaded = true;
    this.progress = 100;
    this.processingText = "FFmpeg ready";
    this.showStatus("FFmpeg loaded successfully.", "ok");
    return true;
  } catch (error) {
    console.error("FFmpeg load failed:", error);

    try {
      (this.ffmpeg as any)?.terminate?.();
    } catch {}

    this.ffmpeg = null;
    this.ffmpegLoaded = false;
    this.revokeCoreBlobUrls();

    this.progress = 0;
    this.processingText = "FFmpeg load failed";
    this.showStatus(String((error as Error)?.message || error), "bad");
    return false;
  } finally {
    this.ffmpegLoading = false;
    this.processing = false;
  }
}

  async runTrim(): Promise<void> {
    if (!this.selectedFile || !this.ffmpeg) return;

    this.clampTrim();

    if (!this.canTrim) {
      this.showStatus("Please choose a valid trim range.", "warn");
      return;
    }

    this.resetOutputsOnly();

    const start = this.toNum(this.trimStart);
    const end = this.toNum(this.trimEnd);
    const duration = Math.max(0.1, end - start);

    const inputName = this.safeFileName(this.selectedFile.name);
    const outputName = this.safeFileName(
      `${this.baseFileName(this.selectedFile.name)}-trimmed.mp4`
    );

    this.processing = true;
    this.progress = 4;
    this.processingText = "Preparing trim...";
    this.totalJobs = 1;
    this.currentJobIndex = 0;

    try {
      await this.ffmpeg.writeFile(inputName, await fetchFile(this.selectedFile));

      await this.ffmpeg.exec([
        "-y",
        "-ss",
        start.toFixed(2),
        "-i",
        inputName,
        "-t",
        duration.toFixed(2),
        "-c",
        "copy",
        "-movflags",
        "+faststart",
        outputName,
      ]);

      const data = await this.ffmpeg.readFile(outputName);
      const bytes = data as Uint8Array;
      const blob = new Blob([bytes], { type: "video/mp4" });
      const url = URL.createObjectURL(blob);

      this.outputs = [
        {
          name: outputName,
          url,
          blob,
          size: blob.size,
          duration,
        },
      ];

      this.progress = 100;
      this.processingText = "Trim completed.";
      this.showStatus("Video trimmed successfully.", "ok");
    } catch (error) {
      console.error(error);
      this.showStatus(
        "Trim failed. If the cut must be frame-accurate, re-encode instead of -c copy (MP4 works best).",
        "bad"
      );
    } finally {
      await this.safeDelete(inputName);
      await this.safeDelete(outputName);
      this.processing = false;
    }
  }

  async runSplit(): Promise<void> {
    if (!this.selectedFile || !this.videoDuration || !this.ffmpeg) return;

    const segments: Array<{ start: number; duration: number; name: string }> = [];
    const base = this.safeFileName(this.baseFileName(this.selectedFile.name));

    if (this.mode === "splitParts") {
      const parts = Math.max(2, Math.floor(this.toNum(this.splitParts)));
      const each = this.videoDuration / parts;

      for (let i = 0; i < parts; i++) {
        const start = i * each;
        const duration = i === parts - 1 ? this.videoDuration - start : each;

        segments.push({
          start,
          duration,
          name: `${base}-part-${String(i + 1).padStart(2, "0")}.mp4`,
        });
      }
    } else {
      const every = Math.max(1, Math.floor(this.toNum(this.splitEverySeconds)));
      const count = Math.ceil(this.videoDuration / every);

      for (let i = 0; i < count; i++) {
        const start = i * every;
        const duration = Math.min(every, this.videoDuration - start);

        segments.push({
          start,
          duration,
          name: `${base}-chunk-${String(i + 1).padStart(2, "0")}.mp4`,
        });
      }
    }

    this.resetOutputsOnly();

    const inputName = this.safeFileName(this.selectedFile.name);

    this.processing = true;
    this.progress = 2;
    this.processingText = "Preparing split...";
    this.totalJobs = segments.length;
    this.currentJobIndex = 0;

    try {
      await this.ffmpeg.writeFile(inputName, await fetchFile(this.selectedFile));

      for (let i = 0; i < segments.length; i++) {
        const segment = segments[i];
        this.currentJobIndex = i;
        this.processingText = `Creating ${i + 1} of ${segments.length}...`;

        await this.ffmpeg.exec([
          "-y",
          "-ss",
          segment.start.toFixed(2),
          "-i",
          inputName,
          "-t",
          segment.duration.toFixed(2),
          "-c",
          "copy",
          "-movflags",
          "+faststart",
          segment.name,
        ]);

        const data = await this.ffmpeg.readFile(segment.name);
        const bytes = data as Uint8Array;
        const blob = new Blob([bytes], { type: "video/mp4" });
        const url = URL.createObjectURL(blob);

        this.outputs.push({
          name: segment.name,
          url,
          blob,
          size: blob.size,
          duration: segment.duration,
        });

        await this.safeDelete(segment.name);
      }

      this.progress = 100;
      this.processingText = "Split completed.";
      this.showStatus(`Created ${segments.length} video file(s).`, "ok");
    } catch (error) {
      console.error(error);
      this.showStatus(
        "Split failed. If some parts start on black frames, re-encode instead of -c copy (MP4 works best).",
        "bad"
      );
    } finally {
      await this.safeDelete(inputName);
      this.processing = false;
    }
  }

  private async safeDelete(name: string): Promise<void> {
    if (!this.ffmpeg) return;
    try {
      await this.ffmpeg.deleteFile(name);
    } catch {
      // ignore
    }
  }

  downloadOutput(item: OutputItem): void {
    this.triggerDownload(item.url, item.name);
  }

  async downloadAll(): Promise<void> {
    if (!this.outputs.length) return;

    if (this.outputs.length === 1) {
      this.downloadOutput(this.outputs[0]);
      return;
    }

    try {
      const { default: JSZip } = await import("jszip");
      const zip = new JSZip();

      for (const item of this.outputs) zip.file(item.name, item.blob);

      const zipBlob = await zip.generateAsync({ type: "blob" });
      const url = URL.createObjectURL(zipBlob);

      this.triggerDownload(
        url,
        `${this.safeFileName(this.baseFileName(this.selectedFile?.name || "video"))}-outputs.zip`
      );

      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (error) {
      console.error(error);
      this.showStatus("ZIP creation failed. Download files one by one.", "warn");
    }
  }

  triggerDownload(url: string, name: string): void {
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  resetAll(): void {
    this.resetOutputsOnly();

    if (this.inputObjectUrl) {
      URL.revokeObjectURL(this.inputObjectUrl);
      this.inputObjectUrl = "";
    }

    this.selectedFile = null;
    this.videoDuration = 0;
    this.videoWidth = 0;
    this.videoHeight = 0;
    this.trimStart = 0;
    this.trimEnd = 0;

    this.showStatus("Video reset.", "info");
  }

  resetOutputsOnly(): void {
    for (const item of this.outputs) URL.revokeObjectURL(item.url);
    this.outputs = [];
  }

  formatTime(seconds: number): string {
    if (!Number.isFinite(seconds) || seconds < 0) return "00:00";

    const total = Math.floor(seconds);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;

    if (h > 0) {
      return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(
        2,
        "0"
      )}`;
    }

    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  formatBytes(bytes: number): string {
    if (!bytes) return "0 B";

    const units = ["B", "KB", "MB", "GB"];
    let value = bytes;
    let unit = 0;

    while (value >= 1024 && unit < units.length - 1) {
      value /= 1024;
      unit++;
    }

    const digits = value >= 10 || unit === 0 ? 0 : 1;
    return `${value.toFixed(digits)} ${units[unit]}`;
  }

  ngOnDestroy(): void {
    if (this.inputObjectUrl) URL.revokeObjectURL(this.inputObjectUrl);
    this.resetOutputsOnly();

    try {
      (this.ffmpeg as any)?.terminate?.();
    } catch {
      // ignore
    }

    this.ffmpeg = null;
    this.ffmpegLoaded = false;
    this.revokeCoreBlobUrls();
  }
}