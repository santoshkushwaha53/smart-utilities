/** Downloads the voice model once, keeps it in the browser's cache and speaks text off the main thread. */
import * as ort from "onnxruntime-web/wasm";
import { studioTextToIds } from "./ninada/studio_g2p.js";
import { Part, parts as textParts } from "./pause";
import { applyAge, modelSpeed } from "./age";
import { byLanguage, trimQuiet } from "./english";
import { MODELS, ModelFile, ModelId, ninadaFile, voiceUrl } from "./voice-catalog";

const CACHE = "voice-model-v1";
ort.env.wasm.wasmPaths = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ort.env.versions.web}/dist/`;

type Sessions = { duration: ort.InferenceSession; encoder: ort.InferenceSession; estimator: ort.InferenceSession; vocoder: ort.InferenceSession };
let loaded: ModelId | null = null;
let s: Sessions | null = null;
const small_ = new Map<string, ort.InferenceSession>();
let config: { ae: { sample_rate: number; base_chunk_size: number }; ttl: { chunk_compress_factor: number; latent_dim: number } };
let indexer: number[];
const voices = new Map<string, { ttl: ort.Tensor; dp: ort.Tensor }>();

const say = (message: unknown, transfer: Transferable[] = []) => postMessage(message, { transfer });

async function file(f: ModelFile, progress: (bytes: number) => void): Promise<ArrayBuffer> {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(f.url);
  if (hit) {
    const data = await hit.arrayBuffer();
    if (data.byteLength === f.bytes) {
      progress(f.bytes);
      return data;
    }
  }
  const res = await fetch(f.url);
  if (!res.ok || !res.body) throw new Error(`download ${res.status}`);
  const data = new Uint8Array(f.bytes);
  const reader = res.body.getReader();
  let at = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (at + value.length > f.bytes) throw new Error("download size");
    data.set(value, at);
    at += value.length;
    progress(value.length);
  }
  if (at !== f.bytes) throw new Error("download incomplete");
  // a full disk or private window must not stop this visit from working
  await cache.put(f.url, new Response(data)).catch(() => say({ type: "uncached" }));
  return data.buffer;
}

/** only one voice stays in memory: phones run out quickly */
async function release() {
  loaded = null;
  if (s) await Promise.all(Object.values(s).map((x) => x.release()));
  s = null;
  await releaseSmall();
}

/** frees the small voices, except the ones named */
async function releaseSmall(...keep: string[]) {
  for (const [key, session] of small_) {
    if (keep.includes(key)) continue;
    small_.delete(key);
    await session.release();
  }
}

/** one Indian voice, plus the English voice when the text mixes the two */
async function loadNinada(key: string) {
  if (small_.has(key)) return;
  const f = ninadaFile(key);
  let have = 0, shown = -1;
  const data = await file(f, (n) => {
    have += n;
    const pct = Math.floor((have / f.bytes) * 100);
    if (pct !== shown) say({ type: "progress", pct: (shown = pct) });
  });
  small_.set(key, await ort.InferenceSession.create(new Uint8Array(data), { executionProviders: ["wasm"] }));
}

async function speakNinada(text: string, key: string, speed: number): Promise<Float32Array> {
  const { code } = ninadaFile(key);
  const ids = studioTextToIds(text, code).studioIds;
  // rate, then the two noise amounts the model's authors use
  const scales = new Float32Array([1.05 / speed, code === "en" ? 0.56 : 0.4, code === "en" ? 0.6 : 0]);
  const out = await small_.get(key)!.run({
    input_ids: new ort.Tensor("int64", BigInt64Array.from(ids, (i) => BigInt(i)), [1, ids.length]),
    scales: new ort.Tensor("float32", scales, [3]),
  });
  return out["waveform"].data as Float32Array;
}

async function load(id: ModelId) {
  if (loaded === id) return;
  await release();
  const m = MODELS.find((x) => x.id === id)!;
  const total = Object.values(m.files).reduce((n, f) => n + f.bytes, 0);
  let have = 0, shown = -1;
  const progress = (n: number) => {
    have += n;
    const pct = Math.floor((have / total) * 100);
    if (pct !== shown) say({ type: "progress", pct: (shown = pct) });
  };
  const json = async (f: ModelFile) => JSON.parse(new TextDecoder().decode(await file(f, progress)));
  config = await json(m.files.config);
  indexer = await json(m.files.indexer);
  const session = async (f: ModelFile) => ort.InferenceSession.create(new Uint8Array(await file(f, progress)), { executionProviders: ["wasm"] });
  s = {
    duration: await session(m.files.duration),
    encoder: await session(m.files.encoder),
    estimator: await session(m.files.estimator),
    vocoder: await session(m.files.vocoder),
  };
  loaded = id;
}

async function voice(id: string) {
  let v = voices.get(id);
  if (!v) {
    const cache = await caches.open(CACHE);
    let res = await cache.match(voiceUrl(id));
    if (!res) {
      res = await fetch(voiceUrl(id));
      if (!res.ok) throw new Error(`voice ${res.status}`);
      await cache.put(voiceUrl(id), res.clone()).catch(() => {});
    }
    const j = await res.json();
    const tensor = (t: { data: unknown[]; dims: number[] }) => new ort.Tensor("float32", Float32Array.from((t.data as number[][][]).flat(2)), t.dims);
    voices.set(id, (v = { ttl: tensor(j.style_ttl), dp: tensor(j.style_dp) }));
  }
  return v;
}

/** same clean-up as the official web example */
function prepare(text: string): string {
  let t = text.normalize("NFKD").replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F1E6}-\u{1F1FF}]+/gu, "")
    .replace(/[–‑—]/g, "-").replace(/[\u201C\u201D]/g, '"').replace(/[\u2018\u2019´`]/g, "'")
    .replace(/[_\[\]|/#→←]/g, " ").replace(/[♥☆♡©\\]/g, "").replace(/@/g, " at ")
    .replace(/ ([,.!?;:'])/g, "$1").replace(/\s+/g, " ").trim();
  if (t && !/[.!?;:,'")\]}…。」』】〉》›»।]$/.test(t)) t += ".";
  return t;
}

/** sentences grouped into pieces the model handles well */
function pieces(text: string, max: number): string[] {
  const out: string[] = [];
  for (const sentence of text.split(/(?<=[.!?।。！？])\s*|\n+/).map((x) => x.trim()).filter(Boolean)) {
    const words = sentence.length > max ? sentence.match(new RegExp(`.{1,${max}}(\\s|$)|.{1,${max}}`, "g"))! : [sentence];
    for (const w of words) {
      const last = out.length - 1;
      if (last >= 0 && out[last].length + w.length < max) out[last] += " " + w.trim();
      else out.push(w.trim());
    }
  }
  return out;
}

async function speakPiece(text: string, lang: string, v: { ttl: ort.Tensor; dp: ort.Tensor }, speed: number): Promise<Float32Array> {
  const chars = Array.from(`<${lang}>${text}</${lang}>`);
  const ids = BigInt64Array.from(chars, (c) => BigInt(indexer[c.codePointAt(0)!] ?? -1));
  const textIds = new ort.Tensor("int64", ids, [1, ids.length]);
  const textMask = new ort.Tensor("float32", new Float32Array(ids.length).fill(1), [1, 1, ids.length]);
  const seconds = ((await s!.duration.run({ text_ids: textIds, style_dp: v.dp, text_mask: textMask }))["duration"].data as Float32Array)[0] / speed;
  const emb = (await s!.encoder.run({ text_ids: textIds, style_ttl: v.ttl, text_mask: textMask }))["text_emb"];

  const samples = Math.floor(seconds * config.ae.sample_rate);
  const chunk = config.ae.base_chunk_size * config.ttl.chunk_compress_factor;
  const length = Math.ceil(samples / chunk);
  const dims = [1, config.ttl.latent_dim * config.ttl.chunk_compress_factor, length];
  const noise = Float32Array.from({ length: dims[1] * length }, () => Math.sqrt(-2 * Math.log(Math.max(1e-4, Math.random()))) * Math.cos(2 * Math.PI * Math.random()));
  let latent: ort.Tensor = new ort.Tensor("float32", noise, dims);
  const latentMask = new ort.Tensor("float32", new Float32Array(length).fill(1), [1, 1, length]);
  const STEPS = 8;
  const total = new ort.Tensor("float32", new Float32Array([STEPS]), [1]);
  for (let step = 0; step < STEPS; step++) {
    latent = (await s!.estimator.run({
      noisy_latent: latent, text_emb: emb, style_ttl: v.ttl, latent_mask: latentMask, text_mask: textMask,
      current_step: new ort.Tensor("float32", new Float32Array([step]), [1]), total_step: total,
    }))["denoised_latent"];
  }
  const wav = (await s!.vocoder.run({ latent }))["wav_tts"].data as Float32Array;
  return wav.slice(0, samples);
}

addEventListener("message", async ({ data }) => {
  try {
    const small = String(data.model).startsWith("n:");
    const english: string | undefined = small ? data.english : undefined;
    if (small) {
      if (s) await release();
      await releaseSmall(data.model, english ?? "");
      await loadNinada(data.model);
      if (english) await loadNinada(english);
    } else await load(data.model);
    if (data.type === "load") return say({ type: "ready", model: data.model });
    const v = small ? null : await voice(data.voice);
    const rate = small ? 24000 : config.ae.sample_rate;
    const max = small ? 180 : data.lang === "ja" || data.lang === "ko" ? 120 : 300;
    const jobs = textParts(data.text).flatMap((part): Part[] =>
      "seconds" in part ? [part] : pieces(part.text, max).map((p) => (small ? p : prepare(p))).filter(Boolean).map((text) => ({ text })));
    const of = jobs.filter((j) => "text" in j).length;
    const sound: Float32Array[] = [];
    let done = 0, spoke = false;
    for (const job of jobs) {
      if ("seconds" in job) {
        sound.push(new Float32Array(Math.round(job.seconds * rate)));
        spoke = false;
        continue;
      }
      say({ type: "speaking", model: data.model, done, of });
      // a short breath between sentences, unless the writer asked for a pause there
      if (spoke) sound.push(new Float32Array(Math.floor(rate * 0.3)));
      const speed = modelSpeed(data.speed, data.age);
      let spoken: Float32Array;
      if (!small) spoken = await speakPiece(job.text, data.lang, v!, speed);
      else if (!english) spoken = await speakNinada(job.text, data.model, speed);
      else {
        const runs: Float32Array[] = [];
        for (const run of byLanguage(job.text)) {
          if (runs.length) runs.push(new Float32Array(Math.floor(rate * 0.06)));
          // the English voice swallows lone words unless they end with a stop and are said a little slower
          const sound = run.english ? await speakNinada(`${run.text}.`, english, speed / 1.2) : await speakNinada(run.text, data.model, speed);
          runs.push(trimQuiet(sound, rate));
        }
        spoken = new Float32Array(runs.reduce((n, p) => n + p.length, 0));
        runs.reduce((at, p) => (spoken.set(p, at), at + p.length), 0);
      }
      sound.push(applyAge(spoken, rate, data.age));
      done++;
      spoke = true;
    }
    const all = new Float32Array(sound.reduce((n, p) => n + p.length, 0));
    sound.reduce((at, p) => (all.set(p, at), at + p.length), 0);
    say({ type: "audio", samples: all, rate }, [all.buffer]);
  } catch (e) {
    say({ type: "error", message: String((e as Error)?.message ?? e) });
  }
});
