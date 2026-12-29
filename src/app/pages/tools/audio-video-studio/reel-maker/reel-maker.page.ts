/// <reference lib="dom" />
import { CommonModule } from "@angular/common";
import { AfterViewInit, Component, ElementRef, OnDestroy, computed, signal, viewChild } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterModule } from "@angular/router";
import { IconComponent } from "../../../../shared/ui/icon";
import { ensureAacEncoder, saveBlob } from "../../../../services/media/media-encode";
import { CaptionLang, Cue, MODELS, RATE, Word, WorkerReply, WorkerRequest, makeCues, spreadWords, toSrt } from "./captions";

type Shape = "9:16" | "4:5" | "1:1" | "16:9";
type Fit = "blur" | "crop" | "color";
type TextPos = "top" | "middle" | "bottom";
type TextStyle = "outline" | "box" | "yellow";

type Clip = {
  id: number;
  kind: "video" | "image";
  file: File;
  url: string;
  el: HTMLVideoElement | HTMLImageElement;
  w: number;
  h: number;
  /** Source length; photos have no limit. */
  max: number;
  start: number;
  end: number;
};

/** Paints the current source frame into a rectangle. */
type Paint = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) => void;

const FPS = 30;

@Component({
  standalone: true,
  selector: "app-reel-maker",
  imports: [CommonModule, FormsModule, RouterModule, IconComponent],
  templateUrl: "./reel-maker.page.html",
  styleUrls: ["./reel-maker.page.scss"],
})
export class ReelMakerPage implements AfterViewInit, OnDestroy {
  private canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>("canvas");

  readonly shapes: { id: Shape; label: string; w: number; h: number }[] = [
    { id: "9:16", label: "Reels / Shorts", w: 1080, h: 1920 },
    { id: "4:5", label: "Instagram post", w: 1080, h: 1350 },
    { id: "1:1", label: "Square", w: 1080, h: 1080 },
    { id: "16:9", label: "YouTube", w: 1920, h: 1080 },
  ];

  readonly tabs = [
    { id: "clips", label: "Clips" }, { id: "shape", label: "Shape" }, { id: "text", label: "Text" }, { id: "sound", label: "Sound" },
  ] as const;
  tab = signal<"clips" | "shape" | "text" | "sound">("clips");

  clips = signal<Clip[]>([]);
  shape = signal<Shape>("9:16");
  fit = signal<Fit>("blur");
  bgColor = signal("#0f172a");
  maxLen = signal(90);
  photoZoom = signal(true);

  title = signal("");
  captions = signal("");
  textStyle = signal<TextStyle>("outline");
  captionPos = signal<TextPos>("bottom");
  guides = signal(true);

  captionMode = signal<"auto" | "type">("auto");
  lang = signal<CaptionLang>("hinglish");
  cueWords = signal(4);
  highlight = signal(true);
  cues = signal<Cue[]>([]);
  listening = signal(false);
  listenProgress = signal(0);
  listenStage = signal("");
  captionNote = signal("");
  modelMb = computed(() => MODELS[this.lang()].megabytes);
  /** Captions as they appear in the finished video. */
  timeline = computed(() => {
    const out: { cue: Cue; start: number; end: number }[] = [];
    let at = 0;
    const total = this.total();
    for (const clip of this.clips()) {
      for (const cue of this.cues()) {
        if (cue.clipId !== clip.id || cue.end <= clip.start || cue.start >= clip.end) continue;
        const start = at + Math.max(cue.start, clip.start) - clip.start;
        const end = Math.min(total, at + Math.min(cue.end, clip.end) - clip.start);
        if (end > start) out.push({ cue, start, end });
      }
      at += clip.end - clip.start;
    }
    return out;
  });
  hasVideo = computed(() => this.clips().some((c) => c.kind === "video"));
  /** True when a used part of a clip has never been listened to. */
  captionsIncomplete = computed(
    () =>
      this.cues().length > 0 &&
      this.usedVideo().some(({ clip, end }) => {
        const h = this.heard().get(clip.id);
        return !h || clip.start < h.start - 0.3 || end > h.end + 0.3;
      })
  );
  private heard = signal(new Map<number, { start: number; end: number }>());
  private usedVideo = computed(() => {
    let left = this.total();
    const out: { clip: Clip; end: number }[] = [];
    for (const clip of this.clips()) {
      if (left <= 0) break;
      const len = Math.min(left, clip.end - clip.start);
      if (clip.kind === "video") out.push({ clip, end: clip.start + len });
      left -= len;
    }
    return out;
  });

  music = signal<{ file: File; url: string } | null>(null);
  musicVol = signal(40);
  clipVol = signal(100);

  time = signal(0);
  playing = signal(false);
  busy = signal(false);
  progress = signal(0);
  stage = signal("");
  error = signal("");
  result = signal<{ blob: Blob; url: string; name: string } | null>(null);

  size = computed(() => this.shapes.find((s) => s.id === this.shape())!);
  fullLen = computed(() => this.clips().reduce((n, c) => n + (c.end - c.start), 0));
  total = computed(() => Math.min(this.fullLen(), this.maxLen()));
  canShare = computed(() => {
    const r = this.result();
    return !!r && !!navigator.canShare?.({ files: [new File([r.blob], r.name, { type: "video/mp4" })] });
  });

  private worker: Worker | null = null;
  private stopListening: (() => void) | null = null;
  private nextId = 1;
  private raf = 0;
  private lastTick = 0;
  private musicEl: HTMLAudioElement | null = null;
  private tiny = document.createElement("canvas");
  private cancelled = false;
  private destroyed = false;

  ngAfterViewInit(): void {
    this.redraw();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.cancelled = true;
    this.cancelCaptions();
    this.worker?.terminate();
    this.pause();
    this.clips().forEach((c) => URL.revokeObjectURL(c.url));
    this.removeMusic();
    this.clearResult();
  }

  // ---------- media ----------

  onPick(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = "";
    void this.addFiles(files);
  }

  onDrop(ev: DragEvent): void {
    ev.preventDefault();
    void this.addFiles(Array.from(ev.dataTransfer?.files ?? []));
  }

  async addFiles(files: File[]): Promise<void> {
    this.error.set("");
    const failed: string[] = [];
    for (const file of files) {
      try {
        const clip = await this.load(file);
        this.clips.update((c) => [...c, clip]);
      } catch {
        failed.push(file.name);
      }
    }
    if (failed.length) this.error.set(`Could not open ${failed.join(", ")}. Try an MP4, MOV, WebM, JPG or PNG file.`);
    this.changed();
  }

  private async load(file: File): Promise<Clip> {
    const url = URL.createObjectURL(file);
    const base = { id: this.nextId++, file, url };
    try {
      if (file.type.startsWith("image/")) {
        const img = new Image();
        img.src = url;
        await img.decode();
        return { ...base, kind: "image", el: img, w: img.naturalWidth, h: img.naturalHeight, max: 60, start: 0, end: 3 };
      }
      const v = document.createElement("video");
      v.preload = "auto";
      v.playsInline = true;
      v.src = url;
      await new Promise<void>((ok, fail) => {
        v.onloadeddata = () => ok();
        v.onerror = () => fail(new Error("unreadable"));
        setTimeout(() => fail(new Error("timeout")), 20_000);
      });
      let max = v.duration;
      if (!Number.isFinite(max)) {
        // Browser recordings carry no duration; read it from the file itself.
        const mb = await import("mediabunny");
        const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
        max = await input.computeDuration();
        input.dispose();
      }
      if (!v.videoWidth || !(max > 0)) throw new Error("no video");
      v.addEventListener("seeked", () => !this.playing() && !this.destroyed && this.redraw());
      return { ...base, kind: "video", el: v, w: v.videoWidth, h: v.videoHeight, max, start: 0, end: max };
    } catch (e) {
      URL.revokeObjectURL(url);
      throw e;
    }
  }

  move(i: number, by: -1 | 1): void {
    const list = [...this.clips()];
    const j = i + by;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    this.clips.set(list);
    this.changed();
  }

  remove(c: Clip): void {
    URL.revokeObjectURL(c.url);
    this.clips.update((l) => l.filter((x) => x !== c));
    this.cues.update((l) => l.filter((q) => q.clipId !== c.id));
    this.changed();
  }

  setRange(c: Clip, key: "start" | "end", value: number | string): void {
    let v = Number(value) || 0;
    v = key === "start" ? Math.min(Math.max(0, v), c.end - 0.5) : Math.max(Math.min(c.max, v), c.start + 0.5);
    v = Math.min(c.max, Math.max(0, v));
    this.clips.update((l) => l.map((x) => (x.id === c.id ? { ...x, [key]: v } : x)));
    this.changed();
  }

  onMusic(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    this.removeMusic();
    const url = URL.createObjectURL(file);
    this.music.set({ file, url });
    this.musicEl = new Audio(url);
    this.musicEl.loop = true;
    this.changed();
  }

  removeMusic(): void {
    const m = this.music();
    this.musicEl?.pause();
    this.musicEl = null;
    if (m) URL.revokeObjectURL(m.url);
    this.music.set(null);
  }

  /** Any edit invalidates the finished video and refreshes the preview. */
  changed(): void {
    this.pause();
    this.clearResult();
    if (this.time() > this.total()) this.time.set(0);
    this.redraw();
  }

  private clearResult(): void {
    const r = this.result();
    if (r) URL.revokeObjectURL(r.url);
    this.result.set(null);
  }

  // ---------- preview ----------

  private locate(t: number): { clip: Clip; local: number } | null {
    for (const clip of this.clips()) {
      const len = clip.end - clip.start;
      if (t < len) return { clip, local: t };
      t -= len;
    }
    const last = this.clips().at(-1);
    return last ? { clip: last, local: last.end - last.start } : null;
  }

  toggle(): void {
    this.playing() ? this.pause() : this.play();
  }

  play(): void {
    if (!this.clips().length || this.busy()) return;
    if (this.time() >= this.total() - 0.05) this.time.set(0);
    this.playing.set(true);
    this.lastTick = performance.now();
    if (this.musicEl) {
      this.musicEl.volume = this.musicVol() / 100;
      this.musicEl.currentTime = this.musicEl.duration ? this.time() % this.musicEl.duration : 0;
      void this.musicEl.play().catch(() => undefined);
    }
    this.raf = requestAnimationFrame(this.tick);
  }

  pause(): void {
    cancelAnimationFrame(this.raf);
    this.playing.set(false);
    this.musicEl?.pause();
    this.clips().forEach((c) => c.kind === "video" && (c.el as HTMLVideoElement).pause());
  }

  private tick = (now: number): void => {
    if (!this.playing()) return;
    // The first frame's timestamp can be slightly before play() was called.
    const t = this.time() + Math.max(0, now - this.lastTick) / 1000;
    this.lastTick = Math.max(now, this.lastTick);
    if (t >= this.total()) {
      this.pause();
      this.time.set(0);
      this.redraw();
      return;
    }
    this.time.set(t);
    const at = this.locate(t);
    for (const c of this.clips()) {
      if (c.kind !== "video") continue;
      const v = c.el as HTMLVideoElement;
      if (c === at?.clip) {
        const want = c.start + at.local;
        if (Math.abs(v.currentTime - want) > 0.3) v.currentTime = want;
        v.volume = this.clipVol() / 100;
        if (v.paused) void v.play().catch(() => undefined);
      } else if (!v.paused) v.pause();
    }
    this.paintPreview();
    this.raf = requestAnimationFrame(this.tick);
  };

  seek(value: number | string): void {
    this.pause();
    this.time.set(Number(value));
    this.redraw();
  }

  redraw(): void {
    const at = this.locate(this.time());
    if (at?.clip.kind === "video") {
      const v = at.clip.el as HTMLVideoElement;
      const want = Math.min(at.clip.start + at.local, Math.max(0, at.clip.max - 0.05));
      if (Math.abs(v.currentTime - want) > 0.03) v.currentTime = want; // "seeked" repaints
    }
    this.paintPreview();
  }

  private paintPreview(): void {
    const cv = this.canvasRef().nativeElement;
    const { w, h } = this.size();
    // Half size keeps scrubbing smooth on phones; export always uses the full size.
    if (cv.width !== w / 2 || cv.height !== h / 2) {
      cv.width = w / 2;
      cv.height = h / 2;
    }
    const ctx = cv.getContext("2d")!;
    const at = this.locate(this.time());
    const el = at?.clip.el;
    this.paintFrame(ctx, at ? { ...at, paint: (c, x, y, dw, dh) => c.drawImage(el!, x, y, dw, dh) } : null, this.time());
    if (this.guides() && this.shape() === "9:16") this.paintGuides(ctx);
  }

  // ---------- drawing, shared by preview and export ----------

  private paintFrame(
    ctx: CanvasRenderingContext2D,
    src: { clip: Clip; local: number; paint: Paint } | null,
    t: number
  ): void {
    const W = ctx.canvas.width;
    const H = ctx.canvas.height;
    ctx.fillStyle = this.fit() === "color" ? this.bgColor() : "#0b1020";
    ctx.fillRect(0, 0, W, H);

    if (src) {
      const { clip, local, paint } = src;
      const cover = Math.max(W / clip.w, H / clip.h);
      const contain = Math.min(W / clip.w, H / clip.h);
      const centred = (c: CanvasRenderingContext2D, scale: number, cw: number, ch: number) =>
        paint(c, (cw - clip.w * scale) / 2, (ch - clip.h * scale) / 2, clip.w * scale, clip.h * scale);

      if (this.fit() === "blur" && contain < cover * 0.99) {
        // Shrink then enlarge: a soft blur that also works in Safari, which has no ctx.filter.
        this.tiny.width = 27;
        this.tiny.height = Math.max(2, Math.round((27 * H) / W));
        centred(this.tiny.getContext("2d")!, Math.max(27 / clip.w, this.tiny.height / clip.h), 27, this.tiny.height);
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(this.tiny, 0, 0, W, H);
        ctx.fillStyle = "rgba(0,0,0,.28)";
        ctx.fillRect(0, 0, W, H);
      }
      const zoom = clip.kind === "image" && this.photoZoom() ? 1 + 0.08 * (local / (clip.end - clip.start)) : 1;
      centred(ctx, (this.fit() === "crop" ? cover : contain) * zoom, W, H);
    }

    if (this.title().trim()) this.paintText(ctx, this.title(), "top", 1.15);
    if (this.captionMode() === "auto") {
      if (!src) return;
      const now = src.clip.start + src.local;
      const cue = this.cues().find((c) => c.clipId === src.clip.id && now >= c.start && now < c.end);
      if (cue?.text.trim()) {
        const spoken = this.highlight() ? cue.words.filter((w) => now >= w.start).length - 1 : -1;
        this.paintText(ctx, cue.text, this.captionPos(), 1.12, spoken);
      }
      return;
    }
    const lines = this.captions().split("\n").map((l) => l.trim()).filter(Boolean);
    if (lines.length && this.total() > 0) {
      const i = Math.min(lines.length - 1, Math.floor((t / this.total()) * lines.length));
      this.paintText(ctx, lines[i], this.captionPos(), 1);
    }
  }

  private paintText(ctx: CanvasRenderingContext2D, text: string, pos: TextPos, scale: number, spoken = -1): void {
    const W = ctx.canvas.width;
    const H = ctx.canvas.height;
    const size = Math.round(Math.min(W, H) * 0.062 * scale);
    ctx.save();
    ctx.font = `800 ${size}px Inter, "Noto Sans Devanagari", system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";

    const rows: string[] = [];
    for (const part of text.split("\n")) {
      let row = "";
      for (const word of part.split(/\s+/)) {
        const next = row ? `${row} ${word}` : word;
        if (row && ctx.measureText(next).width > W * 0.76) {
          rows.push(row);
          row = word;
        } else row = next;
      }
      if (row) rows.push(row);
    }

    const lh = size * 1.32;
    const block = rows.length * lh;
    // Clear of the Reels header, caption and buttons.
    const top = pos === "top" ? H * 0.14 : pos === "middle" ? (H - block) / 2 : H * 0.76 - block;
    const style = this.textStyle();
    const base = style === "yellow" ? "#111" : "#fff";
    const strong = style === "yellow" ? "#b91c1c" : "#ffd60a";
    let word = 0;
    rows.forEach((row, i) => {
      const y = top + lh * (i + 0.5);
      const width = ctx.measureText(row).width;
      if (style === "outline") {
        ctx.lineWidth = size * 0.2;
        ctx.strokeStyle = "#000";
        ctx.strokeText(row, W / 2, y);
      } else {
        const w = width + size * 0.8;
        ctx.fillStyle = style === "yellow" ? "#ffd60a" : "rgba(0,0,0,.78)";
        ctx.beginPath();
        ctx.roundRect(W / 2 - w / 2, y - lh / 2, w, lh, size * 0.22);
        ctx.fill();
      }
      ctx.fillStyle = base;
      ctx.fillText(row, W / 2, y);

      // Repaint only the word being spoken, exactly over itself.
      const words = row.split(" ");
      if (spoken >= word && spoken < word + words.length) {
        const k = spoken - word;
        const before = k ? ctx.measureText(words.slice(0, k).join(" ") + " ").width : 0;
        ctx.textAlign = "left";
        ctx.fillStyle = strong;
        ctx.fillText(words[k], W / 2 - width / 2 + before, y);
        ctx.textAlign = "center";
      }
      word += words.length;
    });
    ctx.restore();
  }

  /** Areas the Instagram interface covers. Preview only, never exported. */
  private paintGuides(ctx: CanvasRenderingContext2D): void {
    const W = ctx.canvas.width;
    const H = ctx.canvas.height;
    ctx.fillStyle = "rgba(244,63,94,.16)";
    ctx.fillRect(0, 0, W, H * 0.11);
    ctx.fillRect(0, H * 0.8, W, H * 0.2);
    ctx.fillRect(W * 0.89, H * 0.45, W * 0.11, H * 0.35);
  }

  // ---------- automatic captions ----------

  async makeCaptions(): Promise<void> {
    if (this.listening() || this.busy()) return;
    this.pause();
    this.captionNote.set("");
    this.listening.set(true);
    this.listenProgress.set(0);
    this.listenStage.set("Reading the sound…");
    let stopped = false;
    const stop = new Promise<never>((_, reject) => {
      this.stopListening = () => {
        stopped = true;
        reject(new Error("stopped"));
      };
    });
    stop.catch(() => undefined);

    try {
      const used = this.usedVideo();
      const lang = this.lang();
      const cues: Cue[] = [];
      const heard = new Map<number, { start: number; end: number }>();
      for (const [i, { clip, end }] of used.entries()) {
        // Clips without sound count as done, so they do not trigger the "incomplete" hint.
        heard.set(clip.id, { start: clip.start, end });
        const audio = await Promise.race([this.speechAudio(clip, end), stop]);
        if (!audio) continue;
        const words = await Promise.race([this.listen({ audio, lang }, i, used.length), stop]);
        cues.push(
          ...this.group(clip.id, words.map((w) => ({ text: w.text, start: w.start + clip.start, end: w.end + clip.start })))
        );
      }
      this.heard.set(heard);
      this.cues.set(cues);
      this.changed();
      if (!this.cues().length) this.captionNote.set("No speech was found in these clips. You can type captions instead.");
    } catch (e) {
      if (!stopped) {
        console.error(e);
        this.captionNote.set(
          navigator.onLine
            ? "Captions could not be made. Close other tabs and try again, or type them instead."
            : "You are offline. The speech model needs the internet the first time."
        );
        this.worker?.terminate();
        this.worker = null;
      }
    } finally {
      this.stopListening = null;
      this.listening.set(false);
    }
  }

  cancelCaptions(): void {
    if (!this.stopListening) return;
    // A model that is running cannot be interrupted, so drop its worker.
    this.worker?.terminate();
    this.worker = null;
    this.stopListening();
  }

  private group(clipId: number, words: Word[]): Cue[] {
    return makeCues(words, clipId, this.cueWords(), () => this.nextId++);
  }

  /** Splits the captions again after "words shown at once" changes. Corrections are kept. */
  regroup(): void {
    const byClip = new Map<number, Word[]>();
    for (const c of this.cues()) byClip.set(c.clipId, [...(byClip.get(c.clipId) ?? []), ...c.words]);
    this.cues.set([...byClip].flatMap(([id, words]) => this.group(id, words)));
    this.changed();
  }

  editCue(cue: Cue, text: string): void {
    text = text.replace(/\s+/g, " ").trim();
    if (text === cue.text) return;
    const same = text.split(" ").length === cue.words.length;
    const words = same
      ? text.split(" ").map((t, i) => ({ ...cue.words[i], text: t }))
      : spreadWords(text, cue.start, cue.words.at(-1)?.end ?? cue.end);
    this.cues.update((l) => (text ? l.map((c) => (c.id === cue.id ? { ...c, text, words } : c)) : l.filter((c) => c.id !== cue.id)));
    this.changed();
  }

  saveSrt(): void {
    const cues = this.timeline().map((t) => ({ start: t.start, end: t.end, text: t.cue.text }));
    saveBlob(new Blob([toSrt(cues)], { type: "application/x-subrip" }), "captions.srt");
  }

  private listen(request: WorkerRequest, index: number, count: number): Promise<Word[]> {
    this.worker ??= new Worker(new URL("./captions.worker", import.meta.url), { type: "module" });
    const worker = this.worker;
    return new Promise((resolve, reject) => {
      worker.onerror = (e) => reject(new Error(e.message || "worker failed"));
      worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
        if (data.type === "download") {
          this.listenProgress.set(Math.round((data.loaded / data.total) * 100));
          this.listenStage.set("Getting the speech model (first time only)…");
        } else if (data.type === "work") {
          this.listenProgress.set(Math.round(((index + data.done / Math.max(1, data.total)) / count) * 100));
          this.listenStage.set(this.lang() === "hi" ? "Writing captions, this can take a few minutes…" : "Writing captions…");
        } else if (data.type === "result") resolve(data.words);
        else reject(new Error(data.message));
      };
      worker.postMessage(request, [request.audio.buffer as ArrayBuffer]);
    });
  }

  /** The clip's own sound as 16 kHz mono, which the speech model expects. Null if it has none. */
  private async speechAudio(clip: Clip, end: number): Promise<Float32Array | null> {
    const ctx = new OfflineAudioContext(1, Math.max(1, Math.ceil((end - clip.start) * RATE)), RATE);
    const used = await this.scheduleClip(ctx, ctx.destination, clip, end, 0);
    return used ? (await ctx.startRendering()).getChannelData(0).slice() : null;
  }

  // ---------- export ----------

  async exportReel(): Promise<void> {
    if (!this.clips().length || this.busy()) return;
    this.pause();
    this.clearResult();
    this.error.set("");
    this.busy.set(true);
    this.cancelled = false;
    this.progress.set(0);
    this.stage.set("Getting ready…");

    const { w, h } = this.size();
    const total = this.total();
    let output: import("mediabunny").Output | null = null;

    try {
      const mb = await import("mediabunny");
      const bitrate = 10_000_000;
      if (!(await mb.canEncodeVideo("avc", { width: w, height: h, bitrate }))) {
        throw new Error("This browser cannot make MP4 videos. Please use the latest Chrome, Edge or Safari.");
      }

      this.stage.set("Mixing sound…");
      const audio = await this.mixAudio(total);

      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d", { alpha: false })!;

      const target = new mb.BufferTarget();
      output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: "in-memory" }), target });
      const video = new mb.CanvasSource(canvas, { codec: "avc", bitrate, keyFrameInterval: 2 });
      output.addVideoTrack(video, { frameRate: FPS });
      let sound: import("mediabunny").AudioBufferSource | null = null;
      if (audio) {
        await ensureAacEncoder();
        sound = new mb.AudioBufferSource({ codec: "aac", bitrate: 160_000 });
        output.addAudioTrack(sound);
      }
      await output.start();
      const soundDone = sound?.add(audio!).then(() => sound!.close());
      soundDone?.catch(() => undefined);

      const frames = Math.max(1, Math.round(total * FPS));
      let f = 0;
      let clipStart = 0;
      const emit = async (clip: Clip, paint: Paint) => {
        if (this.cancelled) throw new Error("cancelled");
        const t = f / FPS;
        this.paintFrame(ctx, { clip, local: t - clipStart, paint }, t);
        await video.add(t, 1 / FPS);
        f++;
        if (f % 5 === 0) {
          this.progress.set(Math.round((f / frames) * 100));
          this.stage.set("Making your video…");
          await new Promise((r) => setTimeout(r));
        }
      };

      for (const clip of this.clips()) {
        const last = Math.min(frames, Math.round((clipStart + clip.end - clip.start) * FPS));
        if (clip.kind === "image") {
          while (f < last) await emit(clip, (c, x, y, dw, dh) => c.drawImage(clip.el, x, y, dw, dh));
        } else if (f < last) {
          const input = new mb.Input({ source: new mb.BlobSource(clip.file), formats: mb.ALL_FORMATS });
          try {
            const track = await input.getPrimaryVideoTrack();
            if (!track || !(await track.canDecode())) {
              throw new Error(`This browser cannot read ${clip.file.name}. Convert it to a normal MP4 first, or try Safari.`);
            }
            const first = f;
            const offset = clip.start + (await track.getFirstTimestamp());
            const times = Array.from({ length: last - first }, (_, i) => offset + (first + i) / FPS - clipStart);
            let held: import("mediabunny").VideoSample | null = null;
            try {
              for await (const s of new mb.VideoSampleSink(track).samplesAtTimestamps(times)) {
                if (s) {
                  held?.close();
                  held = s;
                }
                await emit(clip, (c, x, y, dw, dh) => held?.draw(c, x, y, dw, dh));
              }
            } finally {
              (held as import("mediabunny").VideoSample | null)?.close();
            }
          } finally {
            input.dispose();
          }
        }
        clipStart += clip.end - clip.start;
        if (f >= frames) break;
      }

      this.stage.set("Saving…");
      await soundDone;
      await output.finalize();
      const blob = new Blob([target.buffer!], { type: "video/mp4" });
      const name = `reel-${w}x${h}.mp4`;
      this.progress.set(100);
      this.result.set({ blob, url: URL.createObjectURL(blob), name });
    } catch (e) {
      await output?.cancel().catch(() => undefined);
      if (!this.cancelled) {
        console.error(e);
        this.error.set(e instanceof Error ? e.message : "The video could not be made. Try shorter clips.");
      }
    } finally {
      this.busy.set(false);
      if (!this.destroyed) this.redraw();
    }
  }

  cancel(): void {
    this.cancelled = true;
  }

  /** Places a clip's sound, from its trim start to `end`, at time `at`. Returns whether it has any. */
  private async scheduleClip(ctx: OfflineAudioContext, to: AudioNode, clip: Clip, end: number, at: number): Promise<boolean> {
    const mb = await import("mediabunny");
    const input = new mb.Input({ source: new mb.BlobSource(clip.file), formats: mb.ALL_FORMATS });
    let used = false;
    try {
      const track = await input.getPrimaryAudioTrack();
      if (!track || !(await track.canDecode())) return false;
      for await (const part of new mb.AudioBufferSink(track).buffers(clip.start, end)) {
        const skip = Math.max(0, clip.start - part.timestamp);
        const len = Math.min(part.duration, end - part.timestamp) - skip;
        if (len <= 0) continue;
        const node = ctx.createBufferSource();
        node.buffer = part.buffer;
        node.connect(to);
        node.start(at + part.timestamp + skip - clip.start, skip, len);
        used = true;
      }
    } finally {
      input.dispose();
    }
    return used;
  }

  private async mixAudio(total: number): Promise<AudioBuffer | null> {
    const ctx = new OfflineAudioContext(2, Math.ceil(total * 48000), 48000);
    let used = false;

    if (this.clipVol() > 0) {
      const gain = ctx.createGain();
      gain.gain.value = this.clipVol() / 100;
      gain.connect(ctx.destination);
      let at = 0;
      for (const clip of this.clips()) {
        if (at >= total) break;
        const end = Math.min(clip.end, clip.start + total - at);
        if (clip.kind === "video" && (await this.scheduleClip(ctx, gain, clip, end, at))) used = true;
        at += clip.end - clip.start;
      }
    }

    const music = this.music();
    if (music && this.musicVol() > 0) {
      let buffer: AudioBuffer;
      try {
        buffer = await ctx.decodeAudioData(await music.file.arrayBuffer());
      } catch {
        throw new Error("This music file could not be read. Try an MP3, M4A or WAV file.");
      }
      const node = ctx.createBufferSource();
      node.buffer = buffer;
      node.loop = true;
      const gain = ctx.createGain();
      const v = this.musicVol() / 100;
      const fade = Math.min(1.5, total / 4);
      gain.gain.setValueAtTime(v, 0);
      gain.gain.setValueAtTime(v, total - fade);
      gain.gain.linearRampToValueAtTime(0, total);
      node.connect(gain).connect(ctx.destination);
      node.start();
      used = true;
    }

    return used ? ctx.startRendering() : null;
  }

  download(): void {
    const r = this.result();
    if (r) saveBlob(r.blob, r.name);
  }

  async share(): Promise<void> {
    const r = this.result();
    if (!r) return;
    await navigator.share({ files: [new File([r.blob], r.name, { type: "video/mp4" })] }).catch(() => undefined);
  }

  trackId = (_: number, c: Clip) => c.id;
  trackCue = (_: number, t: { cue: Cue }) => t.cue.id;

  fmt(s: number): string {
    const m = Math.floor(s / 60);
    return `${m}:${(s - m * 60).toFixed(1).padStart(4, "0")}`;
  }

  mb(n: number): string {
    return `${(n / 1048576).toFixed(1)} MB`;
  }
}
