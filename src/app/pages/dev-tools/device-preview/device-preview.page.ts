import { Component, ElementRef, afterNextRender, computed, inject, signal, viewChild, DestroyRef } from "@angular/core";
import { DomSanitizer, SafeResourceUrl } from "@angular/platform-browser";

type Kind = "phone" | "tablet" | "screen";
type Device = { id: string; name: string; w: number; h: number; kind: Kind };

const DEVICES: Device[] = [
  { id: "small", name: "Small phone", w: 360, h: 640, kind: "phone" },
  { id: "android", name: "Android phone", w: 360, h: 800, kind: "phone" },
  { id: "iphone", name: "iPhone size", w: 390, h: 844, kind: "phone" },
  { id: "large", name: "Large phone", w: 430, h: 932, kind: "phone" },
  { id: "tablet", name: "Tablet", w: 768, h: 1024, kind: "tablet" },
  { id: "tablet-l", name: "Large tablet", w: 1024, h: 1366, kind: "tablet" },
  { id: "laptop", name: "Laptop", w: 1366, h: 768, kind: "screen" },
  { id: "desktop", name: "Desktop", w: 1920, h: 1080, kind: "screen" },
];
const BEZEL: Record<Kind, number> = { phone: 12, tablet: 18, screen: 14 };

/** Turns what was typed into a web address, or null. Only http and https are ever framed. */
export function toWebAddress(typed: string): URL | null {
  let text = typed.trim();
  if (!text || /\s/.test(text)) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) {
    const local = /^(localhost|127\.|192\.168\.|10\.|\[::1\])/i.test(text);
    text = (local ? "http://" : "https://") + text;
  }
  try {
    const u = new URL(text);
    const ok = (u.protocol === "http:" || u.protocol === "https:") && (u.hostname.includes(".") || u.hostname === "localhost" || u.hostname.startsWith("["));
    return ok ? u : null;
  } catch {
    return null;
  }
}

const isLocalhost = (u: URL) => u.hostname === "localhost" || u.hostname === "[::1]" || u.hostname.startsWith("127.");

@Component({
  selector: "app-device-preview-page",
  standalone: true,
  templateUrl: "./device-preview.page.html",
  styleUrls: ["./device-preview.page.scss"],
})
export class DevicePreviewPage {
  private readonly sanitizer = inject(DomSanitizer);
  private readonly wrap = viewChild<ElementRef<HTMLElement>>("wrap");
  private readonly stage = viewChild<ElementRef<HTMLElement>>("stage");

  readonly devices = DEVICES;
  readonly typed = signal("");
  readonly error = signal("");
  readonly note = signal("");
  readonly copied = signal(false);
  /** the settings form: folds away so the preview gets the room */
  readonly open = signal(true);
  readonly full = signal(false);
  readonly wide = signal(false);
  readonly deviceId = signal("iphone");
  readonly landscape = signal(false);
  readonly compare = signal(false);
  readonly customW = signal(375);
  readonly customH = signal(700);
  readonly loaded = signal<{ href: string; safe: SafeResourceUrl } | null>(null);
  readonly reloads = signal(0);
  private readonly stageWidth = signal(360);
  private readonly viewHeight = signal(800);

  readonly deviceName = computed(() => this.compare() ? "3 devices" : DEVICES.find((d) => d.id === this.deviceId())?.name ?? "Custom size");
  readonly canRotate = computed(() => this.compare() || !["laptop", "desktop"].includes(this.deviceId()));
  readonly address = computed(() => this.loaded()?.href.replace(/^https?:\/\//, "").replace(/\/$/, "") ?? "");

  /** what is on the stage, each drawn at its real CSS size and then scaled to fit */
  readonly frames = computed(() => {
    const turned = this.landscape();
    const many = this.compare();
    const width = this.stageWidth();
    // room left once the header, the bars and the caption are taken off
    const chrome = this.full() ? 100 : this.wide() ? 205 : 215;
    const tall = Math.max(360, this.viewHeight() - chrome);
    const list: Device[] = many
      ? DEVICES.filter((d) => d.id === "iphone" || d.id === "tablet" || d.id === "laptop")
      : [
          this.deviceId() === "custom"
            ? { id: "custom", name: "Custom size", w: this.customW(), h: this.customH(), kind: "phone" as Kind }
            : DEVICES.find((d) => d.id === this.deviceId())!,
        ];
    return list.map((d) => {
      const rotate = turned && d.kind !== "screen";
      const w = rotate ? d.h : d.w;
      const h = rotate ? d.w : d.h;
      const pad = BEZEL[d.kind];
      const scale = Math.min(1, width / (w + pad * 2), (many && !this.full() ? Math.min(tall, 560) : tall) / (h + pad * 2));
      return {
        key: many ? d.id : "one",
        name: d.name, kind: d.kind, w, h, pad, scale,
        boxW: Math.floor((w + pad * 2) * scale),
        boxH: Math.ceil((h + pad * 2) * scale),
      };
    });
  });

  constructor() {
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      const el = this.stage()?.nativeElement;
      if (!el) return;
      const measure = () => {
        this.stageWidth.set(el.clientWidth || 360);
        this.viewHeight.set(window.innerHeight);
        this.wide.set(window.matchMedia("(min-width: 1100px)").matches);
      };
      measure();
      const watch = new ResizeObserver(measure);
      watch.observe(el);
      const esc = (e: KeyboardEvent) => e.key === "Escape" && this.setFull(false);
      window.addEventListener("resize", measure);
      window.addEventListener("keydown", esc);
      destroy.onDestroy(() => {
        watch.disconnect();
        window.removeEventListener("resize", measure);
        window.removeEventListener("keydown", esc);
        this.setFull(false);
      });
      // a shared link only fills the box; the visitor decides whether to open it
      const shared = new URLSearchParams(location.search).get("url");
      if (shared && toWebAddress(shared)) this.typed.set(shared);
    });
  }

  show(event?: Event): void {
    event?.preventDefault();
    this.error.set("");
    this.note.set("");
    const u = toWebAddress(this.typed());
    if (!u) {
      this.error.set("Enter a website address, for example example.com or localhost:4200");
      return;
    }
    if (u.protocol === "http:" && location.protocol === "https:") {
      if (!isLocalhost(u)) {
        this.error.set("Browsers block http:// pages inside a secure site. Use an https:// address, or localhost on this computer.");
        return;
      }
      this.note.set("Showing a site on this computer. If it stays blank, allow local network access when the browser asks, or use Chrome, Edge or Firefox.");
    }
    this.typed.set(u.href);
    this.loaded.set({ href: u.href, safe: this.sanitizer.bypassSecurityTrustResourceUrl(u.href) });
    this.reloads.update((n) => n + 1);
    // on a phone, get the form out of the way once there is something to look at
    if (!this.wide() && !this.note()) {
      this.open.set(false);
      setTimeout(() => this.wrap()?.nativeElement.scrollIntoView({ block: "start", behavior: "smooth" }), 60);
    }
  }

  setFull(on: boolean): void {
    this.full.set(on);
    document.body.style.overflow = on ? "hidden" : "";
  }

  reload(): void {
    this.reloads.update((n) => n + 1);
  }

  trySample(): void {
    this.typed.set(location.origin);
    this.show();
  }

  pick(id: string): void {
    if (id === "compare") {
      this.compare.set(true);
      return;
    }
    this.compare.set(false);
    this.deviceId.set(id);
    if (id === "laptop" || id === "desktop") this.landscape.set(false);
  }

  setSize(which: "w" | "h", value: string): void {
    const n = Math.round(Number(value));
    if (!Number.isFinite(n)) return;
    const size = Math.max(240, Math.min(2560, n));
    (which === "w" ? this.customW : this.customH).set(size);
  }

  async share(): Promise<void> {
    const u = this.loaded();
    if (!u) return;
    const link = `${location.origin}${location.pathname}?url=${encodeURIComponent(u.href)}`;
    try {
      if (navigator.share) await navigator.share({ title: "Device preview", url: link });
      else {
        await navigator.clipboard.writeText(link);
        this.copied.set(true);
        setTimeout(() => this.copied.set(false), 2000);
      }
    } catch {
      /* the share sheet was closed */
    }
  }
}
