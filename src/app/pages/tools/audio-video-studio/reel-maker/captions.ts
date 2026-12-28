/** Automatic captions: shared types and the pure logic, kept apart from the page and the worker. */

export type CaptionLang = "en" | "hinglish" | "hi";

export type Word = { text: string; start: number; end: number };

/** Times are in seconds of the ORIGINAL clip, so trimming and reordering never breaks them. */
export type Cue = { id: number; clipId: number; start: number; end: number; text: string; words: Word[] };

export type WorkerRequest = { audio: Float32Array; lang: CaptionLang };
export type WorkerReply =
  | { type: "download"; loaded: number; total: number }
  | { type: "work"; done: number; total: number }
  | { type: "result"; words: Word[] }
  | { type: "error"; message: string };

export const RATE = 16000;

export type SpeechModel = {
  id: string;
  /** Pinned so a change to the model repository can never change what visitors run. */
  revision: string;
  dtype: "q8";
  megabytes: number;
  wordTimes: boolean;
  options: Record<string, unknown>;
};

/** Chosen by testing on recorded speech: plain Whisper base writes Hindi in Urdu script. */
export const MODELS: Record<CaptionLang, SpeechModel> = {
  en: {
    id: "onnx-community/whisper-base_timestamped",
    revision: "608c49e61301901684bc36cac8f74b95ff6b5a8e",
    dtype: "q8",
    megabytes: 80,
    wordTimes: true,
    options: { language: "en", task: "transcribe" },
  },
  hinglish: {
    id: "ishaan-g/whisper-hinglish-swift_timestamped",
    revision: "eb0fe25c3aba1799633033ad4a58ef0cad877606",
    dtype: "q8",
    megabytes: 80,
    wordTimes: true,
    options: { language: "en", task: "transcribe" },
  },
  hi: {
    id: "onnx-community/whisper-hindi-small-ONNX",
    revision: "af7e93b780198dec2a4867887c03912ac3cbae31",
    // The q4 files are 25% smaller but over twice as slow in browsers.
    dtype: "q8",
    megabytes: 410,
    wordTimes: false,
    options: { max_new_tokens: 220 },
  },
};

const FRAME = Math.round(RATE * 0.03);

/**
 * Finds the spoken parts, as [from, to) samples of at most 25 s.
 * Whisper stops early at pauses and invents words in silence, so it only ever gets speech.
 */
export function findSpeech(audio: Float32Array): [number, number][] {
  const n = Math.ceil(audio.length / FRAME);
  if (!n) return [];
  const level = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    const end = Math.min(audio.length, (i + 1) * FRAME);
    for (let j = i * FRAME; j < end; j++) sum += audio[j] * audio[j];
    level[i] = Math.sqrt(sum / Math.max(1, end - i * FRAME));
  }
  const sorted = Float32Array.from(level).sort();
  const quiet = sorted[Math.floor(n * 0.1)];
  const loud = sorted[Math.floor(n * 0.95)];
  if (loud < 0.0008) return [];
  // Follows the clip's own background noise, so a quiet speaker next to a loud one is still found.
  const limit = Math.max(0.0004, Math.min(quiet * 3, loud * 0.25));

  const secs = (s: number) => Math.round((s * RATE) / FRAME);
  const parts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    if (level[i] < limit) continue;
    const last = parts.at(-1);
    if (last && i - last[1] < secs(0.6)) last[1] = i + 1;
    else parts.push([i, i + 1]);
  }

  const out: [number, number][] = [];
  for (let [from, to] of parts) {
    if (to - from < secs(0.15)) continue;
    from = Math.max(0, from - secs(0.2), (out.at(-1)?.[1] ?? 0) / FRAME);
    to = Math.min(n, to + secs(0.25));
    while (to - from > secs(25)) {
      let cut = from + secs(15);
      for (let i = cut; i < from + secs(25); i++) if (level[i] < level[cut]) cut = i;
      out.push([from * FRAME, cut * FRAME]);
      from = cut;
    }
    out.push([from * FRAME, Math.min(audio.length, to * FRAME)]);
  }
  return out;
}

export type Pack = {
  audio: Float32Array;
  /** Where each stretch of packed audio came from, in samples. */
  pieces: { packed: number; source: number; length: number }[];
};

/**
 * Joins spoken parts into windows of at most 28 s, with silences removed and volume evened out.
 * Whisper always processes a full 30 s, so this is several times faster than one run per sentence.
 */
export function packSpeech(audio: Float32Array, parts: [number, number][]): Pack[] {
  const gap = Math.round(RATE * 0.12);
  const groups: [number, number][][] = [];
  let size = 0;
  for (const p of parts) {
    const len = p[1] - p[0] + gap;
    if (!groups.length || size + len > RATE * 28) {
      groups.push([]);
      size = 0;
    }
    groups.at(-1)!.push(p);
    size += len;
  }
  return groups.map((group) => {
    const out = new Float32Array(group.reduce((n, [a, b]) => n + b - a + gap, 0));
    const pieces: Pack["pieces"] = [];
    let at = 0;
    for (const [a, b] of group) {
      let peak = 0;
      for (let i = a; i < b; i++) peak = Math.max(peak, Math.abs(audio[i]));
      const gain = peak ? Math.min(60, 0.6 / peak) : 1;
      for (let i = a; i < b; i++) out[at + i - a] = audio[i] * gain;
      pieces.push({ packed: at, source: a, length: b - a });
      at += b - a + gap;
    }
    return { audio: out, pieces };
  });
}

/** Moves a word from packed time back to clip time. Both in seconds. */
export function unpackWord(w: Word, pieces: Pack["pieces"]): Word {
  const middle = ((w.start + w.end) / 2) * RATE;
  const p = [...pieces].reverse().find((x) => middle >= x.packed) ?? pieces[0];
  const map = (t: number) => (p.source + Math.min(p.length, Math.max(0, t * RATE - p.packed))) / RATE;
  const start = map(w.start);
  return { text: w.text, start, end: Math.max(map(w.end), start + 0.05) };
}

/** Spreads text over a time range by word length, for models without word times and for edited text. */
export function spreadWords(text: string, start: number, end: number): Word[] {
  const parts = text.split(/\s+/).filter(Boolean);
  const weight = parts.map((p) => p.length + 1.5);
  const total = weight.reduce((a, b) => a + b, 0) || 1;
  let at = start;
  return parts.map((t, i) => {
    const w = { text: t, start: at, end: at + ((end - start) * weight[i]) / total };
    at = w.end;
    return w;
  });
}

/** Groups words into short on-screen captions. */
export function makeCues(words: Word[], clipId: number, maxWords: number, nextId: () => number): Cue[] {
  const cues: Cue[] = [];
  let group: Word[] = [];
  const flush = () => {
    if (group.length) {
      cues.push({
        id: nextId(),
        clipId,
        start: group[0].start,
        end: group.at(-1)!.end,
        text: group.map((w) => w.text).join(" "),
        words: group,
      });
    }
    group = [];
  };
  for (const w of words) {
    const prev = group.at(-1);
    const chars = group.reduce((n, x) => n + x.text.length + 1, w.text.length);
    if (prev && (group.length >= maxWords || chars > maxWords * 9 || w.start - prev.end > 0.6 || /[.!?।]$/.test(prev.text))) flush();
    group.push(w);
  }
  flush();
  // Hold each caption until the next one, so text does not flicker off between words.
  cues.forEach((c, i) => {
    const next = cues[i + 1]?.start ?? Infinity;
    c.end = Math.min(next, Math.max(c.end + (next - c.end < 0.5 ? 0.5 : 0.25), c.start + 0.6));
  });
  return cues;
}

export function toSrt(cues: { start: number; end: number; text: string }[]): string {
  const f = (s: number) => {
    const ms = Math.max(0, Math.round(s * 1000));
    const p = (n: number, l = 2) => String(n).padStart(l, "0");
    return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
  };
  return cues.map((c, i) => `${i + 1}\n${f(c.start)} --> ${f(c.end)}\n${c.text}\n`).join("\n");
}
