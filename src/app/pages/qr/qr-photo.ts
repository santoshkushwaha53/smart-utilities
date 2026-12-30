import { create } from "qrcode";

/** Layouts built around the person's own photo. Everything is drawn on their device. */
export type PhotoStyleId = "blend" | "polaroid" | "cover" | "digicam" | "frosted";
export const PHOTO_STYLES: { id: PhotoStyleId; name: string; hint: string }[] = [
  { id: "blend", name: "Photo code", hint: "Your photo is inside the code" },
  { id: "polaroid", name: "Polaroid", hint: "Instant-film memory" },
  { id: "cover", name: "Magazine", hint: "You on the cover" },
  { id: "digicam", name: "Digicam", hint: "Flash and date stamp" },
  { id: "frosted", name: "Frosted", hint: "Soft glass card" },
];

export type Photo = HTMLCanvasElement;
export type PhotoArt = { style: PhotoStyleId; photo: Photo; data: string; headline: string; subline: string; credit: boolean; color: string; dot: number; code: CanvasImageSource };

type Ctx = CanvasRenderingContext2D;
const SANS = `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
const HAND = `"Bradley Hand", "Segoe Print", "Comic Sans MS", cursive`;

export function canvasOf(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

export function box(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

/** fills the box with the photo, cropping like CSS object-fit: cover */
export function cover(c: Ctx, img: Photo, x: number, y: number, w: number, h: number) {
  const s = Math.max(w / img.width, h / img.height);
  const sw = w / s, sh = h / s;
  c.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h);
}

/** soft blur by shrinking and stretching (canvas filters do not work on iPhone) */
function blurred(c: Ctx, img: Photo, w: number, h: number, shade: string) {
  const tiny = canvasOf(24, (24 * h) / w);
  cover(tiny.getContext("2d")!, img, 0, 0, tiny.width, tiny.height);
  const mid = canvasOf(96, (96 * h) / w);
  mid.getContext("2d")!.drawImage(tiny, 0, 0, mid.width, mid.height);
  const big = canvasOf(384, (384 * h) / w);
  big.getContext("2d")!.drawImage(mid, 0, 0, big.width, big.height);
  c.imageSmoothingQuality = "high";
  c.drawImage(big, 0, 0, w, h);
  c.fillStyle = shade;
  c.fillRect(0, 0, w, h);
}

/** one or two lines that always fit the width */
function words(c: Ctx, text: string, x: number, y: number, width: number, px: number, weight: number, family = SANS): number {
  if (!text) return 0;
  let lines: string[] = [];
  for (; ; px -= 2) {
    c.font = `${weight} ${px}px ${family}`;
    lines = [];
    for (const w of text.split(/\s+/).filter(Boolean)) {
      const next = lines.length ? `${lines[lines.length - 1]} ${w}` : w;
      if (lines.length && c.measureText(next).width <= width) lines[lines.length - 1] = next;
      else lines.push(w);
    }
    if (px <= 12 || (lines.length <= 2 && lines.every((l) => c.measureText(l).width <= width))) break;
  }
  c.font = `${weight} ${px}px ${family}`;
  c.textBaseline = "top";
  lines.slice(0, 2).forEach((l, i) => c.fillText(l, x, y + i * px * 1.12, width));
  return Math.min(lines.length, 2) * px * 1.12;
}

/**
 * The photo becomes the code: every module keeps only a small dot in its centre (which is what
 * scanners read) and the photo shows through around it. Corner and timing patterns stay solid.
 */
export function photoCode(img: Photo, data: string, color: string, dot: number): HTMLCanvasElement {
  let qr = create(data, { errorCorrectionLevel: "H" });
  if (qr.version < 6) qr = create(data, { errorCorrectionLevel: "H", version: 6 });
  const m = qr.modules as unknown as { size: number; get(r: number, c: number): number; reservedBit: Uint8Array };
  const cell = 24, size = m.size * cell;
  const out = canvasOf(size, size);
  const c = out.getContext("2d")!;
  cover(c, img, 0, 0, size, size);
  c.fillStyle = "rgba(255,255,255,.22)";
  c.fillRect(0, 0, size, size);
  const dark = color || "#0b0b14";
  for (let r = 0; r < m.size; r++) {
    for (let k = 0; k < m.size; k++) {
      c.fillStyle = m.get(r, k) ? dark : "#ffffff";
      if (m.reservedBit[r * m.size + k]) c.fillRect(k * cell, r * cell, cell, cell);
      else {
        const d = cell * dot;
        box(c, k * cell + (cell - d) / 2, r * cell + (cell - d) / 2, d, d, d * 0.3);
        c.fill();
      }
    }
  }
  return out;
}

/** white sticker holding a normal code */
function sticker(c: Ctx, code: CanvasImageSource, x: number, y: number, side: number, label: string) {
  const extra = label ? side * 0.17 : 0;
  c.save();
  c.shadowColor = "rgba(0,0,0,.3)";
  c.shadowBlur = side * 0.08;
  c.fillStyle = "#ffffff";
  box(c, x, y, side, side + extra, side * 0.08);
  c.fill();
  c.restore();
  c.drawImage(code, x + side * 0.08, y + side * 0.08, side * 0.84, side * 0.84);
  if (label) {
    c.save();
    c.fillStyle = "#111827";
    c.textAlign = "center";
    words(c, label, x + side / 2, y + side * 0.97, side * 0.9, Math.round(side * 0.11), 800);
    c.restore();
  }
}

function shade(c: Ctx, W: number, y: number, h: number, from: number, to: number) {
  const g = c.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, `rgba(0,0,0,${from})`);
  g.addColorStop(1, `rgba(0,0,0,${to})`);
  c.fillStyle = g;
  c.fillRect(0, y, W, h);
}

function creditLine(c: Ctx, a: PhotoArt, x: number, y: number, W: number, color: string, align: CanvasTextAlign = "center") {
  if (!a.credit) return;
  c.save();
  c.globalAlpha = 0.75;
  c.fillStyle = color;
  c.textAlign = align;
  words(c, "Made free at smartutilitiesai.com", x, y, W * 0.9, Math.round(W * 0.022), 600);
  c.restore();
}

const LAYOUTS: Record<PhotoStyleId, (c: Ctx, a: PhotoArt, W: number, H: number) => void> = {
  blend(c, a, W, H) {
    blurred(c, a.photo, W, H, "rgba(10,10,20,.45)");
    const side = Math.min(W * 0.82, H * 0.68);
    const top = (H - side) / 2 + H * 0.04;
    c.fillStyle = "#ffffff";
    c.textAlign = "center";
    words(c, a.headline, W / 2, Math.max(W * 0.04, top - W * 0.17), W * 0.86, Math.round(W * 0.066), 800);
    box(c, (W - side) / 2, top, side, side, side * 0.04);
    c.fill();
    const inner = side * 0.88;
    c.drawImage(photoCode(a.photo, a.data, a.color, a.dot), (W - inner) / 2, top + (side - inner) / 2, inner, inner);
    c.fillStyle = "#ffffff";
    words(c, a.subline, W / 2, top + side + W * 0.02, W * 0.86, Math.round(W * 0.032), 500);
    creditLine(c, a, W / 2, H - W * 0.038, W, "#ffffff");
  },
  polaroid(c, a, W, H) {
    blurred(c, a.photo, W, H, "rgba(245,236,224,.62)");
    const pw = Math.min(W * 0.8, H * 0.68), ph = pw * 1.22;
    c.save();
    c.translate(W / 2, H / 2);
    c.rotate(-0.035);
    c.shadowColor = "rgba(0,0,0,.28)";
    c.shadowBlur = W * 0.05;
    c.shadowOffsetY = W * 0.015;
    c.fillStyle = "#fffdf8";
    c.fillRect(-pw / 2, -ph / 2, pw, ph);
    c.shadowColor = "transparent";
    const photo = pw * 0.9;
    cover(c, a.photo, -photo / 2, -ph / 2 + pw * 0.05, photo, photo);
    c.fillStyle = "#1f2937";
    c.textAlign = "left";
    const y = -ph / 2 + pw * 0.99;
    const used = words(c, a.headline, -pw * 0.45, y, pw * 0.58, Math.round(pw * 0.075), 700, HAND);
    words(c, a.subline, -pw * 0.45, Math.min(y + used + pw * 0.01, ph / 2 - pw * 0.06), pw * 0.58, Math.round(pw * 0.035), 500);
    c.rotate(0.07);
    sticker(c, a.code, pw * 0.17, ph / 2 - pw * 0.36, pw * 0.34, "");
    c.restore();
    creditLine(c, a, W / 2, H - W * 0.038, W, "#1f2937");
  },
  cover(c, a, W, H) {
    cover(c, a.photo, 0, 0, W, H);
    shade(c, W, 0, H * 0.34, 0.65, 0);
    shade(c, W, H * 0.6, H * 0.4, 0, 0.75);
    c.fillStyle = "#ffffff";
    c.textAlign = "center";
    words(c, a.headline.toUpperCase(), W / 2, W * 0.055, W * 0.9, Math.round(W * 0.12), 900);
    const side = W * 0.32;
    sticker(c, a.code, W - side - W * 0.05, H - side * 1.17 - W * 0.05, side, "SCAN ME");
    c.fillStyle = "#ffffff";
    c.textAlign = "left";
    words(c, a.subline, W * 0.05, H - W * 0.17, W * 0.55, Math.round(W * 0.036), 700);
    creditLine(c, a, W * 0.05, H - W * 0.05, W, "#ffffff", "left");
  },
  digicam(c, a, W, H) {
    cover(c, a.photo, 0, 0, W, H);
    const flash = c.createRadialGradient(W / 2, H * 0.42, W * 0.15, W / 2, H / 2, Math.max(W, H) * 0.72);
    flash.addColorStop(0, "rgba(255,255,255,.10)");
    flash.addColorStop(1, "rgba(0,0,0,.6)");
    c.fillStyle = flash;
    c.fillRect(0, 0, W, H);
    c.fillStyle = "#ffffff";
    c.textAlign = "left";
    words(c, a.headline, W * 0.05, W * 0.05, W * 0.9, Math.round(W * 0.068), 800);
    const side = W * 0.32;
    sticker(c, a.code, W - side - W * 0.05, H - side * 1.17 - W * 0.05, side, "SCAN ME");
    const d = new Date(), two = (n: number) => String(n).padStart(2, "0");
    c.save();
    c.shadowColor = "#ff6a00";
    c.shadowBlur = W * 0.012;
    c.fillStyle = "#ffa62b";
    c.textAlign = "left";
    words(c, `'${two(d.getFullYear() % 100)} ${two(d.getMonth() + 1)} ${two(d.getDate())}`, W * 0.05, H - W * 0.16, W * 0.55, Math.round(W * 0.055), 700, "ui-monospace, Menlo, Consolas, monospace");
    c.restore();
    c.fillStyle = "#ffffff";
    words(c, a.subline, W * 0.05, H - W * 0.09, W * 0.55, Math.round(W * 0.03), 600);
    creditLine(c, a, W * 0.05, H - W * 0.045, W, "#ffffff", "left");
  },
  frosted(c, a, W, H) {
    blurred(c, a.photo, W, H, "rgba(30,27,75,.18)");
    const pw = Math.min(W * 0.84, H * 0.7), ph = Math.min(H * 0.86, pw * 1.3);
    const x = (W - pw) / 2, y = (H - ph) / 2;
    c.fillStyle = "rgba(255,255,255,.8)";
    box(c, x, y, pw, ph, pw * 0.07);
    c.fill();
    const r = pw * 0.14;
    c.save();
    c.beginPath();
    c.arc(W / 2, y + r + pw * 0.06, r, 0, Math.PI * 2);
    c.clip();
    cover(c, a.photo, W / 2 - r, y + pw * 0.06, r * 2, r * 2);
    c.restore();
    c.fillStyle = "#111827";
    c.textAlign = "center";
    let top = y + r * 2 + pw * 0.09;
    top += words(c, a.headline, W / 2, top, pw * 0.86, Math.round(pw * 0.075), 800);
    top += words(c, a.subline, W / 2, top + pw * 0.01, pw * 0.86, Math.round(pw * 0.037), 500) + pw * 0.04;
    const side = Math.min(pw * 0.68, y + ph - top - pw * 0.04);
    sticker(c, a.code, (W - side) / 2, top, side, "");
    creditLine(c, a, W / 2, H - W * 0.038, W, "#ffffff");
  },
};

export function photoCard(c: Ctx, a: PhotoArt, W: number, H: number) {
  c.save();
  LAYOUTS[a.style](c, a, W, H);
  c.restore();
}

/** person's photo, scaled down so phones stay fast */
export async function loadPhoto(file: Blob): Promise<Photo> {
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = canvasOf(bmp.width * s, bmp.height * s);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return c;
}

/** sample pictures drawn here, so there is nothing to license or download */
export const SAMPLES = [
  { id: "sunset", name: "Sunset" },
  { id: "neon", name: "Night out" },
  { id: "bloom", name: "Flowers" },
] as const;

export function samplePhoto(id: string): Photo {
  const W = 1200, c = canvasOf(W, W), x = c.getContext("2d")!;
  let n = 7;
  const rand = () => ((n = (n * 16807) % 2147483647) / 2147483647);
  const sky = (stops: string[]) => {
    const g = x.createLinearGradient(0, 0, 0, W);
    stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
    x.fillStyle = g;
    x.fillRect(0, 0, W, W);
  };
  const dot = (cx: number, cy: number, r: number, fill: string) => {
    x.fillStyle = fill;
    x.beginPath();
    x.arc(cx, cy, r, 0, Math.PI * 2);
    x.fill();
  };
  if (id === "neon") {
    sky(["#120a2e", "#3b0764", "#0f172a"]);
    for (let i = 0; i < 90; i++) dot(rand() * W, rand() * W, 12 + rand() * 90, ["rgba(236,72,153,.35)", "rgba(34,211,238,.3)", "rgba(250,204,21,.28)"][i % 3]);
  } else if (id === "bloom") {
    sky(["#fde2e4", "#fbcfe8", "#ddd6fe"]);
    for (let i = 0; i < 26; i++) {
      const cx = rand() * W, cy = rand() * W, r = 45 + rand() * 80, fill = ["#f43f5e", "#f97316", "#a855f7", "#ec4899"][i % 4];
      for (let p = 0; p < 6; p++) dot(cx + Math.cos((p * Math.PI) / 3) * r * 0.75, cy + Math.sin((p * Math.PI) / 3) * r * 0.75, r * 0.52, fill);
      dot(cx, cy, r * 0.42, "#fde047");
    }
  } else {
    sky(["#312e81", "#be185d", "#fb923c", "#fde68a"]);
    dot(W * 0.5, W * 0.56, W * 0.2, "#fff3c4");
    [["#7c2d5b", 0.66], ["#4c1d4f", 0.76], ["#1e1033", 0.87]].forEach(([fill, level], i) => {
      x.fillStyle = fill as string;
      x.beginPath();
      x.moveTo(0, W);
      for (let k = 0; k <= 8; k++) x.lineTo((k * W) / 8, W * (level as number) - rand() * W * (0.13 - i * 0.03));
      x.lineTo(W, W);
      x.fill();
    });
  }
  return c;
}
