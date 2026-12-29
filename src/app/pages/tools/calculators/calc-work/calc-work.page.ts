import { ResultShareComponent, fieldLines } from '../../../../shared/result-share/result-share.component';
// FILE: src/app/pages/tools/calculators/work/calc-work.page.ts
import { CommonModule } from "@angular/common";
import { Component, OnDestroy, computed, effect, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { toSignal } from "@angular/core/rxjs-interop";
import type { Observable } from "rxjs";

import { TrustHeroService } from "../../../../shared/trust-hero/trust-hero.service";
import { CALC_BY_SLUG } from "../data/calculators.registry";
import type { CalcConfig, CalcResult } from "../data/calculators.types";
import { CalcSeoService, CalcSeoEntry } from "../data/calc-seo.service";
import { VizDonutComponent } from "../../../../shared/viz/viz";

type Part = { key: string; label: string; value: number };
type SeoFormula = { name?: string; formula?: string; explain?: string };

type CalcSeoAll = {
  global?: { brand?: string; privacyLine?: string; disclaimer?: string; adsenseSafeNote?: string };
  pages?: Record<string, any>;
  calcs?: Record<string, CalcSeoEntry>;
};

type CompareDelta = {
  label: string;
  curVal: string;
  cmpVal: string;
  diff: string;
  sign: "" | "+" | "-";
  verdict: "better" | "worse" | "neutral";
};

type NextAction = { slug: string; label: string; hint: string };

@Component({
  standalone: true,
  imports: [VizDonutComponent, ResultShareComponent, CommonModule, FormsModule, RouterLink],
  templateUrl: "./calc-work.page.html",
  styleUrls: ["./calc-work.page.scss"],
})
export class CalcWorkPage implements OnDestroy {
  inputLines() {
    return fieldLines(this.cfg()?.fields as any, this.model() as any);
  }

  // Core state
  cfg = signal<CalcConfig | null>(null);
  model = signal<Record<string, any>>({});
  results = signal<CalcResult[]>([]);
  activeSlug = signal<string>("salary");
  query = signal<string>("");

  // Compare mode — fully in-memory, clears on refresh
  compareOpen = signal(false);
  compareModel = signal<Record<string, any>>({});

  // Services
  private seoSvc = inject(CalcSeoService);
  private trustHero = inject(TrustHeroService);
  private router = inject(Router);

  // SEO — fixed: use work-specific file (was incorrectly loading Finance SEO)
  private seoAll$ = this.seoSvc.getAllFrom(
    "/assets/data/calcs-work.seo.json"
  ) as unknown as Observable<CalcSeoAll>;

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

  seoFaq = computed(() => {
    const e = this.seoEntry() as any;
    const jsonFaq = (e?.faq || []) as { q: string; a: string }[];
    if (jsonFaq.length) return jsonFaq;
    const c: any = this.cfg();
    return (c?.seo?.faq || []) as { q: string; a: string }[];
  });

  seoFormulaText = computed(() => {
    const e: any = this.seoEntry();
    const list = (e?.formulas || []) as SeoFormula[];
    if (!list.length) return "";
    return String(list[0]?.formula || "");
  });

  seoFormula = computed(() => this.seoFormulaText() || "");

  seoAdsenseQuestions = computed(() => {
    const e: any = this.seoEntry();
    const list = (e?.adsenseQuestions || []) as string[];
    if (list.length) return list.slice(0, 8);
    const title = this.cfg()?.title || "this calculator";
    return [
      `How to use ${title}?`,
      `What inputs are required for ${title}?`,
      `How accurate is ${title}?`,
      `Can I use ${title} offline?`,
      `Does ${title} store my data?`,
    ];
  });

  // Work list + filtering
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

  // Compare results — computed from compareModel, separate from main model
  compareResults = computed<CalcResult[]>(() => {
    if (!this.compareOpen()) return [];
    const c = this.cfg();
    if (!c) return [];
    try {
      return c.compute(this.compareModel()) || [];
    } catch {
      return [];
    }
  });

  // Delta between Scenario A (current) and Scenario B (compare)
  compareDeltas = computed<CompareDelta[]>(() => {
    if (!this.compareOpen()) return [];
    const cur = this.results();
    const cmp = this.compareResults();
    if (!cur.length || !cmp.length) return [];

    return cur
      .map((r) => {
        const match = cmp.find((c) => c.label === r.label);
        if (!match) return null;
        const curNum = this.parseNum(r.value);
        const cmpNum = this.parseNum(match.value);
        const rawDiff = cmpNum - curNum;
        const sign: "" | "+" | "-" = rawDiff > 0.01 ? "+" : rawDiff < -0.01 ? "-" : "";
        const diff =
          sign === ""
            ? "—"
            : (sign === "+" ? "+" : "−") + this.formatNum(Math.abs(rawDiff), r.value);
        const verdict = this.calcVerdict(r.label, rawDiff);
        return { label: r.label, curVal: r.value, cmpVal: match.value, diff, sign, verdict };
      })
      .filter(Boolean) as CompareDelta[];
  });

  // Regime quick-toggle: shows for calcs that have a "regime" field
  hasRegimeField = computed(() => !!(this.cfg()?.fields?.some((f) => f.key === "regime")));

  // What-if: main numeric field to quick-adjust per calculator
  whatIfKey = computed<string | null>(() => {
    const map: Record<string, string> = {
      salary: "gross",
      "income-tax": "taxable",
      "salary-hike": "current",
      "ctc-to-inhand": "monthlyCtc",
      "inhand-to-ctc": "targetInhand",
    };
    return map[this.activeSlug()] ?? null;
  });

  // Related calculator suggestions (router-state prefill, no storage)
  nextActions = computed<NextAction[]>(() => {
    const slug = this.activeSlug();
    const map: Record<string, NextAction[]> = {
      salary: [
        { slug: "income-tax", label: "Income Tax (Quick)", hint: "Compare old vs new regime" },
        { slug: "hra", label: "HRA Exemption", hint: "Reduce taxable income with rent" },
        { slug: "commute-cost", label: "Commute Cost", hint: "Real in-hand after daily travel" },
      ],
      "income-tax": [
        { slug: "salary", label: "Full Salary Breakdown", hint: "With PF, deductions & take-home" },
        { slug: "hra", label: "Add HRA Exemption", hint: "Lower taxable income" },
        { slug: "ctc-to-inhand", label: "Estimate In-hand", hint: "Monthly take-home from CTC" },
      ],
      hra: [
        { slug: "salary", label: "Full Salary Calculator", hint: "Include HRA in full breakdown" },
        { slug: "income-tax", label: "Income Tax Impact", hint: "Total tax after exemptions" },
        { slug: "pf", label: "PF / EPF Calculator", hint: "Add PF to your plan" },
      ],
      "ctc-to-inhand": [
        { slug: "salary", label: "Full Salary Breakdown", hint: "Detailed split with tax slabs" },
        { slug: "inhand-to-ctc", label: "Reverse: In-hand to CTC", hint: "Work back from target" },
        { slug: "commute-cost", label: "Commute Cost", hint: "True cost after daily travel" },
      ],
      "inhand-to-ctc": [
        { slug: "ctc-to-inhand", label: "CTC to In-hand", hint: "Forward calculation" },
        { slug: "salary", label: "Full Salary Calculator", hint: "Detailed breakdown with tax" },
      ],
      "commute-cost": [
        { slug: "wfh-cost", label: "WFH Cost", hint: "Compare working from home" },
        { slug: "salary", label: "Salary Take-home", hint: "See real in-hand after deductions" },
      ],
      "wfh-cost": [
        { slug: "commute-cost", label: "Commute Cost", hint: "Compare going to office" },
        { slug: "salary", label: "Salary Calculator", hint: "Overall take-home estimate" },
      ],
      "salary-hike": [
        { slug: "salary", label: "Full Salary Breakdown", hint: "After hike, with tax impact" },
        { slug: "income-tax", label: "Income Tax Impact", hint: "How hike affects your tax" },
      ],
      pf: [
        { slug: "salary", label: "Salary Calculator", hint: "Full breakdown including PF" },
        { slug: "gratuity", label: "Gratuity Calculator", hint: "Plan long-term benefit" },
      ],
      gratuity: [
        { slug: "pf", label: "PF / EPF Calculator", hint: "Monthly PF deductions" },
        { slug: "leave-encashment", label: "Leave Encashment", hint: "Another exit benefit" },
      ],
      "leave-encashment": [
        { slug: "gratuity", label: "Gratuity Calculator", hint: "Combined exit benefits" },
        { slug: "notice-period-buyout", label: "Notice Period Buyout", hint: "Buyout cost calculation" },
      ],
      "notice-period-buyout": [
        { slug: "leave-encashment", label: "Leave Encashment", hint: "Other exit benefit" },
        { slug: "salary", label: "Salary Calculator", hint: "Monthly salary breakdown" },
      ],
      "hourly-rate": [
        { slug: "overtime-pay", label: "Overtime Pay", hint: "Extra hours calculation" },
        { slug: "salary", label: "Monthly Salary Estimate", hint: "Convert to monthly earnings" },
      ],
      "overtime-pay": [
        { slug: "hourly-rate", label: "Hourly Rate", hint: "Calculate your base hourly rate" },
        { slug: "salary", label: "Salary Calculator", hint: "Total monthly earnings breakdown" },
      ],
    };
    return (
      map[slug] ?? [
        { slug: "salary", label: "Salary Calculator", hint: "Full salary breakdown" },
        { slug: "income-tax", label: "Income Tax", hint: "Quick tax estimate" },
      ]
    );
  });

  constructor(private route: ActivatedRoute) {
    this.route.paramMap.subscribe((pm) => {
      const slug = pm.get("slug") || "salary";
      this.load(slug);
    });

    effect(() => {
      const title = this.cfg()?.title || "Calculator";
      const desc = this.cfg()?.desc || "Free online calculator";
      this.trustHero.set({ title, subtitle: desc, enabled: true });
    });
  }

  setQuery(v: string): void {
    this.query.set(v || "");
    const list = this.filteredWorkItems();
    if (list.length > 0 && !list.some((x) => x.slug === this.activeSlug())) {
      this.load(list[0].slug);
    }
  }

  ngOnDestroy(): void {
    this.trustHero.clear();
  }

  load(slug: string): void {
    const found = CALC_BY_SLUG[slug];
    const fallback = CALC_BY_SLUG["salary"];
    const c = found && found.category === "Work" ? found : fallback;

    this.cfg.set(c);
    this.activeSlug.set(c.slug);
    this.compareOpen.set(false); // reset compare when switching calculator

    // Router-state prefill from next-action card navigation (not persistent storage)
    const state = (window.history.state || {}) as Record<string, any>;
    const prefill = state["prefill"];
    if (prefill && typeof prefill === "object") {
      const defaults = c.defaults || {};
      const merged: Record<string, any> = { ...defaults };
      Object.keys(prefill).forEach((k) => {
        if (k in defaults) merged[k] = prefill[k];
      });
      this.model.set(merged);
    } else {
      this.model.set({ ...(c.defaults || {}) });
    }
    this.recompute();
  }

  val(key: string): any {
    return this.model()[key];
  }

  valCmp(key: string): any {
    return this.compareModel()[key];
  }

  update(key: string, v: any): void {
    this.model.set({ ...this.model(), [key]: v });
    this.recompute();
  }

  updateCompare(key: string, v: any): void {
    this.compareModel.set({ ...this.compareModel(), [key]: v });
  }

  reset(): void {
    const c = this.cfg();
    if (!c) return;
    this.model.set({ ...(c.defaults || {}) });
    this.recompute();
  }

  toggleCompare(): void {
    if (!this.compareOpen()) {
      // Seed Scenario B with current values on open
      this.compareModel.set({ ...this.model() });
    }
    this.compareOpen.update((v) => !v);
  }

  copyToCompare(): void {
    this.compareModel.set({ ...this.model() });
  }

  // Quick percentage adjustment for the main numeric field
  adjustField(key: string | null | undefined, factor: number): void {
    if (!key) return;
    const cur = Number(this.model()[key]) || 0;
    this.update(key, Math.max(0, Math.round(cur * factor)));
  }

  // Navigate to related calculator, passing current inputs as router state (not storage)
  navigateToCalc(targetSlug: string): void {
    this.router.navigate(["/tools/calculators/work", targetSlug], {
      state: { prefill: this.model() },
    });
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

  /* Donut chart helpers — unchanged */
  parts = computed<Part[]>(() => {
    const c: any = this.cfg();
    if (!c || typeof c.breakdown !== "function") return [];
    try {
      const raw = c.breakdown(this.model()) as Array<{ key: string; label: string; value: number }>;
      return (raw || [])
        .map((x) => ({ key: String(x.key), label: String(x.label), value: Number(x.value) || 0 }))
        .filter((x) => x.value > 0);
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
    return `${Math.round((p.value / total) * 100)}%`;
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
      const col = colors[i % colors.length];
      stops.push(`${col} ${acc}% ${acc + pct}%`);
      acc += pct;
    });
    if (acc < 100) stops.push(`rgba(148,163,184,.35) ${acc}% 100%`);
    return `conic-gradient(${stops.join(", ")})`;
  }

  /* Delta computation helpers */
  private parseNum(s: string): number {
    return parseFloat(s.replace(/[₹MYR,\s]/g, "").replace(/[^0-9.-]/g, "")) || 0;
  }

  private formatNum(abs: number, sample: string): string {
    if (sample.includes("%")) return abs.toFixed(1) + "%";
    return abs.toLocaleString("en-IN", { maximumFractionDigits: 0 });
  }

  private calcVerdict(label: string, rawDiff: number): "better" | "worse" | "neutral" {
    if (Math.abs(rawDiff) < 0.01) return "neutral";
    const l = label.toLowerCase();
    if (l.includes("take-home") || l.includes("in-hand") || l.includes("net")) {
      return rawDiff > 0 ? "better" : "worse";
    }
    if (l.includes("income tax") || (l.includes("tax") && l.includes("annual"))) {
      return rawDiff < 0 ? "better" : "worse";
    }
    return "neutral";
  }
}
