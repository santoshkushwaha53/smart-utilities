import { CommonModule } from "@angular/common";
import { Component, computed, inject, signal } from "@angular/core";
import { RouterModule, Router } from "@angular/router";
import { FormsModule } from "@angular/forms";
import { BlogStore, BlogPost } from "./blog.store";

@Component({
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: "./blog.page.html",
  styleUrl: "./blog.page.scss",
})
export class BlogPage {
  private store = inject(BlogStore);
  private router = inject(Router);

  q = signal("");
  activeTopic = signal<string>("all");
  isRefreshing = signal(false);

  topics = computed(() => this.store.topics());
  posts = computed(() => this.store.posts());

  async ngOnInit() {
    await this.store.ensureLoaded();
  }

  // Base list for public UI
  visiblePosts = computed(() =>
    this.posts().filter((p) => p.published !== false)
  );

  // Featured posts
  featured = computed(() =>
    this.visiblePosts().filter((p) => !!p.featured)
  );

  // Filtered posts by topic + search
  filtered = computed(() => {
    const needle = (this.q() || "").trim().toLowerCase();
    const topic = this.activeTopic();

    return this.visiblePosts().filter((p) => {
      const matchTopic =
        topic === "all"
          ? true
          : topic === "featured"
            ? !!p.featured
            : p.topicId === topic;

      if (!matchTopic) return false;
      if (!needle) return true;

      const hay = `${p.title} ${p.subtitle} ${(p.keywords || []).join(" ")}`.toLowerCase();
      return hay.includes(needle);
    });
  });

  // Normal grid list
  normalList = computed(() => {
    const topic = this.activeTopic();
    const list = this.filtered();

    if (topic === "featured") return [];
    if (topic === "all") return list.filter((p) => !p.featured);

    return list;
  });

  // Topic pills
  topicPills = computed(() =>
    this.topics().filter((t) => t.id !== "featured" && t.id !== "all")
  );

  // Counters
  postsCount = computed(() => this.filtered().length);

  topicsCount = computed(() => {
    const set = new Set(this.filtered().map((p) => p.topicId));
    return set.size;
  });

  setTopic(id: string) {
    this.activeTopic.set(id);
  }

  openPost(p: BlogPost) {
    this.store.setCurrent(p.slug);
    this.router.navigate(["/blog", p.slug]);
  }

  async refreshBlog() {
    this.isRefreshing.set(true);
    try {
      await this.store.refresh();
      this.q.set("");
      this.activeTopic.set("all");
    } finally {
      this.isRefreshing.set(false);
    }
  }

  topicLabel(topicId: string): string {
    const t = this.topics().find((x) => x.id === topicId);
    return t?.title ?? "Blog";
  }

  topicIcon(topicId: string): string {
    const t = this.topics().find((x) => x.id === topicId);
    return t?.icon ?? "📝";
  }

  formatDate(iso: string): string {
    const [y, m, d] = (iso || "").split("-").map((n) => +n);
    if (!y || !m || !d) return iso;

    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "2-digit",
    });
  }

  trackBySlug = (_: number, p: BlogPost) => p.slug;
}