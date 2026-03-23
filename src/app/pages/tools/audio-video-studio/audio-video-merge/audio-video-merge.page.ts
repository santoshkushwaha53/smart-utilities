import { CommonModule } from '@angular/common';
import { Component, OnDestroy } from '@angular/core';
import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';

@Component({
  selector: 'app-audio-video-merge-page',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './audio-video-merge.page.html',
  styleUrls: ['./audio-video-merge.page.scss'],
})
export class AudioVideoMergePageComponent implements OnDestroy {
  private ffmpeg = new FFmpeg();
  private ffmpegLoaded = false;
  private ffmpegEventsBound = false;

  videoFile: File | null = null;
  audioFile: File | null = null;

  videoPreviewUrl: string | null = null;
  audioPreviewUrl: string | null = null;
  outputUrl: string | null = null;

  outputFileName = 'merged-audio-video.mp4';

  isDraggingVideo = false;
  isDraggingAudio = false;

  isBusy = false;
  showModal = false;
  isDone = false;
  hasError = false;

  progressValue = 0;
  progressLabel = 'Ready to merge';
  logText = 'Waiting for action...';
  errorText = '';

  readonly acceptedVideo = 'video/mp4,video/quicktime,video/webm,video/x-matroska,video/avi,.mp4,.mov,.webm,.mkv,.avi';
  readonly acceptedAudio = 'audio/mpeg,audio/wav,audio/x-wav,audio/mp4,audio/aac,audio/ogg,.mp3,.wav,.m4a,.aac,.ogg';

  get canMerge(): boolean {
    return !!this.videoFile && !!this.audioFile && !this.isBusy;
  }

  get hasOutput(): boolean {
    return !!this.outputUrl;
  }

  constructor() {
    this.bindFfmpegEvents();
  }

  ngOnDestroy(): void {
    this.revokeUrl(this.videoPreviewUrl);
    this.revokeUrl(this.audioPreviewUrl);
    this.revokeUrl(this.outputUrl);
  }

  async mergeNow(): Promise<void> {
    if (!this.videoFile || !this.audioFile || this.isBusy) return;

    const startedAt = Date.now();

    this.showModal = true;
    this.isBusy = true;
    this.isDone = false;
    this.hasError = false;
    this.errorText = '';
    this.progressValue = 4;
    this.progressLabel = 'Preparing merge job...';
    this.logText = 'Preparing files...';

    this.clearOutput();

    try {
      await this.ensureFfmpegLoaded();

      const videoExt = this.getExtension(this.videoFile.name, 'mp4');
      const audioExt = this.getExtension(this.audioFile.name, 'mp3');

      const inputVideo = `input-video.${videoExt}`;
      const inputAudio = `input-audio.${audioExt}`;
      const outputFile = 'merged-output.mp4';

      this.setProgress(42, 'Reading video file...');
      await this.ffmpeg.writeFile(inputVideo, await fetchFile(this.videoFile));

      this.setProgress(54, 'Reading audio file...');
      await this.ffmpeg.writeFile(inputAudio, await fetchFile(this.audioFile));

      this.setProgress(62, 'Merging audio with video...');

      await this.ffmpeg.exec([
        '-y',
        '-i',
        inputVideo,
        '-i',
        inputAudio,
        '-map',
        '0:v:0',
        '-map',
        '1:a:0',
        '-c:v',
        'mpeg4',
        '-q:v',
        '2',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-shortest',
        '-movflags',
        '+faststart',
        outputFile,
      ]);

      this.setProgress(96, 'Preparing download...');
      const data = await this.ffmpeg.readFile(outputFile);

      if (!(data instanceof Uint8Array)) {
        throw new Error('Output file could not be generated.');
      }

      const blob = new Blob([data], { type: 'video/mp4' });
      this.outputUrl = URL.createObjectURL(blob);
      this.outputFileName = `${this.getBaseName(this.videoFile.name)}-merged.mp4`;

      await this.ensureMinimumModalTime(startedAt, 2000);

      this.progressValue = 100;
      this.progressLabel = 'Merge complete';
      this.logText = 'Your file is ready to download.';
      this.isDone = true;
    } catch (error: any) {
      await this.ensureMinimumModalTime(startedAt, 1200);
      this.hasError = true;
      this.progressValue = Math.max(this.progressValue, 100);
      this.progressLabel = 'Merge failed';
      this.errorText =
        error?.message ||
        'Something went wrong while merging. Please try a smaller MP4/MOV video and MP3/M4A/WAV audio.';
      this.logText = this.errorText;
    } finally {
      this.isBusy = false;
    }
  }

  closeModal(): void {
    if (this.isBusy) return;
    this.showModal = false;
  }

  downloadOutput(): void {
    if (!this.outputUrl) return;

    const a = document.createElement('a');
    a.href = this.outputUrl;
    a.download = this.outputFileName;
    document.body.appendChild(a);
    a.click();
    a.remove();

    setTimeout(() => {
      this.showModal = false;
    }, 250);
  }

  clearAll(): void {
    this.videoFile = null;
    this.audioFile = null;

    this.revokeUrl(this.videoPreviewUrl);
    this.revokeUrl(this.audioPreviewUrl);

    this.videoPreviewUrl = null;
    this.audioPreviewUrl = null;

    this.clearOutput();

    this.progressValue = 0;
    this.progressLabel = 'Ready to merge';
    this.logText = 'Waiting for action...';
    this.errorText = '';
    this.hasError = false;
    this.isDone = false;
  }

  onVideoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    if (!file) return;

    if (!file.type.startsWith('video/') && !this.hasAllowedVideoExtension(file.name)) {
      this.errorText = 'Please choose a valid video file.';
      this.hasError = true;
      input.value = '';
      return;
    }

    this.videoFile = file;
    this.revokeUrl(this.videoPreviewUrl);
    this.videoPreviewUrl = URL.createObjectURL(file);

    this.hasError = false;
    this.errorText = '';
    this.isDone = false;
    this.clearOutput();
    input.value = '';
  }

  onAudioSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    if (!file) return;

    if (!file.type.startsWith('audio/') && !this.hasAllowedAudioExtension(file.name)) {
      this.errorText = 'Please choose a valid audio file.';
      this.hasError = true;
      input.value = '';
      return;
    }

    this.audioFile = file;
    this.revokeUrl(this.audioPreviewUrl);
    this.audioPreviewUrl = URL.createObjectURL(file);

    this.hasError = false;
    this.errorText = '';
    this.isDone = false;
    this.clearOutput();
    input.value = '';
  }

  onDragOver(event: DragEvent, type: 'video' | 'audio'): void {
    event.preventDefault();
    if (type === 'video') this.isDraggingVideo = true;
    if (type === 'audio') this.isDraggingAudio = true;
  }

  onDragLeave(type: 'video' | 'audio'): void {
    if (type === 'video') this.isDraggingVideo = false;
    if (type === 'audio') this.isDraggingAudio = false;
  }

  onDrop(event: DragEvent, type: 'video' | 'audio'): void {
    event.preventDefault();

    if (type === 'video') this.isDraggingVideo = false;
    if (type === 'audio') this.isDraggingAudio = false;

    const file = event.dataTransfer?.files?.[0] ?? null;
    if (!file) return;

    if (type === 'video') {
      if (!file.type.startsWith('video/') && !this.hasAllowedVideoExtension(file.name)) {
        this.hasError = true;
        this.errorText = 'Dropped file is not a supported video.';
        return;
      }

      this.videoFile = file;
      this.revokeUrl(this.videoPreviewUrl);
      this.videoPreviewUrl = URL.createObjectURL(file);
    }

    if (type === 'audio') {
      if (!file.type.startsWith('audio/') && !this.hasAllowedAudioExtension(file.name)) {
        this.hasError = true;
        this.errorText = 'Dropped file is not a supported audio file.';
        return;
      }

      this.audioFile = file;
      this.revokeUrl(this.audioPreviewUrl);
      this.audioPreviewUrl = URL.createObjectURL(file);
    }

    this.hasError = false;
    this.errorText = '';
    this.isDone = false;
    this.clearOutput();
  }

  removeVideo(): void {
    this.videoFile = null;
    this.revokeUrl(this.videoPreviewUrl);
    this.videoPreviewUrl = null;
    this.clearOutput();
  }

  removeAudio(): void {
    this.audioFile = null;
    this.revokeUrl(this.audioPreviewUrl);
    this.audioPreviewUrl = null;
    this.clearOutput();
  }

  formatBytes(bytes: number | undefined): string {
    if (!bytes || bytes <= 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    const power = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
    const value = bytes / Math.pow(1024, power);
    return `${value.toFixed(value >= 100 || power === 0 ? 0 : 1)} ${units[power]}`;
    }

  private bindFfmpegEvents(): void {
    if (this.ffmpegEventsBound) return;
    this.ffmpegEventsBound = true;

    this.ffmpeg.on('log', ({ message }) => {
      if (message) this.logText = message;
    });

    this.ffmpeg.on('progress', ({ progress }) => {
      // Raw ffmpeg progress is experimental, so we map it into a smoother UI range.
      const uiProgress = 62 + Math.round(Math.max(0, Math.min(1, progress)) * 32);
      if (this.isBusy) {
        this.progressValue = Math.max(this.progressValue, uiProgress);
        this.progressLabel = `Merging... ${Math.min(99, Math.round(progress * 100))}%`;
      }
    });
  }

  private async ensureFfmpegLoaded(): Promise<void> {
    if (this.ffmpegLoaded) return;

    const baseURL = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd';

    this.setProgress(10, 'Loading merge engine...');
    const coreURL = await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript');

    this.setProgress(22, 'Loading core script...');
    const wasmURL = await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm');

    this.setProgress(34, 'Starting engine...');
    await this.ffmpeg.load({ coreURL, wasmURL });

    this.ffmpegLoaded = true;
    this.setProgress(40, 'Engine ready');
  }

  private setProgress(value: number, label: string): void {
    this.progressValue = Math.max(0, Math.min(100, Math.round(value)));
    this.progressLabel = label;
  }

  private async ensureMinimumModalTime(startedAt: number, minMs: number): Promise<void> {
    const elapsed = Date.now() - startedAt;
    const remaining = minMs - elapsed;
    if (remaining > 0) {
      await new Promise((resolve) => setTimeout(resolve, remaining));
    }
  }

  private clearOutput(): void {
    this.revokeUrl(this.outputUrl);
    this.outputUrl = null;
    this.outputFileName = 'merged-audio-video.mp4';
    this.isDone = false;
  }

  private revokeUrl(url: string | null): void {
    if (url) URL.revokeObjectURL(url);
  }

  private getExtension(fileName: string, fallback: string): string {
    const cleaned = fileName.toLowerCase().trim();
    const parts = cleaned.split('.');
    const ext = parts.length > 1 ? parts.pop()! : fallback;
    return ext.replace(/[^a-z0-9]/g, '') || fallback;
  }

  private getBaseName(fileName: string): string {
    const clean = fileName.replace(/\.[^/.]+$/, '').trim();
    return clean || 'merged-video';
  }

  private hasAllowedVideoExtension(fileName: string): boolean {
    return /\.(mp4|mov|webm|mkv|avi)$/i.test(fileName);
  }

  private hasAllowedAudioExtension(fileName: string): boolean {
    return /\.(mp3|wav|m4a|aac|ogg)$/i.test(fileName);
  }
}