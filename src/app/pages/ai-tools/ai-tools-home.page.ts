import { CommonModule } from "@angular/common";
import { Component, HostListener, signal, ViewEncapsulation } from "@angular/core";
import { RouterModule } from "@angular/router";

type AccentTone = "blue" | "purple" | "green" | "orange" | "pink" | "cyan";
type ViewMode = "card" | "list";
type ToolCategory =
  | "Video"
  | "Image"
  | "Career"
  | "Developer"
  | "Creator"
  | "Business"
  | "Writing"
  | "Social";

type AiToolCard = {
  id: string;
  title: string;
  slug: string;
  emoji: string;
  desc: string;
  category: ToolCategory;
  accent: AccentTone;
};

@Component({
  selector: "app-ai-tools-home",
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: "./ai-tools-home.page.html",
  styleUrl: "./ai-tools-home.page.scss",
  encapsulation: ViewEncapsulation.None,
})
export class AiToolsHomePage {
  readonly selectedView = signal<ViewMode>(this.getDefaultView());
  private userChangedView = false;

  readonly tools: AiToolCard[] = [
    {
      id: "video-prompt-generator",
      title: "AI Video Prompt Generator",
      slug: "/ai-tools/video-prompt-generator",
      emoji: "🎬",
      desc: "Create prompts for cinematic scenes, reels, shorts, ads, storytelling clips, and motion-based creative videos.",
      category: "Video",
      accent: "purple",
    },
    {
      id: "image-prompt-generator",
      title: "AI Image Prompt Generator",
      slug: "/ai-tools/image-prompt-generator",
      emoji: "🖼️",
      desc: "Generate polished prompts for posters, thumbnails, portraits, logos, social visuals, and festive designs.",
      category: "Image",
      accent: "pink",
    },
    {
      id: "ats-resume-builder",
      title: "ATS Resume Builder",
      slug: "/ai-tools/ats-resume-builder",
      emoji: "🧾",
      desc: "Create ATS-friendly resumes, choose templates, analyze uploaded resumes, and export polished PDF or Word files.",
      category: "Career",
      accent: "blue",
    },
    {
      id: "resume-prompt-generator",
      title: "AI Resume Prompt Generator",
      slug: "/ai-tools/resume-prompt-generator",
      emoji: "📄",
      desc: "Build prompts for ATS resumes, role-based bullets, summaries, cover letters, and job-description matching.",
      category: "Career",
      accent: "blue",
    },
    {
      id: "sql-prompt-generator",
      title: "AI SQL Prompt Generator",
      slug: "/ai-tools/sql-prompt-generator",
      emoji: "🧠",
      desc: "Turn business logic into better prompts for SQL queries, joins, stored procedures, fixes, and optimization.",
      category: "Developer",
      accent: "green",
    },
    {
      id: "youtube-script-prompt-generator",
      title: "AI YouTube Script Prompt Generator",
      slug: "/ai-tools/youtube-script-prompt-generator",
      emoji: "▶️",
      desc: "Generate prompts for YouTube titles, hooks, intros, scripts, descriptions, CTAs, and channel content ideas.",
      category: "Creator",
      accent: "orange",
    },
    {
      id: "thumbnail-prompt-generator",
      title: "AI Thumbnail Prompt Generator",
      slug: "/ai-tools/thumbnail-prompt-generator",
      emoji: "📸",
      desc: "Generate stronger prompts for thumbnails, banners, cover art, preview cards, and visual click boosters.",
      category: "Image",
      accent: "cyan",
    },
    {
      id: "product-description-prompt-generator",
      title: "AI Product Description Prompt Generator",
      slug: "/ai-tools/product-description-prompt-generator",
      emoji: "🛍️",
      desc: "Create prompts for product descriptions, features, bullet points, benefits, and SEO-focused e-commerce copy.",
      category: "Business",
      accent: "orange",
    },
    {
      id: "blog-prompt-generator",
      title: "AI Blog Prompt Generator",
      slug: "/ai-tools/blog-prompt-generator",
      emoji: "✍️",
      desc: "Build prompts for article outlines, blog sections, FAQs, intros, conclusions, and long-form SEO content.",
      category: "Writing",
      accent: "blue",
    },
   {
  id: "social-caption-prompt-generator",
  title: "AI Social Caption Prompt Generator",
  slug: "/ai-tools/ai-social-post-caption-generator",
  emoji: "💬",
  desc: "Generate prompts for social captions, festive messages, hooks, hashtags, LinkedIn posts, and multi-platform copy.",
  category: "Social",
  accent: "pink",
},
    {
      id: "meeting-notes-prompt-generator",
      title: "AI Meeting Notes Prompt Generator",
      slug: "/ai-tools/meeting-notes-prompt-generator",
      emoji: "📝",
      desc: "Generate prompts for meeting summaries, MOM, decisions, action items, blockers, and cleanup of rough notes.",
      category: "Business",
      accent: "green",
    },
    {
      id: "ai-tool-finder",
      title: "AI Tools Finder",
      slug: "/ai-tools/ai-tool-finder",
      emoji: "📝",
      desc: "Help users choose the best AI tool for writing, coding, images, video, research, study, and business tasks.'.",
      category: "Business",
      accent: "green",
    },
  ];

  markViewChanged(view: ViewMode): void {
    this.userChangedView = true;
    this.selectedView.set(view);
  }

  trackByTool(_: number, item: AiToolCard): string {
    return item.id;
  }

  @HostListener("window:resize")
  onResize(): void {
    if (!this.userChangedView) {
      this.selectedView.set(this.getDefaultView());
    }
  }

  private getDefaultView(): ViewMode {
    if (typeof window === "undefined") return "card";
    return window.innerWidth <= 640 ? "list" : "card";
  }
}
