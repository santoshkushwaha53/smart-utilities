import { ResultShareComponent, fieldLines } from '../../../../shared/result-share/result-share.component';
import { CommonModule } from "@angular/common";
import { Component, computed, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";

import { CALC_BY_SLUG } from "../data/calculators.registry";
import type { CalcConfig, CalcResult } from "../data/calculators.types";

import { toSignal } from "@angular/core/rxjs-interop";
import type { Observable } from "rxjs";
import { HttpClient } from "@angular/common/http";
import { TrustHeroService } from "../../../../shared/trust-hero/trust-hero.service";
import { effect } from "@angular/core";
import { VizDonutComponent } from "../../../../shared/viz/viz";
import { chartFor } from "../calc-charts";
type NavItem = { slug: string; title: string; desc: string };

type SeoFormula = { name?: string; formula?: string; explain?: string };

type CalcSeoEntry = {
  seoTitle?: string;
  seoDescription?: string;
  keywords?: string[];
  adsenseQuestions?: string[];
  formulas?: SeoFormula[];
  faq?: { q: string; a: string }[];
};

type CalcSeoAll = {
  global?: {
    brand?: string;
    privacyLine?: string;
    disclaimer?: string;
    adsenseSafeNote?: string;
  };
  pages?: {
    shopping?: {
      heroSeo?: { title?: string; description?: string };
      adSections?: Array<{ heading: string; body: string }>;
    };
  };
  calcs?: Record<string, CalcSeoEntry>;
};

@Component({
  standalone: true,
  imports: [VizDonutComponent, ResultShareComponent, CommonModule, FormsModule, RouterLink],
  templateUrl: "./calc-shopping.page.html",
  styleUrls: ["./calc-shopping.page.scss"],
})
export class CalcShoppingPage {
  inputLines() {
    return fieldLines(this.cfg()?.fields as any, this.model() as any);
  }

  private shoppingSlugs = [
    "discount", "percentage-off", "unit-price", "price-compare", "grocery-budget",
    "gst", "gst-discount", "discount-tax", "profit-margin",
  ];
// Update financeSlugs
private trustHero = inject(TrustHeroService);

  activeSlug = signal<string>("discount");
  cfg = signal<CalcConfig | null>(null);
  model = signal<Record<string, any>>({});
  results = signal<CalcResult[]>([]);
  q = signal<string>("");
  chart = computed(() => chartFor(this.cfg()?.slug ?? "", this.model()));

  // =========================
  // ✅ SEO JSON (Shopping)
  // =========================
  private http = inject(HttpClient);

  // ✅ NEW JSON FILE (shopping only)
  private seoAll$ = this.http.get<CalcSeoAll>("/assets/data/calcs-shopping.seo.json") as Observable<CalcSeoAll>;
  seoAll = toSignal<CalcSeoAll | null>(this.seoAll$, { initialValue: null });

  seoEntry = computed<CalcSeoEntry | null>(() => {
    const d = this.seoAll();
    const slug = this.activeSlug();
    return (d?.calcs?.[slug] || null) as CalcSeoEntry | null;
  });

  private brand = computed(() => this.seoAll()?.global?.brand || "SmartUtilitiesAI");
  private privacyLine = computed(
    () => this.seoAll()?.global?.privacyLine || "Runs locally in your browser — no uploads."
  );
  seoDisclaimer = computed(
    () =>
      this.seoAll()?.global?.disclaimer ||
      "Disclaimer: Results are estimates for planning and education. Actual prices, taxes, and store rules may vary."
  );
  seoAdsenseSafeNote = computed(() => this.seoAll()?.global?.adsenseSafeNote || "");

  seoTitle = computed(() => {
    const c = this.cfg();
    const e = this.seoEntry();
    return (e?.seoTitle || `${c?.title || "Calculator"} | ${this.brand()}`) as string;
  });

  seoDescription = computed(() => {
    const c = this.cfg();
    const e = this.seoEntry();
    return (e?.seoDescription || c?.desc || this.privacyLine()) as string;
  });

  seoKeywordsText = computed(() => {
    const c = this.cfg();
    const fromCfg = (c?.keywords || []) as string[];
    const fromJson = (this.seoEntry()?.keywords || []) as string[];
    const keys = (fromCfg.length ? fromCfg : fromJson).slice(0, 18);
    return keys.length ? keys.join(", ") : "";
  });

  // ✅ IMPORTANT: FAQ should come from JSON first (fixes “FAQ not loading”)
  seoFaq = computed(() => {
    const e = this.seoEntry();
    const jsonFaq = (e?.faq || []) as { q: string; a: string }[];
    if (jsonFaq.length) return jsonFaq;

    const c: any = this.cfg();
    return (c?.seo?.faq || []) as { q: string; a: string }[];
  });

  seoFormulaText = computed(() => {
    const e = this.seoEntry();
    const list = (e?.formulas || []) as SeoFormula[];
    if (!list.length) return "";
    const first = list[0];
    return String(first?.formula || "");
  });

  seoFormula = computed(() => this.seoFormulaText() || "");

  seoAdsenseQuestions = computed(() => {
    const e = this.seoEntry();
    const list = (e?.adsenseQuestions || []) as string[];
    if (list.length) return list.slice(0, 8);

    const title = this.cfg()?.title || "this calculator";
    return [
      `How to use ${title}?`,
      `Which inputs are needed for ${title}?`,
      `Can I compare two products with ${title}?`,
      `Does ${title} work offline?`,
      `Does ${title} store my data?`,
    ];
  });

  // =========================
  // UI lists
  // =========================
  allItems = computed<NavItem[]>(() => {
    return this.shoppingSlugs
      .map((s) => CALC_BY_SLUG[s])
      .filter(Boolean)
      .map((c) => ({ slug: c.slug, title: c.title, desc: c.desc }));
  });

  items = computed<NavItem[]>(() => {
    const query = this.q().trim().toLowerCase();
    const list = this.allItems();
    if (!query) return list;
    return list.filter((x) => `${x.title} ${x.desc}`.toLowerCase().includes(query));
  });

  constructor(private route: ActivatedRoute, private router: Router) {
    this.route.paramMap.subscribe((pm) => {
      const slug = pm.get("slug") || "discount";
      this.load(slug);
    });
    // ⭐ HERO TITLE AUTO UPDATE
      effect(() => {
        const title =
          this.cfg()?.title ||
          "Calculator";
    
        const desc =
          this.cfg()?.desc ||
          "Free online calculator";
    
        this.trustHero.set({
          title,
          subtitle: desc,
          enabled: true
        });
      });
  }
 ngOnDestroy(): void 
  {
    this.trustHero.clear();
  }
  load(slug: string): void {
    const s = this.shoppingSlugs.includes(slug) ? slug : "discount";
    this.activeSlug.set(s);

    const c = CALC_BY_SLUG[s] || CALC_BY_SLUG["discount"];
    this.cfg.set(c);

    this.model.set({ ...(c.defaults || {}) });
    this.recompute();
  }

  navTo(slug: string) {
    this.router.navigate(["/tools/calculators/shopping", slug]);
  }

  val(key: string) {
    return this.model()?.[key];
  }

  update(key: string, v: any) {
    this.model.set({ ...this.model(), [key]: v });
    this.recompute();
  }

  reset() {
    const c = this.cfg();
    if (!c) return;
    this.model.set({ ...(c.defaults || {}) });
    this.recompute();
  }

  private recompute() {
    const c = this.cfg();
    if (!c) return;

    try {
      this.results.set(c.compute(this.model()) || []);
    } catch {
      this.results.set([]);
    }
  }
}
