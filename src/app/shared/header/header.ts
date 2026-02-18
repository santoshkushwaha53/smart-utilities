// =========================================================
// FILE: src/app/shared/header/header.ts
// (FULL REPLACE) — fixes "theme used before initialization"
// =========================================================

import { CommonModule, DOCUMENT } from "@angular/common";
import { Component, OnDestroy, OnInit, computed, inject, signal } from "@angular/core";
import { Router, RouterLink, RouterLinkActive, NavigationEnd } from "@angular/router";
import { filter, Subscription } from "rxjs";

// ✅ adjust path to your real theme service
import { ThemeService } from "../../core/theme.service";

type ToolAccent = "purple" | "blue" | "cyan" | "green" | "orange" | "pink";

type DrawerItem = {
  title: string;
  path: string;
  accent?: ToolAccent;
};

type DrawerGroup = {
  id: string;
  title: string;
  icon: string;
  accent?: ToolAccent;
  items: DrawerItem[];
};

@Component({
  selector: "app-header",
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive],
  templateUrl: "./header.html",
  styleUrls: ["./header.scss"],
})
export class HeaderComponent implements OnInit, OnDestroy {
  private sub?: Subscription;

  // ✅ Angular inject() so it’s available immediately (fixes TS2729)
  theme = inject(ThemeService);
  theme$ = this.theme.theme$;

  private router = inject(Router);
  private doc = inject(DOCUMENT);

  // ✅ used by your template
  menuOpen = false;

  // ✅ used by template
  appVersion = "1.0.0";
  lastUpdated = "2026-02-18";

  // ✅ expand/collapse state for groups
  private expanded = signal<Record<string, boolean>>({
    pages: true, // Pages group open by default
  });

  // ✅ Exclude these from tool groups to avoid duplicates (since you show them in Pages section)
  private readonly PAGE_PATHS = new Set<string>(["/", "/blog", "/about", "/contact"]);

  // ✅ (Optional) add any other paths you never want in the drawer tool groups
  private readonly EXCLUDE_TOOL_PATHS = new Set<string>([
    // tools directory itself (optional)
    "/tools",
  ]);

  ngOnInit(): void {
    // Close drawer on navigation (prevents weird state + scroll lock issues)
    this.sub = this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe(() => {
        if (this.menuOpen) this.closeMenu();
      });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
    this.unlockBodyScroll();
  }

  // =========================================================
  // Drawer open/close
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

  // prevent iOS background scroll when drawer open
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

  // =========================================================
  // Expand/collapse groups (used by template)
  // =========================================================

  toggleGroup(id: string): void {
    const curr = this.expanded();
    this.expanded.set({ ...curr, [id]: !curr[id] });
  }

  isExpanded(id: string): boolean {
    return !!this.expanded()[id];
  }

  // =========================================================
  // Tool groups for drawer (NO duplicates + NO Pages links)
  // =========================================================

  toolGroups = computed<DrawerGroup[]>(() => {
    const groups = this.buildToolGroups();

    // 1) normalize + exclude page links + exclude any other unwanted paths
    const cleaned = (groups || [])
      .map((g) => {
        const rawItems = Array.isArray(g.items) ? g.items : [];

        const filtered = rawItems.filter((it) => {
          const p = this.normPath(it?.path);
          if (!p) return false;
          if (this.PAGE_PATHS.has(p)) return false; // ✅ avoid duplicates vs Pages section
          if (this.EXCLUDE_TOOL_PATHS.has(p)) return false;
          return true;
        });

        // 2) unique by path
        const uniq = this.uniqueByPath(filtered);

        // 3) sort
        const sorted = this.sortByTitle(uniq);

        return { ...g, items: sorted };
      })
      // 4) remove empty groups
      .filter((g) => Array.isArray(g.items) && g.items.length > 0);

    return cleaned;
  });

  private buildToolGroups(): DrawerGroup[] {
    // ✅ If you have a central registry like TOOL_INDEX, map it here.
    // Fallback (safe) list so the menu never crashes if registry isn't wired.
    const items: Array<{ title: string; path: string; category: string; accent?: ToolAccent }> = [
      { title: "All Tools", path: "/tools", category: "Tools", accent: "purple" },

      { title: "PDF Tools", path: "/tools/pdf", category: "PDF", accent: "orange" },
      { title: "Merge PDF", path: "/tools/pdf/merge", category: "PDF", accent: "orange" },
      { title: "Split PDF", path: "/tools/pdf/split", category: "PDF", accent: "orange" },

      { title: "QR Hub", path: "/tools/qr", category: "QR", accent: "cyan" },

      { title: "Image Tools", path: "/tools/image-tools", category: "Image", accent: "purple" },
      { title: "Compress Images", path: "/tools/image-tools/image-compressor", category: "Image", accent: "purple" },

      { title: "Dev Tools", path: "/dev-tools", category: "Dev Tools", accent: "pink" },
      { title: "Data Formatters", path: "/dev-tools/data-formatters/json", category: "Dev Tools", accent: "green" },
      { title: "Code Beautifiers", path: "/dev-tools/code-beautifiers/js-formatter", category: "Dev Tools", accent: "pink" },
      { title: "DB Query Tools", path: "/dev-tools/db-query/sql-beautifier", category: "Dev Tools", accent: "pink" },

      { title: "Hash Generator", path: "/tools/hash-generator", category: "Security", accent: "blue" },

      { title: "Office Tools", path: "/tools/office-tools", category: "Office", accent: "green" },
      { title: "CSV → Excel", path: "/tools/office-tools/csv-to-excel", category: "Office", accent: "green" },
      { title: "Excel → CSV", path: "/tools/office-tools/excel-to-csv", category: "Office", accent: "green" },

      { title: "Calculators", path: "/tools/calculators", category: "Calculators", accent: "purple" },
      { title: "Social Tools", path: "/tools/social", category: "Social", accent: "cyan" },
    ];

    // Group by category
    const map = new Map<string, DrawerGroup>();

    const iconFor = (cat: string) => {
      const c = String(cat || "").toLowerCase();
      if (c.includes("pdf")) return "📄";
      if (c.includes("qr")) return "🔳";
      if (c.includes("image")) return "🖼️";
      if (c.includes("security") || c.includes("hash")) return "🛡️";
      if (c.includes("office")) return "🗂️";
      if (c.includes("calculator")) return "🧮";
      if (c.includes("social")) return "✨";
      if (c.includes("dev")) return "🧰";
      return "⭐";
    };

    for (const t of items) {
      const path = this.normPath(t.path);
      if (!path) continue;

      const cat = String(t.category || "Other");
      if (!map.has(cat)) {
        map.set(cat, {
          id: cat.toLowerCase().replace(/\s+/g, "-"),
          title: cat,
          icon: iconFor(cat),
          accent: t.accent,
          items: [],
        });
      }

      map.get(cat)!.items.push({
        title: String(t.title || "Tool"),
        path,
        accent: t.accent,
      });
    }

    // Return groups sorted
    const groups = Array.from(map.values()).map((g) => ({
      ...g,
      items: this.sortByTitle(this.uniqueByPath(g.items)),
    }));

    groups.sort((a, b) => a.title.localeCompare(b.title));
    return groups;
  }

  // =========================================================
  // Helpers
  // =========================================================

  private normPath(p: string): string {
    const x = String(p || "").split("?")[0].split("#")[0];
    if (!x) return "/";
    return x.length > 1 ? x.replace(/\/+$/g, "") : "/";
  }

  private uniqueByPath<T extends { path: string }>(items: T[]): T[] {
    const seen = new Set<string>();
    const out: T[] = [];
    for (const it of items || []) {
      const p = this.normPath(it.path);
      if (!p || seen.has(p)) continue;
      seen.add(p);
      out.push(it);
    }
    return out;
  }

  private sortByTitle<T extends { title: string }>(items: T[]): T[] {
    return [...(items || [])].sort((a, b) =>
      String(a.title || "").localeCompare(String(b.title || ""))
    );
  }

  // =========================================================
  // Drawer footer action (used by template)
  // =========================================================

  refreshApp(): void {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const w: any = window as any;
      if ("caches" in w) {
        w.caches.keys().then((keys: string[]) => keys.forEach((k) => w.caches.delete(k)));
      }
      localStorage.clear();
      sessionStorage.clear();
      location.reload();
    } catch {
      location.reload();
    }
  }
}
