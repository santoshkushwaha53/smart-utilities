import { ResultShareComponent, fieldLines } from '../../../../shared/result-share/result-share.component';
import { CommonModule } from "@angular/common";
import { Component, computed, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { ActivatedRoute, RouterLink, Router } from "@angular/router";

import { CALC_BY_SLUG } from "../data/calculators.registry";
import type { CalcConfig, CalcResult } from "../data/calculators.types";
import { n, round2, clamp, fmtINR } from "../data/calculators.types";

import { toSignal } from "@angular/core/rxjs-interop";
import { CalcSeoService, CalcSeoEntry } from "../data/calc-seo.service";
import { TrustHeroService } from "../../../../shared/trust-hero/trust-hero.service";
import { effect } from "@angular/core";
// ✅ Needed for hard-typing the service observable
import type { Observable } from "rxjs";

type NavItem = { slug: string; title: string; desc: string };

// ✅ Strong type so TS stops inferring {}
type CalcSeoAll = {
  global?: {
    brand?: string;
    privacyLine?: string;
    disclaimer?: string;
    adsenseSafeNote?: string;
  };
  calcs?: Record<string, CalcSeoEntry>;
};

type EmiRow = {
  monthIndex: number;
  label: string;
  emi: number;
  principal: number;
  interest: number;
  gst: number;
  fees: number;
  outflow: number;
  balance: number;

  emiFmt: string;
  principalFmt: string;
  interestFmt: string;
  gstFmt: string;
  feesFmt: string;
  outflowFmt: string;
  balanceFmt: string;
};

type EmiSummary = {
  principal: number;
  totalInterest: number;
  baseEmi: number;
  baseTotal: number;

  processingFee: number;
  monthlyFee: number;
  feesTotal: number;

  gstPct: number;
  gstOn: "none" | "emi" | "interest" | "fees" | "emi+fees";
  gstTotal: number;

  grandTotal: number;

  principalFmt: string;
  totalInterestFmt: string;
  baseEmiFmt: string;
  baseTotalFmt: string;

  processingFeeFmt: string;
  monthlyFeeFmt: string;
  feesTotalFmt: string;

  gstTotalFmt: string;
  feesGstTotalFmt: string;

  grandTotalFmt: string;
};

@Component({
  standalone: true,
  imports: [ResultShareComponent, CommonModule, FormsModule, RouterLink],
  templateUrl: "./calc-finance.page.html",
  styleUrl: "./calc-finance.page.scss",
})
export class CalcFinancePage {
  inputLines() {
    return fieldLines(this.cfg()?.fields as any, this.model() as any);
  }

// FILE: src/app/pages/tools/calculators/calc-finance.page.ts
// Update financeSlugs
private trustHero = inject(TrustHeroService);

private financeSlugs = [
  "emi",

  // ✅ NEW segment EMI calculators
  "emi-car-loan",
  "emi-home-loan",
  "emi-personal-loan",
  "emi-credit-card-loan",

  // ✅ NEW CC tools
  "cc-cash-withdrawal",
  "cc-balance-transfer",

  // ✅ NEW refinance
  "loan-transfer",

  // existing
  "loan-eligibility",
  "simple-interest",
  "compound-interest",
  "sip",
  "fd",
  "rd",
  "gst",
  "gst-discount",
];


  activeSlug = signal<string>("emi");
  cfg = signal<CalcConfig | null>(null);
  model = signal<Record<string, any>>({});
  results = signal<CalcResult[]>([]);
  q = signal<string>("");

  // ✅ EMI UI toggles
  showSchedule = signal<boolean>(true);
  showCharts = signal<boolean>(true);

  // ✅ EMI schedule
  scheduleAll = signal<EmiRow[]>([]);
  selectedYear = signal<number>(1);

  // =========================
  // ✅ SEO (FIXED TYPING)
  // =========================
  private seoSvc = inject(CalcSeoService);

  // Force the observable to be typed (prevents seoAll() becoming {})
  private seoAll$ = this.seoSvc.getAll() as unknown as Observable<CalcSeoAll>;

  // ✅ typed signal
  seoAll = toSignal<CalcSeoAll | null>(this.seoAll$, { initialValue: null });

  seoEntry = computed<CalcSeoEntry | null>(() => {
    const d = this.seoAll();
    const slug = this.activeSlug();
    return (d?.calcs?.[slug] || null) as CalcSeoEntry | null;
  });

  private brand = computed(() => this.seoAll()?.global?.brand || "SmartUtilitiesAI");
  private privacyLine = computed(() => this.seoAll()?.global?.privacyLine || "Runs locally in your browser. No uploads.");
  seoDisclaimer = computed(() => this.seoAll()?.global?.disclaimer || "Use as an estimate. Actual lender terms can vary.");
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
    const keys = (c?.keywords || []) as string[];
    return keys.length ? keys.join(", ") : "";
  });

 seoFaq = computed(() => {
  const e = this.seoEntry() as any;
  const jsonFaq = (e?.faq || []) as { q: string; a: string }[];
  if (jsonFaq.length) return jsonFaq;

  // fallback (if you also store some faq in registry)
  const c = this.cfg() as any;
  return (c?.seo?.faq || []) as { q: string; a: string }[];
});


  seoFormulaText = computed(() => {
    const e = this.seoEntry();
    const list: any[] = (e?.formulas || []) as any[];
    if (!list.length) return "";
    const first = list[0];
    if (!first) return "";
    if (typeof first === "string") return first;
    return String(first.formula || first.text || "");
  });

  seoFormula = computed(() => this.seoFormulaText() || "");

  seoAdsenseQuestions = computed(() => {
    const c = this.cfg();
    const title = c?.title || "this calculator";

    const faq = this.seoFaq() || [];
    const fromFaq = faq
      .map((x) => (x?.q || "").trim())
      .filter(Boolean)
      .slice(0, 6);

    if (fromFaq.length) return fromFaq;

    return [
      `How to use ${title}?`,
      `What inputs are required for ${title}?`,
      `How accurate is ${title}?`,
      `Can I use ${title} offline?`,
      `Does ${title} store my data?`,
    ];
  });

  // =========================
  // UI lists
  // =========================
  financeItems = computed<NavItem[]>(() => {
    const query = this.q().trim().toLowerCase();
    const items = this.financeSlugs
      .map((s) => CALC_BY_SLUG[s])
      .filter(Boolean)
      .map((c) => ({ slug: c.slug, title: c.title, desc: c.desc }));

    if (!query) return items;
    return items.filter((x) => `${x.title} ${x.desc}`.toLowerCase().includes(query));
  });

// Replace your current isEmi computed with this (same name, so template stays unchanged)

isEmi = computed(() => {
  const s = this.activeSlug();
  return s === "emi"
    || s === "emi-car-loan"
    || s === "emi-home-loan"
    || s === "emi-personal-loan"
    || s === "emi-credit-card-loan";
});


  yearOptions = computed(() => {
    const rows = this.scheduleAll();
    const months = rows.length;
    const years = Math.max(1, Math.ceil(months / 12));
    const out: { value: number; label: string }[] = [];
    for (let y = 1; y <= years; y++) out.push({ value: y, label: `Year ${y}` });
    return out;
  });

  scheduleYear = computed(() => {
    const y = this.selectedYear();
    const rows = this.scheduleAll();
    const start = (y - 1) * 12;
    return rows.slice(start, start + 12);
  });

  emiSummary = computed<EmiSummary | null>(() => {
    if (!this.isEmi()) return null;

    const P = Math.max(0, n(this.model()?.["p"] ?? this.model()?.["principal"]));
   const rr = this.resolveAnnualRate();
const annual = rr.annual;

    const N = Math.max(1, Math.floor(n(this.model()?.["n"] ?? this.model()?.["months"], 1)));

    if (!isFinite(P) || !isFinite(annual) || !isFinite(N) || P <= 0 || N <= 0) return null;

    const r = annual / 12 / 100;
    const baseEmi = r === 0 ? P / N : (P * r * Math.pow(1 + r, N)) / (Math.pow(1 + r, N) - 1);
    const baseTotal = baseEmi * N;
    const totalInterest = baseTotal - P;

    const processingFee = Math.max(0, n(this.model()?.["processingFee"], 0));
    const monthlyFee = Math.max(0, n(this.model()?.["monthlyFee"], 0));
    const feesTotal = processingFee + monthlyFee * N;

    const gstPct = clamp(n(this.model()?.["gstPct"], 0), 0, 28);
    const gstOn = String(this.model()?.["gstOn"] || "none") as EmiSummary["gstOn"];

    const rows = this.scheduleAll();
    const gstTotal = rows.reduce((a, b) => a + (b.gst || 0), 0);

    const grandTotal = baseTotal + feesTotal + gstTotal;

    return {
      principal: P,
      totalInterest,
      baseEmi,
      baseTotal,

      processingFee,
      monthlyFee,
      feesTotal,

      gstPct,
      gstOn,
      gstTotal,

      grandTotal,

      principalFmt: fmtINR(P),
      totalInterestFmt: fmtINR(totalInterest),
      baseEmiFmt: fmtINR(baseEmi),
      baseTotalFmt: fmtINR(baseTotal),

      processingFeeFmt: fmtINR(processingFee),
      monthlyFeeFmt: fmtINR(monthlyFee),
      feesTotalFmt: fmtINR(feesTotal),

      gstTotalFmt: fmtINR(gstTotal),
      feesGstTotalFmt: fmtINR(feesTotal + gstTotal),

      grandTotalFmt: fmtINR(grandTotal),
    };
  });

  constructor(private route: ActivatedRoute, private router: Router) {
    this.route.paramMap.subscribe((pm) => {
      const slug = pm.get("slug") || "emi";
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
    const s = this.financeSlugs.includes(slug) ? slug : "emi";
    this.activeSlug.set(s);

    const c = CALC_BY_SLUG[s] || CALC_BY_SLUG["emi"];
    this.cfg.set(c);

    const base = { ...(c.defaults || {}) };

    if (s === "emi") {
      base["processingFee"] ??= 0;
      base["monthlyFee"] ??= 0;
      base["gstPct"] ??= 0;
      base["gstOn"] ??= "none";
      this.showCharts.set(true);
      this.showSchedule.set(true);
      this.selectedYear.set(1);
    }

    this.model.set(base);
    this.recompute();
  }

  navTo(slug: string) {
    this.router.navigate(["/tools/calculators/finance", slug]);
  }

  val(key: string) {
    return this.model()?.[key];
  }

  update(key: string, v: any) {
    this.model.set({ ...this.model(), [key]: v });
    if (this.isEmi()) this.showCharts.set(true);
    this.recompute();
  }

  reset() {
    const c = this.cfg();
    if (!c) return;

    const base = { ...(c.defaults || {}) };
    if (this.isEmi()) {
      base["processingFee"] = 0;
      base["monthlyFee"] = 0;
      base["gstPct"] = 0;
      base["gstOn"] = "none";
      this.showCharts.set(true);
      this.showSchedule.set(true);
      this.selectedYear.set(1);
    }

    this.model.set(base);
    this.recompute();
  }

  private recompute() {
    const c = this.cfg();
    if (!c) return;

    try {
      const out = c.compute(this.model());
      this.results.set(out || []);
    } catch {
      this.results.set([]);
    }

    if (this.isEmi()) {
      const s = this.buildEmiSchedule();
      this.scheduleAll.set(s);

      const sum = this.emiSummary();
      if (sum) {
        const skip = ["Monthly EMI", "Total interest", "Total payable"];
        const used = Number(this.model()?.["paidMonths"]) > 0 || Number(this.model()?.["prepayAmount"]) > 0;
        const early = used ? this.results().filter((r) => !skip.includes(r.label)) : [];
        this.results.set([
          { label: "Monthly EMI (base)", value: sum.baseEmiFmt, hint: "Calculated from principal, rate, tenure" },
          { label: "Total interest (base)", value: sum.totalInterestFmt },
          { label: "Total payable (base EMI total)", value: sum.baseTotalFmt },
          { label: "Processing fee (one-time)", value: sum.processingFeeFmt },
          {
            label: "Total monthly fees",
            value: fmtINR(sum.monthlyFee * Math.max(1, Math.floor(n(this.model()?.["n"] ?? this.model()?.["months"], 1)))),
          },
          { label: "Total GST", value: sum.gstTotalFmt, hint: sum.gstPct > 0 ? `GST ${sum.gstPct}% on ${sum.gstOn}` : "No GST applied." },
          { label: "Grand total outflow", value: sum.grandTotalFmt, hint: "Base EMI total + fees + GST + one-time costs" },
          ...early,
        ]);
      }
    }
  }

  private buildEmiSchedule(): EmiRow[] {
    const P0 = Math.max(0, n(this.model()?.["p"] ?? this.model()?.["principal"]));
    const rr = this.resolveAnnualRate();
const annual = rr.annual;

    const N = Math.max(1, Math.floor(n(this.model()?.["n"] ?? this.model()?.["months"], 1)));

    if (!isFinite(P0) || !isFinite(annual) || !isFinite(N) || P0 <= 0 || N <= 0) return [];

    const processingFee = Math.max(0, n(this.model()?.["processingFee"], 0));
    const monthlyFee = Math.max(0, n(this.model()?.["monthlyFee"], 0));
    const gstPct = clamp(n(this.model()?.["gstPct"], 0), 0, 28);
    const gstOn = String(this.model()?.["gstOn"] || "none") as EmiSummary["gstOn"];

    const r = annual / 12 / 100;
    const emi = r === 0 ? P0 / N : (P0 * r * Math.pow(1 + r, N)) / (Math.pow(1 + r, N) - 1);

    let balance = P0;
    const rows: EmiRow[] = [];

    for (let i = 1; i <= N; i++) {
      const interest = r === 0 ? 0 : balance * r;
      const principal = Math.max(0, emi - interest);
      balance = Math.max(0, balance - principal);

      const fees = monthlyFee + (i === 1 ? processingFee : 0);

      const gstBase =
        gstPct <= 0 ? 0 :
        gstOn === "emi" ? emi :
        gstOn === "interest" ? interest :
        gstOn === "fees" ? fees :
        gstOn === "emi+fees" ? (emi + fees) :
        0;

      const gst = gstBase * (gstPct / 100);
      const outflow = emi + fees + gst;

      const y = Math.ceil(i / 12);
      const m = ((i - 1) % 12) + 1;

      rows.push({
        monthIndex: i,
        label: `Y${y}-M${m}`,
        emi: round2(emi),
        principal: round2(principal),
        interest: round2(interest),
        gst: round2(gst),
        fees: round2(fees),
        outflow: round2(outflow),
        balance: round2(balance),

        emiFmt: fmtINR(emi),
        principalFmt: fmtINR(principal),
        interestFmt: fmtINR(interest),
        gstFmt: fmtINR(gst),
        feesFmt: fmtINR(fees),
        outflowFmt: fmtINR(outflow),
        balanceFmt: fmtINR(balance),
      });
    }

    const years = Math.max(1, Math.ceil(rows.length / 12));
    if (this.selectedYear() > years) this.selectedYear.set(1);

    return rows;
  }

  // CHARTS
  pieSlices = computed(() => {
    const s = this.emiSummary();
    if (!s) return [];

    const a = Math.max(0.000001, s.principal);
    const b = Math.max(0.000001, s.totalInterest);
    const c = Math.max(0.000001, s.feesTotal + s.gstTotal);
    const total = a + b + c;
    const vals = [a, b, c].map((x) => x / total);

    let start = -Math.PI / 2;
    const out: { d: string; i: number }[] = [];

    for (let i = 0; i < vals.length; i++) {
      const end = start + vals[i] * Math.PI * 2;
      out.push({ d: this.arcPath(0, 0, 46, start, end), i });
      start = end;
    }
    return out;
  });

  private arcPath(cx: number, cy: number, r: number, a0: number, a1: number) {
    const x0 = cx + r * Math.cos(a0);
    const y0 = cy + r * Math.sin(a0);
    const x1 = cx + r * Math.cos(a1);
    const y1 = cy + r * Math.sin(a1);
    const large = a1 - a0 > Math.PI ? 1 : 0;
    return [`M ${x0} ${y0}`, `A ${r} ${r} 0 ${large} 1 ${x1} ${y1}`, `L ${cx} ${cy}`, "Z"].join(" ");
  }

  linePaths = computed(() => {
    const rows = this.scheduleAll();
    if (!rows.length) return { balance: "", cumInterest: "" };

    const W = 460, H = 120, left = 40, top = 20;

    const balances = rows.map((r) => r.balance);
    const cumInterest: number[] = [];
    let acc = 0;
    for (const r of rows) { acc += r.interest; cumInterest.push(acc); }

    const maxY = Math.max(1, Math.max(...balances), Math.max(...cumInterest));
    const toX = (i: number) => left + i * (W / Math.max(1, rows.length - 1));
    const toY = (v: number) => top + (H - (v / maxY) * H);

    const mk = (arr: number[]) => {
      let d = "";
      for (let i = 0; i < arr.length; i++) {
        d += (i === 0 ? `M ${toX(i)} ${toY(arr[i])}` : ` L ${toX(i)} ${toY(arr[i])}`);
      }
      return d;
    };

    return { balance: mk(balances), cumInterest: mk(cumInterest) };
  });

  // CSV
  downloadCsv(mode: "year" | "all") {
    const rows = mode === "year" ? this.scheduleYear() : this.scheduleAll();
    if (!rows.length) return;

    const header = ["Month", "EMI", "Principal", "Interest", "GST", "Fees", "TotalOutflow", "Balance"];
    const lines = [header.join(",")];

    for (const r of rows) {
      lines.push([
        r.label,
        r.emi.toFixed(2),
        r.principal.toFixed(2),
        r.interest.toFixed(2),
        r.gst.toFixed(2),
        r.fees.toFixed(2),
        r.outflow.toFixed(2),
        r.balance.toFixed(2),
      ].join(","));
    }

    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = mode === "year" ? `emi_schedule_year_${this.selectedYear()}.csv` : "emi_schedule_all.csv";
    a.click();

    setTimeout(() => URL.revokeObjectURL(url), 500);
  }

  // template helpers
isEmiNow(): boolean { return this.isEmi(); }

  showChartsNow(): boolean { return this.showCharts(); }
  showScheduleNow(): boolean { return this.showSchedule(); }
  // Add inside CalcFinancePage class (near other helpers)

private resolveAnnualRate(): { annual: number; note: string } {
  const nominal = Math.max(0, n(this.model()?.["r"] ?? this.model()?.["rate"]));
  const mode = String(this.model()?.["rateMode"] || "nominal"); // nominal | addon | effective
  const add = Math.max(0, n(this.model()?.["effAddPct"], 0));
  const eff = Math.max(0, n(this.model()?.["effApr"], 0));

  if (mode === "effective" && eff > 0) return { annual: eff, note: `Using Effective APR ${eff}%` };
  if (mode === "addon" && add > 0) return { annual: nominal + add, note: `Nominal ${nominal}% + add-on ${add}%` };
  return { annual: nominal, note: `Nominal ${nominal}%` };
}

}
