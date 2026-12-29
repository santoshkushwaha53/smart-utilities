// =========================================================
// FILE: src/app/pages/tools/pdf/pdf-tools.page.ts
// (FULL REPLACE) — Keep ALL tools, auto-disable missing routes (no 404)
// =========================================================

import { CommonModule } from "@angular/common";
import { Component, OnInit } from "@angular/core";
import { Router, RouterLink } from "@angular/router";
import { IconComponent } from "../../../shared/ui/icon";

type CategoryKey = "all" | "convert" | "edit" | "security" | "optimize";

type Tool = {
  title: string;
  desc: string;
  link: string;
  category: Exclude<CategoryKey, "all">;
  emoji: string;
  iconBg: string;

  // ✅ computed at runtime
  exists: boolean;
};

type Tab = { key: CategoryKey; label: string; emoji: string };

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink, IconComponent],
  templateUrl: "./pdf-tools.page.html",
  styleUrls: ["./pdf-tools.page.scss"],
})
export class PdfToolsPage implements OnInit {
  constructor(private router: Router) {}

  tabs: Tab[] = [
    { key: "all", label: "All", emoji: "" },
    { key: "convert", label: "Convert", emoji: "" },
    { key: "edit", label: "Edit", emoji: "" },
    { key: "security", label: "Security", emoji: "" },
    { key: "optimize", label: "Optimize", emoji: "" },
  ];

  activeCategory: CategoryKey = "all";
  query = "";

  // Most used first; anything not listed keeps its original order after these
  private readonly order = ["merge", "compress", "pdf-to-word", "word-to-pdf", "split", "edit-sign", "from-images", "to-images"];

  private readonly icons: Record<string, string> = {
    merge: "merge", compress: "compress", split: "split", "edit-sign": "edit", "from-images": "image", "to-images": "image",
    "scan-to-pdf": "image", "to-video": "video", "excel-to-pdf": "office", "pdf-to-excel": "office", unlock: "unlock",
    protect: "lock", redact: "lock", "delete-pages": "trash", rotate: "rotate", ocr: "search", compare: "search",
    highlight: "edit", watermark: "edit", "remove-watermark": "edit", crop: "edit", reorder: "merge", reorganize: "merge",
  };

  icon(tool: Tool): string {
    return this.icons[tool.link.split("/").pop()!] ?? "pdf";
  }

  setCategory(k: CategoryKey) {
    this.activeCategory = k;
  }

  // ✅ DO NOT compute here (router not ready in field init)
  tools: Tool[] = [];

  // 🚦Keep everything (you will create missing pages later)
  private rawTools: Omit<Tool, "exists">[] = [
    // Convert
    {
      title: "PDF to Word",
      desc: "Convert PDF documents to editable Word files while preserving formatting.",
      link: "/tools/pdf/pdf-to-word",
      category: "convert",
      emoji: "📄",
      iconBg: "linear-gradient(135deg, #22c1ff, #2d7bff)",
    },
    {
      title: "Word to PDF",
      desc: "Transform Word documents into professional PDF files.",
      link: "/tools/pdf/word-to-pdf",
      category: "convert",
      emoji: "📝",
      iconBg: "linear-gradient(135deg, #15d6ff, #0077ff)",
    },
   
   
    {
      title: "PDF to Excel",
      desc: "Extract tables and text from PDF into a clean Excel spreadsheet — fully local.",
      link: "/tools/pdf/pdf-to-excel",
      category: "convert",
      emoji: "📊",
      iconBg: "linear-gradient(135deg, #22c55e, #16a34a)",
    },
    {
      title: "Edit & Sign PDF",
      desc: "Annotate, highlight, draw, add text and digitally sign PDF files in your browser.",
      link: "/tools/pdf/edit-sign",
      category: "edit",
      emoji: "✍️",
      iconBg: "linear-gradient(135deg, #8b5cf6, #4f46e5)",
    },
    {
      title: "PPT to PDF",
      desc: "Convert PowerPoint (.pptx) presentations to PDF locally — slide-by-slide, no uploads.",
      link: "/tools/pdf/ppt-to-pdf",
      category: "convert",
      emoji: "🎞️",
      iconBg: "linear-gradient(135deg, #f97316, #fb923c)",
    },
    {
      title: "PDF to Images",
      desc: "Convert PDF pages to PNG/JPG locally — fast exports, no uploads.",
      link: "/tools/pdf/to-images",
      category: "convert",
      emoji: "🖼️",
      iconBg: "linear-gradient(135deg, #ff4d8d, #ff2d6b)",
    },
    {
      title: "Images to PDF",
      desc: "Convert images into a single PDF locally — fast, private, no uploads.",
      link: "/tools/pdf/from-images",
      category: "convert",
      emoji: "🎨",
      iconBg: "linear-gradient(135deg, #8b5cf6, #6d28d9)",
    },
    {
      title: "PDF to Video",
      desc: "Turn a PDF into an MP4 slideshow — pick Shorts/YouTube/Square size, set the speed, add background music. 100% local.",
      link: "/tools/pdf/to-video",
      category: "convert",
      emoji: "🎬",
      iconBg: "linear-gradient(135deg, #ff4d8d, #8b5cf6)",
    },

    // Edit
    {
      title: "Merge PDF",
      desc: "Combine multiple PDF files into one document.",
      link: "/tools/pdf/merge",
      category: "edit",
      emoji: "🔗",
      iconBg: "linear-gradient(135deg, #4f7cff, #365bff)",
    },
    {
      title: "Split PDF",
      desc: "Split a PDF into multiple separate documents.",
      link: "/tools/pdf/split",
      category: "edit",
      emoji: "✂️",
      iconBg: "linear-gradient(135deg, #f59e0b, #f97316)",
     },
    {
      title: "Reorder Pages",
      desc: "Rearrange PDF pages in any order.",
      link: "/tools/pdf/reorder",
      category: "edit",
      emoji: "📑",
      iconBg: "linear-gradient(135deg, #8b5cf6, #6d28d9)",
    },
    {
      title: "Delete Pages",
      desc: "Remove unwanted pages from your PDF document.",
      link: "/tools/pdf/delete-pages",
      category: "edit",
      emoji: "🗑️",
      iconBg: "linear-gradient(135deg, #fb7185, #ef4444)",
    },
    {
      title: "Rotate Pages",
      desc: "Rotate selected pages (90°, 180°, 270°).",
      link: "/tools/pdf/rotate",
      category: "edit",
      emoji: "🔄",
      iconBg: "linear-gradient(135deg, #22d3ee, #3b82f6)",
    },
    {
  title: "Remove Watermark",
  desc: "Remove or hide watermark areas from PDF pages with a clean local preview.",
  link: "/tools/pdf/remove-watermark",
  category: "edit",
  emoji: "🧽",
  iconBg: "linear-gradient(135deg, #a78bfa, #60a5fa)",
},
{
  title: "PDF OCR",
  desc: "Extract text from scanned PDF pages locally in your browser.",
  link: "/tools/pdf/ocr",
  category: "convert",
  emoji: "🔎",
  iconBg: "linear-gradient(135deg, #8b5cf6, #22d3ee)",
},
{
  title: "Excel to PDF",
  desc: "Convert Excel (.xlsx, .xls) and CSV files to a clean PDF — locally, no uploads.",
  link: "/tools/pdf/excel-to-pdf",
  category: "convert",
  emoji: "📊",
  iconBg: "linear-gradient(135deg, #16a34a, #22c55e)",
},
{
  title: "Scan to PDF",
  desc: "Use your camera or upload images to create a multi-page PDF instantly.",
  link: "/tools/pdf/scan-to-pdf",
  category: "convert",
  emoji: "📷",
  iconBg: "linear-gradient(135deg, #0ea5e9, #06b6d4)",
},
{
  title: "Add Page Numbers",
  desc: "Stamp page numbers on every page — choose position, format and font size.",
  link: "/tools/pdf/page-numbers",
  category: "edit",
  emoji: "🔢",
  iconBg: "linear-gradient(135deg, #64748b, #334155)",
},
{
  title: "Repair PDF",
  desc: "Fix corrupted or damaged PDFs by rebuilding the structure locally.",
  link: "/tools/pdf/repair",
  category: "optimize",
  emoji: "🔧",
  iconBg: "linear-gradient(135deg, #f59e0b, #d97706)",
},
{
  title: "Compare PDF",
  desc: "View two PDF documents side by side to spot differences visually.",
  link: "/tools/pdf/compare",
  category: "edit",
  emoji: "🔍",
  iconBg: "linear-gradient(135deg, #3b82f6, #6366f1)",
},
{
  title: "Crop PDF",
  desc: "Draw a crop box on your PDF and apply it to every page — 100% local.",
  link: "/tools/pdf/crop",
  category: "edit",
  emoji: "✂️",
  iconBg: "linear-gradient(135deg, #ec4899, #f43f5e)",
},
{
  title: "Reorganize PDF",
  desc: "Upload multiple PDFs, reorder all pages with drag-and-drop, then merge.",
  link: "/tools/pdf/reorganize",
  category: "edit",
  emoji: "🗂️",
  iconBg: "linear-gradient(135deg, #8b5cf6, #a855f7)",
},
{
  title: "Redact PDF",
  desc: "Permanently black out sensitive text and images in your PDF — locally.",
  link: "/tools/pdf/redact",
  category: "security",
  emoji: "⬛",
  iconBg: "linear-gradient(135deg, #1e293b, #334155)",
},
    // {
    //   title: "Page Numbers",
    //   desc: "Add page numbers to your PDF document.",
    //   link: "/tools/pdf/page-numbers",
    //   category: "edit",
    //   emoji: "🔢",
    //   iconBg: "linear-gradient(135deg, #64748b, #334155)",
    // },
    // {
    //   title: "Edit PDF",
    //   desc: "Edit text, images, and annotations in your PDF.",
    //   link: "/tools/pdf/edit",
    //   category: "edit",
    //   emoji: "✏️",
    //   iconBg: "linear-gradient(135deg, #fbbf24, #f59e0b)",
    // },
    {
      title: "Highlight PDF",
      desc: "Highlight an area and add a remark tooltip (local-only).",
      link: "/tools/pdf/highlight",
      category: "edit",
      emoji: "🖍️",
      iconBg: "linear-gradient(135deg, #a78bfa, #7c3aed)",
    },

    // Security
    {
      title: "Unlock PDF",
      desc: "Remove password restrictions (only with the password you know).",
      link: "/tools/pdf/unlock",
      category: "security",
      emoji: "🔓",
      iconBg: "linear-gradient(135deg, #22c55e, #16a34a)",
    },
    {
      title: "Protect PDF",
      desc: "Add password protection locally — your file stays on your device.",
      link: "/tools/pdf/protect",
      category: "security",
      emoji: "🔐",
      iconBg: "linear-gradient(135deg, #ef4444, #f43f5e)",
    },
    // {
    //   title: "Sign PDF",
    //   desc: "Add electronic signatures to your documents.",
    //   link: "/tools/pdf/sign",
    //   category: "security",
    //   emoji: "✍️",
    //   iconBg: "linear-gradient(135deg, #8b5cf6, #6d28d9)",
    // },
    // {
    //   title: "Redact PDF",
    //   desc: "Permanently remove sensitive information from PDF.",
    //   link: "/tools/pdf/redact",
    //   category: "security",
    //   emoji: "⬛",
    //   iconBg: "linear-gradient(135deg, #475569, #0f172a)",
    // },

    // Optimize
    {
      title: "Compress PDF",
      desc: "Reduce PDF file size while maintaining quality.",
      link: "/tools/pdf/compress",
      category: "optimize",
      emoji: "📦",
      iconBg: "linear-gradient(135deg, #22c55e, #16a34a)",
    },
     // Watermark
    {
      title: "Watermark PDF",
      desc: "Add text or image watermark to your PDF locally — private, fast, and no uploads.",
      link: "/tools/pdf/watermark",
      category: "edit",
      emoji: "💧",
      iconBg: "linear-gradient(135deg, #60a5fa, #2563eb)",
    },
    // {
    //   title: "Repair PDF",
    //   desc: "Fix corrupted or damaged PDF files.",
    //   link: "/tools/pdf/repair",
    //   category: "optimize",
    //   emoji: "🔧",
    //   iconBg: "linear-gradient(135deg, #f59e0b, #d97706)",
    // },
    // {
    //   title: "OCR PDF",
    //   desc: "Make scanned PDFs searchable with text recognition.",
    //   link: "/tools/pdf/ocr",
    //   category: "optimize",
    //   emoji: "👁️",
    //   iconBg: "linear-gradient(135deg, #4f7cff, #1d4ed8)",
    // },
    // {
    //   title: "Flatten PDF",
    //   desc: "Flatten form fields and annotations in PDF.",
    //   link: "/tools/pdf/flatten",
    //   category: "optimize",
    //   emoji: "📋",
    //   iconBg: "linear-gradient(135deg, #64748b, #334155)",
    // },
  ];

  ngOnInit(): void {
    // ✅ router is available here
    this.tools = this.rawTools.map((t) => ({
      ...t,
      exists: this.routeExists(t.link),
    }));
  }

  filteredTools(): Tool[] {
    const terms = this.query.toLowerCase().split(/\s+/).filter(Boolean);
    const rank = (t: Tool) => {
      const i = this.order.indexOf(t.link.split("/").pop()!);
      return i < 0 ? this.order.length : i;
    };
    return this.tools
      .filter((t) => t.exists)
      .filter((t) => this.activeCategory === "all" || t.category === this.activeCategory)
      .filter((t) => terms.every((w) => `${t.title} ${t.desc}`.toLowerCase().includes(w)))
      .sort((a, b) => rank(a) - rank(b));
  }

  // ---------------------------
  // Basic static route existence check against current config
  // (works for normal routes; lazy-loaded may show as "missing" until added)
  // ---------------------------
  private routeExists(url: string): boolean {
    const clean = url.replace(/^\//, "");
    return this.walkRoutes(this.router.config, clean);
  }

  private walkRoutes(routes: any[], targetPath: string): boolean {
    for (const r of routes || []) {
      const p = (r?.path ?? "").replace(/^\//, "");

      if (p && p === targetPath) return true;

      // recurse into children
      if (r?.children?.length && this.walkRoutes(r.children, targetPath)) return true;

      // Angular sometimes stores lazy-loaded children here after load
      const loaded = (r as any)?._loadedRoutes;
      if (loaded?.length && this.walkRoutes(loaded, targetPath)) return true;
    }
    return false;
  }
}
