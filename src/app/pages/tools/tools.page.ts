import { CommonModule, DOCUMENT, isPlatformBrowser } from "@angular/common";
import { Component, Inject, PLATFORM_ID, computed, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterLink } from "@angular/router";
import { SeoService } from "../../shared/seo/seo.service";
import {
  DirectoryNode,
  FlatDirectoryItem,
  ToolCategory,
  flattenDirectory,
  getDirectoryTree,
} from "./tools-directory.builder";

@Component({
  selector: "app-tools-directory",
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: "./tools.page.html",
  styleUrls: ["./tools.page.scss"],
})
export class ToolsDirectoryPage {
  private seo = inject(SeoService, { optional: true });
  private doc = inject(DOCUMENT);

  constructor(@Inject(PLATFORM_ID) private platformId: Object) {
    this.setDefaultView();
    this.setupSeo();
  }
displayIcon(item: Pick<FlatDirectoryItem, "icon" | "title" | "category">): string {
  const raw = `${item.icon ?? ""}`.trim();
  if (raw) return raw;

  const text = `${item.title} ${item.category}`.toLowerCase();

  if (text.includes("pdf")) return "📄";
  if (text.includes("qr")) return "🔳";
  if (text.includes("image")) return "🖼️";
  if (text.includes("security") || text.includes("hash")) return "🔒";
  if (text.includes("convert")) return "🔁";
  if (text.includes("dev")) return "🧩";
  if (text.includes("text")) return "📝";
  if (text.includes("calculator")) return "🧮";
  if (text.includes("page")) return "🧭";
  return "✨";
}

ctaLabel(item: Pick<FlatDirectoryItem, "title" | "category">): string {
  const text = `${item.title} ${item.category}`.toLowerCase();

  if (item.category === "Page" || text.includes("page")) return "Visit Page";
  if (text.includes("qr")) return "Generate QR";
  if (text.includes("pdf")) return "Open PDF";
  if (text.includes("image")) return "Open Image Tool";
  if (text.includes("convert")) return "Open Converter";
  if (text.includes("calculator")) return "Open Calculator";
  if (text.includes("security") || text.includes("hash")) return "Try Tool";

  return "Open Tool";
}
  q = signal("");
  cat = signal<ToolCategory | "All">("All");
  viewMode = signal<"card" | "list">("card");

  categories: Array<ToolCategory | "All"> = [
    "All",
    "PDF",
    "Dev Tools",
    "Data Formatters",
    "QR",
    "Image",
    "Security",
    "Text",
    "Converters",
    "Other",
    "Page",
  ];

  tree = signal<DirectoryNode[]>(getDirectoryTree());

  allItems = computed<FlatDirectoryItem[]>(() => flattenDirectory(this.tree()));

  filteredItems = computed(() => {
    const cat = this.cat();
    const items = this.allItems();
    return cat === "All" ? items : items.filter((x) => x.category === cat);
  });

  toolItems = computed(() => this.filteredItems().filter((x) => x.category !== "Page"));
  pageItems = computed(() => this.filteredItems().filter((x) => x.category === "Page"));

  popularItems = computed(() => this.allItems().filter((x) => x.popular));

  results = computed(() => {
    const q = this.q().trim().toLowerCase();
    const cat = this.cat();

    if (!q) return [];

    const tokens = q.split(/\s+/).filter(Boolean);

    return this.allItems()
      .filter((r) => (cat === "All" ? true : r.category === cat))
      .map((r) => ({
        ...r,
        score: this.score(r, tokens),
      }))
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title))
      .slice(0, 200);
  });

  isSearching = computed(() => !!this.q().trim());

  clear() {
    this.q.set("");
    this.cat.set("All");
  }

 setView(mode: "card" | "list"): void {
  this.viewMode.set(mode);

  if (isPlatformBrowser(this.platformId)) {
    try {
      localStorage.setItem("tools-view-mode", mode);
    } catch {}
  }
}

  trackById = (_: number, item: { id: string; path?: string }) => `${item.id}:${item.path ?? ""}`;
  trackByCategory = (_: number, item: ToolCategory | "All") => item;

  levelLabel(level: number): string {
    if (level === 0) return "Module";
    if (level === 1) return "Tool";
    if (level === 2) return "Sub-tool";
    return "Item";
  }

  private setDefaultView(): void {
  if (!isPlatformBrowser(this.platformId)) {
    this.viewMode.set("card");
    return;
  }

  try {
    const saved = localStorage.getItem("tools-view-mode");
    if (saved === "card" || saved === "list") {
      this.viewMode.set(saved);
      return;
    }
  } catch {}

  const isMobile = window.matchMedia("(max-width: 768px)").matches;
  this.viewMode.set(isMobile ? "list" : "card");
}

  private score(row: FlatDirectoryItem, tokens: string[]): number {
    const text = `${row.title} ${row.desc} ${row.trail.join(" ")}`.toLowerCase();

    let score = 0;
    for (const token of tokens) {
      if (!text.includes(token)) return 0;
      if (row.title.toLowerCase().includes(token)) score += 40;
      else score += 12;
    }

    if (row.level === 1) score += 4;
    if (row.level >= 2) score += 8;
    return score;
  }

  private setupSeo() {
    const title = "All Tools | SmartUtilitiesAI";
    const description =
      "Browse all SmartUtilitiesAI tools and pages in one place. PDF, QR, image, office, developer and calculator tools.";

    if (this.seo) {
      this.seo.setTitle?.(title);
      this.seo.setDescription?.(description);
      this.seo.setCanonical?.(this.doc?.location?.href ?? "");
    } else {
      this.doc.title = title;
    }
  }
}