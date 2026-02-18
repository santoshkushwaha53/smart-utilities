// =========================================================
// FILE: src/app/shared/header/header.ts   (adjust path if needed)
// (FULL REPLACE) - Mobile Tools Drawer with Expandable Subtools
// + Pages group (Home/Blog/About/Contact)
// =========================================================

import {
  Component,
  HostBinding,
  HostListener,
  computed,
  inject,
  signal,
} from "@angular/core";
import { CommonModule, DOCUMENT } from "@angular/common";
import { Router, RouterLink, RouterLinkActive } from "@angular/router";
import { ThemeService } from "../../core/theme.service";

// ✅ tool registries (adjust paths to your project)
import { SOCIAL_TOOLS } from "../../pages/tools/social/social.registry";
import { CALC_CARDS } from "../../pages/tools/calculators/calc-catalog";

type Accent = "purple" | "blue" | "pink" | "orange" | "cyan" | "green";

type SubTool = {
  id: string;
  title: string;
  desc?: string;
  path: string;
  accent?: Accent;
};

type ToolGroup = {
  id: string;
  title: string;
  icon: string;
  accent: Accent;
  items: SubTool[];
};

@Component({
  standalone: true,
  selector: "app-header",
  imports: [CommonModule, RouterLink, RouterLinkActive],
  templateUrl: "./header.html",
  styleUrl: "./header.scss",
})
export class HeaderComponent {
  theme = inject(ThemeService);
  theme$ = this.theme.theme$;

  private router = inject(Router);
  private doc = inject(DOCUMENT);

  menuOpen = false;

  @HostBinding("class.menu-open")
  get hostMenuOpen() {
    return this.menuOpen;
  }

  // ✅ expanded module ids in drawer
  // Add "pages" so it opens by default (nice UX)
  expanded = signal<Record<string, boolean>>({
    pages: true,
    security: true, // keep your existing default
  });

  // ---------------------------------------------------------
  // ✅ Build tool groups for the drawer
  // ---------------------------------------------------------

  // 1) Dynamic items from registries
  private regTools = computed(() => {
    const social: SubTool[] = (SOCIAL_TOOLS ?? []).map((t: any) => ({
      id: String(t.slug || ""),
      title: String(t.title || "Social Tool"),
      desc: String(t.shortDesc || t.desc || ""),
      path: `/tools/social/${String(t.slug || "").trim()}`,
      accent: "cyan",
    }));

    const calcs: SubTool[] = (CALC_CARDS ?? []).map((c: any) => {
      const cat = String(c.category || "").toLowerCase();
      const seg =
        cat === "work" ? "work" : cat === "shopping" ? "shopping" : "finance";
      return {
        id: String(c.slug || ""),
        title: String(c.title || "Calculator"),
        desc: String(c.desc || ""),
        path: `/tools/calculators/${seg}/${String(c.slug || "").trim()}`,
        accent: "green",
      };
    });

    return { social, calcs };
  });

  // ✅ Pages group (static)
  private pageGroup = computed<ToolGroup>(() => ({
    id: "pages",
    title: "Pages",
    icon: "📌",
    accent: "purple",
    items: [
      { id: "home", title: "Home", path: "/", accent: "purple" },
      { id: "blog", title: "Blog", path: "/blog", accent: "cyan" }, // ✅ NEW
      { id: "about", title: "About", path: "/about", accent: "blue" },
      { id: "contact", title: "Contact", path: "/contact", accent: "orange" },
    ],
  }));

  // 2) Minimal "main tools" (your current drawer links)
  private staticGroups = computed<ToolGroup[]>(() => {
    return [
      {
        id: "security",
        title: "Hashing & Security",
        icon: "🔒",
        accent: "purple",
        items: [
          {
            id: "hash",
            title: "Hash Generator",
            path: "/tools/hash-generator",
            accent: "purple",
          },
        ],
      },
      {
        id: "image",
        title: "Image Tools",
        icon: "🖼️",
        accent: "pink",
        items: [
          { id: "img-editor", title: "Image Editor", path: "/tools/image-editor", accent: "pink" },
          { id: "img-conv", title: "Image Converter", path: "/tools/image-converter", accent: "blue" },
          { id: "img-comp", title: "Image Compressor", path: "/tools/image-compressor", accent: "cyan" },
        ],
      },
      {
        id: "convert",
        title: "File Conversion",
        icon: "🔁",
        accent: "orange",
        items: [
          { id: "img2pdf", title: "Image to PDF", path: "/tools/image-to-pdf", accent: "orange" },
          { id: "pdf-tools", title: "PDF Tools", path: "/tools/file-conversion/pdf", accent: "purple" },
          { id: "office", title: "Office Converter", path: "/tools/office-converter", accent: "green" },
        ],
      },
      {
        id: "dev",
        title: "Developer Tools",
        icon: "🧰",
        accent: "green",
        items: [
          { id: "dev-home", title: "Dev Tools Home", path: "/dev-tools", accent: "green" },
          { id: "formatters", title: "Data Formatters", path: "/dev-tools/data-formatters", accent: "green" },
          { id: "beautify", title: "Code Beautifiers", path: "/dev-tools/code-beautifiers", accent: "pink" },
          { id: "dbq", title: "DB Query Utilities", path: "/dev-tools/db-query", accent: "orange" },
          { id: "sitemap", title: "Sitemap Generator", path: "/dev-tools/sitemap-generator", accent: "cyan" },
        ],
      },
      {
        id: "calcs",
        title: "Calculators",
        icon: "🧮",
        accent: "green",
        items: [
          { id: "calcs-home", title: "All Calculators", path: "/tools/calculators", accent: "green" },
          // children will be appended from registry
        ],
      },
      {
        id: "social",
        title: "Social Tools",
        icon: "📣",
        accent: "cyan",
        items: [
          { id: "social-home", title: "Social Tools Home", path: "/tools/social", accent: "cyan" },
          // children will be appended from registry
        ],
      },
    ];
  });

  // 3) Merge registries into groups + prepend Pages group
  toolGroups = computed<ToolGroup[]>(() => {
    const groups = this.staticGroups().map((g) => ({ ...g, items: [...g.items] }));
    const reg = this.regTools();

    const gSocial = groups.find((g) => g.id === "social");
    if (gSocial) {
      for (const it of reg.social) {
        if (!gSocial.items.some((x) => x.path === it.path)) gSocial.items.push(it);
      }
    }

    const gCalcs = groups.find((g) => g.id === "calcs");
    if (gCalcs) {
      // cap to keep drawer fast
      const list = reg.calcs.slice(0, 30);
      for (const it of list) {
        if (!gCalcs.items.some((x) => x.path === it.path)) gCalcs.items.push(it);
      }
    }

    // sort subtools (keep first item in each group as “home”)
    for (const g of groups) {
      const head = g.items.slice(0, 1);
      const rest = g.items.slice(1).sort((a, b) => a.title.localeCompare(b.title));
      g.items = [...head, ...rest];
    }

    // ✅ Pages group always at top
    return [this.pageGroup(), ...groups];
  });

  // ---------------------------------------------------------
  // Drawer controls
  // ---------------------------------------------------------
  openMenu() {
    this.menuOpen = true;
  }

  closeMenu() {
    this.menuOpen = false;
  }

  toggleGroup(id: string) {
    const cur = this.expanded();
    this.expanded.set({ ...cur, [id]: !cur[id] });
  }

  isExpanded(id: string) {
    return !!this.expanded()[id];
  }

  // Close drawer on nav
  goClose() {
    this.closeMenu();
  }

  // Esc key closes
  @HostListener("window:keydown", ["$event"])
  onKeydown(e: any) {
    if (e?.key === "Escape" && this.menuOpen) this.closeMenu();
  }

  // ✅ update these from your build pipeline later (package.json / env / vercel git sha)
  appVersion = "v1.0.0";
  lastUpdated = "2026-02-14";

  refreshApp = async () => {
    try {
      // 1) Clear local storage
      try { localStorage.clear(); } catch {}
      try { sessionStorage.clear(); } catch {}

      // 2) Clear Cache Storage (PWA caches)
      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }

      // 3) Clear IndexedDB databases (best-effort)
      const anyIDB: any = indexedDB as any;
      if (anyIDB?.databases) {
        const dbs = await anyIDB.databases();
        await Promise.all(
          (dbs ?? [])
            .filter((d: any) => d?.name)
            .map(
              (d: any) =>
                new Promise<void>((res) => {
                  const req = indexedDB.deleteDatabase(d.name);
                  req.onsuccess = () => res();
                  req.onerror = () => res();
                  req.onblocked = () => res();
                })
            )
        );
      }

      // 4) Reload hard
      this.doc.defaultView?.location?.reload();
    } catch {
      this.doc.defaultView?.location?.reload();
    }
  };
}
