import { Component, OnDestroy, computed, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterLink } from "@angular/router";

import { INDIAN_LANGUAGES, INDIAN_NAME_LANGS, MODEL_TAG, OTHER_LANGUAGES, LANGUAGES, NINADA_VOICES, SCRIPTS, ninadaFile, LICENSE_URL, MODELS, ModelId, PACES, VOICES, megabytes, recommended } from "./voice-catalog";

const CACHE = "voice-model-v1";
const CHOICE = "voice-model-choice";

@Component({
  standalone: true,
  selector: "app-text-to-voice",
  imports: [FormsModule, RouterLink],
  templateUrl: "./text-to-voice.page.html",
  styleUrls: ["./text-to-voice.page.scss"],
})
export class TextToVoicePage implements OnDestroy {
  readonly models = MODELS.map((m) => ({ ...m, mb: megabytes(m) }));
  readonly voices = VOICES;
  readonly indianNameLangs = INDIAN_NAME_LANGS;
  readonly paces = PACES;
  readonly indianLanguages = INDIAN_LANGUAGES;
  readonly otherLanguages = OTHER_LANGUAGES;
  readonly license = LICENSE_URL;
  readonly suggested = recommended();
  readonly supported = typeof Worker !== "undefined" && typeof caches !== "undefined" && typeof WebAssembly !== "undefined";
  readonly max = 2000;

  readonly model = signal<ModelId>(this.suggested);
  readonly saved = signal<string[]>([]);
  readonly ready = signal<string | null>(null);
  readonly pct = signal<number | null>(null);
  readonly working = signal("");
  readonly error = signal("");
  readonly audio = signal<{ url: string; file: File } | null>(null);
  readonly busy = computed(() => this.pct() !== null || !!this.working());

  text = "";
  lang = "hi";
  voice = "F1";
  speed = PACES[1].speed;

  private worker: Worker | null = null;

  constructor() {
    try {
      const kept = localStorage.getItem(CHOICE);
      if (kept === "light" || kept === "best") this.model.set(kept);
    } catch {
      /* private mode */
    }
    const phoneLang = navigator.language.slice(0, 2);
    // Hindi unless the device is set to another language from the Indian group
    if (INDIAN_LANGUAGES.some((l) => l[0] === phoneLang) && phoneLang !== "en") this.lang = phoneLang;
    this.findSaved();
  }

  ngOnDestroy(): void {
    this.worker?.terminate();
    this.dropAudio();
  }

  get current() {
    return this.models.find((m) => m.id === this.model())!;
  }

  /** true when the chosen language uses the small per-language voices */
  get small() {
    return this.lang in NINADA_VOICES;
  }

  /** what has to be on the device to speak with the current choices */
  get key(): string {
    return this.small ? `n:${this.lang}:${this.voice[0]}` : this.model();
  }

  get smallMb() {
    return Math.round(ninadaFile(this.key).bytes / 1e6);
  }

  get languageName() {
    return LANGUAGES.find((l) => l[0] === this.lang)![1].split(" · ")[0].replace(" (beta)", "");
  }

  private async findSaved() {
    if (!this.supported) return;
    const cache = await caches.open(CACHE);
    const out: string[] = [];
    for (const m of MODELS) {
      if ((await Promise.all(Object.values(m.files).map((f) => cache.match(f.url)))).every(Boolean)) out.push(m.id);
    }
    for (const lang of Object.keys(NINADA_VOICES)) {
      for (const g of ["F", "M"]) if (await cache.match(ninadaFile(`n:${lang}:${g}`).url)) out.push(`n:${lang}:${g}`);
    }
    this.saved.set(out);
  }

  pick(id: ModelId) {
    this.model.set(id);
    this.error.set("");
    try {
      localStorage.setItem(CHOICE, id);
    } catch {
      /* private mode */
    }
  }

  private engine(): Worker {
    if (this.worker) return this.worker;
    const w = new Worker(new URL("./voice.worker", import.meta.url), { type: "module" });
    w.onmessage = ({ data }) => {
      if (data.type === "progress") this.pct.set(data.pct);
      else if (data.type === "ready") this.done(data.model);
      else if (data.type === "speaking") {
        this.done(data.model);
        this.working.set(data.of > 1 ? `Making part ${data.done + 1} of ${data.of}…` : "Making your audio…");
      } else if (data.type === "audio") this.finish(data.samples, data.rate);
      else if (data.type === "uncached") this.error.set("Your browser would not keep the voice, so it will download again next time.");
      else if (data.type === "error") this.fail(data.message);
    };
    w.onerror = () => this.fail("stopped");
    return (this.worker = w);
  }

  private done(id: string) {
    this.ready.set(id);
    if (this.pct() !== null) this.findSaved();
    this.pct.set(null);
  }

  private fail(message: string) {
    this.pct.set(null);
    this.working.set("");
    this.ready.set(null);
    this.worker?.terminate();
    this.worker = null;
    this.error.set(
      /download|voice \d|fetch|network/i.test(message)
        ? "The download did not finish. Check your internet and try again."
        : "This device could not run the voice. Close other tabs, or choose Light, and try again."
    );
  }

  download() {
    this.error.set("");
    this.pct.set(0);
    this.engine().postMessage({ type: "load", model: this.key });
  }

  make(text = this.text) {
    if (this.busy() || !text.trim()) return;
    this.error.set("");
    const script = SCRIPTS[this.lang];
    if (script && (text.match(script)?.length ?? 0) <= (text.match(/[a-z]|(?!\s)\p{L}/giu)?.length ?? 0) / 2) {
      this.error.set(`Write the text in ${this.languageName} script. This voice cannot read other letters.`);
      return;
    }
    this.dropAudio();
    this.working.set("Getting ready…");
    this.engine().postMessage({ type: "speak", model: this.key, text, lang: MODEL_TAG[this.lang] ?? this.lang, voice: this.voice, speed: this.speed });
  }

  /** hear the chosen voice say a short line */
  tryVoice() {
    this.make(LANGUAGES.find((l) => l[0] === this.lang)![2]);
  }

  private finish(samples: Float32Array, rate: number) {
    this.working.set("");
    const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
    const word = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
    word(0, "RIFF");
    view.setUint32(4, 36 + samples.length * 2, true);
    word(8, "WAVEfmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, rate, true);
    view.setUint32(28, rate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    word(36, "data");
    view.setUint32(40, samples.length * 2, true);
    for (let i = 0; i < samples.length; i++) view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
    const file = new File([view], `voice-${this.lang}.wav`, { type: "audio/wav" });
    this.audio.set({ file, url: URL.createObjectURL(file) });
  }

  save() {
    const a = this.audio();
    if (!a) return;
    const link = document.createElement("a");
    link.href = a.url;
    link.download = a.file.name;
    link.click();
  }

  async share() {
    const a = this.audio();
    if (!a) return;
    if (!navigator.canShare?.({ files: [a.file] })) return this.save();
    await navigator.share({ files: [a.file] }).catch(() => {});
  }

  async remove() {
    this.worker?.terminate();
    this.worker = null;
    this.ready.set(null);
    await caches.delete(CACHE);
    this.saved.set([]);
  }

  private dropAudio() {
    const a = this.audio();
    if (a) URL.revokeObjectURL(a.url);
    this.audio.set(null);
  }
}
