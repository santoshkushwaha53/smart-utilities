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
  id?: string;
  slug: string;
  topicId: string;
  featured?: boolean;
  published?: boolean;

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
    p?: string[];
    bullets?: string[];
    steps?: string[];
    note?: { type: "tip" | "warn"; text: string };
    links?: { path: string; label: string }[];
    table?: { head: string[]; rows: string[][] };
    image?: { src: string; alt: string; caption: string; width: number; height: number };
  }>;

  cover?: string;
  thumb?: string;
  takeaways?: string[];
  pros?: string[];
  cons?: string[];
  tool?: { path: string; label: string };

  faq?: Array<{ q: string; a: string }>;
};

// Articles are JSON files: index.json lists them, posts/<slug>.json holds one article.
const BASE = "/assets/blog";

@Injectable({ providedIn: "root" })
export class BlogStore {
  private topicsSig = signal<BlogTopic[]>([]);
  private postsSig = signal<BlogPost[]>([]);
  private loadedSig = signal(false);
  private currentSlugSig = signal<string>("");

  topics = computed(() => this.topicsSig());
  posts = computed(() => this.postsSig());
  loaded = computed(() => this.loadedSig());
  currentSlug = computed(() => this.currentSlugSig());
  currentPost = computed(() => this.getPostBySlug(this.currentSlugSig()));

  constructor(private http: HttpClient) {}

  async ensureLoaded() {
    if (this.loadedSig()) return;

    try {
      const [topics, posts] = await Promise.all([
        firstValueFrom(this.http.get<BlogTopic[]>(`${BASE}/blog-topics.json`)),
        firstValueFrom(this.http.get<BlogPost[]>(`${BASE}/index.json`)),
      ]);
      this.topicsSig.set(this.dedupeTopics(topics || []).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)));
      // the list holds no article text; a page asks for that with loadPost()
      this.postsSig.set(this.dedupePosts((posts || []).map((p) => ({ ...p, sections: [] }))));
    } finally {
      this.loadedSig.set(true);
    }
  }

  /** downloads one article; null when there is no such published article */
  async loadPost(slug: string): Promise<BlogPost | null> {
    if (!/^[a-z0-9-]+$/.test(slug)) return null;
    try {
      const post = await firstValueFrom(this.http.get<BlogPost>(`${BASE}/posts/${slug}.json`));
      return post?.slug === slug && post.published !== false ? post : null;
    } catch {
      return null;
    }
  }

  async refresh() {
    this.loadedSig.set(false);
    await this.ensureLoaded();
  }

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
    const post = this.postsSig().find((p) => p.slug === slug) || null;
    return post?.published === false ? null : post;
  }

  private dedupeTopics(list: BlogTopic[]) {
    const m = new Map<string, BlogTopic>();
    for (const t of list || []) {
      if (t?.id && !m.has(t.id)) m.set(t.id, t);
    }
    return Array.from(m.values());
  }

  private dedupePosts(list: BlogPost[]) {
    const m = new Map<string, BlogPost>();
    for (const p of list || []) {
      if (p?.slug && !m.has(p.slug)) m.set(p.slug, p);
    }
    return Array.from(m.values());
  }
}