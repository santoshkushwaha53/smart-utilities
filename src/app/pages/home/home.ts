import { Component, computed } from "@angular/core";
import { CommonModule } from "@angular/common";
import { Router, RouterLink } from "@angular/router";
import { FormsModule } from "@angular/forms";
import { ThemeService } from "../../core/theme.service";

type Accent = "blue" | "pink" | "orange" | "cyan" | "purple" | "green" |"yellow";

type Icon =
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
  |"ai"
  |"camera"
  | "shield"
  |"graduation-cap"
  |"secruity"
  |"monitor";

type Card = {
  title: string;
  desc: string;
  cta: string;
  path: string;
  accent: Accent;
  icon: Icon;
  badge?: string;
  keywords?: string; // used for search
};

type Sug = Card & { score: number };

@Component({
  standalone: true,
  selector: "app-home",
  imports: [CommonModule, RouterLink, FormsModule],
  templateUrl: "./home.html",
  styleUrls: ["./home.scss"],
})
export class HomeComponent {
  theme: "dark" | "light" = "light";
  q = "";

  // ✅ Typeahead state
  suggestOpen = false;
  activeIdx = 0;
  suggestions: Sug[] = [];

  constructor(private themeService: ThemeService, private router: Router) {
    this.theme = this.themeService.current;
  }

  clearSearch() {
    this.q = "";
    this.suggestions = [];
    this.suggestOpen = false;
    this.activeIdx = 0;
  }

  // ✅ keep your original filtering for grid
  filteredCards = computed(() => {
    const needle = (this.q || "").trim().toLowerCase();
    if (!needle) return this.cards;

    return this.cards.filter((c) => {
      const hay = `${c.title} ${c.desc} ${c.keywords || ""}`.toLowerCase();
      return hay.includes(needle);
    });
  });

  // ✅ called on input change: build suggestions from cards[]
  onQueryChange(v: string) {
    this.q = v ?? "";
    this.activeIdx = 0;

    const needle = this.q.trim().toLowerCase();
    if (!needle) {
      this.suggestions = [];
      this.suggestOpen = false;
      return;
    }

    const tokens = needle.split(/\s+/g).filter(Boolean);

    const scored = this.cards
      .map((c) => ({ ...c, score: this.scoreCard(c, tokens) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title))
      .slice(0, 10);

    this.suggestions = scored;
    this.suggestOpen = true;
  }

  openSuggest() {
    if (this.q.trim() && this.suggestions.length) this.suggestOpen = true;
  }

  closeSuggestSoon() {
    window.setTimeout(() => (this.suggestOpen = false), 120);
  }

  pickSuggestion(s: Card) {
    this.suggestOpen = false;
    this.router.navigateByUrl(s.path);
  }

  onKeydown(ev: KeyboardEvent) {
    if (!this.suggestOpen || !this.suggestions.length) return;

    if (ev.key === "ArrowDown") {
      ev.preventDefault();
      this.activeIdx = Math.min(this.activeIdx + 1, this.suggestions.length - 1);
    } else if (ev.key === "ArrowUp") {
      ev.preventDefault();
      this.activeIdx = Math.max(this.activeIdx - 1, 0);
    } else if (ev.key === "Enter") {
      ev.preventDefault();
      const pick = this.suggestions[this.activeIdx] ?? this.suggestions[0];
      if (pick) this.pickSuggestion(pick);
    } else if (ev.key === "Escape") {
      ev.preventDefault();
      this.suggestOpen = false;
    }
  }

  trackBySug = (_: number, s: Sug) => s.path;

  // ✅ premium scoring: title > keywords > desc
  private scoreCard(c: Card, tokens: string[]): number {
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
    // small boost for badged items
    if (c.badge) s += 6;
    return s;
  }

  // ✅ icon glyphs for dropdown
  glyph(icon: Icon): string {
  switch (icon) {
    case "pdf": return "📄";
    case "lock": return "🔒";
    case "image": return "🖼️";
    case "qr": return "🔳";
    case "office": return "📊";
    case "code": return "🧩";
    case "calc": return "🧮";
    case "repeat": return "🔁";
    case "search": return "🔎";
    case "social": return "💬";
    case "ai": return "🤖";
    case "camera": return "🎬";
    case "shield": return "🛡️";
    case "graduation-cap": return "🎓";
    case"secruity":return "🔐"
    default: return "✨";
  }
}

  // ✅ your existing cards data (unchanged)
  cards: Card[] = [
  {
    title: "PDF Tools",
    desc: "Merge, split, compress, convert, and edit PDFs in one place.",
    cta: "Open PDF Tools",
    path: "/tools/pdf",
    accent: "orange",
    icon: "pdf",
    badge: "Most Popular",
    keywords: "pdf merge split compress pdf to word word to pdf image to pdf excel to pdf scan to pdf add page numbers repair pdf compare pdf crop pdf reorganize pdf redact pdf watermark rotate unlock protect",
  },
  {
    title: "Security & Hash Tools",
    desc: "Generate MD5, SHA, HMAC, and other secure hashes instantly.",
    cta: "Try Hash Tools",
    path: "/tools/hash-generator",
    accent: "blue",
    icon: "lock",
    keywords: "hash sha256 sha512 md5 hmac bcrypt security",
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
  // {
  //   title: "AI Tools Hub",
  //   desc: "Generate smart writing, resume help, SEO text, and business copy.",
  //   cta: "Open AI Tools",
  //   path: "/ai-tools",
  //   accent: "purple",
  //   icon: "ai",
  //   keywords: "ai tools resume ats checker caption bio hashtag summarizer rewrite seo meta schema keyword generator",
  // },
  {
    title: "Audio + Video Studio",
    desc: "Trim, convert, resize, extract audio, and edit media locally.",
    cta: "Open Studio",
    path: "/tools/audio-video-studio",
    accent: "purple",
    icon: "camera",
    keywords: "video trim cut split audio trim extract audio mp3 from video convert video mp4 webm mov convert audio mp3 wav aac m4a ogg reels shorts tiktok whatsapp resize aspect ratio merge video merge audio gif maker thumbnail captions srt vtt metadata cleaner local no upload privacy"
  },
  {
    title: "Web Trust & Network",
    desc: "Check website trust signals, domain details, speed, and usage.",
    cta: "Open Web Tools",
    path: "/tools/web-trust",
    accent: "blue",
    icon: "shield",
    badge: "New",
    keywords: "website safety checker fake website fraud scam phishing domain origin website history whois ssl https website trust network speed test internet speed download upload ping jitter data usage bandwidth site checker",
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
  title: "Password Safety Lab",
  desc: "Use a browser-only password safety tool to test password strength locally, understand weak password lookups, and learn why common passwords can be found without true decryption.",
  cta: "Open Password Safety Lab",
  path: "/tools/security/security-tools-home",
  accent: "cyan",
  icon: "shield",
  badge: "New",
  keywords:
    "password safety lab password checker password strength weak password lookup hash demo browser only local secure privacy md5 sha256 password education smartutilitiesai",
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
  // {
  //   title: "Student Exam Helper",
  //   desc: "Prepare photos, signatures, PDFs, and documents for form uploads.",
  //   cta: "Open Helper",
  //   path: "/tools/student-exam-helper",
  //   accent: "green",
  //   icon: "graduation-cap",
  //   keywords: "student exam helper exam form photo resize signature resize passport photo kb reducer compress pdf merge pdf image to pdf admission form scholarship form government job form railway ssc upsc bank exam police army neet jee cuet certificate upload marksheet upload document resize jpg png pdf local no upload privacy"
  // }
];
}
