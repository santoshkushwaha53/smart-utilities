import { CommonModule } from "@angular/common";
import { Component, ViewEncapsulation, computed, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterModule } from "@angular/router";

type Tone = "orange" | "blue" | "green" | "purple" | "pink" | "cyan";

type EmojiCategoryKey =
  | "all"
  | "smileys"
  | "people"
  | "animals"
  | "food"
  | "travel"
  | "objects"
  | "symbols"
  | "flags";

type EmojiCategory = {
  key: EmojiCategoryKey;
  label: string;
  icon: string;
  desc: string;
  tone: Tone;
};

type EmojiItem = {
  emoji: string;
  name: string;
  keywords: string[];
  category: Exclude<EmojiCategoryKey, "all">;
};

@Component({
  selector: "app-emoji-categories-designer-page",
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: "./emoji-categories-designer.page.html",
  styleUrls: ["./emoji-categories-designer.page.scss"],
})
export class EmojiCategoriesDesignerPage {
  readonly pageTitle = "Emoji Categories Designer";
  readonly pageBadge = "Premium";
  readonly pageKicker = "Design Tools";

  readonly categories: EmojiCategory[] = [
    { key: "all", label: "All Categories", icon: "✨", desc: "Browse all emoji groups in one place.", tone: "orange" },
    { key: "smileys", label: "Smileys & Emotion", icon: "😀", desc: "Mood, reactions, feelings, expressions.", tone: "orange" },
    { key: "people", label: "People & Body", icon: "🙋", desc: "People, hands, gestures, professions.", tone: "blue" },
    { key: "animals", label: "Animals & Nature", icon: "🐼", desc: "Animals, flowers, weather, plants.", tone: "green" },
    { key: "food", label: "Food & Drink", icon: "🍕", desc: "Meals, snacks, fruits, beverages.", tone: "pink" },
    { key: "travel", label: "Travel & Places", icon: "✈️", desc: "Transport, places, landmarks, maps.", tone: "cyan" },
    { key: "objects", label: "Objects", icon: "💡", desc: "Tools, devices, books, office items.", tone: "purple" },
    { key: "symbols", label: "Symbols", icon: "❤️", desc: "Hearts, arrows, signs, icons.", tone: "orange" },
    { key: "flags", label: "Flags", icon: "🏳️", desc: "Countries and regional flags.", tone: "blue" },
  ];

  readonly allEmojis: EmojiItem[] = [
    // smileys
    { emoji: "😀", name: "Grinning Face", keywords: ["happy", "smile", "face"], category: "smileys" },
    { emoji: "😄", name: "Smiling Face", keywords: ["joy", "happy", "smile"], category: "smileys" },
    { emoji: "😂", name: "Face With Tears of Joy", keywords: ["funny", "laugh", "lol"], category: "smileys" },
    { emoji: "😍", name: "Heart Eyes", keywords: ["love", "crush", "like"], category: "smileys" },
    { emoji: "😎", name: "Cool Face", keywords: ["cool", "style", "glasses"], category: "smileys" },
    { emoji: "🥳", name: "Partying Face", keywords: ["party", "celebration", "birthday"], category: "smileys" },
    { emoji: "🤩", name: "Star Struck", keywords: ["amazing", "excited", "wow"], category: "smileys" },
    { emoji: "🥹", name: "Face Holding Back Tears", keywords: ["emotional", "tears", "soft"], category: "smileys" },
    { emoji: "😴", name: "Sleeping Face", keywords: ["sleep", "tired", "rest"], category: "smileys" },
    { emoji: "😡", name: "Pouting Face", keywords: ["angry", "mad", "upset"], category: "smileys" },

    // people
    { emoji: "🙌", name: "Raising Hands", keywords: ["celebrate", "yay", "hands"], category: "people" },
    { emoji: "👏", name: "Clapping Hands", keywords: ["clap", "praise", "applause"], category: "people" },
    { emoji: "👍", name: "Thumbs Up", keywords: ["ok", "good", "yes"], category: "people" },
    { emoji: "👎", name: "Thumbs Down", keywords: ["bad", "no", "dislike"], category: "people" },
    { emoji: "🙏", name: "Folded Hands", keywords: ["thanks", "pray", "namaste"], category: "people" },
    { emoji: "👋", name: "Waving Hand", keywords: ["hello", "bye", "wave"], category: "people" },
    { emoji: "💪", name: "Flexed Biceps", keywords: ["strong", "gym", "power"], category: "people" },
    { emoji: "🧠", name: "Brain", keywords: ["mind", "think", "smart"], category: "people" },
    { emoji: "👨‍💻", name: "Man Technologist", keywords: ["developer", "coder", "tech"], category: "people" },
    { emoji: "🧑‍🎨", name: "Artist", keywords: ["creative", "design", "art"], category: "people" },

    // animals
    { emoji: "🐶", name: "Dog Face", keywords: ["pet", "dog", "cute"], category: "animals" },
    { emoji: "🐱", name: "Cat Face", keywords: ["pet", "cat", "cute"], category: "animals" },
    { emoji: "🐼", name: "Panda", keywords: ["bear", "cute", "animal"], category: "animals" },
    { emoji: "🦋", name: "Butterfly", keywords: ["nature", "spring", "beautiful"], category: "animals" },
    { emoji: "🌸", name: "Cherry Blossom", keywords: ["flower", "pink", "nature"], category: "animals" },
    { emoji: "🌈", name: "Rainbow", keywords: ["color", "sky", "nature"], category: "animals" },
    { emoji: "🌞", name: "Sun With Face", keywords: ["sun", "weather", "day"], category: "animals" },
    { emoji: "🌧️", name: "Cloud With Rain", keywords: ["rain", "weather", "cloud"], category: "animals" },
    { emoji: "🍀", name: "Four Leaf Clover", keywords: ["luck", "green", "nature"], category: "animals" },
    { emoji: "🌴", name: "Palm Tree", keywords: ["tree", "vacation", "nature"], category: "animals" },

    // food
    { emoji: "🍕", name: "Pizza", keywords: ["food", "italian", "slice"], category: "food" },
    { emoji: "🍔", name: "Burger", keywords: ["food", "fast food", "meal"], category: "food" },
    { emoji: "🍟", name: "Fries", keywords: ["food", "snack", "fast food"], category: "food" },
    { emoji: "🌮", name: "Taco", keywords: ["food", "meal", "mexican"], category: "food" },
    { emoji: "🍉", name: "Watermelon", keywords: ["fruit", "summer", "fresh"], category: "food" },
    { emoji: "🍎", name: "Red Apple", keywords: ["fruit", "healthy", "apple"], category: "food" },
    { emoji: "🍩", name: "Doughnut", keywords: ["dessert", "sweet", "snack"], category: "food" },
    { emoji: "🎂", name: "Birthday Cake", keywords: ["cake", "birthday", "sweet"], category: "food" },
    { emoji: "☕", name: "Hot Beverage", keywords: ["coffee", "tea", "drink"], category: "food" },
    { emoji: "🍹", name: "Tropical Drink", keywords: ["drink", "summer", "party"], category: "food" },

    // travel
    { emoji: "✈️", name: "Airplane", keywords: ["travel", "flight", "trip"], category: "travel" },
    { emoji: "🚗", name: "Car", keywords: ["vehicle", "road", "drive"], category: "travel" },
    { emoji: "🚆", name: "Train", keywords: ["travel", "rail", "transport"], category: "travel" },
    { emoji: "🗺️", name: "World Map", keywords: ["map", "travel", "location"], category: "travel" },
    { emoji: "🏝️", name: "Desert Island", keywords: ["beach", "vacation", "island"], category: "travel" },
    { emoji: "🏙️", name: "Cityscape", keywords: ["city", "buildings", "urban"], category: "travel" },
    { emoji: "🏠", name: "House", keywords: ["home", "building", "place"], category: "travel" },
    { emoji: "🏛️", name: "Classical Building", keywords: ["landmark", "history", "place"], category: "travel" },
    { emoji: "🧳", name: "Luggage", keywords: ["bag", "trip", "travel"], category: "travel" },
    { emoji: "⛱️", name: "Umbrella on Ground", keywords: ["beach", "holiday", "sun"], category: "travel" },

    // objects
    { emoji: "💡", name: "Light Bulb", keywords: ["idea", "thinking", "bright"], category: "objects" },
    { emoji: "📚", name: "Books", keywords: ["study", "read", "library"], category: "objects" },
    { emoji: "🖥️", name: "Desktop Computer", keywords: ["pc", "screen", "work"], category: "objects" },
    { emoji: "📱", name: "Mobile Phone", keywords: ["phone", "device", "app"], category: "objects" },
    { emoji: "⌚", name: "Watch", keywords: ["time", "wearable", "clock"], category: "objects" },
    { emoji: "🎁", name: "Gift", keywords: ["present", "gift", "box"], category: "objects" },
    { emoji: "🧰", name: "Toolbox", keywords: ["tools", "repair", "kit"], category: "objects" },
    { emoji: "🔑", name: "Key", keywords: ["lock", "access", "security"], category: "objects" },
    { emoji: "🪄", name: "Magic Wand", keywords: ["magic", "creative", "spark"], category: "objects" },
    { emoji: "📌", name: "Pushpin", keywords: ["pin", "note", "marker"], category: "objects" },

    // symbols
    { emoji: "❤️", name: "Red Heart", keywords: ["love", "heart", "like"], category: "symbols" },
    { emoji: "💯", name: "Hundred Points", keywords: ["perfect", "score", "keep it"], category: "symbols" },
    { emoji: "✅", name: "Check Mark", keywords: ["done", "success", "correct"], category: "symbols" },
    { emoji: "❌", name: "Cross Mark", keywords: ["wrong", "stop", "error"], category: "symbols" },
    { emoji: "⚠️", name: "Warning", keywords: ["alert", "warning", "attention"], category: "symbols" },
    { emoji: "⭐", name: "Star", keywords: ["favorite", "highlight", "top"], category: "symbols" },
    { emoji: "🔥", name: "Fire", keywords: ["hot", "trend", "awesome"], category: "symbols" },
    { emoji: "🎯", name: "Direct Hit", keywords: ["goal", "target", "focus"], category: "symbols" },
    { emoji: "➜", name: "Arrow", keywords: ["arrow", "next", "direction"], category: "symbols" },
    { emoji: "♻️", name: "Recycle", keywords: ["green", "reuse", "cycle"], category: "symbols" },

    // flags
    { emoji: "🇮🇳", name: "India Flag", keywords: ["india", "flag", "country"], category: "flags" },
    { emoji: "🇺🇸", name: "United States Flag", keywords: ["usa", "flag", "country"], category: "flags" },
    { emoji: "🇬🇧", name: "United Kingdom Flag", keywords: ["uk", "flag", "country"], category: "flags" },
    { emoji: "🇯🇵", name: "Japan Flag", keywords: ["japan", "flag", "country"], category: "flags" },
    { emoji: "🇲🇾", name: "Malaysia Flag", keywords: ["malaysia", "flag", "country"], category: "flags" },
    { emoji: "🇸🇬", name: "Singapore Flag", keywords: ["singapore", "flag", "country"], category: "flags" },
    { emoji: "🇦🇺", name: "Australia Flag", keywords: ["australia", "flag", "country"], category: "flags" },
    { emoji: "🇨🇦", name: "Canada Flag", keywords: ["canada", "flag", "country"], category: "flags" },
    { emoji: "🇫🇷", name: "France Flag", keywords: ["france", "flag", "country"], category: "flags" },
    { emoji: "🇩🇪", name: "Germany Flag", keywords: ["germany", "flag", "country"], category: "flags" },
  ];

  readonly search = signal("");
  readonly activeCategory = signal<EmojiCategoryKey>("all");
  readonly selectedEmojis = signal<string[]>([]);
  readonly favorites = signal<string[]>(["😀", "🔥", "❤️"]);
  readonly recent = signal<string[]>([]);
  readonly copyToast = signal("");

  readonly activeCategoryMeta = computed(
    () => this.categories.find((c) => c.key === this.activeCategory()) ?? this.categories[0]
  );

  readonly filteredEmojis = computed(() => {
    const q = this.search().trim().toLowerCase();
    const category = this.activeCategory();

    return this.allEmojis.filter((item) => {
      const matchCategory = category === "all" || item.category === category;
      const hay = `${item.name} ${item.keywords.join(" ")} ${item.emoji}`.toLowerCase();
      const matchSearch = !q || hay.includes(q);
      return matchCategory && matchSearch;
    });
  });

  readonly comboText = computed(() => this.selectedEmojis().join(" "));

  readonly favoriteItems = computed(() =>
    this.allEmojis.filter((e) => this.favorites().includes(e.emoji))
  );

  readonly recentItems = computed(() =>
    this.allEmojis.filter((e) => this.recent().includes(e.emoji))
  );

  setCategory(key: EmojiCategoryKey) {
    this.activeCategory.set(key);
  }

  toggleSelect(emoji: string) {
    const current = this.selectedEmojis();
    const exists = current.includes(emoji);
    const next = exists ? current.filter((e) => e !== emoji) : [...current, emoji];
    this.selectedEmojis.set(next);
    this.pushRecent(emoji);
  }

  addEmoji(emoji: string) {
    if (this.selectedEmojis().includes(emoji)) return;
    this.selectedEmojis.set([...this.selectedEmojis(), emoji]);
    this.pushRecent(emoji);
  }

  removeEmoji(emoji: string) {
    this.selectedEmojis.set(this.selectedEmojis().filter((e) => e !== emoji));
  }

  clearCombo() {
    this.selectedEmojis.set([]);
  }

  toggleFavorite(emoji: string) {
    const current = this.favorites();
    const exists = current.includes(emoji);
    this.favorites.set(exists ? current.filter((e) => e !== emoji) : [...current, emoji]);
  }

  isFavorite(emoji: string) {
    return this.favorites().includes(emoji);
  }

  isSelected(emoji: string) {
    return this.selectedEmojis().includes(emoji);
  }

  async copyText(text: string, label = "Copied") {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      this.showToast(label);
    } catch {
      this.showToast("Copy failed");
    }
  }

  copyEmoji(emoji: string) {
    this.copyText(emoji, `${emoji} copied`);
    this.pushRecent(emoji);
  }

  copyCombo() {
    this.copyText(this.comboText(), "Emoji combo copied");
  }

  sampleCombos() {
    this.selectedEmojis.set(["🔥", "🚀", "💡", "🎯"]);
    this.showToast("Sample combo loaded");
  }

  private pushRecent(emoji: string) {
    const next = [emoji, ...this.recent().filter((e) => e !== emoji)].slice(0, 12);
    this.recent.set(next);
  }

  private showToast(msg: string) {
    this.copyToast.set(msg);
    window.clearTimeout((this as any).__toastTimer);
    (this as any).__toastTimer = window.setTimeout(() => this.copyToast.set(""), 1500);
  }

  trackByCategory = (_: number, item: EmojiCategory) => item.key;
  trackByEmoji = (_: number, item: EmojiItem) => item.emoji;
  trackByEmojiChar(_: number, emoji: string) {
  return emoji;
}
}