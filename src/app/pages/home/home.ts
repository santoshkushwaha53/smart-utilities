import { Component, computed, inject, signal } from "@angular/core";
import { CommonModule } from "@angular/common";
import { Router, RouterLink } from "@angular/router";
import { FormsModule } from "@angular/forms";
import { ThemeService } from "../../core/theme.service";
import { PwaService } from "../../core/pwa/pwa.service";
import {
  TOOLS_CATALOG,
  searchToolsCatalog,
  toolIconGlyph,
  type ToolCard as Card,
  type ToolIcon as Icon,
  type ScoredToolCard as Sug,
} from "../../shared/tools-catalog";

type CategoryId = "all" | "popular" | "pdf" | "image" | "ai" | "office" | "dev" | "privacy";

type Category = { id: CategoryId; label: string; emoji: string };

const CATEGORIES: Category[] = [
  { id: "all", label: "All tools", emoji: "✨" },
  { id: "popular", label: "Popular", emoji: "🔥" },
  { id: "pdf", label: "PDF", emoji: "📄" },
  { id: "image", label: "Images", emoji: "🖼️" },
  { id: "ai", label: "AI", emoji: "🤖" },
  { id: "office", label: "Office", emoji: "📊" },
  { id: "dev", label: "Developer", emoji: "🧩" },
  { id: "privacy", label: "Private & local", emoji: "🔒" },
];

// The 7 primary category hubs — a deliberately short, curated "Popular" list
// rather than "has any badge", which used to pull in ~half the catalog.
const FLAGSHIP_PATHS = new Set<string>([
  "/tools/pdf",
  "/tools/image-tools",
  "/tools/qr-code",
  "/tools/calculators",
  "/ai-tools",
  "/dev-tools",
  "/tools/office-tools",
]);

const CATEGORY_MATCH: Record<Exclude<CategoryId, "all">, (c: Card) => boolean> = {
  popular: (c) => FLAGSHIP_PATHS.has(c.path),
  pdf: (c) => c.icon === "pdf",
  image: (c) => c.icon === "image",
  ai: (c) => c.icon === "ai",
  office: (c) => c.icon === "office",
  dev: (c) => c.icon === "code",
  privacy: (c) =>
    ["local-share", "private-messenger", "live-camera-monitor", "screen-share"].some((p) =>
      c.path.includes(p)
    ),
};

// Section groupings for the default ("All tools", no search) view — breaks the
// one long flat wall of 20+ cards into labeled, scannable groups.
type Section = { id: string; label: string; emoji: string; match: (c: Card) => boolean };

const SECTIONS: Section[] = [
  { id: "popular", label: "Popular right now", emoji: "🔥", match: (c) => FLAGSHIP_PATHS.has(c.path) },
  { id: "pdf", label: "PDF Tools", emoji: "📄", match: (c) => c.icon === "pdf" },
  { id: "image", label: "Images & Design", emoji: "🖼️", match: (c) => c.icon === "image" },
  {
    id: "qr",
    label: "QR, Barcode & Device Share",
    emoji: "🔳",
    match: (c) => c.icon === "qr",
  },
  {
    id: "calc",
    label: "Calculators & Finance",
    emoji: "🧮",
    match: (c) => c.icon === "calc",
  },
  { id: "ai", label: "AI Tools", emoji: "🤖", match: (c) => c.icon === "ai" },
  {
    id: "office",
    label: "Office & Documents",
    emoji: "📊",
    match: (c) => c.icon === "office" || c.icon === "repeat" || c.icon === "search",
  },
  { id: "security", label: "Security & Privacy", emoji: "🔒", match: (c) => c.icon === "shield" },
  { id: "dev", label: "Developer Tools", emoji: "🧩", match: (c) => c.icon === "code" },
  {
    id: "media",
    label: "Communication & Media",
    emoji: "🎬",
    match: (c) => c.icon === "social" || c.icon === "camera" || c.icon === "monitor",
  },
];

type CardSection = { id: string; label: string; emoji: string; cards: Card[] };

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
  activeCategory = signal<CategoryId>("all");
  categories = CATEGORIES;

  private installHintTimer: number | null = null;
  readonly pwa = inject(PwaService);
  readonly installHint = signal("");

  // Typeahead state (hero search box)
  suggestOpen = false;
  activeIdx = 0;
  suggestions: Sug[] = [];

  constructor(private themeService: ThemeService, private router: Router) {
    this.theme = this.themeService.current;
  }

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
      this.showInstallHint("Install was dismissed. You can try the install button again anytime.");
      return;
    }

    if (this.pwa.platform() === "ios") {
      this.showInstallHint("On iPhone or iPad, open this site in Safari, tap Share, then choose Add to Home Screen.");
      return;
    }

    this.showInstallHint("Install becomes available when your browser exposes the SmartUtilitiesAI app prompt.");
  }

  clearSearch() {
    this.q = "";
    this.suggestions = [];
    this.suggestOpen = false;
    this.activeIdx = 0;
  }

  setCategory(id: CategoryId): void {
    this.activeCategory.set(id);
  }

  // Grid filtering: search query takes priority over the category chips.
  filteredCards = computed(() => {
    const needle = (this.q || "").trim().toLowerCase();
    const cat = this.activeCategory();

    let base = this.cards;
    if (cat !== "all") {
      base = base.filter(CATEGORY_MATCH[cat]);
    }

    if (!needle) return base;

    return base.filter((c) => {
      const hay = `${c.title} ${c.desc} ${c.keywords || ""}`.toLowerCase();
      return hay.includes(needle);
    });
  });

  resultCountLabel = computed(() => {
    const n = this.filteredCards().length;
    return n === 1 ? "1 tool" : `${n} tools`;
  });

  // Default, unfiltered view: group the catalog into labeled sections instead
  // of one long flat grid. Only used when "All tools" is active and there's
  // no search query — a category chip or a search term falls back to the
  // flat filteredCards() grid above.
  showSections = computed(() => this.activeCategory() === "all" && !this.q.trim());

  sections = computed<CardSection[]>(() => {
    const seen = new Set<string>();
    const out: CardSection[] = [];

    // Each card is claimed by the first section it matches (Popular first),
    // so a flagship tool already shown in "Popular right now" doesn't also
    // show up — alone — a second time in its own one-card category section.
    for (const section of SECTIONS) {
      const cards = this.cards.filter((c) => section.match(c) && !seen.has(c.path));
      if (!cards.length) continue;
      out.push({ id: section.id, label: section.label, emoji: section.emoji, cards });
      cards.forEach((c) => seen.add(c.path));
    }

    const rest = this.cards.filter((c) => !seen.has(c.path));
    if (rest.length) {
      out.push({ id: "more", label: "More tools", emoji: "🧰", cards: rest });
    }

    return out;
  });

  trackBySection = (_: number, s: CardSection) => s.id;

  // Called on input change: build suggestions from the shared catalog.
  onQueryChange(v: string) {
    this.q = v ?? "";
    this.activeIdx = 0;

    const needle = this.q.trim().toLowerCase();
    if (!needle) {
      this.suggestions = [];
      this.suggestOpen = false;
      return;
    }

    this.suggestions = searchToolsCatalog(this.q, 8);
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
  trackByCard = (_: number, c: Card) => c.path;
  trackByCat = (_: number, c: Category) => c.id;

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

  glyph(icon: Icon): string {
    return toolIconGlyph(icon);
  }

  // Shared catalog — same data the header's global search uses.
  cards: Card[] = TOOLS_CATALOG;
}
