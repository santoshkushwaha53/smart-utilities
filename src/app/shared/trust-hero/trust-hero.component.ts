import { CommonModule } from "@angular/common";
import { Component, ElementRef, afterEveryRender, inject, signal, OnDestroy } from "@angular/core";
import { ActivatedRoute, NavigationEnd, Router } from "@angular/router";
import { filter, Subscription } from "rxjs";
import { TrustHeroService } from "./trust-hero.service";

export type TrustHeroConfig = {
  enabled?: boolean;
  title?: string;
  subtitle?: string;
  showFeatures?: boolean;
  features?: Array<{
    accent: "green" | "cyan" | "purple";
    title: string;
    desc?: string;
    icon: "shield" | "wand" | "clock";
  }>;
};

const DEFAULT_FEATURES: TrustHeroConfig["features"] = [
  { accent: "green", icon: "shield", title: "100% Private", desc: "Processed locally — no uploads." },
  { accent: "cyan", icon: "wand", title: "Very Easy", desc: "Simple UI. No learning needed." },
  { accent: "purple", icon: "clock", title: "Super Fast", desc: "Instant results in browser." },
];


@Component({
  selector: "app-trust-hero",
  standalone: true,
  imports: [CommonModule],
  templateUrl: "./trust-hero.component.html",
  styleUrl: "./trust-hero.component.scss",
})
export class TrustHeroComponent implements OnDestroy {
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private trustHeroSvc = inject(TrustHeroService);

  private sub = new Subscription();
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  /** true when the page below brings its own main heading */
  readonly pageHasH1 = signal(false);

  cfg = signal<Required<TrustHeroConfig>>({
    enabled: true,
    title: "SmartUtilitiesAI",
    subtitle: "Privacy-first tools that run locally in your browser — no uploads.",
    showFeatures: true,
    features: DEFAULT_FEATURES as any,
  });

  constructor() {
    afterEveryRender(() => {
      const own = Array.from(document.querySelectorAll("h1")).some((h) => !this.host.nativeElement.contains(h) && h.getClientRects().length > 0);
      if (own !== this.pageHasH1()) this.pageHasH1.set(own);
    });

    // 1) When route changes, recompute base from route + then apply override (if any)
    this.sub.add(
      this.router.events
        .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
        .subscribe(() => this.applyFromRoute())
    );

    // 2) When a page sets override (menu selection), apply immediately
    this.sub.add(
      this.trustHeroSvc.override$.subscribe(() => {
        // Don’t clear route stuff, just re-merge
        this.applyFromRoute();
      })
    );

    // 3) Initial load
    setTimeout(() => this.applyFromRoute(), 0);
  }

  ngOnDestroy(): void {
    this.sub.unsubscribe();
  }

  private applyFromRoute() {

    const chain = this.getRouteChain(this.route);
    if (!chain.length) return;

    let mergedTrust: TrustHeroConfig = {};

    for (const r of chain) {
      const data = r?.snapshot?.data;
      if (!data) continue;
      if (data["trustHero"]) mergedTrust = { ...mergedTrust, ...data["trustHero"] };
    }

    const deepest = chain[chain.length - 1];
    const rcTitle = deepest?.snapshot?.routeConfig?.title;
    const routeTitle = typeof rcTitle === "string" ? rcTitle : undefined;

    // Base (route-driven)
    const base: Required<TrustHeroConfig> = {
      enabled: mergedTrust.enabled ?? true,
      title: mergedTrust.title ?? routeTitle ?? "SmartUtilitiesAI",
      subtitle: mergedTrust.subtitle ?? this.cfg().subtitle,
      showFeatures: mergedTrust.showFeatures ?? true,
      features: (mergedTrust.features?.length ? mergedTrust.features : DEFAULT_FEATURES) as any,
    };

    // Override (page-driven selection)
    const ov = this.trustHeroSvc.current;

    const next: Required<TrustHeroConfig> = {
      ...base,
      ...(ov ?? {}),
      // keep features stable unless override has non-empty features
      features: ((ov?.features?.length ? ov.features : base.features) as any),
    };

    this.cfg.set(next);
  }

  private getRouteChain(ar: ActivatedRoute): ActivatedRoute[] {
    const arr: ActivatedRoute[] = [];
    let cur: ActivatedRoute | null = ar;

    while (cur) {
      arr.push(cur);
      cur = cur.firstChild ?? null;
    }
    return arr;
  }
}
