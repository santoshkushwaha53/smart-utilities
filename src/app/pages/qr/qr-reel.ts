import { canvasOf, cover, Photo } from "./qr-photo";

const TYPES = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"];

export function reelType(): string {
  if (typeof MediaRecorder === "undefined" || !HTMLCanvasElement.prototype.captureStream) return "";
  return TYPES.find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
}

/**
 * A 7 second vertical clip: the picture drifts closer, the finished design opens from the middle,
 * then holds still long enough to scan from another screen.
 */
export async function recordReel(design: HTMLCanvasElement, photo: Photo | null): Promise<Blob> {
  const type = reelType();
  if (!type) throw new Error("no video support");
  const W = 720, H = 1280;
  const stage = canvasOf(W, H);
  // Safari only records a canvas that is on the page
  stage.style.cssText = "position:fixed;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none";
  document.body.appendChild(stage);
  const c = stage.getContext("2d")!;
  const intro = photo ?? design;
  const paint = (t: number) => {
    const zoom = 1 + Math.min(t, 2.6) * 0.05;
    c.save();
    c.translate(W / 2, H / 2);
    c.scale(zoom, zoom);
    cover(c, intro, -W / 2, -H / 2, W, H);
    c.restore();
    if (!photo) {
      c.fillStyle = "rgba(10,10,20,.72)";
      c.fillRect(0, 0, W, H);
    }
    if (t < 2.2) {
      c.fillStyle = "#ffffff";
      c.textAlign = "center";
      c.font = "900 76px system-ui, sans-serif";
      c.shadowColor = "rgba(0,0,0,.6)";
      c.shadowBlur = 18;
      c.fillText("Wait for it…", W / 2, H * 0.5);
      c.shadowBlur = 0;
      return;
    }
    const open = Math.min(1, (t - 2.2) / 0.9);
    c.save();
    c.beginPath();
    c.arc(W / 2, H / 2, Math.hypot(W, H) * 0.5 * (1 - (1 - open) ** 3), 0, Math.PI * 2);
    c.clip();
    c.drawImage(design, 0, 0, W, H);
    c.restore();
  };

  try {
    paint(0);
    const recorder = new MediaRecorder(stage.captureStream(30), { mimeType: type, videoBitsPerSecond: 6_000_000 });
    const parts: Blob[] = [];
    recorder.ondataavailable = (e) => e.data.size && parts.push(e.data);
    const stopped = new Promise<void>((done) => (recorder.onstop = () => done()));
    recorder.start();
    const from = performance.now();
    await new Promise<void>((done) => {
      // a timer, not requestAnimationFrame, so a background tab still finishes
      const timer = window.setInterval(() => {
        const t = (performance.now() - from) / 1000;
        paint(t);
        if (t >= 7) {
          window.clearInterval(timer);
          done();
        }
      }, 33);
    });
    recorder.stop();
    await stopped;
    return new Blob(parts, { type: type.split(";")[0] });
  } finally {
    stage.remove();
  }
}
