import { CommonModule } from "@angular/common";
import { Component, computed, inject, signal } from "@angular/core";
import { ActivatedRoute, NavigationEnd, Router, RouterModule } from "@angular/router";
import { filter } from "rxjs/operators";

import { SOCIAL_TOOLS, SocialToolConfig } from "../../pages/tools/social/social.registry"; // ✅ adjust path if needed
import { DB_QUERY_TOOLS } from "../../pages/dev-tools/db-query/tools/tool-registry"; // ✅ fixed //
import { CODE_BEAUTIFIER_TOOLS } from "../../pages/dev-tools/data-formatters/code-beautifiers/tools/tool-registry";

import type { BeautifierTool } from "../../pages/dev-tools/data-formatters/code-beautifiers/types";
import type { DbTool } from "../../pages/dev-tools/db-query/types";

export type Accent = "blue" | "pink" | "orange" | "cyan" | "purple" | "green";

/** ✅ Icons are now “keys” that map to emoji */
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
  // ✅ Dev-tools icons used in your arrays
  | "format"
  | "db"
  | "convert"
  | "validate"
  | "seo"
  | "design"
  |"camera";

export type SubhomeLink = {
  title: string;
  desc: string;
  path: string;
  accent: Accent;
  icon: SubhomeIcon;
  badge?: string;
};

export const SUBHOME_LINKS: readonly SubhomeLink[] = [
  {
    title: "Hashing & Security",
    desc: "Generate cryptographic hashes with 50+ algorithms including MD5, SHA-256, SHA-512, BCrypt, and HMAC.",
    path: "/tools/hash-generator",
    accent: "blue",
    icon: "lock",
  },
  {
    title: "Image Processing",
    desc: "Edit, convert, compress, and optimize images. Apply filters, add text, crop, resize, and more.",
    path: "/tools/image-tools",
    accent: "pink",
    icon: "image",
  },
  {
    title: "QR Code Generator",
    desc: "Create trending QR codes: Wi-Fi, Contact Card, Payment, Location, URL, Text, Email and Phone.",
    path: "/tools/qr",
    accent: "cyan",
    icon: "qr",
  },
  {
    title: "File Comparator",
    desc: "Compare text & JSON files locally. Highlight changes, ignore whitespace/case, and export diff.",
    path: "/tools/file-comparator",
    accent: "purple",
    icon: "search",
  },
  {
    title: "Daily Calculators",
    desc: "EMI, GST, Discount, Fuel cost, Salary, Currency, Price Compare & Grocery budget.",
    path: "/tools/calculators",
    accent: "orange",
    icon: "calc",
  },
  {
    title: "File Conversion",
    desc: "Convert between image formats, create PDFs, and work with office documents — all in your browser.",
    path: "/tools/file-conversion",
    accent: "orange",
    icon: "repeat",
  },
  {
    title: "Developer Utilities",
    desc: "UUID generator, JWT decoder, regex tester, URL encoder, code minifier, and formatters.",
    path: "/dev-tools",
    accent: "green",
    icon: "code",
  },
  {
    title: "Social Media Tools",
    desc: "Bios, captions, hashtags, fancy text and WhatsApp links. Fast, privacy-first.",
    path: "/tools/social",
    accent: "pink",
    icon: "social",
  },
] as const;

type ModuleKey =
  | "home"
  | "pdf"
  | "file-conversion"
  | "image-tools"
  | "calculators"
  | "office-tools"
  | "dev-tools"
  | "social"
  | "qr"
  | "default";

const MODULE_RULES: Array<{ key: ModuleKey; match: (url: string) => boolean }> = [
  { key: "office-tools", match: (u) => u.startsWith("/tools/office-tools") },
  { key: "pdf", match: (u) => u.startsWith("/tools/pdf") || u.includes("/pdf/") },
  { key: "file-conversion", match: (u) => u.startsWith("/tools/file-conversion") },
  { key: "image-tools", match: (u) => u.startsWith("/tools/image-tools") },
  { key: "calculators", match: (u) => u.startsWith("/tools/calculators") },
  { key: "dev-tools", match: (u) => u.startsWith("/dev-tools") },

  { key: "social", match: (u) => u.startsWith("/tools/social") },
  { key: "qr", match: (u) => u.startsWith("/tools/qr") || u.startsWith("/tools/qr-code") },
];

function deepestRoute(ar: ActivatedRoute): ActivatedRoute {
  let r = ar;
  while (r.firstChild) r = r.firstChild;
  return r;
}

function getModuleKey(url: string): ModuleKey {
  const clean = url.split("?")[0].split("#")[0];
  const found = MODULE_RULES.find((r) => r.match(clean));
  return found?.key ?? "default";
}

/* =========================
   ✅ QR cards
   ========================= */
const QR_CARDS: readonly SubhomeLink[] = [
  { title: "Text QR", desc: "QR for any message or instruction.", path: "/tools/qr/text", accent: "blue", icon: "text" },
  { title: "URL QR", desc: "Open any link instantly.", path: "/tools/qr/url", accent: "cyan", icon: "link" },
  { title: "Wi-Fi QR", desc: "Share Wi-Fi (SSID + password).", path: "/tools/qr/wifi", accent: "green", icon: "qr" },

  { title: "Email QR", desc: "Open email draft with subject/message.", path: "/tools/qr/email", accent: "orange", icon: "contact" },
  { title: "Phone Call QR", desc: "Tap to call instantly.", path: "/tools/qr/phone", accent: "green", icon: "phone" },
  { title: "WhatsApp QR", desc: "Chat link QR for business.", path: "/tools/qr/whatsapp", accent: "green", icon: "social" },

  { title: "vCard QR", desc: "Contact card QR.", path: "/tools/qr/vcard", accent: "purple", icon: "contact" },
  { title: "Location QR", desc: "Open map location.", path: "/tools/qr/location", accent: "cyan", icon: "search" },
  { title: "Event / Wedding QR", desc: "RSVP + details QR.", path: "/tools/qr/event", accent: "pink", icon: "calendar" },

  { title: "Google Review QR", desc: "Collect reviews faster.", path: "/tools/qr/google-review", accent: "orange", icon: "star" },
  { title: "Menu QR", desc: "Open menu (perfect for tables).", path: "/tools/qr/menu", accent: "orange", icon: "folder" },
  { title: "Business Website QR", desc: "Open website instantly.", path: "/tools/qr/website", accent: "purple", icon: "globe" },

  { title: "Attendance QR", desc: "Open attendance form quickly.", path: "/tools/qr/attendance", accent: "green", icon: "qr" },
  { title: "Brochure / PDF QR", desc: "Open brochure/catalog link.", path: "/tools/qr/brochure", accent: "pink", icon: "folder" },
  { title: "Emergency Call QR", desc: "Call emergency number.", path: "/tools/qr/emergency", accent: "orange", icon: "phone" },
] as const;

/* =========================
   ✅ Social cards from registry
   ========================= */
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

/* =========================
   ✅ Calculators
   ========================= */
const CALC_CARDS: readonly SubhomeLink[] = [
  { title: "EMI Calculator", desc: "Monthly EMI, interest and total payable.", path: "/tools/calculators/emi", accent: "orange", icon: "calc", badge: "Most used" },
  { title: "Loan Calculator", desc: "Quick loan estimate with tenure + rate.", path: "/tools/calculators/loan", accent: "orange", icon: "calc" },
  { title: "Loan Eligibility", desc: "Estimate eligible loan amount by income.", path: "/tools/calculators/loan-eligibility", accent: "green", icon: "search" },
  { title: "Simple Interest", desc: "Calculate SI for principal, rate, time.", path: "/tools/calculators/simple-interest", accent: "blue", icon: "calc" },
  { title: "Compound Interest", desc: "Compound growth with frequency options.", path: "/tools/calculators/compound-interest", accent: "purple", icon: "calc" },
  { title: "SIP Calculator", desc: "SIP returns + maturity estimate.", path: "/tools/calculators/sip", accent: "pink", icon: "calc" },
  { title: "FD Calculator", desc: "Fixed deposit maturity amount.", path: "/tools/calculators/fd", accent: "cyan", icon: "calc" },
  { title: "RD Calculator", desc: "Recurring deposit maturity amount.", path: "/tools/calculators/rd", accent: "cyan", icon: "calc" },
  { title: "Currency Converter", desc: "Convert currency quickly (local compute).", path: "/tools/calculators/currency", accent: "blue", icon: "repeat" },
  { title: "GST + EMI Combo", desc: "GST + EMI combined calculator.", path: "/tools/calculators/gst-emi-combo", accent: "orange", icon: "repeat", badge: "High traffic" },

  { title: "GST Calculator", desc: "GST add/remove quickly.", path: "/tools/calculators/gst", accent: "orange", icon: "calc", badge: "Most used" },
  { title: "Discount", desc: "Discounted price instantly.", path: "/tools/calculators/discount", accent: "pink", icon: "calc" },
  { title: "Price Compare", desc: "Compare multiple products price.", path: "/tools/calculators/price-compare", accent: "purple", icon: "search" },
  { title: "Profit Margin", desc: "Margin from cost & selling price.", path: "/tools/calculators/profit-margin", accent: "green", icon: "calc" },
] as const;

/* =========================
   ✅ Dev Tools cards
   ========================= */
const DEV_HOME_CARDS: readonly SubhomeLink[] = [
  { title: "Data Formatters", desc: "JSON, XML, YAML, CSV, INI, Markdown, cleaner.", path: "/dev-tools/data-formatters", accent: "blue", icon: "format", badge: "Popular" },
  { title: "Code Beautifiers", desc: "Format/minify JS, TS, HTML, CSS, SQL and more.", path: "/dev-tools/code-beautifiers", accent: "purple", icon: "code", badge: "Daily" },
  { title: "Database & Query Tools", desc: "SQL formatter + EXPLAIN helper + JSON→SQL.", path: "/dev-tools/db-query/sql-beautifier", accent: "cyan", icon: "db", badge: "Pro" },
  { title: "Converters", desc: "Convert between dev formats for integrations.", path: "/dev-tools/converters", accent: "green", icon: "convert", badge: "Most used" },
  { title: "Validation & Lint", desc: "Validate inputs with clear errors.", path: "/dev-tools/validation", accent: "orange", icon: "validate", badge: "Pro" },
  { title: "Sitemap & Robots", desc: "Generate sitemap.xml + robots.txt locally.", path: "/dev-tools/sitemap-generator", accent: "blue", icon: "seo", badge: "SEO" },
];

const DATA_FORMATTER_CARDS: readonly SubhomeLink[] = [
  { title: "JSON", desc: "Beautify + minify + auto-fix.", path: "/dev-tools/data-formatters/json", accent: "purple", icon: "format", badge: "Popular" },
  { title: "XML", desc: "Indent + normalize XML.", path: "/dev-tools/data-formatters/xml", accent: "cyan", icon: "format" },
  { title: "YAML", desc: "Pretty + validate YAML.", path: "/dev-tools/data-formatters/yaml", accent: "pink", icon: "format" },
  { title: "CSV Viewer", desc: "Table view + delimiter options.", path: "/dev-tools/data-formatters/csv", accent: "green", icon: "format" },
  { title: "INI / Properties", desc: "Normalize key=value config.", path: "/dev-tools/data-formatters/ini", accent: "blue", icon: "format" },
  { title: "Markdown", desc: "Live preview + format.", path: "/dev-tools/data-formatters/markdown", accent: "orange", icon: "format" },
  { title: "Text Cleaner", desc: "Trim spaces + remove blank lines.", path: "/dev-tools/data-formatters/text-cleaner", accent: "purple", icon: "format" },
];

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

/* =========================
   ✅ Module cards
   ========================= */
const MODULE_CARDS: Record<ModuleKey, readonly SubhomeLink[]> = {
  home: SUBHOME_LINKS,

  pdf: [
    { title: "PDF to Images", desc: "Export PDF pages as PNG/JPG locally.", path: "/tools/pdf/to-images", accent: "pink", icon: "image" },
    { title: "Images to PDF", desc: "Combine images into a single PDF.", path: "/tools/pdf/from-images", accent: "purple", icon: "image" },

    { title: "Merge PDF", desc: "Combine multiple PDFs into one.", path: "/tools/pdf/merge", accent: "blue", icon: "folder" },
    { title: "Split PDF", desc: "Split / extract PDF pages.", path: "/tools/pdf/split", accent: "orange", icon: "folder" },
    { title: "Delete Pages", desc: "Remove unwanted pages.", path: "/tools/pdf/delete-pages", accent: "pink", icon: "folder" },
    { title: "Rotate Pages", desc: "Rotate pages 90/180/270 degrees.", path: "/tools/pdf/rotate", accent: "cyan", icon: "repeat" },
    { title: "Highlight PDF", desc: "Highlight areas + add remarks locally.", path: "/tools/pdf/highlight", accent: "purple", icon: "search" },

    { title: "Unlock PDF", desc: "Remove restrictions (with password you know).", path: "/tools/pdf/unlock", accent: "green", icon: "lock" },
    { title: "Protect PDF", desc: "Add password protection locally.", path: "/tools/pdf/protect", accent: "pink", icon: "lock" },

    { title: "Compress PDF", desc: "Reduce PDF size while keeping quality.", path: "/tools/pdf/compress", accent: "green", icon: "repeat" },
    { title: "PDF Tools", desc: "Back to PDF hub.", path: "/tools/pdf", accent: "blue", icon: "search" },
  ] as const,

  "office-tools": [
    { title: "CSV → Excel", desc: "Convert CSV to XLSX with headers and clean sheets.", path: "/tools/office-tools/csv-to-excel", accent: "green", icon: "repeat", badge: "Most used" },
    { title: "Excel → CSV", desc: "Export XLSX sheet to CSV for uploads and pipelines.", path: "/tools/office-tools/excel-to-csv", accent: "blue", icon: "repeat", badge: "Most used" },
    { title: "JSON → CSV", desc: "Flatten JSON into table columns for Excel and BI.", path: "/tools/office-tools/json-to-csv", accent: "cyan", icon: "code", badge: "Featured" },
    { title: "CSV → JSON", desc: "Convert rows into JSON objects using header keys.", path: "/tools/office-tools/csv-to-json", accent: "cyan", icon: "code", badge: "Featured" },
    { title: "XML → JSON", desc: "Convert XML to JSON for integrations and legacy data.", path: "/tools/office-tools/xml-to-json", accent: "purple", icon: "code", badge: "Legacy" },
    { title: "JSON → XML", desc: "Convert JSON to XML with configurable root node.", path: "/tools/office-tools/json-to-xml", accent: "purple", icon: "code", badge: "Legacy" },
    { title: "Markdown → HTML", desc: "Convert Markdown to clean HTML for docs and emails.", path: "/tools/office-tools/markdown-to-html", accent: "orange", icon: "repeat", badge: "Docs" },
    { title: "HTML → PDF", desc: "Export HTML into a shareable PDF for archiving.", path: "/tools/office-tools/html-to-pdf", accent: "purple", icon: "repeat", badge: "Share" },
    { title: "File Renaming", desc: "Batch rename locally — patterns, numbering, ZIP.", path: "/tools/office-tools/file-renaming", accent: "orange", icon: "folder", badge: "Batch" },
    { title: "Invoice Generator", desc: "Create invoices locally — items, tax, PDF/print.", path: "/tools/office-tools/invoice-generator", accent: "green", icon: "calc", badge: "Pro" },
    { title: "Email & Text Utils", desc: "Templates, formatter, case convert, bulk replace.", path: "/tools/office-tools/email-text-utils", accent: "blue", icon: "contact", badge: "Office" },
    { title: "Excel Append", desc: "Append/merge multiple Excel files into one sheet.", path: "/tools/office-tools/excel-append", accent: "green", icon: "repeat", badge: "Office" },
  ] as const,

  "file-conversion": [
    { title: "PDF Tools", desc: "Merge, split, unlock, rotate and more.", path: "/tools/pdf", accent: "blue", icon: "folder" },
    { title: "Image Tools", desc: "Convert/compress/resize images.", path: "/tools/image-tools", accent: "pink", icon: "image" },
    { title: "Office Tools", desc: "Convert Word/Excel/PPT formats.", path: "/tools/file-conversion", accent: "orange", icon: "repeat" },
  ] as const,

  "image-tools": [
    { title: "Image Editor", desc: "Crop, rotate, flip, add text and quick fixes.", path: "/tools/image-tools/crop", accent: "blue", icon: "image", badge: "Most Used" },
    { title: "Compress Image", desc: "Reduce size for WhatsApp, email, web.", path: "/tools/image-tools/image-compressor", accent: "green", icon: "repeat", badge: "Most Used" },
    { title: "Resize Image", desc: "Exact width/height with aspect lock.", path: "/tools/image-tools/resize-image/custom", accent: "green", icon: "repeat", badge: "Popular" },
    { title: "Remove Background", desc: "Remove BG / blur BG locally.", path: "/tools/image-tools/remove-background/remove-bg", accent: "purple", icon: "image", badge: "Popular" },
    { title: "Image Converter", desc: "JPG/PNG/WebP/AVIF/GIF + batch tools.", path: "/tools/image-tools/jpg-to-png", accent: "pink", icon: "repeat", badge: "Popular" },
    { title: "Enhancer", desc: "Sharpen, denoise, lighting and color fixes.", path: "/tools/image-tools/sharpen-image", accent: "cyan", icon: "image" },
    { title: "Filters & Effects", desc: "Grayscale, sepia, vignette, pixelate.", path: "/tools/image-tools/grayscale", accent: "purple", icon: "image" },
    { title: "Bulk Convert", desc: "Batch conversions for many images.", path: "/tools/image-tools/batch-convert", accent: "purple", icon: "repeat" },
   { title: "Passport Photo", desc: "Create perfect passport/visa photos — exact size, background, enhance, export. 100% private.", path: "/tools/image-tools/passport-photo.", accent: "purple", icon: "repeat" },
    { title: "RAW Photo Processor", desc: "Batch convert RAW photos to JPG/PNG/WebP with watermark and quality controls — private, browser-only processing", path: "/tools/image-tools/raw-processor", accent: "purple", icon: "camera" },
 
  ] as const,

  calculators: CALC_CARDS,

  // base dev-tools (refined further by URL)
  "dev-tools": DEV_HOME_CARDS,

  social: buildSocialCards(),
  qr: QR_CARDS,

  default: SUBHOME_LINKS,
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

  showSubhomeLinks = signal(true);
  subhomeLayout = signal<"grid" | "strip">("grid");
  subhomeTitle = signal("Meet our full product family");
  currentUrl = signal(this.router.url);

  /** ✅ icon -> emoji */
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
      camera:"📸"
    };

    return map[icon] ?? "✨";
  };

  private getCardsForUrl = (url: string): readonly SubhomeLink[] => {
    const clean = url.split("?")[0].split("#")[0];
    const key = getModuleKey(clean);

    // ✅ Dev-tools sub sections
    if (key === "dev-tools") {
      if (clean.startsWith("/dev-tools/data-formatters")) return DATA_FORMATTER_CARDS;
      if (clean.startsWith("/dev-tools/code-beautifiers")) return buildCodeBeautifierCards();
      if (clean.startsWith("/dev-tools/db-query")) return buildDbQueryCards();
      return DEV_HOME_CARDS;
    }

    return MODULE_CARDS[key] ?? MODULE_CARDS.default;
  };

  subhomeLinks = computed(() => this.getCardsForUrl(this.currentUrl()));

  constructor() {
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => {
      this.currentUrl.set(this.router.url);

      const dRoute = deepestRoute(this.route);
      const data = dRoute.snapshot.data ?? {};
      const sub = (data as any)?.["subhome"] ?? {};

      this.showSubhomeLinks.set(sub.enabled !== false);
      this.subhomeTitle.set(sub.title ?? "Meet our full product family");
      this.subhomeLayout.set(sub.layout ?? "grid");
    });
  }
}