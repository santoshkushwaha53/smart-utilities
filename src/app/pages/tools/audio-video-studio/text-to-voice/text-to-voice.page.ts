import { DatePipe } from "@angular/common";
import { IconComponent } from "../../../../shared/ui/icon";
import { Component, OnDestroy, computed, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterLink } from "@angular/router";

import { AGES, ageOf } from "./age";
import { Saved, askToKeep, deleteAllSaved, deleteSaved, keepSaved, listSaved } from "./history";
import { hasEnglish } from "./english";
import { spokenText } from "./pause";
import { INDIAN_LANGUAGES, INDIAN_NAME_LANGS, MODEL_TAG, OTHER_LANGUAGES, LANGUAGES, NINADA_VOICES, SCRIPTS, ninadaFile, LICENSE_URL, MODELS, ModelId, PACES, VOICES, megabytes, recommended } from "./voice-catalog";

const CACHE = "voice-model-v1";
const CHOICE = "voice-model-choice";
const PREFS = "voice-prefs";
/** an empty sound, played on the tap so phones allow the preview that follows */
const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAwF0AAIC7AAACABAAZGF0YQAAAAA=";

type Speaker = { id: string; name: string; face: string; key: string };

@Component({
  standalone: true,
  selector: "app-text-to-voice",
  imports: [FormsModule, RouterLink, DatePipe, IconComponent],
  templateUrl: "./text-to-voice.page.html",
  styleUrls: ["./text-to-voice.page.scss"],
})
export class TextToVoicePage implements OnDestroy {
  readonly models = MODELS.map((m) => ({ ...m, mb: megabytes(m) }));
  readonly ages = AGES;
  readonly paces = PACES;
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
  /** true for the small per-language Indian voices, false for Light and Full */
  readonly pack = signal(false);
  /** speaker whose sample is being made, and the one being heard */
  readonly previewing = signal("");
  readonly playing = signal("");

  /** audio made earlier, newest first */
  readonly history = signal<(Saved & { url: string })[]>([]);
  readonly historyError = signal("");
  readonly apple = /iPhone|iPad|iPod/.test(navigator.userAgent);
  /** what is being made, noted when it was asked for */
  private making: { text: string; details: string } | null = null;

  private readonly player = new Audio();
  private readonly samples = new Map<string, string>();
  /** where the sample being made belongs; null while making the user's own audio */
  private sample: { id: string; cacheKey: string } | null = null;

  text = "";
  lang = "hi";
  voice = "F1";
  age = "adult";
  speed = PACES[1].speed;

  private worker: Worker | null = null;

  constructor() {
    this.player.onended = () => this.playing.set("");
    try {
      const kept = localStorage.getItem(CHOICE);
      if (kept === "light" || kept === "best") this.model.set(kept);
    } catch {
      /* private mode */
    }
    const phoneLang = navigator.language.slice(0, 2);
    // Hindi unless the device is set to another language from the Indian group
    if (INDIAN_LANGUAGES.some((l) => l[0] === phoneLang) && phoneLang !== "en") {
      this.lang = phoneLang;
      this.pack.set(phoneLang in NINADA_VOICES);
    }
    this.restoreChoices();
    this.findSaved();
    this.loadHistory();
  }

  ngOnDestroy(): void {
    this.worker?.terminate();
    this.dropAudio();
    this.dropSamples();
    this.history().forEach((h) => URL.revokeObjectURL(h.url));
  }

  get current() {
    return this.models.find((m) => m.id === this.model())!;
  }

  /** languages the chosen model can speak */
  get indianLanguages() {
    return INDIAN_LANGUAGES.filter((l) => l[0] in NINADA_VOICES === this.pack());
  }

  get otherLanguages() {
    return this.pack() ? [] : OTHER_LANGUAGES;
  }

  /** what has to be on the device to speak with the current choices */
  get key(): string {
    return this.pack() ? this.speakerKey(this.voice) : this.model();
  }

  get speakers(): Speaker[] {
    const face = (id: string) => (id[0] === "F" ? "👩" : "👨");
    const list = this.pack()
      ? [{ id: "F1", name: "Meera" }, { id: "M1", name: "Arjun" }]
      : VOICES.map((v) => ({ id: v.id, name: INDIAN_NAME_LANGS.includes(this.lang) ? v.indian : v.name }));
    return list.map((v) => ({ ...v, face: face(v.id), key: this.speakerKey(v.id) }));
  }

  /** the English voice an Indian voice borrows when the text has English words */
  private englishKey(text: string): string | undefined {
    if (!this.pack() || this.lang === "en-IN" || !hasEnglish(spokenText(text))) return undefined;
    return `n:en-IN:${this.voice[0]}`;
  }

  /** what a text still needs downloading */
  missing(text = this.text): string[] {
    return [this.key, this.englishKey(text)].filter((k): k is string => !!k && !this.saved().includes(k) && this.ready() !== k);
  }

  missingMb() {
    return this.missing().reduce((n, k) => n + this.mb(k), 0);
  }

  private speakerKey(voice: string) {
    return this.pack() ? `n:${this.lang}:${voice[0]}` : this.model();
  }

  /** download size of what a key needs */
  mb(key: string) {
    return key.startsWith("n:") ? Math.round(ninadaFile(key).bytes / 1e6) : megabytes(MODELS.find((m) => m.id === key)!);
  }

  get languageName() {
    return LANGUAGES.find((l) => l[0] === this.lang)![1].split(" · ")[0].replace(" (beta)", "");
  }

  /** come back to the same language and speaker as last time */
  private restoreChoices() {
    try {
      const p = JSON.parse(localStorage.getItem(PREFS) ?? "null");
      if (!p || !LANGUAGES.some((l) => l[0] === p.lang)) return;
      this.lang = p.lang;
      this.pack.set(p.lang in NINADA_VOICES);
      if (VOICES.some((v) => v.id === p.voice)) this.voice = p.voice;
      this.age = ageOf(p.age).id;
      if (PACES.some((x) => x.speed === p.speed)) this.speed = p.speed;
    } catch {
      /* private mode or old data */
    }
  }

  private keepChoices() {
    try {
      localStorage.setItem(PREFS, JSON.stringify({ lang: this.lang, voice: this.voice, age: this.age, speed: this.speed }));
    } catch {
      /* private mode */
    }
  }

  private async loadHistory() {
    try {
      this.history.set((await listSaved()).map((h) => ({ ...h, url: URL.createObjectURL(h.blob) })));
    } catch {
      /* private mode: there is just no history */
    }
  }

  private async remember(file: File) {
    if (!this.making) return;
    const item: Saved = { id: Date.now(), ...this.making, blob: file, name: file.name };
    try {
      await keepSaved(item);
      this.history.update((list) => [{ ...item, url: URL.createObjectURL(file) }, ...list]);
      this.historyError.set("");
    } catch {
      this.historyError.set("This audio could not be kept in your history. Your browser may be full or in private mode. Save it now.");
    }
  }

  async deleteOne(id: number) {
    if (!confirm("Delete this audio? This cannot be undone.")) return;
    await deleteSaved(id).catch(() => {});
    const gone = this.history().find((h) => h.id === id);
    if (gone) URL.revokeObjectURL(gone.url);
    this.history.update((list) => list.filter((h) => h.id !== id));
  }

  async deleteAll() {
    if (!confirm("Delete all saved audio from this browser? This cannot be undone.")) return;
    await deleteAllSaved().catch(() => {});
    this.history().forEach((h) => URL.revokeObjectURL(h.url));
    this.history.set([]);
  }

  get historyMb() {
    return (this.history().reduce((n, h) => n + h.blob.size, 0) / 1e6).toFixed(1);
  }

  playSaved(item: Saved & { url: string }) {
    const id = `h${item.id}`;
    if (this.playing() === id) return this.stop();
    this.onlyThis(null);
    this.play(id, item.url);
  }

  /** only one thing should be heard at a time */
  onlyThis(player: EventTarget | null) {
    this.stop();
    document.querySelectorAll<HTMLAudioElement>(".tv audio").forEach((a) => a !== player && a.pause());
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
    this.pack.set(false);
    this.model.set(id);
    if (this.lang in NINADA_VOICES) this.setLanguage("hi");
    this.error.set("");
    try {
      localStorage.setItem(CHOICE, id);
    } catch {
      /* private mode */
    }
  }

  pickPack() {
    this.pack.set(true);
    if (!(this.lang in NINADA_VOICES)) this.setLanguage("bn");
    this.error.set("");
  }

  setLanguage(lang: string) {
    this.lang = lang;
    // the Indian voices have one female and one male speaker
    if (lang in NINADA_VOICES) this.voice = this.voice[0] === "M" ? "M1" : "F1";
    this.stop();
    this.error.set("");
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
    this.sample = null;
    this.previewing.set("");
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
    this.keepChoices();
    askToKeep();
    this.error.set("");
    this.pct.set(0);
    this.engine().postMessage({ type: "load", model: this.key });
  }

  make() {
    const text = this.text;
    if (this.busy() || !text.trim()) return;
    this.stop();
    this.error.set("");
    const words = spokenText(text);
    if (!words) {
      this.error.set("Add some words. The text has only pauses.");
      return;
    }
    const script = SCRIPTS[this.lang];
    if (script) {
      // English words are fine; letters of a third script cannot be read
      const own = words.match(script)?.length ?? 0;
      const other = (words.match(/(?!\s)\p{L}/giu)?.length ?? 0) - own - (words.match(/[a-z]/gi)?.length ?? 0);
      if (other > 0 && other >= own) {
        this.error.set(`Write the text in ${this.languageName} or English letters. This voice cannot read other letters.`);
        return;
      }
    }
    this.dropAudio();
    this.sample = null;
    const speaker = this.speakers.find((v) => v.id === this.voice)!.name;
    this.making = { text, details: [speaker, this.languageName, ageOf(this.age).name].join(" · ") };
    this.speak(text);
  }

  private speak(text: string) {
    this.keepChoices();
    askToKeep();
    if (this.missing(text).length) this.pct.set(0);
    this.working.set("Getting ready…");
    this.engine().postMessage({ type: "speak", model: this.key, text, lang: MODEL_TAG[this.lang] ?? this.lang, voice: this.voice, speed: this.speed, age: this.age, english: this.englishKey(text) });
  }

  /** ▶ beside a speaker: hear them say a short line, downloading the voice first if needed */
  preview(id: string) {
    if (this.playing() === id) return this.stop();
    if (this.busy()) return;
    this.stop();
    document.querySelector<HTMLAudioElement>(".tv audio")?.pause();
    this.voice = id;
    this.error.set("");
    const cacheKey = `${this.lang}|${id}|${this.age}|${this.speed}|${this.key}`;
    const made = this.samples.get(cacheKey);
    if (made) return this.play(id, made);
    this.player.src = SILENCE;
    this.player.play().catch(() => {});
    this.sample = { id, cacheKey };
    this.previewing.set(id);
    this.speak(LANGUAGES.find((l) => l[0] === this.lang)![2]);
  }

  private play(id: string, url: string) {
    this.player.src = url;
    this.playing.set(id);
    this.player.play().catch(() => {
      this.playing.set("");
      this.error.set("Tap ▶ again to hear it.");
    });
  }

  stop() {
    this.player.pause();
    this.playing.set("");
  }

  /** puts a pause mark where the cursor is */
  addPause(box: HTMLTextAreaElement, seconds: number) {
    const mark = `[pause ${seconds}] `;
    const at = box.selectionStart ?? this.text.length;
    const before = this.text.slice(0, at);
    const lead = before && !/\s$/.test(before) ? " " : "";
    const next = before + lead + mark + this.text.slice(box.selectionEnd ?? at);
    if (next.length > this.max) return;
    this.text = next;
    const cursor = (before + lead + mark).length;
    setTimeout(() => {
      box.focus();
      box.setSelectionRange(cursor, cursor);
    });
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
    const url = URL.createObjectURL(file);
    const sample = this.sample;
    if (!sample) {
      this.remember(file);
      return this.audio.set({ file, url });
    }
    this.sample = null;
    this.previewing.set("");
    this.samples.set(sample.cacheKey, url);
    this.play(sample.id, url);
  }

  save(audio?: Saved & { url: string }) {
    const a = audio ?? this.audio();
    if (!a) return;
    const link = document.createElement("a");
    link.href = a.url;
    link.download = "file" in a ? a.file.name : a.name;
    link.click();
  }

  async share(audio?: Saved & { url: string }) {
    const file = audio ? new File([audio.blob], audio.name, { type: "audio/wav" }) : this.audio()?.file;
    if (!file) return;
    if (!navigator.canShare?.({ files: [file] })) return this.save(audio);
    await navigator.share({ files: [file] }).catch(() => {});
  }

  async remove() {
    this.worker?.terminate();
    this.worker = null;
    this.ready.set(null);
    await caches.delete(CACHE);
    this.saved.set([]);
    this.dropSamples();
  }

  private dropSamples() {
    this.stop();
    this.samples.forEach((url) => URL.revokeObjectURL(url));
    this.samples.clear();
  }

  private dropAudio() {
    const a = this.audio();
    if (a) URL.revokeObjectURL(a.url);
    this.audio.set(null);
  }
}
