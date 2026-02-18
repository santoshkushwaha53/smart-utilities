/* =========================================================
   FILE: src/app/pages/qr/qr.page.ts
   (FULL REPLACE) — Adds icon + accent for each card, no “coming soon”
   ========================================================= */

import { CommonModule, isPlatformBrowser } from "@angular/common";
import { Component, ViewEncapsulation, inject, PLATFORM_ID, OnDestroy } from "@angular/core";
import { Router, RouterModule } from "@angular/router";
import { FormsModule } from "@angular/forms";

import { QR_CATALOG } from "./qr-catalog";
import { QrService } from "../../shared/seo/qr.service";
import { QR_SEGMENTS, QrSegmentId } from "./qr-segments";
import { TrustHeroService } from "../../shared/trust-hero/trust-hero.service";

type HubSegId = QrSegmentId | "all";

type CatalogItem = {
  slug: string;
  title: string;
  short: string;
  // NEW for UI
  icon?: string;
  accent?: "blue" | "cyan" | "green" | "yellow" | "orange" | "pink" | "purple" | "indigo" | "slate" | "red";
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

  // ✅ Map icons + accents by slug (matches your screenshots)
  private readonly ICONS: Record<string, { icon: string; accent: CatalogItem["accent"] }> = {
    "wifi": { icon: "📡", accent: "blue" },
    "contact": { icon: "👤", accent: "cyan" },
    "phone": { icon: "☎️", accent: "green" },
    "email": { icon: "📧", accent: "yellow" },
    "sms": { icon: "💬", accent: "pink" },
    "whatsapp": { icon: "💚", accent: "green" },
    "upi": { icon: "💳", accent: "purple" },
    "url": { icon: "🔗", accent: "indigo" },
    "text": { icon: "📝", accent: "slate" },

    "google-review": { icon: "⭐", accent: "red" },
    "menu": { icon: "🍽️", accent: "orange" },
    "brochure": { icon: "📄", accent: "pink" },
    "business-website": { icon: "🌐", accent: "purple" },
    "utm": { icon: "📊", accent: "cyan" },

    "attendance": { icon: "✅", accent: "green" },
    "assignment": { icon: "📋", accent: "yellow" },
    "class-notes": { icon: "📚", accent: "purple" },

    "emergency": { icon: "🆘", accent: "red" },
    "appointment": { icon: "📅", accent: "blue" },
    "report": { icon: "🏥", accent: "purple" },

    "location": { icon: "📍", accent: "pink" },
    "event": { icon: "🎉", accent: "orange" },
    "app-link": { icon: "📱", accent: "indigo" },
  };

  // ✅ Enhance your catalog with icon + accent (NO disabling)
  items: CatalogItem[] = (QR_CATALOG as any[]).map((it) => {
    const slug = String(it.slug || "");
    const meta = this.ICONS[slug];
    return {
      ...it,
      icon: it.icon ?? meta?.icon ?? "✨",
      accent: it.accent ?? meta?.accent ?? "indigo",
    };
  });

  // ✅ Ensure segments have icons for tabs (fallback if missing)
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

  constructor() {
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

    queueMicrotask(() => this.updateTrustHero());
  }

  ngOnDestroy(): void {
    this.trustHero.clear();
  }

  setSegment(seg: HubSegId) {
    this.selectedSegId = seg;
    this.updateTrustHero();
  }

  onSearchChange() {
    // no-op, filtering is computed via getter
  }

  clearSearch() {
    this.search = "";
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
}
