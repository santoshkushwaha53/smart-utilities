// FILE: src/app/pages/tools/calculators/data/calculators.combo.ts
import { CalcConfig, fmtINR, n, round2 } from "./calculators.types";

export const COMBO_CALCS: CalcConfig[] = [
  {
    slug: "gst-emi-combo",
    title: "GST + EMI Combo Calculator",
    desc: "Compute GST on price first, then EMI on final amount (useful for gadgets/vehicles).",
    category: "Combo",
    keywords: ["gst emi calculator", "emi after gst", "india finance tools"],
    fields: [
      { key: "basePrice", label: "Base Price", type: "number", min: 0, step: 1, suffix: "₹" },
      { key: "gstRate", label: "GST %", type: "number", min: 0, step: 0.5, suffix: "%" },
      { key: "rate", label: "Interest Rate (Annual)", type: "number", min: 0, step: 0.1, suffix: "%" },
      { key: "months", label: "Tenure (Months)", type: "number", min: 1, step: 1 },
    ],
    defaults: { basePrice: 50000, gstRate: 18, rate: 12, months: 24 },
    compute: (v) => {
      const base = n(v["basePrice"]);
      const gstRate = n(v["gstRate"]);
      const P = base + base * (gstRate / 100);

      const r = n(v["rate"]) / 12 / 100;
      const N = Math.max(n(v["months"], 1), 1);

      let emi = 0;
      if (r === 0) emi = P / N;
      else emi = (P * r * Math.pow(1 + r, N)) / (Math.pow(1 + r, N) - 1);

      const total = emi * N;
      return [
        { label: "Price after GST", value: fmtINR(round2(P)) },
        { label: "Monthly EMI", value: fmtINR(round2(emi)) },
        { label: "Total Payable", value: fmtINR(round2(total)) },
      ];
    },
  },
];
