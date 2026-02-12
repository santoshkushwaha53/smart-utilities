// FILE: src/app/pages/tools/calculators/calc-catalog.ts

import { ALL_CALCS } from "./data/calculators.registry";
import type { CalcConfig } from "./data/calculators.types";

export type CalcCategory = "Finance" | "Work" | "Shopping" | "Combo";

export type SegmentId = "finance" | "work" | "shopping" | "combo";

export const SEGMENT_PAGES = [
  { id: "finance" as const, title: "Banking & Loans", desc: "EMI, loan, interest & money tools", icon: "🏦", route: "/tools/calculators/finance/emi" },
  { id: "work" as const, title: "Work & Tax", desc: "Salary, income, tax & office utilities", icon: "💼", route: "/tools/calculators/work/salary" },
  { id: "shopping" as const, title: "Shopping", desc: "Discount, compare, grocery budgeting", icon: "🛒", route: "/tools/calculators/shopping/discount" },
] as const;

export type CalcCard = {
  slug: string;
  title: string;
  desc: string;
  category: CalcCategory;
  keywords: string[];
  accent: "blue" | "pink" | "orange" | "cyan" | "purple" | "green";
  icon: string;
};

function guessAccent(cat: CalcCategory): CalcCard["accent"] {
  if (cat === "Finance") return "green";
  if (cat === "Work") return "purple";
  if (cat === "Shopping") return "orange";
  return "cyan";
}

function guessIcon(slug: string): string {
  if (slug.includes("emi")) return "🏦";
  if (slug.includes("loan")) return "🏠";
  if (slug.includes("sip")) return "📈";
  if (slug.includes("fd") || slug.includes("rd")) return "🏧";
  if (slug.includes("gst")) return "🧾";
  if (slug.includes("discount") || slug.includes("percentage")) return "🏷️";
  if (slug.includes("salary") || slug.includes("tax") || slug.includes("hra") || slug.includes("pf") || slug.includes("gratuity")) return "💼";
  if (slug.includes("currency")) return "💱";
  if (slug.includes("compare") || slug.includes("unit-price")) return "⚖️";
  if (slug.includes("budget")) return "🛒";
  if (slug.includes("profit")) return "📊";
  return "🧮";
}

export const CALC_CATEGORIES: { id: CalcCategory; title: string; hint: string }[] = [
  { id: "Finance", title: "Finance calculators", hint: "EMI, Loan, Interest…" },
  { id: "Work", title: "Work & tax calculators", hint: "Salary, income, office utilities…" },
  { id: "Shopping", title: "Shopping calculators", hint: "Discount, price compare, grocery budget…" },
  { id: "Combo", title: "High-traffic combo tools", hint: "GST + Discount, Profit Margin…" },
];

export const CALC_CARDS: CalcCard[] = (ALL_CALCS as CalcConfig[]).map((c) => ({
  slug: c.slug,
  title: c.title,
  desc: c.desc,
  category: c.category as CalcCategory,
  keywords: c.keywords || [],
  accent: guessAccent(c.category as CalcCategory),
  icon: guessIcon(c.slug),
}));

export function groupByCategory(cards: CalcCard[]) {
  return {
    Finance: cards.filter((x) => x.category === "Finance"),
    Work: cards.filter((x) => x.category === "Work"),
    Shopping: cards.filter((x) => x.category === "Shopping"),
    Combo: cards.filter((x) => x.category === "Combo"),
  } as const;
}
