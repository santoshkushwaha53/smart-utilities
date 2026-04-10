import { CommonModule } from "@angular/common";
import { Component, computed, inject, signal } from "@angular/core";
import { ActivatedRoute, NavigationEnd, Router, RouterModule } from "@angular/router";
import { filter } from "rxjs/operators";

import { SOCIAL_TOOLS, SocialToolConfig } from "../../pages/tools/social/social.registry";
import { DB_QUERY_TOOLS } from "../../pages/dev-tools/db-query/tools/tool-registry";
import { CODE_BEAUTIFIER_TOOLS } from "../../pages/dev-tools/data-formatters/code-beautifiers/tools/tool-registry";

import type { BeautifierTool } from "../../pages/dev-tools/data-formatters/code-beautifiers/types";
import type { DbTool } from "../../pages/dev-tools/db-query/types";

export type Accent = "blue" | "pink" | "orange" | "cyan" | "purple" | "green";

export type SubhomeIcon =
  | "lock"
  | "image"
  | "repeat"
  | "search"
  | "folder"
  | "code"
  | "qr"
  | "calc"
  | "social"
  | "contact"
  | "link"
  | "text"
  | "star"
  | "phone"
  | "globe"
  | "calendar"
  | "format"
  | "db"
  | "convert"
  | "validate"
  | "seo"
  | "design"
  | "camera";

export type SubhomeLink = {
  title: string;
  desc: string;
  path: string;
  accent: Accent;
  icon: SubhomeIcon;
  badge?: string;
};

type ModuleKey =
  | "home"
  | "tools"
  | "pdf"
  | "file-conversion"
  | "image-tools"
  | "audio-video-studio"
  | "calculators"
  | "office-tools"
  | "dev-tools"
  | "social"
  | "qr"
  | "default";

function deepestRoute(ar: ActivatedRoute): ActivatedRoute {
  let r = ar;
  while (r.firstChild) r = r.firstChild;
  return r;
}

/* =========================================================
   MAIN FAMILY LINKS
   ========================================================= */
const FAMILY_LINKS: readonly SubhomeLink[] = [
  {
    title: "All Tools",
    desc: "Browse the full SmartUtilitiesAI tools hub.",
    path: "/tools",
    accent: "blue",
    icon: "star",
  },
  {
    title: "PDF Tools",
    desc: "Merge, split, rotate, OCR, compress and protect PDF files.",
    path: "/tools/pdf",
    accent: "blue",
    icon: "folder",
  },
  {
    title: "Image Tools",
    desc: "Resize, compress, enhance, edit and convert images.",
    path: "/tools/image-tools",
    accent: "pink",
    icon: "image",
  },
  {
    title: "Audio & Video",
    desc: "Trim, convert, extract audio and edit media in browser.",
    path: "/tools/audio-video-studio",
    accent: "purple",
    icon: "camera",
  },
  {
    title: "Office Tools",
    desc: "CSV, Excel, JSON, XML, invoices and office utilities.",
    path: "/tools/office-tools",
    accent: "green",
    icon: "folder",
  },
  {
    title: "QR Tools",
    desc: "Create QR codes for text, URL, Wi-Fi, vCard and more.",
    path: "/tools/qr",
    accent: "cyan",
    icon: "qr",
  },
  {
    title: "Calculators",
    desc: "EMI, GST, discount, finance and daily-use calculators.",
    path: "/tools/calculators",
    accent: "orange",
    icon: "calc",
  },
  {
    title: "Developer Tools",
    desc: "Formatters, beautifiers, validators and DB/query tools.",
    path: "/dev-tools",
    accent: "green",
    icon: "code",
  },
  {
    title: "Social Tools",
    desc: "Create bios, hashtags, captions and social content.",
    path: "/tools/social",
    accent: "pink",
    icon: "social",
  },
] as const;

const HOME_FAMILY_CARDS: readonly SubhomeLink[] = [
  ...FAMILY_LINKS,
  {
    title: "Hashing & Security",
    desc: "Generate MD5, SHA, HMAC, BCrypt and other secure hashes locally.",
    path: "/tools/hash-generator",
    accent: "blue",
    icon: "lock",
    badge: "Secure",
  },
  {
    title: "File Comparator",
    desc: "Compare text, JSON and other content locally with clean diffs.",
    path: "/tools/file-comparator",
    accent: "purple",
    icon: "search",
    badge: "Useful",
  },
] as const;

/* =========================================================
   ROUTE RULES
   ========================================================= */
const MODULE_RULES: Array<{ key: ModuleKey; match: (url: string) => boolean }> = [
  { key: "home", match: (u) => u === "/" },
  { key: "tools", match: (u) => u === "/tools" },

  { key: "office-tools", match: (u) => u.startsWith("/tools/office-tools") },
  { key: "audio-video-studio", match: (u) => u.startsWith("/tools/audio-video-studio") },
  { key: "pdf", match: (u) => u.startsWith("/tools/pdf") || u.includes("/pdf/") },
  { key: "file-conversion", match: (u) => u.startsWith("/tools/file-conversion") },
  { key: "image-tools", match: (u) => u.startsWith("/tools/image-tools") },
  { key: "calculators", match: (u) => u.startsWith("/tools/calculators") },
  { key: "dev-tools", match: (u) => u.startsWith("/dev-tools") },
  { key: "social", match: (u) => u.startsWith("/tools/social") },
  { key: "qr", match: (u) => u.startsWith("/tools/qr") || u.startsWith("/tools/qr-code") },
];

function getModuleKey(url: string): ModuleKey {
  const clean = url.split("?")[0].split("#")[0];
  const found = MODULE_RULES.find((r) => r.match(clean));
  return found?.key ?? "default";
}

/* =========================================================
   QR TOOLS
   ========================================================= */
const QR_CARDS: readonly SubhomeLink[] = [
  { title: "Text QR", desc: "QR for messages, notes or short instructions.", path: "/tools/qr/text", accent: "blue", icon: "text" },
  { title: "URL QR", desc: "Open any website instantly with scan.", path: "/tools/qr/url", accent: "cyan", icon: "link" },
  { title: "Wi-Fi QR", desc: "Share SSID and password quickly.", path: "/tools/qr/wifi", accent: "green", icon: "qr" },

  { title: "Email QR", desc: "Open draft email with subject and message.", path: "/tools/qr/email", accent: "orange", icon: "contact" },
  { title: "Phone Call QR", desc: "Tap to call instantly.", path: "/tools/qr/phone", accent: "green", icon: "phone" },
  { title: "WhatsApp QR", desc: "Start WhatsApp chat quickly.", path: "/tools/qr/whatsapp", accent: "green", icon: "social" },

  { title: "vCard QR", desc: "Share contact cards fast.", path: "/tools/qr/vcard", accent: "purple", icon: "contact" },
  { title: "Location QR", desc: "Open maps location directly.", path: "/tools/qr/location", accent: "cyan", icon: "search" },
  { title: "Event QR", desc: "Share event, RSVP or wedding details.", path: "/tools/qr/event", accent: "pink", icon: "calendar" },

  { title: "Google Review QR", desc: "Collect customer reviews faster.", path: "/tools/qr/google-review", accent: "orange", icon: "star" },
  { title: "Menu QR", desc: "Perfect for cafe and restaurant menus.", path: "/tools/qr/menu", accent: "orange", icon: "folder" },
  { title: "Business Website QR", desc: "Open website instantly.", path: "/tools/qr/website", accent: "purple", icon: "globe" },
] as const;

/* =========================================================
   SOCIAL TOOLS
   ========================================================= */
function socialAccent(slug: string): Accent {
  if (slug.includes("instagram") || slug.includes("bio")) return "pink";
  if (slug.includes("hashtag")) return "cyan";
  if (slug.includes("caption")) return "green";
  if (slug.includes("viral-hook")) return "orange";
  if (slug.includes("fancy")) return "purple";
  if (slug.includes("whatsapp")) return "green";
  if (slug.includes("utm")) return "blue";
  if (slug.includes("content-plan")) return "orange";
  if (slug.includes("link-preview")) return "purple";
  return "pink";
}

function socialIcon(slug: string): SubhomeIcon {
  if (slug.includes("instagram-bio")) return "social";
  if (slug.includes("hashtag")) return "search";
  if (slug.includes("caption")) return "text";
  if (slug.includes("viral-hook")) return "star";
  if (slug.includes("fancy")) return "text";
  if (slug.includes("whatsapp")) return "phone";
  if (slug.includes("utm")) return "link";
  if (slug.includes("content-plan")) return "calendar";
  if (slug.includes("link-preview")) return "search";
  return "social";
}

function buildSocialCards(): readonly SubhomeLink[] {
  return SOCIAL_TOOLS.map((t: SocialToolConfig): SubhomeLink => ({
    title: t.title,
    desc: t.shortDesc,
    path: `/tools/social/${t.slug}`,
    accent: socialAccent(t.slug),
    icon: socialIcon(t.slug),
    badge: t.recommended ? "Recommended" : undefined,
  }));
}

/* =========================================================
   CALCULATORS
   ========================================================= */
const CALC_CARDS: readonly SubhomeLink[] = [
  { title: "EMI Calculator", desc: "Monthly EMI, interest and total payable.", path: "/tools/calculators/emi", accent: "orange", icon: "calc", badge: "Most used" },
  { title: "Loan Calculator", desc: "Quick loan estimate with rate and tenure.", path: "/tools/calculators/loan", accent: "orange", icon: "calc" },
  { title: "Loan Eligibility", desc: "Estimate eligible loan by salary or income.", path: "/tools/calculators/loan-eligibility", accent: "green", icon: "search" },
  { title: "Simple Interest", desc: "Calculate simple interest fast.", path: "/tools/calculators/simple-interest", accent: "blue", icon: "calc" },
  { title: "Compound Interest", desc: "Compound growth with flexible frequency.", path: "/tools/calculators/compound-interest", accent: "purple", icon: "calc" },
  { title: "SIP Calculator", desc: "Estimate SIP growth and maturity.", path: "/tools/calculators/sip", accent: "pink", icon: "calc" },
  { title: "FD Calculator", desc: "Fixed deposit maturity estimate.", path: "/tools/calculators/fd", accent: "cyan", icon: "calc" },
  { title: "RD Calculator", desc: "Recurring deposit maturity estimate.", path: "/tools/calculators/rd", accent: "cyan", icon: "calc" },
  { title: "Currency Converter", desc: "Convert currency quickly in one place.", path: "/tools/calculators/currency", accent: "blue", icon: "repeat" },
  { title: "GST + EMI Combo", desc: "Calculate GST and EMI together.", path: "/tools/calculators/gst-emi-combo", accent: "orange", icon: "repeat", badge: "High traffic" },
  { title: "GST Calculator", desc: "Add or remove GST instantly.", path: "/tools/calculators/gst", accent: "orange", icon: "calc", badge: "Popular" },
  { title: "Discount", desc: "Find discount amount and final price.", path: "/tools/calculators/discount", accent: "pink", icon: "calc" },
  { title: "Price Compare", desc: "Compare price of multiple items.", path: "/tools/calculators/price-compare", accent: "purple", icon: "search" },
  { title: "Profit Margin", desc: "Margin from cost and selling price.", path: "/tools/calculators/profit-margin", accent: "green", icon: "calc" },
] as const;

/* =========================================================
   DEV TOOLS
   ========================================================= */
const DEV_HOME_CARDS: readonly SubhomeLink[] = [
  { title: "Data Formatters", desc: "JSON, XML, YAML, CSV, Markdown and text tools.", path: "/dev-tools/data-formatters", accent: "blue", icon: "format", badge: "Popular" },
  { title: "Code Beautifiers", desc: "Format and minify JS, TS, HTML, CSS, SQL and more.", path: "/dev-tools/code-beautifiers", accent: "purple", icon: "code", badge: "Daily" },
  { title: "Database & Query Tools", desc: "SQL formatter, query helper and JSON→SQL tools.", path: "/dev-tools/db-query/sql-beautifier", accent: "cyan", icon: "db", badge: "Pro" },
  { title: "Converters", desc: "Convert between technical formats quickly.", path: "/dev-tools/converters", accent: "green", icon: "convert", badge: "Most used" },
  { title: "Validation & Lint", desc: "Validate and lint input formats with clean errors.", path: "/dev-tools/validation", accent: "orange", icon: "validate", badge: "Pro" },
  { title: "Sitemap & Robots", desc: "Generate sitemap.xml and robots.txt locally.", path: "/dev-tools/sitemap-generator", accent: "blue", icon: "seo", badge: "SEO" },
] as const;

const DATA_FORMATTER_CARDS: readonly SubhomeLink[] = [
  { title: "JSON", desc: "Beautify, minify and auto-fix JSON.", path: "/dev-tools/data-formatters/json", accent: "purple", icon: "format", badge: "Popular" },
  { title: "XML", desc: "Indent, normalize and format XML.", path: "/dev-tools/data-formatters/xml", accent: "cyan", icon: "format" },
  { title: "YAML", desc: "Pretty-print and validate YAML.", path: "/dev-tools/data-formatters/yaml", accent: "pink", icon: "format" },
  { title: "CSV Viewer", desc: "View CSV as table with delimiter options.", path: "/dev-tools/data-formatters/csv", accent: "green", icon: "format" },
  { title: "INI / Properties", desc: "Normalize key-value config files.", path: "/dev-tools/data-formatters/ini", accent: "blue", icon: "format" },
  { title: "Markdown", desc: "Format Markdown with live preview use case.", path: "/dev-tools/data-formatters/markdown", accent: "orange", icon: "format" },
  { title: "Text Cleaner", desc: "Trim spaces and remove empty lines fast.", path: "/dev-tools/data-formatters/text-cleaner", accent: "purple", icon: "format" },
] as const;

function buildCodeBeautifierCards(): readonly SubhomeLink[] {
  return (CODE_BEAUTIFIER_TOOLS as readonly BeautifierTool[]).map((t: BeautifierTool) => ({
    title: t.title,
    desc: t.description,
    path: `/dev-tools/code-beautifiers/${t.id}`,
    accent: "purple",
    icon: "code",
    badge: t.mode === "minify" ? "Minify" : "Beautify",
  }));
}

function buildDbQueryCards(): readonly SubhomeLink[] {
  return (DB_QUERY_TOOLS as readonly DbTool[]).map((t: DbTool) => ({
    title: t.title,
    desc: t.description,
    path: `/dev-tools/db-query/${t.id}`,
    accent: "cyan",
    icon: "db",
  }));
}

/* =========================================================
   PDF TOOLS
   ========================================================= */
const PDF_CARDS: readonly SubhomeLink[] = [
  { title: "PDF Hub", desc: "Back to all PDF tools.", path: "/tools/pdf", accent: "blue", icon: "folder", badge: "Hub" },
  { title: "Merge PDF", desc: "Combine multiple PDFs into one file.", path: "/tools/pdf/merge", accent: "blue", icon: "folder" },
  { title: "Split PDF", desc: "Split or extract PDF pages quickly.", path: "/tools/pdf/split", accent: "orange", icon: "folder" },
  { title: "Delete Pages", desc: "Remove pages you do not need.", path: "/tools/pdf/delete-pages", accent: "pink", icon: "folder" },
  { title: "Rotate Pages", desc: "Rotate PDF pages 90/180/270 degrees.", path: "/tools/pdf/rotate", accent: "cyan", icon: "repeat" },
  { title: "PDF OCR", desc: "Extract text from scanned PDFs.", path: "/tools/pdf/ocr", accent: "purple", icon: "search", badge: "OCR" },
  { title: "PDF to Images", desc: "Export pages as PNG or JPG locally.", path: "/tools/pdf/to-images", accent: "pink", icon: "image" },
  { title: "Images to PDF", desc: "Combine images into one PDF.", path: "/tools/pdf/from-images", accent: "purple", icon: "image" },
  { title: "Compress PDF", desc: "Reduce file size while keeping quality.", path: "/tools/pdf/compress", accent: "green", icon: "repeat" },
  { title: "Unlock PDF", desc: "Remove restrictions using known password.", path: "/tools/pdf/unlock", accent: "green", icon: "lock" },
  { title: "Protect PDF", desc: "Add password protection locally.", path: "/tools/pdf/protect", accent: "pink", icon: "lock" },
  { title: "Highlight PDF", desc: "Highlight areas and add notes locally.", path: "/tools/pdf/highlight", accent: "purple", icon: "search" },
] as const;

/* =========================================================
   IMAGE TOOLS
   ========================================================= */
const IMAGE_CARDS: readonly SubhomeLink[] = [
  { title: "Image Editor", desc: "Crop, rotate, flip, add text and quick edits.", path: "/tools/image-tools/crop", accent: "blue", icon: "image", badge: "Most used" },
  { title: "Compress Image", desc: "Reduce image size for web, email and chat.", path: "/tools/image-tools/image-compressor", accent: "green", icon: "repeat", badge: "Popular" },
  { title: "Resize Image", desc: "Exact width and height with aspect lock.", path: "/tools/image-tools/resize-image/custom", accent: "green", icon: "repeat" },
  { title: "Remove Background", desc: "Remove or blur image background locally.", path: "/tools/image-tools/remove-background/remove-bg", accent: "purple", icon: "image", badge: "Trending" },
  { title: "Image Converter", desc: "Convert JPG, PNG, WebP, AVIF and more.", path: "/tools/image-tools/jpg-to-png", accent: "pink", icon: "repeat" },
  { title: "Enhancer", desc: "Sharpen, improve lighting and clean noise.", path: "/tools/image-tools/sharpen-image", accent: "cyan", icon: "image" },
  { title: "Filters & Effects", desc: "Apply sketch, grayscale, sepia and more.", path: "/tools/image-tools/grayscale", accent: "purple", icon: "image" },
  { title: "Bulk Convert", desc: "Batch convert multiple images together.", path: "/tools/image-tools/batch-convert", accent: "purple", icon: "repeat" },
  { title: "Passport Photo", desc: "Create passport and visa photos with exact sizes.", path: "/tools/image-tools/passport-photo", accent: "orange", icon: "camera", badge: "Pro" },
  { title: "RAW Photo Processor", desc: "Convert RAW photos to common formats.", path: "/tools/image-tools/raw-processor", accent: "purple", icon: "camera" },
] as const;

/* =========================================================
   AUDIO / VIDEO TOOLS
   ========================================================= */
const AV_CARDS: readonly SubhomeLink[] = [
  { title: "Studio Hub", desc: "Back to audio and video tools hub.", path: "/tools/audio-video-studio", accent: "purple", icon: "camera", badge: "Hub" },
  { title: "Video Editor", desc: "Trim, mute, rotate, flip and export locally.", path: "/tools/audio-video-studio/video-editor", accent: "purple", icon: "camera", badge: "Popular" },
  { title: "Video Converter", desc: "Convert videos directly in browser.", path: "/tools/audio-video-studio/video-converter", accent: "blue", icon: "repeat" },
  { title: "Trim / Split Video", desc: "Cut videos and split clips quickly.", path: "/tools/audio-video-studio/video-trim-split", accent: "orange", icon: "repeat" },
  { title: "Audio Extractor", desc: "Extract audio from any selected video.", path: "/tools/audio-video-studio/audio-extractor", accent: "green", icon: "phone" },
  { title: "Media Download Studio", desc: "Handle media download workflows in one place.", path: "/tools/audio-video-studio/media-download-studio", accent: "cyan", icon: "link" },
  { title: "Animation Video Studio", desc: "Create scene-based animated videos.", path: "/tools/audio-video-studio/animation-video-studio", accent: "pink", icon: "design" },
] as const;

/* =========================================================
   OFFICE TOOLS
   ========================================================= */
const OFFICE_CARDS: readonly SubhomeLink[] = [
  { title: "CSV → Excel", desc: "Convert CSV to XLSX with proper sheets.", path: "/tools/office-tools/csv-to-excel", accent: "green", icon: "repeat", badge: "Most used" },
  { title: "Excel → CSV", desc: "Export Excel sheet into clean CSV.", path: "/tools/office-tools/excel-to-csv", accent: "blue", icon: "repeat", badge: "Most used" },
  { title: "Excel Tools Hub", desc: "Open dedicated Excel workflows for cleaning, converting, and merging.", path: "/tools/office-tools/excel-tools", accent: "green", icon: "repeat", badge: "Hub" },
  { title: "JSON → CSV", desc: "Flatten JSON into table columns.", path: "/tools/office-tools/json-to-csv", accent: "cyan", icon: "code" },
  { title: "CSV → JSON", desc: "Convert CSV rows into JSON objects.", path: "/tools/office-tools/csv-to-json", accent: "cyan", icon: "code" },
  { title: "XML → JSON", desc: "Convert XML for modern integrations.", path: "/tools/office-tools/xml-to-json", accent: "purple", icon: "code" },
  { title: "JSON → XML", desc: "Convert JSON into configurable XML.", path: "/tools/office-tools/json-to-xml", accent: "purple", icon: "code" },
  { title: "Markdown → HTML", desc: "Convert Markdown to clean HTML.", path: "/tools/office-tools/markdown-to-html", accent: "orange", icon: "repeat" },
  { title: "HTML → PDF", desc: "Export HTML into a shareable PDF.", path: "/tools/office-tools/html-to-pdf", accent: "purple", icon: "repeat" },
  { title: "File Renaming", desc: "Rename many files with patterns and numbering.", path: "/tools/office-tools/file-renaming", accent: "orange", icon: "folder", badge: "Batch" },
  { title: "Invoice Generator", desc: "Create invoices locally with print or PDF.", path: "/tools/office-tools/invoice-generator", accent: "green", icon: "calc", badge: "Pro" },
  { title: "Email & Text Utils", desc: "Templates, formatter and bulk replace helpers.", path: "/tools/office-tools/email-text-utils", accent: "blue", icon: "contact", badge: "Office" },
  { title: "Excel Append", desc: "Append and merge multiple Excel files.", path: "/tools/office-tools/excel-append", accent: "green", icon: "repeat", badge: "Office" },
] as const;

/* =========================================================
   FILE CONVERSION
   ========================================================= */
const FILE_CONVERSION_CARDS: readonly SubhomeLink[] = [
  { title: "PDF Tools", desc: "Merge, split, OCR, protect and manage PDFs.", path: "/tools/pdf", accent: "blue", icon: "folder" },
  { title: "Image Tools", desc: "Convert, compress and resize images.", path: "/tools/image-tools", accent: "pink", icon: "image" },
  { title: "Office Tools", desc: "Convert Excel, CSV, JSON, XML and more.", path: "/tools/office-tools", accent: "green", icon: "repeat" },
  { title: "Audio & Video", desc: "Convert and edit media locally.", path: "/tools/audio-video-studio", accent: "purple", icon: "camera" },
] as const;

/* =========================================================
   MODULE CARD MAP
   ========================================================= */
const MODULE_CARDS: Record<ModuleKey, readonly SubhomeLink[]> = {
  home: HOME_FAMILY_CARDS,
  tools: HOME_FAMILY_CARDS,
  pdf: PDF_CARDS,
  "file-conversion": FILE_CONVERSION_CARDS,
  "image-tools": IMAGE_CARDS,
  "audio-video-studio": AV_CARDS,
  calculators: CALC_CARDS,
  "office-tools": OFFICE_CARDS,
  "dev-tools": DEV_HOME_CARDS,
  social: buildSocialCards(),
  qr: QR_CARDS,
  default: HOME_FAMILY_CARDS,
};

@Component({
  selector: "app-subhome-links",
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: "./subhome-links.html",
  styleUrls: ["./subhome-links.scss"],
})
export class SubhomeLinksComponent {
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  familyLinks = FAMILY_LINKS;

  showSubhomeLinks = signal(true);
  subhomeLayout = signal<"grid" | "strip">("grid");
  subhomeTitle = signal("Explore related SmartUtilitiesAI tools");
  currentUrl = signal(this.router.url);

  iconEmoji = (icon: SubhomeIcon): string => {
    const map: Record<SubhomeIcon, string> = {
      lock: "🔒",
      image: "🖼️",
      repeat: "🔁",
      search: "🔎",
      folder: "📁",
      code: "💻",
      qr: "🔳",
      calc: "🧮",
      social: "📣",
      contact: "📩",
      link: "🔗",
      text: "📝",
      star: "⭐",
      phone: "📞",
      globe: "🌍",
      calendar: "📅",
      format: "🧾",
      db: "🗄️",
      convert: "🔄",
      validate: "✅",
      seo: "🗺️",
      design: "🎨",
      camera: "📸",
    };

    return map[icon] ?? "✨";
  };

  private getCardsForUrl = (url: string): readonly SubhomeLink[] => {
    const clean = url.split("?")[0].split("#")[0];
    const key = getModuleKey(clean);

    if (key === "dev-tools") {
      if (clean.startsWith("/dev-tools/data-formatters")) return DATA_FORMATTER_CARDS;
      if (clean.startsWith("/dev-tools/code-beautifiers")) return buildCodeBeautifierCards();
      if (clean.startsWith("/dev-tools/db-query")) return buildDbQueryCards();
      return DEV_HOME_CARDS;
    }

    return MODULE_CARDS[key] ?? MODULE_CARDS.default;
  };

  subhomeLinks = computed(() => this.getCardsForUrl(this.currentUrl()));

  private applyRouteMeta(): void {
    this.currentUrl.set(this.router.url);

    const dRoute = deepestRoute(this.route);
    const data = dRoute.snapshot.data ?? {};
    const sub = (data as any)?.["subhome"] ?? {};

    this.showSubhomeLinks.set(sub.enabled !== false);
    this.subhomeTitle.set(sub.title ?? "Explore related SmartUtilitiesAI tools");
    this.subhomeLayout.set(sub.layout ?? "grid");
  }

  constructor() {
    this.applyRouteMeta();

    this.router.events
      .pipe(filter((e) => e instanceof NavigationEnd))
      .subscribe(() => this.applyRouteMeta());
  }
}