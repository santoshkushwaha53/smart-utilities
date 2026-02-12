// FILE: src/app/pages/tools/calculators/data/calculators.shopping.ts
import { CalcConfig, fmtINR, n, round2, clamp } from "./calculators.types";

export const SHOPPING_CALCS: CalcConfig[] = [
  {
    slug: "discount",
    title: "Discount Calculator",
    desc: "Calculate final price after discount and savings amount.",
    category: "Shopping",
    keywords: ["discount calculator", "percentage off", "sale price", "offer calculation"],
    fields: [
      { key: "mrp", label: "Original Price", type: "number", placeholder: "e.g., 1999", min: 0, step: 1, suffix: "₹" },
      { key: "off", label: "Discount (%)", type: "number", placeholder: "e.g., 20", min: 0, max: 100, step: 0.5, suffix: "%" },
    ],
    defaults: { mrp: 1999, off: 20 },
    compute: (v) => {
      const mrp = n(v["mrp"]);
      const off = clamp(n(v["off"]), 0, 100);
      const save = mrp * (off / 100);
      const final = mrp - save;

      return [
        { label: "Final Price", value: fmtINR(round2(final)) },
        { label: "You Save", value: fmtINR(round2(save)) },
        { label: "Discount", value: `${round2(off)}%` },
      ];
    },
  },

  {
    slug: "price-compare",
    title: "Price Comparison",
    desc: "Compare two products by price per unit (best value).",
    category: "Shopping",
    keywords: ["price comparison", "price per unit", "best value", "compare products"],
    fields: [
      { key: "priceA", label: "Product A Price", type: "number", min: 0, step: 1, suffix: "₹" },
      { key: "qtyA", label: "Product A Quantity", type: "number", min: 0.0001, step: 0.1 },
      { key: "priceB", label: "Product B Price", type: "number", min: 0, step: 1, suffix: "₹" },
      { key: "qtyB", label: "Product B Quantity", type: "number", min: 0.0001, step: 0.1 },
    ],
    defaults: { priceA: 499, qtyA: 1, priceB: 899, qtyB: 2 },
    compute: (v) => {
      const priceA = n(v["priceA"]);
      const qtyA = Math.max(n(v["qtyA"], 1), 0.0001);

      const priceB = n(v["priceB"]);
      const qtyB = Math.max(n(v["qtyB"], 1), 0.0001);

      const perA = priceA / qtyA;
      const perB = priceB / qtyB;

      const winner = perA < perB ? "Product A" : perB < perA ? "Product B" : "Same value";

      return [
        { label: "A: Price per unit", value: `${fmtINR(round2(perA))} / unit` },
        { label: "B: Price per unit", value: `${fmtINR(round2(perB))} / unit` },
        { label: "Best Value", value: winner },
      ];
    },
  },
];
