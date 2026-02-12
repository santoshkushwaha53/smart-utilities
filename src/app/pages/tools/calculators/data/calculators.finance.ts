// FILE: src/app/pages/tools/calculators/data/calculators.finance.ts
import { CalcConfig, fmtINR, n, round2, clamp } from "./calculators.types";

export const FINANCE_CALCS: CalcConfig[] = [
  {
    slug: "emi",
    title: "EMI Calculator",
    desc: "Calculate monthly EMI, total interest, and total payable amount.",
    category: "Finance",
    keywords: ["emi calculator", "loan emi", "monthly installment", "interest calculator"],
    fields: [
      { key: "principal", label: "Loan Amount", type: "number", placeholder: "e.g., 500000", min: 0, step: 1000, suffix: "₹" },
      { key: "rate", label: "Interest Rate (Annual)", type: "number", placeholder: "e.g., 10.5", min: 0, step: 0.1, suffix: "%" },
      { key: "months", label: "Tenure (Months)", type: "number", placeholder: "e.g., 60", min: 1, step: 1 },
    ],
    defaults: { principal: 500000, rate: 10.5, months: 60 },
    compute: (v) => {
      const P = n(v["principal"]);
      const rAnnual = n(v["rate"]);
      const N = clamp(n(v["months"], 1), 1, 1200);

      const r = rAnnual / 12 / 100;
      let emi = 0;

      if (r === 0) emi = P / N;
      else emi = (P * r * Math.pow(1 + r, N)) / (Math.pow(1 + r, N) - 1);

      const total = emi * N;
      const interest = total - P;

      return [
        { label: "Monthly EMI", value: fmtINR(round2(emi)) },
        { label: "Total Interest", value: fmtINR(round2(interest)) },
        { label: "Total Payable", value: fmtINR(round2(total)) },
      ];
    },
    seo: {
      title: "EMI Calculator — Monthly Loan EMI | SmartUtilitiesAI",
      description: "Free EMI calculator for India. Compute monthly installment, total interest, and total payable amount instantly.",
      faq: [
        { q: "Is this EMI calculator free?", a: "Yes. It runs in your browser and is free to use." },
        { q: "Does EMI change if interest rate changes?", a: "Yes. EMI depends on rate, principal, and tenure." },
      ],
    },
  },

  {
    slug: "gst",
    title: "GST Calculator",
    desc: "Add or remove GST for Indian billing (inclusive/exclusive).",
    category: "Finance",
    keywords: ["gst calculator", "gst inclusive", "gst exclusive", "india gst"],
    fields: [
      {
        key: "mode",
        label: "Mode",
        type: "select",
        options: [
          { label: "Add GST (Exclusive → Inclusive)", value: "add" },
          { label: "Remove GST (Inclusive → Exclusive)", value: "remove" },
        ],
      },
      { key: "amount", label: "Amount", type: "number", placeholder: "e.g., 1000", min: 0, step: 1, suffix: "₹" },
      {
        key: "gstRate",
        label: "GST Rate",
        type: "select",
        options: [
          { label: "5%", value: "5" },
          { label: "12%", value: "12" },
          { label: "18%", value: "18" },
          { label: "28%", value: "28" },
        ],
      },
    ],
    defaults: { mode: "add", amount: 1000, gstRate: "18" },
    compute: (v) => {
      const mode = String(v["mode"] || "add");
      const amt = n(v["amount"]);
      const rate = n(v["gstRate"]);

      if (rate <= 0) return [{ label: "Result", value: fmtINR(amt) }];

      if (mode === "remove") {
        const base = amt / (1 + rate / 100);
        const gst = amt - base;
        return [
          { label: "Base Amount", value: fmtINR(round2(base)) },
          { label: "GST Amount", value: fmtINR(round2(gst)) },
          { label: "Total (Inclusive)", value: fmtINR(round2(amt)) },
        ];
      }

      const gst = amt * (rate / 100);
      const total = amt + gst;
      return [
        { label: "GST Amount", value: fmtINR(round2(gst)) },
        { label: "Total (Inclusive)", value: fmtINR(round2(total)) },
        { label: "Base Amount", value: fmtINR(round2(amt)) },
      ];
    },
    seo: {
      title: "GST Calculator — Add/Remove GST | SmartUtilitiesAI",
      description: "GST calculator for India. Add GST to a base price or remove GST from an inclusive amount.",
    },
  },
];
