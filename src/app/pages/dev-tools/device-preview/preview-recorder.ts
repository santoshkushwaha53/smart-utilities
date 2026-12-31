import { signal } from "@angular/core";

export type Clip = { url: string; file: File; seconds: number };
const LIMIT_SECONDS = 600;

/** Records one element of this tab. Needs Region Capture, so desktop Chrome and Edge only. */
export class PreviewRecorder {
  readonly recording = signal(false);
  readonly starting = signal(false);
  readonly seconds = signal(0);
  readonly clip = signal<Clip | null>(null);
  readonly problem = signal("");

  private recorder?: MediaRecorder;
  private stream?: MediaStream;
  private timer?: ReturnType<typeof setInterval>;
  private closed = false;

  static supported(): boolean {
    return typeof window !== "undefined" && "CropTarget" in window && typeof MediaRecorder !== "undefined"
      && !!navigator.mediaDevices?.getDisplayMedia && !/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  }

  async start(target: Element): Promise<void> {
    if (this.starting() || this.recording()) return;
    this.problem.set("");
    this.starting.set(true);
    try {
      this.stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 30 }, audio: true, preferCurrentTab: true, selfBrowserSurface: "include",
      } as DisplayMediaStreamOptions);
      const [video] = this.stream.getVideoTracks();
      const cropTarget = await (window as any).CropTarget.fromElement(target);
      await (video as any).cropTo(cropTarget);
      if (this.closed) return this.release();
      const type = ["video/mp4;codecs=avc1,mp4a.40.2", "video/mp4;codecs=avc1,opus", "video/mp4;codecs=avc1", "video/webm;codecs=vp9,opus", "video/webm", "video/mp4"].find((t) => MediaRecorder.isTypeSupported(t));
      const chunks: Blob[] = [];
      const recorder = new MediaRecorder(this.stream, { mimeType: type, videoBitsPerSecond: 8_000_000 });
      recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      recorder.onstop = () => this.finish(chunks, recorder.mimeType);
      video.addEventListener("ended", () => this.stop()); // the browser's own "Stop sharing"
      this.recorder = recorder;
      this.discard();
      recorder.start(1000);
      this.seconds.set(0);
      this.recording.set(true);
      this.timer = setInterval(() => {
        this.seconds.update((n) => n + 1);
        if (this.seconds() >= LIMIT_SECONDS) this.stop();
      }, 1000);
    } catch (e) {
      this.release();
      this.problem.set((e as DOMException)?.name === "NotAllowedError"
        ? "Recording was not allowed."
        : "Could not record. Try again and choose \"This tab\" when the browser asks.");
    } finally {
      this.starting.set(false);
    }
  }

  stop(): void {
    if (this.recorder?.state === "recording") this.recorder.stop();
  }

  discard(): void {
    const old = this.clip();
    if (old) URL.revokeObjectURL(old.url);
    this.clip.set(null);
  }

  destroy(): void {
    this.closed = true;
    this.stop();
    this.release();
    this.discard();
  }

  private finish(chunks: Blob[], mime: string): void {
    this.release();
    if (this.closed || !chunks.length) return;
    const type = mime.split(";")[0] || "video/webm";
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
    const file = new File(chunks, `device-preview-${stamp}.${type.includes("mp4") ? "mp4" : "webm"}`, { type });
    this.clip.set({ url: URL.createObjectURL(file), file, seconds: this.seconds() });
    // one click on Stop is enough: the video goes to the Downloads folder by itself
    const link = document.createElement("a");
    link.href = this.clip()!.url;
    link.download = file.name;
    link.click();
  }

  private release(): void {
    clearInterval(this.timer);
    this.recording.set(false);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = undefined;
  }
}
