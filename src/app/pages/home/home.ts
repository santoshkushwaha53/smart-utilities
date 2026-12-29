import { Component, inject, signal } from "@angular/core";
import { Router, RouterLink } from "@angular/router";

import { IconComponent } from "../../shared/ui/icon";
import { searchTools, type SearchHit } from "../../shared/ui/tool-search";
import { TOOLS_CATALOG } from "../../shared/tools-catalog";

type Entry = { title: string; path: string; icon: string; tone: string; desc?: string };

const POPULAR: Entry[] = [
  { title: "Merge PDF", path: "/tools/pdf/merge", icon: "merge", tone: "tone-pdf" },
  { title: "Compress PDF", path: "/tools/pdf/compress", icon: "compress", tone: "tone-pdf" },
  { title: "PDF to Word", path: "/tools/pdf/pdf-to-word", icon: "pdf", tone: "tone-pdf" },
  { title: "Reel Maker", path: "/tools/audio-video-studio/resize-aspect", icon: "video", tone: "tone-av" },
  { title: "Remove background", path: "/tools/image-tools/remove-background/remove-bg", icon: "image", tone: "tone-image" },
  { title: "QR code", path: "/tools/qr-code", icon: "qr", tone: "tone-dev" },
];

const CATEGORIES: Entry[] = [
  { title: "PDF", desc: "Merge, split, convert, sign", path: "/tools/pdf", icon: "pdf", tone: "tone-pdf" },
  { title: "Images", desc: "Compress, resize, remove background", path: "/tools/image-tools", icon: "image", tone: "tone-image" },
  { title: "Audio and video", desc: "Reels, trim, convert, captions", path: "/tools/audio-video-studio", icon: "video", tone: "tone-av" },
  { title: "Office", desc: "Excel and CSV clean-up", path: "/tools/office-tools", icon: "office", tone: "tone-office" },
  { title: "Calculators", desc: "EMI, GST, salary", path: "/tools/calculators", icon: "calc", tone: "tone-calc" },
  { title: "Developer", desc: "JSON, XML, YAML formatters", path: "/dev-tools", icon: "code", tone: "tone-dev" },
];

@Component({
  standalone: true,
  selector: "app-home",
  imports: [RouterLink, IconComponent],
  templateUrl: "./home.html",
  styleUrls: ["./home.scss"],
})
export class HomeComponent {
  private router = inject(Router);

  readonly popular = POPULAR;
  readonly categories = CATEGORIES;
  readonly more = TOOLS_CATALOG.filter((t) => !CATEGORIES.some((c) => c.path === t.path));

  readonly query = signal("");
  readonly results = signal<SearchHit[]>([]);
  readonly active = signal(0);

  search(value: string): void {
    this.query.set(value.trim() ? value : "");
    this.results.set(searchTools(value));
    this.active.set(0);
  }

  searchKey(ev: KeyboardEvent): void {
    const list = this.results();
    if (ev.key === "ArrowDown") {
      ev.preventDefault();
      this.active.set(Math.min(this.active() + 1, list.length - 1));
    } else if (ev.key === "ArrowUp") {
      ev.preventDefault();
      this.active.set(Math.max(this.active() - 1, 0));
    } else if (ev.key === "Enter" && list[this.active()]) {
      this.router.navigateByUrl(list[this.active()].path);
    } else if (ev.key === "Escape") {
      this.query.set("");
    }
  }
}
