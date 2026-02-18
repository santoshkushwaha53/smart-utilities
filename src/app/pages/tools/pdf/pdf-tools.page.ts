// =========================================================
// FILE: src/app/pages/tools/pdf/pdf-tools.page.ts
// (FULL REPLACE) — Hub layout + category tabs + ALL enabled
// =========================================================

import { CommonModule } from "@angular/common";
import { Component } from "@angular/core";
import { RouterLink } from "@angular/router";

type CategoryKey = "all" | "convert" | "edit" | "security" | "optimize";

type Tool = {
  title: string;
  desc: string;
  link: string;

  category: Exclude<CategoryKey, "all">;

  // screenshot-style icon tile
  emoji: string;
  iconBg: string; // gradient background for icon tile
};

type Tab = { key: CategoryKey; label: string; emoji: string };

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: "./pdf-tools.page.html",
  styleUrls: ["./pdf-tools.page.scss"], // ✅ important
})
export class PdfToolsPage {
  tabs: Tab[] = [
    { key: "all", label: "All Tools", emoji: "🎯" },
    { key: "convert", label: "Convert", emoji: "🔄" },
    { key: "edit", label: "Edit", emoji: "✏️" },
    { key: "security", label: "Security", emoji: "🔒" },
    { key: "optimize", label: "Optimize", emoji: "⚡" },
  ];

  activeCategory: CategoryKey = "all";
  setCategory(k: CategoryKey) {
    this.activeCategory = k;
  }

  // ✅ ALL ENABLED (no coming soon)
  tools: Tool[] = [
    // Convert
    {
      title: "PDF to Word",
      desc: "Convert PDF documents to editable Word files while preserving formatting.",
      link: "/tools/file-conversion/pdf/to-word",
      category: "convert",
      emoji: "📄",
      iconBg: "linear-gradient(135deg, #22c1ff, #2d7bff)",
    },
    {
      title: "Word to PDF",
      desc: "Transform Word documents into professional PDF files.",
      link: "/tools/file-conversion/pdf/from-word",
      category: "convert",
      emoji: "📝",
      iconBg: "linear-gradient(135deg, #15d6ff, #0077ff)",
    },
    {
      title: "PDF to Excel",
      desc: "Extract tables from PDF and convert to Excel spreadsheets.",
      link: "/tools/file-conversion/pdf/to-excel",
      category: "convert",
      emoji: "📊",
      iconBg: "linear-gradient(135deg, #22c55e, #16a34a)",
    },
    {
      title: "PDF to PowerPoint",
      desc: "Convert PDF presentations to editable PowerPoint slides.",
      link: "/tools/file-conversion/pdf/to-ppt",
      category: "convert",
      emoji: "🎞️",
      iconBg: "linear-gradient(135deg, #fb923c, #f97316)",
    },
    {
      title: "PDF to Image",
      desc: "Convert PDF pages to high-quality JPG or PNG images.",
      link: "/tools/file-conversion/pdf/to-images",
      category: "convert",
      emoji: "🖼️",
      iconBg: "linear-gradient(135deg, #ff4d8d, #ff2d6b)",
    },
    {
      title: "Image to PDF",
      desc: "Combine multiple images into a single PDF document.",
      link: "/tools/file-conversion/pdf/from-images",
      category: "convert",
      emoji: "🎨",
      iconBg: "linear-gradient(135deg, #8b5cf6, #6d28d9)",
    },

    // Edit
    {
      title: "Merge PDF",
      desc: "Combine multiple PDF files into one document.",
      link: "/tools/file-conversion/pdf/merge",
      category: "edit",
      emoji: "🔗",
      iconBg: "linear-gradient(135deg, #4f7cff, #365bff)",
    },
    {
      title: "Split PDF",
      desc: "Split a PDF into multiple separate documents.",
      link: "/tools/file-conversion/pdf/split",
      category: "edit",
      emoji: "✂️",
      iconBg: "linear-gradient(135deg, #f59e0b, #f97316)",
    },
    {
      title: "Reorder Pages",
      desc: "Rearrange pages in your PDF to any order.",
      link: "/tools/file-conversion/pdf/reorder",
      category: "edit",
      emoji: "📑",
      iconBg: "linear-gradient(135deg, #8b5cf6, #6d28d9)",
    },
    {
      title: "Delete Pages",
      desc: "Remove unwanted pages from your PDF document.",
      link: "/tools/file-conversion/pdf/delete-pages",
      category: "edit",
      emoji: "🗑️",
      iconBg: "linear-gradient(135deg, #fb7185, #ef4444)",
    },
    {
      title: "Rotate Pages",
      desc: "Rotate selected pages (90°, 180°, 270°).",
      link: "/tools/file-conversion/pdf/rotate",
      category: "edit",
      emoji: "🔄",
      iconBg: "linear-gradient(135deg, #22d3ee, #3b82f6)",
    },
    {
      title: "Page Numbers",
      desc: "Add page numbers to your PDF document.",
      link: "/tools/file-conversion/pdf/page-numbers",
      category: "edit",
      emoji: "🔢",
      iconBg: "linear-gradient(135deg, #64748b, #334155)",
    },
    {
      title: "Add Watermark",
      desc: "Add text or image watermarks to protect your PDF.",
      link: "/tools/file-conversion/pdf/watermark",
      category: "edit",
      emoji: "💧",
      iconBg: "linear-gradient(135deg, #60a5fa, #2563eb)",
    },
    {
      title: "Edit PDF",
      desc: "Edit text, images, and annotations in your PDF.",
      link: "/tools/file-conversion/pdf/edit",
      category: "edit",
      emoji: "✏️",
      iconBg: "linear-gradient(135deg, #fbbf24, #f59e0b)",
    },
    {
      title: "Highlight PDF",
      desc: "Highlight an area and add a remark tooltip (local-only).",
      link: "/tools/file-conversion/pdf/highlight",
      category: "edit",
      emoji: "🖍️",
      iconBg: "linear-gradient(135deg, #a78bfa, #7c3aed)",
    },

    // Security
    {
      title: "Unlock PDF",
      desc: "Remove password protection from PDF files (only with the password you know).",
      link: "/tools/file-conversion/pdf/unlock",
      category: "security",
      emoji: "🔓",
      iconBg: "linear-gradient(135deg, #22c55e, #16a34a)",
    },
    {
      title: "Protect PDF",
      desc: "Add password protection to secure your PDF.",
      link: "/tools/file-conversion/pdf/protect",
      category: "security",
      emoji: "🔐",
      iconBg: "linear-gradient(135deg, #ef4444, #f43f5e)",
    },
    {
      title: "Sign PDF",
      desc: "Add electronic signatures to your documents.",
      link: "/tools/file-conversion/pdf/sign",
      category: "security",
      emoji: "✍️",
      iconBg: "linear-gradient(135deg, #8b5cf6, #6d28d9)",
    },
    {
      title: "Redact PDF",
      desc: "Permanently remove sensitive information from PDF.",
      link: "/tools/file-conversion/pdf/redact",
      category: "security",
      emoji: "⬛",
      iconBg: "linear-gradient(135deg, #475569, #0f172a)",
    },

    // Optimize
    {
      title: "Compress PDF",
      desc: "Reduce PDF file size while maintaining quality.",
      link: "/tools/file-conversion/pdf/compress",
      category: "optimize",
      emoji: "📦",
      iconBg: "linear-gradient(135deg, #22c55e, #16a34a)",
    },
    {
      title: "Repair PDF",
      desc: "Fix corrupted or damaged PDF files.",
      link: "/tools/file-conversion/pdf/repair",
      category: "optimize",
      emoji: "🔧",
      iconBg: "linear-gradient(135deg, #f59e0b, #d97706)",
    },
    {
      title: "OCR PDF",
      desc: "Make scanned PDFs searchable with text recognition.",
      link: "/tools/file-conversion/pdf/ocr",
      category: "optimize",
      emoji: "👁️",
      iconBg: "linear-gradient(135deg, #4f7cff, #1d4ed8)",
    },
    {
      title: "Flatten PDF",
      desc: "Flatten form fields and annotations in PDF.",
      link: "/tools/file-conversion/pdf/flatten",
      category: "optimize",
      emoji: "📋",
      iconBg: "linear-gradient(135deg, #64748b, #334155)",
    },
  ];

  filteredTools(): Tool[] {
    if (this.activeCategory === "all") return this.tools;
    return this.tools.filter((t) => t.category === this.activeCategory);
  }
}
