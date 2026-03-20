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
import { filter } from "rxjs/operators";
import { Subscription } from "rxjs";
import { ToolWidgetsComponent } from "../tool-widgets/tool-widgets.component";

import { ScrollProgressComponent } from "../scroll-progress/scroll-progress.component";
import { HeaderComponent } from "../header/header";
import { FooterComponent } from "../footer/footer";
import { SocialFloatComponent } from "../social-float/social-float";
import { AdsenseComponent } from "../../shared/adsense/adsense.component";

import { SeoService } from "../../shared/seo/seo.service";
import { SEO_REGISTRY } from "../../shared/seo/seo-registry";
import { TrustHeroComponent } from "../trust-hero/trust-hero.component";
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
    SocialFloatComponent,
    AdsenseComponent,
    ScrollProgressComponent,
    ToolWidgetsComponent,
    TrustHeroComponent,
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

  adClient = "ca-pub-XXXXXXXXXXXXXXX";

  bottomSlot = "1234567890";
  leftSlot = "1111111111";
  rightSlot = "2222222222";

  bottomAdFilled = false;
  showSubhomeLinks = true;

  constructor(
    private router: Router,
    private seo: SeoService,
    private route: ActivatedRoute,
    @Inject(DOCUMENT) private doc: Document
  ) {}

  ngOnInit(): void {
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

    const exact = SEO_REGISTRY[path];
    const cleanPath = path.length > 1 ? path.replace(/\/$/, "") : path;
    const cleaned = exact ?? SEO_REGISTRY[cleanPath];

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

    const configToApply = cleaned ? { ...fallback, ...cleaned } : fallback;
    this.seo.apply(configToApply);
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