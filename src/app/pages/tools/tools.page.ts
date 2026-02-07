import { CommonModule, DOCUMENT } from "@angular/common";
import { Component, computed, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterLink } from "@angular/router";
import { SeoService } from "../../shared/seo/seo.service";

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

  // ✅ sub-modules / sub-tools (optional)
  children?: SubTool[];
};

// A flattened row for search results (module or subtool)
type SearchRow = {
  key: string; // unique key for trackBy
  kind: "module" | "subtool";
  category: ToolCategory;
  moduleId: string;
  moduleTitle: string;
  modulePath: string;
  accent?: ToolAccent;

  title: string;
  desc: string;
  path: string;
  score: number;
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

  // ✅ Tools + sub-tools
  tools: ToolItem[] = [
    {
      id: "pdf-tools",
      title: "PDF Tools",
      desc: "Merge, split, reorder, rotate, protect, unlock — 100% client-side.",
      path: "/tools/file-conversion/pdf",
      category: "PDF",
      keywords: ["pdf", "merge", "split", "rotate", "reorder", "unlock", "protect"],
      accent: "purple",
      children: [
        { id: "pdf-merge", title: "Merge PDF", desc: "Combine multiple PDFs into one.", path: "/tools/file-conversion/pdf/merge", keywords: ["merge", "combine"] },
        { id: "pdf-split", title: "Split PDF", desc: "Split pages into separate PDFs.", path: "/tools/file-conversion/pdf/split", keywords: ["split", "pages"] },
        { id: "pdf-rotate", title: "Rotate PDF", desc: "Rotate pages and export.", path: "/tools/file-conversion/pdf/rotate", keywords: ["rotate", "pages"] },
        { id: "pdf-unlock", title: "Unlock PDF", desc: "Remove password restrictions (if allowed).", path: "/tools/file-conversion/pdf/unlock", keywords: ["unlock", "password"] },
        { id: "pdf-protect", title: "Protect PDF", desc: "Add password protection.", path: "/tools/file-conversion/pdf/protect", keywords: ["protect", "encrypt"] },
      ],
    },
    {
      id: "qr",
      title: "QR Code Generator",
      desc: "Create Wi-Fi, URL, text, email, phone QR codes. Download PNG/SVG.",
      path: "/qr",
      category: "QR",
      keywords: ["qr", "qrcode", "wifi", "url", "vcard", "png", "svg"],
      accent: "cyan",
      children: [
        { id: "qr-wifi", title: "Wi-Fi QR", desc: "Generate Wi-Fi connect QR.", path: "/qr#wifi", keywords: ["wifi", "ssid"] },
        { id: "qr-url", title: "URL QR", desc: "Generate link QR.", path: "/qr#url", keywords: ["url", "link"] },
        { id: "qr-text", title: "Text QR", desc: "Generate plain text QR.", path: "/qr#text", keywords: ["text"] },
      ],
    },
    {
      id: "hash",
      title: "Hash Generator",
      desc: "Generate hashes like MD5, SHA-256, SHA-512, bcrypt, HMAC.",
      path: "/hash-generator",
      category: "Security",
      keywords: ["hash", "md5", "sha256", "sha-256", "sha512", "bcrypt", "hmac", "checksum"],
      accent: "blue",
      children: [
        { id: "hash-md5", title: "MD5", desc: "Generate MD5 hash.", path: "/hash-generator#md5", keywords: ["md5"] },
        { id: "hash-sha256", title: "SHA-256", desc: "Generate SHA-256 hash.", path: "/hash-generator#sha256", keywords: ["sha256"] },
        { id: "hash-bcrypt", title: "bcrypt", desc: "Generate bcrypt hash.", path: "/hash-generator#bcrypt", keywords: ["bcrypt"] },
      ],
    },
    {
      id: "data-formatters",
      title: "Data Formatters",
      desc: "JSON, XML, YAML, CSV, INI formatters and converters.",
      path: "/dev-tools/data-formatters",
      category: "Data Formatters",
      keywords: ["json", "xml", "yaml", "csv", "ini", "formatter", "prettify", "beautify"],
      accent: "green",
      children: [
        { id: "fmt-json", title: "JSON Formatter", desc: "Prettify + validate JSON.", path: "/dev-tools/data-formatters#json", keywords: ["json", "prettify", "validate"] },
        { id: "fmt-xml", title: "XML Formatter", desc: "Format + minify XML.", path: "/dev-tools/data-formatters#xml", keywords: ["xml"] },
        { id: "fmt-yaml", title: "YAML Formatter", desc: "Format YAML.", path: "/dev-tools/data-formatters#yaml", keywords: ["yaml"] },
        { id: "fmt-csv", title: "CSV Viewer", desc: "View CSV as a table.", path: "/dev-tools/data-formatters#csv", keywords: ["csv"] },
        { id: "fmt-ini", title: "INI / Properties Formatter", desc: "Normalize key=value format.", path: "/dev-tools/data-formatters#ini", keywords: ["ini", "properties"] },
      ],
    },
    {
      id: "code-beautifiers",
      title: "Code Beautifiers",
      desc: "Beautify JS/TS/HTML/CSS/SQL and more — locally in browser.",
      path: "/dev-tools/data-formatters/code-beautifiers",
      category: "Dev Tools",
      keywords: ["beautify", "formatter", "javascript", "typescript", "html", "css", "sql", "code"],
      accent: "pink",
      children: [
        { id: "beaut-js", title: "JavaScript Beautifier", desc: "Format JS code.", path: "/dev-tools/data-formatters/code-beautifiers#javascript", keywords: ["js", "javascript"] },
        { id: "beaut-sql", title: "SQL Beautifier", desc: "Format SQL queries.", path: "/dev-tools/data-formatters/code-beautifiers#sql", keywords: ["sql"] },
      ],
    },
    {
      id: "db-query",
      title: "DB Query Utilities",
      desc: "SQL formatter, EXPLAIN helper, JSON → SQL converter.",
      path: "/dev-tools/db-query",
      category: "Dev Tools",
      keywords: ["sql", "query", "db", "explain", "json to sql", "formatter"],
      accent: "orange",
      children: [
        { id: "db-explain", title: "EXPLAIN Helper", desc: "Understand query plans.", path: "/dev-tools/db-query#explain", keywords: ["explain", "plan"] },
        { id: "db-json2sql", title: "JSON → SQL", desc: "Convert JSON to SQL insert.", path: "/dev-tools/db-query#json2sql", keywords: ["json", "sql", "insert"] },
      ],
    },
    {
      id: "passport-photo",
      title: "Passport Photo Tool",
      desc: "Crop, resize, background, export passport photos.",
      path: "/image-tools/passport-photo",
      category: "Image",
      keywords: ["passport", "photo", "image", "crop", "resize", "background"],
      accent: "purple",
    },
    {
      id: "file-conversion",
      title: "File Conversion",
      desc: "Convert files locally in your browser (PDF + more).",
      path: "/tools/file-conversion",
      category: "Converters",
      keywords: ["convert", "conversion", "file", "pdf"],
      accent: "blue",
    },
  ];

  // show “Top Results” once user types something
  isSearching = computed(() => this.q().trim().length > 0);

  // Flatten tools + children into one searchable list with scoring
  private searchIndex = computed((): SearchRow[] => {
    const rows: SearchRow[] = [];

    for (const t of this.tools) {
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
            score: 0,
          });
        }
      }
    }

    return rows;
  });

  // Category filter for the main “All Tools” section
  filteredModules = computed(() => {
    const cat = this.cat();
    return this.tools.filter((t) => (cat === "All" ? true : t.category === cat));
  });

  // ✅ SEARCH RESULTS (top) — includes modules + subtools
  searchResults = computed(() => {
    const qRaw = this.q().trim().toLowerCase();
    const cat = this.cat();

    if (!qRaw) return [];

    const tokens = qRaw.split(/\s+/g).filter(Boolean);

    const rows = this.searchIndex()
      .filter((r) => (cat === "All" ? true : r.category === cat))
      .map((r) => {
        const score = this.scoreRow(r, tokens);
        return { ...r, score };
      })
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title))
      .slice(0, 30); // keep top 30

    return rows;
  });

  // Popular cards (only shown when not searching)
  popular = computed(() => {
    const ids = ["pdf-tools", "qr", "hash", "data-formatters", "code-beautifiers", "db-query", "passport-photo", "file-conversion"];
    const map = new Map(this.tools.map((t) => [t.id, t]));
    return ids.map((id) => map.get(id)).filter(Boolean) as ToolItem[];
  });

  constructor() {
    this.setupSeo();
  }

  clear() {
    this.q.set("");
    this.cat.set("All");
  }

  // ✅ MUST return a stable key
  trackById = (_: number, item: { id?: string; key?: string }) => item.key ?? item.id ?? _;
  trackByCategory = (_: number, c: ToolCategory | "All") => c;

  // ranking function: title match > keyword > desc
  private scoreRow(r: SearchRow, tokens: string[]): number {
    const title = r.title.toLowerCase();
    const desc = r.desc.toLowerCase();
    const mod = r.moduleTitle.toLowerCase();

    // collect keywords from module
    const modItem = this.tools.find((t) => t.id === r.moduleId);
    const kw = [
      ...(modItem?.keywords ?? []),
      ...(modItem?.children?.find((c) => r.kind === "subtool" && r.path === c.path)?.keywords ?? []),
    ].join(" ").toLowerCase();

    let s = 0;

    for (const tok of tokens) {
      if (title.includes(tok)) s += title.startsWith(tok) ? 60 : 40;
      else if (mod.includes(tok)) s += 25;
      else if (kw.includes(tok)) s += 18;
      else if (desc.includes(tok)) s += 10;
      else return 0; // require all tokens to match somewhere
    }

    // boost subtools slightly when searching (so user can jump directly)
    if (r.kind === "subtool") s += 8;

    return s;
  }

  private setupSeo() {
    const title = "All SmartUtilities Tools | Fast, Privacy-First Tools in Your Browser";
    const description =
      "Browse SmartUtilities tools: PDF utilities, QR generator, hash generator, JSON/XML/YAML/CSV/INI formatters, code beautifiers, DB query helpers, and more — runs locally in your browser.";

    if (this.seo) {
      this.seo.setTitle?.(title);
      this.seo.setDescription?.(description);

      // your service method name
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
