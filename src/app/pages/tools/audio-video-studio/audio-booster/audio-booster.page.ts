import { CommonModule } from "@angular/common";
import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
} from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterModule } from "@angular/router";

type PresetKey = "balanced" | "voice" | "podcast" | "music" | "gentle";

type BufferStats = {
  duration: number;
  peak: number;
  peakDb: number;
  rms: number;
  rmsDb: number;
  sampleRate: number;
  channels: number;
  sizeLabel?: string;
};

type PresetConfig = {
  label: string;
  gainDb: number;
  threshold: number;
  ratio: number;
  attack: number;
  release: number;
  lowShelf: number;
  highShelf: number;
};

@Component({
  standalone: true,
  selector: "app-audio-booster-page",
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: "./audio-booster.page.html",
  styleUrls: ["./audio-booster.page.scss"],
})
export class AudioBoosterPage implements AfterViewInit, OnDestroy {
  @ViewChild("sourceCanvas") sourceCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild("outputCanvas") outputCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild("fileInput") fileInput?: ElementRef<HTMLInputElement>;

  readonly acceptedTypes =
    ".mp3,.wav,.m4a,.aac,.ogg,.flac,audio/*";

  readonly presets: Record<PresetKey, PresetConfig> = {
    balanced: {
      label: "Balanced",
      gainDb: 6,
      threshold: -20,
      ratio: 2.6,
      attack: 0.01,
      release: 0.18,
      lowShelf: 1.2,
      highShelf: 1.8,
    },
    voice: {
      label: "Voice Clarity",
      gainDb: 7,
      threshold: -19,
      ratio: 3.2,
      attack: 0.006,
      release: 0.15,
      lowShelf: -1.2,
      highShelf: 3.4,
    },
    podcast: {
      label: "Podcast Loud",
      gainDb: 8,
      threshold: -18,
      ratio: 3.8,
      attack: 0.004,
      release: 0.14,
      lowShelf: 0.5,
      highShelf: 2.6,
    },
    music: {
      label: "Music Punch",
      gainDb: 5,
      threshold: -16,
      ratio: 2.2,
      attack: 0.012,
      release: 0.22,
      lowShelf: 2.4,
      highShelf: 1.1,
    },
    gentle: {
      label: "Gentle Boost",
      gainDb: 3,
      threshold: -24,
      ratio: 1.7,
      attack: 0.02,
      release: 0.24,
      lowShelf: 0.6,
      highShelf: 0.8,
    },
  };

  preset: PresetKey = "balanced";
  gainDb = 6;
  ceilingDb = -1;
  strength = 60;
  normalizePeak = true;
  useLimiter = true;
  enhanceClarity = true;

  dragActive = false;
  busy = false;
  progress = 0;
  progressText = "Preparing...";
  errorMessage = "";

  inputFile: File | null = null;
  inputUrl: string | null = null;
  outputUrl: string | null = null;

  sourceBuffer: AudioBuffer | null = null;
  outputBuffer: AudioBuffer | null = null;

  sourceStats: BufferStats | null = null;
  outputStats: BufferStats | null = null;

  outputBlob: Blob | null = null;
  outputFileName = "boosted-audio.wav";

  ngAfterViewInit(): void {
    this.redrawCanvases();
    window.addEventListener("resize", this.handleResize);
  }

  ngOnDestroy(): void {
    window.removeEventListener("resize", this.handleResize);

    if (this.inputUrl) URL.revokeObjectURL(this.inputUrl);
    if (this.outputUrl) URL.revokeObjectURL(this.outputUrl);
  }

  readonly handleResize = () => {
    this.redrawCanvases();
  };

  get hasSource(): boolean {
    return !!this.sourceBuffer;
  }

  get hasOutput(): boolean {
    return !!this.outputUrl;
  }

  get sourceDurationLabel(): string {
    return this.formatDuration(this.sourceStats?.duration ?? 0);
  }

  get outputDurationLabel(): string {
    return this.formatDuration(this.outputStats?.duration ?? 0);
  }

  triggerBrowse(): void {
    this.fileInput?.nativeElement.click();
  }

  async onFileChosen(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    if (!file) return;
    await this.loadFile(file);
  }

  async onDrop(event: DragEvent): Promise<void> {
    event.preventDefault();
    this.dragActive = false;

    const file = event.dataTransfer?.files?.[0] ?? null;
    if (!file) return;
    await this.loadFile(file);
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragActive = true;
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.dragActive = false;
  }

  async loadFile(file: File): Promise<void> {
    this.errorMessage = "";
    this.busy = true;
    this.progress = 10;
    this.progressText = "Loading audio…";

    try {
      this.cleanupOutput();

      if (this.inputUrl) URL.revokeObjectURL(this.inputUrl);
      this.inputUrl = URL.createObjectURL(file);
      this.inputFile = file;

      const arrayBuffer = await file.arrayBuffer();
      this.progress = 35;
      this.progressText = "Decoding audio…";

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;

      if (!AudioCtx) {
        throw new Error("AudioContext is not supported in this browser.");
      }

      const ctx = new AudioCtx();
      const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
      await ctx.close();

      this.sourceBuffer = decoded;
      this.sourceStats = {
        ...this.analyzeBuffer(decoded),
        sizeLabel: this.formatBytes(file.size),
      };

      this.applyPreset(this.preset, false);

      this.progress = 100;
      this.progressText = "Ready";

      setTimeout(() => this.redrawCanvases(), 0);
    } catch (err) {
      console.error(err);
      this.errorMessage =
        "Could not read this audio file. Try MP3, WAV, M4A, AAC, OGG, or FLAC.";
      this.resetAll();
    } finally {
      this.busy = false;
    }
  }

  applyPreset(preset: PresetKey, resetOutput = true): void {
    this.preset = preset;
    const config = this.presets[preset];

    this.gainDb = config.gainDb;

    switch (preset) {
      case "voice":
        this.strength = 68;
        this.enhanceClarity = true;
        this.useLimiter = true;
        this.normalizePeak = true;
        this.ceilingDb = -1;
        break;
      case "podcast":
        this.strength = 78;
        this.enhanceClarity = true;
        this.useLimiter = true;
        this.normalizePeak = true;
        this.ceilingDb = -1;
        break;
      case "music":
        this.strength = 58;
        this.enhanceClarity = true;
        this.useLimiter = true;
        this.normalizePeak = true;
        this.ceilingDb = -1;
        break;
      case "gentle":
        this.strength = 35;
        this.enhanceClarity = false;
        this.useLimiter = true;
        this.normalizePeak = false;
        this.ceilingDb = -1;
        break;
      default:
        this.strength = 60;
        this.enhanceClarity = true;
        this.useLimiter = true;
        this.normalizePeak = true;
        this.ceilingDb = -1;
        break;
    }

    if (resetOutput) this.cleanupOutput();
  }

  async processAudio(): Promise<void> {
    if (!this.sourceBuffer) return;

    this.errorMessage = "";
    this.busy = true;
    this.progress = 8;
    this.progressText = "Building audio chain…";

    try {
      const sourceBuffer = this.sourceBuffer;
      const preset = this.presets[this.preset];

      const OfflineCtx =
        window.OfflineAudioContext ||
        (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
          .webkitOfflineAudioContext;

      if (!OfflineCtx) {
        throw new Error("OfflineAudioContext is not supported in this browser.");
      }

      const offline = new OfflineCtx(
        sourceBuffer.numberOfChannels,
        sourceBuffer.length,
        sourceBuffer.sampleRate
      );

      const src = offline.createBufferSource();
      src.buffer = sourceBuffer;

      let currentNode: AudioNode = src;

      if (this.enhanceClarity || preset.lowShelf !== 0) {
        const lowShelf = offline.createBiquadFilter();
        lowShelf.type = "lowshelf";
        lowShelf.frequency.value = 180;
        lowShelf.gain.value = this.enhanceClarity ? preset.lowShelf : 0;
        currentNode.connect(lowShelf);
        currentNode = lowShelf;
      }

      if (this.enhanceClarity || preset.highShelf !== 0) {
        const highShelf = offline.createBiquadFilter();
        highShelf.type = "highshelf";
        highShelf.frequency.value = 3600;
        highShelf.gain.value = this.enhanceClarity ? preset.highShelf : 0;
        currentNode.connect(highShelf);
        currentNode = highShelf;
      }

      const compressor = offline.createDynamicsCompressor();
      compressor.threshold.value = this.mixNumber(
        preset.threshold - 6,
        preset.threshold + 2,
        this.strength / 100
      );
      compressor.knee.value = 18;
      compressor.ratio.value = this.mixNumber(
        Math.max(1.4, preset.ratio - 1.1),
        preset.ratio + 1.2,
        this.strength / 100
      );
      compressor.attack.value = preset.attack;
      compressor.release.value = preset.release;

      currentNode.connect(compressor);
      currentNode = compressor;

      const gainNode = offline.createGain();
      gainNode.gain.value = this.dbToGain(this.gainDb);
      currentNode.connect(gainNode);
      currentNode = gainNode;

      if (this.useLimiter) {
        const limiter = offline.createDynamicsCompressor();
        limiter.threshold.value = this.ceilingDb;
        limiter.knee.value = 0;
        limiter.ratio.value = 20;
        limiter.attack.value = 0.0025;
        limiter.release.value = 0.08;
        currentNode.connect(limiter);
        currentNode = limiter;
      }

      currentNode.connect(offline.destination);

      this.progress = 28;
      this.progressText = "Rendering boosted audio…";

      src.start(0);
      const rendered = await offline.startRendering();

      this.progress = 70;
      this.progressText = "Normalizing output…";

      const finalBuffer = this.normalizePeak
        ? this.applyPeakNormalization(rendered, this.ceilingDb)
        : rendered;

      this.outputBuffer = finalBuffer;
      this.outputStats = this.analyzeBuffer(finalBuffer);

      this.progress = 84;
      this.progressText = "Preparing download…";

      this.outputBlob = this.audioBufferToWavBlob(finalBuffer);
      if (this.outputUrl) URL.revokeObjectURL(this.outputUrl);
      this.outputUrl = URL.createObjectURL(this.outputBlob);

      const baseName = (this.inputFile?.name || "audio").replace(/\.[^.]+$/, "");
      this.outputFileName = `${baseName}-boosted.wav`;

      this.progress = 100;
      this.progressText = "Done";

      setTimeout(() => this.redrawCanvases(), 0);
    } catch (err) {
      console.error(err);
      this.errorMessage =
        "Audio boosting failed in the browser. Try a smaller file or another format.";
    } finally {
      this.busy = false;
    }
  }

  downloadOutput(): void {
    if (!this.outputUrl) return;

    const a = document.createElement("a");
    a.href = this.outputUrl;
    a.download = this.outputFileName;
    a.click();
  }

  resetAll(): void {
    this.cleanupOutput();

    if (this.inputUrl) {
      URL.revokeObjectURL(this.inputUrl);
      this.inputUrl = null;
    }

    this.inputFile = null;
    this.sourceBuffer = null;
    this.sourceStats = null;
    this.errorMessage = "";

    if (this.fileInput?.nativeElement) {
      this.fileInput.nativeElement.value = "";
    }

    setTimeout(() => this.redrawCanvases(), 0);
  }

  private cleanupOutput(): void {
    if (this.outputUrl) {
      URL.revokeObjectURL(this.outputUrl);
      this.outputUrl = null;
    }

    this.outputBlob = null;
    this.outputBuffer = null;
    this.outputStats = null;
  }

  private analyzeBuffer(buffer: AudioBuffer): BufferStats {
    let peak = 0;
    let sumSquares = 0;
    let sampleCount = 0;

    for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < data.length; i++) {
        const value = data[i];
        const abs = Math.abs(value);
        if (abs > peak) peak = abs;
        sumSquares += value * value;
        sampleCount++;
      }
    }

    const rms = sampleCount > 0 ? Math.sqrt(sumSquares / sampleCount) : 0;
    return {
      duration: buffer.duration,
      peak,
      peakDb: this.gainToDb(Math.max(peak, 0.000001)),
      rms,
      rmsDb: this.gainToDb(Math.max(rms, 0.000001)),
      sampleRate: buffer.sampleRate,
      channels: buffer.numberOfChannels,
    };
  }

  private applyPeakNormalization(
    buffer: AudioBuffer,
    ceilingDb: number
  ): AudioBuffer {
    const stats = this.analyzeBuffer(buffer);
    const desiredPeak = this.dbToGain(ceilingDb);
    if (stats.peak <= 0) return buffer;

    const scale = desiredPeak / stats.peak;

    for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < data.length; i++) {
        data[i] *= scale;
      }
    }

    return buffer;
  }

  private audioBufferToWavBlob(buffer: AudioBuffer): Blob {
    const numberOfChannels = buffer.numberOfChannels;
    const sampleRate = buffer.sampleRate;
    const format = 1;
    const bitDepth = 16;

    const channelData: Float32Array[] = [];
    for (let ch = 0; ch < numberOfChannels; ch++) {
      channelData.push(buffer.getChannelData(ch));
    }

    const interleaved = this.interleave(channelData, buffer.length);
    const dataLength = interleaved.length * 2;
    const bufferLength = 44 + dataLength;
    const arrayBuffer = new ArrayBuffer(bufferLength);
    const view = new DataView(arrayBuffer);

    this.writeString(view, 0, "RIFF");
    view.setUint32(4, 36 + dataLength, true);
    this.writeString(view, 8, "WAVE");
    this.writeString(view, 12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, format, true);
    view.setUint16(22, numberOfChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * numberOfChannels * (bitDepth / 8), true);
    view.setUint16(32, numberOfChannels * (bitDepth / 8), true);
    view.setUint16(34, bitDepth, true);
    this.writeString(view, 36, "data");
    view.setUint32(40, dataLength, true);

    let offset = 44;
    for (let i = 0; i < interleaved.length; i++, offset += 2) {
      let sample = Math.max(-1, Math.min(1, interleaved[i]));
      sample = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
      view.setInt16(offset, sample, true);
    }

    return new Blob([view], { type: "audio/wav" });
  }

  private interleave(channels: Float32Array[], length: number): Float32Array {
    if (channels.length === 1) return channels[0];

    const result = new Float32Array(length * channels.length);
    let index = 0;

    for (let i = 0; i < length; i++) {
      for (let ch = 0; ch < channels.length; ch++) {
        result[index++] = channels[ch][i];
      }
    }
    return result;
  }

  private writeString(view: DataView, offset: number, value: string): void {
    for (let i = 0; i < value.length; i++) {
      view.setUint8(offset + i, value.charCodeAt(i));
    }
  }

  redrawCanvases(): void {
    this.drawWaveform(this.sourceBuffer, this.sourceCanvas?.nativeElement ?? null, false);
    this.drawWaveform(this.outputBuffer, this.outputCanvas?.nativeElement ?? null, true);
  }

  private drawWaveform(
    buffer: AudioBuffer | null,
    canvas: HTMLCanvasElement | null,
    filled: boolean
  ): void {
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const ratio = Math.max(1, window.devicePixelRatio || 1);
    const width = Math.max(300, Math.floor(canvas.clientWidth || 300));
    const height = Math.max(110, Math.floor(canvas.clientHeight || 110));

    canvas.width = width * ratio;
    canvas.height = height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

    ctx.clearRect(0, 0, width, height);

    const gradient = ctx.createLinearGradient(0, 0, width, 0);
    gradient.addColorStop(0, "rgba(255,153,51,.95)");
    gradient.addColorStop(0.5, "rgba(255,255,255,.95)");
    gradient.addColorStop(1, "rgba(34,197,94,.95)");

    ctx.fillStyle = "rgba(255,255,255,.04)";
    this.roundRect(ctx, 0, 0, width, height, 18);
    ctx.fill();

    const midY = height / 2;

    ctx.strokeStyle = "rgba(255,255,255,.10)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(12, midY);
    ctx.lineTo(width - 12, midY);
    ctx.stroke();

    if (!buffer) {
      ctx.fillStyle = "rgba(255,255,255,.45)";
      ctx.font = "600 14px Inter, system-ui, sans-serif";
      ctx.fillText("Waveform preview appears here", 20, height / 2 + 5);
      return;
    }

    const data = buffer.getChannelData(0);
    const step = Math.ceil(data.length / (width - 24));
    const amp = (height * 0.38);

    ctx.strokeStyle = gradient;
    ctx.lineWidth = 1.4;
    ctx.beginPath();

    for (let x = 0; x < width - 24; x++) {
      let min = 1;
      let max = -1;

      for (let j = 0; j < step; j++) {
        const sample = data[(x * step) + j];
        if (sample === undefined) continue;
        if (sample < min) min = sample;
        if (sample > max) max = sample;
      }

      const y1 = midY + min * amp;
      const y2 = midY + max * amp;

      if (filled) {
        ctx.moveTo(x + 12, y1);
        ctx.lineTo(x + 12, y2);
      } else {
        ctx.moveTo(x + 12, y1);
        ctx.lineTo(x + 12, y2);
      }
    }

    ctx.stroke();
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number
  ): void {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + width, y, x + width, y + height, radius);
    ctx.arcTo(x + width, y + height, x, y + height, radius);
    ctx.arcTo(x, y + height, x, y, radius);
    ctx.arcTo(x, y, x + width, y, radius);
    ctx.closePath();
  }

  formatBytes(bytes: number): string {
    if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
    const units = ["B", "KB", "MB", "GB"];
    const power = Math.min(
      Math.floor(Math.log(bytes) / Math.log(1024)),
      units.length - 1
    );
    const value = bytes / Math.pow(1024, power);
    return `${value.toFixed(value >= 10 || power === 0 ? 0 : 1)} ${units[power]}`;
  }

  formatDuration(seconds: number): string {
    if (!Number.isFinite(seconds) || seconds <= 0) return "00:00";
    const total = Math.round(seconds);
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  dbToGain(db: number): number {
    return Math.pow(10, db / 20);
  }

  gainToDb(gain: number): number {
    return 20 * Math.log10(gain);
  }

  mixNumber(min: number, max: number, t: number): number {
    return min + (max - min) * Math.max(0, Math.min(1, t));
  }

  getPeakLabel(stats: BufferStats | null): string {
    if (!stats) return "—";
    return `${stats.peakDb.toFixed(1)} dB`;
  }

  getRmsLabel(stats: BufferStats | null): string {
    if (!stats) return "—";
    return `${stats.rmsDb.toFixed(1)} dB`;
  }
}