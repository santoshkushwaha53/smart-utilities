// =========================================================
// FILE: src/app/pages/tools/audio-video-studio/audio-video-studio.page.ts
// (FULL REPLACE) — Audio + Video Studio Hub (mobile-first)
// =========================================================

import { CommonModule } from "@angular/common";
import { Component, computed, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterModule } from "@angular/router";

import { AUDIO_VIDEO_TOOLS, AvCategory, AvTool } from "./audio-video-studio.registry";

type RecentItem = {
  name: string;
  size: number;
  type: string;
  lastModified: number;
  when: number;
};

const RECENTS_KEY = "suai_av_recents_v1";

@Component({
  standalone: true,
  selector: "app-audio-video-studio",
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: "./audio-video-studio.page.html",
  styleUrls: ["./audio-video-studio.page.scss"],
})
export class AudioVideoStudioPage {
  q = signal("");
  active = signal<AvCategory | "all">("all");

  get qModel(): string {
    return this.q();
  }
  set qModel(v: string) {
    this.q.set(v);
  }

  recents = signal<RecentItem[]>(this.loadRecents());

  trackRecent = (_: number, r: RecentItem) => `${r.name}-${r.when}`;

  tools = signal<AvTool[]>(AUDIO_VIDEO_TOOLS);

  filtered = computed(() => {
    const q = this.q().trim().toLowerCase();
    const cat = this.active();

    return this.tools().filter((t) => {
      const catOk = cat === "all" ? true : t.category === cat;
      if (!catOk) return false;
      if (!q) return true;

      return (
        t.title.toLowerCase().includes(q) ||
        t.desc.toLowerCase().includes(q) ||
        t.slug.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        (t.badges || []).some(b => b.toLowerCase().includes(q))
      );
    });
  });

  quick = computed(() => {
    const all = this.tools();

    const featured = all.find((t) => t.slug === "video-editor");
    const daily = all.filter((t) => (t.badges || []).includes("Daily") && t.slug !== "video-editor");

    return [featured, ...daily].filter(Boolean).slice(0, 4) as AvTool[];
  });

  featuredTool = computed(() => this.tools().find(t => t.slug === "resize-aspect") || null);

  setCat(c: AvCategory | "all") {
    this.active.set(c);
  }

  addRecentFromFile(file: File) {
    const item: RecentItem = {
      name: file.name,
      size: file.size,
      type: file.type || "unknown",
      lastModified: file.lastModified || Date.now(),
      when: Date.now(),
    };

    const next = [item, ...this.recents()]
      .filter((x, idx, arr) =>
        idx === arr.findIndex((y) => y.name === x.name && y.size === x.size)
      )
      .slice(0, 12);

    this.recents.set(next);
    localStorage.setItem(RECENTS_KEY, JSON.stringify(next));
  }

  clearRecents() {
    this.recents.set([]);
    localStorage.removeItem(RECENTS_KEY);
  }

  private loadRecents(): RecentItem[] {
    try {
      const raw = localStorage.getItem(RECENTS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  fmtBytes(n: number): string {
    if (!Number.isFinite(n) || n <= 0) return "0 B";
    const units = ["B", "KB", "MB", "GB"];
    let v = n;
    let i = 0;
    while (v >= 1024 && i < units.length - 1) {
      v = v / 1024;
      i++;
    }
    const digits = i <= 1 ? 0 : 1;
    return `${v.toFixed(digits)} ${units[i]}`;
  }

  fmtWhen(ms: number): string {
    const d = new Date(ms);
    return d.toLocaleString();
  }
}