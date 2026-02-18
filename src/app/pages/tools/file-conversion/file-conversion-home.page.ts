/* =========================================================
   FILE: src/app/pages/tools/office-tools/file-conversion-home/file-conversion-home.page.ts
   (FULL REPLACE) — Left grouping + search + premium cards
   ========================================================= */

import { CommonModule } from "@angular/common";
import { Component } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterModule } from "@angular/router";

type Badge = "Client-side" | "Needs backend" | "New" | "Pro" | "Most used";

type GroupKey =
  | "all"
  | "pdf"
  | "excel"
  | "csv"
  | "json"
  | "xml"
  | "docs"
  | "image"
  | "bulk";

type IconKind = "pdf" | "excel" | "csv" | "json" | "xml" | "md" | "html" | "image" | "zip" | "swap";

type Accent = "orange" | "blue" | "pink" | "green" | "purple" | "cyan";

type GroupItem = {
  key: GroupKey;
  title: string;
  icon: IconKind;
  accent: Accent;
};

type ToolCard = {
  group: Exclude<GroupKey, "all">;
  title: string;
  desc: string;
  link?: string;
  badge: Badge;
  accent: Accent;
  icon: IconKind;
  tags?: string[];
  disabled?: boolean;
};

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: "./file-conversion-home.page.html",
  styleUrls: ["./file-conversion-home.page.scss"],
})
export class FileConversionHomePage {
  selectedGroup: GroupKey = "all";
  q = "";

  groups: GroupItem[] = [
    { key: "all", title: "All Converters", icon: "swap", accent: "cyan" },
    { key: "excel", title: "Excel", icon: "excel", accent: "green" },
    { key: "csv", title: "CSV", icon: "csv", accent: "green" },
    { key: "json", title: "JSON", icon: "json", accent: "cyan" },
    { key: "xml", title: "XML", icon: "xml", accent: "purple" },
    { key: "docs", title: "Docs", icon: "md", accent: "blue" },
    { key: "pdf", title: "PDF", icon: "pdf", accent: "orange" },
    { key: "image", title: "Images", icon: "image", accent: "pink" },
    { key: "bulk", title: "Bulk", icon: "zip", accent: "orange" },
  ];

  // ✅ Put your actual tools here (add/remove freely)
  tools: ToolCard[] = [
    // PDF
    {
      group: "pdf",
      title: "PDF Toolkit",
      desc: "Merge, split, reorder, rotate, protect, unlock (with password), export images — fully local.",
      link: "/tools/file-conversion/pdf",
      badge: "Pro",
      accent: "orange",
      icon: "pdf",
      tags: ["PDF", "Merge", "Split", "Unlock", "Images"],
    },

    // Excel / CSV
    {
      group: "excel",
      title: "Excel → CSV",
      desc: "Export XLSX sheet to CSV (comma/semicolon), ready for uploads and pipelines.",
      link: "/tools/office-tools/excel-to-csv",
      badge: "Most used",
      accent: "green",
      icon: "excel",
      tags: ["Excel", "CSV", "XLSX"],
    },
    {
      group: "csv",
      title: "CSV → Excel",
      desc: "Convert CSV to XLSX with clean headers + sheet name — perfect for sharing.",
      link: "/tools/office-tools/csv-to-excel",
      badge: "Most used",
      accent: "green",
      icon: "csv",
      tags: ["CSV", "Excel", "XLSX"],
    },

    // JSON
    {
      group: "json",
      title: "JSON → CSV",
      desc: "Flatten JSON arrays/objects into table columns for Excel and BI tools.",
      link: "/tools/office-tools/json-to-csv",
      badge: "Pro",
      accent: "cyan",
      icon: "json",
      tags: ["JSON", "CSV", "Flatten"],
    },
    {
      group: "json",
      title: "CSV → JSON",
      desc: "Convert rows into JSON objects using the header row as keys.",
      link: "/tools/office-tools/csv-to-json",
      badge: "Pro",
      accent: "cyan",
      icon: "swap",
      tags: ["CSV", "JSON"],
    },

    // XML
    {
      group: "xml",
      title: "XML → JSON",
      desc: "Convert XML to JSON for modern apps and legacy integration data.",
      link: "/tools/office-tools/xml-to-json",
      badge: "New",
      accent: "purple",
      icon: "xml",
      tags: ["XML", "JSON"],
    },
    {
      group: "xml",
      title: "JSON → XML",
      desc: "Convert JSON to XML with a root node for integrations and exports.",
      link: "/tools/office-tools/json-to-xml",
      badge: "New",
      accent: "purple",
      icon: "swap",
      tags: ["JSON", "XML"],
    },

    // Docs
    {
      group: "docs",
      title: "Markdown → HTML",
      desc: "Convert Markdown into clean HTML for docs, wikis, blogs and emails.",
      link: "/tools/office-tools/markdown-to-html",
      badge: "Pro",
      accent: "blue",
      icon: "md",
      tags: ["Markdown", "HTML"],
    },
    {
      group: "docs",
      title: "HTML → PDF",
      desc: "Export HTML into a shareable PDF for offline viewing and archiving.",
      link: "/tools/office-tools/html-to-pdf",
      badge: "Needs backend",
      accent: "blue",
      icon: "html",
      disabled: true,
      tags: ["HTML", "PDF"],
    },

    // Images (if/when you build)
    {
      group: "image",
      title: "Image Converter",
      desc: "Convert JPG/PNG/WebP, resize, compress — runs fully on-device.",
      link: "/tools/office-tools/image-convert",
      badge: "Client-side",
      accent: "pink",
      icon: "image",
      disabled: true,
      tags: ["JPG", "PNG", "WebP"],
    },

    // Bulk
    {
      group: "bulk",
      title: "Bulk File Tools",
      desc: "Batch rename, zip helpers, quick packaging for uploads — coming soon.",
      link: "",
      badge: "New",
      accent: "orange",
      icon: "zip",
      disabled: true,
      tags: ["Batch", "ZIP"],
    },
  ];

  get selectedGroupTitle(): string {
    if (this.selectedGroup === "all") return "All Converters";
    const hit = this.groups.find((g) => g.key === this.selectedGroup);
    return hit?.title || "Converters";
  }

  // ✅ Group + search filter
  get filteredTools(): ToolCard[] {
    const base = this.selectedGroup === "all"
      ? this.tools
      : this.tools.filter((t) => t.group === this.selectedGroup);

    const q = this.q.trim().toLowerCase();
    if (!q) return base;

    return base.filter((t) => {
      const inTitle = t.title.toLowerCase().includes(q);
      const inDesc = t.desc.toLowerCase().includes(q);
      const inTags = (t.tags || []).some((x) => x.toLowerCase().includes(q));
      const inGroup = t.group.toLowerCase().includes(q);
      return inTitle || inDesc || inTags || inGroup;
    });
  }

  groupCount(key: GroupKey): number {
    if (key === "all") return this.tools.length;
    return this.tools.filter((t) => t.group === key).length;
  }

  setGroup(key: GroupKey) {
    this.selectedGroup = key;
    // keep the search while switching groups (better UX)
    // if you want auto-clear on group change, uncomment:
    // this.q = "";
  }

  reset() {
    this.q = "";
    this.selectedGroup = "all";
  }

  onCardClick(e: MouseEvent, t: ToolCard) {
    if (t.disabled || !t.link) {
      e.preventDefault();
      e.stopPropagation();
    }
  }

  // ✅ Returns PATH "d" ONLY
  iconPath(kind: IconKind): string {
    switch (kind) {
      case "excel":
        return "M4 4h10l6 6v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2 M14 4v6h6 M8 12l3 4 M11 12l-3 4 M14 12h5 M14 16h5";
      case "csv":
        return "M4 5h16v14H4z M4 9h16 M4 13h16 M4 17h16 M8 5v14 M12 5v14 M16 5v14";
      case "json":
        return "M8 4c-2 0-3 1-3 3v2c0 1-1 2-2 2 1 0 2 1 2 2v2c0 2 1 3 3 3 M16 4c2 0 3 1 3 3v2c0 1 1 2 2 2-1 0-2 1-2 2v2c0 2-1 3-3 3 M11 9h2 M11 12h2 M11 15h2";
      case "xml":
        return "M8 9L4 12l4 3 M16 9l4 3-4 3 M10 17l4-10";
      case "md":
        return "M4 6h16v12H4z M7 15V9l3 3 3-3v6 M15 9v6";
      case "html":
        return "M8 9L4 12l4 3 M16 9l4 3-4 3 M10 7h4 M10 17h4";
      case "pdf":
        return "M14 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z M14 2v6h6 M8 13h8 M8 17h6 M9 9h2";
      case "image":
        return "M3 5h18v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5z M8 14l2-2 4 4 2-2 3 3 M8 9a1 1 0 1 0 .01 0";
      case "zip":
        return "M7 3h7l3 3v15a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2 M14 3v4h4 M11 7v2 M11 11v2 M11 15v2 M9 19h6";
      default:
        return "M17 1l4 4-4 4 M3 11V9a4 4 0 0 1 4-4h14 M7 23l-4-4 4-4 M21 13v2a4 4 0 0 1-4 4H3";
    }
  }
}
