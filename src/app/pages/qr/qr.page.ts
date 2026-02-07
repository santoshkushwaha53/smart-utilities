/* =========================================================
   FILE: src/app/pages/qr/qr.page.ts
   (FULL REPLACE)
   ========================================================= */

import { CommonModule } from "@angular/common";
import { Component, ViewEncapsulation, inject } from "@angular/core";
import { Router, RouterModule } from "@angular/router";
import { FormsModule } from "@angular/forms";

import { QR_CATALOG } from "./qr-catalog";
import { QrService } from "../../shared/seo/qr.service";
import { QR_SEGMENTS, QrSegmentId } from "./qr-segments";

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

  items = QR_CATALOG;
  segments = QR_SEGMENTS;

  search = "";

  constructor() {
    this.seo.setTitle("QR Code Generator (India) — Wi-Fi, UPI, WhatsApp, vCard | SmartUtilities");
    this.seo.setDescription(
      "Generate trending QR codes for India: UPI payment, WhatsApp chat, Wi-Fi, vCard visiting card, Google Maps, URL and more. Free and privacy-first."
    );

    // ✅ Hub canonical (clean)
    this.seo.setCanonical(location.origin + "/tools/qr-code");
  }

  /** Filtered lists for UI */
  get filteredItems() {
    const q = (this.search || "").trim().toLowerCase();
    if (!q) return this.items;

    return this.items.filter((it) => {
      const blob = `${it.title} ${it.short} ${it.slug}`.toLowerCase();
      return blob.includes(q);
    });
  }

  get filteredSegments() {
    const q = (this.search || "").trim().toLowerCase();
    if (!q) return this.segments;

    return this.segments.filter((s) => {
      const blob = `${s.title} ${s.desc} ${(s.slugs || []).join(" ")}`.toLowerCase();
      return blob.includes(q);
    });
  }

  onSearchChange() {
    // keep simple (no query params)
  }

  clearSearch() {
    this.search = "";
  }

 openSegment(segId: QrSegmentId) {
  const seg = this.segments.find((s) => s.id === segId);
  if (!seg?.slugs?.length) return;

  const firstSlug = seg.slugs[0];
  this.router.navigate(["/tools/qr", firstSlug]); // ✅ no query params
}

}
