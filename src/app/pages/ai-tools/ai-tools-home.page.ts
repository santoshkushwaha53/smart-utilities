/* =========================================================
   FILE: src/app/pages/ai-tools/ai-tools-home/ai-tools-home.page.ts
   (FULL REPLACE) — AI Help / Finder Landing + Tools Grid
   ========================================================= */

import { CommonModule } from "@angular/common";
import { Component, ViewEncapsulation, computed, signal } from "@angular/core";
import { RouterModule } from "@angular/router";
import { FormsModule } from "@angular/forms";

type Accent = "blue" | "pink" | "orange" | "cyan" | "purple" | "green";
type Badge = "New" | "Popular" | "Trending" | "Pro" | "Existing";

type AiCategory =
  | "All"
  | "Career"
  | "Content"
  | "Social"
  | "SEO"
  | "Business"
  | "PDF"
  | "Image"
  | "Developer"
  | "Productivity";

type IconKey =
  | "resume"
  | "ats"
  | "cover"
  | "interview"
  | "caption"
  | "bio"
  | "title"
  | "hashtag"
  | "rewrite"
  | "summarize"
  | "meta"
  | "schema"
  | "keywords"
  | "product"
  | "startup"
  | "pdf"
  | "image"
  | "code"
  | "ideas"
  | "checklist"
  | "tools"
  | "compare";

type ToolCard = {
  id: string;
  title: string;
  desc: string;
  href: string;
  category: Exclude<AiCategory, "All">;
  accent: Accent;
  badge?: Badge;
  icon: IconKey;
  keywords?: string[];
};

type CatCard = {
  title: string;
  desc: string;
  emoji: string;
  href: string; // your guide page
  accent: Accent;
};

type PickCard = {
  badge: string;
  emoji: string;
  title: string;
  desc: string;
  items: string[];
  href: string;
  accent: Accent;
  search: string;
};

@Component({
  selector: "app-ai-tools-home",
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: "./ai-tools-home.page.html",
  styleUrls: ["./ai-tools-home.page.scss"],
  encapsulation: ViewEncapsulation.None,
})
export class AiToolsHomePage {
  q = signal<string>("");
  tab = signal<AiCategory>("All");

  // ✅ Popular searches (click → fills search + scrolls to tools grid)
  readonly POPULAR: string[] = [
    "Best AI for resume",
    "Best AI for students",
    "Best AI for video editing",
    "Best AI for design",
    "Best AI for coding",
    "Best free AI tools",
    "ChatGPT alternatives",
    "AI for PDF summarizing",
  ];

  // ✅ Category cards (these should go to your guides pages)
  // Update hrefs when you create guide pages.
  readonly CATEGORIES: CatCard[] = [
    { title: "Resume & Jobs", desc: "ATS, resume, cover letter, interview prep", emoji: "💼", href: "/ai-help/best/resume", accent: "blue" },
    { title: "Students & Study", desc: "Notes, summaries, explanations, learning help", emoji: "🎓", href: "/ai-help/best/students", accent: "purple" },
    { title: "Video Editing", desc: "Best AI tools for editing and creators", emoji: "🎬", href: "/ai-help/best/video", accent: "pink" },
    { title: "Design & Images", desc: "AI for images, thumbnails, designs", emoji: "🎨", href: "/ai-help/best/design", accent: "orange" },
    { title: "Coding", desc: "AI coding assistants and explainers", emoji: "💻", href: "/ai-help/best/coding", accent: "cyan" },
    { title: "Writing & Content", desc: "Captions, hooks, rewriting, blogging", emoji: "✍️", href: "/ai-help/best/content", accent: "green" },
    { title: "Business & Marketing", desc: "Product copy, campaigns, branding", emoji: "📈", href: "/ai-help/best/business", accent: "orange" },
    { title: "PDF & Documents", desc: "AI for documents + safe workflow tips", emoji: "📄", href: "/ai-help/best/pdf", accent: "blue" },
  ];

  // ✅ Featured picks (guide links + quick search)
  readonly PICKS: PickCard[] = [
    {
      badge: "Best overall",
      emoji: "🏆",
      title: "Best AI tools (overall)",
      desc: "If you’re not sure where to start, use these as your default picks.",
      items: ["Best for daily work", "Great for writing + ideas", "Strong general performance"],
      href: "/ai-help/best",
      accent: "purple",
      search: "best ai tools",
    },
    {
      badge: "Best free",
      emoji: "🆓",
      title: "Best free AI tools",
      desc: "Great options when you want real value without paying.",
      items: ["Has free tier", "Good for beginners", "Useful for students"],
      href: "/ai-help/best/free",
      accent: "green",
      search: "best free ai tools",
    },
    {
      badge: "Privacy notes",
      emoji: "🔒",
      title: "Privacy-friendly AI picks",
      desc: "For sensitive documents, choose safer tools and workflows.",
      items: ["Avoid uploading sensitive files", "Prefer safer settings", "Use local utilities when possible"],
      href: "/ai-help/best/privacy",
      accent: "cyan",
      search: "privacy friendly ai tools",
    },
  ];

  // ✅ Your internal tools grid (keep / edit routes as needed)
  readonly TOOLS: ToolCard[] = [
    // ===== Career =====
    {
      id: "resume-ats",
      title: "Resume ATS Checker",
      desc: "Score your resume against a job description with keyword match + quick fixes.",
      href: "/ai-tools/resume-ats",
      category: "Career",
      accent: "blue",
      badge: "Popular",
      icon: "ats",
      keywords: ["resume", "ats", "job", "keywords", "score"],
    },
    {
      id: "resume-keywords",
      title: "Resume Keyword Scanner",
      desc: "Extract missing skills & keywords from job posts and improve match rate.",
      href: "/ai-tools/resume-keywords",
      category: "Career",
      accent: "purple",
      badge: "Pro",
      icon: "resume",
      keywords: ["resume", "skills", "keywords"],
    },
    {
      id: "cover-letter",
      title: "Cover Letter Helper",
      desc: "Generate a clean cover letter structure with tone options.",
      href: "/ai-tools/cover-letter",
      category: "Career",
      accent: "green",
      badge: "New",
      icon: "cover",
      keywords: ["cover letter", "job"],
    },
    {
      id: "interview-qa",
      title: "Interview Q&A Builder",
      desc: "Role-based questions and strong answer structure for practice.",
      href: "/ai-tools/interview-qa",
      category: "Career",
      accent: "cyan",
      icon: "interview",
      keywords: ["interview", "answers", "practice"],
    },

    // ===== Content / Social =====
    {
      id: "caption-gen",
      title: "Caption Generator",
      desc: "Create captions for reels, shorts, products, and posts — multiple styles.",
      href: "/ai-tools/caption-generator",
      category: "Content",
      accent: "pink",
      badge: "Trending",
      icon: "caption",
      keywords: ["caption", "instagram", "reels", "shorts"],
    },
    {
      id: "bio-gen",
      title: "Bio Generator",
      desc: "Generate clean, pro bios for creators, business pages, and profiles.",
      href: "/ai-tools/bio-generator",
      category: "Content",
      accent: "orange",
      icon: "bio",
      keywords: ["bio", "instagram", "profile"],
    },
    {
      id: "title-hooks",
      title: "Title + Hook Generator",
      desc: "Generate YouTube titles, blog headlines, and strong opening hooks.",
      href: "/ai-tools/title-generator",
      category: "Content",
      accent: "blue",
      badge: "Popular",
      icon: "title",
      keywords: ["title", "youtube", "headline", "hook"],
    },
    {
      id: "hashtag-ai",
      title: "Hashtag Generator",
      desc: "Build hashtag sets by niche and post type with smart grouping.",
      href: "/ai-tools/hashtag-generator",
      category: "Social",
      accent: "purple",
      badge: "Existing",
      icon: "hashtag",
      keywords: ["hashtags", "instagram", "reach"],
    },
    {
      id: "rewrite-lite",
      title: "Rewrite & Tone Changer",
      desc: "Rewrite text in professional, friendly, simple, or concise tone.",
      href: "/ai-tools/rewrite",
      category: "Content",
      accent: "green",
      icon: "rewrite",
      keywords: ["rewrite", "tone", "email", "post"],
    },
    {
      id: "summarize",
      title: "Smart Summarizer",
      desc: "Summarize long text into key points and action items.",
      href: "/ai-tools/summarizer",
      category: "Productivity",
      accent: "cyan",
      badge: "Pro",
      icon: "summarize",
      keywords: ["summary", "key points", "notes"],
    },

    // ===== SEO / Business =====
    {
      id: "meta-gen",
      title: "SEO Meta Generator",
      desc: "Generate title + description variants that are readable and SEO-friendly.",
      href: "/ai-tools/seo-meta",
      category: "SEO",
      accent: "blue",
      badge: "Popular",
      icon: "meta",
      keywords: ["seo", "meta", "title", "description"],
    },
    {
      id: "schema-gen",
      title: "Schema / JSON-LD Builder",
      desc: "Generate FAQ/Article/WebPage/Breadcrumb schema for rich results.",
      href: "/ai-tools/schema-builder",
      category: "SEO",
      accent: "purple",
      badge: "Pro",
      icon: "schema",
      keywords: ["schema", "json-ld", "faq"],
    },
    {
      id: "keyword-extract",
      title: "Keyword Extractor",
      desc: "Extract important keywords from text (blogs, products, job posts).",
      href: "/ai-tools/keyword-extractor",
      category: "SEO",
      accent: "green",
      icon: "keywords",
      keywords: ["keywords", "seo", "extract"],
    },
    {
      id: "product-desc",
      title: "Product Description Generator",
      desc: "Generate ecommerce product descriptions with features + benefits.",
      href: "/ai-tools/product-description",
      category: "Business",
      accent: "orange",
      badge: "Trending",
      icon: "product",
      keywords: ["product", "description", "ecommerce"],
    },
    {
      id: "startup-ideas",
      title: "Startup Idea Generator",
      desc: "Generate startup ideas by niche and audience — with a checklist.",
      href: "/ai-tools/startup-ideas",
      category: "Business",
      accent: "pink",
      icon: "startup",
      keywords: ["startup", "ideas", "business"],
    },

    // ===== Existing utilities (optional to show here) =====
    {
      id: "pdf-tools-hub",
      title: "PDF Tools",
      desc: "Merge, split, compress, watermark and more — runs locally in your browser.",
      href: "/tools/file-conversion/pdf",
      category: "PDF",
      accent: "blue",
      badge: "Existing",
      icon: "pdf",
      keywords: ["pdf", "merge", "split", "compress", "watermark"],
    },
    {
      id: "image-tools-hub",
      title: "Image Tools",
      desc: "Convert, resize, compress, crop, remove background and more.",
      href: "/tools/image-tools",
      category: "Image",
      accent: "pink",
      badge: "Existing",
      icon: "image",
      keywords: ["image", "compress", "resize", "convert", "crop"],
    },
    {
      id: "dev-tools-hub",
      title: "Developer Tools",
      desc: "Formatters, validators, encoders, JWT tools, regex tester, minifier and more.",
      href: "/tools/dev-tools",
      category: "Developer",
      accent: "green",
      badge: "Existing",
      icon: "code",
      keywords: ["developer tools", "json formatter", "jwt", "regex", "minify"],
    },
  ];

  readonly TABS: AiCategory[] = [
    "All",
    "Career",
    "Content",
    "Social",
    "SEO",
    "Business",
    "PDF",
    "Image",
    "Developer",
    "Productivity",
  ];

  filtered = computed(() => {
    const q = (this.q() || "").trim().toLowerCase();
    const tab = this.tab();

    return this.TOOLS.filter((t) => {
      const matchTab = tab === "All" ? true : t.category === tab;
      if (!matchTab) return false;

      if (!q) return true;

      const hay = [t.title, t.desc, t.category, ...(t.keywords || [])].join(" ").toLowerCase();
      return hay.includes(q);
    });
  });

  counts = computed(() => {
    const map = new Map<AiCategory, number>();
    this.TABS.forEach((k) => map.set(k, 0));
    this.TOOLS.forEach((t) => {
      map.set("All", (map.get("All") || 0) + 1);
      map.set(t.category as AiCategory, (map.get(t.category as AiCategory) || 0) + 1);
    });
    return map;
  });

  applyChip(text: string) {
    this.q.set(text);
    // optional: keep tab All so results appear
    this.tab.set("All");

    // smooth jump to tools grid
    const el = document.getElementById("tools");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  resetAll() {
    this.q.set("");
    this.tab.set("All");
  }

  trackById(_: number, item: ToolCard) {
    return item.id;
  }

  // ✅ minimal inline icons
  iconSvg(key: IconKey): string {
    const s = (p: string) =>
      `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="${p}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

    switch (key) {
      case "ats": return s("M4 6h16M7 10h10M7 14h7M7 18h6M5 6v14M19 6v14");
      case "resume": return s("M7 3h8l2 2v16H7V3Zm2 6h6M9 13h6M9 17h5");
      case "cover": return s("M4 7l8 6 8-6v12H4V7Zm0 0 8 6 8-6");
      case "interview": return s("M4 5h16v10H7l-3 3V5Zm4 3h8M8 11h6");
      case "caption": return s("M4 6h16v12H6l-2 2V6Zm4 3h8M8 12h6");
      case "bio": return s("M12 12a4 4 0 1 0-0.01 0ZM4 21c1.7-4 14.3-4 16 0");
      case "title": return s("M4 6h16M6 10h12M6 14h9M6 18h10");
      case "hashtag": return s("M10 4 8 20M16 4l-2 16M6 9h14M5 15h14");
      case "rewrite": return s("M7 7h10M7 11h7M7 15h10M16 19l3-3-3-3");
      case "summarize": return s("M6 7h12M6 11h9M6 15h12M6 19h7");
      case "meta": return s("M6 6h12M6 10h10M6 14h12M6 18h8");
      case "schema": return s("M7 7h10v10H7V7Zm-3 5h3m10 0h3M12 4v3m0 10v3");
      case "keywords": return s("M10 18a6 6 0 1 1 4.2-1.8L20 22M10 10h4M10 13h3");
      case "product": return s("M7 7h10v14H7V7Zm2-3h6v3H9V4Zm0 7h6");
      case "startup": return s("M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3 3-7Z");
      case "pdf": return s("M7 3h7l3 3v15H7V3Zm7 0v3h3M9 11h6M9 15h6");
      case "image": return s("M4 6h16v12H4V6Zm4 8 3-3 4 4 2-2 3 3");
      case "code": return s("M9 8 6 12l3 4M15 8l3 4-3 4M13 7l-2 10");
      case "ideas": return s("M12 2a7 7 0 0 0-4 12c.7.6 1 1.2 1 2v1h6v-1c0-.8.3-1.4 1-2A7 7 0 0 0 12 2Zm-2 20h4");
      case "checklist": return s("M6 7h12M6 12h12M6 17h12M4 7l1 1 2-2M4 12l1 1 2-2M4 17l1 1 2-2");
      case "tools": return s("M21 16v-2l-2-1-1-2 1-2 2-1V6l-2-1-2 1-2-1-1-2H9L8 5 6 6 4 5 3 6v2l2 1 1 2-1 2-2 1v2l2 1 2-1 2 1 1 2h6l1-2 2-1 2 1 2-1Z");
      case "compare": return s("M10 6h10M10 12h10M10 18h10M4 7h2M4 13h2M4 19h2");
    }
  }
}