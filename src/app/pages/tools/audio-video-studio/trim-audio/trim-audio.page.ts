/// <reference lib="dom" />
import { CommonModule } from "@angular/common";
import { Component, ElementRef, HostListener, OnDestroy, computed, signal, viewChild } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterModule } from "@angular/router";
import { AudioFileFormat, encodeAudio, saveBlob, sliceAudio } from "../../../../services/media/media-encode";

@Component({
  standalone: true,
  selector: "app-trim-audio",
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: "./trim-audio.page.html",
  styleUrls: ["./trim-audio.page.scss"],
})
export class TrimAudioPage implements OnDestroy {
  private wave = viewChild.required<ElementRef<HTMLCanvasElement>>("wave");

  file = signal<File | null>(null);
  buffer = signal<AudioBuffer | null>(null);
  start = signal(0);
  end = signal(0);
  fadeIn = signal(0);
  fadeOut = signal(0);
  cutSilence = signal(false);
  parts = signal(1);
  format = signal<AudioFileFormat>("mp3");
  busy = signal(false);
  playing = signal(false);
  error = signal("");
  done = signal("");
  duration = computed(() => this.buffer()?.duration ?? 0);

  private ctx: AudioContext | null = null;
  private node: AudioBufferSourceNode | null = null;
  private drag: "start" | "end" | null = null;

  ngOnDestroy(): void {
    this.stop();
    void this.ctx?.close();
  }

  onPick(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0];
    input.value = "";
    if (f) void this.load(f);
  }

  onDrop(ev: DragEvent): void {
    ev.preventDefault();
    const f = ev.dataTransfer?.files?.[0];
    if (f) void this.load(f);
  }

  async load(f: File): Promise<void> {
    this.stop();
    this.error.set("");
    this.done.set("");
    this.busy.set(true);
    try {
      this.ctx ??= new AudioContext();
      const b = await this.ctx.decodeAudioData(await f.arrayBuffer());
      this.file.set(f);
      this.buffer.set(b);
      this.start.set(0);
      this.end.set(b.duration);
      setTimeout(() => this.draw());
    } catch {
      this.error.set("This file could not be read. Try an MP3, M4A, WAV or OGG file.");
    } finally {
      this.busy.set(false);
    }
  }

  set(key: "start" | "end", value: number | string): void {
    const v = Math.min(this.duration(), Math.max(0, Number(value) || 0));
    if (key === "start") this.start.set(Math.min(v, Math.max(0, this.end() - 0.1)));
    else this.end.set(Math.max(v, Math.min(this.duration(), this.start() + 0.1)));
    this.touched();
  }

  touched(): void {
    this.stop();
    this.done.set("");
    this.draw();
  }

  // ---------- waveform ----------

  private timeAt(ev: PointerEvent): number {
    const r = this.wave().nativeElement.getBoundingClientRect();
    return ((ev.clientX - r.left) / r.width) * this.duration();
  }

  down(ev: PointerEvent): void {
    if (!this.buffer() || this.busy()) return;
    const t = this.timeAt(ev);
    this.drag = Math.abs(t - this.start()) < Math.abs(t - this.end()) ? "start" : "end";
    this.wave().nativeElement.setPointerCapture(ev.pointerId);
    this.set(this.drag, t);
  }

  moveTo(ev: PointerEvent): void {
    if (this.drag) this.set(this.drag, this.timeAt(ev));
  }

  up(): void {
    this.drag = null;
  }

  @HostListener("window:resize")
  draw(): void {
    const b = this.buffer();
    const cv = this.wave().nativeElement;
    if (!b || !cv.clientWidth) return;
    const dpr = window.devicePixelRatio || 1;
    const W = (cv.width = Math.round(cv.clientWidth * dpr));
    const H = (cv.height = Math.round(cv.clientHeight * dpr));
    const g = cv.getContext("2d")!;
    const d = b.getChannelData(0);
    const step = d.length / W;
    const stride = Math.max(1, Math.floor(step / 60));
    const a = (this.start() / b.duration) * W;
    const z = (this.end() / b.duration) * W;
    g.fillStyle = "rgba(124,58,237,.14)";
    g.fillRect(a, 0, z - a, H);
    for (let x = 0; x < W; x++) {
      let peak = 0;
      for (let i = Math.floor(x * step); i < (x + 1) * step && i < d.length; i += stride) peak = Math.max(peak, Math.abs(d[i]));
      const h = Math.max(1, peak * H * 0.92);
      g.fillStyle = x >= a && x <= z ? "#8b5cf6" : "rgba(148,163,184,.55)";
      g.fillRect(x, (H - h) / 2, 1, h);
    }
    g.fillStyle = "#7c3aed";
    for (const x of [a, z]) g.fillRect(Math.min(W - 4 * dpr, Math.max(0, x - 2 * dpr)), 0, 4 * dpr, H);
  }

  // ---------- result ----------

  private build(): AudioBuffer {
    let b = sliceAudio(this.buffer()!, this.start(), this.end());
    if (this.cutSilence()) b = this.removeSilence(b);
    return sliceAudio(b, 0, b.duration, Math.min(this.fadeIn(), b.duration / 2), Math.min(this.fadeOut(), b.duration / 2));
  }

  /** Shortens pauses over 0.4 s to a natural 0.2 s gap. */
  private removeSilence(b: AudioBuffer): AudioBuffer {
    const win = Math.round(b.sampleRate * 0.02);
    const chans = Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c));
    const pad = 5; // windows kept on each side of a pause
    const keep: [number, number][] = [];
    const wins = Math.ceil(b.length / win);
    const loud = (w: number) => {
      const from = w * win;
      const to = Math.min(b.length, from + win);
      return chans.some((d) => {
        let sum = 0;
        for (let i = from; i < to; i++) sum += d[i] * d[i];
        return Math.sqrt(sum / (to - from)) > 0.008;
      });
    };
    let from = 0;
    let quiet = 0;
    for (let w = 0; w <= wins; w++) {
      const end = w === wins;
      if (!end && !loud(w)) {
        quiet++;
        continue;
      }
      if (quiet > 20) {
        const cutFrom = (w - quiet + pad) * win;
        if (cutFrom > from) keep.push([from, cutFrom]);
        from = (w - pad) * win;
      }
      quiet = 0;
      if (end) keep.push([from, b.length]);
    }
    const length = keep.reduce((n, [x, y]) => n + y - x, 0);
    const out = new AudioBuffer({ length, numberOfChannels: b.numberOfChannels, sampleRate: b.sampleRate });
    chans.forEach((d, c) => {
      let at = 0;
      for (const [x, y] of keep) {
        out.getChannelData(c).set(d.subarray(x, y), at);
        at += y - x;
      }
    });
    return out;
  }

  async toggle(): Promise<void> {
    if (this.playing()) return this.stop();
    if (!this.buffer() || !this.ctx) return;
    await this.ctx.resume();
    const node = this.ctx.createBufferSource();
    node.buffer = this.build();
    node.connect(this.ctx.destination);
    node.onended = () => this.node === node && this.stop();
    node.start();
    this.node = node;
    this.playing.set(true);
  }

  stop(): void {
    const n = this.node;
    this.node = null;
    n?.stop();
    this.playing.set(false);
  }

  async save(): Promise<void> {
    if (!this.buffer() || this.busy()) return;
    this.stop();
    this.busy.set(true);
    this.error.set("");
    this.done.set("");
    try {
      const audio = this.build();
      const base = this.file()!.name.replace(/\.[^.]+$/, "");
      const ext = this.format();
      const n = Math.min(50, Math.max(1, Math.round(this.parts()) || 1));
      if (n === 1) {
        const blob = await encodeAudio(audio, ext);
        saveBlob(blob, `${base}-trimmed.${ext}`);
      } else {
        const { default: JSZip } = await import("jszip");
        const zip = new JSZip();
        const len = audio.duration / n;
        for (let i = 0; i < n; i++) {
          zip.file(`${base}-part-${String(i + 1).padStart(2, "0")}.${ext}`, await encodeAudio(sliceAudio(audio, i * len, (i + 1) * len), ext));
        }
        saveBlob(await zip.generateAsync({ type: "blob" }), `${base}-parts.zip`);
      }
      this.done.set(n === 1 ? `Saved ${this.fmt(audio.duration)} of audio.` : `Saved ${n} parts in one zip file.`);
    } catch (e) {
      console.error(e);
      this.error.set("The audio could not be saved. Try WAV, or a shorter selection.");
    } finally {
      this.busy.set(false);
    }
  }

  fmt(s: number): string {
    const m = Math.floor(s / 60);
    return `${m}:${(s - m * 60).toFixed(1).padStart(4, "0")}`;
  }
}
