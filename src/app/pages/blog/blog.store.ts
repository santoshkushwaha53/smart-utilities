import { Injectable, computed, signal } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { firstValueFrom } from "rxjs";

export type Accent = "blue" | "pink" | "orange" | "cyan" | "purple" | "green";

export type BlogTopic = {
  id: string;
  title: string;
  icon: string;
  accent: Accent;
  order: number;
};

export type BlogPost = {
  slug: string;
  topicId: string;
  featured?: boolean;

  title: string;
  subtitle: string;
  author?: string;

  coverEmoji: string;
  accent: Accent;

  publishedAt: string;
  updatedAt?: string;
  readingMinutes: number;

  seoTitle: string;
  seoDescription: string;
  keywords: string[];

  quickSummary?: string;

  sections: Array<{
    h2: string;
    p: string[];
    bullets?: string[];
  }>;

  faq?: Array<{ q: string; a: string }>;
};

@Injectable({ providedIn: "root" })
export class BlogStore {
  private topicsSig = signal<BlogTopic[]>([]);
  private postsSig = signal<BlogPost[]>([]);
  private loadedSig = signal(false);

  // ✅ remembers what user clicked from blog home (no query param needed)
  private currentSlugSig = signal<string>("");

  topics = computed(() => this.topicsSig());
  posts = computed(() => this.postsSig());
  loaded = computed(() => this.loadedSig());

  currentSlug = computed(() => this.currentSlugSig());
  currentPost = computed(() => this.getPostBySlug(this.currentSlugSig()));

  constructor(private http: HttpClient) {}

  async ensureLoaded() {
    if (this.loadedSig()) return;

    // cache avoids reload duplicates
    const cached = sessionStorage.getItem("su_blog_cache_v2");
    if (cached) {
      try {
        const data = JSON.parse(cached);
        this.topicsSig.set(this.dedupeTopics(data.topics || []));
        this.postsSig.set(this.dedupePosts(data.posts || []));
        this.loadedSig.set(true);
        return;
      } catch {}
    }

    const [topics, posts] = await Promise.all([
      firstValueFrom(this.http.get<BlogTopic[]>("/assets/blog/blog-topics.json")),
      firstValueFrom(this.http.get<BlogPost[]>("/assets/blog/blog-posts.json")),
    ]);

    const cleanTopics = this.dedupeTopics(topics || []).sort(
      (a, b) => (a.order ?? 0) - (b.order ?? 0)
    );
    const cleanPosts = this.dedupePosts(posts || []).sort((a, b) =>
      (b.publishedAt || "").localeCompare(a.publishedAt || "")
    );

    this.topicsSig.set(cleanTopics);
    this.postsSig.set(cleanPosts);
    this.loadedSig.set(true);

    sessionStorage.setItem(
      "su_blog_cache_v2",
      JSON.stringify({ topics: cleanTopics, posts: cleanPosts })
    );
  }

  // ✅ THIS FIXES YOUR ERROR
  setCurrent(slug: string) {
    this.currentSlugSig.set(slug || "");
  }

  clearCurrent() {
    this.currentSlugSig.set("");
  }

  getTopicById(id: string) {
    return this.topicsSig().find((t) => t.id === id) || null;
  }

  getPostBySlug(slug: string) {
    return this.postsSig().find((p) => p.slug === slug) || null;
  }

  private dedupeTopics(list: BlogTopic[]) {
    const m = new Map<string, BlogTopic>();
    for (const t of list || []) {
      if (!t?.id) continue;
      if (!m.has(t.id)) m.set(t.id, t);
    }
    return Array.from(m.values());
  }

  private dedupePosts(list: BlogPost[]) {
    const m = new Map<string, BlogPost>();
    for (const p of list || []) {
      if (!p?.slug) continue;
      if (!m.has(p.slug)) m.set(p.slug, p);
    }
    return Array.from(m.values());
  }
  // ✅ add inside BlogStore class

async refresh() {
  // clear cache + reset signals
  try { sessionStorage.removeItem("su_blog_cache_v2"); } catch {}

  this.loadedSig.set(false);
  this.topicsSig.set([]);
  this.postsSig.set([]);

  await this.ensureLoaded();
}

}
