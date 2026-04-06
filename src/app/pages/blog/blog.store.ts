import { Injectable, computed, signal } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { firstValueFrom } from "rxjs";
import { environment } from "../../../environments/environment";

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
    p: string[];
    bullets?: string[];
  }>;

  faq?: Array<{ q: string; a: string }>;
};

const CACHE_KEY = "su_blog_cache_v5"; // bump version to kill old cache
const CACHE_TTL = 30 * 60 * 1000;
const API = `${environment.apiBase}/api/blog`;
const SITE = "smartutilitiesai";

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
      const raw = sessionStorage.getItem(CACHE_KEY);
      if (raw) {
        const { ts, topics, posts } = JSON.parse(raw);
        if (Date.now() - ts < CACHE_TTL) {
          this.topicsSig.set(this.dedupeTopics(topics || []));
          this.postsSig.set(this.normalizePosts(posts || []));
          this.loadedSig.set(true);
          return;
        }
      }
    } catch {}

    await this._fetchFromApi();
  }

  private normalizePosts(list: BlogPost[]) {
    return this.dedupePosts(
      (list || []).filter((p) => p?.slug && p.published !== false)
    ).sort((a, b) => (b.publishedAt || "").localeCompare(a.publishedAt || ""));
  }

  private async _fetchFromApi() {
    try {
      const [topics, posts] = await Promise.all([
        firstValueFrom(this.http.get<BlogTopic[]>(`${API}/topics?siteId=${SITE}`)),
        firstValueFrom(this.http.get<BlogPost[]>(`${API}/posts/all?siteId=${SITE}`)),
      ]);

      const cleanTopics = this.dedupeTopics(topics || []).sort(
        (a, b) => (a.order ?? 0) - (b.order ?? 0)
      );
      const cleanPosts = this.normalizePosts(posts || []);

      this.topicsSig.set(cleanTopics);
      this.postsSig.set(cleanPosts);
      this.loadedSig.set(true);

      try {
        sessionStorage.setItem(
          CACHE_KEY,
          JSON.stringify({
            ts: Date.now(),
            topics: cleanTopics,
            posts: cleanPosts,
          })
        );
      } catch {}
    } catch {
      await this._fetchFromStaticJson();
    }
  }

  private async _fetchFromStaticJson() {
    try {
      const [topics, posts] = await Promise.all([
        firstValueFrom(this.http.get<BlogTopic[]>("/assets/blog/blog-topics.json")),
        firstValueFrom(this.http.get<BlogPost[]>("/assets/blog/blog-posts.json")),
      ]);

      const cleanTopics = this.dedupeTopics(topics || []).sort(
        (a, b) => (a.order ?? 0) - (b.order ?? 0)
      );
      const cleanPosts = this.normalizePosts(posts || []);

      this.topicsSig.set(cleanTopics);
      this.postsSig.set(cleanPosts);
    } finally {
      this.loadedSig.set(true);
    }
  }

  async refresh() {
    try {
      sessionStorage.removeItem(CACHE_KEY);
    } catch {}

    this.loadedSig.set(false);
    this.topicsSig.set([]);
    this.postsSig.set([]);

    await this._fetchFromApi();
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