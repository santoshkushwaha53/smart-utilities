import { CommonModule, DOCUMENT } from "@angular/common";
import {
  Component,
  OnDestroy,
  OnInit,
  HostListener,
  computed,
  inject,
  signal,
} from "@angular/core";
import {
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  ActivatedRoute,
} from "@angular/router";
import { filter, Subscription } from "rxjs";
import { FormsModule } from "@angular/forms";

import { ThemeService } from "../../core/theme.service";
import { PwaService } from "../../core/pwa/pwa.service";

import {
  SOCIAL_TOOLS,
  SocialToolConfig,
} from "../../pages/tools/social/social.registry";
import { DB_QUERY_TOOLS } from "../../pages/dev-tools/db-query/tools/tool-registry";
import { CODE_BEAUTIFIER_TOOLS } from "../../pages/dev-tools/data-formatters/code-beautifiers/tools/tool-registry";
import {
  AUDIO_VIDEO_TOOLS,
  type AvTool,
} from "../../pages/tools/audio-video-studio/audio-video-studio.registry";

import type { BeautifierTool } from "../../pages/dev-tools/data-formatters/code-beautifiers/types";
import type { DbTool } from "../../pages/dev-tools/db-query/types";

import { HEADER_TOOLS_CONFIG, HeaderToolNode } from "./header-tools.config";
import {
  searchToolsCatalog,
  toolIconGlyph,
  type ScoredToolCard,
} from "../tools-catalog";

export type Accent = "blue" | "pink" | "orange" | "cyan" | "purple" | "green";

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
  | "av-tools"
  | "ai-tools"
  | "dev-tools"
  | "social"
  | "qr"
  | "default";

type HeaderMegaItem = {
  title: string;
  desc: string;
  path: string;
  emoji: string;
  accent: string;
  badge?: string;
};

const MODULE_RULES: Array<{ key: ModuleKey; match: (url: string) => boolean }> =
  [
    { key: "office-tools", match: (u) => u.startsWith("/tools/office-tools") },
    { key: "pdf", match: (u) => u.startsWith("/tools/pdf") || u.includes("/pdf/") },
    { key: "file-conversion", match: (u) => u.startsWith("/tools/file-conversion") },
    { key: "image-tools", match: (u) => u.startsWith("/tools/image-tools") },
    { key: "calculators", match: (u) => u.startsWith("/tools/calculators") },
    { key: "av-tools", match: (u) => u.startsWith("/tools/audio-video-studio") },
    { key: "ai-tools", match: (u) => u.startsWith("/ai-tools") },
    { key: "dev-tools", match: (u) => u.startsWith("/dev-tools") || u.startsWith("/tools/dev-tools") },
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

const QUICK_HOME: readonly MenuItem[] = [
  { title: "PDF", path: "/tools/pdf", accent: "orange", iconKey: "folder" },
  { title: "Images", path: "/tools/image-tools", accent: "pink", iconKey: "image" },
  { title: "QR", path: "/tools/qr", accent: "cyan", iconKey: "qr" },
  { title: "Office", path: "/tools/office-tools", accent: "green", iconKey: "repeat" },
  { title: "Calcs", path: "/tools/calculators", accent: "orange", iconKey: "calc" },
  { title: "AV Studio", path: "/tools/audio-video-studio", accent: "purple", iconKey: "design" },
  { title: "Dev", path: "/dev-tools", accent: "purple", iconKey: "code" },
];

const QR_ITEMS: readonly MenuItem[] = [
  { title: "Wi-Fi QR", path: "/tools/qr/wifi", accent: "green", iconKey: "qr", desc: "Share Wi-Fi details." },
  { title: "Contact QR", path: "/tools/qr/contact", accent: "purple", iconKey: "contact", desc: "Share contact details." },
  { title: "WhatsApp QR", path: "/tools/qr/whatsapp", accent: "green", iconKey: "social", desc: "Chat link QR." },
  { title: "Email QR", path: "/tools/qr/email", accent: "orange", iconKey: "contact", desc: "Open email draft." },
  { title: "Phone QR", path: "/tools/qr/phone", accent: "green", iconKey: "phone", desc: "Tap to call." },
  { title: "URL QR", path: "/tools/qr/url", accent: "cyan", iconKey: "link", desc: "Open website link." },
  { title: "UPI QR", path: "/tools/qr/upi", accent: "blue", iconKey: "calc", desc: "UPI payment QR." },
  { title: "Google Review QR", path: "/tools/qr/google-review", accent: "orange", iconKey: "star", desc: "Review link QR." },
  { title: "Menu QR", path: "/tools/qr/menu", accent: "pink", iconKey: "text", desc: "Digital menu QR." },
  { title: "Brochure QR", path: "/tools/qr/brochure", accent: "blue", iconKey: "folder", desc: "Brochure link QR." },
  { title: "Business Website QR", path: "/tools/qr/business-website", accent: "cyan", iconKey: "globe", desc: "Business website QR." },
  { title: "Emergency QR", path: "/tools/qr/emergency", accent: "orange", iconKey: "contact", desc: "Emergency information QR." },
  { title: "Appointment QR", path: "/tools/qr/appointment", accent: "pink", iconKey: "calendar", desc: "Appointment booking QR." },
  { title: "Report QR", path: "/tools/qr/report", accent: "blue", iconKey: "text", desc: "Report sharing QR." },
  { title: "Attendance QR", path: "/tools/qr/attendance", accent: "green", iconKey: "validate", desc: "Attendance workflow QR." },
  { title: "Assignment QR", path: "/tools/qr/assignment", accent: "purple", iconKey: "text", desc: "Assignment sharing QR." },
  { title: "Class Notes QR", path: "/tools/qr/class-notes", accent: "blue", iconKey: "text", desc: "Class notes sharing QR." },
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
  { title: "EMI", path: "/tools/calculators/finance/emi", accent: "orange", iconKey: "calc", desc: "Monthly EMI." },
  { title: "GST", path: "/tools/calculators/finance/gst", accent: "orange", iconKey: "calc", desc: "GST add/remove." },
  { title: "Discount", path: "/tools/calculators/shopping/discount", accent: "pink", iconKey: "calc", desc: "Price after off." },
  { title: "SIP", path: "/tools/calculators/finance/sip", accent: "purple", iconKey: "calc", desc: "Returns estimate." },
  { title: "FD", path: "/tools/calculators/finance/fd", accent: "cyan", iconKey: "calc", desc: "FD maturity." },
  { title: "All Calcs", path: "/tools/calculators", accent: "orange", iconKey: "search", desc: "All calculators." },
];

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

function buildBeautifierItems(): MenuItem[] {
  return (CODE_BEAUTIFIER_TOOLS as readonly BeautifierTool[]).map((t) => ({
    title: t.title,
    desc: t.description,
    path: `/dev-tools/code-beautifiers/${t.id}`,
    accent: "purple" as Accent,
    iconKey: "code" as IconKey,
    badge: t.mode === "minify" ? "Minify" : "Beautify",
  }));
}

function buildDbItems(): MenuItem[] {
  return (DB_QUERY_TOOLS as readonly DbTool[]).map((t) => ({
    title: t.title,
    desc: t.description,
    path: `/dev-tools/db-query/${t.id}`,
    accent: "cyan" as Accent,
    iconKey: "db" as IconKey,
  }));
}

function avAccent(tool: AvTool): Accent {
  if (tool.category === "audio") return "green";
  if (tool.slug.includes("screen")) return "blue";
  if (tool.slug.includes("animation")) return "purple";
  if (tool.slug.includes("creative")) return "pink";
  if (tool.slug.includes("gif")) return "pink";
  if (tool.slug.includes("thumbnail")) return "orange";
  if (tool.slug.includes("download")) return "blue";
  return "purple";
}

function avIconKey(tool: AvTool): IconKey {
  if (tool.slug.includes("animation")) return "image";
  if (tool.slug.includes("screen")) return "design";
  if (tool.slug.includes("thumbnail")) return "image";
  if (tool.slug.includes("convert")) return "convert";
  if (
    tool.slug.includes("trim") ||
    tool.slug.includes("split") ||
    tool.slug.includes("merge")
  ) {
    return "repeat";
  }
  if (tool.slug.includes("download")) return "folder";
  if (tool.slug.includes("audio")) return "star";
  return "design";
}

const AV_ITEMS: readonly MenuItem[] = AUDIO_VIDEO_TOOLS.map((tool) => ({
  title: tool.title,
  path: tool.route,
  accent: avAccent(tool),
  iconKey: avIconKey(tool),
  desc: tool.desc,
}));

@Component({
  selector: "app-header",
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive, FormsModule],
  templateUrl: "./header.html",
  styleUrls: ["./header.scss"],
})
export class HeaderComponent implements OnInit, OnDestroy {
  private sub?: Subscription;
  private installHintTimer: number | null = null;

  showSocialFloat = true;

  theme = inject(ThemeService);
  pwa = inject(PwaService);
  theme$ = this.theme.theme$;

  private router = inject(Router);
  private doc = inject(DOCUMENT);

  menuOpen = false;
  pdfMenuOpen = false;
  devMenuOpen = false;
  aiMenuOpen = false;
  imageMenuOpen = false;
  officeMenuOpen = false;
  qrMenuOpen = false;
  calcMenuOpen = false;
  avMenuOpen = false;

  appVersion = "1.0.0";
  lastUpdated = "2026-02-18";

  private readonly megaMenuLimit = 16;

  private expanded = signal<Record<string, boolean>>({
    pages: true,
  });

  private currentUrl = signal<string>(this.router.url);
  installHint = signal("");

  // ---- Global search (header command bar) ----
  searchOpen = signal(false);
  searchQuery = signal("");
  searchActiveIdx = signal(0);
  searchResults = computed<ScoredToolCard[]>(() => searchToolsCatalog(this.searchQuery(), 8));

  constructor(private ar: ActivatedRoute) {}

  openSearch(): void {
    this.closeAllMegaMenus();
    this.searchOpen.set(true);
    this.lockBodyScroll();
  }

  openSearchFromMenu(): void {
    this.closeMenu();
    this.openSearch();
  }

  toggleSearch(event: MouseEvent): void {
    event.stopPropagation();
    if (this.searchOpen()) {
      this.closeSearch();
    } else {
      this.openSearch();
    }
  }

  closeSearch(): void {
    this.searchOpen.set(false);
    this.searchQuery.set("");
    this.searchActiveIdx.set(0);
    this.unlockBodyScroll();
  }

  onSearchInput(value: string): void {
    this.searchQuery.set(value ?? "");
    this.searchActiveIdx.set(0);
  }

  onSearchKeydown(ev: KeyboardEvent): void {
    const results = this.searchResults();
    if (ev.key === "Escape") {
      ev.preventDefault();
      this.closeSearch();
      return;
    }
    if (!results.length) return;

    if (ev.key === "ArrowDown") {
      ev.preventDefault();
      this.searchActiveIdx.set(Math.min(this.searchActiveIdx() + 1, results.length - 1));
    } else if (ev.key === "ArrowUp") {
      ev.preventDefault();
      this.searchActiveIdx.set(Math.max(this.searchActiveIdx() - 1, 0));
    } else if (ev.key === "Enter") {
      ev.preventDefault();
      const pick = results[this.searchActiveIdx()] ?? results[0];
      if (pick) this.pickSearchResult(pick.path);
    }
  }

  pickSearchResult(path: string): void {
    this.closeSearch();
    this.router.navigateByUrl(path);
  }

  @HostListener("document:keydown", ["$event"])
  onGlobalKeydown(ev: KeyboardEvent): void {
    const isShortcut = (ev.key === "k" || ev.key === "K") && (ev.metaKey || ev.ctrlKey);
    if (isShortcut) {
      ev.preventDefault();
      if (this.searchOpen()) {
        this.closeSearch();
      } else {
        this.openSearch();
      }
      return;
    }
    if (ev.key === "/" && !this.searchOpen()) {
      const target = ev.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || target?.isContentEditable) return;
      ev.preventDefault();
      this.openSearch();
    }
  }

  searchIconGlyph(icon: ScoredToolCard["icon"]): string {
    return toolIconGlyph(icon);
  }

  trackBySearchResult = (_: number, r: ScoredToolCard) => r.path;

  async installApp(): Promise<void> {
    if (this.pwa.isInstalled()) {
      this.showInstallHint("SmartUtilitiesAI is already installed on this device.");
      return;
    }

    const result = await this.pwa.promptInstall();

    if (result === "accepted") {
      this.showInstallHint("Install started. Open SmartUtilitiesAI like an app for faster incoming calls.");
      return;
    }

    if (result === "dismissed") {
      this.showInstallHint("Install was dismissed. You can tap Install App again anytime.");
      return;
    }

    if (this.pwa.platform() === "ios") {
      this.showInstallHint("On iPhone or iPad, open this site in Safari, tap Share, then choose Add to Home Screen.");
      return;
    }

    this.showInstallHint("Install App becomes available when your browser supports the SmartUtilitiesAI PWA prompt.");
  }

  pages: readonly MenuItem[] = [
    { title: "Home", path: "/", accent: "purple", iconKey: "star", desc: "Start here" },
    { title: "Blog", path: "/blog", accent: "cyan", iconKey: "text", desc: "Updates & guides" },
    { title: "About", path: "/about", accent: "blue", iconKey: "globe", desc: "About SmartUtilities" },
    { title: "Contact", path: "/contact", accent: "orange", iconKey: "contact", desc: "Request a tool" },
  ];

  private findToolGroup(id: string): HeaderToolNode | undefined {
    return HEADER_TOOLS_CONFIG.find((item) => item.id === id);
  }

  private flattenChildren(nodes: HeaderToolNode[] = []): HeaderToolNode[] {
    const result: HeaderToolNode[] = [];
    for (const node of nodes) {
      if (node.children?.length) {
        result.push(...this.flattenChildren(node.children));
      } else {
        result.push(node);
      }
    }
    return result;
  }

  private toMegaItems(groupId: string, fallbackAccent = "blue"): HeaderMegaItem[] {
    const group = this.findToolGroup(groupId);
    if (!group?.children?.length) return [];

    const items = this.flattenChildren(group.children);

    return items.map((item, index) => ({
      title: item.title,
      desc: item.desc,
      path: item.path,
      emoji: item.icon || "✨",
      accent: (group.accent || fallbackAccent) as string,
      badge: index < 2 ? "Popular" : "",
    }));
  }

  private allMegaItems(groupId: string, fallbackAccent = "blue"): HeaderMegaItem[] {
    return this.toMegaItems(groupId, fallbackAccent);
  }

  private menuItemsToMegaItems(
    items: readonly MenuItem[],
    fallbackAccent: Accent = "blue"
  ): HeaderMegaItem[] {
    return items.map((item, index) => ({
      title: item.title,
      desc: item.desc || "Open tool",
      path: item.path,
      emoji: this.iconEmoji(item.iconKey),
      accent: item.accent || fallbackAccent,
      badge: item.badge || (index < 2 ? "Popular" : ""),
    }));
  }

  private dedupeMegaItems(items: HeaderMegaItem[]): HeaderMegaItem[] {
    const used = new Set<string>();
    return items.filter((item) => {
      if (!item.path || used.has(item.path)) return false;
      used.add(item.path);
      return true;
    });
  }

  private buildMegaMenuItems(items: HeaderMegaItem[]): HeaderMegaItem[] {
    return this.dedupeMegaItems(items).slice(0, this.megaMenuLimit);
  }

  pdfHeaderTools: HeaderMegaItem[] = [
    {
      title: "Merge PDF",
      desc: "Combine multiple PDF files into one.",
      path: "/tools/pdf/merge",
      emoji: "🧩",
      accent: "orange",
      badge: "Popular",
    },
    {
      title: "Split PDF",
      desc: "Split PDF pages into separate files.",
      path: "/tools/pdf/split",
      emoji: "✂️",
      accent: "orange",
      badge: "Popular",
    },
    {
      title: "Compress PDF",
      desc: "Reduce PDF size locally in your browser.",
      path: "/tools/pdf/compress",
      emoji: "🗜️",
      accent: "orange",
      badge: "",
    },
    {
      title: "PDF to Images",
      desc: "Convert PDF pages to image files locally.",
      path: "/tools/pdf/to-images",
      emoji: "🖼️",
      accent: "orange",
      badge: "",
    },
    {
      title: "Images to PDF",
      desc: "Convert images into a PDF locally.",
      path: "/tools/pdf/from-images",
      emoji: "📷",
      accent: "orange",
      badge: "",
    },
    {
      title: "Protect PDF",
      desc: "Add password protection to PDF files.",
      path: "/tools/pdf/protect",
      emoji: "🔒",
      accent: "orange",
      badge: "",
    },
    {
      title: "Watermark PDF",
      desc: "Add text or image watermark to PDF files.",
      path: "/tools/pdf/watermark",
      emoji: "💧",
      accent: "orange",
      badge: "New",
    },
    {
      title: "Rotate PDF",
      desc: "Rotate PDF pages and export locally.",
      path: "/tools/pdf/rotate",
      emoji: "🔄",
      accent: "orange",
      badge: "",
    },
    {
      title: "OCR PDF",
      desc: "Extract text from scanned PDF files locally.",
      path: "/tools/pdf/ocr",
      emoji: "📝",
      accent: "blue",
      badge: "",
    },
    {
      title: "Protect PDF",
      desc: "Add password protection to your PDF locally.",
      path: "/tools/pdf/protect",
      emoji: "🔒",
      accent: "purple",
      badge: "",
    },
    {
      title: "Word to PDF",
      desc: "Convert Word documents to PDF on your device.",
      path: "/tools/pdf/word-to-pdf",
      emoji: "📄",
      accent: "green",
      badge: "",
    },
  ];

  imageHeaderTools: HeaderMegaItem[] = [
    {
      title: "Image Compressor",
      desc: "Compress images for web and sharing.",
      path: "/tools/image-tools/image-compressor",
      emoji: "🗜️",
      accent: "purple",
      badge: "Popular",
    },
    {
      title: "Photo to Painting",
      desc: "Turn your photo into a beautiful painting style image.",
      path: "/tools/image-tools/photo-to-painting",
      emoji: "🎨",
      accent: "pink",
      badge: "Creative",
    },
    {
      title: "Resize Image",
      desc: "Resize images with custom dimensions.",
      path: "/tools/image-tools/resize-image/custom",
      emoji: "📏",
      accent: "purple",
      badge: "Popular",
    },
    {
      title: "Crop Image",
      desc: "Crop images with precise control.",
      path: "/tools/image-tools/crop",
      emoji: "✂️",
      accent: "purple",
      badge: "",
    },
    {
      title: "Remove Background",
      desc: "Remove image backgrounds locally.",
      path: "/tools/image-tools/remove-background/remove-bg",
      emoji: "🪄",
      accent: "purple",
      badge: "",
    },
    {
      title: "RAW Photo Processor",
      desc: "Convert RAW camera photos to JPG, PNG, or WebP locally.",
      path: "/tools/image-tools/raw-processor",
      emoji: "📷",
      accent: "cyan",
      badge: "New",
    },
    {
      title: "Remove Background",
      desc: "Remove image backgrounds instantly for photos and products.",
      path: "/tools/image-tools/remove-background/remove-bg",
      emoji: "✂️",
      accent: "pink",
      badge: "Popular",
    },
    {
      title: "Image Compressor",
      desc: "Compress images to reduce file size without losing quality.",
      path: "/tools/image-tools/image-compressor",
      emoji: "🗜️",
      accent: "green",
      badge: "Popular",
    },
    {
      title: "Image Editor",
      desc: "Crop, rotate, flip, add text, and apply quick image fixes.",
      path: "/tools/image-tools/crop",
      emoji: "🖼️",
      accent: "blue",
      badge: "",
    },
    {
      title: "Sharpen Image",
      desc: "Enhance image clarity and sharpen blurry photo details locally.",
      path: "/tools/image-tools/sharpen-image",
      emoji: "✨",
      accent: "orange",
      badge: "",
    },
    {
      title: "JPG to PNG",
      desc: "Convert JPG images to PNG.",
      path: "/tools/image-tools/jpg-to-png",
      emoji: "🖼️",
      accent: "purple",
      badge: "",
    },
    {
      title: "PNG to JPG",
      desc: "Convert PNG images to JPG.",
      path: "/tools/image-tools/png-to-jpg",
      emoji: "🖼️",
      accent: "purple",
      badge: "",
    },
    {
      title: "Convert to WebP",
      desc: "Convert images to WebP format.",
      path: "/tools/image-tools/to-webp",
      emoji: "🌐",
      accent: "purple",
      badge: "",
    },
    {
      title: "Passport Photo",
      desc: "Create passport and ID photos locally.",
      path: "/tools/image-tools/passport-photo",
      emoji: "🪪",
      accent: "purple",
      badge: "",
    },
  ];

  qrHeaderTools: HeaderMegaItem[] = [
    {
      title: "Wi-Fi QR",
      desc: "Create QR codes for Wi-Fi access.",
      path: "/tools/qr/wifi",
      emoji: "📶",
      accent: "cyan",
      badge: "Popular",
    },
    {
      title: "URL QR",
      desc: "Create QR codes for website links.",
      path: "/tools/qr/url",
      emoji: "🔗",
      accent: "cyan",
      badge: "Popular",
    },
    {
      title: "Contact QR",
      desc: "Create QR codes for contact details.",
      path: "/tools/qr/contact",
      emoji: "👤",
      accent: "cyan",
      badge: "",
    },
    {
      title: "WhatsApp QR",
      desc: "Create QR codes for WhatsApp chat links.",
      path: "/tools/qr/whatsapp",
      emoji: "💬",
      accent: "cyan",
      badge: "",
    },
    {
      title: "UPI QR",
      desc: "Create QR codes for UPI payments.",
      path: "/tools/qr/upi",
      emoji: "💳",
      accent: "cyan",
      badge: "",
    },
    {
      title: "Email QR",
      desc: "Create QR codes for email details.",
      path: "/tools/qr/email",
      emoji: "✉️",
      accent: "cyan",
      badge: "",
    },
    {
      title: "Phone QR",
      desc: "Create QR codes for phone numbers.",
      path: "/tools/qr/phone",
      emoji: "📞",
      accent: "cyan",
      badge: "",
    },
    {
      title: "Google Review QR",
      desc: "Create QR codes for review links.",
      path: "/tools/qr/google-review",
      emoji: "⭐",
      accent: "cyan",
      badge: "",
    },
  ];

  officeHeaderTools: HeaderMegaItem[] = [
    {
      title: "CSV to Excel",
      desc: "Convert CSV files to Excel format.",
      path: "/tools/office-tools/csv-to-excel",
      emoji: "📊",
      accent: "orange",
      badge: "Popular",
    },
    {
      title: "Excel to CSV",
      desc: "Convert Excel files to CSV.",
      path: "/tools/office-tools/excel-to-csv",
      emoji: "📉",
      accent: "orange",
      badge: "Popular",
    },
    {
      title: "CSV to JSON",
      desc: "Convert CSV files to JSON.",
      path: "/tools/office-tools/csv-to-json",
      emoji: "🔁",
      accent: "orange",
      badge: "",
    },
    {
      title: "JSON to CSV",
      desc: "Convert JSON data to CSV.",
      path: "/tools/office-tools/json-to-csv",
      emoji: "🔄",
      accent: "orange",
      badge: "",
    },
    {
      title: "XML to JSON",
      desc: "Convert XML content to JSON.",
      path: "/tools/office-tools/xml-to-json",
      emoji: "🧱",
      accent: "orange",
      badge: "",
    },
    {
      title: "JSON to XML",
      desc: "Convert JSON data to XML.",
      path: "/tools/office-tools/json-to-xml",
      emoji: "🧩",
      accent: "orange",
      badge: "",
    },
    {
      title: "HTML to PDF",
      desc: "Convert HTML content to PDF locally.",
      path: "/tools/office-tools/html-to-pdf",
      emoji: "🌐",
      accent: "orange",
      badge: "",
    },
    {
      title: "Invoice Generator",
      desc: "Create and export invoices locally.",
      path: "/tools/office-tools/invoice-generator",
      emoji: "🧾",
      accent: "orange",
      badge: "",
    },
  ];

  devHeaderTools: HeaderMegaItem[] = [
    {
      title: "Logo Maker",
      desc: "Create clean logo exports locally.",
      path: "/tools/dev-tools/logo-maker",
      emoji: "✨",
      accent: "pink",
      badge: "Top",
    },
    {
      title: "Sitemap Generator",
      desc: "Generate sitemap.xml and robots.txt locally.",
      path: "/dev-tools/sitemap-generator",
      emoji: "🗺️",
      accent: "pink",
      badge: "SEO",
    },
    {
      title: "Color Picker",
      desc: "Pick, convert and explore colors for UI and design.",
      path: "/tools/dev-tools/color-lab",
      emoji: "🌈",
      accent: "pink",
      badge: "Pro",
    },
    {
      title: "Emoji Designer",
      desc: "Design and browse premium emoji styles.",
      path: "/dev-tools/emoji-categories-designer",
      emoji: "😍",
      accent: "pink",
      badge: "",
    },
    {
      title: "JSON Formatter",
      desc: "Format and validate JSON.",
      path: "/dev-tools/data-formatters/json",
      emoji: "🟫",
      accent: "pink",
      badge: "Popular",
    },
    {
      title: "XML Formatter",
      desc: "Format and validate XML.",
      path: "/dev-tools/data-formatters/xml",
      emoji: "🧱",
      accent: "pink",
      badge: "",
    },
    {
      title: "JS Formatter",
      desc: "Beautify JavaScript code.",
      path: "/dev-tools/code-beautifiers/js-formatter",
      emoji: "🟨",
      accent: "pink",
      badge: "",
    },
    {
      title: "SQL Beautifier",
      desc: "Format SQL queries for readability.",
      path: "/dev-tools/db-query/sql-beautifier",
      emoji: "🗃️",
      accent: "pink",
      badge: "",
    },
  ];

  pdfMegaMenuTools: HeaderMegaItem[] = this.buildMegaMenuItems([
    ...this.pdfHeaderTools,
    ...this.allMegaItems("pdf-tools", "orange"),
    ...this.menuItemsToMegaItems(PDF_ITEMS, "orange"),
  ]);

  imageMegaMenuTools: HeaderMegaItem[] = this.buildMegaMenuItems([
    ...this.imageHeaderTools,
    ...this.allMegaItems("image-tools", "purple"),
    ...this.menuItemsToMegaItems(IMAGE_ITEMS, "purple"),
  ]);

  qrMegaMenuTools: HeaderMegaItem[] = this.buildMegaMenuItems([
    ...this.qrHeaderTools,
    ...this.allMegaItems("qr-tools", "cyan"),
    ...this.menuItemsToMegaItems(QR_ITEMS, "cyan"),
  ]);

  officeMegaMenuTools: HeaderMegaItem[] = this.buildMegaMenuItems([
    ...this.officeHeaderTools,
    ...this.allMegaItems("office-tools", "orange"),
    ...this.menuItemsToMegaItems(OFFICE_ITEMS, "orange"),
  ]);

  devMegaMenuTools: HeaderMegaItem[] = this.buildMegaMenuItems([
    ...this.devHeaderTools,
    ...this.allMegaItems("dev-tools", "pink"),
    ...this.menuItemsToMegaItems(buildBeautifierItems(), "purple"),
    ...this.menuItemsToMegaItems(buildDbItems(), "cyan"),
  ]);

  aiHeaderTools: HeaderMegaItem[] = [
    { title: "Video Prompt Generator", desc: "Prompts for reels, shorts, ads, cinematic scenes.", path: "/ai-tools/video-prompt-generator", emoji: "🎬", accent: "purple", badge: "" },
    { title: "Image Prompt Generator", desc: "Prompts for posters, portraits, thumbnails, logos.", path: "/ai-tools/image-prompt-generator", emoji: "🖼️", accent: "pink", badge: "" },
    { title: "Resume Prompt Generator", desc: "ATS resumes, summaries, bullets, cover letters.", path: "/ai-tools/resume-prompt-generator", emoji: "📄", accent: "blue", badge: "" },
    { title: "SQL Prompt Generator", desc: "Prompts for SQL, SPs, joins, fixes, optimization.", path: "/ai-tools/sql-prompt-generator", emoji: "🧠", accent: "green", badge: "" },
    { title: "YouTube Script Generator", desc: "Titles, hooks, intros, scripts and CTAs.", path: "/ai-tools/youtube-script-prompt-generator", emoji: "▶️", accent: "orange", badge: "" },
    { title: "Thumbnail Prompt Generator", desc: "Prompts for thumbnails, banners and cover art.", path: "/ai-tools/thumbnail-prompt-generator", emoji: "📸", accent: "cyan", badge: "" },
    { title: "Product Description Generator", desc: "Prompts for e-commerce copy and bullets.", path: "/ai-tools/product-description-prompt-generator", emoji: "🛍️", accent: "orange", badge: "" },
    { title: "Blog Prompt Generator", desc: "Prompts for outlines, FAQs and SEO articles.", path: "/ai-tools/blog-prompt-generator", emoji: "✍️", accent: "blue", badge: "" },
    { title: "Social Caption Generator", desc: "Captions, hooks, hashtags and social copy.", path: "/ai-tools/ai-social-post-caption-generator", emoji: "💬", accent: "pink", badge: "" },
    { title: "Meeting Notes Generator", desc: "Summaries, MOM, actions and cleanup prompts.", path: "/ai-tools/meeting-notes-prompt-generator", emoji: "📝", accent: "green", badge: "" },
  ];

  calcHeaderTools: HeaderMegaItem[] = [
    {
      title: "EMI Calculator",
      desc: "Calculate monthly EMI quickly.",
      path: "/tools/calculators/finance/emi",
      emoji: "🏦",
      accent: "orange",
      badge: "Popular",
    },
    {
      title: "GST Calculator",
      desc: "Add or remove GST instantly.",
      path: "/tools/calculators/finance/gst",
      emoji: "🧾",
      accent: "orange",
      badge: "Popular",
    },
    {
      title: "Discount Calculator",
      desc: "Find final discounted price.",
      path: "/tools/calculators/shopping/discount",
      emoji: "🏷️",
      accent: "pink",
      badge: "",
    },
    {
      title: "SIP Calculator",
      desc: "Estimate SIP growth and returns.",
      path: "/tools/calculators/finance/sip",
      emoji: "📈",
      accent: "purple",
      badge: "",
    },
    {
      title: "FD Calculator",
      desc: "Check FD maturity values.",
      path: "/tools/calculators/finance/fd",
      emoji: "💰",
      accent: "cyan",
      badge: "",
    },
    {
      title: "All Calculators",
      desc: "Browse all calculator tools.",
      path: "/tools/calculators",
      emoji: "🧮",
      accent: "orange",
      badge: "Hub",
    },
  ];

  avHeaderTools: HeaderMegaItem[] = [
    {
      title: "AV Studio Hub",
      desc: "Open the full audio and video tools hub.",
      path: "/tools/audio-video-studio",
      emoji: "🎬",
      accent: "purple",
      badge: "Hub",
    },
    {
      title: "Video Editor",
      desc: "Trim, preview, mute, rotate, flip and export video locally.",
      path: "/tools/audio-video-studio/video-editor",
      emoji: "🎞️",
      accent: "cyan",
      badge: "Popular",
    },
    {
      title: "Video Trim & Split",
      desc: "Trim videos, split equally, or cut by intervals locally.",
      path: "/tools/audio-video-studio/video-trim-split",
      emoji: "✂️",
      accent: "purple",
      badge: "Popular",
    },
    {
      title: "Video Converter",
      desc: "Convert video to MP4, WEBM or GIF locally.",
      path: "/tools/audio-video-studio/video-converter",
      emoji: "🔄",
      accent: "pink",
      badge: "",
    },
    {
      title: "Audio Booster",
      desc: "Boost quiet audio and improve clarity locally.",
      path: "/tools/audio-video-studio/audio-booster",
      emoji: "🔊",
      accent: "green",
      badge: "",
    },
    {
      title: "Extract Audio",
      desc: "Extract MP3, WAV, AAC or M4A audio from your video.",
      path: "/tools/audio-video-studio/extract-audio",
      emoji: "🎵",
      accent: "orange",
      badge: "",
    },
    {
      title: "Media Download Studio",
      desc: "Work with your own media files and safe media URLs.",
      path: "/tools/audio-video-studio/media-download-studio",
      emoji: "⬇️",
      accent: "blue",
      badge: "",
    },
    {
      title: "Animation Video Studio",
      desc: "Animation-focused video workflow tools.",
      path: "/tools/audio-video-studio/animation-video-studio",
      emoji: "✨",
      accent: "purple",
      badge: "New",
    },
  ];

  aiMegaMenuTools: HeaderMegaItem[] = this.buildMegaMenuItems([
    ...this.aiHeaderTools,
    ...this.allMegaItems("ai-tools", "blue"),
  ]);

  calcMegaMenuTools: HeaderMegaItem[] = this.buildMegaMenuItems([
    ...this.calcHeaderTools,
    ...this.allMegaItems("calculators", "orange"),
    ...this.menuItemsToMegaItems(CALC_ITEMS, "orange"),
  ]);

  avMegaMenuTools: HeaderMegaItem[] = this.buildMegaMenuItems([
    ...this.avHeaderTools,
    ...this.allMegaItems("av-tools", "purple"),
    ...this.menuItemsToMegaItems(AV_ITEMS, "purple"),
  ]);

  pdfAllTools: HeaderMegaItem[] = this.dedupeMegaItems([
    ...this.pdfHeaderTools,
    ...this.allMegaItems("pdf-tools", "orange"),
    ...this.menuItemsToMegaItems(PDF_ITEMS, "orange"),
  ]);

  imageAllTools: HeaderMegaItem[] = this.dedupeMegaItems([
    ...this.imageHeaderTools,
    ...this.allMegaItems("image-tools", "purple"),
    ...this.menuItemsToMegaItems(IMAGE_ITEMS, "purple"),
  ]);

  qrAllTools: HeaderMegaItem[] = this.dedupeMegaItems([
    ...this.qrHeaderTools,
    ...this.allMegaItems("qr-tools", "cyan"),
    ...this.menuItemsToMegaItems(QR_ITEMS, "cyan"),
  ]);

  officeAllTools: HeaderMegaItem[] = this.dedupeMegaItems([
    ...this.officeHeaderTools,
    ...this.allMegaItems("office-tools", "orange"),
    ...this.menuItemsToMegaItems(OFFICE_ITEMS, "orange"),
  ]);

  devAllTools: HeaderMegaItem[] = this.dedupeMegaItems([
    ...this.devHeaderTools,
    ...this.allMegaItems("dev-tools", "pink"),
    ...this.menuItemsToMegaItems(buildBeautifierItems(), "purple"),
    ...this.menuItemsToMegaItems(buildDbItems(), "cyan"),
  ]);

  calcAllTools: HeaderMegaItem[] = this.dedupeMegaItems([
    ...this.calcHeaderTools,
    ...this.allMegaItems("calculators", "orange"),
    ...this.menuItemsToMegaItems(CALC_ITEMS, "orange"),
  ]);

  avAllTools: HeaderMegaItem[] = this.dedupeMegaItems([
    ...this.avHeaderTools,
    ...this.allMegaItems("av-tools", "purple"),
    ...this.menuItemsToMegaItems(AV_ITEMS, "purple"),
  ]);

  toggleCalcMenu(event: MouseEvent): void {
    event.stopPropagation();
    const next = !this.calcMenuOpen;
    this.closeAllMegaMenus();
    this.calcMenuOpen = next;
  }

  toggleAvMenu(event: MouseEvent): void {
    event.stopPropagation();
    const next = !this.avMenuOpen;
    this.closeAllMegaMenus();
    this.avMenuOpen = next;
  }

  ngOnInit(): void {
    this.sub = this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe(() => {
        this.currentUrl.set(this.router.url);
        this.applySocialFloatFromRoute();
        if (this.menuOpen) this.closeMenu();
        this.closeAllMegaMenus();
      });

    this.applySocialFloatFromRoute();
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
    this.unlockBodyScroll();
    if (this.installHintTimer !== null) {
      window.clearTimeout(this.installHintTimer);
    }
  }

  openMenu(): void {
    this.menuOpen = true;
    this.closeAllMegaMenus();
    this.lockBodyScroll();
  }

  closeMenu(): void {
    this.menuOpen = false;
    this.closeAllMegaMenus();
    this.unlockBodyScroll();
  }

  goClose(): void {
    this.menuOpen = false;
    this.closeAllMegaMenus();
    this.unlockBodyScroll();
  }

  togglePdfMenu(event: MouseEvent): void {
    event.stopPropagation();
    const next = !this.pdfMenuOpen;
    this.closeAllMegaMenus();
    this.pdfMenuOpen = next;
  }

  toggleDevMenu(event: MouseEvent): void {
    event.stopPropagation();
    const next = !this.devMenuOpen;
    this.closeAllMegaMenus();
    this.devMenuOpen = next;
  }

  toggleAiMenu(event: MouseEvent): void {
    event.stopPropagation();
    const next = !this.aiMenuOpen;
    this.closeAllMegaMenus();
    this.aiMenuOpen = next;
  }

  private showInstallHint(message: string): void {
    this.installHint.set(message);
    if (this.installHintTimer !== null) {
      window.clearTimeout(this.installHintTimer);
    }
    this.installHintTimer = window.setTimeout(() => {
      this.installHint.set("");
      this.installHintTimer = null;
    }, 5000);
  }

  toggleImageMenu(event: MouseEvent): void {
    event.stopPropagation();
    const next = !this.imageMenuOpen;
    this.closeAllMegaMenus();
    this.imageMenuOpen = next;
  }

  toggleOfficeMenu(event: MouseEvent): void {
    event.stopPropagation();
    const next = !this.officeMenuOpen;
    this.closeAllMegaMenus();
    this.officeMenuOpen = next;
  }

  toggleQrMenu(event: MouseEvent): void {
    event.stopPropagation();
    const next = !this.qrMenuOpen;
    this.closeAllMegaMenus();
    this.qrMenuOpen = next;
  }

  closeAllMegaMenus(): void {
    if (this.searchOpen()) this.closeSearch();
    this.pdfMenuOpen = false;
    this.devMenuOpen = false;
    this.aiMenuOpen = false;
    this.imageMenuOpen = false;
    this.officeMenuOpen = false;
    this.qrMenuOpen = false;
    this.calcMenuOpen = false;
    this.avMenuOpen = false;
  }

  @HostListener("document:click")
  onDocumentClick(): void {
    this.closeAllMegaMenus();
  }

  private lockBodyScroll(): void {
    const body = this.doc?.body;
    if (!body) return;
    body.style.overflow = "hidden";
    body.style.touchAction = "none";
  }

  private unlockBodyScroll(): void {
    const body = this.doc?.body;
    if (!body) return;
    body.style.overflow = "";
    body.style.touchAction = "";
  }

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
    this.showSocialFloat = cfg?.enabled !== false;
  }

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

  moduleKey = computed<ModuleKey>(() => getModuleKey(this.currentUrl()));

  miniTitle = computed(() => {
    const k = this.moduleKey();
    if (k === "pdf") return "PDF Tools";
    if (k === "image-tools") return "Image Tools";
    if (k === "office-tools") return "Office Tools";
    if (k === "calculators") return "Calculators";
    if (k === "av-tools") return "Audio & Video Studio";
    if (k === "ai-tools") return "AI Tools";
    if (k === "dev-tools") return "Dev Tools";
    if (k === "social") return "Social Tools";
    if (k === "qr") return "QR Tools";
    if (k === "file-conversion") return "File Conversion";
    return "Quick Tools";
  });

  miniAllPath = computed(() => {
    const k = this.moduleKey();
    if (k === "pdf") return "/tools/pdf";
    if (k === "image-tools") return "/tools/image-tools";
    if (k === "office-tools") return "/tools/office-tools";
    if (k === "calculators") return "/tools/calculators";
    if (k === "av-tools") return "/tools/audio-video-studio";
    if (k === "ai-tools") return "/ai-tools";
    if (k === "dev-tools") return "/dev-tools";
    if (k === "social") return "/tools/social";
    if (k === "qr") return "/tools/qr";
    if (k === "file-conversion") return "/tools/file-conversion";
    return "/tools";
  });

  miniItems = computed<MenuItem[]>(() => {
    const k = this.moduleKey();
    if (k === "pdf") return [...PDF_ITEMS].slice(0, 6);
    if (k === "image-tools") return [...IMAGE_ITEMS].slice(0, 6);
    if (k === "office-tools") return [...OFFICE_ITEMS].slice(0, 6);
    if (k === "calculators") return [...CALC_ITEMS].slice(0, 6);
    if (k === "av-tools") return [...AV_ITEMS].slice(0, 6);
    if (k === "qr") return [...QR_ITEMS].slice(0, 6);
    if (k === "social") return buildSocialItems().slice(0, 6);

    if (k === "ai-tools") {
      return [
        { title: "Video Prompt Generator", path: "/ai-tools/video-prompt-generator", accent: "purple", iconKey: "design", desc: "Video prompt ideas" },
        { title: "Image Prompt Generator", path: "/ai-tools/image-prompt-generator", accent: "pink", iconKey: "image", desc: "Image prompt ideas" },
        { title: "Resume Prompt Generator", path: "/ai-tools/resume-prompt-generator", accent: "blue", iconKey: "text", desc: "Resume prompt help" },
        { title: "SQL Prompt Generator", path: "/ai-tools/sql-prompt-generator", accent: "green", iconKey: "db", desc: "SQL prompt support" },
        { title: "Blog Prompt Generator", path: "/ai-tools/blog-prompt-generator", accent: "orange", iconKey: "text", desc: "Blog writing prompts" },
        { title: "Social Caption Generator", path: "/ai-tools/ai-social-post-caption-generator", accent: "purple", iconKey: "social", desc: "Social caption prompts" },
      ];
    }

    if (k === "dev-tools") {
      const u = cleanUrl(this.currentUrl());
      if (u.startsWith("/dev-tools/code-beautifiers")) return buildBeautifierItems().slice(0, 6);
      if (u.startsWith("/dev-tools/db-query")) return buildDbItems().slice(0, 6);
      return [
        { title: "Data Formatters", path: "/dev-tools/data-formatters/json", accent: "blue", iconKey: "format", desc: "JSON/XML/YAML/CSV" },
        { title: "Code Beautifiers", path: "/dev-tools/code-beautifiers/js-formatter", accent: "purple", iconKey: "code", desc: "Format/minify" },
        { title: "DB Query Tools", path: "/dev-tools/db-query/sql-beautifier", accent: "cyan", iconKey: "db", desc: "SQL helper" },
        { title: "Sitemap Generator", path: "/dev-tools/sitemap-generator", accent: "blue", iconKey: "seo", desc: "SEO files" },
        { title: "Converters", path: "/dev-tools/converters", accent: "green", iconKey: "convert", desc: "Dev conversions" },
        { title: "Validation", path: "/dev-tools/validation", accent: "orange", iconKey: "validate", desc: "Check inputs" },
      ];
    }

    return [...QUICK_HOME];
  });

  moduleListItems = computed<MenuItem[]>(() => {
    const k = this.moduleKey();
    const u = cleanUrl(this.currentUrl());

    if (k === "pdf") return [...PDF_ITEMS];
    if (k === "image-tools") return [...IMAGE_ITEMS];
    if (k === "office-tools") return [...OFFICE_ITEMS];
    if (k === "calculators") return [...CALC_ITEMS];
    if (k === "av-tools") return [...AV_ITEMS];
    if (k === "qr") return [...QR_ITEMS];
    if (k === "social") return buildSocialItems();

    if (k === "ai-tools") {
      return [
        { title: "Video Prompt Generator", path: "/ai-tools/video-prompt-generator", accent: "purple", iconKey: "design", desc: "Prompts for reels, ads and scenes." },
        { title: "Image Prompt Generator", path: "/ai-tools/image-prompt-generator", accent: "pink", iconKey: "image", desc: "Prompts for posters, logos and portraits." },
        { title: "Resume Prompt Generator", path: "/ai-tools/resume-prompt-generator", accent: "blue", iconKey: "text", desc: "ATS resumes and cover letters." },
        { title: "SQL Prompt Generator", path: "/ai-tools/sql-prompt-generator", accent: "green", iconKey: "db", desc: "SQL prompts and optimization help." },
        { title: "YouTube Script Generator", path: "/ai-tools/youtube-script-prompt-generator", accent: "orange", iconKey: "text", desc: "Hooks, intros and scripts." },
        { title: "Thumbnail Prompt Generator", path: "/ai-tools/thumbnail-prompt-generator", accent: "cyan", iconKey: "image", desc: "Thumbnail and banner prompts." },
        { title: "Product Description Generator", path: "/ai-tools/product-description-prompt-generator", accent: "orange", iconKey: "text", desc: "E-commerce copy prompts." },
        { title: "Blog Prompt Generator", path: "/ai-tools/blog-prompt-generator", accent: "blue", iconKey: "text", desc: "SEO blog outlines and FAQs." },
        { title: "Social Caption Generator", path: "/ai-tools/ai-social-post-caption-generator", accent: "pink", iconKey: "social", desc: "Captions, hooks and hashtags." },
        { title: "Meeting Notes Generator", path: "/ai-tools/meeting-notes-prompt-generator", accent: "green", iconKey: "text", desc: "Meeting summary prompts." },
      ];
    }

    if (k === "dev-tools") {
      if (u.startsWith("/dev-tools/code-beautifiers")) return buildBeautifierItems();
      if (u.startsWith("/dev-tools/db-query")) return buildDbItems();
      return [
        { title: "Data Formatters", path: "/dev-tools/data-formatters/json", accent: "blue", iconKey: "format", desc: "JSON/XML/YAML/CSV etc." },
        { title: "Code Beautifiers", path: "/dev-tools/code-beautifiers/js-formatter", accent: "purple", iconKey: "code", desc: "Format/minify JS/TS/HTML/CSS/SQL" },
        { title: "DB Query Tools", path: "/dev-tools/db-query/sql-beautifier", accent: "cyan", iconKey: "db", desc: "SQL formatter + helpers" },
        { title: "Converters", path: "/dev-tools/converters", accent: "green", iconKey: "convert", desc: "Dev format conversions" },
        { title: "Validation", path: "/dev-tools/validation", accent: "orange", iconKey: "validate", desc: "Validate data quickly" },
        { title: "Sitemap Generator", path: "/dev-tools/sitemap-generator", accent: "blue", iconKey: "seo", desc: "sitemap.xml + robots.txt" },
      ];
    }

    return [...QUICK_HOME];
  });

  refreshApp(): void {
    try {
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
