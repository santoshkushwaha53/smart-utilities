import { CommonModule } from "@angular/common";
import { Component, computed, inject, signal } from "@angular/core";
import { RouterModule, Router } from "@angular/router";
import { FormsModule } from "@angular/forms";
import { BlogStore, BlogPost, BlogTopic } from "./blog.store";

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

  topics = computed(() => this.store.topics());
  posts = computed(() => this.store.posts());

  async ngOnInit() {
    await this.store.ensureLoaded();
  }

  // ✅ featured posts
  featured = computed(() => this.posts().filter((p) => !!p.featured));

  // ✅ filtered posts (by topic + search)
  filtered = computed(() => {
    const needle = (this.q() || "").trim().toLowerCase();
    const topic = this.activeTopic();

    return this.posts().filter((p) => {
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

  // ✅ IMPORTANT: When showing featured section, remove featured from normal list (avoid duplicates)
  normalList = computed(() => {
    const topic = this.activeTopic();
    const list = this.filtered();

    // if user selected "featured", show only featured list (no normal list)
    if (topic === "featured") return [];

    // if we're on "all", we show featured block + normal block -> remove featured from normal
    if (topic === "all") return list.filter((p) => !p.featured);

    // if user selected a specific topic, show all matches (even if featured) in one list
    return list;
  });

  // ✅ topic pills: remove "all" and "featured" from JSON pills (you already render those manually)
  topicPills = computed(() =>
    this.topics().filter((t) => t.id !== "featured" && t.id !== "all")
  );

  setTopic(id: string) {
    this.activeTopic.set(id);
  }

  openPost(p: BlogPost) {
    this.store.setCurrent(p.slug);
    this.router.navigate(["/blog", p.slug]);
  }

  // ✅ Counters for UI
  postsCount = computed(() => this.filtered().length);

  // count unique topics within current filtered list
  topicsCount = computed(() => {
    const set = new Set(this.filtered().map((p) => p.topicId));
    return set.size;
  });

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
  // ✅ add inside BlogPage class
isRefreshing = signal(false);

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


}
