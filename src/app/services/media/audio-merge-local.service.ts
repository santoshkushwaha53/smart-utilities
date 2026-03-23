import { Injectable } from "@angular/core";
import { WavExportService } from "./wav-export.service";

export interface LocalMergeResult {
  blob: Blob;
  url: string;
  fileName: string;
  mimeType: string;
}

export interface AudioMergeOptions {
  crossfadeSec: number;
  onProgress?: (percent: number, label: string) => void;
}

@Injectable({ providedIn: "root" })
export class AudioMergeLocalService {
  constructor(private wavExportService: WavExportService) {}

  async merge(files: File[], options: AudioMergeOptions): Promise<LocalMergeResult> {
    if (!files.length) {
      throw new Error("Please add audio files first.");
    }

    const crossfadeSec = Math.max(0, options.crossfadeSec || 0);
    options.onProgress?.(5, "Preparing audio engine...");

    const decodeContext = new AudioContext({ sampleRate: 48000 });
    try {
      const buffers: AudioBuffer[] = [];

      for (let i = 0; i < files.length; i++) {
        options.onProgress?.(
          10 + Math.round((i / Math.max(1, files.length)) * 30),
          `Decoding track ${i + 1} of ${files.length}...`
        );

        const arrayBuffer = await files[i].arrayBuffer();
        const decoded = await decodeContext.decodeAudioData(arrayBuffer.slice(0));
        buffers.push(decoded);
      }

      const sampleRate = decodeContext.sampleRate;
      const channelCount = Math.max(1, ...buffers.map((b) => b.numberOfChannels));
      const safeFade = this.getSafeCrossfade(buffers, crossfadeSec);

      let totalDuration = 0;
      buffers.forEach((buffer, index) => {
        totalDuration += buffer.duration;
        if (index > 0) totalDuration -= safeFade;
      });

      options.onProgress?.(45, "Building merged timeline...");

      const offlineContext = new OfflineAudioContext(
        channelCount,
        Math.ceil(totalDuration * sampleRate),
        sampleRate
      );

      let cursor = 0;
      let previousGain: GainNode | null = null;

      for (let i = 0; i < buffers.length; i++) {
        const source = offlineContext.createBufferSource();
        source.buffer = buffers[i];

        const gain = offlineContext.createGain();
        source.connect(gain).connect(offlineContext.destination);

        if (i === 0 || safeFade <= 0) {
          gain.gain.setValueAtTime(1, cursor);
          source.start(cursor);
          cursor += buffers[i].duration;
        } else {
          const startAt = Math.max(0, cursor - safeFade);

          gain.gain.setValueAtTime(0, startAt);
          gain.gain.linearRampToValueAtTime(1, startAt + safeFade);

          previousGain?.gain.setValueAtTime(1, startAt);
          previousGain?.gain.linearRampToValueAtTime(0, startAt + safeFade);

          source.start(startAt);
          cursor = startAt + buffers[i].duration;
        }

        previousGain = gain;
      }

      options.onProgress?.(60, "Rendering final audio...");
      const renderPromise = offlineContext.startRendering();

      let fakeProgress = 60;
      const timer = window.setInterval(() => {
        fakeProgress = Math.min(92, fakeProgress + 2);
        options.onProgress?.(fakeProgress, "Rendering final audio...");
      }, 350);

      const renderedBuffer = await renderPromise;
      window.clearInterval(timer);

      options.onProgress?.(96, "Preparing WAV download...");
      const blob = this.wavExportService.audioBufferToWavBlob(renderedBuffer);
      const url = URL.createObjectURL(blob);

      return {
        blob,
        url,
        fileName: "merged-audio.wav",
        mimeType: "audio/wav",
      };
    } finally {
      await decodeContext.close();
    }
  }

  private getSafeCrossfade(buffers: AudioBuffer[], requested: number): number {
    if (requested <= 0 || buffers.length < 2) return 0;

    const minDuration = Math.min(...buffers.map((b) => b.duration).filter((d) => d > 0));
    if (!Number.isFinite(minDuration)) return 0;

    return Number(Math.min(requested, 1.2, minDuration / 3).toFixed(2));
  }
}