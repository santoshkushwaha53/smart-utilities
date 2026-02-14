// FILE: src/app/pages/tools/calculators/work/calc-work.page.ts
import { CommonModule } from "@angular/common";
import { Component, computed, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { ActivatedRoute, RouterLink } from "@angular/router";
import { TrustHeroService } from "../../../../shared/trust-hero/trust-hero.service";
import { CALC_BY_SLUG } from "../data/calculators.registry";
import type { CalcConfig, CalcResult } from "../data/calculators.types";
import { effect } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import type { Observable } from "rxjs";

// ✅ Use your existing SEO service (single cached JSON)
import { CalcSeoService, CalcSeoEntry } from "../data/calc-seo.service";

type Part = { key: string; label: string; value: number };

type SeoFormula = { name?: string; formula?: string; explain?: string };

// ✅ Strong type (prevents seoAll() becoming {} and breaking templates)
type CalcSeoAll = {
  global?: {
    brand?: string;
    privacyLine?: string;
    disclaimer?: string;
    adsenseSafeNote?: string;
  };
  pages?: Record<string, any>;
  calcs?: Record<string, CalcSeoEntry>;
};

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: "./calc-work.page.html",
  styleUrls: ["./calc-work.page.scss"],
})
export class CalcWorkPage {
  cfg = signal<CalcConfig | null>(null);
  model = signal<Record<string, any>>({});
  results = signal<CalcResult[]>([]);
  activeSlug = signal<string>("salary");

  // ✅ Search query
  query = signal<string>("");

  // =========================
  // ✅ SEO JSON (from service)
  // =========================
  private seoSvc = inject(CalcSeoService);

  // ✅ Force typing so Angular template never gets {}
  private seoAll$ = this.seoSvc.getAll() as unknown as Observable<CalcSeoAll>;
// Update financeSlugs
private trustHero = inject(TrustHeroService);
  // ✅ typed signal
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
      "Disclaimer: Results are estimates for planning and education. Actual rules can vary."
  );

  seoAdsenseSafeNote = computed(() => this.seoAll()?.global?.adsenseSafeNote || "");

  // Title/description shown in the bottom SEO card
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

  // ✅ FAQ from JSON first (fixes “FAQ not loading”)
  seoFaq = computed(() => {
    const e = this.seoEntry() as any;
    const jsonFaq = (e?.faq || []) as { q: string; a: string }[];
    if (jsonFaq.length) return jsonFaq;

    const c: any = this.cfg();
    return (c?.seo?.faq || []) as { q: string; a: string }[];
  });

  // Display 1 formula line (first formula)
  seoFormulaText = computed(() => {
    const e: any = this.seoEntry();
    const list = (e?.formulas || []) as SeoFormula[];
    if (!list.length) return "";
    const first = list[0];
    return String(first?.formula || "");
  });

  seoFormula = computed(() => this.seoFormulaText() || "");

  seoAdsenseQuestions = computed(() => {
    const e: any = this.seoEntry();
    const list = (e?.adsenseQuestions || []) as string[];
    if (list.length) return list.slice(0, 8);

    // fallback
    const title = this.cfg()?.title || "this calculator";
    return [
      `How to use ${title}?`,
      `What inputs are required for ${title}?`,
      `How accurate is ${title}?`,
      `Can I use ${title} offline?`,
      `Does ${title} store my data?`,
    ];
  });

  // =========================
  // Work list + filtering
  // =========================
  workItems = computed(() =>
    Object.values(CALC_BY_SLUG)
      .filter((c): c is CalcConfig => !!c && c.category === "Work")
      .sort((a, b) => a.title.localeCompare(b.title))
  );

  filteredWorkItems = computed(() => {
    const q = (this.query() || "").trim().toLowerCase();
    const items = this.workItems();
    if (!q) return items;

    return items.filter((c) => {
      const hay = [c.title, c.desc, ...(c.keywords || []), c.slug].join(" ").toLowerCase();
      return hay.includes(q);
    });
  });

  constructor(private route: ActivatedRoute) {
    this.route.paramMap.subscribe((pm) => {
      const slug = pm.get("slug") || "salary";
      this.load(slug);
    });
    // ⭐ HERO TITLE AUTO UPDATE
      effect(() => {
        const title =
          this.seoTitle() ||
          this.cfg()?.title ||
          "Calculator";
    
        const desc =
          this.seoDescription() ||
          this.cfg()?.desc ||
          "Free online calculator";
    
        this.trustHero.set({
          title,
          subtitle: desc,
          enabled: true
        });
      });
  }

  setQuery(v: string): void {
    this.query.set(v || "");

    // Optional: if current active slug is filtered out, auto-load first match
    const list = this.filteredWorkItems();
    if (list.length > 0 && !list.some((x) => x.slug === this.activeSlug())) {
      this.load(list[0].slug);
    }
  }
  ngOnDestroy(): void 
  {
    this.trustHero.clear();
  }
  load(slug: string): void {
    const found = CALC_BY_SLUG[slug];
    const fallback = CALC_BY_SLUG["salary"];
    const c = found && found.category === "Work" ? found : fallback;

    this.cfg.set(c);
    this.activeSlug.set(c.slug);
    this.model.set({ ...(c.defaults || {}) });
    this.recompute();
  }

  val(key: string) {
    return this.model()[key];
  }

  update(key: string, v: any): void {
    this.model.set({ ...this.model(), [key]: v });
    this.recompute();
  }

  reset(): void {
    const c = this.cfg();
    if (!c) return;
    this.model.set({ ...(c.defaults || {}) });
    this.recompute();
  }

  private recompute(): void {
    const c = this.cfg();
    if (!c) return;
    try {
      this.results.set(c.compute(this.model()) || []);
    } catch {
      this.results.set([]);
    }
  }

  /* ===========================
     Donut chart helpers
     Works only if calculator config exposes breakdown(v)
     =========================== */

  parts = computed<Part[]>(() => {
    const c: any = this.cfg();
    if (!c || typeof c.breakdown !== "function") return [];
    try {
      const raw = c.breakdown(this.model()) as Array<{ key: string; label: string; value: number }>;
      const cleaned = (raw || [])
        .map((x) => ({ key: String(x.key), label: String(x.label), value: Number(x.value) || 0 }))
        .filter((x) => x.value > 0);
      return cleaned;
    } catch {
      return [];
    }
  });

  private totalParts(): number {
    return this.parts().reduce((s, p) => s + (p.value || 0), 0);
  }

  pctOf(p: Part): string {
    const total = this.totalParts();
    if (total <= 0) return "0%";
    const pct = (p.value / total) * 100;
    return `${Math.round(pct)}%`;
  }

  donutBg(): string {
    const ps = this.parts();
    const total = this.totalParts();
    if (!ps.length || total <= 0) return "conic-gradient(rgba(148,163,184,.6) 0 100%)";

    const colors = [
      "rgba(34,197,94,.85)",
      "rgba(59,130,246,.85)",
      "rgba(234,179,8,.85)",
      "rgba(239,68,68,.85)",
      "rgba(168,85,247,.85)",
      "rgba(20,184,166,.85)",
      "rgba(244,114,182,.85)",
      "rgba(148,163,184,.85)",
    ];

    let acc = 0;
    const stops: string[] = [];

    ps.forEach((p, i) => {
      const pct = (p.value / total) * 100;
      const start = acc;
      const end = acc + pct;
      const col = colors[i % colors.length];
      stops.push(`${col} ${start}% ${end}%`);
      acc = end;
    });

    if (acc < 100) stops.push(`rgba(148,163,184,.35) ${acc}% 100%`);
    return `conic-gradient(${stops.join(", ")})`;
  }
}
