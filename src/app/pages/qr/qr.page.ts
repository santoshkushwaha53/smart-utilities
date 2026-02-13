/* =========================================================
   FILE: src/app/pages/qr/qr.page.ts
   (FULL REPLACE)
   ========================================================= */

import { CommonModule, isPlatformBrowser } from "@angular/common";
import { Component, ViewEncapsulation, inject, PLATFORM_ID } from "@angular/core";
import { Router, RouterModule } from "@angular/router";
import { FormsModule } from "@angular/forms";

import { QR_CATALOG } from "./qr-catalog";
import { QrService } from "../../shared/seo/qr.service";
import { QR_SEGMENTS, QrSegmentId } from "./qr-segments";

type HubSegId = QrSegmentId | "all";

@Component({
  standalone: true,
  selector: "app-qr-hub",
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: "./qr.page.html",
  styleUrl: "./qr.page.scss",
  encapsulation: ViewEncapsulation.None,
})
export class QrHubPage {
  private seo = inject(QrService);
  private router = inject(Router);
  private platformId = inject(PLATFORM_ID);

  items = QR_CATALOG;
  segments = QR_SEGMENTS;

  // UI state
  search = "";
  selectedSegId: HubSegId = "all";

  // “Quick pages” (top 3 like your screenshot)
  get quickSegments() {
    // pick first 3; or adjust ordering in QR_SEGMENTS itself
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
      // fallback: keep path-based canonical safe for SSR
      this.seo.setCanonical("/tools/qr-code");
    }
  }

  setSegment(seg: HubSegId) {
    this.selectedSegId = seg;
    // optional: scroll to main list nicely
    // window?.scrollTo?.({ top: 0, behavior: "smooth" });
  }

  onSegmentChange() {
    // called from <select>, nothing else needed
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
