import { CommonModule } from "@angular/common";
import { Component, computed, effect, inject, signal } from "@angular/core";
import { ActivatedRoute, RouterModule } from "@angular/router";
import { Meta, Title } from "@angular/platform-browser";
import { BlogStore, BlogPost, BlogTopic } from "./blog.store";

@Component({
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: "./blog-post.page.html",
  styleUrl: "./blog-post.page.scss",
})
export class BlogPostPage {
  private route = inject(ActivatedRoute);
  private title = inject(Title);
  private meta = inject(Meta);
  private store = inject(BlogStore);

  // TODO: replace with your real domain
  baseUrl = "https://smartutilitiesai.com";

  // For right-rail search
  railQuery = signal("");

  slug = computed(() => this.route.snapshot.paramMap.get("slug") || "");

  post = computed<BlogPost | null>(() => this.store.getPostBySlug(this.slug()));
  topic = computed<BlogTopic | null>(() => {
    const p = this.post();
    return p ? this.store.getTopicById(p.topicId) : null;
  });

  // load JSON on entry (works on refresh & direct open)
  constructor() {
    this.store.ensureLoaded();

    effect(() => {
      const p = this.post();
      if (p) this.applySeo(p);
    });
  }

  // -------- SEO --------
  private applySeo(p: BlogPost) {
    const url = `${this.baseUrl}/blog/${p.slug}`;

    this.title.setTitle(p.seoTitle || p.title);

    this.meta.updateTag({ name: "description", content: p.seoDescription || p.subtitle || "" });
    this.meta.updateTag({ name: "keywords", content: (p.keywords || []).join(", ") });
    this.meta.updateTag({ name: "robots", content: "index,follow,max-image-preview:large" });

    this.meta.updateTag({ property: "og:title", content: p.seoTitle || p.title });
    this.meta.updateTag({ property: "og:description", content: p.seoDescription || p.subtitle || "" });
    this.meta.updateTag({ property: "og:type", content: "article" });
    this.meta.updateTag({ property: "og:url", content: url });

    this.meta.updateTag({ name: "twitter:card", content: "summary_large_image" });
    this.meta.updateTag({ name: "twitter:title", content: p.seoTitle || p.title });
    this.meta.updateTag({ name: "twitter:description", content: p.seoDescription || p.subtitle || "" });
  }

  articleJsonLd = computed(() => {
    const p = this.post();
    if (!p) return "";
    const url = `${this.baseUrl}/blog/${p.slug}`;

    const data: any = {
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      headline: p.title,
      description: p.seoDescription || p.subtitle,
      datePublished: p.publishedAt,
      dateModified: p.updatedAt || p.publishedAt,
      mainEntityOfPage: { "@type": "WebPage", "@id": url },
      author: { "@type": "Organization", name: "SmartUtilitiesAI" },
      publisher: { "@type": "Organization", name: "SmartUtilitiesAI" },
      inLanguage: "en",
      keywords: (p.keywords || []).join(", "),
    };

    return JSON.stringify(data);
  });

  faqJsonLd = computed(() => {
    const p = this.post();
    if (!p?.faq?.length) return "";
    const data = {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: p.faq.map((x) => ({
        "@type": "Question",
        name: x.q,
        acceptedAnswer: { "@type": "Answer", text: x.a },
      })),
    };
    return JSON.stringify(data);
  });

  formatDate(iso: string): string {
    const [y, m, d] = (iso || "").split("-").map((x) => Number(x));
    if (!y || !m || !d) return iso;
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "2-digit" });
  }

  // -------- Rail: More articles + search --------
  moreArticles = computed(() => {
    const q = this.railQuery().trim().toLowerCase();
    const cur = this.post();
    const all = this.store.posts();

    const filtered = all.filter((x) => x.slug !== cur?.slug);

    if (!q) return filtered.slice(0, 8);

    return filtered
      .filter((x) => {
        const hay = `${x.title} ${x.subtitle} ${x.topicId} ${(x.keywords || []).join(" ")}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 10);
  });

  // -------- Share (END of article) --------
  shareUrl = computed(() => `${this.baseUrl}/blog/${this.slug()}`);
  shareText = computed(() => {
    const p = this.post();
    return p ? `${p.title} — ${p.subtitle}` : "SmartUtilitiesAI Blog";
  });

  async shareNative() {
    const p = this.post();
    if (!p) return;

    const data: any = {
      title: p.title,
      text: this.shareText(),
      url: this.shareUrl(),
    };

    try {
      if (navigator && (navigator as any).share) {
        await (navigator as any).share(data);
      } else {
        await this.copyLink();
      }
    } catch {
      // ignore
    }
  }

  async copyLink() {
    try {
      await navigator.clipboard.writeText(this.shareUrl());
    } catch {
      const ta = document.createElement("textarea");
      ta.value = this.shareUrl();
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
  }

  openShare(kind: "facebook" | "x" | "whatsapp") {
    const url = encodeURIComponent(this.shareUrl());
    const text = encodeURIComponent(this.shareText());

    let link = "";
    if (kind === "facebook") link = `https://www.facebook.com/sharer/sharer.php?u=${url}`;
    if (kind === "x") link = `https://twitter.com/intent/tweet?url=${url}&text=${text}`;
    if (kind === "whatsapp") link = `https://wa.me/?text=${text}%20${url}`;

    window.open(link, "_blank", "noopener,noreferrer");
  }

  // feedback CTA links (replace with your handles)
  fbUrl = "https://facebook.com/";
  igUrl = "https://instagram.com/";
  xUrl = "https://x.com/";
}
