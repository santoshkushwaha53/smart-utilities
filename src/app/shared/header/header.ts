// =========================================================
// FILE: src/app/shared/header/header.ts
// (FULL REPLACE) — Fullscreen Menu Page + module-based tools
// ✅ Pages as big chips + module subtools as list
// =========================================================

import { CommonModule, DOCUMENT } from "@angular/common";
import {
  Component,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
} from "@angular/core";
import {
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,ActivatedRoute,
} from "@angular/router";
import { filter, Subscription } from "rxjs";

// ✅ adjust path to your real theme service
import { ThemeService } from "../../core/theme.service";

// ✅ registries (keep paths same as your project)
import {
  SOCIAL_TOOLS,
  SocialToolConfig,
} from "../../pages/tools/social/social.registry";
import { DB_QUERY_TOOLS } from "../../pages/dev-tools/db-query/tools/tool-registry";
import { CODE_BEAUTIFIER_TOOLS } from "../../pages/dev-tools/data-formatters/code-beautifiers/tools/tool-registry";

import type { BeautifierTool } from "../../pages/dev-tools/data-formatters/code-beautifiers/types";
import type { DbTool } from "../../pages/dev-tools/db-query/types";

export type Accent = "blue" | "pink" | "orange" | "cyan" | "purple" | "green";

/** icon keys -> emoji (same idea as your SubhomeLinks component) */
export type IconKey =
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
  | "design";

export type MenuItem = {
  title: string;
  path: string;
  accent: Accent;
  iconKey: IconKey;
  desc?: string;
  badge?: string;
};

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

/* =========================================================
   Module detection
   ========================================================= */
const MODULE_RULES: Array<{ key: ModuleKey; match: (url: string) => boolean }> =
  [
    { key: "office-tools", match: (u) => u.startsWith("/tools/office-tools") },
    { key: "pdf", match: (u) => u.startsWith("/tools/pdf") || u.includes("/pdf/") },
    { key: "file-conversion", match: (u) => u.startsWith("/tools/file-conversion") },
    { key: "image-tools", match: (u) => u.startsWith("/tools/image-tools") },
    { key: "calculators", match: (u) => u.startsWith("/tools/calculators") },
    { key: "dev-tools", match: (u) => u.startsWith("/dev-tools") },

    { key: "social", match: (u) => u.startsWith("/tools/social") },
    { key: "qr", match: (u) => u.startsWith("/tools/qr") || u.startsWith("/tools/qr-code") },
  ];

function cleanUrl(url: string): string {
  return String(url || "").split("?")[0].split("#")[0];
}

function getModuleKey(url: string): ModuleKey {
  const u = cleanUrl(url);
  const found = MODULE_RULES.find((r) => r.match(u));
  return found?.key ?? "default";
}

/* =========================================================
   Cards + lists per module
   ========================================================= */
const QUICK_HOME: readonly MenuItem[] = [
  { title: "PDF", path: "/tools/pdf", accent: "orange", iconKey: "folder" },
  { title: "Images", path: "/tools/image-tools", accent: "pink", iconKey: "image" },
  { title: "QR", path: "/tools/qr", accent: "cyan", iconKey: "qr" },
  { title: "Office", path: "/tools/office-tools", accent: "green", iconKey: "repeat" },
  { title: "Dev", path: "/dev-tools", accent: "purple", iconKey: "code" },
  { title: "Calcs", path: "/tools/calculators", accent: "orange", iconKey: "calc" },
];

const QR_ITEMS: readonly MenuItem[] = [
  { title: "Text QR", path: "/tools/qr/text", accent: "blue", iconKey: "text", desc: "QR for any message." },
  { title: "URL QR", path: "/tools/qr/url", accent: "cyan", iconKey: "link", desc: "Open any link instantly." },
  { title: "Wi-Fi QR", path: "/tools/qr/wifi", accent: "green", iconKey: "qr", desc: "Share Wi-Fi details." },

  { title: "Email QR", path: "/tools/qr/email", accent: "orange", iconKey: "contact", desc: "Open email draft." },
  { title: "Phone QR", path: "/tools/qr/phone", accent: "green", iconKey: "phone", desc: "Tap to call." },
  { title: "WhatsApp QR", path: "/tools/qr/whatsapp", accent: "green", iconKey: "social", desc: "Chat link QR." },

  { title: "vCard QR", path: "/tools/qr/vcard", accent: "purple", iconKey: "contact", desc: "Contact card QR." },
  { title: "Location QR", path: "/tools/qr/location", accent: "cyan", iconKey: "search", desc: "Open map location." },
  { title: "Event QR", path: "/tools/qr/event", accent: "pink", iconKey: "calendar", desc: "RSVP + details." },
];

const PDF_ITEMS: readonly MenuItem[] = [
  { title: "Merge", path: "/tools/pdf/merge", accent: "orange", iconKey: "folder", desc: "Combine PDFs." },
  { title: "Split", path: "/tools/pdf/split", accent: "orange", iconKey: "folder", desc: "Extract pages." },
  { title: "Compress", path: "/tools/pdf/compress", accent: "green", iconKey: "repeat", desc: "Reduce PDF size." },
  { title: "Unlock", path: "/tools/pdf/unlock", accent: "purple", iconKey: "lock", desc: "Remove restrictions." },
  { title: "To Images", path: "/tools/pdf/to-images", accent: "pink", iconKey: "image", desc: "Export pages." },
  { title: "From Images", path: "/tools/pdf/from-images", accent: "cyan", iconKey: "image", desc: "Images → PDF." },
];

const IMAGE_ITEMS: readonly MenuItem[] = [
  { title: "Compress", path: "/tools/image-tools/image-compressor", accent: "green", iconKey: "repeat", desc: "Smaller size." },
  { title: "Resize", path: "/tools/image-tools/resize-image/custom", accent: "blue", iconKey: "repeat", desc: "Exact size." },
  { title: "Remove BG", path: "/tools/image-tools/remove-background/remove-bg", accent: "purple", iconKey: "image", desc: "Cut background." },
  { title: "Convert", path: "/tools/image-tools/jpg-to-png", accent: "pink", iconKey: "repeat", desc: "Change format." },
  { title: "Crop / Edit", path: "/tools/image-tools/crop", accent: "cyan", iconKey: "image", desc: "Quick edits." },
  { title: "Image Hub", path: "/tools/image-tools", accent: "purple", iconKey: "search", desc: "All image tools." },
];

const OFFICE_ITEMS: readonly MenuItem[] = [
  { title: "CSV → Excel", path: "/tools/office-tools/csv-to-excel", accent: "green", iconKey: "repeat", desc: "CSV to XLSX." },
  { title: "Excel → CSV", path: "/tools/office-tools/excel-to-csv", accent: "blue", iconKey: "repeat", desc: "XLSX to CSV." },
  { title: "JSON → CSV", path: "/tools/office-tools/json-to-csv", accent: "cyan", iconKey: "code", desc: "Flatten JSON." },
  { title: "CSV → JSON", path: "/tools/office-tools/csv-to-json", accent: "cyan", iconKey: "code", desc: "Rows to JSON." },
  { title: "HTML → PDF", path: "/tools/office-tools/html-to-pdf", accent: "purple", iconKey: "repeat", desc: "Export PDF." },
  { title: "Office Hub", path: "/tools/office-tools", accent: "green", iconKey: "search", desc: "All office tools." },
];

const CALC_ITEMS: readonly MenuItem[] = [
  { title: "EMI", path: "/tools/calculators/emi", accent: "orange", iconKey: "calc", desc: "Monthly EMI." },
  { title: "GST", path: "/tools/calculators/gst", accent: "orange", iconKey: "calc", desc: "GST add/remove." },
  { title: "Discount", path: "/tools/calculators/discount", accent: "pink", iconKey: "calc", desc: "Price after off." },
  { title: "SIP", path: "/tools/calculators/sip", accent: "purple", iconKey: "calc", desc: "Returns estimate." },
  { title: "FD", path: "/tools/calculators/fd", accent: "cyan", iconKey: "calc", desc: "FD maturity." },
  { title: "All Calcs", path: "/tools/calculators", accent: "orange", iconKey: "search", desc: "All calculators." },
];

/* Social items from registry */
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
function socialIcon(slug: string): IconKey {
  if (slug.includes("hashtag")) return "search";
  if (slug.includes("caption")) return "text";
  if (slug.includes("viral-hook")) return "star";
  if (slug.includes("whatsapp")) return "phone";
  if (slug.includes("utm")) return "link";
  if (slug.includes("content-plan")) return "calendar";
  if (slug.includes("link-preview")) return "search";
  return "social";
}
function buildSocialItems(): MenuItem[] {
  return (SOCIAL_TOOLS || []).map((t: SocialToolConfig) => ({
    title: t.title,
    desc: t.shortDesc,
    path: `/tools/social/${t.slug}`,
    accent: socialAccent(t.slug),
    iconKey: socialIcon(t.slug),
    badge: t.recommended ? "Recommended" : undefined,
  }));
}

/* Dev-tools items from registries */
function buildBeautifierItems(): MenuItem[] {
  return (CODE_BEAUTIFIER_TOOLS as readonly BeautifierTool[]).map((t) => ({
    title: t.title,
    desc: t.description,
    path: `/dev-tools/code-beautifiers/${t.id}`,
    accent: "purple",
    iconKey: "code",
    badge: t.mode === "minify" ? "Minify" : "Beautify",
  }));
}
function buildDbItems(): MenuItem[] {
  return (DB_QUERY_TOOLS as readonly DbTool[]).map((t) => ({
    title: t.title,
    desc: t.description,
    path: `/dev-tools/db-query/${t.id}`,
    accent: "cyan",
    iconKey: "db",
  }));
}

@Component({
  selector: "app-header",
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive],
  templateUrl: "./header.html",
  styleUrls: ["./header.scss"],
})

export class HeaderComponent implements OnInit, OnDestroy {
  private sub?: Subscription;
showSocialFloat = true;
  theme = inject(ThemeService);
  theme$ = this.theme.theme$;

  private router = inject(Router);
  private doc = inject(DOCUMENT);

  menuOpen = false;

  appVersion = "1.0.0";
  lastUpdated = "2026-02-18";

  private expanded = signal<Record<string, boolean>>({
    pages: true,
  });

  private currentUrl = signal<string>(this.router.url);

  /** ✅ Pages: now also shown as big chip-cards */
  pages: readonly MenuItem[] = [
    { title: "Home", path: "/", accent: "purple", iconKey: "star", desc: "Start here" },
    { title: "Blog", path: "/blog", accent: "cyan", iconKey: "text", desc: "Updates & guides" },
    { title: "About", path: "/about", accent: "blue", iconKey: "globe", desc: "About SmartUtilities" },
    { title: "Contact", path: "/contact", accent: "orange", iconKey: "contact", desc: "Request a tool" },
  ];

  ngOnInit(): void {
    this.sub = this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe(() => {
        this.currentUrl.set(this.router.url);
        if (this.menuOpen) this.closeMenu();
      });
        this.applySocialFloatFromRoute();

  this.router.events
    .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
    .subscribe(() => this.applySocialFloatFromRoute());
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
    this.unlockBodyScroll();
  }

  // =========================================================
  // Menu open/close
  // =========================================================
  openMenu(): void {
    this.menuOpen = true;
    this.lockBodyScroll();
  }

  closeMenu(): void {
    this.menuOpen = false;
    this.unlockBodyScroll();
  }

  goClose(): void {
    this.closeMenu();
  }

  private lockBodyScroll(): void {
    const body = this.doc?.body;
    if (!body) return;
    body.style.overflow = "hidden";
    body.style.touchAction = "none";
  }
constructor( private ar: ActivatedRoute) {}
  private unlockBodyScroll(): void {
    const body = this.doc?.body;
    if (!body) return;
    body.style.overflow = "";
    body.style.touchAction = "";
  }

  // =========================================================
  // Expand/collapse
  // =========================================================
  toggleGroup(id: string): void {
    const curr = this.expanded();
    this.expanded.set({ ...curr, [id]: !curr[id] });
  }

  isExpanded(id: string): boolean {
    return !!this.expanded()[id];
  }


private applySocialFloatFromRoute() {
  let r: ActivatedRoute | null = this.ar;
  while (r?.firstChild) r = r.firstChild;

  const cfg = r?.snapshot?.data?.["socialFloat"];
  this.showSocialFloat = cfg?.enabled !== false; // default true
}
  // =========================================================
  // Emoji map
  // =========================================================
  iconEmoji(icon: IconKey): string {
    const map: Record<IconKey, string> = {
      lock: "🔒",
      image: "🖼️",
      repeat: "🔁",
      search: "🔎",
      folder: "📁",
      code: "💻",
      qr: "🔳",
      calc: "🧮",
      social: "📣",
      contact: "💬",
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
    };
    return map[icon] ?? "✨";
  }

  trackByPath = (_: number, it: { path: string }) => it.path;

  // =========================================================
  // Module-based content
  // =========================================================
  moduleKey = computed<ModuleKey>(() => getModuleKey(this.currentUrl()));

  /** Title shown on the big tools card */
  miniTitle = computed(() => {
    const k = this.moduleKey();
    if (k === "pdf") return "PDF Tools";
    if (k === "image-tools") return "Image Tools";
    if (k === "office-tools") return "Office Tools";
    if (k === "calculators") return "Calculators";
    if (k === "dev-tools") return "Dev Tools";
    if (k === "social") return "Social Tools";
    if (k === "qr") return "QR Tools";
    if (k === "file-conversion") return "File Conversion";
    return "Quick Tools";
  });

  /** All tools link for the current module */
  miniAllPath = computed(() => {
    const k = this.moduleKey();
    if (k === "pdf") return "/tools/pdf";
    if (k === "image-tools") return "/tools/image-tools";
    if (k === "office-tools") return "/tools/office-tools";
    if (k === "calculators") return "/tools/calculators";
    if (k === "dev-tools") return "/dev-tools";
    if (k === "social") return "/tools/social";
    if (k === "qr") return "/tools/qr";
    if (k === "file-conversion") return "/tools/file-conversion";
    return "/tools";
  });

  /**
   * Big card grid (top) = show up to 6
   * - Home/default: shows main hubs
   * - QR: shows some QR items
   * - Social: shows recommended/first tools
   */
  miniItems = computed<MenuItem[]>(() => {
    const k = this.moduleKey();
    if (k === "pdf") return [...PDF_ITEMS].slice(0, 6);
    if (k === "image-tools") return [...IMAGE_ITEMS].slice(0, 6);
    if (k === "office-tools") return [...OFFICE_ITEMS].slice(0, 6);
    if (k === "calculators") return [...CALC_ITEMS].slice(0, 6);
    if (k === "qr") return [...QR_ITEMS].slice(0, 6);
    if (k === "social") return buildSocialItems().slice(0, 6);

    if (k === "dev-tools") {
      const u = cleanUrl(this.currentUrl());
      if (u.startsWith("/dev-tools/code-beautifiers")) return buildBeautifierItems().slice(0, 6);
      if (u.startsWith("/dev-tools/db-query")) return buildDbItems().slice(0, 6);
      return [
        { title: "Data Formatters", path: "/dev-tools/data-formatters", accent: "blue", iconKey: "format", desc: "JSON/XML/YAML/CSV" },
        { title: "Code Beautifiers", path: "/dev-tools/code-beautifiers", accent: "purple", iconKey: "code", desc: "Format/minify" },
        { title: "DB Query Tools", path: "/dev-tools/db-query/sql-beautifier", accent: "cyan", iconKey: "db", desc: "SQL helper" },
        { title: "Sitemap Generator", path: "/dev-tools/sitemap-generator", accent: "blue", iconKey: "seo", desc: "SEO files" },
        { title: "Converters", path: "/dev-tools/converters", accent: "green", iconKey: "convert", desc: "Dev conversions" },
        { title: "Validation", path: "/dev-tools/validation", accent: "orange", iconKey: "validate", desc: "Check inputs" },
      ];
    }

    return [...QUICK_HOME];
  });

  /** Full list section = submodules list */
  moduleListItems = computed<MenuItem[]>(() => {
    const k = this.moduleKey();
    const u = cleanUrl(this.currentUrl());

    if (k === "pdf") return [...PDF_ITEMS];
    if (k === "image-tools") return [...IMAGE_ITEMS];
    if (k === "office-tools") return [...OFFICE_ITEMS];
    if (k === "calculators") return [...CALC_ITEMS];
    if (k === "qr") return [...QR_ITEMS];
    if (k === "social") return buildSocialItems();

    if (k === "dev-tools") {
      if (u.startsWith("/dev-tools/code-beautifiers")) return buildBeautifierItems();
      if (u.startsWith("/dev-tools/db-query")) return buildDbItems();
      return [
        { title: "Data Formatters", path: "/dev-tools/data-formatters", accent: "blue", iconKey: "format", desc: "JSON/XML/YAML/CSV etc." },
        { title: "Code Beautifiers", path: "/dev-tools/code-beautifiers", accent: "purple", iconKey: "code", desc: "Format/minify JS/TS/HTML/CSS/SQL" },
        { title: "DB Query Tools", path: "/dev-tools/db-query/sql-beautifier", accent: "cyan", iconKey: "db", desc: "SQL formatter + helpers" },
        { title: "Converters", path: "/dev-tools/converters", accent: "green", iconKey: "convert", desc: "Dev format conversions" },
        { title: "Validation", path: "/dev-tools/validation", accent: "orange", iconKey: "validate", desc: "Validate data quickly" },
        { title: "Sitemap Generator", path: "/dev-tools/sitemap-generator", accent: "blue", iconKey: "seo", desc: "sitemap.xml + robots.txt" },
      ];
    }

    // default (home): show hubs as list too
    return [...QUICK_HOME];
  });

  // =========================================================
  // Footer action
  // =========================================================
  refreshApp(): void {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const w: any = window as any;
      if ("caches" in w) {
        w.caches.keys().then((keys: string[]) => keys.forEach((k: string) => w.caches.delete(k)));
      }
      localStorage.clear();
      sessionStorage.clear();
      location.reload();
    } catch {
      location.reload();
    }
  }
}