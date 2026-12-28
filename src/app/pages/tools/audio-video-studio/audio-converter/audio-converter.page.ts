import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnDestroy,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  canEncodeAudio,
  Conversion,
  Input,
  Output,
  OggOutputFormat,
  WavOutputFormat,
  AdtsOutputFormat,
  Mp3OutputFormat,
  Mp4OutputFormat,
  QUALITY_HIGH,
  QUALITY_LOW,
  QUALITY_MEDIUM,
} from 'mediabunny';
import { ensureAacEncoder, ensureMp3Encoder } from '../../../../services/media/media-encode';

type OutputFormat = 'mp3' | 'm4a' | 'wav' | 'ogg' | 'aac';
type QualityMode = 'low' | 'balanced' | 'high';
type SampleRateMode = 44100 | 48000 | 32000 | 22050 | 16000;
type ChannelMode = 'source' | 'stereo' | 'mono';
type StatusType = 'idle' | 'info' | 'ok' | 'error';
type ModalState = 'hidden' | 'processing' | 'ready' | 'error';

@Component({
  standalone: true,
  selector: 'app-audio-converter-page',
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './audio-converter.page.html',
  styleUrls: ['./audio-converter.page.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AudioConverterPage implements OnDestroy {
  private activeConversion: Conversion | null = null;

  file: File | null = null;
  inputObjectUrl = '';
  outputObjectUrl = '';

  dragActive = false;
  busy = false;
  progress = 0;
  engineReady = true;

  inputDurationSec = 0;
  inputSampleRate = 0;
  inputChannels = 0;

  outputFormat: OutputFormat = 'mp3';
  quality: QualityMode = 'balanced';
  sampleRate: SampleRateMode = 44100;
  channelMode: ChannelMode = 'source';
  trimStart = 0;
  trimEnd = 0;

  outputFileName = '';
  outputSize = '';
  outputMime = '';

  modalState: ModalState = 'hidden';
  modalTitle = 'Preparing your audio';
  modalText = 'Your file is being converted locally in the browser.';

  statusText = 'Upload an audio file to convert it locally in your browser.';
  statusType: StatusType = 'info';

  readonly acceptedTypes =
    'audio/*,.mp3,.wav,.m4a,.aac,.ogg,.oga,.flac,.opus,.webm';

  constructor(private readonly cdr: ChangeDetectorRef) {}

  get hasInput(): boolean {
    return !!this.file;
  }

  get hasOutput(): boolean {
    return !!this.outputObjectUrl;
  }

  get canConvert(): boolean {
    return !!this.file && !this.busy;
  }

  get inputName(): string {
    return this.file?.name ?? '';
  }

  get inputSize(): string {
    return this.file ? this.formatBytes(this.file.size) : '—';
  }

  get inputDurationLabel(): string {
    return this.inputDurationSec ? this.formatDuration(this.inputDurationSec) : '—';
  }

  get inputSampleRateLabel(): string {
    return this.inputSampleRate ? `${this.inputSampleRate} Hz` : '—';
  }

  get inputChannelsLabel(): string {
    if (!this.inputChannels) return '—';
    if (this.inputChannels === 1) return 'Mono';
    if (this.inputChannels === 2) return 'Stereo';
    return `${this.inputChannels} channels`;
  }

  get modalVisible(): boolean {
    return this.modalState !== 'hidden';
  }

  async onFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const picked = input.files?.[0] ?? null;
    if (!picked) return;
    await this.useFile(picked);
    input.value = '';
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragActive = true;
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.dragActive = false;
  }

  async onDrop(event: DragEvent): Promise<void> {
    event.preventDefault();
    this.dragActive = false;

    const dropped = event.dataTransfer?.files?.[0] ?? null;
    if (!dropped) return;
    await this.useFile(dropped);
  }

  onAudioMetaLoaded(event: Event): void {
    const audio = event.target as HTMLAudioElement;
    const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
    this.inputDurationSec = duration;

    if (this.trimEnd <= 0 && duration > 0) {
      this.trimEnd = Math.floor(duration);
    }

    this.cdr.markForCheck();
  }

  resetAll(): void {
    this.file = null;
    this.inputDurationSec = 0;
    this.inputSampleRate = 0;
    this.inputChannels = 0;
    this.trimStart = 0;
    this.trimEnd = 0;
    this.progress = 0;
    this.outputFileName = '';
    this.outputSize = '';
    this.outputMime = '';
    this.modalState = 'hidden';
    this.revokeInputUrl();
    this.revokeOutputUrl();
    this.statusType = 'info';
    this.statusText = 'Upload an audio file to convert it locally in your browser.';
    this.cdr.markForCheck();
  }

  closeModal(): void {
    if (this.busy) return;
    this.modalState = 'hidden';
    this.cdr.markForCheck();
  }

  async cancelConversion(): Promise<void> {
    if (!this.activeConversion) return;

    try {
      await this.activeConversion.cancel();
      this.statusType = 'info';
      this.statusText = 'Conversion cancelled.';
      this.modalState = 'hidden';
    } catch (error) {
      console.error(error);
    } finally {
      this.busy = false;
      this.activeConversion = null;
      this.cdr.markForCheck();
    }
  }

  async convertAudio(): Promise<void> {
    if (!this.file || this.busy) return;

    if (this.trimEnd > 0 && this.trimEnd <= this.trimStart) {
      this.statusType = 'error';
      this.statusText = 'Trim end must be greater than trim start.';
      this.modalState = 'error';
      this.modalTitle = 'Fix trim settings';
      this.modalText = this.statusText;
      this.cdr.markForCheck();
      return;
    }

    const codec = this.getCodecForFormat(this.outputFormat);
    const channelCount = this.getRequestedChannels();
    const bitrate = this.getTargetBitrate();

    if (codec === 'mp3') await ensureMp3Encoder();
    if (codec === 'aac') await ensureAacEncoder();

    if (codec !== 'pcm-s16') {
      const supported = await canEncodeAudio(codec, {
        numberOfChannels: channelCount === 0 ? 2 : channelCount,
        sampleRate: this.sampleRate,
        bitrate,
      });

      if (!supported) {
        this.statusType = 'error';
        this.statusText = `${this.outputFormat.toUpperCase()} encoding is not supported by this browser right now. Try WAV or OGG.`;
        this.modalState = 'error';
        this.modalTitle = 'Output format not supported';
        this.modalText = this.statusText;
        this.cdr.markForCheck();
        return;
      }
    }

    this.busy = true;
    this.progress = 0;
    this.modalState = 'processing';
    this.modalTitle = 'Preparing your converted audio';
    this.modalText = 'Your file is being processed locally and never uploaded.';
    this.statusType = 'info';
    this.statusText = 'Preparing audio for conversion...';
    this.revokeOutputUrl();
    this.cdr.markForCheck();

    try {
      const input = new Input({
        formats: ALL_FORMATS,
        source: new BlobSource(this.file),
      });

      const output = new Output({
        format: this.createOutputFormat(this.outputFormat),
        target: new BufferTarget(),
      });

      const conversion = await Conversion.init({
        input,
        output,
        trim: this.trimEnd > 0 ? { start: this.trimStart, end: this.trimEnd } : undefined,
        video: () => ({ discard: true }),
        audio: (track) => ({
          discard: track.number > 1,
          codec,
          bitrate: this.getQualityToken(),
          sampleRate: this.sampleRate,
          numberOfChannels: channelCount === 0 ? undefined : channelCount,
        }),
        tags: {},
      });

      this.activeConversion = conversion;

      if (!conversion.isValid) {
        throw new Error('This audio conversion is not valid for the selected format/settings.');
      }

      conversion.onProgress = (value) => {
        this.progress = Math.max(1, Math.min(99, Math.round(value * 100)));
        this.statusText = this.progress < 15
          ? 'Reading source audio...'
          : this.progress < 70
            ? 'Converting audio locally...'
            : 'Finalizing output file...';
        this.modalText = this.statusText;
        this.cdr.markForCheck();
      };

      await conversion.execute();

      const buffer = output.target.buffer;
      if (!buffer) {
        throw new Error('Converted audio buffer is empty.');
      }

      const mime = this.getMimeByFormat(this.outputFormat);
      const blob = new Blob([buffer], { type: mime });
      const outputName = `smartutilitiesai-audio-${Date.now()}.${this.outputFormat}`;

      this.outputObjectUrl = URL.createObjectURL(blob);
      this.outputFileName = outputName;
      this.outputSize = this.formatBytes(blob.size);
      this.outputMime = mime;
      this.progress = 100;
      this.statusType = 'ok';
      this.statusText = 'Audio conversion complete. Your file is ready to download.';
      this.modalState = 'ready';
      this.modalTitle = 'Your audio is ready';
      this.modalText = 'Preview it below or download it now.';
    } catch (error) {
      console.error(error);
      this.statusType = 'error';
      this.statusText =
        error instanceof Error && /cancel/i.test(error.message)
          ? 'Conversion cancelled.'
          : 'Conversion failed. Try WAV output, a smaller file, or a shorter trim range.';
      this.modalState = this.statusType === 'error' ? 'error' : 'hidden';
      this.modalTitle = this.statusType === 'error' ? 'Something needs attention' : this.modalTitle;
      this.modalText = this.statusText;
    } finally {
      this.busy = false;
      this.activeConversion = null;
      this.cdr.markForCheck();
    }
  }

  downloadOutput(): void {
    if (!this.outputObjectUrl || !this.outputFileName) return;

    const a = document.createElement('a');
    a.href = this.outputObjectUrl;
    a.download = this.outputFileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  ngOnDestroy(): void {
    this.revokeInputUrl();
    this.revokeOutputUrl();
  }

  private async useFile(file: File): Promise<void> {
    if (!file.type.startsWith('audio/') && !this.looksLikeAudio(file.name)) {
      this.statusType = 'error';
      this.statusText = 'Please choose a valid audio file.';
      this.cdr.markForCheck();
      return;
    }

    this.file = file;
    this.revokeInputUrl();
    this.revokeOutputUrl();

    this.inputObjectUrl = URL.createObjectURL(file);
    this.outputFileName = '';
    this.outputSize = '';
    this.outputMime = '';
    this.progress = 0;
    this.inputDurationSec = 0;
    this.inputSampleRate = 0;
    this.inputChannels = 0;
    this.trimStart = 0;
    this.trimEnd = 0;
    this.outputFormat = this.suggestOutputFormat(file.name);
    this.statusType = 'info';
    this.statusText = 'Audio loaded. Adjust settings and start conversion.';

    await this.readAudioTechnicalMeta(file);
    this.cdr.markForCheck();
  }

  private async readAudioTechnicalMeta(file: File): Promise<void> {
    const AudioContextCtor =
      (window as typeof window & {
        webkitAudioContext?: typeof AudioContext;
      }).AudioContext ||
      (window as typeof window & {
        webkitAudioContext?: typeof AudioContext;
      }).webkitAudioContext;

    if (!AudioContextCtor) return;

    try {
      const ctx = new AudioContextCtor();
      const buffer = await file.arrayBuffer();
      const decoded = await ctx.decodeAudioData(buffer.slice(0));
      this.inputSampleRate = decoded.sampleRate || 0;
      this.inputChannels = decoded.numberOfChannels || 0;
      if (!this.inputDurationSec && Number.isFinite(decoded.duration)) {
        this.inputDurationSec = decoded.duration;
        this.trimEnd = Math.floor(decoded.duration);
      }
      await ctx.close();
    } catch {
      // Some formats may not decode through Web Audio; preview metadata still covers duration.
    }
  }

  private createOutputFormat(format: OutputFormat): OggOutputFormat | WavOutputFormat | AdtsOutputFormat | Mp3OutputFormat | Mp4OutputFormat {
    switch (format) {
      case 'mp3':
        return new Mp3OutputFormat();
      case 'm4a':
        return new Mp4OutputFormat({ fastStart: 'in-memory' });
      case 'ogg':
        return new OggOutputFormat();
      case 'aac':
        return new AdtsOutputFormat();
      case 'wav':
      default:
        return new WavOutputFormat();
    }
  }

  private getCodecForFormat(format: OutputFormat): 'mp3' | 'opus' | 'aac' | 'pcm-s16' {
    switch (format) {
      case 'mp3':
        return 'mp3';
      case 'm4a':
        return 'aac';
      case 'ogg':
        return 'opus';
      case 'aac':
        return 'aac';
      case 'wav':
      default:
        return 'pcm-s16';
    }
  }

  private getMimeByFormat(format: OutputFormat): string {
    switch (format) {
      case 'mp3':
        return 'audio/mpeg';
      case 'm4a':
        return 'audio/mp4';
      case 'ogg':
        return 'audio/ogg';
      case 'aac':
        return 'audio/aac';
      case 'wav':
      default:
        return 'audio/wav';
    }
  }

  private getRequestedChannels(): number {
    switch (this.channelMode) {
      case 'mono':
        return 1;
      case 'stereo':
        return 2;
      default:
        return 0;
    }
  }

  private getTargetBitrate(): number {
    switch (this.quality) {
      case 'low':
        return 96000;
      case 'high':
        return 256000;
      case 'balanced':
      default:
        return 160000;
    }
  }

  private getQualityToken() {
    switch (this.quality) {
      case 'low':
        return QUALITY_LOW;
      case 'high':
        return QUALITY_HIGH;
      case 'balanced':
      default:
        return QUALITY_MEDIUM;
    }
  }

  private suggestOutputFormat(fileName: string): OutputFormat {
    const lower = fileName.toLowerCase();
    if (lower.endsWith('.mp3')) return 'm4a';
    if (lower.endsWith('.ogg') || lower.endsWith('.oga') || lower.endsWith('.opus')) return 'mp3';
    return 'mp3';
  }

  private looksLikeAudio(name: string): boolean {
    return /\.(mp3|wav|m4a|aac|ogg|oga|flac|opus|webm)$/i.test(name);
  }

  private revokeInputUrl(): void {
    if (this.inputObjectUrl) {
      URL.revokeObjectURL(this.inputObjectUrl);
      this.inputObjectUrl = '';
    }
  }

  private revokeOutputUrl(): void {
    if (this.outputObjectUrl) {
      URL.revokeObjectURL(this.outputObjectUrl);
      this.outputObjectUrl = '';
    }
  }

  private formatBytes(bytes: number): string {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), sizes.length - 1);
    const value = bytes / Math.pow(1024, index);
    return `${value.toFixed(value >= 100 || index === 0 ? 0 : 1)} ${sizes[index]}`;
  }

  private formatDuration(totalSeconds: number): string {
    const sec = Math.max(0, Math.floor(totalSeconds));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;

    if (h > 0) {
      return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
    return `${m}:${String(s).padStart(2, '0')}`;
  }
}
