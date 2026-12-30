import { CommonModule } from "@angular/common";
import { Component, computed, inject, signal } from "@angular/core";
import { RouterModule } from "@angular/router";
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

  q = signal("");
  activeTopic = signal<string>("all");

  topics = computed(() => this.store.topics());
  posts = computed(() => this.store.posts());

  async ngOnInit() {
    await this.store.ensureLoaded();
  }

  // Base list for public UI
  visiblePosts = computed(() =>
    this.posts().filter((p) => p.published !== false)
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

  // Topic pills
  topicPills = computed(() =>
    this.topics().filter((t) => this.visiblePosts().some((p) => p.topicId === t.id))
  );

  // Counters
  postsCount = computed(() => this.filtered().length);

  setTopic(id: string) {
    this.activeTopic.set(id);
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