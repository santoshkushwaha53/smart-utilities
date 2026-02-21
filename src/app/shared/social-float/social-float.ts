import { CommonModule, DOCUMENT } from "@angular/common";
import {
  Component,
  ElementRef,
  Inject,
  OnDestroy,
  OnInit,
  ViewChild,
} from "@angular/core";
import { ActivatedRoute, NavigationEnd, Router } from "@angular/router";
import { filter } from "rxjs/operators";

type ShareJson = {
  global: {
    brand: string;
    defaultEmoji: string;
    defaultCta: string;
    defaultHashtags: string[];
    fallbackTitle: string;
    fallbackHook: string;

    // ✅ NEW (optional)
    template?: {
      style?: "pro" | "simple";
      includeHashtags?: boolean;     // default true
      includeBrandLine?: boolean;    // default true
      brandLine?: string;            // default: "— SmartUtilitiesAI • Runs locally • No uploads"
    };
  };

  routes: Array<{
    match?: string;
    matchPrefix?: string;
    iconKey?: string;     // ✅ NEW
    title?: string;
    hook?: string;
    cta?: string;
    hashtags?: string[];
  }>;
};


@Component({
  standalone: true,
  selector: "app-social-float",
  imports: [CommonModule],
  templateUrl: "./social-float.html",
  styleUrl: "./social-float.scss",
})
export class SocialFloatComponent implements OnInit, OnDestroy {
  @ViewChild("floatEl", { static: true }) floatEl!: ElementRef<HTMLElement>;
visible = true; // ✅ will control *ngIf
  // URL used for WA/X/Copy (full current URL)
  rawUrl = "";
  encUrl = "";

  // Clean URL used for Facebook sharer (no #hash)
  fbUrl = "";
  fbEncUrl = "";

  // JSON-based message for networks that support text
  rawText = "";
  encText = "";

  // drag offsets (px) applied on top of default middle-right
  dragX = 0;
  dragY = 0;

  private readonly storageKey = "suai_socialFloat_pos_v1";

  private dragging = false;
  private startClientX = 0;
  private startClientY = 0;
  private startX = 0;
  private startY = 0;

  private removeMove?: () => void;
  private removeUp?: () => void;

  private shareJson?: ShareJson;

  // avoid double builds
  private building = false;
  private lastBuiltUrl = "";

  constructor(private router: Router,  private ar: ActivatedRoute,@Inject(DOCUMENT) private doc: Document) {}

   ngOnInit(): void {
    this.restorePos();

    // initial + on route change
    this.applyVisibilityFromRoute();
    void this.buildShareMessage();

    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe(() => {
        this.applyVisibilityFromRoute();
        void this.buildShareMessage();
      });
  }
 private applyVisibilityFromRoute(): void {
    // get deepest active route
    let r: ActivatedRoute | null = this.ar;
    while (r?.firstChild) r = r.firstChild;

    const cfg = r?.snapshot?.data?.["socialFloat"];
    // default: show unless explicitly disabled
    this.visible = cfg?.enabled !== false;
  }
  ngOnDestroy(): void {
    this.detachWindowDragListeners();
  }

  // ===========================
  // CLICK GUARD: ensures message is ready BEFORE opening share link
  // ===========================
  async ensureFreshShare(ev: MouseEvent): Promise<void> {
    // if async build is in progress or not ready, block navigation until built
    if (this.building || !this.encText || !this.encUrl || !this.fbEncUrl) {
      ev.preventDefault();
      ev.stopPropagation();
      await this.buildShareMessage();

      // after building, open the link manually (same target)
      const a = ev.currentTarget as HTMLAnchorElement | null;
      const href = a?.href;
      if (href) window.open(href, "_blank", "noopener,noreferrer");
    }
  }

  // ===========================
  // SHARE MESSAGE (JSON-based)
  // ===========================
  private async buildShareMessage(): Promise<void> {
    const current = this.doc.location.href;

    // prevent waste if same url already built
    if (this.lastBuiltUrl === current && this.encText && this.encUrl && this.fbEncUrl) return;

    this.building = true;
    try {
      // Full url (used for WA/X/Copy)
      this.rawUrl = current;
      this.encUrl = encodeURIComponent(this.rawUrl);

      // Clean url for Facebook (remove hash)
      this.fbUrl = this.getFacebookSafeUrl(current);
      this.fbEncUrl = encodeURIComponent(this.fbUrl);

      const json = await this.loadShareJson();
      const chosen = this.pickShareContent(json, this.rawUrl);

    // Compose viral message (with creative icon)
const title = chosen.title || this.fallbackTitle(json);
const hook = chosen.hook || this.fallbackHook(json);
const cta = chosen.cta || json.global.defaultCta || "Try it now:";

const iconKey = (chosen as any)?.iconKey as string | undefined;
const iconEmoji = this.iconEmoji(iconKey);

const brand = json.global?.template?.includeBrandLine
  ? `\n\n${json.global.template.brandLine || "— SmartUtilitiesAI • Runs locally • No uploads"}`
  : "";

const hashtags =
  (chosen.hashtags?.length ? chosen.hashtags : json.global.defaultHashtags) || [];
const hashLine = json.global?.template?.includeHashtags !== false && hashtags.length
  ? `\n\n${hashtags.join(" ")}`
  : "";

this.rawText =
  `${iconEmoji} ${title}\n` +
  `${hook}\n\n` +
  `${cta}\n${this.rawUrl}` +
  `${brand}` +
  `${hashLine}`;

      this.encText = encodeURIComponent(this.rawText);

      this.lastBuiltUrl = current;
    } finally {
      this.building = false;
    }
  }

  private getFacebookSafeUrl(url: string): string {
    try {
      const u = new URL(url);
      // FB sharer + crawler doesn’t like hash routes
      u.hash = "";
      return u.toString();
    } catch {
      // fallback: strip hash manually
      const i = url.indexOf("#");
      return i >= 0 ? url.slice(0, i) : url;
    }
  }
private iconEmoji(iconKey?: string): string {
  // Keep them fun but professional
  switch ((iconKey || "").toLowerCase()) {
    // QR
    case "qr": return "🔳";
    case "wifi": return "📶";
    case "upi": return "🇮🇳💸";
    case "whatsapp": return "💬";
    case "link":
    case "url": return "🔗";
    case "star":
    case "googlereview": return "⭐";

    // Dev tools
    case "code": return "🧑‍💻";
    case "braces": return "🧩";
    case "spark": return "✨";
    case "map":
    case "sitemap": return "🗺️";
    case "image":
    case "favicon": return "🧿";
    case "database":
    case "db": return "🗄️";
    case "terminal":
    case "sql": return "🧾";
    case "feather":
    case "pg": return "🐘";
    case "grid":
    case "mssql": return "🪟";
    case "search":
    case "explain": return "🔍";
    case "swap":
    case "jsontosql": return "🔁";

    // Image tools
    case "photo":
    case "imagetools": return "🖼️";
    case "crop":
    case "resize": return "📐";

    default:
      return "✨";
  }
}

  private async loadShareJson(): Promise<ShareJson> {
    if (this.shareJson) return this.shareJson;

    try {
      const res = await fetch("/assets/share/share-content.json", { cache: "force-cache" });
      if (!res.ok) throw new Error("share-content.json not found");
      this.shareJson = (await res.json()) as ShareJson;
      return this.shareJson;
    } catch {
      // Safe fallback (no break if file missing)
      this.shareJson = {
        global: {
          brand: "SmartUtilitiesAI",
          defaultEmoji: "✨",
          defaultCta: "Try it now (runs locally, privacy-first):",
          defaultHashtags: ["#SmartUtilitiesAI", "#PrivacyFirst", "#FreeTools"],
          fallbackTitle: "SmartUtilitiesAI — Privacy-first online tools",
          fallbackHook: "Fast, free, and runs locally in your browser (no uploads).",
        },
        routes: [],
      };
      return this.shareJson;
    }
  }

  private pickShareContent(json: ShareJson, url: string) {
    const path = this.safePathname(url);

    const exact = json.routes.find((r) => r.match && r.match === path);
    if (exact) return exact;

    const prefixes = json.routes
      .filter((r) => r.matchPrefix && path.startsWith(r.matchPrefix))
      .sort((a, b) => (b.matchPrefix!.length - a.matchPrefix!.length));

    return prefixes[0] || {};
  }

  private safePathname(url: string): string {
    try {
      return new URL(url).pathname;
    } catch {
      return this.router.url || "/";
    }
  }

  private fallbackTitle(json: ShareJson): string {
    const ogTitle = this.doc
      .querySelector('meta[property="og:title"]')
      ?.getAttribute("content")
      ?.trim();

    const h1 = this.doc.querySelector("h1")?.textContent?.trim();

    return ogTitle || h1 || json.global.fallbackTitle || "SmartUtilitiesAI";
  }

  private fallbackHook(json: ShareJson): string {
    const metaDesc = this.doc
      .querySelector('meta[name="description"]')
      ?.getAttribute("content")
      ?.trim();

    return metaDesc || json.global.fallbackHook || "Runs locally in your browser — no uploads.";
  }

  async copyLink(): Promise<void> {
    await this.buildShareMessage();

    const text = this.rawText || this.rawUrl;
    const win = this.doc.defaultView;
    const clipboard = win?.navigator?.clipboard;

    if (clipboard?.writeText) {
      await clipboard.writeText(text);
      return;
    }

    const ta = this.doc.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    this.doc.body.appendChild(ta);
    ta.select();
    this.doc.execCommand("copy");
    this.doc.body.removeChild(ta);
  }

  // ===========================
  // DRAG SUPPORT (handle only) - unchanged
  // ===========================
  onDragStart(ev: PointerEvent): void {
    if (ev.button !== 0 && ev.pointerType === "mouse") return;

    ev.preventDefault();
    ev.stopPropagation();

    this.dragging = true;
    this.startClientX = ev.clientX;
    this.startClientY = ev.clientY;
    this.startX = this.dragX;
    this.startY = this.dragY;

    try {
      (ev.target as HTMLElement)?.setPointerCapture?.(ev.pointerId);
    } catch {}

    this.attachWindowDragListeners();
  }

  private attachWindowDragListeners(): void {
    const win = this.doc.defaultView;
    if (!win) return;

    const move = (e: PointerEvent) => this.onDragMove(e);
    const up = (e: PointerEvent) => this.onDragEnd(e);

    win.addEventListener("pointermove", move, { passive: false });
    win.addEventListener("pointerup", up, { passive: true });
    win.addEventListener("pointercancel", up, { passive: true });

    this.removeMove = () => win.removeEventListener("pointermove", move as any);
    this.removeUp = () => {
      win.removeEventListener("pointerup", up as any);
      win.removeEventListener("pointercancel", up as any);
    };
  }

  private detachWindowDragListeners(): void {
    this.removeMove?.();
    this.removeUp?.();
    this.removeMove = undefined;
    this.removeUp = undefined;
  }

  private onDragMove(ev: PointerEvent): void {
    if (!this.dragging) return;

    ev.preventDefault();

    const dx = ev.clientX - this.startClientX;
    const dy = ev.clientY - this.startClientY;

    const nextX = this.startX + dx;
    const nextY = this.startY + dy;

    const clamped = this.clampToViewport(nextX, nextY);

    this.dragX = clamped.x;
    this.dragY = clamped.y;
  }

  private onDragEnd(_ev: PointerEvent): void {
    if (!this.dragging) return;
    this.dragging = false;

    this.persistPos();
    this.detachWindowDragListeners();
  }

  private clampToViewport(x: number, y: number): { x: number; y: number } {
    const win = this.doc.defaultView;
    const el = this.floatEl?.nativeElement;
    if (!win || !el) return { x, y };

    const vw = win.innerWidth;
    const vh = win.innerHeight;

    const rect = el.getBoundingClientRect();
    const w = rect.width || 52;
    const h = rect.height || 220;

    const pad = 8;

    const maxX = 0;
    const minX = -(vw - w - pad * 2);

    const centerTop = (vh - h) / 2;
    const minY = pad - centerTop;
    const maxY = (vh - pad - h) - centerTop;

    return {
      x: Math.max(minX, Math.min(maxX, x)),
      y: Math.max(minY, Math.min(maxY, y)),
    };
  }

  private persistPos(): void {
    try {
      localStorage.setItem(
        this.storageKey,
        JSON.stringify({ x: this.dragX, y: this.dragY })
      );
    } catch {}
  }

  private restorePos(): void {
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (!raw) return;
      const v = JSON.parse(raw);
      if (typeof v?.x === "number") this.dragX = v.x;
      if (typeof v?.y === "number") this.dragY = v.y;
      const c = this.clampToViewport(this.dragX, this.dragY);
      this.dragX = c.x;
      this.dragY = c.y;
    } catch {}
  }
}
