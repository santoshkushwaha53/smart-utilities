/* =========================================================
   FILE: src/app/pages/qr/qr.page.ts
   (FULL REPLACE)
   ========================================================= */

import { CommonModule, isPlatformBrowser } from "@angular/common";
import { Component, ViewEncapsulation, inject, PLATFORM_ID, OnDestroy } from "@angular/core";
import { Router, RouterModule } from "@angular/router";
import { FormsModule } from "@angular/forms";

import { QR_CATALOG } from "./qr-catalog";
import { QrService } from "../../shared/seo/qr.service";
import { QR_SEGMENTS, QrSegmentId } from "./qr-segments";

// ✅ add this import (adjust path if your trust-hero folder differs)
import { TrustHeroService } from "../../shared/trust-hero/trust-hero.service";

type HubSegId = QrSegmentId | "all";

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

  // ✅ TrustHero dynamic override
  private trustHero = inject(TrustHeroService);

  items = QR_CATALOG;
  segments = QR_SEGMENTS;

  // UI state
  search = "";
  selectedSegId: HubSegId = "all";

  // “Quick pages” (top 3 like your screenshot)
  get quickSegments() {
    return this.segments.slice(0, 3);
  }

  constructor() {
    this.seo.setTitle("QR Code Generator (India) — Wi-Fi, UPI, WhatsApp, vCard | SmartUtilities");
    this.seo.setDescription(
      "Generate trending QR codes for India: UPI payment, WhatsApp chat, Wi-Fi, vCard visiting card, Google Maps, URL and more. Free and privacy-first."
    );

    // ✅ avoid SSR crash
    const isBrowser = isPlatformBrowser(this.platformId);
    if (isBrowser) {
      this.seo.setCanonical(window.location.origin + "/tools/qr-code");
    } else {
      this.seo.setCanonical("/tools/qr-code");
    }

    // ✅ Set initial TrustHero (global top hero)
    queueMicrotask(() => this.updateTrustHero());
  }

  ngOnDestroy(): void {
    // Optional safety: trust hero also clears on route change, but this is fine.
    this.trustHero.clear();
  }

  setSegment(seg: HubSegId) {
    this.selectedSegId = seg;
    this.updateTrustHero();
  }

  onSegmentChange() {
    // called from <select>
    this.updateTrustHero();
  }

  onSearchChange() {
    // keep simple (no query params)
  }

  clearSearch() {
    this.search = "";
  }

  /** Active segment info */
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

  /** ✅ Update global TrustHero title/subtitle based on category selection */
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
      // (features stay default unless you override)
    });
  }

  /** ✅ Items filtered by selected segment + search */
  get filteredActiveItems() {
    const q = (this.search || "").trim().toLowerCase();

    // segment filter first
    let list = this.items;

    if (this.selectedSegId !== "all") {
      const seg = this.segments.find((s) => s.id === this.selectedSegId);
      const allowed = new Set((seg?.slugs || []).map((x) => String(x).toLowerCase()));
      list = list.filter((it) => allowed.has(String(it.slug).toLowerCase()));
    }

    // then search filter
    if (!q) return list;

    return list.filter((it) => {
      const blob = `${it.title} ${it.short} ${it.slug}`.toLowerCase();
      return blob.includes(q);
    });
  }

  /** Keep your segment navigation helper (still useful if you want “open first tool”) */
  openSegment(segId: QrSegmentId) {
    const seg = this.segments.find((s) => s.id === segId);
    if (!seg?.slugs?.length) return;

    const firstSlug = seg.slugs[0];
    this.router.navigate(["/tools/qr", firstSlug]);
  }
}
