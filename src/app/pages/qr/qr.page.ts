import { CommonModule, isPlatformBrowser } from "@angular/common";
import { Component, ViewEncapsulation, inject, PLATFORM_ID, OnDestroy } from "@angular/core";
import { Router, RouterModule } from "@angular/router";
import { FormsModule } from "@angular/forms";

import { QR_CATALOG } from "./qr-catalog";
import { QrService } from "../../shared/seo/qr.service";
import { QR_SEGMENTS, QrSegmentId } from "./qr-segments";
import { TrustHeroService } from "../../shared/trust-hero/trust-hero.service";

type HubSegId = QrSegmentId | "all";

type CatalogAccent =
  | "blue"
  | "cyan"
  | "green"
  | "yellow"
  | "orange"
  | "pink"
  | "purple"
  | "indigo"
  | "slate"
  | "red";

type CatalogItem = {
  slug: string;
  title: string;
  short: string;
  icon?: string;
  accent?: CatalogAccent;
};

type PreviewCard = {
  slug: string;
  title: string;
  subtitle: string;
  icon: string;
  themeClass: string;
  mockLabel: string;
  previewUrl: string;
  qrImageUrl: string;
  routeLink: string[];
};

@Component({
  standalone: true,
  selector: "app-qr-hub",
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: "./qr.page.html",
  styleUrl: "./qr.page.scss",
  encapsulation: ViewEncapsulation.None,
})
export class QrHubPage implements OnDestroy {
  private seo = inject(QrService);
  private router = inject(Router);
  private platformId = inject(PLATFORM_ID);
  private trustHero = inject(TrustHeroService);

  private readonly PREVIEW_BASE_URL = "https://smartutilitiesai.com";

  private readonly ICONS: Record<string, { icon: string; accent: CatalogAccent }> = {
    wifi: { icon: "📡", accent: "blue" },
    contact: { icon: "👤", accent: "cyan" },
    phone: { icon: "☎️", accent: "green" },
    email: { icon: "📧", accent: "yellow" },
    sms: { icon: "💬", accent: "pink" },
    whatsapp: { icon: "💚", accent: "green" },
    upi: { icon: "💳", accent: "purple" },
    url: { icon: "🔗", accent: "indigo" },
    text: { icon: "📝", accent: "slate" },

    "google-review": { icon: "⭐", accent: "red" },
    menu: { icon: "🍽️", accent: "orange" },
    brochure: { icon: "📄", accent: "pink" },
    "business-website": { icon: "🌐", accent: "purple" },
    utm: { icon: "📊", accent: "cyan" },

    attendance: { icon: "✅", accent: "green" },
    assignment: { icon: "📋", accent: "yellow" },
    "class-notes": { icon: "📚", accent: "purple" },

    emergency: { icon: "🆘", accent: "red" },
    appointment: { icon: "📅", accent: "blue" },
    report: { icon: "🏥", accent: "purple" },

    location: { icon: "📍", accent: "pink" },
    event: { icon: "🎉", accent: "orange" },
    "app-link": { icon: "📱", accent: "indigo" },
  };

  private readonly PREVIEW_META: Record<string, { subtitle: string; mockLabel: string }> = {
    wifi: {
      subtitle: "Share your Wi-Fi instantly with a premium QR experience.",
      mockLabel: "Wi-Fi scan ready",
    },
    contact: {
      subtitle: "Turn your details into a polished digital contact QR.",
      mockLabel: "Contact QR ready",
    },
    phone: {
      subtitle: "Let people call you in one scan from posters or cards.",
      mockLabel: "Call QR ready",
    },
    email: {
      subtitle: "Open prefilled email drafts with a clean scan flow.",
      mockLabel: "Email QR ready",
    },
    sms: {
      subtitle: "Launch ready-to-send SMS actions with one quick scan.",
      mockLabel: "SMS QR ready",
    },
    whatsapp: {
      subtitle: "Start WhatsApp chats fast without manually saving numbers.",
      mockLabel: "WhatsApp QR ready",
    },
    upi: {
      subtitle: "Create a branded scan-to-pay QR for India-friendly payments.",
      mockLabel: "UPI payment QR",
    },
    url: {
      subtitle: "Share any website or landing page with a stylish QR code.",
      mockLabel: "URL QR ready",
    },
    text: {
      subtitle: "Embed short notes, codes, or instructions inside a QR.",
      mockLabel: "Text QR ready",
    },
    "google-review": {
      subtitle: "Drive reviews faster with an elegant review-request QR.",
      mockLabel: "Review QR ready",
    },
    menu: {
      subtitle: "Perfect for restaurants and cafés with menu scan access.",
      mockLabel: "Menu QR ready",
    },
    brochure: {
      subtitle: "Promote brochures, PDFs, and promo decks with one scan.",
      mockLabel: "Brochure QR ready",
    },
    "business-website": {
      subtitle: "Guide customers to your main business website smoothly.",
      mockLabel: "Business URL QR",
    },
    utm: {
      subtitle: "Build campaign QR links with trackable UTM-ready URLs.",
      mockLabel: "Campaign QR ready",
    },
    attendance: {
      subtitle: "Make attendance check-ins easier for classes or events.",
      mockLabel: "Attendance QR",
    },
    assignment: {
      subtitle: "Share assignment submission links with a student-friendly QR.",
      mockLabel: "Assignment QR",
    },
    "class-notes": {
      subtitle: "Give students instant access to notes and instructions.",
      mockLabel: "Class notes QR",
    },
    emergency: {
      subtitle: "Create urgent scan-to-call help access in seconds.",
      mockLabel: "Emergency QR",
    },
    appointment: {
      subtitle: "Drive bookings faster with a simple appointment QR flow.",
      mockLabel: "Booking QR",
    },
    report: {
      subtitle: "Share reports, results, or medical access pages quickly.",
      mockLabel: "Report QR ready",
    },
    location: {
      subtitle: "Guide users to exact places with a map-friendly QR.",
      mockLabel: "Location QR ready",
    },
    event: {
      subtitle: "Promote celebrations, meetups, and events beautifully.",
      mockLabel: "Event QR ready",
    },
    "app-link": {
      subtitle: "Take users directly to your app store or deep link target.",
      mockLabel: "App link QR",
    },
  };

  items: CatalogItem[] = (QR_CATALOG as any[]).map((it) => {
    const slug = String(it.slug || "");
    const meta = this.ICONS[slug];
    return {
      ...it,
      icon: it.icon ?? meta?.icon ?? "✨",
      accent: it.accent ?? meta?.accent ?? "indigo",
    };
  });

  segments = (QR_SEGMENTS as any[]).map((s) => {
    const fallback: Record<string, string> = {
      communication: "💬",
      business: "💼",
      education: "🎓",
      healthcare: "🏥",
      advanced: "⚡",
    };
    return { ...s, icon: s.icon ?? fallback[String(s.id)] ?? "⚡" };
  });

  search = "";
  selectedSegId: HubSegId = "all";

  previewItems: PreviewCard[] = [];
  activePreview: PreviewCard | null = null;
  private lastPreviewSlug = "";

  constructor() {
    this.items = this.items.map((it) => ({
      ...it,
      short: it.short || "Create and download a premium QR instantly.",
    }));

    this.previewItems = this.items.map((item) => this.buildPreviewItem(item));
    this.activePreview = this.previewItems[0] ?? null;
    this.lastPreviewSlug = this.activePreview?.slug ?? "";

    this.seo.setTitle("QR Code Generator (India) — Wi-Fi, UPI, WhatsApp, vCard | SmartUtilities");
    this.seo.setDescription(
      "Generate trending QR codes for India: UPI payment, WhatsApp chat, Wi-Fi, vCard visiting card, Google Maps, URL and more. Free and privacy-first."
    );

    const isBrowser = isPlatformBrowser(this.platformId);
    if (isBrowser) {
      this.seo.setCanonical(window.location.origin + "/tools/qr-code");
    } else {
      this.seo.setCanonical("/tools/qr-code");
    }

    queueMicrotask(() => {
      this.updateTrustHero();
      this.syncPreviewWithVisibleItems();
    });
  }

  ngOnDestroy(): void {
    this.trustHero.clear();
  }

  setSegment(seg: HubSegId) {
    this.selectedSegId = seg;
    this.updateTrustHero();
    this.syncPreviewWithVisibleItems();
  }

  onSearchChange() {
    this.syncPreviewWithVisibleItems();
  }

  clearSearch() {
    this.search = "";
    this.syncPreviewWithVisibleItems();
  }

  setActivePreview(item: CatalogItem) {
    const preview = this.previewItems.find((p) => p.slug === item.slug);
    if (!preview) return;

    this.activePreview = preview;
  }

  selectPreview(item: CatalogItem) {
    const preview = this.previewItems.find((p) => p.slug === item.slug);
    if (!preview) return;

    this.activePreview = preview;
    this.lastPreviewSlug = preview.slug;
  }

  leavePreview() {
    const fallback =
      this.previewItems.find((p) => p.slug === this.lastPreviewSlug) ||
      this.getFirstVisiblePreview();

    if (fallback) {
      this.activePreview = fallback;
    }
  }

  get activeTitle(): string {
    if (this.selectedSegId === "all") return "All QR generators";
    return this.segments.find((s) => s.id === this.selectedSegId)?.title || "QR Generators";
  }

  get activeDesc(): string {
    if (this.selectedSegId === "all") {
      return "Browse all QR types — UPI, WhatsApp, Wi-Fi, vCard, maps, URL and more.";
    }
    return this.segments.find((s) => s.id === this.selectedSegId)?.desc || "Pick a QR type and start generating.";
  }

  private updateTrustHero() {
    const seg =
      this.selectedSegId === "all"
        ? null
        : this.segments.find((s) => s.id === this.selectedSegId);

    const title = seg ? `${seg.title} QR Codes` : "QR Code Tool";
    const subtitle = seg
      ? (seg.desc || "Pick a QR type and start generating — runs locally, no uploads.")
      : "Generate and download QR codes locally — your data stays in your browser.";

    this.trustHero.set({
      enabled: true,
      title,
      subtitle,
      showFeatures: true,
    });
  }

  get filteredActiveItems(): CatalogItem[] {
    const q = (this.search || "").trim().toLowerCase();

    let list = this.items;

    if (this.selectedSegId !== "all") {
      const seg = this.segments.find((s) => s.id === this.selectedSegId);
      const allowed = new Set((seg?.slugs || []).map((x: any) => String(x).toLowerCase()));
      list = list.filter((it) => allowed.has(String(it.slug).toLowerCase()));
    }

    if (!q) return list;

    return list.filter((it) => {
      const blob = `${it.title} ${it.short} ${it.slug}`.toLowerCase();
      return blob.includes(q);
    });
  }

  openSegment(segId: QrSegmentId) {
    const seg = this.segments.find((s) => s.id === segId);
    if (!seg?.slugs?.length) return;

    const firstSlug = seg.slugs[0];
    this.router.navigate(["/tools/qr", firstSlug]);
  }

  private buildPreviewItem(item: CatalogItem): PreviewCard {
    const meta = this.PREVIEW_META[item.slug] || {
      subtitle: item.short || "Create a premium QR preview experience instantly.",
      mockLabel: "QR ready",
    };

    const previewUrl = this.PREVIEW_BASE_URL;
    const qrImageUrl =
      `https://api.qrserver.com/v1/create-qr-code/?size=320x320&margin=12&data=${encodeURIComponent(previewUrl)}`;

    return {
      slug: item.slug,
      title: item.title,
      subtitle: meta.subtitle,
      icon: item.icon || "✨",
      themeClass: `preview--${item.accent || "indigo"}`,
      mockLabel: meta.mockLabel,
      previewUrl,
      qrImageUrl,
      routeLink: ["/tools/qr", item.slug],
    };
  }

  private getFirstVisiblePreview(): PreviewCard | null {
    const firstVisible = this.filteredActiveItems[0];
    if (!firstVisible) return null;
    return this.previewItems.find((p) => p.slug === firstVisible.slug) || null;
  }

  private syncPreviewWithVisibleItems() {
    const visibleItems = this.filteredActiveItems;
    if (!visibleItems.length) {
      this.activePreview = null;
      return;
    }

    const stillVisible = visibleItems.some((item) => item.slug === this.lastPreviewSlug);
    const targetSlug = stillVisible ? this.lastPreviewSlug : visibleItems[0].slug;
    const preview = this.previewItems.find((p) => p.slug === targetSlug);

    if (preview) {
      this.activePreview = preview;
      this.lastPreviewSlug = preview.slug;
    }
  }
}