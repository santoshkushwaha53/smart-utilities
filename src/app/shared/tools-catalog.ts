// FILE: src/app/shared/tools-catalog.ts
// Single source of truth for the site-wide tool catalog used by the home
// page grid and the header's global search. Keeping this in one place means
// a new card added here shows up in both places automatically.

export type ToolAccent = "blue" | "pink" | "orange" | "cyan" | "purple" | "green" | "yellow";

export type ToolIcon =
  | "pdf"
  | "lock"
  | "image"
  | "repeat"
  | "search"
  | "code"
  | "qr"
  | "calc"
  | "social"
  | "office"
  | "ai"
  | "camera"
  | "shield"
  | "graduation-cap"
  | "secruity"
  | "monitor";

export type ToolCard = {
  title: string;
  desc: string;
  cta: string;
  path: string;
  accent: ToolAccent;
  icon: ToolIcon;
  badge?: string;
  keywords?: string; // used for search
};

export type ScoredToolCard = ToolCard & { score: number };

export const TOOLS_CATALOG: ToolCard[] = [
  {
    title: "PDF Tools",
    desc: "Merge, split, compress, convert, and edit PDFs in one place.",
    cta: "Open PDF Tools",
    path: "/tools/pdf",
    accent: "orange",
    icon: "pdf",
    badge: "Most Popular",
    keywords:
      "pdf merge split compress pdf to word word to pdf image to pdf excel to pdf scan to pdf add page numbers repair pdf compare pdf crop pdf reorganize pdf redact pdf watermark rotate unlock protect",
  },
  {
    title: "Security Tools",
    desc: "Test hashes, check certificates, validate headers, and analyze security.",
    cta: "Open Security Tools",
    path: "/tools/security",
    accent: "blue",
    icon: "shield",
    keywords:
      "hash cracker ssl certificate cors validator security headers jwt debugger api key validator encryption",
  },
  {
    title: "Image Tools Studio",
    desc: "Resize, compress, convert, crop, watermark, and optimize images.",
    cta: "Open Image Tools",
    path: "/tools/image-tools",
    accent: "pink",
    icon: "image",
    badge: "Trending",
    keywords: "image compress resize convert png jpg webp watermark",
  },
  {
    title: "QR Code Studio",
    desc: "Create QR codes for Wi-Fi, UPI, links, text, contacts, and more.",
    cta: "Generate QR",
    path: "/tools/qr-code",
    accent: "cyan",
    icon: "qr",
    keywords: "qr wifi upi vcard url text whatsapp",
  },
  {
    title: "Barcode Generator",
    desc: "Create Code 128, EAN, UPC, Code 39, and other print-ready barcodes instantly with live preview and downloads.",
    cta: "Open Barcode Generator",
    path: "/barcode",
    accent: "cyan",
    icon: "qr",
    badge: "New",
    keywords: "barcode generator code128 code39 ean13 ean8 upc barcode label inventory retail shipping svg png pdf",
  },
  {
    title: "File Compare Tools",
    desc: "Compare text and JSON files side by side with clear differences.",
    cta: "Compare Files",
    path: "/tools/file-comparator",
    accent: "purple",
    icon: "search",
    keywords: "diff compare json text changes",
  },
  {
    title: "Smart Calculators",
    desc: "Use EMI, GST, salary, discount, fuel, and price calculators.",
    cta: "Open Calculators",
    path: "/tools/calculators",
    accent: "orange",
    icon: "calc",
    keywords: "emi gst salary calculator discount fuel",
  },
  {
    title: "Universal File Converter",
    desc: "Convert files between CSV, Excel, JSON, XML, and image formats.",
    cta: "View Converters",
    path: "/tools/file-conversion",
    accent: "orange",
    icon: "repeat",
    keywords: "converter csv excel json xml image convert",
  },
  {
    title: "Developer Tools Hub",
    desc: "Format, validate, encode, decode, minify, and test developer data.",
    cta: "Open Dev Tools",
    path: "/dev-tools",
    accent: "green",
    icon: "code",
    keywords: "dev tools json formatter jwt regex minify encode decode",
  },
  {
    title: "Social Media Studio",
    desc: "Create bios, captions, hashtags, fancy text, and share links.",
    cta: "Open Social Tools",
    path: "/tools/social",
    accent: "pink",
    icon: "social",
    keywords: "hashtags captions bio whatsapp link utm",
  },
  {
    title: "Office Productivity Tools",
    desc: "Work faster with CSV, Excel, JSON, tables, and office helpers.",
    cta: "Open Office Tools",
    path: "/tools/office-tools",
    accent: "cyan",
    icon: "office",
    keywords: "office excel csv json markdown table",
  },
  {
    title: "Excel Tools Home",
    desc: "Access dedicated Excel workflows for cleaning, conversion, and merging.",
    cta: "Open Excel Tools",
    path: "/tools/office-tools/excel-tools",
    accent: "cyan",
    icon: "office",
    keywords: "excel clean duplicate trim headers merge",
  },
  {
    title: "AI Tools Hub",
    desc: "Generate smart writing, resume help, SEO text, and business copy.",
    cta: "Open AI Tools",
    path: "/ai-tools",
    accent: "purple",
    icon: "ai",
    keywords: "ai tools resume ats checker caption bio hashtag summarizer rewrite seo meta schema keyword generator",
  },
  {
    title: "Audio + Video Studio",
    desc: "Trim, convert, resize, extract audio, and edit media locally.",
    cta: "Open Studio",
    path: "/tools/audio-video-studio",
    accent: "purple",
    icon: "camera",
    keywords:
      "video trim cut split audio trim extract audio mp3 from video convert video mp4 webm mov convert audio mp3 wav aac m4a ogg reels shorts tiktok whatsapp resize aspect ratio merge video merge audio gif maker thumbnail captions srt vtt metadata cleaner local no upload privacy",
  },
  {
    title: "Web Trust & Network",
    desc: "Check website trust signals, domain details, speed, and usage.",
    cta: "Open Web Tools",
    path: "/tools/web-trust",
    accent: "blue",
    icon: "shield",
    badge: "New",
    keywords:
      "website safety checker fake website fraud scam phishing domain origin website history whois ssl https website trust network speed test internet speed download upload ping jitter data usage bandwidth site checker",
  },
  {
    title: "Direct Device Share",
    desc: "Share files, photos, and videos between nearby devices using QR pairing and secure browser-to-browser transfer.",
    cta: "Open Direct Share",
    path: "/tools/local-share",
    accent: "cyan",
    icon: "qr",
    badge: "New",
    keywords:
      "direct share webrtc qr pair local transfer p2p nearby share hotspot wifi browser file photo video no upload privacy",
  },
  {
    title: "Private Messenger",
    desc: "Set your name, choose an avatar, pair with QR, and start a live private chat and file exchange directly between browsers.",
    cta: "Open Private Messenger",
    path: "/private-messenger",
    accent: "cyan",
    icon: "social",
    badge: "New",
    keywords:
      "private messenger secure chat qr chat browser chat webrtc p2p realtime chat avatar username file share no server storage privacy",
  },
  {
    title: "Live Camera Monitor",
    desc: "Use your phone, laptop, or webcam as a live private camera, pair with QR or session code, and watch the stream in real time from another browser.",
    cta: "Open Live Camera Monitor",
    path: "/live-camera-monitor",
    accent: "cyan",
    icon: "camera",
    badge: "New",
    keywords:
      "live camera monitor phone as cctv webcam monitor browser camera webrtc private live stream qr connect remote viewer secure camera smartutilitiesai",
  },
  {
    title: "Screen Share",
    desc: "Share your full screen, browser tab, or app window directly from the browser, connect with QR or session code, and let another user watch securely in real time without uploads.",
    cta: "Open Screen Share",
    path: "/screen-share",
    accent: "cyan",
    icon: "monitor",
    badge: "New",
    keywords:
      "screen share browser based qr connect live screen sharing private screen stream tab sharing window sharing full screen sharing webrtc secure smartutilitiesai",
  },
  {
    title: "Currency Converter & Forecast",
    desc: "Convert currencies, view historical exchange rates, compare pairs, and explore smart forecast estimates.",
    cta: "Open Currency Tool",
    path: "/tools/calculators/currency-converter-forecast",
    accent: "orange",
    icon: "calc",
    badge: "New",
    keywords:
      "currency converter exchange rate forex historical rates past rates rate history future prediction forecast estimate usd inr myr eur gbp compare currency",
  },
  {
    title: "Gold & Silver Live Rates",
    desc: "Track live gold and silver prices, view gram and ounce rates, compare metals, and monitor smart market insights.",
    cta: "Open Metals Tool",
    path: "/finance/gold-silver-live-rates",
    accent: "orange",
    icon: "calc",
    badge: "Live",
    keywords:
      "gold rate silver rate live gold price live silver price precious metals gram rate ounce rate gold silver ratio market price xau xag gold calculator silver calculator",
  },
  {
    title: "Car Parking & Info Helper",
    desc: "Save your parking spot, add floor or pillar notes, keep a parking contact for urgent issues, track parked time, and quickly calculate walking or driving distance back to your car.",
    cta: "Open Car Helper",
    path: "/tools/car",
    accent: "cyan",
    icon: "calc",
    badge: "Useful",
    keywords:
      "car parking helper parked car locator parking contact emergency car contact save parking spot floor zone pillar basement mall airport timer parked duration walking distance calculator driving distance return to car vehicle info helper",
  },
];

/** Title > keywords > desc scoring, same weighting the home page search always used. */
export function scoreToolCard(c: ToolCard, tokens: string[]): number {
  const title = (c.title || "").toLowerCase();
  const desc = (c.desc || "").toLowerCase();
  const kw = (c.keywords || "").toLowerCase();

  let s = 0;
  for (const t of tokens) {
    if (title.includes(t)) s += title.startsWith(t) ? 70 : 45;
    else if (kw.includes(t)) s += 22;
    else if (desc.includes(t)) s += 12;
    else return 0;
  }
  if (c.badge) s += 6;
  return s;
}

/** Scored + sorted search across the catalog. Empty query returns no results. */
export function searchToolsCatalog(query: string, limit = 10): ScoredToolCard[] {
  const needle = (query || "").trim().toLowerCase();
  if (!needle) return [];
  const tokens = needle.split(/\s+/g).filter(Boolean);

  return TOOLS_CATALOG.map((c) => ({ ...c, score: scoreToolCard(c, tokens) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title))
    .slice(0, limit);
}

export function toolIconGlyph(icon: ToolIcon): string {
  switch (icon) {
    case "pdf":
      return "📄";
    case "lock":
      return "🔒";
    case "image":
      return "🖼️";
    case "qr":
      return "🔳";
    case "office":
      return "📊";
    case "code":
      return "🧩";
    case "calc":
      return "🧮";
    case "repeat":
      return "🔁";
    case "search":
      return "🔎";
    case "social":
      return "💬";
    case "ai":
      return "🤖";
    case "camera":
      return "🎬";
    case "shield":
      return "🛡️";
    case "graduation-cap":
      return "🎓";
    case "secruity":
      return "🔐";
    case "monitor":
      return "🅿️";
    default:
      return "✨";
  }
}
