import { CommonModule } from '@angular/common';
import {
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { IonicModule } from '@ionic/angular';

@Component({
  selector: 'app-gif-maker-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, IonicModule],
  templateUrl: './gif-maker.page.html',
  styleUrls: ['./gif-maker.page.scss'],
})
export class GifMakerPage implements OnDestroy {
  @ViewChild('videoEl') videoEl?: ElementRef<HTMLVideoElement>;
  @ViewChild('captureCanvas') captureCanvas?: ElementRef<HTMLCanvasElement>;

  videoUrl: string | null = null;
  resultUrl: string | null = null;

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
  quality = 82; // higher = better
  outputWidth = 480;
  loopCount = 0; // 0 = infinite

  isBusy = false;
  progress = 0;
  stageText = 'Ready';
  errorText = '';
  warningText = '';
  isSelectionPreviewing = false;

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

    this.fileName = file.name;
    this.fileSizeLabel = this.formatBytes(file.size);
    this.videoUrl = URL.createObjectURL(file);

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
    this.trimStart = 0;
    this.trimEnd = Math.min(this.duration || 0, 6);

    if (this.videoWidth > 0) {
      if (this.videoWidth <= 360) this.outputWidth = 320;
      else if (this.videoWidth <= 520) this.outputWidth = 480;
      else this.outputWidth = 640;
    }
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
    if (!this.videoUrl || !this.videoEl?.nativeElement || !this.captureCanvas?.nativeElement) {
      this.errorText = 'Please upload a video first.';
      return;
    }

    if (this.trimDuration <= 0.2) {
      this.errorText = 'Please choose a trim range longer than 0.2 seconds.';
      return;
    }

    this.errorText = '';
    this.warningText = '';
    this.revokeResultUrl();

    const video = this.videoEl.nativeElement;
    const canvas = this.captureCanvas.nativeElement;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    if (!ctx) {
      this.errorText = 'Canvas could not be initialized.';
      return;
    }

    const targetWidth = this.targetWidth;
    const targetHeight = this.targetHeight;

    if (!targetWidth || !targetHeight) {
      this.errorText = 'Video dimensions are not available yet.';
      return;
    }

    canvas.width = targetWidth;
    canvas.height = targetHeight;

    this.isBusy = true;
    this.progress = 2;
    this.stageText = 'Preparing GIF export';

    try {
      const gifModule = await import('gif.js.optimized');
      const GIFCtor: any = (gifModule as any).default ?? gifModule;

      const desiredFrames = Math.max(1, Math.round(this.trimDuration * this.fps));
      const maxSafeFrames = 420;
      const actualFrames = Math.min(desiredFrames, maxSafeFrames);

      if (desiredFrames > maxSafeFrames) {
        this.warningText =
          `Frame count was reduced for browser stability. Effective FPS is ${this.effectiveFps.toFixed(1)}.`;
      }

      const frameStep = this.trimDuration / actualFrames;
      const frameDelay = Math.max(20, Math.round(frameStep * 1000));
      const gifQuality = this.gifJsQuality;

      const gif = new GIFCtor({
        workers: 2,
        quality: gifQuality,
        workerScript: 'assets/gif/gif.worker.js',
        width: targetWidth,
        height: targetHeight,
        repeat: this.loopCount,
      });

      video.pause();
      this.isSelectionPreviewing = false;

      for (let i = 0; i < actualFrames; i++) {
        const t = Math.min(this.trimEnd, this.trimStart + i * frameStep);
        this.stageText = `Capturing frames ${i + 1}/${actualFrames}`;
        this.progress = Math.min(58, Math.round(((i + 1) / actualFrames) * 58));

        await this.waitForSeek(video, t);
        ctx.drawImage(video, 0, 0, targetWidth, targetHeight);
        gif.addFrame(canvas, {
          copy: true,
          delay: frameDelay,
        });

        await this.nextFrame();
      }

      const blob: Blob = await new Promise((resolve, reject) => {
        gif.on('progress', (p: number) => {
          this.stageText = 'Encoding GIF';
          this.progress = 60 + Math.round(p * 35);
        });

        gif.on('finished', (b: Blob) => resolve(b));

        try {
          gif.render();
        } catch (err) {
          reject(err);
        }
      });

      this.resultUrl = URL.createObjectURL(blob);
      this.resultSizeLabel = this.formatBytes(blob.size);
      this.progress = 100;
      this.stageText = 'GIF ready';
    } catch (err: any) {
      console.error(err);
      this.errorText =
        err?.message || 'GIF export failed. Try a shorter trim or lower FPS.';
      this.stageText = 'Export failed';
    } finally {
      this.isBusy = false;
    }
  }

  downloadGif(): void {
    if (!this.resultUrl) return;

    const safeName = (this.fileName || 'video')
      .replace(/\.[^/.]+$/, '')
      .replace(/[^a-z0-9-_]+/gi, '-')
      .toLowerCase();

    const a = document.createElement('a');
    a.href = this.resultUrl;
    a.download = `${safeName || 'clip'}-smartutilitiesai.gif`;
    a.click();
  }

  clearAll(): void {
    this.pausePreview();
    this.revokeVideoUrl();
    this.revokeResultUrl();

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
    return !!this.videoUrl && !this.isBusy && this.trimDuration > 0.2;
  }

  get qualityLabel(): string {
    if (this.quality >= 90) return 'High detail';
    if (this.quality >= 75) return 'Balanced';
    if (this.quality >= 60) return 'Compact';
    return 'Small file';
  }

  get gifJsQuality(): number {
    // gif.js uses lower number = better quality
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
    const safeTime = this.clamp(targetTime, 0, Math.max(0, this.duration - 0.02));

    if (Math.abs(video.currentTime - safeTime) < 0.03) {
      return;
    }

    await new Promise<void>((resolve, reject) => {
      const onSeeked = () => {
        cleanup();
        resolve();
      };

      const onError = () => {
        cleanup();
        reject(new Error('Video seek failed.'));
      };

      const cleanup = () => {
        clearTimeout(timer);
        video.removeEventListener('seeked', onSeeked);
        video.removeEventListener('error', onError);
      };

      const timer = window.setTimeout(() => {
        cleanup();
        resolve();
      }, 1500);

      video.addEventListener('seeked', onSeeked);
      video.addEventListener('error', onError);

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
}