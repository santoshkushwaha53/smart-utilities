import { Component, ElementRef, HostListener, inject, signal, viewChild } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from "@angular/router";
import { filter } from "rxjs";

import { ThemeService } from "../../core/theme.service";
import { PwaService } from "../../core/pwa/pwa.service";
import { IconComponent } from "../ui/icon";
import { searchTools, type SearchHit } from "../ui/tool-search";
import { TOOLS_CATALOG } from "../tools-catalog";

const MAIN = [
  { title: "PDF", path: "/tools/pdf", icon: "pdf" },
  { title: "Images", path: "/tools/image-tools", icon: "image" },
  { title: "Audio and video", path: "/tools/audio-video-studio", icon: "video" },
  { title: "Office", path: "/tools/office-tools", icon: "office" },
  { title: "Calculators", path: "/tools/calculators", icon: "calc" },
  { title: "Developer", path: "/dev-tools", icon: "code" },
];

@Component({
  selector: "app-header",
  standalone: true,
  imports: [RouterLink, RouterLinkActive, IconComponent],
  templateUrl: "./header.html",
  styleUrl: "./header.scss",
})
export class HeaderComponent {
  private router = inject(Router);
  private themeSvc = inject(ThemeService);
  readonly pwa = inject(PwaService);

  readonly main = MAIN;
  readonly more = [
    ...TOOLS_CATALOG.filter((t) => !MAIN.some((m) => m.path === t.path)).map((t) => ({ title: t.title, path: t.path })),
    { title: "All tools", path: "/tools" },
  ];

  readonly theme = toSignal(this.themeSvc.theme$, { initialValue: this.themeSvc.current });
  readonly moreOpen = signal(false);
  readonly searchOpen = signal(false);
  readonly results = signal<SearchHit[]>([]);
  readonly query = signal("");
  readonly active = signal(0);
  readonly installHint = signal("");
  private readonly input = viewChild<ElementRef<HTMLInputElement>>("q");

  readonly isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

  constructor() {
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => {
      this.moreOpen.set(false);
      this.closeSearch();
    });
  }

  toggleTheme(): void {
    this.themeSvc.toggle();
  }

  openSearch(): void {
    this.moreOpen.set(false);
    this.searchOpen.set(true);
    setTimeout(() => this.input()?.nativeElement.focus());
  }

  closeSearch(): void {
    this.searchOpen.set(false);
    this.query.set("");
    this.results.set([]);
  }

  search(value: string): void {
    this.query.set(value);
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
      ev.preventDefault();
      this.go(list[this.active()].path);
    }
  }

  go(path: string): void {
    this.closeSearch();
    this.router.navigateByUrl(path);
  }

  async install(): Promise<void> {
    const result = await this.pwa.promptInstall();
    if (result === "accepted") return this.installHint.set("Install started.");
    this.installHint.set(
      this.pwa.platform() === "ios"
        ? "In Safari, tap Share, then Add to Home Screen."
        : "Use your browser menu and choose Install app."
    );
  }

  reload(): void {
    const done = () => location.reload();
    if ("caches" in window) {
      caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))).finally(done);
    } else {
      done();
    }
  }

  @HostListener("document:keydown", ["$event"])
  onKey(ev: KeyboardEvent): void {
    const target = ev.target as HTMLElement | null;
    const typing = !!target && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable);
    if (ev.key === "Escape") {
      this.closeSearch();
      this.moreOpen.set(false);
    } else if (((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === "k") || (ev.key === "/" && !typing)) {
      ev.preventDefault();
      this.openSearch();
    }
  }
}
