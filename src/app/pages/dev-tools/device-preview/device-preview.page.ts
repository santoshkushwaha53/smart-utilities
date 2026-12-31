import { Component, ElementRef, afterNextRender, computed, inject, signal, viewChild, DestroyRef } from "@angular/core";
import { DomSanitizer, SafeResourceUrl } from "@angular/platform-browser";
import { PreviewRecorder } from "./preview-recorder";
import { BODY, DEVICES, Device, Kind, barsOf, lookOf } from "./devices";
import { IconComponent } from "../../../shared/ui/icon";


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
  imports: [IconComponent],
  templateUrl: "./device-preview.page.html",
  styleUrls: ["./device-preview.page.scss"],
})
export class DevicePreviewPage {
  private readonly sanitizer = inject(DomSanitizer);
  private readonly wrap = viewChild<ElementRef<HTMLElement>>("wrap");
  private readonly stage = viewChild<ElementRef<HTMLElement>>("stage");

  readonly devices = DEVICES;
  readonly rec = new PreviewRecorder();
  readonly canRecord = PreviewRecorder.supported();
  readonly canPickFolder = typeof window !== "undefined" && "showSaveFilePicker" in window;
  readonly saved = signal(false);
  /** full screen with every button hidden, for a phone's own screen recorder */
  readonly clean = signal(false);
  readonly howTo = signal(false);
  readonly typed = signal("");
  readonly error = signal("");
  readonly note = signal("");
  readonly copied = signal(false);
  /** the side menu: folds to a thin strip so the preview gets the room */
  readonly open = signal(true);
  readonly full = signal(false);
  readonly deviceId = signal("iphone-15");
  readonly picking = signal(false);
  readonly query = signal("");
  /** every typed word must appear in the brand, name or size */
  readonly found = computed(() => {
    const words = this.query().toLowerCase().split(/\s+/).filter(Boolean);
    const groups: { name: string; devices: Device[] }[] = [];
    for (const d of DEVICES) {
      const text = `${d.group} ${d.name} ${d.w}x${d.h}`.toLowerCase();
      if (!words.every((w) => text.includes(w))) continue;
      const last = groups[groups.length - 1];
      if (last?.name === d.group) last.devices.push(d);
      else groups.push({ name: d.group, devices: [d] });
    }
    return groups;
  });
  readonly landscape = signal(false);
  /** draw at 100% and scroll, in place of shrinking the device into view */
  readonly actual = signal(false);
  /** show the browser's own bars, so the site gets the height a real visitor has */
  readonly bars = signal(true);
  readonly compare = signal(false);
  readonly customW = signal(375);
  readonly customH = signal(700);
  readonly loaded = signal<{ href: string; safe: SafeResourceUrl } | null>(null);
  readonly reloads = signal(0);
  private readonly tabBar = signal(true);
  private readonly stageWidth = signal(360);
  private readonly viewHeight = signal(800);

  readonly deviceName = computed(() => this.compare() ? "3 devices" : DEVICES.find((d) => d.id === this.deviceId())?.name ?? "Custom size");
  readonly address = computed(() => this.loaded()?.href.replace(/^https?:\/\//, "").replace(/\/$/, "") ?? "");
  readonly canRotate = computed(() => this.compare() || DEVICES.find((d) => d.id === this.deviceId())?.kind !== "screen");

  /** what is on the stage, each drawn at its real CSS size and then scaled to fit */
  readonly frames = computed(() => {
    const turned = this.landscape();
    const many = this.compare();
    const width = this.stageWidth();
    // room left under the site header and address bar, so the whole device is in view
    const chrome = this.full() ? (this.clean() ? 0 : 90) : this.tabBar() ? 253 : 248;
    const tall = Math.max(320, this.viewHeight() - chrome);
    const list: Device[] = many
      ? DEVICES.filter((d) => d.id === "iphone-15" || d.id === "ipad-10th-gen" || d.id === "laptop")
      : [
          this.deviceId() === "custom"
            ? { id: "custom", group: "", name: "Custom size", w: this.customW(), h: this.customH(), kind: "phone" as Kind }
            : DEVICES.find((d) => d.id === this.deviceId())!,
        ];
    return list.map((d) => {
      const rotate = turned && d.kind !== "screen";
      const w = rotate ? d.h : d.w;
      const h = rotate ? d.w : d.h;
      const look = lookOf(d);
      const body = BODY[look];
      // the clean view is for a phone's own recorder: just the screen, no frame
      const bare = this.clean();
      const px = bare ? 0 : body.side;
      const top = bare ? 0 : body.top;
      const bottom = bare ? 0 : body.bottom;
      // turned phones hide the status bar, like a full-screen browser
      const status = rotate && d.kind === "phone" ? 0 : body.status;
      const outerW = w + px * 2;
      const outerH = h + top + bottom;
      // phones share one ruler (the largest of them), so a small phone looks small
      const toScale = !many && !this.full() && d.kind === "phone" && d.id !== "custom";
      const rulerW = toScale ? Math.max(outerW, rotate ? 980 : 466) : outerW;
      const rulerH = toScale ? Math.max(outerH, rotate ? 466 : 980) : outerH;
      const room = !many || this.full() ? tall : this.tabBar() ? Math.min(tall, 560) : tall * (d.kind === "screen" ? 0.36 : 0.52);
      const scale = this.actual() && !this.clean() ? 1 : Math.min(1, width / rulerW, room / rulerH);
      const bar = this.bars() ? barsOf(look, d.kind, rotate) : { top: 0, bottom: 0 };
      return {
        key: many ? d.id : "one",
        name: d.name, kind: d.kind, look, turned: rotate, w, h, status, scale, bar,
        view: h - status - bar.top - bar.bottom,
        pad: `${top}px ${px}px ${bottom}px`,
        boxW: Math.floor(outerW * scale),
        boxH: Math.ceil(outerH * scale),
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
        this.tabBar.set(window.matchMedia("(max-width: 1099px)").matches);
      };
      measure();
      const watch = new ResizeObserver(measure);
      watch.observe(el);
      const esc = (e: KeyboardEvent) => e.key === "Escape" && (this.picking() ? this.picking.set(false) : this.setFull(false));
      window.addEventListener("resize", measure);
      window.addEventListener("keydown", esc);
      destroy.onDestroy(() => {
        watch.disconnect();
        window.removeEventListener("resize", measure);
        window.removeEventListener("keydown", esc);
        this.setFull(false);
        this.rec.destroy();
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
    // bring the address bar to the top so the whole device is on screen
    if (this.tabBar()) setTimeout(() => this.wrap()?.nativeElement.scrollIntoView({ block: "start", behavior: "smooth" }), 60);
  }

  setFull(on: boolean): void {
    this.full.set(on);
    if (!on) this.clean.set(false);
    document.body.style.overflow = on ? "hidden" : "";
  }

  record(): void {
    if (this.rec.recording()) return this.rec.stop();
    this.saved.set(false);
    if (!this.canRecord) {
      this.howTo.set(!this.howTo());
      return;
    }
    const stage = this.stage()?.nativeElement;
    // only what is inside the device: no frame, no page. When comparing, the phone's screen.
    const target = stage?.querySelector(".screen .crop");
    if (!target) return;
    if (!this.loaded()) {
      this.rec.problem.set("Enter a website address and click Show first.");
      return;
    }
    this.actual.set(false); // the whole screen has to be in view to be recorded
    target.scrollIntoView({ block: "nearest" });
    void this.rec.start(target);
  }

  openCleanView(): void {
    this.howTo.set(false);
    this.setFull(true);
    this.clean.set(true);
  }

  /** lets the visitor choose the folder, opening on the desktop */
  async saveAs(): Promise<void> {
    const clip = this.rec.clip();
    if (!clip) return;
    try {
      const handle = await (window as any).showSaveFilePicker({ suggestedName: clip.file.name, startIn: "desktop" });
      const out = await handle.createWritable();
      await out.write(clip.file);
      await out.close();
      this.saved.set(true);
    } catch {
      /* the dialog was closed */
    }
  }

  closeSheet(): void {
    this.howTo.set(false);
    this.rec.discard();
    this.rec.problem.set("");
  }

  time(total: number): string {
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
  }

  async shareClip(): Promise<void> {
    const clip = this.rec.clip();
    if (!clip) return;
    try {
      await navigator.share({ files: [clip.file], title: "Device preview recording" });
    } catch {
      /* the share sheet was closed */
    }
  }

  canShareClip(): boolean {
    const clip = this.rec.clip();
    return !!clip && !!navigator.canShare?.({ files: [clip.file] });
  }

  /** Chrome can report a width of 0 while a framed page starts; a 1px change sends it a resize event. */
  nudge(event: Event): void {
    const frame = event.target as HTMLIFrameElement;
    frame.style.width = "calc(100% - 1px)";
    setTimeout(() => (frame.style.width = ""), 150);
  }

  reload(): void {
    this.reloads.update((n) => n + 1);
  }

  trySample(): void {
    this.typed.set(location.origin);
    this.show();
  }

  choose(id: string): void {
    this.pick(id);
    this.picking.set(false);
    this.query.set("");
  }

  pick(id: string): void {
    if (id === "compare") {
      this.compare.set(true);
      return;
    }
    this.compare.set(false);
    this.deviceId.set(id);
    if (DEVICES.find((d) => d.id === id)?.kind === "screen") this.landscape.set(false);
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
