/// <reference lib="dom" />
/**
 * Shared encoding helpers for the Audio + Video Studio.
 *
 * Instagram, WhatsApp, iPhones and most phone galleries need H.264 video with
 * AAC audio in an .mp4. MediaRecorder gives WebM, and copying its Opus audio
 * into an .mp4 yields files that play silently or get rejected. Everything that
 * exports "MP4" must therefore go through here.
 *
 * AAC (missing in Firefox and Linux Chrome) and MP3 (missing everywhere) fall
 * back to WASM encoders, downloaded only when needed.
 */
export type AudioFileFormat = "mp3" | "m4a" | "wav" | "ogg";

let aacReady: Promise<void> | null = null;
let mp3Ready: Promise<void> | null = null;

export function ensureAacEncoder(): Promise<void> {
  return (aacReady ??= (async () => {
    const { canEncodeAudio } = await import("mediabunny");
    if (await canEncodeAudio("aac", { numberOfChannels: 2, sampleRate: 48000, bitrate: 128_000 })) return;
    (await import("@mediabunny/aac-encoder")).registerAacEncoder();
  })().catch((e) => {
    aacReady = null;
    throw e;
  }));
}

export function ensureMp3Encoder(): Promise<void> {
  return (mp3Ready ??= (async () => {
    const { canEncodeAudio } = await import("mediabunny");
    if (await canEncodeAudio("mp3")) return;
    (await import("@mediabunny/mp3-encoder")).registerMp3Encoder();
  })().catch((e) => {
    mp3Ready = null;
    throw e;
  }));
}

/** Re-encode any browser-readable video to a phone/Instagram-safe MP4 (H.264 + AAC, constant fps). */
export async function toShareableMp4(
  blob: Blob,
  opts: { fps?: number; videoBitrate?: number; onProgress?: (ratio: number) => void } = {}
): Promise<Blob> {
  const mb = await import("mediabunny");
  await ensureAacEncoder();

  const input = new mb.Input({ source: new mb.BlobSource(blob), formats: mb.ALL_FORMATS });
  try {
    const target = new mb.BufferTarget();
    const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: "in-memory" }), target });
    const conversion = await mb.Conversion.init({
      input,
      output,
      video: {
        codec: "avc",
        frameRate: opts.fps ?? 30,
        bitrate: opts.videoBitrate ?? 8_000_000,
        forceTranscode: true,
      },
      audio: { codec: "aac", bitrate: 160_000 },
    });

    const lost = conversion.discardedTracks.filter((t) => t.reason !== "discarded_by_user");
    if (!conversion.isValid || lost.length) {
      throw new Error("This browser cannot create an MP4. Please use the latest Chrome, Edge or Safari.");
    }

    conversion.onProgress = (p) => opts.onProgress?.(p);
    await conversion.execute();
    return new Blob([target.buffer!], { type: "video/mp4" });
  } finally {
    input.dispose();
  }
}

/** Encode decoded audio to a real MP3 / M4A / WAV / OGG file, faster than realtime. */
export async function encodeAudio(buffer: AudioBuffer, format: AudioFileFormat, bitrate = 192_000): Promise<Blob> {
  const mb = await import("mediabunny");
  if (format === "mp3") await ensureMp3Encoder();
  if (format === "m4a") await ensureAacEncoder();

  const spec = {
    mp3: { make: () => new mb.Mp3OutputFormat(), codec: "mp3", mime: "audio/mpeg" },
    m4a: { make: () => new mb.Mp4OutputFormat({ fastStart: "in-memory" }), codec: "aac", mime: "audio/mp4" },
    wav: { make: () => new mb.WavOutputFormat(), codec: "pcm-s16", mime: "audio/wav" },
    ogg: { make: () => new mb.OggOutputFormat(), codec: "opus", mime: "audio/ogg" },
  } as const;
  const { make, codec, mime } = spec[format];

  const target = new mb.BufferTarget();
  const output = new mb.Output({ format: make(), target });
  const source = new mb.AudioBufferSource({ codec, bitrate });
  output.addAudioTrack(source);
  await output.start();
  await source.add(buffer);
  await output.finalize();
  return new Blob([target.buffer!], { type: mime });
}

/** Linear fade and slice of an AudioBuffer. */
export function sliceAudio(src: AudioBuffer, start: number, end: number, fadeIn = 0, fadeOut = 0): AudioBuffer {
  const rate = src.sampleRate;
  const from = Math.max(0, Math.floor(start * rate));
  const to = Math.min(src.length, Math.ceil(end * rate));
  const length = Math.max(1, to - from);
  const out = new AudioBuffer({ length, numberOfChannels: src.numberOfChannels, sampleRate: rate });
  const inN = Math.min(length, Math.round(fadeIn * rate));
  const outN = Math.min(length, Math.round(fadeOut * rate));
  for (let c = 0; c < src.numberOfChannels; c++) {
    const d = out.getChannelData(c);
    d.set(src.getChannelData(c).subarray(from, to));
    for (let i = 0; i < inN; i++) d[i] *= i / inN;
    for (let i = 0; i < outN; i++) d[length - 1 - i] *= i / outN;
  }
  return out;
}

export function saveBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
