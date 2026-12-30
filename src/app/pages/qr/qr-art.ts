import QRCodeStyling from "qr-code-styling";
import { Photo, PhotoStyleId, photoCard } from "./qr-photo";

/** Draws the finished design. The preview and every download use this one drawing. */
export type Design = {
  id: string;
  name: string;
  /** page background, top to bottom */
  bg: [string, string];
  text: string;
  /** code colour: always dark on a white tile, so every phone can read it */
  code: string;
  dots: "rounded" | "dots" | "classy-rounded" | "square" | "extra-rounded";
  corner: "extra-rounded" | "square" | "dot";
  decor?: "rings" | "frame" | "confetti" | "hearts";
  accent: string;
};

export const DESIGNS: Design[] = [
  { id: "clean", name: "Clean", bg: ["#ffffff", "#f3f4f8"], text: "#111827", code: "#111827", dots: "rounded", corner: "extra-rounded", accent: "#4f46e5" },
  { id: "bold", name: "Violet", bg: ["#6d28d9", "#4338ca"], text: "#ffffff", code: "#2e1065", dots: "extra-rounded", corner: "extra-rounded", decor: "rings", accent: "#c4b5fd" },
  { id: "sunset", name: "Sunset", bg: ["#c2410c", "#be185d"], text: "#ffffff", code: "#500724", dots: "dots", corner: "extra-rounded", decor: "rings", accent: "#fed7aa" },
  { id: "night", name: "Midnight", bg: ["#0b1220", "#1e293b"], text: "#f8fafc", code: "#0f172a", dots: "classy-rounded", corner: "extra-rounded", decor: "frame", accent: "#38bdf8" },
  { id: "cafe", name: "Café", bg: ["#fdf6ec", "#f0dfc8"], text: "#3b2415", code: "#3b2415", dots: "rounded", corner: "extra-rounded", decor: "frame", accent: "#a16207" },
  { id: "fresh", name: "Fresh", bg: ["#065f46", "#0f766e"], text: "#ffffff", code: "#064e3b", dots: "rounded", corner: "dot", decor: "rings", accent: "#a7f3d0" },
  { id: "party", name: "Festival", bg: ["#991b1b", "#7f1d1d"], text: "#fef3c7", code: "#450a0a", dots: "classy-rounded", corner: "extra-rounded", decor: "confetti", accent: "#fbbf24" },
  { id: "love", name: "Love", bg: ["#fff1f2", "#ffd9e2"], text: "#881337", code: "#881337", dots: "dots", corner: "extra-rounded", decor: "hearts", accent: "#e11d48" },
];

export type Size = { id: "post" | "story" | "poster" | "sheet"; name: string; hint: string; w: number; h: number };
export const SIZES: Size[] = [
  { id: "post", name: "Square", hint: "Posts and stickers", w: 1080, h: 1080 },
  { id: "story", name: "Status", hint: "WhatsApp status and stories", w: 1080, h: 1920 },
  { id: "poster", name: "Poster", hint: "A4 print", w: 1240, h: 1754 },
  { id: "sheet", name: "Stickers", hint: "12 on one A4 page", w: 1240, h: 1754 },
];

export type Art = { photo: Photo | null; style: PhotoStyleId; dot: number; design: Design; size: Size; data: string; headline: string; subline: string; logo: string; credit: boolean; color: string };

export async function codeImage(data: string, d: Design, color: string, logo: string, type: "png" | "svg"): Promise<Blob> {
  const code = color || d.code;
  const qr = new QRCodeStyling({
    width: 1024, height: 1024, margin: 0, data, type: type === "svg" ? "svg" : "canvas",
    qrOptions: { errorCorrectionLevel: logo ? "H" : "M" },
    dotsOptions: { type: d.dots, color: code },
    cornersSquareOptions: { type: d.corner, color: code },
    cornersDotOptions: { type: d.corner === "square" ? "square" : "dot", color: code },
    backgroundOptions: { color: "#ffffff" },
    image: logo || undefined,
    imageOptions: { imageSize: 0.3, margin: 8, hideBackgroundDots: true, crossOrigin: "anonymous" },
  });
  return (await qr.getRawData(type)) as Blob;
}

function rounded(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

const font = (weight: number, px: number) => `${weight} ${px}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;

/** Shrinks and wraps until the text fits in two lines, so it can never run over the code. */
function fit(c: CanvasRenderingContext2D, text: string, weight: number, px: number, width: number): { px: number; lines: string[] } {
  for (; ; px -= 4) {
    c.font = font(weight, px);
    const lines: string[] = [];
    for (const word of text.split(/\s+/).filter(Boolean)) {
      const next = lines.length ? `${lines[lines.length - 1]} ${word}` : word;
      if (lines.length && c.measureText(next).width <= width) lines[lines.length - 1] = next;
      else lines.push(word);
    }
    const ok = lines.length <= 2 && lines.every((l) => c.measureText(l).width <= width);
    if (ok) return { px, lines };
    if (px <= 24) {
      const short = lines.slice(0, 2).map((l, i) => {
        let s = l + (i === 1 && lines.length > 2 ? "…" : "");
        while (s.length > 2 && c.measureText(s).width > width) s = s.slice(0, -2) + "…";
        return s;
      });
      return { px, lines: short };
    }
  }
}

function decorate(c: CanvasRenderingContext2D, d: Design, W: number, H: number) {
  c.save();
  c.fillStyle = c.strokeStyle = d.accent;
  if (d.decor === "frame") {
    c.lineWidth = W * 0.006;
    rounded(c, W * 0.035, W * 0.035, W * 0.93, H - W * 0.07, W * 0.04);
    c.stroke();
  }
  if (d.decor === "rings") {
    c.globalAlpha = 0.16;
    c.lineWidth = W * 0.045;
    for (const [x, y, r] of [[0, 0, 0.22], [W, H, 0.3]]) {
      c.beginPath();
      c.arc(x, y, W * r, 0, Math.PI * 2);
      c.stroke();
    }
  }
  if (d.decor === "confetti" || d.decor === "hearts") {
    // fixed positions near the edges, so each download looks the same
    const spots = [[0.08, 0.06], [0.2, 0.03], [0.86, 0.05], [0.93, 0.15], [0.05, 0.3], [0.95, 0.42], [0.04, 0.68], [0.94, 0.72], [0.1, 0.93], [0.24, 0.97], [0.8, 0.95], [0.91, 0.89]];
    spots.forEach(([x, y], i) => {
      const s = W * (0.012 + (i % 3) * 0.005);
      if (d.decor === "hearts") {
        c.font = font(700, s * 3);
        c.textAlign = "center";
        c.fillText("♥", x * W, y * H);
      } else {
        c.beginPath();
        c.arc(x * W, y * H, s, 0, Math.PI * 2);
        c.fill();
      }
    });
  }
  c.restore();
}

/** one design filling a W x H box at the origin */
function card(c: CanvasRenderingContext2D, a: Art, code: ImageBitmap, W: number, H: number) {
  if (a.photo) return photoCard(c, { ...a, photo: a.photo, code }, W, H);
  const d = a.design;
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, d.bg[0]);
  g.addColorStop(1, d.bg[1]);
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  decorate(c, d, W, H);

  c.textAlign = "center";
  c.textBaseline = "top";
  const width = W * 0.84;
  const head = fit(c, a.headline, 800, Math.round(W * 0.078), width);
  const sub = a.subline ? fit(c, a.subline, 500, Math.round(W * 0.036), width) : null;
  const headH = head.lines.length * head.px * 1.15;
  const subH = sub ? sub.lines.length * sub.px * 1.35 + W * 0.02 : 0;
  const creditH = a.credit ? W * 0.06 : 0;
  const gap = W * 0.04;
  const tile = Math.min(W * 0.72, H - headH - subH - creditH - gap - W * 0.1);
  let y = (H - creditH - (headH + subH + gap + tile)) / 2;

  c.fillStyle = d.text;
  c.font = font(800, head.px);
  for (const l of head.lines) {
    c.fillText(l, W / 2, y);
    y += head.px * 1.15;
  }
  if (sub) {
    y += W * 0.02;
    c.font = font(500, sub.px);
    for (const l of sub.lines) {
      c.fillText(l, W / 2, y);
      y += sub.px * 1.35;
    }
  }
  y += gap;

  c.save();
  c.shadowColor = "rgba(0,0,0,.18)";
  c.shadowBlur = W * 0.04;
  c.shadowOffsetY = W * 0.012;
  c.fillStyle = "#ffffff";
  rounded(c, (W - tile) / 2, y, tile, tile, tile * 0.07);
  c.fill();
  c.restore();
  // white border around the code (quiet zone) is what scanners need
  const inner = tile * 0.84;
  c.drawImage(code, (W - inner) / 2, y + (tile - inner) / 2, inner, inner);

  if (a.credit) {
    c.globalAlpha = 0.7;
    c.fillStyle = d.text;
    c.font = font(600, Math.round(W * 0.024));
    c.fillText("Made free at smartutilitiesai.com", W / 2, H - W * 0.06);
    c.globalAlpha = 1;
  }
}

export async function drawArt(canvas: HTMLCanvasElement, a: Art): Promise<void> {
  const code = await createImageBitmap(await codeImage(a.data, a.design, a.color, a.logo, "png"));
  const { w, h, id } = a.size;
  // draw off screen first, so a slow earlier drawing cannot mix with a newer one
  const page = document.createElement("canvas");
  page.width = w;
  page.height = h;
  const c = page.getContext("2d")!;
  if (id !== "sheet") {
    card(c, a, code, w, h);
  } else {
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, w, h);
    const m = 40, gap = 20, cw = (w - 2 * m - 2 * gap) / 3, ch = (h - 2 * m - 3 * gap) / 4;
    const one = document.createElement("canvas");
    one.width = Math.round(cw);
    one.height = Math.round(ch);
    card(one.getContext("2d")!, { ...a, credit: false }, code, one.width, one.height);
    for (let r = 0; r < 4; r++) for (let k = 0; k < 3; k++) c.drawImage(one, m + k * (cw + gap), m + r * (ch + gap));
  }
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(page, 0, 0);
}

/** true when the chosen code colour is dark enough against white to scan */
export function scannable(hex: string): boolean {
  const n = parseInt(hex.slice(1), 16);
  const lin = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const l = 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return 1.05 / (l + 0.05) >= 4.5;
}
