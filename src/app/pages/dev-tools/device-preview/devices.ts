export type Kind = "phone" | "tablet" | "screen";
export type Device = { id: string; group: string; name: string; w: number; h: number; kind: Kind };

// CSS screen sizes (portrait for phones and tablets). Display zoom settings on a real device can change them.
const list = (group: string, kind: Kind, rows: string): Device[] =>
  rows.split(",").map((row) => {
    const [name, size] = row.split(":");
    const [w, h] = size.split("x").map(Number);
    return { id: name.toLowerCase().replace(/\+/g, " plus").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""), group, name, w, h, kind };
  });

export const DEVICES: Device[] = [
  ...list("Apple iPhone", "phone", "iPhone SE:375x667,iPhone 8 Plus:414x736,iPhone 11:414x896,iPhone 11 Pro:375x812,iPhone 12 mini:375x812,iPhone 12:390x844,iPhone 13 mini:375x812,iPhone 13:390x844,iPhone 13 Pro:390x844,iPhone 13 Pro Max:428x926,iPhone 14:390x844,iPhone 14 Plus:428x926,iPhone 14 Pro:393x852,iPhone 14 Pro Max:430x932,iPhone 15:393x852,iPhone 15 Plus:430x932,iPhone 15 Pro:393x852,iPhone 15 Pro Max:430x932,iPhone 16e:390x844,iPhone 16:393x852,iPhone 16 Plus:430x932,iPhone 16 Pro:402x874,iPhone 16 Pro Max:440x956,iPhone 17:402x874,iPhone 17 Pro:402x874,iPhone 17 Pro Max:440x956"),
  ...list("Samsung", "phone", "Galaxy S21:360x800,Galaxy S22:360x780,Galaxy S22 Ultra:384x824,Galaxy S23:360x780,Galaxy S23+:384x832,Galaxy S23 Ultra:384x824,Galaxy S24:360x780,Galaxy S24+:384x832,Galaxy S24 Ultra:384x832,Galaxy S25:360x780,Galaxy S25+:384x832,Galaxy S25 Ultra:412x891,Galaxy A15:384x832,Galaxy A54:360x780,Galaxy A55:360x780,Galaxy Z Flip 5:360x880,Galaxy Z Fold 5 (closed):344x882,Galaxy Z Fold 5 (open):673x841"),
  ...list("Oppo", "phone", "Oppo A78:360x800,Oppo A98:360x804,Oppo Reno8:360x800,Oppo Reno10:360x804,Oppo Reno11:360x804,Oppo Find X5:360x804,Oppo Find X8:360x792"),
  ...list("Google, OnePlus, Xiaomi and more", "phone", "Pixel 7:412x915,Pixel 8:412x915,Pixel 8 Pro:448x998,Pixel 9:412x923,OnePlus 11:412x919,Xiaomi 13:393x873,Redmi Note 12:393x873,Vivo V29:360x800,Huawei P30:360x780,Small phone:360x640"),
  ...list("Tablets", "tablet", "iPad mini:744x1133,iPad 9th gen:810x1080,iPad 10th gen:820x1180,iPad Air 11:820x1180,iPad Air 13:1024x1366,iPad Pro 11:834x1194,iPad Pro 13:1032x1376,Galaxy Tab S9:800x1280,Galaxy Tab S9 Ultra:924x1480,Surface Pro:912x1368"),
  ...list("Computers", "screen", "Small laptop:1280x800,Laptop:1366x768,MacBook Air 13:1470x956,MacBook Pro 14:1512x982,MacBook Pro 16:1728x1117,Desktop:1440x900,Full HD desktop:1920x1080,Large desktop:2560x1440"),
];

/** what the body of a device looks like: its camera cut-out, corners, bezels and status bar */
export type Look = "island" | "notch" | "home" | "punch" | "ultra" | "drop" | "tablet" | "laptop" | "monitor" | "plain";

export function lookOf(d: { name: string; kind: Kind; id: string }): Look {
  const n = d.name;
  if (d.kind === "tablet") return "tablet";
  if (d.kind === "screen") return /desktop/i.test(n) ? "monitor" : "laptop";
  if (d.id === "custom" || n === "Small phone") return "plain";
  if (/^iPhone (SE|8)/.test(n)) return "home";
  if (/^iPhone (11|12|13|14($| Plus)|16e)/.test(n)) return "notch";
  if (n.startsWith("iPhone")) return "island";
  if (/Ultra/.test(n)) return "ultra";
  if (/A15|Oppo A|Redmi|P30/.test(n)) return "drop";
  return "punch";
}

/** frame thickness around the screen, and the height of the status bar, in CSS px */
export const BODY: Record<Look, { side: number; top: number; bottom: number; status: number }> = {
  island: { side: 12, top: 12, bottom: 12, status: 54 },
  notch: { side: 14, top: 14, bottom: 14, status: 47 },
  home: { side: 18, top: 96, bottom: 104, status: 20 },
  punch: { side: 9, top: 11, bottom: 13, status: 36 },
  ultra: { side: 7, top: 10, bottom: 11, status: 36 },
  drop: { side: 11, top: 13, bottom: 24, status: 34 },
  tablet: { side: 22, top: 22, bottom: 22, status: 24 },
  laptop: { side: 14, top: 22, bottom: 34, status: 0 },
  monitor: { side: 14, top: 14, bottom: 54, status: 0 },
  plain: { side: 12, top: 12, bottom: 12, status: 0 },
};

/** Approximate height the phone or tablet browser takes from the page, portrait, below the status bar. */
export function barsOf(look: Look, kind: Kind, turned: boolean): { top: number; bottom: number } {
  if (kind === "screen") return { top: 80, bottom: 0 };
  if (look === "plain" || (turned && kind === "phone")) return { top: 0, bottom: 0 };
  if (look === "island") return { top: 0, bottom: 139 };
  if (look === "notch") return { top: 0, bottom: 133 };
  if (look === "home") return { top: 0, bottom: 99 };
  if (look === "tablet") return { top: 50, bottom: 0 };
  return { top: 56, bottom: 48 };
}
