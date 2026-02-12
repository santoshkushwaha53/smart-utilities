// =========================================================
// FILE: src/app/pages/tools/calculators/calc-detail.page.ts
// (FULL REPLACE)
// =========================================================

import { CommonModule, isPlatformBrowser } from "@angular/common";
import {
  Component,
  Inject,
  PLATFORM_ID,
  computed,
  signal,
  AfterViewInit,
  ElementRef,
  ViewChild,
} from "@angular/core";
import { FormsModule } from "@angular/forms";
import { ActivatedRoute, RouterLink } from "@angular/router";
import Chart from "chart.js/auto";

import { CALC_BY_SLUG } from "./data/calculators.registry";
import type { CalcConfig, CalcResult } from "./data/calculators.types";

type Seg = { id: string; title: string };

type NavItem = {
  slug: string;
  title: string;
  icon: string;
  category: string;
  desc?: string;
};

type WidgetGroup = {
  title: string;
  hint: string;
  items: Array<{ slug: string; title: string; icon: string; desc: string }>;
};

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: "./calc-detail.page.html",
  styleUrl: "./calc-detail.page.scss",
})
export class CalcDetailPage implements AfterViewInit {
  // core state
  cfg = signal<CalcConfig | null>(null);
  model = signal<Record<string, any>>({});
  results = signal<CalcResult[]>([]);

  // ui state
  advanced = false;
  busy = false;
  toast = "";
  error = "";

  // nav (left)
  segments: Seg[] = [];
  activeSeg = "All";
  navItems: NavItem[] = [];

  // computed
  item = computed(() => this.cfg());
  resultReady = computed(() => (this.results()?.length || 0) > 0);

  resultTitle = computed(() => {
    const c = this.cfg();
    return c ? `${c.title} Results` : "Results";
  });

  resultRows = computed(() => {
    const r = this.results() || [];
    return r.map((x: any) => ({
      k: x.label ?? x.k ?? "Result",
      v: x.value ?? x.v ?? "",
    }));
  });

  seoTitle = computed(() => {
    const c = this.cfg();
    if (!c) return "Calculator — SmartUtilitiesAI";
    return c.seo?.title || `${c.title} — SmartUtilitiesAI`;
  });

  seoUseCases = computed(() => {
    const c = this.cfg();
    const slug = c?.slug || "";
    switch (slug) {
      case "emi":
        return [
          "Home loan and personal loan EMI estimation",
          "Compare EMI for different interest rates and tenures",
          "Quick monthly budget planning before applying for loan",
        ];
      case "gst":
        return [
          "Add GST to a base price for billing",
          "Extract GST from inclusive MRP for invoice breakdown",
          "Quick GST estimate for common slabs (5/12/18/28)",
        ];
      case "discount":
      case "percentage-off":
        return [
          "Find final sale price instantly",
          "Compare discount offers with coupon amounts",
          "Plan shopping budget with accurate savings",
        ];
      case "price-compare":
        return [
          "Compare two products by price per unit",
          "Decide best value pack (kg/litre/pcs)",
          "Save money on grocery and household purchases",
        ];
      default:
        return [
          "Fast daily calculations without login",
          "Works offline-friendly in your browser",
          "Useful for quick checks on mobile or desktop",
        ];
    }
  });

  // ✅ FIX: Provide widgetGroups for template
  widgetGroups = computed<WidgetGroup[]>(() => {
    const current = this.cfg();
    const currentSlug = current?.slug;

    // Build all cards list from registry
    const all: Array<{ slug: string; title: string; desc: string; category: string; icon: string }> =
      Object.values(CALC_BY_SLUG)
        .filter(Boolean)
        .map((c: any) => ({
          slug: c.slug,
          title: c.title,
          desc: c.desc || "",
          category: c.category || "Other",
          icon: this.guessIcon(c.slug),
        }));

    const byCat = (cat: string) =>
      all
        .filter((x) => x.category === cat && x.slug !== currentSlug)
        .slice(0, 6);

    // If your configs don't have category for some, they'll go "Other" (safe)
    const finance = byCat("Finance");
    const work = byCat("Work");
    const shopping = byCat("Shopping");
    const combo = byCat("Combo");

    const groups: WidgetGroup[] = [];

    if (finance.length) {
      groups.push({
        title: "Banking & Finance",
        hint: "EMI, loan, interest and money tools.",
        items: finance,
      });
    }

    if (work.length) {
      groups.push({
        title: "Work & Tax",
        hint: "Salary, income, deductions and work utilities.",
        items: work,
      });
    }

    if (shopping.length) {
      groups.push({
        title: "Shopping & Deals",
        hint: "Discounts, value packs and saving calculators.",
        items: shopping,
      });
    }

    if (combo.length) {
      groups.push({
        title: "Popular combos",
        hint: "High-traffic combo calculators for India.",
        items: combo,
      });
    }

    // Fallback: show something even if categories are not set
    if (groups.length === 0) {
      groups.push({
        title: "More calculators",
        hint: "Explore other useful tools.",
        items: all.filter((x) => x.slug !== currentSlug).slice(0, 8),
      });
    }

    return groups;
  });

  // EMI extras
  @ViewChild("emiChart") emiChartRef?: ElementRef<HTMLCanvasElement>;
  private emiChart?: Chart;

  showChart = true;
  chartType: "bar" | "pie" = "bar";
  showTable = false;
  emiTable = signal<any[]>([]);

  constructor(
    private route: ActivatedRoute,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {
    this.buildNav();

    this.route.paramMap.subscribe((pm) => {
      const slug = pm.get("slug") || "emi";
      const c = (CALC_BY_SLUG as any)[slug] || (CALC_BY_SLUG as any)["emi"];
      this.cfg.set(c);

      // reset model to defaults
      this.model.set({ ...(c.defaults || {}) });

      // reset UI for slug change
      this.error = "";
      this.toast = "";
      this.showTable = false;

      // keep segment selected if possible
      this.activeSeg = "All";
      this.applySegFilter();

      // compute
      this.recompute();

      // destroy old chart safely
      this.emiChart?.destroy();
      this.emiChart = undefined;

      // draw after view stabilizes
      queueMicrotask(() => this.refreshEmiCharts());
    });
  }

  ngAfterViewInit(): void {
    queueMicrotask(() => this.refreshEmiCharts());
  }

  // ---------- model helpers ----------
  val(key: string) {
    return this.model()?.[key];
  }

  update(key: string, val: any) {
    this.model.set({ ...this.model(), [key]: val });
    this.autoCalc();
  }

  // ---------- actions ----------
  canCalc(): boolean {
    const c = this.cfg();
    if (!c) return false;

    for (const f of c.fields || []) {
      const v = this.model()?.[f.key];
      const empty =
        v === undefined || v === null || (typeof v === "string" && v.trim() === "");
      if (empty) return false;
    }
    return true;
  }

  autoCalc() {
    this.recompute();
    this.refreshEmiCharts();
  }

  calculate() {
    this.busy = true;
    this.toast = "";
    this.error = "";

    try {
      this.recompute();
      this.toast = "Calculated ✅";
      setTimeout(() => (this.toast = ""), 1200);
    } catch (e: any) {
      this.error = e?.message || "Failed to calculate.";
    } finally {
      this.busy = false;
    }
  }

  reset() {
    const c = this.cfg();
    if (!c) return;
    this.error = "";
    this.toast = "";
    this.model.set({ ...(c.defaults || {}) });
    this.recompute();

    this.emiChart?.destroy();
    this.emiChart = undefined;
    this.emiTable.set([]);
    queueMicrotask(() => this.refreshEmiCharts());
  }

  recompute() {
    const c = this.cfg();
    if (!c) return;

    try {
      const out = c.compute(this.model());
      this.results.set(out || []);
    } catch {
      this.results.set([]);
    }
  }

  async copySummary() {
    if (!isPlatformBrowser(this.platformId)) return;

    const c = this.cfg();
    if (!c) return;

    const lines: string[] = [];
    lines.push(`${c.title}`);
    lines.push("—");
    for (const row of this.resultRows()) lines.push(`${row.k}: ${row.v}`);

    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      this.toast = "Copied ✅";
      setTimeout(() => (this.toast = ""), 1200);
    } catch {
      this.error = "Copy failed. Your browser blocked clipboard access.";
    }
  }

  // ---------- EMI ----------
  refreshEmiCharts() {
    if (!isPlatformBrowser(this.platformId)) return;
    if (this.cfg()?.slug !== "emi") return;
    if (!this.showChart) return;
    if (!this.emiChartRef?.nativeElement) return;

    const v = this.model();
    const P = this.num(v["principal"]);
    const annual = this.num(v["rate"]);
    const months = this.num(v["months"], 1);

    if (!P || !annual || !months) return;

    const r = annual / 12 / 100;

    const emi =
      r === 0
        ? P / months
        : (P * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1);

    const total = emi * months;
    const interestTotal = total - P;

    this.buildFullEmiTable(P, r, months);

    requestAnimationFrame(() => {
      if (!this.emiChartRef?.nativeElement) return;

      this.emiChart?.destroy();
      this.emiChart = undefined;

      const canvas = this.emiChartRef.nativeElement;

      if (this.chartType === "pie") {
        this.emiChart = new Chart(canvas, {
          type: "pie",
          data: {
            labels: ["Principal", "Interest"],
            datasets: [{ data: [P, interestTotal] }],
          },
        });
      } else {
        const first = this.emiTable().slice(0, 24);
        const toNum = (s: any) => this.num(String(s).replace(/,/g, ""));

        this.emiChart = new Chart(canvas, {
          type: "bar",
          data: {
            labels: first.map((x: any) => "M" + x.m),
            datasets: [
              { label: "Principal", data: first.map((x: any) => toNum(x.p)) },
              { label: "Interest", data: first.map((x: any) => toNum(x.i)) },
            ],
          },
          options: { scales: { x: { stacked: true }, y: { stacked: true } } },
        });
      }
    });
  }

  private buildFullEmiTable(P: number, r: number, months: number) {
    const rows: any[] = [];
    let bal = P;

    const emi =
      r === 0
        ? P / months
        : (P * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1);

    for (let m = 1; m <= months; m++) {
      const interest = bal * r;
      const principal = emi - interest;
      bal -= principal;

      rows.push({
        m,
        emi: this.money(emi),
        p: this.money(principal),
        i: this.money(interest),
        b: this.money(Math.max(bal, 0)),
      });
    }

    this.emiTable.set(rows);
  }

  downloadExcel() {
    if (!isPlatformBrowser(this.platformId)) return;

    const rows = this.emiTable();
    if (!rows.length) return;

    let csv = "Month,EMI,Principal,Interest,Balance\n";
    rows.forEach((r: any) => {
      csv += `${r.m},${r.emi},${r.p},${r.i},${r.b}\n`;
    });

    const blob = new Blob([csv], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "emi-schedule.csv";
    a.click();
  }

  downloadPdf() {
    if (!isPlatformBrowser(this.platformId)) return;
    if (!this.resultReady()) return;

    const title = this.cfg()?.title || "Calculator Result";

    const rows = this.resultRows()
      .map(
        (r) =>
          `<tr><td style="padding:8px;border:1px solid #ddd;"><b>${r.k}</b></td><td style="padding:8px;border:1px solid #ddd;">${r.v}</td></tr>`
      )
      .join("");

    const html = `
<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${title}</title>
  <style>
    body{ font-family: Arial, sans-serif; padding:18px; }
    h1{ margin:0 0 6px; }
    .muted{ color:#555; margin:0 0 14px; }
    table{ border-collapse: collapse; width:100%; margin-top:10px; }
    @media print{ .noPrint{ display:none; } }
  </style>
</head>
<body>
  <h1>${title}</h1>
  <p class="muted">Generated by SmartUtilitiesAI (runs locally, privacy-first)</p>
  <table>${rows}</table>
  <p class="muted" style="margin-top:16px;">
    Note: This is an estimate. Final result may differ due to fees, rounding, and provider rules.
  </p>
</body>
</html>`;

    const w = window.open("", "_blank");
    if (!w) return;
    w.document.open();
    w.document.write(html);
    w.document.close();
    w.focus();
    w.print();
  }

  // ---------- left nav ----------
  setSegment(segId: string) {
    this.activeSeg = segId || "All";
    this.applySegFilter();
  }

  private buildNav() {
    const all = Object.values(CALC_BY_SLUG)
      .filter(Boolean)
      .map((c: any) => ({
        slug: c.slug,
        title: c.title,
        icon: c.icon || this.guessIcon(c.slug),
        category: c.category || "Other",
        desc: c.desc || "",
      }));

    const cats = Array.from(new Set(all.map((x: any) => x.category))).sort();
    this.segments = [{ id: "All", title: "All" }, ...cats.map((c) => ({ id: c, title: c }))];

    this.navItems = all.sort((a: any, b: any) => String(a.title).localeCompare(String(b.title)));
  }

  private applySegFilter() {
    const all = Object.values(CALC_BY_SLUG)
      .filter(Boolean)
      .map((c: any) => ({
        slug: c.slug,
        title: c.title,
        icon: c.icon || this.guessIcon(c.slug),
        category: c.category || "Other",
        desc: c.desc || "",
      }))
      .sort((a: any, b: any) => String(a.title).localeCompare(String(b.title)));

    this.navItems =
      this.activeSeg === "All" ? all : all.filter((x: any) => x.category === this.activeSeg);
  }

  private guessIcon(slug: string): string {
    if (!slug) return "🧮";
    if (slug.includes("emi")) return "🏦";
    if (slug.includes("gst")) return "🧾";
    if (slug.includes("discount")) return "🏷️";
    if (slug.includes("fuel")) return "⛽";
    if (slug.includes("salary")) return "💼";
    if (slug.includes("currency")) return "💱";
    if (slug.includes("compare")) return "⚖️";
    if (slug.includes("budget")) return "🛒";
    if (slug.includes("profit")) return "📈";
    return "🧮";
  }

  private num(x: any, d = 0) {
    const n = Number(x);
    return Number.isFinite(n) ? n : d;
  }

  private money(n: number) {
    try {
      return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(n);
    } catch {
      return String(Math.round(n * 100) / 100);
    }
  }
}
