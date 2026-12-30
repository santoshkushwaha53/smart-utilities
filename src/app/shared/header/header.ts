import { Component, ElementRef, HostListener, inject, signal, viewChild } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from "@angular/router";
import { filter } from "rxjs";

import { ThemeService } from "../../core/theme.service";
import { PwaService } from "../../core/pwa/pwa.service";
import { IconComponent } from "../ui/icon";
import { searchTools, type SearchHit } from "../ui/tool-search";

const MAIN = [
  { title: "PDF", short: "PDF", path: "/tools/pdf", icon: "pdf", tone: "pdf", sub: "Merge, split, sign" },
  { title: "Images", short: "Images", path: "/tools/image-tools", icon: "image", tone: "image", sub: "Edit and compress" },
  { title: "Audio and video", short: "Audio/Video", path: "/tools/audio-video-studio", icon: "video", tone: "av", sub: "Reels and clips" },
  { title: "Office", short: "Office", path: "/tools/office-tools", icon: "office", tone: "office", sub: "Excel, CSV, docs" },
  { title: "Calculators", short: "Calculators", path: "/tools/calculators", icon: "calc", tone: "calc", sub: "Money and daily" },
  { title: "Developer", short: "Developer", path: "/dev-tools", icon: "code", tone: "dev", sub: "JSON, code, data" },
];

const l = (title: string, path: string, icon: string, short = title) => ({ title, path, icon, short });
const GROUPS = [
  { title: "Create", links: [l("QR code", "/tools/qr-code", "qr"), l("Barcode", "/barcode", "barcode"), l("AI tools", "/ai-tools", "sparkle")] },
  { title: "Files and sharing", links: [
    l("File converter", "/tools/file-conversion", "rotate", "Convert"), l("Compare files", "/tools/file-comparator", "split", "Compare"), l("Device share", "/tools/local-share", "upload"),
    l("Screen share", "/screen-share", "screen"), l("Private messenger", "/private-messenger", "chat", "Messenger"), l("Camera monitor", "/live-camera-monitor", "camera", "Camera"),
  ] },
  { title: "Check and live", links: [
    l("Security tools", "/tools/security", "lock", "Security"), l("Web trust", "/tools/web-trust", "shield"), l("Currency rates", "/tools/calculators/currency-converter-forecast", "money", "Currency"),
    l("Gold and silver", "/finance/gold-silver-live-rates", "coin", "Gold rate"), l("Car parking", "/tools/car", "car", "Parking"), l("All tools", "/tools", "grid"),
  ] },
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
  readonly groups = GROUPS;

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

  // Tapping the page you are already on fires no NavigationEnd, so close here too.
  closeOnLink(ev: Event): void {
    const link = (ev.target as HTMLElement).closest("a");
    if (!link) return;
    this.moreOpen.set(false);
    this.closeSearch();
    if (link.getAttribute("href") === this.router.url) window.scrollTo({ top: 0, behavior: "smooth" });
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
      // only the site's own copies; downloaded voice and speech models stay on the device
      caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("suai-")).map((k) => caches.delete(k)))).finally(done);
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
