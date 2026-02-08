// =========================================================
// FILE: src/app/shared/shell/shell.ts
// =========================================================

import { CommonModule, DOCUMENT } from "@angular/common";
import { Component, Inject, OnDestroy, OnInit } from "@angular/core";
import { Router, NavigationEnd, RouterOutlet } from "@angular/router";
import { filter } from "rxjs/operators";
import { Subscription } from "rxjs";

import { HeaderComponent } from "../header/header";
import { FooterComponent } from "../footer/footer";
import { SocialFloatComponent } from "../social-float/social-float";
import { AdsenseComponent } from "../../shared/adsense/adsense.component";

import { SeoService } from "../../shared/seo/seo.service";
import { SEO_REGISTRY } from "../../shared/seo/seo-registry";

@Component({
  standalone: true,
  selector: "app-shell",
  imports: [
    CommonModule,
    RouterOutlet,
    HeaderComponent,
    FooterComponent,
    SocialFloatComponent,
    AdsenseComponent,
  ],
  templateUrl: "./shell.html",
  styleUrl: "./shell.scss",
})
export class ShellComponent implements OnInit, OnDestroy {
  private sub?: Subscription;

  // ✅ Master switch
  adsEnabled = true;

  // ✅ Show rails only if you really want them
  showSideAds = false;

  // ✅ Bottom ad enabled
  showBottomAd = true;

  // ✅ AdSense IDs (replace with real)
  adClient = "ca-pub-XXXXXXXXXXXXXXX";

  bottomSlot = "1234567890";
  leftSlot = "1111111111";
  rightSlot = "2222222222";

  // ✅ This becomes true only if AdSense actually injects an iframe
  bottomAdFilled = false;

  constructor(
    private router: Router,
    private seo: SeoService,
    @Inject(DOCUMENT) private doc: Document
  ) {}

  ngOnInit(): void {
    // Apply on first load
    this.applySeoForCurrentUrl();

    // Apply on every navigation
    this.sub = this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe(() => this.applySeoForCurrentUrl());
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  /** Central SEO apply based on current pathname */
  private applySeoForCurrentUrl(): void {
    const path = this.doc.location.pathname || "/";

    // Try exact match
    const exact = SEO_REGISTRY[path];

    // Fallbacks:
    // - remove trailing slash
    const cleanPath = path.length > 1 ? path.replace(/\/$/, "") : path;
    const cleaned = exact ?? SEO_REGISTRY[cleanPath];

    // Final fallback: home config or safe default
    const fallback =
      SEO_REGISTRY["/"] ?? {
        title: "SmartUtilitiesAI — Privacy-first online tools",
        description:
          "Compress, convert, QR tools, and developer helpers — runs locally in your browser.",
        canonicalPath: "/",
        ogType: "website",
        ogImage: "https://smartutilitiesai.com/assets/og/default.png",
        ogImageWidth: 1200,
        ogImageHeight: 630,
        twitterCard: "summary_large_image",
        ogSiteName: "SmartUtilitiesAI",
      };

    // Merge: fallback ensures missing fields still exist
    const configToApply = cleaned ? { ...fallback, ...cleaned } : fallback;

    this.seo.apply(configToApply);
  }

  get hasSideAds(): boolean {
    return this.adsEnabled && this.showSideAds && !!this.leftSlot && !!this.rightSlot;
  }

  get hasBottomAd(): boolean {
    return this.adsEnabled && this.showBottomAd && !!this.bottomSlot;
  }
}
