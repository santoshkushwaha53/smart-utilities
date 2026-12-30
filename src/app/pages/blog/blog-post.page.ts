import { CommonModule } from "@angular/common";
import { Component, DestroyRef, computed, effect, inject, signal } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { map } from "rxjs";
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

  baseUrl = "https://www.smartutilitiesai.com";
  railQuery = signal("");

  // follows the address, so moving from one article to another loads the next one
  slug = toSignal(this.route.paramMap.pipe(map((m) => m.get("slug") || "")), { initialValue: "" });

  visiblePosts = computed(() => this.store.posts());

  post = signal<BlogPost | null>(null);
  loading = signal(true);
  copied = signal(false);
  progress = signal(0);
  tocOpen = signal(false);

  onScroll() {
    const el = document.querySelector<HTMLElement>(".postPage .body");
    if (!el) return;
    const r = el.getBoundingClientRect();
    const total = r.height - window.innerHeight * 0.6;
    this.progress.set(total > 0 ? Math.min(100, Math.max(0, ((window.innerHeight * 0.4 - r.top) / total) * 100)) : 0);
  }

  goTo(i: number) {
    this.tocOpen.set(false);
    // scroll once the list has folded away, or the page moves under the target
    setTimeout(() => document.getElementById("s" + i)?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }

  related = computed(() => {
    const p = this.post();
    const others = this.visiblePosts().filter((x) => x.slug !== p?.slug);
    const same = others.filter((x) => x.topicId === p?.topicId);
    return [...same, ...others.filter((x) => !same.includes(x))].slice(0, 3);
  });

  topic = computed<BlogTopic | null>(() => {
    const p = this.post();
    return p ? this.store.getTopicById(p.topicId) : null;
  });

  constructor() {
    this.store.ensureLoaded();

    // the page may scroll inside the app frame, so listen in the capture phase
    const onScroll = () => this.onScroll();
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    inject(DestroyRef).onDestroy(() => document.removeEventListener("scroll", onScroll, { capture: true }));

    effect(async () => {
      const slug = this.slug();
      this.loading.set(true);
      this.post.set(null);
      const p = await this.store.loadPost(slug);
      if (slug !== this.slug()) return;
      this.post.set(p);
      this.loading.set(false);
      if (p) this.applySeo(p);
      else this.applyNotFoundSeo();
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
    document.querySelector('link[rel="canonical"]')?.setAttribute("href", url);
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

  shareLinks = computed(() => {
    const u = encodeURIComponent(this.shareUrl());
    const t = encodeURIComponent(this.post()?.title || "SmartUtilitiesAI");
    return [
      { name: "WhatsApp", href: `https://wa.me/?text=${t}%20${u}` },
      { name: "Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${u}` },
      { name: "X", href: `https://twitter.com/intent/tweet?text=${t}&url=${u}` },
      { name: "LinkedIn", href: `https://www.linkedin.com/sharing/share-offsite/?url=${u}` },
      { name: "Telegram", href: `https://t.me/share/url?url=${u}&text=${t}` },
      { name: "Reddit", href: `https://www.reddit.com/submit?url=${u}&title=${t}` },
      { name: "Email", href: `mailto:?subject=${t}&body=${u}` },
    ];
  });

  async shareNative() {
    const p = this.post();
    if (!p) return;
    try {
      if ((navigator as any).share) await (navigator as any).share({ title: p.title, url: this.shareUrl() });
      else await this.copyLink();
    } catch {
      // the reader closed the share sheet
    }
  }

  async copyLink() {
    try {
      await navigator.clipboard.writeText(this.shareUrl());
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    } catch {
      // clipboard blocked: the address bar still has the link
    }
  }
}
