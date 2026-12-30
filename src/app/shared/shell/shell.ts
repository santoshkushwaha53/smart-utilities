import { CommonModule, DOCUMENT } from "@angular/common";
import { Component, Inject, OnDestroy, OnInit, computed, inject } from "@angular/core";
import {
  ActivatedRoute,
  NavigationEnd,
  Router,
  RouterOutlet,
  RouterLink,
  RouterLinkActive,
} from "@angular/router";
import { filter, take } from "rxjs/operators";
import { Subscription } from "rxjs";
import { toObservable } from "@angular/core/rxjs-interop";
import { ToolWidgetsComponent } from "../tool-widgets/tool-widgets.component";

import { HeaderComponent } from "../header/header";
import { FooterComponent } from "../footer/footer";
import { AdsenseComponent } from "../../shared/adsense/adsense.component";

import { SeoService } from "../../shared/seo/seo.service";
import { SEO_REGISTRY } from "../../shared/seo/seo-registry";
import { SeoApiService } from "../../core/services/seo-api.service";
import { TrustHeroComponent } from "../trust-hero/trust-hero.component";
import { ToolNavComponent } from "../tool-nav/tool-nav.component";
import { SubhomeLinksComponent } from "../nav/subhome-links";

@Component({
  standalone: true,
  selector: "app-shell",
  imports: [
    CommonModule,
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    HeaderComponent,
    FooterComponent,
    AdsenseComponent,
    ToolWidgetsComponent,
    TrustHeroComponent,
    ToolNavComponent,
    SubhomeLinksComponent
  ],
  templateUrl: "./shell.html",
  styleUrl: "./shell.scss",
})
export class ShellComponent implements OnInit, OnDestroy {
  private sub?: Subscription;
  private navRouter = inject(Router);

  isNavigating = computed(() => !!this.navRouter.currentNavigation());

  adsEnabled = true;
  showSideAds = false;
  showBottomAd = true;

  // TODO: replace with your real AdSense Publisher ID (must match index.html)
  adClient = "ca-pub-XXXXXXXXXXXXXXXX";

  // TODO: replace with your real ad slot IDs from AdSense dashboard
  bottomSlot = "1234567890";
  leftSlot = "1111111111";
  rightSlot = "2222222222";

  bottomAdFilled = false;
  showSubhomeLinks = true;

  private readonly seoApi = inject(SeoApiService);

  constructor(
    private router: Router,
    private seo: SeoService,
    private route: ActivatedRoute,
    @Inject(DOCUMENT) private doc: Document
  ) {
    // Re-apply SEO once the API cache finishes loading.
    // On first visit preload() makes an async API call — by the time it resolves
    // the initial applySeoForCurrentUrl() has already run with an empty cache
    // and shown the fallback. This subscription fires once when isLoaded → true
    // and re-applies the correct page-specific SEO data.
    toObservable(this.seoApi.isLoaded)
      .pipe(filter(Boolean), take(1))
      .subscribe(() => this.applySeoForCurrentUrl());
  }

  ngOnInit(): void {
    // Pre-load all SEO records from the API into the in-memory cache.
    // Falls back silently to seo-registry.ts if the API is unreachable.
    this.seoApi.preload();

    // Inject a global WebSite + SearchAction schema once per session.
    // This is a permanent complement to the per-page schemas set by applySeoForCurrentUrl().
    this.seo.setGlobalJsonLd("global-website-jsonld", {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "WebSite",
          "@id": "https://www.smartutilitiesai.com/#website",
          "name": "SmartUtilitiesAI",
          "url": "https://www.smartutilitiesai.com",
          "description": "100+ free browser-based tools: PDF utilities, image compressor, QR generator, AI prompts, calculators, and developer helpers.",
          "inLanguage": "en-US",
          "potentialAction": {
            "@type": "SearchAction",
            "target": {
              "@type": "EntryPoint",
              "urlTemplate": "https://www.smartutilitiesai.com/?q={search_term_string}"
            },
            "query-input": "required name=search_term_string"
          }
        },
        {
          "@type": "Organization",
          "@id": "https://www.smartutilitiesai.com/#organization",
          "name": "SmartUtilitiesAI",
          "url": "https://www.smartutilitiesai.com",
          "logo": {
            "@type": "ImageObject",
            "url": "https://www.smartutilitiesai.com/assets/favicon/android-chrome-192x192.png",
            "width": 192,
            "height": 192
          }
        }
      ]
    });

    this.applySeoForCurrentUrl();
    this.applyShellFlagsFromRoute();

    this.sub = this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe(() => {
        this.scrollToTopSafe();
        this.applySeoForCurrentUrl();
        this.applyShellFlagsFromRoute();
      });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  private scrollToTopSafe(): void {
    requestAnimationFrame(() => {
      try {
        window.scrollTo({ top: 0, left: 0, behavior: "auto" });

        const pageEl = this.doc.querySelector(".page") as HTMLElement | null;
        if (pageEl) pageEl.scrollTo({ top: 0, left: 0, behavior: "auto" });

        const ion = this.doc.querySelector("ion-content") as any;
        if (ion && typeof ion.scrollToTop === "function") {
          ion.scrollToTop(0);
        }
      } catch {}
    });
  }

  private applySeoForCurrentUrl(): void {
    const path = (this.router.url || "/").split("?")[0].split("#")[0] || "/";
    const cleanPath = path.length > 1 ? path.replace(/\/$/, "") : path;

    const fallback =
      SEO_REGISTRY["/"] ?? {
        title: "SmartUtilitiesAI — Privacy-first online tools",
        description:
          "Compress, convert, QR tools, and developer helpers — runs locally in your browser.",
        canonicalPath: "/",
        ogType: "website",
        ogImage: "https://www.smartutilitiesai.com/assets/og/default.png",
        ogImageWidth: 1200,
        ogImageHeight: 630,
        twitterCard: "summary_large_image",
        ogSiteName: "SmartUtilitiesAI",
      };

    // 1. API override (highest priority — set from admin SEO manager)
    const apiConfig = this.seoApi.getSeoForPath(cleanPath)
                   ?? this.seoApi.getSeoForPath(path);

    // 2. Registry default (seo-registry.ts)
    const registryConfig = SEO_REGISTRY[path] ?? SEO_REGISTRY[cleanPath];

    // Merge: fallback ← registry ← API (API wins over registry wins over fallback)
    const configToApply = apiConfig
      ? { ...fallback, ...registryConfig, ...apiConfig }
      : registryConfig
        ? { ...fallback, ...registryConfig }
        : fallback;

    let page = this.route;
    while (page.firstChild) page = page.firstChild;
    if (page.routeConfig?.path === "**") {
      // an address that does not exist: keep it out of search, the page sets its own title
      this.seo.setRobots("noindex,follow");
      this.seo.removeCanonical();
      return;
    }

    // an article sets its own title and description once its file arrives; a late
    // reply from the SEO server must not put the site-wide text back over them
    if (page.routeConfig?.path === "blog/:slug") return;

    // a page with no entry of its own still points to itself, never to the home page
    this.seo.apply(apiConfig || registryConfig ? configToApply : { ...configToApply, canonicalPath: cleanPath });
  }

  private applyShellFlagsFromRoute(): void {
    const data = this.getDeepestRouteData(this.route);
    this.showSubhomeLinks = data?.["showSubhomeLinks"] !== false;
  }

  private getDeepestRouteData(r: ActivatedRoute): any {
    let cur: ActivatedRoute | null = r;
    while (cur?.firstChild) cur = cur.firstChild;
    return cur?.snapshot?.data ?? {};
  }

  get hasSideAds(): boolean {
    return (
      this.adsEnabled &&
      this.showSideAds &&
      !!this.leftSlot &&
      !!this.rightSlot
    );
  }

  get hasBottomAd(): boolean {
    return this.adsEnabled && this.showBottomAd && !!this.bottomSlot;
  }
}