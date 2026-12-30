import { CommonModule } from "@angular/common";
import { Component, computed, effect, inject, signal } from "@angular/core";
import { ActivatedRoute, RouterModule, Router } from "@angular/router";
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
  private router = inject(Router);
  private title = inject(Title);
  private meta = inject(Meta);
  private store = inject(BlogStore);

  baseUrl = "https://www.smartutilitiesai.com";
  railQuery = signal("");

  slug = computed(() => this.route.snapshot.paramMap.get("slug") || "");

  visiblePosts = computed(() =>
    this.store.posts().filter((p) => p.published !== false)
  );

  post = computed<BlogPost | null>(() => {
    const slug = this.slug();
    if (!slug) return null;

    const p = this.visiblePosts().find((x) => x.slug === slug) || null;
    return p?.published === false ? null : p;
  });

  topic = computed<BlogTopic | null>(() => {
    const p = this.post();
    return p ? this.store.getTopicById(p.topicId) : null;
  });

  constructor() {
    this.store.ensureLoaded();

    effect(() => {
      const p = this.post();

      if (p) {
        this.applySeo(p);
      } else {
        this.applyNotFoundSeo();
      }
    });
  }

  private applySeo(p: BlogPost) {
    const url = `${this.baseUrl}/blog/${p.slug}`;

    this.title.setTitle(p.seoTitle || p.title);

    this.meta.updateTag({
      name: "description",
      content: p.seoDescription || p.subtitle || "",
    });
    this.meta.updateTag({
      name: "keywords",
      content: (p.keywords || []).join(", "),
    });
    this.meta.updateTag({
      name: "robots",
      content: "index,follow,max-image-preview:large",
    });

    this.meta.updateTag({
      property: "og:title",
      content: p.seoTitle || p.title,
    });
    this.meta.updateTag({
      property: "og:description",
      content: p.seoDescription || p.subtitle || "",
    });
    this.meta.updateTag({
      property: "og:type",
      content: "article",
    });
    this.meta.updateTag({
      property: "og:url",
      content: url,
    });

    this.meta.updateTag({
      name: "twitter:card",
      content: "summary_large_image",
    });
    this.meta.updateTag({
      name: "twitter:title",
      content: p.seoTitle || p.title,
    });
    this.meta.updateTag({
      name: "twitter:description",
      content: p.seoDescription || p.subtitle || "",
    });
  }

  private applyNotFoundSeo() {
    this.title.setTitle("Blog Post Not Found | SmartUtilitiesAI");

    this.meta.updateTag({
      name: "description",
      content: "The requested blog post is not available.",
    });
    this.meta.updateTag({
      name: "keywords",
      content: "",
    });
    this.meta.updateTag({
      name: "robots",
      content: "noindex,nofollow",
    });

    this.meta.updateTag({
      property: "og:title",
      content: "Blog Post Not Found | SmartUtilitiesAI",
    });
    this.meta.updateTag({
      property: "og:description",
      content: "The requested blog post is not available.",
    });
    this.meta.updateTag({
      property: "og:type",
      content: "website",
    });
    this.meta.updateTag({
      property: "og:url",
      content: `${this.baseUrl}/blog`,
    });

    this.meta.updateTag({
      name: "twitter:card",
      content: "summary",
    });
    this.meta.updateTag({
      name: "twitter:title",
      content: "Blog Post Not Found | SmartUtilitiesAI",
    });
    this.meta.updateTag({
      name: "twitter:description",
      content: "The requested blog post is not available.",
    });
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
    return dt.toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "2-digit",
    });
  }

  moreArticles = computed(() => {
    const q = this.railQuery().trim().toLowerCase();
    const cur = this.post();
    const all = this.visiblePosts();

    const filtered = all.filter((x) => x.slug !== cur?.slug);

    if (!q) return filtered.slice(0, 8);

    return filtered
      .filter((x) => {
        const hay =
          `${x.title} ${x.subtitle} ${x.topicId} ${(x.keywords || []).join(" ")}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 10);
  });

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
    if (kind === "facebook") {
      link = `https://www.facebook.com/sharer/sharer.php?u=${url}`;
    }
    if (kind === "x") {
      link = `https://twitter.com/intent/tweet?url=${url}&text=${text}`;
    }
    if (kind === "whatsapp") {
      link = `https://wa.me/?text=${text}%20${url}`;
    }

    window.open(link, "_blank", "noopener,noreferrer");
  }

  goBackToBlog() {
    this.router.navigate(["/blog"]);
  }

  fbUrl = "https://facebook.com/";
  igUrl = "https://instagram.com/";
  xUrl = "https://x.com/";
}