// FILE: src/app/pages/tools/calculators/data/calculators.types.ts

// FILE: src/app/pages/tools/calculators/data/calculators.types.ts
// (ONLY ADD these slugs inside CalcSlug union. Do not remove anything.)

export type CalcSlug =
  // Finance
  | "emi"
  | "loan"
  | "loan-eligibility"
  | "simple-interest"
  | "compound-interest"
  | "sip"
  | "fd"
  | "rd"
  | "currency"
  | "gst-emi-combo"

  // ✅ NEW Finance segments (EMI-like)
  | "emi-car-loan"
  | "emi-home-loan"
  | "emi-personal-loan"
  | "emi-credit-card-loan"

  // ✅ NEW Credit Card tools
  | "cc-cash-withdrawal"
  | "cc-balance-transfer"

  // ✅ NEW Refinance / Loan transfer
  | "loan-transfer"

  // Work & Tax
  | "salary"
  | "income-tax"
  | "hra"
  | "pf"
  | "gratuity"
  | "ctc-to-inhand"
  | "inhand-to-ctc"
  | "salary-hike"
  | "hourly-rate"
  | "overtime-pay"
  | "leave-encashment"
  | "notice-period-buyout"
  | "wfh-cost"
  | "commute-cost"
  // Shopping
  | "discount"
  | "percentage-off"
  | "unit-price"
  | "price-compare"
  | "grocery-budget"
  // Combo / High-traffic
  | "gst"
  | "gst-add"
  | "gst-remove"
  | "gst-discount"
  | "discount-tax"
  | "profit-margin";


export type CalcFieldType = "number" | "text" | "select";

export type CalcField = {
  key: string;
  label: string;
  type: CalcFieldType;
  placeholder?: string;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  options?: { label: string; value: string }[];
};

export type CalcResult = {
  label: string;
  value: string;
  hint?: string;
};

/**
 * ✅ OPTIONAL: Used for chart visualisation in Work page.
 * Values should be numeric amounts in same basis (monthly or annual) as user selected.
 */
export type CalcBreakdownPart = {
  key: string;
  label: string;
  value: number;
};

export type CalcConfig = {
  slug: CalcSlug;
  title: string;
  desc: string;

  category: "Finance" | "Work" | "Shopping" | "Combo";

  keywords: string[];
  fields: CalcField[];
  defaults: Record<string, any>;
  compute: (v: Record<string, any>) => CalcResult[];

  /**
   * ✅ OPTIONAL — if present, Work page shows donut chart + legend.
   */
  breakdown?: (v: Record<string, any>) => CalcBreakdownPart[];

  seo?: {
    title: string;
    description: string;
    faq?: { q: string; a: string }[];
  };
};

// helpers...
export function n(v: any, fallback = 0): number {
  const x = Number(v);
  return Number.isFinite(x) ? x : fallback;
}
export function round2(x: number): number {
  return Math.round(x * 100) / 100;
}
export function fmtINR(x: number): string {
  try {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(x);
  } catch {
    return `₹${round2(x)}`;
  }
}
export function fmtNum(x: number): string {
  try {
    return new Intl.NumberFormat("en-IN").format(x);
  } catch {
    return String(round2(x));
  }
}
export function clamp(x: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, x));
}

/** ✅ Generic currency formatter (won’t break older IN-only calcs) */
export function fmtCurrency(x: number, currency: string, locale?: string): string {
  const val = Number.isFinite(x) ? x : 0;
  try {
    return new Intl.NumberFormat(locale || undefined, {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(val);
  } catch {
    return `${currency} ${round2(val)}`;
  }
}
