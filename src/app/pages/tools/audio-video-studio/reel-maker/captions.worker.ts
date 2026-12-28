/// <reference lib="webworker" />
import { CaptionLang, MODELS, RATE, Word, WorkerReply, WorkerRequest, findSpeech, packSpeech, spreadWords, unpackWord } from "./captions";

// Loaded only when someone asks for captions. Kept out of package.json because the npm package
// also installs large native Node binaries that the site never uses.
const LIB = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js";

let current: { lang: CaptionLang; run: any } | null = null;
const send = (m: WorkerReply) => postMessage(m);

async function load(lang: CaptionLang): Promise<any> {
  if (current?.lang === lang) return current.run;
  await current?.run.dispose?.();
  current = null;

  const model = MODELS[lang];
  const { pipeline } = await import(/* @vite-ignore */ LIB);
  const files = new Map<string, number>();
  const total = model.megabytes * 1_000_000;
  send({ type: "download", loaded: 0, total });
  const run = await pipeline("automatic-speech-recognition", model.id, {
    revision: model.revision,
    dtype: model.dtype,
    device: "wasm",
    progress_callback: (p: any) => {
      if (p.status !== "progress") return;
      files.set(p.file, p.loaded);
      const loaded = [...files.values()].reduce((a, b) => a + b, 0);
      send({ type: "download", loaded: Math.min(loaded, total), total });
    },
  });
  current = { lang, run };
  return run;
}

async function transcribe({ audio, lang }: WorkerRequest): Promise<Word[]> {
  const parts = findSpeech(audio);
  if (!parts.length) return [];
  const run = await load(lang);
  const model = MODELS[lang];
  const words: Word[] = [];
  const packs = packSpeech(audio, parts);
  const total = packs.length;
  let done = 0;

  for (const pack of packs) {
    send({ type: "work", done, total });
    const len = pack.audio.length / RATE;
    const out = await run(pack.audio, {
      ...model.options,
      ...(model.wordTimes ? { return_timestamps: "word" } : {}),
    });
    const clean = (t: string) => t.replace(/[[(（*♪].*?[\])）*♪]/g, "").trim();

    let found: Word[] = [];
    if (model.wordTimes) {
      for (const c of out.chunks as { text: string; timestamp: [number, number | null] }[]) {
        const text = clean(c.text);
        if (!text) continue;
        const start = Math.min(len, Math.max(0, c.timestamp[0]));
        // The last word's end can come back empty or 0.
        const end = c.timestamp[1] && c.timestamp[1] > start ? c.timestamp[1] : start + 0.5;
        found.push({ text, start, end: Math.min(len, end) });
      }
    } else {
      found = spreadWords(clean(out.text), 0.15, len - 0.3);
    }
    words.push(...found.map((x) => unpackWord(x, pack.pieces)));
    done++;
  }
  send({ type: "work", done: total, total });
  return words;
}

addEventListener("message", async ({ data }: MessageEvent<WorkerRequest>) => {
  try {
    send({ type: "result", words: await transcribe(data) });
  } catch (e) {
    send({ type: "error", message: e instanceof Error ? e.message : String(e) });
  }
});
