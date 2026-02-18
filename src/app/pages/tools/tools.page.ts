// =========================================================
// FILE: src/app/pages/tools/tools.page.ts
// (FULL REPLACE) - Auto Directory from Router + Registries
// Works EVEN if you have ZERO route.data.dir tags.
// =========================================================

import { CommonModule, DOCUMENT } from "@angular/common";
import { Component, computed, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { Router, RouterLink, Route } from "@angular/router";
import { SeoService } from "../../shared/seo/seo.service";

// ✅ registries (FIXED relative paths for your structure)
import { SOCIAL_TOOLS } from "./social/social.registry";
import { CALC_CARDS } from "./calculators/calc-catalog";

// ------------------- TYPES -------------------
type ToolCategory =
  | "Popular"
  | "PDF"
  | "Dev Tools"
  | "Data Formatters"
  | "QR"
  | "Image"
  | "Security"
  | "Text"
  | "Converters"
  | "Other";

type ToolAccent = "blue" | "purple" | "green" | "pink" | "orange" | "cyan";

type SubTool = {
  id: string;
  title: string;
  desc: string;
  path: string;
  keywords?: string[];
};

type ToolItem = {
  id: string;
  title: string;
  desc: string;
  path: string;
  category: ToolCategory;
  keywords: string[];
  accent?: ToolAccent;
  children?: SubTool[];
};

type SearchRow = {
  key: string;
  kind: "module" | "subtool";
  category: ToolCategory;
  moduleId: string;
  moduleTitle: string;
  modulePath: string;
  accent?: ToolAccent;
  title: string;
  desc: string;
  path: string;
  keywords: string[];
  score: number;
};

type FlatRoute = {
  path: string;          // full absolute path like "/tools/qr"
  title?: string;        // from route.title if present
  raw: Route;
};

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
  private router = inject(Router);

  q = signal<string>("");
  cat = signal<ToolCategory | "All">("All");

  categories: Array<ToolCategory | "All"> = [
    "All",
    "Popular",
    "PDF",
    "Dev Tools",
    "Data Formatters",
    "QR",
    "Image",
    "Security",
    "Text",
    "Converters",
    "Other",
  ];

  // =========================================================
  // ✅ AUTO DIRECTORY (NO ROUTE TAGS NEEDED)
  // =========================================================

  private flatRoutes = computed<FlatRoute[]>(() => this.flattenRoutes(this.router.config));

  // expand dynamic subtools from registries (Social + Calculators)
  private dynamicSubtools = computed(() => {
    const social: SubTool[] = (SOCIAL_TOOLS ?? []).map((t: any) => ({
      id: String(t.slug || ""),
      title: String(t.title || "Social Tool"),
      desc: String(t.shortDesc || t.desc || ""),
      path: `/tools/social/${String(t.slug || "").trim()}`,
      keywords: Array.isArray(t.keywords) ? t.keywords : [],
    }));

    const calcs: SubTool[] = (CALC_CARDS ?? []).map((c: any) => {
      const cat = String(c.category || "").toLowerCase();
      const seg = cat === "work" ? "work" : cat === "shopping" ? "shopping" : "finance";
      return {
        id: String(c.slug || ""),
        title: String(c.title || "Calculator"),
        desc: String(c.desc || ""),
        path: `/tools/calculators/${seg}/${String(c.slug || "").trim()}`,
        keywords: Array.isArray(c.keywords) ? c.keywords : [],
      };
    });

    return {
      socialParent: "/tools/social",
      calcParent: "/tools/calculators",
      social,
      calcs,
    };
  });

  // ✅ Build modules + children from router (auto)
  tools = computed<ToolItem[]>(() => {
    const fr = this.flatRoutes();
    const dyn = this.dynamicSubtools();

    // 1) filter only tool routes (ignore About/Contact/Terms/etc)
    const toolRoutes = fr
      .map((x) => x.path)
      .filter((p) => this.isToolPath(p))
      .filter((p) => !p.includes("/:")) // ignore param routes here
      .filter((p) => p !== "/");        // ignore root

    // 2) known hub modules (what you want as main modules)
    const hubs = new Set<string>([
      "/tools/file-conversion",
      "/tools/file-conversion/pdf",
      "/tools/image-tools",
      "/tools/qr",
      "/tools/social",
      "/tools/calculators",
      "/dev-tools",
      "/dev-tools/data-formatters",
      "/dev-tools/code-beautifiers",
      "/dev-tools/db-query",
      "/dev-tools/sitemap-generator",
      "/tools/hash-generator",
      "/tools/dev-tools/favicon",
      "/tools/dev-tools/logo-maker",
      "/tools/dev-tools/color-lab",
    ]);

    // also include any tool route that is exactly one level under /tools as module
    // eg "/tools/file-comparator" (your app has this)
    for (const p of toolRoutes) {
      if (p.startsWith("/tools/")) {
        const parts = p.split("/").filter(Boolean);
        if (parts.length === 2) hubs.add(p); // "/tools/<something>"
      }
    }

    // 3) create module map
    const modMap = new Map<string, ToolItem>();

    const ensureModule = (modulePath: string) => {
      if (modMap.has(modulePath)) return modMap.get(modulePath)!;

      const title = this.inferTitle(modulePath);
      const category = this.inferCategory(modulePath);
      const accent = this.inferAccent(category);

      const mod: ToolItem = {
        id: this.slugId(modulePath),
        title,
        desc: this.inferDesc(modulePath, title),
        path: modulePath,
        category,
        keywords: this.inferKeywords(modulePath, title),
        accent,
        children: [],
      };
      modMap.set(modulePath, mod);
      return mod;
    };

    // build modules from hubs that actually exist in routes OR are dynamic parents
    const hubCandidates = Array.from(hubs);
    for (const hub of hubCandidates) {
      const existsInRoutes = toolRoutes.includes(hub);
      const isDynamicParent = hub === dyn.socialParent || hub === dyn.calcParent;
      if (existsInRoutes || isDynamicParent) ensureModule(hub);
    }

    // 4) attach children: any route that starts with a module and is deeper
    const modules = Array.from(modMap.values());

    const bestParentFor = (path: string): ToolItem | null => {
      // choose the longest matching module path (most specific)
      let best: ToolItem | null = null;
      for (const m of modules) {
        if (path === m.path) continue;
        if (path.startsWith(m.path + "/")) {
          if (!best || m.path.length > best.path.length) best = m;
        }
      }
      return best;
    };

    for (const p of toolRoutes) {
      const parent = bestParentFor(p);
      if (!parent) continue;

      // child title/desc inferred from path
      const cTitle = this.inferTitle(p);
      parent.children!.push({
        id: this.slugId(p),
        title: cTitle,
        desc: this.inferDesc(p, cTitle),
        path: p,
        keywords: this.inferKeywords(p, cTitle),
      });
    }

    // 5) attach dynamic registries
    const attachPack = (parentPath: string, items: SubTool[]) => {
      const parent = ensureModule(parentPath);
      for (const it of items) {
        if (!it?.path) continue;
        if (!parent.children!.some((x) => x.path === it.path)) parent.children!.push(it);
      }
    };

    attachPack(dyn.socialParent, dyn.social);
    attachPack(dyn.calcParent, dyn.calcs);

    // 6) clean + sort
    const finalModules = Array.from(modMap.values());

    for (const m of finalModules) {
      // remove “module-looking” duplicates: if a child equals another module path, keep as module only
      const modulePaths = new Set(finalModules.map((x) => x.path));
      m.children = (m.children ?? [])
        .filter((c) => !modulePaths.has(c.path))
        .sort((a, b) => a.title.localeCompare(b.title));

      if (!m.children.length) delete m.children;
    }

    finalModules.sort((a, b) => a.category.localeCompare(b.category) || a.title.localeCompare(b.title));
    return finalModules;
  });

  // =========================================================
  // SEARCH + FILTERS
  // =========================================================

  isSearching = computed(() => this.q().trim().length > 0);
// ✅ Pages (non-tool routes) for "All Pages" section
pages = computed(() => {
  const fr = this.flatRoutes();

  // include marketing/content pages and blog, but exclude tool & dev-tool routes
  const pages = fr
    .map(x => x.path)
    .filter(p => p && p !== "/")
    .filter(p => !p.startsWith("/tools") && !p.startsWith("/dev-tools"))
    .filter(p => !p.includes("/:")) // avoid parameter pages like /blog/:slug
    .filter(p => p !== "/**");

  const uniq = Array.from(new Set(pages));

  return uniq
    .map(p => {
      const title = this.inferTitle(p);
      return {
        id: this.slugId(p),
        title,
        desc: this.inferDesc(p, title),
        path: p,
        category: "Page" as any,
        keywords: this.inferKeywords(p, title),
        accent: this.inferPageAccent(p),
      };
    })
    .sort((a, b) => a.title.localeCompare(b.title));
});

private inferPageAccent(path: string): ToolAccent {
  const p = path.toLowerCase();
  if (p.includes("pricing")) return "purple";
  if (p.includes("privacy")) return "blue";
  if (p.includes("terms")) return "orange";
  if (p.includes("about")) return "cyan";
  if (p.includes("contact")) return "green";
  if (p.includes("blog")) return "pink";
  return "blue";
}

// ✅ simple emoji glyph based on path (keeps UI “icon tile” like home)
glyphFromPath(path: string): string {
  const p = (path || "").toLowerCase();
  if (p.includes("/pdf")) return "📄";
  if (p.includes("/qr")) return "🔳";
  if (p.includes("image")) return "🖼️";
  if (p.includes("hash") || p.includes("security")) return "🔐";
  if (p.includes("calculator")) return "🧮";
  if (p.includes("social")) return "✨";
  if (p.includes("dev-tools") || p.includes("code")) return "🧩";
  if (p.includes("sitemap")) return "🗺️";
  if (p.includes("blog")) return "📝";
  if (p.includes("pricing")) return "💎";
  if (p.includes("privacy")) return "🛡️";
  if (p.includes("terms")) return "📌";
  if (p.includes("contact")) return "📩";
  if (p.includes("about") || p.includes("learn")) return "📘";
  return "🧰";
}

  private searchIndex = computed((): SearchRow[] => {
    const rows: SearchRow[] = [];
    const tools = this.tools();

    for (const t of tools) {
      rows.push({
        key: `m:${t.id}`,
        kind: "module",
        category: t.category,
        moduleId: t.id,
        moduleTitle: t.title,
        modulePath: t.path,
        accent: t.accent,
        title: t.title,
        desc: t.desc,
        path: t.path,
        keywords: t.keywords ?? [],
        score: 0,
      });

      if (t.children?.length) {
        for (const c of t.children) {
          rows.push({
            key: `s:${t.id}:${c.id}`,
            kind: "subtool",
            category: t.category,
            moduleId: t.id,
            moduleTitle: t.title,
            modulePath: t.path,
            accent: t.accent,
            title: c.title,
            desc: c.desc,
            path: c.path,
            keywords: c.keywords ?? [],
            score: 0,
          });
        }
      }
    }

    return rows;
  });

  filteredModules = computed(() => {
    const cat = this.cat();
    const tools = this.tools();

    if (cat === "Popular") return this.popular();
    return tools.filter((t) => (cat === "All" ? true : t.category === cat));
  });

  searchResults = computed(() => {
    const qRaw = this.q().trim().toLowerCase();
    const cat = this.cat();
    if (!qRaw) return [];

    const tokens = qRaw.split(/\s+/g).filter(Boolean);

    return this.searchIndex()
      .filter((r) => (cat === "All" || cat === "Popular" ? true : r.category === cat))
      .map((r) => ({ ...r, score: this.scoreRow(r, tokens) }))
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title))
      .slice(0, 40);
  });

  // Popular (simple heuristic)
  popular = computed(() => {
    const tools = this.tools();
    const prefer = new Set([
      "/tools/file-conversion/pdf",
      "/tools/qr",
      "/tools/hash-generator",
      "/dev-tools/data-formatters",
      "/dev-tools/code-beautifiers",
      "/dev-tools/db-query",
      "/tools/image-tools",
      "/tools/calculators",
      "/tools/social",
    ]);

    const top = tools.filter((t) => prefer.has(t.path));
    return top.length ? top : tools.slice(0, 10);
  });

  constructor() {
    this.setupSeo();
  }

  clear() {
    this.q.set("");
    this.cat.set("All");
  }

  trackById = (_: number, item: { id?: string; key?: string }) => item.key ?? item.id ?? _;
  trackByCategory = (_: number, c: ToolCategory | "All") => c;

  private scoreRow(r: SearchRow, tokens: string[]): number {
    const title = r.title.toLowerCase();
    const desc = r.desc.toLowerCase();
    const mod = r.moduleTitle.toLowerCase();
    const kw = (r.keywords ?? []).join(" ").toLowerCase();

    let s = 0;
    for (const tok of tokens) {
      if (title.includes(tok)) s += title.startsWith(tok) ? 60 : 40;
      else if (mod.includes(tok)) s += 25;
      else if (kw.includes(tok)) s += 18;
      else if (desc.includes(tok)) s += 10;
      else return 0;
    }
    if (r.kind === "subtool") s += 8;
    return s;
  }

  // =========================================================
  // ROUTE FLATTENER (supports children)
  // =========================================================

  private flattenRoutes(routes: Route[], base = ""): FlatRoute[] {
    const out: FlatRoute[] = [];

    for (const r of routes) {
      if (r.redirectTo) continue;

      const seg = String(r.path ?? "").trim();
      if (seg === "**") continue;

      const full = this.joinPath(base, seg);

      // read title if it is a string (Route.title can also be resolver/function)
      const title = typeof (r as any).title === "string" ? String((r as any).title) : undefined;

      // include this route itself
      if (full) out.push({ path: full, title, raw: r });

      // recurse into children
      if (r.children?.length) out.push(...this.flattenRoutes(r.children, full));
    }

    return out;
  }

  private joinPath(base: string, seg: string): string {
    const b = String(base || "").replace(/^\/+|\/+$/g, "");
    const s = String(seg || "").replace(/^\/+|\/+$/g, "");
    const combined = [b, s].filter(Boolean).join("/");
    return combined ? "/" + combined : "";
  }

  private slugId(path: string): string {
    return String(path || "")
      .replace(/[^\w]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase() || "item";
  }

  // =========================================================
  // FILTER: What counts as a "tool" route
  // =========================================================

  private isToolPath(p: string): boolean {
    const path = String(p || "");

    // include tools + dev-tools
    const isTool =
      path === "/tools" ||
      path.startsWith("/tools/") ||
      path.startsWith("/dev-tools/") ||
      path === "/dev-tools";

    if (!isTool) return false;

    // exclude trust/marketing pages under /tools if any
    const exclude = new Set([
      "/tools", // tools directory itself should not appear inside listing
      "/tools/qr-code", // legacy redirect target; you already redirect
    ]);

    if (exclude.has(path)) return false;

    return true;
  }

  // =========================================================
  // INFERENCE: category / title / desc / keywords / accent
  // =========================================================

  private inferCategory(path: string): ToolCategory {
    const p = path.toLowerCase();

    if (p.includes("/file-conversion/pdf")) return "PDF";
    if (p.includes("/tools/qr")) return "QR";
    if (p.includes("/image-tools")) return "Image";
    if (p.includes("/hash")) return "Security";
    if (p.startsWith("/dev-tools") || p.includes("/tools/dev-tools")) return "Dev Tools";
    if (p.includes("/data-formatters")) return "Data Formatters";
    if (p.includes("/file-conversion")) return "Converters";
    if (p.includes("/calculators")) return "Other";
    if (p.includes("/social")) return "Other";

    return "Other";
  }

  private inferAccent(cat: ToolCategory): ToolAccent {
    switch (cat) {
      case "PDF": return "orange";
      case "QR": return "cyan";
      case "Image": return "purple";
      case "Security": return "blue";
      case "Data Formatters": return "green";
      case "Dev Tools": return "pink";
      case "Converters": return "orange";
      default: return "purple";
    }
  }

  private inferTitle(path: string): string {
    // make a human title from last segment
    const seg = String(path || "").split("/").filter(Boolean).pop() || "Tool";
    const pretty = seg
      .replace(/[-_]+/g, " ")
      .replace(/\bpdf\b/gi, "PDF")
      .replace(/\bqr\b/gi, "QR")
      .replace(/\bdb\b/gi, "DB")
      .replace(/\bjson\b/gi, "JSON")
      .replace(/\bxml\b/gi, "XML")
      .replace(/\byaml\b/gi, "YAML")
      .replace(/\bcsv\b/gi, "CSV")
      .replace(/\bini\b/gi, "INI");

    // special known hubs
    if (path === "/tools/file-conversion/pdf") return "PDF Tools";
    if (path === "/tools/file-conversion") return "File Conversion";
    if (path === "/tools/image-tools") return "Image Tools";
    if (path === "/tools/qr") return "QR Code Generator";
    if (path === "/tools/social") return "Social Media Tools";
    if (path === "/tools/calculators") return "Calculators";
    if (path === "/dev-tools") return "Dev Tools";

    return pretty.replace(/\b\w/g, (m) => m.toUpperCase());
  }

  private inferDesc(path: string, title: string): string {
    const p = path.toLowerCase();

    if (p.includes("/file-conversion/pdf/merge")) return "Combine multiple PDFs into one file — runs locally.";
    if (p.includes("/file-conversion/pdf/split")) return "Split a PDF into separate files by pages — runs locally.";
    if (p.includes("/file-conversion/pdf/rotate")) return "Rotate PDF pages and export — runs locally.";
    if (p.includes("/file-conversion/pdf/protect")) return "Add password protection to a PDF — runs locally.";
    if (p.includes("/file-conversion/pdf/unlock")) return "Remove PDF restrictions (when allowed) — runs locally.";
    if (p.includes("/tools/hash-generator")) return "Generate MD5/SHA hashes and HMAC in your browser.";
    if (p.includes("/tools/qr")) return "Generate QR codes locally and download PNG/SVG.";
    if (p.includes("/image-tools")) return "Fast image utilities (compress, resize, crop, convert) — runs locally.";
    if (p.includes("/dev-tools/sitemap-generator")) return "Generate sitemap.xml + robots.txt locally for SEO.";

    // generic fallback
    return `${title} — runs locally in your browser (privacy-first).`;
  }

  private inferKeywords(path: string, title: string): string[] {
    const base = title.toLowerCase().split(/\s+/g).filter(Boolean);
    const p = path.toLowerCase();

    const extra: string[] = [];
    if (p.includes("/pdf")) extra.push("pdf");
    if (p.includes("/qr")) extra.push("qr", "qrcode");
    if (p.includes("json")) extra.push("json");
    if (p.includes("xml")) extra.push("xml");
    if (p.includes("yaml")) extra.push("yaml");
    if (p.includes("csv")) extra.push("csv");
    if (p.includes("ini")) extra.push("ini");
    if (p.includes("hash")) extra.push("sha256", "md5", "checksum");
    if (p.includes("image")) extra.push("image", "compress", "resize");

    return Array.from(new Set([...base, ...extra]));
  }

  // =========================================================
  // SEO
  // =========================================================

  private setupSeo() {
    const title = "All SmartUtilities Tools | Fast, Privacy-First Tools in Your Browser";
    const description =
      "Browse SmartUtilities tools: PDF utilities, QR generator, hash generator, formatters, code tools, calculators, social tools and more — runs locally in your browser.";

    if (this.seo) {
      this.seo.setTitle?.(title);
      this.seo.setDescription?.(description);
      this.seo.setCanonical?.(this.safeCanonicalUrl());
    } else {
      this.doc.title = title;
    }
  }

  private safeCanonicalUrl(): string {
    try {
      return this.doc?.location?.href ?? "https://example.com/tools";
    } catch {
      return "https://example.com/tools";
    }
  }
}
