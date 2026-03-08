import { CommonModule } from "@angular/common";
import { HttpClientModule } from "@angular/common/http";
import { Component, OnInit, computed, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterModule } from "@angular/router";
import { debounceTime, distinctUntilChanged, Subject } from "rxjs";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";

import {
  EmojiCategoryKey,
  EmojiDataService,
  EmojiItem,
  EmojiManifestItem,
  EmojiSearchRecord,
} from "./services/emoji-data.service";

type EmojiCategoryUi = {
  key: EmojiCategoryKey;
  label: string;
  icon: string;
  desc: string;
};

type EmojiStudioFilter =
  | "all"
  | "faces"
  | "hands"
  | "body"
  | "animals"
  | "food"
  | "vehicles"
  | "office"
  | "symbols"
  | "flags"
  | "festivals"
  | "dance"
  | "music"
  | "jungle"
  | "sports"
  | "activities";
type EmojiPresetPack = {
  id: string;
  title: string;
  icon: string;
  tone: "festival" | "office" | "music" | "sports" | "dance" | "jungle" | "vehicles" | "wishes";
  desc: string;
  emojis: string[];
};
@Component({
  selector: "app-emoji-categories-designer-page",
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, HttpClientModule],
  templateUrl: "./emoji-categories-designer.page.html",
  styleUrls: ["./emoji-categories-designer.page.scss"],
})
export class EmojiCategoriesDesignerPage implements OnInit {
  private readonly emojiService = inject(EmojiDataService);
  private readonly searchInput$ = new Subject<string>();

  readonly pageTitle = "Emoji Design Studio";
  readonly pageBadge = "Premium";
  readonly pageKicker = "All Emoji Types";

  readonly search = signal("");
  readonly loading = signal(false);
  readonly copyToast = signal("");
  readonly lastAction = signal<"" | "copy" | "add" | "copy-combo">("");
  readonly animatedEmoji = signal("");
  readonly pulseBuilder = signal(false);

  readonly searchSuggestions = signal<EmojiSearchRecord[]>([]);
  readonly searchOpen = signal(false);
  readonly activeSuggestionIndex = signal(0);

  readonly activeCategory = signal<EmojiCategoryKey>("smileys");
  readonly activeStudioFilter = signal<EmojiStudioFilter>("all");

  readonly manifest = signal<EmojiManifestItem[]>([]);
  readonly loadedEmojis = signal<EmojiItem[]>([]);
  readonly selectedEmojis = signal<string[]>([]);
  readonly favorites = signal<string[]>([]);
  readonly recent = signal<string[]>([]);

  readonly pageSize = signal(48);
  readonly visibleCount = signal(48);

  readonly previewSize = signal<"xs" | "sm" | "md" | "lg" | "xl" | "xxl">("lg");
  readonly outputStyle = signal<
    "spaced" | "compact" | "dotted" | "linebreak" | "decor" | "repeat" | "headline"
  >("spaced");

  readonly sizeOptions = [
    { key: "xs", label: "XS" },
    { key: "sm", label: "SM" },
    { key: "md", label: "MD" },
    { key: "lg", label: "LG" },
    { key: "xl", label: "XL" },
    { key: "xxl", label: "XXL" },
  ] as const;

  readonly styleOptions = [
    { key: "spaced", label: "Spaced" },
    { key: "compact", label: "Compact" },
    { key: "dotted", label: "Dotted" },
    { key: "linebreak", label: "Line Break" },
    { key: "decor", label: "Decor" },
    { key: "repeat", label: "Repeat" },
    { key: "headline", label: "Headline" },
  ] as const;

  readonly pageSizeOptions = [24, 48, 96];

  readonly categories: EmojiCategoryUi[] = [
    { key: "smileys", label: "Smileys", icon: "😀", desc: "Faces, moods, reactions" },
    { key: "people", label: "People & Body", icon: "🙋", desc: "Hands, people, gestures, body parts" },
    { key: "animals", label: "Animals & Nature", icon: "🐼", desc: "Animals, plants, weather, jungle" },
    { key: "food", label: "Food & Drink", icon: "🍕", desc: "Meals, fruit, snacks, beverages" },
    { key: "travel", label: "Travel & Vehicles", icon: "✈️", desc: "Places, transport, maps, vehicles" },
    { key: "objects", label: "Objects & Office", icon: "💡", desc: "Tools, gadgets, books, office items" },
    { key: "symbols", label: "Symbols & Hearts", icon: "❤️", desc: "Signs, hearts, arrows, UI symbols" },
    { key: "flags", label: "Flags & Countries", icon: "🏳️", desc: "All country flag emojis" },
    { key: "extras-1", label: "More Emojis", icon: "✨", desc: "Additional emoji groups" },
    { key: "extras-2", label: "Extra Packs", icon: "🎯", desc: "Overflow and special entries" },
  ];

  readonly studioFilters: Array<{ key: EmojiStudioFilter; label: string; icon: string }> = [
    { key: "all", label: "All", icon: "✨" },
    { key: "faces", label: "Faces", icon: "😀" },
    { key: "hands", label: "Hands", icon: "🫶" },
    { key: "body", label: "Body", icon: "💪" },
    { key: "animals", label: "Animals", icon: "🐼" },
    { key: "food", label: "Food", icon: "🍕" },
    { key: "vehicles", label: "Vehicles", icon: "🚗" },
    { key: "office", label: "Office", icon: "💼" },
    { key: "symbols", label: "Symbols", icon: "❤️" },
    { key: "flags", label: "Flags", icon: "🏳️" },
    { key: "festivals", label: "Festival", icon: "🪔" },
    { key: "dance", label: "Dance", icon: "💃" },
    { key: "music", label: "Music", icon: "🎵" },
    { key: "jungle", label: "Jungle", icon: "🌴" },
    { key: "sports", label: "Sports", icon: "⚽" },
    { key: "activities", label: "Activity", icon: "🎯" },
  ];

  readonly activeCategoryInfo = computed<EmojiCategoryUi>(() => {
    return this.categories.find((c) => c.key === this.activeCategory()) ?? this.categories[0];
  });

  readonly filteredEmojis = computed(() => {
    const q = this.search().trim().toLowerCase();
    const data = this.loadedEmojis();
    const activeFilter = this.activeStudioFilter();

    return data.filter((item) => {
      const hay = [
        item.emoji,
        item.name,
        item.category,
        item.group ?? "",
        item.subgroup ?? "",
        ...(item.keywords ?? []),
        ...(item.aliases ?? []),
      ]
        .join(" ")
        .toLowerCase();

      const matchesSearch = !q || hay.includes(q);
      const matchesFilter = this.matchesStudioFilter(item, activeFilter);

      return matchesSearch && matchesFilter;
    });
  });

  readonly pagedEmojis = computed(() => {
    return this.filteredEmojis().slice(0, this.visibleCount());
  });

  readonly hasMore = computed(() => {
    return this.visibleCount() < this.filteredEmojis().length;
  });

  readonly comboText = computed(() => {
    const items = this.selectedEmojis();
    const style = this.outputStyle();

    if (!items.length) return "";

    switch (style) {
      case "compact":
        return items.join("");
      case "dotted":
        return items.join(" • ");
      case "linebreak":
        return items.join("\n");
      case "decor":
        return `✨ ${items.join(" ✨ ")} ✨`;
      case "repeat":
        return items.map((e) => `${e}${e}`).join(" ");
      case "headline":
        return `${items[0] ?? "✨"} SmartUtilitiesAI ${items[1] ?? "🚀"}`;
      default:
        return items.join(" ");
    }
  });

  readonly favoriteItems = computed(() => {
    const fav = new Set(this.favorites());
    return this.loadedEmojis().filter((e) => fav.has(e.emoji));
  });

  readonly recentItems = computed(() => {
    const map = new Map(this.loadedEmojis().map((e) => [e.emoji, e]));
    return this.recent().map((r) => map.get(r)).filter((x): x is EmojiItem => !!x);
  });

  ngOnInit(): void {
    this.loadManifest();
    this.restoreLocalState();
    this.loadCategory(this.activeCategory());

    this.searchInput$
      .pipe(
        debounceTime(120),
        distinctUntilChanged(),
        takeUntilDestroyed()
      )
      .subscribe((value) => {
        const q = value.trim();

        this.visibleCount.set(this.pageSize());

        if (!q) {
          this.searchSuggestions.set([]);
          this.searchOpen.set(false);
          this.activeSuggestionIndex.set(0);
          return;
        }

        this.emojiService.searchEmojis(q, 18).subscribe({
          next: (items) => {
            this.searchSuggestions.set(items);
            this.searchOpen.set(items.length > 0);
            this.activeSuggestionIndex.set(0);
          },
          error: () => {
            this.searchSuggestions.set([]);
            this.searchOpen.set(false);
          },
        });
      });
  }

  loadManifest() {
    this.emojiService.getManifest().subscribe({
      next: (items) => this.manifest.set(items),
      error: () => this.manifest.set([]),
    });
  }

  loadCategory(category: EmojiCategoryKey) {
    this.activeCategory.set(category);
    this.loading.set(true);
    this.visibleCount.set(this.pageSize());

    this.emojiService.getCategory(category).subscribe({
      next: (items) => {
        this.loadedEmojis.set(items);
        this.loading.set(false);
      },
      error: () => {
        this.loadedEmojis.set([]);
        this.loading.set(false);
        this.showToast("Failed to load emoji data");
      },
    });
  }

  setStudioFilter(filter: EmojiStudioFilter) {
    this.activeStudioFilter.set(filter);
    this.visibleCount.set(this.pageSize());
  }
readonly presetPacks: EmojiPresetPack[] = [
  {
    id: "festival-diwali",
    title: "Festival Glow",
    icon: "🪔",
    tone: "festival",
    desc: "Diwali, celebration, lights, blessings.",
    emojis: ["🪔", "✨", "🎆", "🙏", "🌸"],
  },
  {
    id: "office-work",
    title: "Office Pro",
    icon: "💼",
    tone: "office",
    desc: "Work, productivity, reports, meetings.",
    emojis: ["💼", "🧑‍💻", "📊", "📅", "✅"],
  },
  {
    id: "music-vibes",
    title: "Music Vibes",
    icon: "🎵",
    tone: "music",
    desc: "Songs, instruments, concert mood.",
    emojis: ["🎵", "🎧", "🎤", "🎸", "🥁"],
  },
  {
    id: "sports-energy",
    title: "Sports Energy",
    icon: "⚽",
    tone: "sports",
    desc: "Match day, trophy, active mood.",
    emojis: ["⚽", "🏏", "🏀", "🏆", "🔥"],
  },
  {
    id: "dance-party",
    title: "Dance Party",
    icon: "💃",
    tone: "dance",
    desc: "Party, dance, celebration, fun.",
    emojis: ["💃", "🕺", "🎉", "✨", "🥳"],
  },
  {
    id: "jungle-wild",
    title: "Jungle Wild",
    icon: "🌴",
    tone: "jungle",
    desc: "Forest, wildlife, tropical energy.",
    emojis: ["🌴", "🐒", "🦜", "🐅", "🌿"],
  },
  {
    id: "vehicles-trip",
    title: "Travel Ride",
    icon: "🚗",
    tone: "vehicles",
    desc: "Road trip, air travel, movement.",
    emojis: ["🚗", "✈️", "🧳", "🛣️", "📍"],
  },
  {
    id: "wishes-love",
    title: "Wish & Love",
    icon: "💖",
    tone: "wishes",
    desc: "Warm wishes, care, greeting mood.",
    emojis: ["💖", "🌸", "✨", "🙏", "🎊"],
  },
];
  private matchesStudioFilter(item: EmojiItem, filter: EmojiStudioFilter): boolean {
    if (filter === "all") return true;

    const text = [
      item.name,
      item.category,
      item.group ?? "",
      item.subgroup ?? "",
      ...(item.keywords ?? []),
      ...(item.aliases ?? []),
    ]
      .join(" ")
      .toLowerCase();

    switch (filter) {
      case "faces":
        return /face|smile|grin|laugh|cry|kiss|wink|eyes|joy|emotion/.test(text);

      case "hands":
        return /hand|thumb|clap|fingers|palm|raised hand|folded hands|wave/.test(text);

      case "body":
        return /body|leg|foot|arm|muscle|brain|eye|ear|nose|mouth|tooth|bone|heart|lung/.test(text);

      case "animals":
        return /animal|dog|cat|bear|panda|lion|tiger|monkey|bird|butterfly|nature|tree|leaf|flower|jungle/.test(text);

      case "food":
        return /food|drink|pizza|burger|fruit|cake|coffee|tea|beer|wine|bread|rice|meal/.test(text);

      case "vehicles":
        return /car|bus|train|truck|bike|bicycle|motorcycle|aeroplane|airplane|rocket|ship|boat|vehicle|transport/.test(text);

      case "office":
        return /office|work|computer|laptop|keyboard|printer|phone|book|briefcase|chart|calendar|clipboard|folder|pen|mail/.test(text);

      case "symbols":
        return /heart|arrow|star|check|cross|warning|symbol|ui|plus|minus|divide|multiply/.test(text);

      case "flags":
        return item.category === "flags" || /flag|country/.test(text);

      case "festivals":
        return /festival|diwali|holi|eid|christmas|navratri|pongal|vesak|celebration|fireworks|lamp|diya/.test(text);

      case "dance":
        return /dance|dancer|disco|party|celebration|perform/.test(text);

      case "music":
        return /music|song|guitar|piano|drum|violin|microphone|headphone|musical/.test(text);

      case "jungle":
        return /jungle|forest|tree|leaf|monkey|tiger|lion|snake|parrot|elephant|palm/.test(text);

      case "sports":
        return /sport|football|soccer|basketball|cricket|tennis|baseball|volleyball|golf|medal|trophy|athlete/.test(text);

      case "activities":
        return /activity|game|target|trophy|medal|party|travel|sports|festival|music|dance/.test(text);

      default:
        return true;
    }
  }

  onSearchChange(value: string) {
    this.search.set(value);
    this.searchInput$.next(value);
  }

  openSearchSuggestions() {
    if (this.searchSuggestions().length) {
      this.searchOpen.set(true);
    }
  }

  closeSearchSuggestionsSoon() {
    window.setTimeout(() => this.searchOpen.set(false), 120);
  }

  onSearchKeydown(event: KeyboardEvent) {
    if (!this.searchOpen() || !this.searchSuggestions().length) return;

    const current = this.activeSuggestionIndex();
    const max = this.searchSuggestions().length - 1;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      this.activeSuggestionIndex.set(Math.min(current + 1, max));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      this.activeSuggestionIndex.set(Math.max(current - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const item = this.searchSuggestions()[current];
      if (item) this.pickSuggestion(item);
    } else if (event.key === "Escape") {
      event.preventDefault();
      this.searchOpen.set(false);
    }
  }

  pickSuggestion(item: EmojiSearchRecord) {
    if (!item.emoji) return;

    this.search.set(item.name);
    this.searchOpen.set(false);
    this.addEmoji(item.emoji);

    const matchedCategory = this.categories.find((c) => c.key === item.category);
    if (matchedCategory) {
      this.loadCategory(matchedCategory.key);
    }

    this.showToast(`${item.emoji} added from search`);
  }

  applySearchSuggestionToBuilder(item: EmojiSearchRecord, event?: MouseEvent) {
    event?.preventDefault();
    event?.stopPropagation();
    this.pickSuggestion(item);
  }

  setPageSize(size: number) {
    this.pageSize.set(size);
    this.visibleCount.set(size);
  }

  loadMore() {
    this.visibleCount.update((v) => v + this.pageSize());
  }

  toggleSelect(emoji: string) {
    const exists = this.selectedEmojis().includes(emoji);

    if (exists) {
      this.selectedEmojis.set(this.selectedEmojis().filter((e) => e !== emoji));
      this.showToast(`${emoji} removed`);
    } else {
      this.selectedEmojis.set([...this.selectedEmojis(), emoji]);
      this.bumpBuilder();
      this.animateEmoji(emoji);
      this.showToast(`${emoji} added to builder`);
      this.lastAction.set("add");
      this.pushRecent(emoji);
    }

    this.persistLocalState();
  }
loadPresetPack(pack: EmojiPresetPack) {
  this.selectedEmojis.set([...pack.emojis]);
  this.bumpBuilder();
  this.showToast(`${pack.title} loaded`);
  this.persistLocalState();
}

appendPresetPack(pack: EmojiPresetPack) {
  this.selectedEmojis.set([...this.selectedEmojis(), ...pack.emojis]);
  this.bumpBuilder();
  this.showToast(`${pack.title} added`);
  this.persistLocalState();
}

trackByPack = (_: number, item: EmojiPresetPack) => item.id;
  addEmoji(emoji: string) {
    this.selectedEmojis.set([...this.selectedEmojis(), emoji]);
    this.pushRecent(emoji);
    this.bumpBuilder();
    this.animateEmoji(emoji);
    this.showToast(`${emoji} added to builder`);
    this.lastAction.set("add");
    this.persistLocalState();
  }

  removeEmoji(emoji: string) {
    this.selectedEmojis.set(this.selectedEmojis().filter((e) => e !== emoji));
    this.showToast(`${emoji} removed`);
    this.persistLocalState();
  }

  clearCombo() {
    this.selectedEmojis.set([]);
    this.bumpBuilder();
    this.showToast("Builder cleared");
    this.persistLocalState();
  }

  sampleCombo(type: "dev" | "festival" | "marketing" | "travel" | "cute") {
    const combos: Record<typeof type, string[]> = {
      dev: ["💻", "⚡", "🧠", "🔥", "🚀"],
      festival: ["✨", "🎉", "🌸", "🙏", "🪔"],
      marketing: ["🔥", "🎯", "💡", "📈", "⭐"],
      travel: ["✈️", "🌍", "🧳", "📍", "☀️"],
      cute: ["✨", "🥹", "💖", "🌈", "🫶"],
    };

    this.selectedEmojis.set(combos[type]);
    this.bumpBuilder();
    this.showToast(`${type} pack loaded`);
    this.persistLocalState();
  }

  toggleFavorite(emoji: string) {
    const exists = this.favorites().includes(emoji);

    if (exists) {
      this.favorites.set(this.favorites().filter((e) => e !== emoji));
      this.showToast(`${emoji} removed from favorites`);
    } else {
      this.favorites.set([...this.favorites(), emoji]);
      this.showToast(`${emoji} saved to favorites`);
    }

    this.persistLocalState();
  }

  isFavorite(emoji: string) {
    return this.favorites().includes(emoji);
  }

  isSelected(emoji: string) {
    return this.selectedEmojis().includes(emoji);
  }

  setPreviewSize(size: "xs" | "sm" | "md" | "lg" | "xl" | "xxl") {
    this.previewSize.set(size);
  }

  setOutputStyle(style: "spaced" | "compact" | "dotted" | "linebreak" | "decor" | "repeat" | "headline") {
    this.outputStyle.set(style);
    this.bumpBuilder();
    this.showToast(`Style: ${style}`);
  }

  async copyEmoji(emoji: string) {
    await this.copyText(emoji, `${emoji} copied`);
    this.pushRecent(emoji);
    this.animateEmoji(emoji);
    this.lastAction.set("copy");
    this.persistLocalState();
  }

  async copyCombo() {
    await this.copyText(this.comboText(), "Styled emoji combo copied");
    this.bumpBuilder();
    this.lastAction.set("copy-combo");
  }

  async copyAsHeadline(titleInput: string) {
    const combo = this.selectedEmojis();
    const left = combo[0] ?? "✨";
    const right = combo[1] ?? "🚀";
    const text = `${left} ${titleInput.trim() || "SmartUtilitiesAI"} ${right}`;
    await this.copyText(text, "Headline copied");
  }

  private async copyText(text: string, successMessage: string) {
    if (!text) return;

    try {
      await navigator.clipboard.writeText(text);
      this.showToast(successMessage);
    } catch {
      this.showToast("Copy failed");
    }
  }

  private pushRecent(emoji: string) {
    const next = [emoji, ...this.recent().filter((e) => e !== emoji)].slice(0, 20);
    this.recent.set(next);
  }

  private bumpBuilder() {
    this.pulseBuilder.set(true);
    window.clearTimeout((this as any).__pulseTimer);
    (this as any).__pulseTimer = window.setTimeout(() => {
      this.pulseBuilder.set(false);
    }, 500);
  }

  private animateEmoji(emoji: string) {
    this.animatedEmoji.set(emoji);
    window.clearTimeout((this as any).__emojiTimer);
    (this as any).__emojiTimer = window.setTimeout(() => {
      this.animatedEmoji.set("");
    }, 700);
  }

  private showToast(msg: string) {
    this.copyToast.set(msg);
    window.clearTimeout((this as any).__toastTimer);
    (this as any).__toastTimer = window.setTimeout(() => this.copyToast.set(""), 1700);
  }

  private persistLocalState() {
    localStorage.setItem("emoji-studio-selected", JSON.stringify(this.selectedEmojis()));
    localStorage.setItem("emoji-studio-favorites", JSON.stringify(this.favorites()));
    localStorage.setItem("emoji-studio-recent", JSON.stringify(this.recent()));
  }

  private restoreLocalState() {
    try {
      const selected = JSON.parse(localStorage.getItem("emoji-studio-selected") || "[]");
      const favorites = JSON.parse(localStorage.getItem("emoji-studio-favorites") || "[]");
      const recent = JSON.parse(localStorage.getItem("emoji-studio-recent") || "[]");

      this.selectedEmojis.set(Array.isArray(selected) ? selected : []);
      this.favorites.set(Array.isArray(favorites) ? favorites : []);
      this.recent.set(Array.isArray(recent) ? recent : []);
    } catch {
      this.selectedEmojis.set([]);
      this.favorites.set([]);
      this.recent.set([]);
    }
  }

  trackByCategory = (_: number, item: EmojiCategoryUi) => item.key;
  trackByEmoji = (_: number, item: EmojiItem) => item.emoji;
  trackByEmojiChar = (_: number, emoji: string) => emoji;
  trackBySuggestion = (_: number, item: EmojiSearchRecord) => item.id;
}