import { CommonModule } from '@angular/common';
import {
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';

@Component({
  selector: 'app-gif-maker-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './gif-maker.page.html',
  styleUrls: ['./gif-maker.page.scss'],
})
export class GifMakerPage implements OnDestroy {
  @ViewChild('videoEl') videoEl?: ElementRef<HTMLVideoElement>;

  videoUrl: string | null = null;
  resultUrl: string | null = null;

  metadataReady = false;

  fileName = '';
  fileSizeLabel = '';
  resultSizeLabel = '';

  duration = 0;
  currentPreviewTime = 0;
  videoWidth = 0;
  videoHeight = 0;

  trimStart = 0;
  trimEnd = 0;

  fps = 12;
  quality = 82;
  outputWidth = 480;
  loopCount = 0;

  isBusy = false;
  progress = 0;
  stageText = 'Ready';
  errorText = '';
  warningText = '';
  isSelectionPreviewing = false;

  showExportModal = false;
  exportReady = false;
  exportFailed = false;
  autoDownloadTried = false;

  async onVideoSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input?.files?.[0];

    this.errorText = '';
    this.warningText = '';
    this.revokeResultUrl();

    if (!file) return;

    if (!file.type.startsWith('video/')) {
      this.errorText = 'Please choose a valid video file.';
      return;
    }

    this.revokeVideoUrl();

    this.metadataReady = false;
    this.fileName = file.name;
    this.fileSizeLabel = this.formatBytes(file.size);
    this.videoUrl = URL.createObjectURL(file);

    this.fps = 12;
    this.quality = 82;
    this.outputWidth = 480;
    this.loopCount = 0;
    this.trimStart = 0;
    this.trimEnd = 0;

    if (file.size > 250 * 1024 * 1024) {
      this.warningText =
        'Large videos can slow browser GIF export. For best results, keep clips short and trimmed.';
    }

    this.progress = 0;
    this.stageText = 'Video loaded';
  }

  onLoadedMetadata(): void {
    const video = this.videoEl?.nativeElement;
    if (!video) return;

    this.duration = Number.isFinite(video.duration) ? video.duration : 0;
    this.videoWidth = video.videoWidth || 0;
    this.videoHeight = video.videoHeight || 0;
    this.currentPreviewTime = 0;

    if (this.duration <= 0.2) {
      this.metadataReady = false;
      this.errorText = 'This video is too short to convert into a GIF.';
      return;
    }

    this.applyDefaultSettings();
    this.metadataReady = true;
    this.stageText = 'Ready to create GIF';
  }

  private applyDefaultSettings(): void {
    const defaultClipSeconds = 5;

    this.trimStart = 0;
    this.trimEnd = Math.min(this.duration, defaultClipSeconds);

    if (this.trimEnd <= 0.2) {
      this.trimEnd = this.duration;
    }

    if (this.videoWidth > 0) {
      if (this.videoWidth <= 360) this.outputWidth = 320;
      else if (this.videoWidth <= 640) this.outputWidth = 480;
      else this.outputWidth = 640;
    } else {
      this.outputWidth = 480;
    }

    this.fps = this.duration <= 3 ? 14 : 12;
    this.quality = 82;
    this.loopCount = 0;

    this.clampTrim();
  }

  onPreviewTimeUpdate(): void {
    const video = this.videoEl?.nativeElement;
    if (!video) return;

    this.currentPreviewTime = video.currentTime || 0;

    if (this.isSelectionPreviewing && video.currentTime >= this.trimEnd) {
      video.pause();
      video.currentTime = this.trimStart;
      this.isSelectionPreviewing = false;
    }
  }

  clampTrim(): void {
    if (this.duration <= 0) return;

    this.trimStart = this.clamp(this.trimStart, 0, this.duration);
    this.trimEnd = this.clamp(this.trimEnd, 0, this.duration);

    if (this.trimEnd < this.trimStart) {
      const temp = this.trimStart;
      this.trimStart = this.trimEnd;
      this.trimEnd = temp;
    }

    if (this.trimDuration < 0.2) {
      this.trimEnd = this.clamp(this.trimStart + 0.2, 0, this.duration);
    }

    if (this.trimEnd > this.duration) {
      this.trimEnd = this.duration;
    }

    if (this.trimStart >= this.trimEnd) {
      this.trimStart = Math.max(0, this.trimEnd - 0.2);
    }
  }

  setStartFromCurrent(): void {
    this.trimStart = this.currentPreviewTime;
    this.clampTrim();
  }

  setEndFromCurrent(): void {
    this.trimEnd = this.currentPreviewTime;
    this.clampTrim();
  }

  applyQuickTrim(seconds: number): void {
    this.trimStart = Math.max(0, this.currentPreviewTime);
    this.trimEnd = Math.min(this.duration, this.trimStart + seconds);
    this.clampTrim();
  }

  async previewSelection(): Promise<void> {
    const video = this.videoEl?.nativeElement;
    if (!video) return;

    this.isSelectionPreviewing = true;
    video.pause();
    video.currentTime = this.trimStart;
    await this.waitForSeek(video, this.trimStart);
    await video.play().catch(() => null);
  }

  pausePreview(): void {
    const video = this.videoEl?.nativeElement;
    if (!video) return;
    this.isSelectionPreviewing = false;
    video.pause();
  }

  async createGif(): Promise<void> {
    if (this.isBusy) return;

    this.errorText = '';
    this.warningText = '';
    this.revokeResultUrl();

    const video = this.videoEl?.nativeElement;
    if (!video || !this.videoUrl) {
      this.errorText = 'Please upload a video first.';
      return;
    }

    if (!this.metadataReady || this.duration <= 0.2) {
      this.errorText = 'Video is not ready yet. Please wait a moment and try again.';
      return;
    }

    if (this.trimEnd <= this.trimStart) {
      this.errorText = 'Please choose a valid trim range.';
      return;
    }

    this.isBusy = true;
    this.openExportModal();
    this.progress = 2;
    this.stageText = 'Preparing GIF export';
    await this.nextFrame();

    try {
      const workerUrl = new URL('assets/gif/gif.worker.js', document.baseURI).toString();

      const workerOk = await this.checkWorker(workerUrl);
      if (!workerOk) {
        throw new Error(
          'GIF worker file was not found at /assets/gif/gif.worker.js. Please copy gif.worker.js into src/assets/gif/ and restart the app.'
        );
      }

      this.progress = 6;
      this.stageText = 'Loading GIF engine';
      await this.nextFrame();

      const gifModule = await import('gif.js.optimized');
      const GIFCtor: any = (gifModule as any).default ?? gifModule;

      const targetWidth = this.targetWidth;
      const targetHeight = this.targetHeight;

      if (!targetWidth || !targetHeight) {
        throw new Error('Could not determine output dimensions from the video.');
      }

      const captureCanvas = document.createElement('canvas');
      captureCanvas.width = targetWidth;
      captureCanvas.height = targetHeight;

      const ctx = captureCanvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        throw new Error('Canvas context could not be created.');
      }

      const captureVideo = document.createElement('video');
      captureVideo.src = this.videoUrl;
      captureVideo.muted = true;
      captureVideo.playsInline = true;
      captureVideo.preload = 'auto';
      captureVideo.crossOrigin = 'anonymous';

      await this.waitForVideoReady(captureVideo);

      const desiredFrames = Math.max(1, Math.round(this.trimDuration * this.fps));
      const maxSafeFrames = 300;
      const actualFrames = Math.min(desiredFrames, maxSafeFrames);

      if (desiredFrames > maxSafeFrames) {
        this.warningText =
          `For browser stability, frames were reduced to ${actualFrames}. Try a shorter trim or lower FPS for larger videos.`;
      }

      const frameStep = this.trimDuration / actualFrames;
      const frameDelay = Math.max(20, Math.round(frameStep * 1000));
      const gifQuality = this.gifJsQuality;

      const gif = new GIFCtor({
        workers: 2,
        quality: gifQuality,
        workerScript: workerUrl,
        width: targetWidth,
        height: targetHeight,
        repeat: this.loopCount,
      });

      this.progress = 10;
      this.stageText = 'Capturing frames';
      await this.nextFrame();

      for (let i = 0; i < actualFrames; i++) {
        const t = Math.min(this.trimEnd, this.trimStart + i * frameStep);

        this.stageText = `Capturing frame ${i + 1} of ${actualFrames}`;
        this.progress = 10 + Math.round(((i + 1) / actualFrames) * 55);

        await this.waitForSeek(captureVideo, t);

        ctx.clearRect(0, 0, targetWidth, targetHeight);
        ctx.drawImage(captureVideo, 0, 0, targetWidth, targetHeight);

        gif.addFrame(captureCanvas, {
          copy: true,
          delay: frameDelay,
        });

        await this.nextFrame();
      }

      this.stageText = 'Encoding GIF';
      this.progress = 70;
      await this.nextFrame();

      const blob: Blob = await new Promise((resolve, reject) => {
        let finished = false;

        const timeout = window.setTimeout(() => {
          if (finished) return;
          finished = true;
          reject(
            new Error(
              'GIF encoding timed out. Try a shorter trim, lower FPS, or smaller output width.'
            )
          );
        }, 120000);

        gif.on('progress', (p: number) => {
          if (finished) return;
          this.stageText = 'Encoding GIF';
          this.progress = 70 + Math.round(p * 28);
        });

        gif.on('finished', (b: Blob) => {
          if (finished) return;
          finished = true;
          clearTimeout(timeout);
          resolve(b);
        });

        try {
          gif.render();
        } catch (err) {
          if (finished) return;
          finished = true;
          clearTimeout(timeout);
          reject(err);
        }
      });

      await this.finishExport(blob);
    } catch (err: any) {
      console.error('GIF export failed:', err);
      this.errorText =
        err?.message || 'GIF export failed. Try a shorter clip or lower settings.';
      this.stageText = 'Export failed';
      this.progress = 0;
      this.exportFailed = true;
      this.exportReady = false;
      this.showExportModal = true;
    } finally {
      this.isBusy = false;
    }
  }

  private async checkWorker(url: string): Promise<boolean> {
    try {
      const res = await fetch(url, { method: 'GET' });
      return res.ok;
    } catch {
      return false;
    }
  }

  private async waitForVideoReady(video: HTMLVideoElement): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      const done = () => {
        cleanup();
        resolve();
      };

      const fail = () => {
        cleanup();
        reject(new Error('Could not load video for GIF capture.'));
      };

      const cleanup = () => {
        clearTimeout(timer);
        video.removeEventListener('loadeddata', done);
        video.removeEventListener('canplay', done);
        video.removeEventListener('error', fail);
      };

      const timer = window.setTimeout(() => {
        cleanup();
        reject(new Error('Video loading timed out.'));
      }, 15000);

      if (video.readyState >= 2) {
        cleanup();
        resolve();
        return;
      }

      video.addEventListener('loadeddata', done, { once: true });
      video.addEventListener('canplay', done, { once: true });
      video.addEventListener('error', fail, { once: true });

      try {
        video.load();
      } catch {
        // ignore
      }
    });
  }

  downloadGif(): void {
    this.triggerDownload();
  }

  clearAll(): void {
    this.pausePreview();
    this.revokeVideoUrl();
    this.revokeResultUrl();

    this.metadataReady = false;
    this.videoUrl = null;
    this.resultUrl = null;
    this.fileName = '';
    this.fileSizeLabel = '';
    this.resultSizeLabel = '';
    this.duration = 0;
    this.currentPreviewTime = 0;
    this.videoWidth = 0;
    this.videoHeight = 0;
    this.trimStart = 0;
    this.trimEnd = 0;
    this.progress = 0;
    this.stageText = 'Ready';
    this.errorText = '';
    this.warningText = '';
    this.showExportModal = false;
    this.exportReady = false;
    this.exportFailed = false;
    this.autoDownloadTried = false;
  }

  get trimDuration(): number {
    return Math.max(0, this.trimEnd - this.trimStart);
  }

  get estimatedFrames(): number {
    return Math.max(1, Math.round(this.trimDuration * this.fps));
  }

  get safeFrameCount(): number {
    return Math.min(this.estimatedFrames, 420);
  }

  get effectiveFps(): number {
    if (!this.trimDuration) return this.fps;
    return this.safeFrameCount / this.trimDuration;
  }

  get targetWidth(): number {
    if (!this.videoWidth) return this.outputWidth;
    return Math.min(this.outputWidth, this.videoWidth);
  }

  get targetHeight(): number {
    if (!this.videoWidth || !this.videoHeight) return 0;
    return Math.round(this.targetWidth * (this.videoHeight / this.videoWidth));
  }

  get canExport(): boolean {
    return (
      !!this.videoUrl &&
      this.metadataReady &&
      !this.isBusy &&
      this.duration > 0.2 &&
      this.trimEnd > this.trimStart
    );
  }

  get qualityLabel(): string {
    if (this.quality >= 90) return 'High detail';
    if (this.quality >= 75) return 'Balanced';
    if (this.quality >= 60) return 'Compact';
    return 'Small file';
  }

  get gifJsQuality(): number {
    return Math.max(1, Math.min(30, 31 - Math.round((this.quality / 100) * 30)));
  }

  get trimDurationLabel(): string {
    return `${this.trimDuration.toFixed(2)}s`;
  }

  formatTime(value: number): string {
    const total = Math.max(0, value || 0);
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return `${mins}:${secs.toFixed(2).padStart(5, '0')}`;
  }

  formatBytes(bytes: number): string {
    if (!bytes) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    let size = bytes;
    let unitIndex = 0;

    while (size >= 1024 && unitIndex < units.length - 1) {
      size /= 1024;
      unitIndex++;
    }

    return `${size.toFixed(size >= 10 ? 1 : 2)} ${units[unitIndex]}`;
  }

  ngOnDestroy(): void {
    this.revokeVideoUrl();
    this.revokeResultUrl();
  }

  private clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, Number(value || 0)));
  }

  private async waitForSeek(video: HTMLVideoElement, targetTime: number): Promise<void> {
    const safeTime = this.clamp(targetTime, 0, Math.max(0, this.duration - 0.05));

    await new Promise<void>((resolve, reject) => {
      const done = () => {
        cleanup();
        resolve();
      };

      const fail = () => {
        cleanup();
        reject(new Error('Video seek failed while capturing GIF frames.'));
      };

      const cleanup = () => {
        clearTimeout(timer);
        video.removeEventListener('seeked', done);
        video.removeEventListener('error', fail);
      };

      const timer = window.setTimeout(() => {
        cleanup();
        resolve();
      }, 2000);

      video.addEventListener('seeked', done, { once: true });
      video.addEventListener('error', fail, { once: true });

      try {
        video.currentTime = safeTime;
      } catch {
        cleanup();
        resolve();
      }
    });
  }

  private async nextFrame(): Promise<void> {
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  }

  private revokeVideoUrl(): void {
    if (this.videoUrl) {
      URL.revokeObjectURL(this.videoUrl);
    }
  }

  private revokeResultUrl(): void {
    if (this.resultUrl) {
      URL.revokeObjectURL(this.resultUrl);
    }
  }

  openExportModal(): void {
    this.showExportModal = true;
    this.exportReady = false;
    this.exportFailed = false;
    this.autoDownloadTried = false;
  }

  closeExportModal(): void {
    if (this.isBusy) return;
    this.showExportModal = false;
  }

  private async finishExport(blob: Blob): Promise<void> {
    this.revokeResultUrl();
    this.resultUrl = URL.createObjectURL(blob);
    this.resultSizeLabel = this.formatBytes(blob.size);
    this.progress = 100;
    this.stageText = 'GIF ready';
    this.exportReady = true;
    this.exportFailed = false;

    await new Promise((resolve) => setTimeout(resolve, 600));
    this.triggerDownload(true);
  }

  triggerDownload(fromAuto = false): void {
    if (!this.resultUrl) return;

    const safeName = (this.fileName || 'video')
      .replace(/\.[^/.]+$/, '')
      .replace(/[^a-z0-9-_]+/gi, '-')
      .toLowerCase();

    const a = document.createElement('a');
    a.href = this.resultUrl;
    a.download = `${safeName || 'clip'}-smartutilitiesai.gif`;
    document.body.appendChild(a);
    a.click();
    a.remove();

    if (fromAuto) {
      this.autoDownloadTried = true;
    }
  }
}