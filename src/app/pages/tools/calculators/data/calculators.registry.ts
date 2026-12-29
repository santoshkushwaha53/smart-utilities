// FILE: src/app/pages/tools/calculators/data/calculators.registry.ts

import type { CalcConfig } from "./calculators.types";
import { n, round2, fmtINR, fmtNum, clamp, fmtCurrency } from "./calculators.types";

type CalcInput = Record<string, any>;

function pct(x: number): number {
  return x / 100;
}

// ----------------------------
// Shared helpers (Finance)
// ----------------------------

function flatInterestTotal(
  P: number,
  ratePct: number,
  months: number,
  rateBasis: "perYear" | "perMonth"
) {
  const r = ratePct / 100;
  if (rateBasis === "perMonth") return P * r * months;
  return P * r * (months / 12); // perYear
}

/** Estimate effective APR that would produce given EMI for P and N months (reducing balance). */
function effectiveAprFromEmi(P: number, N: number, emi: number): number {
  if (P <= 0 || N <= 0 || emi <= 0) return 0;

  // Binary search annual rate [0..200%]
  let lo = 0;
  let hi = 200;

  for (let iter = 0; iter < 40; iter++) {
    const mid = (lo + hi) / 2;
    const i = mid / 12 / 100;
    const calcEmi =
      i === 0 ? P / N : (P * i * Math.pow(1 + i, N)) / (Math.pow(1 + i, N) - 1);

    if (calcEmi > emi) hi = mid;
    else lo = mid;
  }
  return (lo + hi) / 2;
}

function emiFrom(
  P: number,
  annualPct: number,
  months: number
): { emi: number; total: number; interest: number } {
  const i = annualPct / 12 / 100;
  const emi = i === 0 ? P / months : (P * i * Math.pow(1 + i, months)) / (Math.pow(1 + i, months) - 1);
  const total = emi * months;
  const interest = total - P;
  return { emi, total, interest };
}

function resolveAnnualRate(v: Record<string, any>): { annual: number; note: string } {
  const nominal = Math.max(0, n(v["r"]));
  const mode = String(v["rateMode"] || "nominal"); // nominal | addon | effective
  const add = Math.max(0, n(v["effAddPct"]));
  const eff = Math.max(0, n(v["effApr"]));

  if (mode === "effective" && eff > 0) return { annual: eff, note: `Using Effective APR ${eff}%` };
  if (mode === "addon" && add > 0) return { annual: nominal + add, note: `Nominal ${nominal}% + add-on ${add}% = ${nominal + add}%` };
  return { annual: nominal, note: `Nominal rate ${nominal}%` };
}

function makeEmiSegmentCalc(args: {
  slug: any;
  title: string;
  desc: string;
  keywords: string[];
  defaults: { p: number; r: number; n: number };
}): CalcConfig {
  return {
    slug: args.slug,
    title: args.title,
    desc: args.desc,
    category: "Finance",
    keywords: args.keywords,
    fields: [
      { key: "p", label: "Loan amount", type: "number", placeholder: "e.g., 500000", min: 0, step: 1000, suffix: "₹" },
      { key: "r", label: "Interest rate (Nominal, per year)", type: "number", placeholder: "e.g., 10.5", min: 0, step: 0.01, suffix: "%" },
      { key: "n", label: "Tenure (months)", type: "number", placeholder: "e.g., 60", min: 1, step: 1 },

      // ✅ Effective rate handling
      {
        key: "rateMode",
        label: "Rate mode",
        type: "select",
        options: [
          { label: "Use Nominal rate only", value: "nominal" },
          { label: "Nominal + Effective add-on (%)", value: "addon" },
          { label: "Use Effective APR directly", value: "effective" },
        ],
      },
      { key: "effAddPct", label: "Effective add-on (%)", type: "number", min: 0, step: 0.01, suffix: "%" },
      { key: "effApr", label: "Effective APR (%)", type: "number", min: 0, step: 0.01, suffix: "%" },

      // ✅ Early settlement / prepayment
      { key: "paidMonths", label: "Months already paid", type: "number", min: 0, step: 1 },
      { key: "prepayAmount", label: "Extra prepayment now (optional)", type: "number", min: 0, step: 1000, suffix: "₹" },
      { key: "foreclosureFeePct", label: "Foreclosure / closure fee (%)", type: "number", min: 0, max: 10, step: 0.01, suffix: "%" },
      { key: "foreclosureFeeFlat", label: "Foreclosure fee (flat)", type: "number", min: 0, step: 100, suffix: "₹" },
    ],
    defaults: {
      ...args.defaults,
      rateMode: "nominal",
      effAddPct: 0,
      effApr: 0,
      paidMonths: 0,
      prepayAmount: 0,
      foreclosureFeePct: 0,
      foreclosureFeeFlat: 0,
    },
    compute: (v: Record<string, any>) => {
      const P = Math.max(0, n(v["p"]));
      const N = Math.max(1, Math.floor(n(v["n"], 1)));
      const rr = resolveAnnualRate(v);

      const base = emiFrom(P, rr.annual, N);

      // Early settlement (estimate using amortization)
      const paid = Math.max(0, Math.floor(n(v["paidMonths"], 0)));
      const prepay = Math.max(0, n(v["prepayAmount"], 0));
      const feePct = Math.max(0, n(v["foreclosureFeePct"], 0));
      const feeFlat = Math.max(0, n(v["foreclosureFeeFlat"], 0));

      // Build balance after 'paid' months (simple amortization loop)
      const i = rr.annual / 12 / 100;
      let bal = P;
      let interestPaid = 0;

      const upto = Math.min(paid, N);
      for (let k = 1; k <= upto; k++) {
        const interest = i === 0 ? 0 : bal * i;
        const principal = Math.max(0, base.emi - interest);
        bal = Math.max(0, bal - principal);
        interestPaid += interest;
      }

      const balAfterPrepay = Math.max(0, bal - prepay);
      const closeFee = balAfterPrepay * (feePct / 100) + feeFlat;

      const remainingMonths = Math.max(0, N - upto);
      const cont = remainingMonths > 0 ? emiFrom(bal, rr.annual, remainingMonths) : { emi: 0, total: 0, interest: 0 };

      const contAfterPrepay =
        remainingMonths > 0 ? emiFrom(balAfterPrepay, rr.annual, remainingMonths) : { emi: 0, total: 0, interest: 0 };

      const interestSaved = Math.max(0, cont.interest - contAfterPrepay.interest);
      const netSaved = Math.max(0, interestSaved - closeFee);

      return [
        { label: "Monthly EMI", value: fmtINR(base.emi), hint: rr.note },
        { label: "Total interest", value: fmtINR(base.interest) },
        { label: "Total payable", value: fmtINR(base.total) },

        {
          label: "Outstanding balance (after paid months)",
          value: fmtINR(bal),
          hint: paid > 0 ? `After ${upto} month(s)` : "Set 'Months already paid' to see this",
        },

        {
          label: "Balance after prepayment",
          value: fmtINR(balAfterPrepay),
          hint: prepay > 0 ? `Prepay ${fmtINR(prepay)}` : "No prepayment applied",
        },

        {
          label: "Foreclosure / closure fee",
          value: fmtINR(closeFee),
          hint: feePct > 0 || feeFlat > 0 ? `${feePct}% + flat` : "Set fee %/flat if your bank charges it",
        },

        { label: "Interest saved (approx)", value: fmtINR(interestSaved), hint: "Compare remaining interest before vs after prepayment" },
        { label: "Net savings after fees (approx)", value: fmtINR(netSaved) },
      ];
    },
  };
}

// ----------------------------
// ALL CALCULATORS (single source of truth)
// ----------------------------

export const ALL_CALCS: CalcConfig[] = [
  // =========================
  // FINANCE
  // =========================

  {
    slug: "emi",
    title: "EMI Calculator",
    desc: "Monthly EMI, total interest, and total payable for loans in India.",
    category: "Finance",
    keywords: ["emi", "loan", "interest", "monthly", "home loan", "car loan"],
    fields: [
      { key: "p", label: "Loan amount", type: "number", placeholder: "e.g., 500000", min: 0, step: 1000, suffix: "₹" },
      { key: "r", label: "Interest rate (per year)", type: "number", placeholder: "e.g., 10.5", min: 0, step: 0.01, suffix: "%" },
      { key: "n", label: "Tenure (months)", type: "number", placeholder: "e.g., 60", min: 1, step: 1 },
    ],
    defaults: { p: 500000, r: 10.5, n: 60 },
    compute: (v: Record<string, any>) => {
      const P = n(v["p"]);
      const annual = n(v["r"]);
      const N = Math.max(1, Math.floor(n(v["n"], 1)));
      const i = annual / 12 / 100;
      const emi = i === 0 ? P / N : (P * i * Math.pow(1 + i, N)) / (Math.pow(1 + i, N) - 1);
      const total = emi * N;
      const interest = total - P;
      return [
        { label: "Monthly EMI", value: fmtINR(emi) },
        { label: "Total interest", value: fmtINR(interest) },
        { label: "Total payable", value: fmtINR(total) },
      ];
    },
    seo: {
      title: "EMI Calculator (India) – Monthly EMI, Interest & Total Payable",
      description:
        "Free EMI calculator for India. Calculate monthly EMI, total interest, and total amount payable. Runs locally in your browser.",
      faq: [
        { q: "Does this work offline?", a: "Yes. The calculation runs locally in your browser." },
        { q: "Is my data uploaded?", a: "No. Nothing is uploaded." },
      ],
    },
  },

  {
    slug: "loan-eligibility",
    title: "Loan Eligibility Calculator",
    desc: "Estimate eligible loan amount based on income, obligations, and FOIR.",
    category: "Finance",
    keywords: ["loan eligibility", "foir", "salary", "home loan eligibility"],
    fields: [
      { key: "monthlyIncome", label: "Monthly income", type: "number", min: 0, step: 1000, suffix: "₹" },
      { key: "monthlyObligations", label: "Monthly obligations (EMIs, etc.)", type: "number", min: 0, step: 500, suffix: "₹" },
      { key: "foir", label: "FOIR (max % of income for EMI)", type: "number", min: 10, max: 80, step: 1, suffix: "%" },
      { key: "rate", label: "Interest rate (per year)", type: "number", min: 0, step: 0.01, suffix: "%" },
      { key: "months", label: "Tenure (months)", type: "number", min: 12, step: 1 },
    ],
    defaults: { monthlyIncome: 80000, monthlyObligations: 10000, foir: 50, rate: 9.5, months: 240 },
    compute: (v: Record<string, any>) => {
      const income = n(v["monthlyIncome"]);
      const obligations = n(v["monthlyObligations"]);
      const foir = clamp(n(v["foir"], 50), 10, 80);
      const maxEmi = Math.max(0, income * pct(foir) - obligations);

      const annual = n(v["rate"]);
      const N = Math.max(1, Math.floor(n(v["months"], 240)));
      const i = annual / 12 / 100;

      const eligible =
        i === 0 ? maxEmi * N : maxEmi * ((Math.pow(1 + i, N) - 1) / (i * Math.pow(1 + i, N)));

      return [
        { label: "Max affordable EMI", value: fmtINR(maxEmi) },
        { label: "Estimated eligible loan", value: fmtINR(eligible) },
        { label: "Assumption", value: `FOIR ${foir}% for ${N} months @ ${annual}%` },
      ];
    },
  },

  {
    slug: "simple-interest",
    title: "Simple Interest Calculator",
    desc: "Calculate simple interest and total amount.",
    category: "Finance",
    keywords: ["simple interest", "si", "principal", "rate", "time"],
    fields: [
      { key: "p", label: "Principal", type: "number", min: 0, step: 1000, suffix: "₹" },
      { key: "r", label: "Rate (per year)", type: "number", min: 0, step: 0.01, suffix: "%" },
      { key: "t", label: "Time (years)", type: "number", min: 0, step: 0.1 },
    ],
    defaults: { p: 200000, r: 8.5, t: 2 },
    compute: (v: Record<string, any>) => {
      const P = n(v["p"]);
      const R = n(v["r"]);
      const T = n(v["t"]);
      const I = (P * R * T) / 100;
      return [
        { label: "Interest", value: fmtINR(I) },
        { label: "Total amount", value: fmtINR(P + I) },
      ];
    },
  },

  {
    slug: "compound-interest",
    title: "Compound Interest Calculator",
    desc: "Calculate compound interest with yearly compounding (simple, fast).",
    category: "Finance",
    keywords: ["compound interest", "ci", "investment", "growth"],
    fields: [
      { key: "p", label: "Principal", type: "number", min: 0, step: 1000, suffix: "₹" },
      { key: "r", label: "Rate (per year)", type: "number", min: 0, step: 0.01, suffix: "%" },
      { key: "t", label: "Time (years)", type: "number", min: 0, step: 0.1 },
    ],
    defaults: { p: 200000, r: 10, t: 5 },
    compute: (v: Record<string, any>) => {
      const P = n(v["p"]);
      const R = n(v["r"]);
      const T = n(v["t"]);
      const A = P * Math.pow(1 + R / 100, T);
      const I = A - P;
      return [
        { label: "Interest", value: fmtINR(I) },
        { label: "Final amount", value: fmtINR(A) },
      ];
    },
  },

  {
    slug: "sip",
    title: "SIP Calculator",
    desc: "Estimate SIP maturity value with monthly contributions.",
    category: "Finance",
    keywords: ["sip", "mutual fund", "investment", "monthly"],
    fields: [
      { key: "m", label: "Monthly investment", type: "number", min: 0, step: 500, suffix: "₹" },
      { key: "r", label: "Expected return (per year)", type: "number", min: 0, step: 0.01, suffix: "%" },
      { key: "y", label: "Years", type: "number", min: 1, step: 1 },
    ],
    defaults: { m: 5000, r: 12, y: 10 },
    compute: (v: Record<string, any>) => {
      const M = n(v["m"]);
      const annual = n(v["r"]);
      const Y = Math.max(1, Math.floor(n(v["y"], 10)));

      const nMonths = Y * 12;
      const i = annual / 12 / 100;

      const fv = i === 0 ? M * nMonths : M * ((Math.pow(1 + i, nMonths) - 1) / i) * (1 + i);
      const invested = M * nMonths;

      return [
        { label: "Total invested", value: fmtINR(invested) },
        { label: "Estimated returns", value: fmtINR(fv - invested) },
        { label: "Maturity value", value: fmtINR(fv) },
      ];
    },
  },

  {
    slug: "fd",
    title: "FD Calculator",
    desc: "Fixed deposit maturity value, compounded every quarter like most banks.",
    category: "Finance",
    keywords: ["fd", "fixed deposit", "maturity", "interest"],
    fields: [
      { key: "p", label: "Deposit amount", type: "number", min: 0, step: 1000, suffix: "₹" },
      { key: "r", label: "Rate (per year)", type: "number", min: 0, step: 0.01, suffix: "%" },
      { key: "y", label: "Years", type: "number", min: 0, step: 0.5 },
    ],
    defaults: { p: 100000, r: 7.5, y: 3 },
    compute: (v: Record<string, any>) => {
      const P = n(v["p"]);
      const R = n(v["r"]);
      const Y = n(v["y"]);
      const A = P * Math.pow(1 + R / 400, 4 * Y);
      return [
        { label: "Maturity value", value: fmtINR(A) },
        { label: "Interest earned", value: fmtINR(A - P) },
      ];
    },
  },

  {
    slug: "rd",
    title: "RD Calculator",
    desc: "Recurring deposit maturity estimate (monthly deposits).",
    category: "Finance",
    keywords: ["rd", "recurring deposit", "monthly deposit", "maturity"],
    fields: [
      { key: "m", label: "Monthly deposit", type: "number", min: 0, step: 500, suffix: "₹" },
      { key: "r", label: "Rate (per year)", type: "number", min: 0, step: 0.01, suffix: "%" },
      { key: "y", label: "Years", type: "number", min: 1, step: 1 },
    ],
    defaults: { m: 2000, r: 7, y: 5 },
    compute: (v: Record<string, any>) => {
      const M = n(v["m"]);
      const annual = n(v["r"]);
      const Y = Math.max(1, Math.floor(n(v["y"], 5)));

      const nMonths = Y * 12;
      // each deposit grows with quarterly compounding for the months it stays in
      let fv = 0;
      for (let left = nMonths; left > 0; left--) fv += M * Math.pow(1 + annual / 400, left / 3);
      const invested = M * nMonths;

      return [
        { label: "Total deposited", value: fmtINR(invested) },
        { label: "Estimated interest", value: fmtINR(fv - invested) },
        { label: "Maturity value", value: fmtINR(fv) },
      ];
    },
  },

  // ✅ NEW segmented EMI calculators (reuses same compute + fields)
  makeEmiSegmentCalc({
    slug: "emi-car-loan",
    title: "Car Loan EMI Calculator",
    desc: "Car loan EMI with effective rate option + early settlement estimate.",
    keywords: ["car loan", "emi", "auto loan", "effective rate", "prepayment", "foreclosure"],
    defaults: { p: 800000, r: 9.25, n: 60 },
  }),
  makeEmiSegmentCalc({
    slug: "emi-home-loan",
    title: "Home Loan EMI Calculator",
    desc: "Home loan EMI with effective APR option + early settlement estimate.",
    keywords: ["home loan", "emi", "housing loan", "effective apr", "prepayment", "foreclosure"],
    defaults: { p: 5000000, r: 8.75, n: 240 },
  }),
  makeEmiSegmentCalc({
    slug: "emi-personal-loan",
    title: "Personal Loan EMI Calculator (Effective Rate + Early Settlement)",
    desc: "Personal loan EMI with effective rate add-on/APR and early settlement savings estimate.",
    keywords: ["personal loan", "emi", "effective rate", "apr", "foreclosure", "prepayment"],
    defaults: { p: 300000, r: 13.5, n: 36 },
  }),
  makeEmiSegmentCalc({
    slug: "emi-credit-card-loan",
    title: "Credit Card Loan / EMI Calculator",
    desc: "Card EMI / insta-loan EMI with effective rate option + early settlement estimate.",
    keywords: ["credit card loan", "card emi", "insta loan", "effective rate", "apr"],
    defaults: { p: 100000, r: 18, n: 12 },
  }),

  // ✅ Credit Card Cash Withdrawal cost calculator
  {
    slug: "cc-cash-withdrawal",
    title: "Credit Card Cash Withdrawal Cost Calculator",
    desc: "Estimate fees + interest for credit card cash withdrawal (cash advance).",
    category: "Finance",
    keywords: ["credit card", "cash withdrawal", "cash advance", "interest", "fees"],
    fields: [
      { key: "amount", label: "Cash withdrawn", type: "number", min: 0, step: 500, suffix: "₹" },
      { key: "feePct", label: "Cash advance fee (%)", type: "number", min: 0, max: 10, step: 0.01, suffix: "%" },
      { key: "feeMin", label: "Minimum fee (flat)", type: "number", min: 0, step: 10, suffix: "₹" },
      { key: "apr", label: "Interest APR (per year)", type: "number", min: 0, step: 0.01, suffix: "%" },
      { key: "days", label: "Days until you repay", type: "number", min: 0, step: 1 },
    ],
    defaults: { amount: 20000, feePct: 2.5, feeMin: 500, apr: 36, days: 30 },
    compute: (v: Record<string, any>) => {
      const amt = Math.max(0, n(v["amount"]));
      const feePct = Math.max(0, n(v["feePct"]));
      const feeMin = Math.max(0, n(v["feeMin"]));
      const apr = Math.max(0, n(v["apr"]));
      const days = Math.max(0, Math.floor(n(v["days"], 0)));

      const fee = Math.max(feeMin, amt * (feePct / 100));
      const daily = apr / 365 / 100;
      const interest = amt * daily * days;
      const total = amt + fee + interest;

      return [
        { label: "Cash advance fee", value: fmtINR(fee), hint: `Max(min fee, ${feePct}% of amount)` },
        { label: "Interest (approx)", value: fmtINR(interest), hint: `APR ${apr}% → daily rate × ${days} day(s)` },
        { label: "Total repayment (approx)", value: fmtINR(total) },
        { label: "Effective cost %", value: amt <= 0 ? "0%" : `${round2(((fee + interest) / amt) * 100)}%`, hint: "Fees+interest as % of withdrawn amount" },
      ];
    },
  },

  // ✅ Balance Transfer (promo rate + processing fee)
  {
    slug: "cc-balance-transfer",
    title: "Credit Card Balance Transfer Calculator",
    desc: "Estimate cost of transferring card balance to promo interest rate with processing fee.",
    category: "Finance",
    keywords: ["balance transfer", "credit card", "promo rate", "processing fee", "emi"],
    fields: [
      { key: "amount", label: "Amount transferred", type: "number", min: 0, step: 500, suffix: "₹" },
      { key: "feePct", label: "Processing fee (%)", type: "number", min: 0, max: 10, step: 0.01, suffix: "%" },
      { key: "promoApr", label: "Promo APR (per year)", type: "number", min: 0, step: 0.01, suffix: "%" },
      { key: "months", label: "Tenure (months)", type: "number", min: 1, step: 1 },
    ],
    defaults: { amount: 75000, feePct: 1.5, promoApr: 12, months: 12 },
    compute: (v: Record<string, any>) => {
      const amt = Math.max(0, n(v["amount"]));
      const feePct = Math.max(0, n(v["feePct"]));
      const apr = Math.max(0, n(v["promoApr"]));
      const months = Math.max(1, Math.floor(n(v["months"], 12)));

      const fee = amt * (feePct / 100);
      const base = emiFrom(amt, apr, months);

      return [
        { label: "Monthly payment (EMI-style)", value: fmtINR(base.emi), hint: `APR ${apr}% for ${months} months` },
        { label: "Total interest (approx)", value: fmtINR(base.interest) },
        { label: "Processing fee", value: fmtINR(fee) },
        { label: "Total cost (interest + fee)", value: fmtINR(base.interest + fee) },
        { label: "Total payable", value: fmtINR(base.total + fee), hint: "EMI total + processing fee" },
      ];
    },
  },

  // ✅ Loan Transfer / Refinance (compare old vs new EMI)
  {
    slug: "loan-transfer",
    title: "Loan Transfer / Refinance Calculator",
    desc: "Compare current loan vs new loan rate + processing fee to estimate savings.",
    category: "Finance",
    keywords: ["loan transfer", "refinance", "balance transfer loan", "emi compare", "savings"],
    fields: [
      { key: "outstanding", label: "Outstanding principal", type: "number", min: 0, step: 1000, suffix: "₹" },
      { key: "oldRate", label: "Current rate (APR %)", type: "number", min: 0, step: 0.01, suffix: "%" },
      { key: "remainingMonths", label: "Remaining tenure (months)", type: "number", min: 1, step: 1 },
      { key: "newRate", label: "New rate (APR %)", type: "number", min: 0, step: 0.01, suffix: "%" },
      { key: "procFee", label: "New loan processing fee", type: "number", min: 0, step: 100, suffix: "₹" },
      { key: "closureFeePct", label: "Old loan closure fee (%)", type: "number", min: 0, max: 10, step: 0.01, suffix: "%" },
    ],
    defaults: { outstanding: 800000, oldRate: 10.5, remainingMonths: 84, newRate: 9.25, procFee: 5000, closureFeePct: 0 },
    compute: (v: Record<string, any>) => {
      const P = Math.max(0, n(v["outstanding"]));
      const nM = Math.max(1, Math.floor(n(v["remainingMonths"], 1)));
      const oldR = Math.max(0, n(v["oldRate"]));
      const newR = Math.max(0, n(v["newRate"]));
      const procFee = Math.max(0, n(v["procFee"]));
      const closurePct = Math.max(0, n(v["closureFeePct"]));

      const oldLoan = emiFrom(P, oldR, nM);
      const newLoan = emiFrom(P, newR, nM);

      const oldTotalCost = oldLoan.interest;
      const newTotalCost = newLoan.interest + procFee + (P * (closurePct / 100));

      const savings = oldTotalCost - newTotalCost;

      return [
        { label: "Current EMI (approx)", value: fmtINR(oldLoan.emi), hint: `APR ${oldR}%` },
        { label: "New EMI (approx)", value: fmtINR(newLoan.emi), hint: `APR ${newR}%` },
        { label: "Old remaining interest (approx)", value: fmtINR(oldLoan.interest) },
        { label: "New interest + fees (approx)", value: fmtINR(newTotalCost), hint: "Interest + processing fee + closure fee" },
        { label: savings >= 0 ? "Estimated savings" : "Extra cost if you switch", value: fmtINR(Math.abs(savings)) },
      ];
    },
  },

  // =========================
  // WORK & TAX
  // =========================
  ...(() => {
    type Slab = { upTo: number; rate: number };

    const parseSlabs = (s: string): Slab[] | null => {
      const txt = String(s || "").trim();
      if (!txt) return null;
      try {
        const arr = JSON.parse(txt);
        if (!Array.isArray(arr)) return null;
        const slabs: Slab[] = arr
          .map((x) => ({ upTo: n(x?.upTo), rate: n(x?.rate) }))
          .filter((x) => x.upTo > 0 && x.rate >= 0)
          .sort((a, b) => a.upTo - b.upTo);
        if (!slabs.length) return null;
        const last = slabs[slabs.length - 1];
        if (last.upTo < 1e9) slabs.push({ upTo: 999999999, rate: last.rate });
        return slabs;
      } catch {
        return null;
      }
    };

    const taxBySlabs = (income: number, slabs: Slab[]) => {
      let t = 0;
      let prev = 0;
      for (const s of slabs) {
        const upto = Math.min(income, s.upTo);
        const amt = Math.max(0, upto - prev);
        t += amt * s.rate;
        prev = s.upTo;
        if (income <= s.upTo) break;
      }
      return Math.max(0, t);
    };

    // Tax year 2026-27. Surcharge above 50 lakh is not included.
    const taxIndiaNew = (x: number) => {
      const t = taxBySlabs(x, [
        { upTo: 400000, rate: 0 },
        { upTo: 800000, rate: 0.05 },
        { upTo: 1200000, rate: 0.1 },
        { upTo: 1600000, rate: 0.15 },
        { upTo: 2000000, rate: 0.2 },
        { upTo: 2400000, rate: 0.25 },
        { upTo: 999999999, rate: 0.3 },
      ]);
      // full rebate up to 12 lakh; just above it, tax cannot exceed the extra income
      return x <= 1200000 ? 0 : Math.min(t, x - 1200000);
    };

    const taxIndiaOld = (x: number) => {
      const t = taxBySlabs(x, [
        { upTo: 250000, rate: 0 },
        { upTo: 500000, rate: 0.05 },
        { upTo: 1000000, rate: 0.2 },
        { upTo: 999999999, rate: 0.3 },
      ]);
      return x <= 500000 ? 0 : t;
    };

    const malaysiaSlabTax = (x: number) =>
      taxBySlabs(x, [
        { upTo: 5000, rate: 0.0 },
        { upTo: 20000, rate: 0.01 },
        { upTo: 35000, rate: 0.03 },
        { upTo: 50000, rate: 0.06 },
        { upTo: 70000, rate: 0.11 },
        { upTo: 100000, rate: 0.19 },
        { upTo: 400000, rate: 0.25 },
        { upTo: 600000, rate: 0.26 },
        { upTo: 2000000, rate: 0.28 },
        { upTo: 999999999, rate: 0.30 },
      ]);

    // RM400 rebate when chargeable income is RM35,000 or less
    const taxMalaysiaBasic = (x: number) =>
      Math.max(0, malaysiaSlabTax(x) - (x <= 35000 ? 400 : 0));

    const fmtMoney = (amt: number, currency: string) => {
      if (currency === "INR") return fmtINR(amt);
      return fmtCurrency(round2(amt), currency);
    };

    const workCalcs: CalcConfig[] = [
      {
        slug: "salary",
        title: "Salary Calculator",
        desc: "Take-home pay after tax and PF/EPF, for India and Malaysia.",
        category: "Work",
        keywords: ["salary", "take home", "income tax slabs", "pf", "epf", "in hand", "deductions", "insurance", "custom slabs json"],
        fields: [
          { key: "country", label: "Country", type: "select", options: [{ label: "India", value: "IN" }, { label: "Malaysia (basic)", value: "MY" }] },
          { key: "basis", label: "Salary basis", type: "select", options: [{ label: "Monthly input", value: "monthly" }, { label: "Annual input", value: "annual" }] },
          { key: "gross", label: "Gross salary (base)", type: "number", min: 0, step: 1000, suffix: "₹/MYR" },
          { key: "allowances", label: "Allowances", type: "number", min: 0, step: 500, suffix: "₹/MYR" },
          { key: "bonus", label: "Bonus / variable", type: "number", min: 0, step: 1000, suffix: "₹/MYR" },
          { key: "pfPct", label: "Employee PF % (India) / EPF % (MY)", type: "number", min: 0, max: 20, step: 0.5, suffix: "%" },
          { key: "profTax", label: "Professional tax / Other payroll tax", type: "number", min: 0, step: 100, suffix: "₹/MYR" },
          { key: "medical", label: "Medical insurance (premium)", type: "number", min: 0, step: 100, suffix: "₹/MYR" },
          { key: "otherDed", label: "Other deductions (EMI, canteen, etc.)", type: "number", min: 0, step: 100, suffix: "₹/MYR" },
          { key: "regime", label: "Tax regime (India)", type: "select", options: [{ label: "New regime (tax year 2026-27)", value: "new" }, { label: "Old regime (tax year 2026-27)", value: "old" }] },
          { key: "ded80c", label: "80C / investments (annual)", type: "number", min: 0, step: 1000, suffix: "₹" },
          { key: "ded80d", label: "80D / medical (annual)", type: "number", min: 0, step: 1000, suffix: "₹" },
          { key: "myRelief", label: "Reliefs/deductions (annual, MY)", type: "number", min: 0, step: 100, suffix: "MYR" },
          { key: "companyBenefits", label: "Company benefits value (meal, transport, etc.)", type: "number", min: 0, step: 100, suffix: "₹/MYR" },
          { key: "esopValue", label: "ESOP/RSU value (optional)", type: "number", min: 0, step: 1000, suffix: "₹/MYR" },
          {
            key: "customSlabsJson",
            label: "Advanced: Custom slabs JSON (optional)",
            type: "text",
            placeholder:
              '[{"upTo":300000,"rate":0},{"upTo":700000,"rate":0.05},{"upTo":1000000,"rate":0.1},{"upTo":1500000,"rate":0.2},{"upTo":999999999,"rate":0.3}]',
          },
          {
            key: "customSlabsMode",
            label: "Advanced: Apply custom slabs to",
            type: "select",
            options: [
              { label: "Income tax (override built-in slabs)", value: "tax" },
              { label: "Do not use custom slabs", value: "off" },
            ],
          },
        ],
        defaults: {
          country: "IN",
          basis: "monthly",
          gross: 100000,
          allowances: 10000,
          bonus: 0,
          pfPct: 12,
          profTax: 200,
          medical: 500,
          otherDed: 0,
          regime: "new",
          ded80c: 150000,
          ded80d: 25000,
          myRelief: 9000,
          companyBenefits: 0,
          esopValue: 0,
          customSlabsJson: "",
          customSlabsMode: "off",
        },
        compute: (v: Record<string, any>) => {
          const country = String(v["country"] || "IN");
          const basis = String(v["basis"] || "monthly");
          const currency = country === "MY" ? "MYR" : "INR";

          const gross = Math.max(0, n(v["gross"]));
          const allowances = Math.max(0, n(v["allowances"]));
          const bonus = Math.max(0, n(v["bonus"]));
          const pfPct = clamp(n(v["pfPct"], 12), 0, 20);
          const profTax = Math.max(0, n(v["profTax"]));
          const medical = Math.max(0, n(v["medical"]));
          const otherDed = Math.max(0, n(v["otherDed"]));

          const stdDed = String(v["regime"] || "new") === "old" ? 50000 : 75000;
          const ded80c = clamp(n(v["ded80c"]), 0, 150000);
          const ded80d = Math.max(0, n(v["ded80d"]));
          const regime = String(v["regime"] || "new");
          const myRelief = Math.max(0, n(v["myRelief"]));

          const companyBenefits = Math.max(0, n(v["companyBenefits"]));
          const esopValue = Math.max(0, n(v["esopValue"]));

          const customMode = String(v["customSlabsMode"] || "off");
          const customJson = String(v["customSlabsJson"] || "").trim();

          const base = gross + allowances;

          const annualBase = basis === "monthly" ? base * 12 : base;
          const annualBonus = basis === "monthly" ? bonus * 12 : bonus;
          const annualGross = annualBase + annualBonus;

          const annualPf = basis === "monthly" ? (base * (pfPct / 100)) * 12 : base * (pfPct / 100);
          const annualProfTax = basis === "monthly" ? profTax * 12 : profTax;
          const annualMedical = basis === "monthly" ? medical * 12 : medical;
          const annualOtherDed = basis === "monthly" ? otherDed * 12 : otherDed;

          let annualDeductions = 0;
          if (country === "IN") {
            annualDeductions = regime === "old" ? stdDed + ded80c + ded80d : stdDed;
          } else {
            annualDeductions = myRelief;
          }

          const taxable = Math.max(0, annualGross - annualDeductions);

          let slabsUsedText = "";
          let annualTax = 0;

          const customSlabs = customMode === "tax" ? parseSlabs(customJson) : null;
          if (customSlabs) {
            annualTax = taxBySlabs(taxable, customSlabs);
            slabsUsedText = "Custom slabs JSON (user provided)";
          } else {
            if (customMode === "tax" && customJson) slabsUsedText = "Custom slabs JSON is invalid → fallback to built-in slabs";
            else slabsUsedText = "Built-in progressive slabs";

            if (country === "IN") {
              const baseTax = regime === "old" ? taxIndiaOld(taxable) : taxIndiaNew(taxable);
              const cess = baseTax * 0.04;
              annualTax = baseTax + cess;
              slabsUsedText += ` • India ${regime.toUpperCase()}, 2026-27 • rebate applied • +4% cess`;
            } else {
              annualTax = taxMalaysiaBasic(taxable);
              slabsUsedText += " • Malaysia (basic estimate)";
            }
          }

          const annualOther = annualProfTax + annualMedical + annualOtherDed;
          const annualNet = Math.max(0, annualGross - annualTax - annualPf - annualOther);
          const monthlyNet = annualNet / 12;

          const benefitsAnnual =
            (basis === "monthly" ? companyBenefits * 12 : companyBenefits) +
            (basis === "monthly" ? esopValue * 12 : esopValue);

          const fmt = (x: number) => fmtMoney(x, currency);

          const formula1 = `Annual Gross = (Gross + Allowances)×${basis === "monthly" ? "12" : "1"} + (Bonus×${basis === "monthly" ? "12" : "1"})`;
          const formula2 = `Taxable = Annual Gross − Deductions`;
          const formula3 = `PF/EPF (annual) = (Gross + Allowances) × PF% × ${basis === "monthly" ? "12" : "1"}`;
          const formula4 = `Take-home (annual) = Annual Gross − Tax − PF/EPF − Other deductions`;
          const formula5 = `Take-home (monthly) = Take-home (annual) ÷ 12`;

          return [
            { label: "Gross income (annual)", value: fmt(annualGross), hint: formula1 },
            {
              label: "Total deductions used (annual)",
              value: fmt(annualDeductions),
              hint: country === "IN" ? "Standard deduction (75,000 new, 50,000 old) + 80C/80D in old regime" : "MY relief (user input)",
            },
            { label: "Taxable income (annual)", value: fmt(taxable), hint: formula2 },
            { label: "Income tax (annual)", value: fmt(annualTax), hint: slabsUsedText },
            { label: "PF/EPF (annual)", value: fmt(annualPf), hint: formula3 },
            { label: "Other deductions (annual)", value: fmt(annualOther), hint: "Professional tax + medical premium + other deductions" },
            { label: "Take-home (annual)", value: fmt(annualNet), hint: formula4 },
            { label: "Take-home (monthly)", value: fmt(monthlyNet), hint: formula5 },
            { label: "Company benefits value (annual)", value: fmt(benefitsAnnual), hint: "Not deducted — shown as employer value" },
          ];
        },
        breakdown: (v: Record<string, any>) => {
          const country = String(v["country"] || "IN");
          const basis = String(v["basis"] || "monthly");

          const gross = Math.max(0, n(v["gross"]));
          const allowances = Math.max(0, n(v["allowances"]));
          const bonus = Math.max(0, n(v["bonus"]));
          const pfPct = clamp(n(v["pfPct"], 12), 0, 20);
          const profTax = Math.max(0, n(v["profTax"]));
          const medical = Math.max(0, n(v["medical"]));
          const otherDed = Math.max(0, n(v["otherDed"]));
          const stdDed = String(v["regime"] || "new") === "old" ? 50000 : 75000;
          const ded80c = clamp(n(v["ded80c"]), 0, 150000);
          const ded80d = Math.max(0, n(v["ded80d"]));
          const regime = String(v["regime"] || "new");
          const myRelief = Math.max(0, n(v["myRelief"]));

          const customMode = String(v["customSlabsMode"] || "off");
          const customJson = String(v["customSlabsJson"] || "").trim();

          const base = gross + allowances;
          const annualBase = basis === "monthly" ? base * 12 : base;
          const annualBonus = basis === "monthly" ? bonus * 12 : bonus;
          const annualGross = annualBase + annualBonus;

          const annualPf = basis === "monthly" ? (base * (pfPct / 100)) * 12 : base * (pfPct / 100);
          const annualOther = basis === "monthly" ? (profTax + medical + otherDed) * 12 : profTax + medical + otherDed;

          let annualDeductions = 0;
          if (country === "IN") annualDeductions = regime === "old" ? stdDed + ded80c + ded80d : stdDed;
          else annualDeductions = myRelief;

          const taxable = Math.max(0, annualGross - annualDeductions);

          let annualTax = 0;
          const customSlabs = customMode === "tax" ? parseSlabs(customJson) : null;
          if (customSlabs) {
            annualTax = taxBySlabs(taxable, customSlabs);
          } else {
            if (country === "IN") {
              const baseTax = regime === "old" ? taxIndiaOld(taxable) : taxIndiaNew(taxable);
              annualTax = baseTax + baseTax * 0.04;
            } else {
              annualTax = taxMalaysiaBasic(taxable);
            }
          }

          const annualNet = Math.max(0, annualGross - annualTax - annualPf - annualOther);

          return [
            { key: "takehome", label: "Take-home", value: annualNet },
            { key: "tax", label: "Income tax", value: annualTax },
            { key: "pf", label: "PF/EPF", value: annualPf },
            { key: "other", label: "Other deductions", value: annualOther },
          ];
        },
        seo: {
          title: "Salary Take-home Calculator – Tax Slabs, PF, Deductions + Pie Split",
          description: "Estimate in-hand salary after tax and deductions. Supports custom slab JSON. Includes donut split. Runs locally, privacy-first.",
          faq: [
            { q: "How to use Custom Slabs JSON?", a: 'Paste a JSON array like [{"upTo":500000,"rate":0.05},...]. Rates are decimals (0.05 = 5%). It overrides built-in slabs.' },
            { q: "Is this calculation exact?", a: "It’s a practical estimate. Real tax depends on your official rules, exemptions, rebates and payroll configuration." },
            { q: "Does it upload my salary data?", a: "No. Everything runs locally in your browser." },
          ],
        },
      },

      {
        slug: "income-tax",
        title: "Income Tax Calculator (Quick)",
        desc: "Quick annual income tax estimate using progressive slabs (India/Malaysia basic).",
        category: "Work",
        keywords: ["income tax", "tax calculator", "slabs", "cess", "india", "malaysia"],
        fields: [
          { key: "country", label: "Country", type: "select", options: [{ label: "India", value: "IN" }, { label: "Malaysia (basic)", value: "MY" }] },
          { key: "regime", label: "India regime", type: "select", options: [{ label: "New", value: "new" }, { label: "Old", value: "old" }] },
          { key: "taxable", label: "Taxable income (annual)", type: "number", min: 0, step: 1000, suffix: "₹/MYR" },
          { key: "customSlabsJson", label: "Advanced: Custom slabs JSON (optional)", type: "text", placeholder: '[{"upTo":300000,"rate":0},{"upTo":700000,"rate":0.05},...]' },
          { key: "useCustom", label: "Use custom slabs?", type: "select", options: [{ label: "No", value: "no" }, { label: "Yes", value: "yes" }] },
        ],
        defaults: { country: "IN", regime: "new", taxable: 1200000, customSlabsJson: "", useCustom: "no" },
        compute: (v: Record<string, any>) => {
          const country = String(v["country"] || "IN");
          const regime = String(v["regime"] || "new");
          const taxable = Math.max(0, n(v["taxable"]));
          const useCustom = String(v["useCustom"] || "no") === "yes";
          const slabs = useCustom ? parseSlabs(String(v["customSlabsJson"] || "")) : null;

          let tax = 0;
          let note = "";

          if (slabs) {
            tax = taxBySlabs(taxable, slabs);
            note = "Custom slabs JSON used";
          } else {
            if (useCustom) note = "Custom JSON invalid → built-in slabs used";
            else note = "Built-in slabs used";

            if (country === "IN") {
              const base = regime === "old" ? taxIndiaOld(taxable) : taxIndiaNew(taxable);
              tax = base + base * 0.04;
              note += ` • India ${regime.toUpperCase()} 2026-27, rebate applied, + 4% cess. Enter income after the standard deduction. Surcharge above ₹50 lakh not included.`;
            } else {
              tax = taxMalaysiaBasic(taxable);
              note += " • Malaysia (basic estimate)";
            }
          }

          const currency = country === "MY" ? "MYR" : "INR";
          return [
            { label: "Estimated income tax (annual)", value: fmtMoney(tax, currency), hint: note },
            { label: "Effective tax rate", value: taxable <= 0 ? "0%" : `${round2((tax / taxable) * 100)}%` },
          ];
        },
        breakdown: (v: Record<string, any>) => {
          const country = String(v["country"] || "IN");
          const regime = String(v["regime"] || "new");
          const taxable = Math.max(0, n(v["taxable"]));
          const useCustom = String(v["useCustom"] || "no") === "yes";
          const slabs = useCustom ? parseSlabs(String(v["customSlabsJson"] || "")) : null;

          let tax = 0;
          if (slabs) {
            tax = taxBySlabs(taxable, slabs);
          } else if (country === "IN") {
            const base = regime === "old" ? taxIndiaOld(taxable) : taxIndiaNew(taxable);
            tax = base + base * 0.04;
          } else {
            tax = taxMalaysiaBasic(taxable);
          }

          const net = Math.max(0, taxable - tax);
          return [
            { key: "net", label: "Net income", value: net },
            { key: "tax", label: "Income tax + cess", value: tax },
          ];
        },
      },

      {
        slug: "hra",
        title: "HRA Exemption Calculator (India)",
        desc: "HRA exemption for the old tax regime (lowest of three amounts).",
        category: "Work",
        keywords: ["hra", "rent", "exemption", "salary", "tax"],
        fields: [
          { key: "basic", label: "Basic salary (annual)", type: "number", min: 0, step: 1000, suffix: "₹" },
          { key: "hra", label: "HRA received (annual)", type: "number", min: 0, step: 1000, suffix: "₹" },
          { key: "rent", label: "Rent paid (annual)", type: "number", min: 0, step: 1000, suffix: "₹" },
          {
            key: "metro",
            label: "City type",
            type: "select",
            options: [
              { label: "Delhi, Mumbai, Kolkata, Chennai, Bengaluru, Hyderabad, Pune, Ahmedabad (50%)", value: "metro" },
              { label: "Any other city (40%)", value: "nonmetro" },
            ],
          },
        ],
        defaults: { basic: 600000, hra: 240000, rent: 300000, metro: "metro" },
        compute: (v: Record<string, any>) => {
          const basic = Math.max(0, n(v["basic"]));
          const hra = Math.max(0, n(v["hra"]));
          const rent = Math.max(0, n(v["rent"]));
          const metro = String(v["metro"] || "metro");
          const pctLimit = metro === "metro" ? 0.5 : 0.4;

          const a = hra;
          const b = Math.max(0, rent - 0.1 * basic);
          const c = basic * pctLimit;
          const exempt = Math.max(0, Math.min(a, b, c));
          const taxableHra = Math.max(0, hra - exempt);

          return [
            { label: "HRA exemption", value: fmtINR(exempt), hint: "Min of: HRA received, Rent−10%Basic, % of Basic" },
            { label: "Taxable HRA", value: fmtINR(taxableHra) },
            { label: "Inputs used", value: `${metro === "metro" ? "Metro (50%)" : "Non-metro (40%)"}` },
          ];
        },
        breakdown: (v: Record<string, any>) => {
          const basic = Math.max(0, n(v["basic"]));
          const hra = Math.max(0, n(v["hra"]));
          const rent = Math.max(0, n(v["rent"]));
          const metro = String(v["metro"] || "metro");
          const pctLimit = metro === "metro" ? 0.5 : 0.4;
          const exempt = Math.max(0, Math.min(hra, Math.max(0, rent - 0.1 * basic), basic * pctLimit));
          const taxableHra = Math.max(0, hra - exempt);
          if (hra <= 0) return [];
          return [
            { key: "exempt", label: "Exempt HRA", value: exempt },
            { key: "taxable", label: "Taxable HRA", value: taxableHra },
          ];
        },
      },

      {
        slug: "pf",
        title: "PF / EPF Calculator (Employee + Employer)",
        desc: "Estimate PF/EPF contribution per month or year (employee & employer).",
        category: "Work",
        keywords: ["pf", "epf", "provident fund", "employee employer"],
        fields: [
          { key: "basis", label: "Basis", type: "select", options: [{ label: "Monthly wage", value: "monthly" }, { label: "Annual wage", value: "annual" }] },
          { key: "wage", label: "PF wage (Basic or PF wage)", type: "number", min: 0, step: 500, suffix: "₹/MYR" },
          { key: "empPct", label: "Employee %", type: "number", min: 0, max: 30, step: 0.5, suffix: "%" },
          { key: "erPct", label: "Employer %", type: "number", min: 0, max: 30, step: 0.5, suffix: "%" },
          { key: "currency", label: "Currency", type: "select", options: [{ label: "INR", value: "INR" }, { label: "MYR", value: "MYR" }] },
        ],
        defaults: { basis: "monthly", wage: 50000, empPct: 12, erPct: 12, currency: "INR" },
        compute: (v: Record<string, any>) => {
          const basis = String(v["basis"] || "monthly");
          const wage = Math.max(0, n(v["wage"]));
          const empPct = clamp(n(v["empPct"], 12), 0, 30);
          const erPct = clamp(n(v["erPct"], 12), 0, 30);
          const currency = String(v["currency"] || "INR");

          const emp = wage * (empPct / 100);
          const er = wage * (erPct / 100);
          const total = emp + er;

          const toAnnual = (x: number) => (basis === "monthly" ? x * 12 : x);
          const unit = basis === "monthly" ? "per month" : "per year";

          return [
            { label: `Employee contribution (${unit})`, value: fmtMoney(emp, currency) },
            { label: `Employer contribution (${unit})`, value: fmtMoney(er, currency) },
            { label: `Total PF/EPF (${unit})`, value: fmtMoney(total, currency) },
            { label: "Annual total", value: fmtMoney(toAnnual(total), currency), hint: "If you entered monthly wage, annual = ×12" },
          ];
        },
        breakdown: (v: Record<string, any>) => {
          const wage = Math.max(0, n(v["wage"]));
          const empPct = clamp(n(v["empPct"], 12), 0, 30);
          const erPct = clamp(n(v["erPct"], 12), 0, 30);
          if (wage <= 0) return [];
          return [
            { key: "emp", label: "Employee PF", value: wage * (empPct / 100) },
            { key: "er", label: "Employer PF", value: wage * (erPct / 100) },
          ];
        },
      },

      {
        slug: "gratuity",
        title: "Gratuity Calculator (India)",
        desc: "Estimate gratuity using 15/26 rule based on last drawn basic + DA and years of service.",
        category: "Work",
        keywords: ["gratuity", "15/26", "years of service", "basic da"],
        fields: [
          { key: "basicDa", label: "Last drawn Basic + DA (monthly)", type: "number", min: 0, step: 500, suffix: "₹" },
          { key: "years", label: "Completed years of service", type: "number", min: 0, step: 1 },
          { key: "months", label: "Additional months", type: "number", min: 0, max: 11, step: 1 },
        ],
        defaults: { basicDa: 60000, years: 5, months: 0 },
        compute: (v: Record<string, any>) => {
          const basicDa = Math.max(0, n(v["basicDa"]));
          const years = Math.max(0, Math.floor(n(v["years"])));
          const months = clamp(Math.floor(n(v["months"])), 0, 11);

          const effYears = years + (months > 6 ? 1 : 0);
          const gratuity = Math.min(2000000, (basicDa * 15 * effYears) / 26);

          return [
            { label: "Effective years counted", value: `${effYears} year(s)`, hint: effYears < 5 ? "Gratuity normally needs 5 years of service" : "More than 6 months counts as 1 year" },
            { label: "Estimated gratuity", value: fmtINR(gratuity), hint: "(Basic+DA) × 15 × Years ÷ 26, up to ₹20 lakh" },
          ];
        },
      },

      {
        slug: "ctc-to-inhand",
        title: "CTC → In-hand (Quick Payroll Estimate)",
        desc: "Convert CTC to estimated in-hand salary using PF, tax, and fixed deductions.",
        category: "Work",
        keywords: ["ctc", "in hand", "take home", "salary breakup", "pf", "tax"],
        fields: [
          { key: "monthlyCtc", label: "CTC (monthly)", type: "number", min: 0, step: 1000, suffix: "₹" },
          { key: "empPfPct", label: "Employee PF %", type: "number", min: 0, max: 20, step: 0.5, suffix: "%" },
          { key: "fixedDed", label: "Other fixed deductions (monthly)", type: "number", min: 0, step: 100, suffix: "₹" },
          { key: "taxMonthly", label: "Income tax/TDS (monthly)", type: "number", min: 0, step: 100, suffix: "₹" },
          { key: "employerPart", label: "Employer PF/Benefits inside CTC (monthly)", type: "number", min: 0, step: 100, suffix: "₹" },
        ],
        defaults: { monthlyCtc: 150000, empPfPct: 12, fixedDed: 500, taxMonthly: 8000, employerPart: 6000 },
        compute: (v: Record<string, any>) => {
          const monthlyCtc = Math.max(0, n(v["monthlyCtc"]));
          const employerPart = Math.max(0, n(v["employerPart"]));
          const empPfPct = clamp(n(v["empPfPct"], 12), 0, 20);
          const fixedDed = Math.max(0, n(v["fixedDed"]));
          const taxMonthly = Math.max(0, n(v["taxMonthly"]));

          const grossMonthly = Math.max(0, monthlyCtc - employerPart);
          const empPf = grossMonthly * (empPfPct / 100);
          const inhand = Math.max(0, grossMonthly - empPf - fixedDed - taxMonthly);

          return [
            { label: "Gross (monthly) after employer items", value: fmtINR(grossMonthly), hint: "Gross = CTC − employer PF/benefits (if part of CTC)" },
            { label: "Employee PF (monthly)", value: fmtINR(empPf) },
            { label: "Income tax/TDS (monthly)", value: fmtINR(taxMonthly) },
            { label: "Other deductions (monthly)", value: fmtINR(fixedDed) },
            { label: "Estimated in-hand (monthly)", value: fmtINR(inhand) },
            { label: "Estimated in-hand (annual)", value: fmtINR(inhand * 12) },
          ];
        },
        breakdown: (v: Record<string, any>) => {
          const monthlyCtc = Math.max(0, n(v["monthlyCtc"]));
          const employerPart = Math.max(0, n(v["employerPart"]));
          const empPfPct = clamp(n(v["empPfPct"], 12), 0, 20);
          const fixedDed = Math.max(0, n(v["fixedDed"]));
          const taxMonthly = Math.max(0, n(v["taxMonthly"]));
          if (monthlyCtc <= 0) return [];
          const grossMonthly = Math.max(0, monthlyCtc - employerPart);
          const empPf = grossMonthly * (empPfPct / 100);
          const inhand = Math.max(0, grossMonthly - empPf - fixedDed - taxMonthly);
          return [
            { key: "inhand", label: "In-hand", value: inhand },
            { key: "tax", label: "Tax / TDS", value: taxMonthly },
            { key: "pf", label: "Employee PF", value: empPf },
            { key: "other", label: "Other deductions", value: fixedDed },
          ].filter((x) => x.value > 0);
        },
      },

      {
        slug: "inhand-to-ctc",
        title: "In-hand → CTC (Reverse Estimate)",
        desc: "Estimate required CTC to reach a target in-hand salary (quick payroll reverse).",
        category: "Work",
        keywords: ["in hand to ctc", "ctc estimate", "salary target", "reverse"],
        fields: [
          { key: "targetInhand", label: "Target in-hand (monthly)", type: "number", min: 0, step: 1000, suffix: "₹" },
          { key: "empPfPct", label: "Employee PF %", type: "number", min: 0, max: 20, step: 0.5, suffix: "%" },
          { key: "fixedDed", label: "Other fixed deductions (monthly)", type: "number", min: 0, step: 100, suffix: "₹" },
          { key: "taxMonthly", label: "Income tax/TDS (monthly)", type: "number", min: 0, step: 100, suffix: "₹" },
          { key: "employerPart", label: "Employer PF/benefits inside CTC (monthly)", type: "number", min: 0, step: 100, suffix: "₹" },
        ],
        defaults: { targetInhand: 100000, empPfPct: 12, fixedDed: 500, taxMonthly: 8000, employerPart: 6000 },
        compute: (v: Record<string, any>) => {
          const target = Math.max(0, n(v["targetInhand"]));
          const empPfPct = clamp(n(v["empPfPct"], 12), 0, 20);
          const fixedDed = Math.max(0, n(v["fixedDed"]));
          const taxMonthly = Math.max(0, n(v["taxMonthly"]));
          const employerPart = Math.max(0, n(v["employerPart"]));

          const denom = Math.max(0.0001, 1 - empPfPct / 100);
          const grossMonthly = (target + fixedDed + taxMonthly) / denom;
          const ctcMonthly = grossMonthly + employerPart;

          return [
            { label: "Estimated gross needed (monthly)", value: fmtINR(grossMonthly), hint: "Gross solves: In-hand = Gross − PF − fixed − tax" },
            { label: "Estimated CTC (monthly)", value: fmtINR(ctcMonthly), hint: "CTC = gross + employer PF/benefits (if inside CTC)" },
            { label: "Estimated CTC (annual)", value: fmtINR(ctcMonthly * 12) },
          ];
        },
      },

      {
        slug: "salary-hike",
        title: "Salary Hike Calculator (Appraisal)",
        desc: "Calculate new salary after hike %, plus difference per month and per year.",
        category: "Work",
        keywords: ["hike", "appraisal", "increment", "salary increase"],
        fields: [
          { key: "current", label: "Current salary (monthly)", type: "number", min: 0, step: 1000, suffix: "₹" },
          { key: "hike", label: "Hike %", type: "number", min: 0, max: 200, step: 0.5, suffix: "%" },
        ],
        defaults: { current: 80000, hike: 10 },
        compute: (v: Record<string, any>) => {
          const current = Math.max(0, n(v["current"]));
          const hike = clamp(n(v["hike"], 10), 0, 200);
          const inc = current * (hike / 100);
          const next = current + inc;

          return [
            { label: "New salary (monthly)", value: fmtINR(next) },
            { label: "Increase (monthly)", value: fmtINR(inc) },
            { label: "Increase (annual)", value: fmtINR(inc * 12) },
            { label: "New salary (annual)", value: fmtINR(next * 12) },
          ];
        },
      },

      {
        slug: "hourly-rate",
        title: "Hourly Rate Calculator (Monthly Salary → Hourly)",
        desc: "Convert monthly salary into hourly/daily rate (for freelancing/contract comparisons).",
        category: "Work",
        keywords: ["hourly rate", "daily rate", "salary per hour", "contract"],
        fields: [
          { key: "monthly", label: "Monthly salary", type: "number", min: 0, step: 1000, suffix: "₹/MYR" },
          { key: "workDays", label: "Working days/month", type: "number", min: 1, max: 31, step: 1 },
          { key: "hoursPerDay", label: "Hours/day", type: "number", min: 1, max: 24, step: 0.5 },
          { key: "currency", label: "Currency", type: "select", options: [{ label: "INR", value: "INR" }, { label: "MYR", value: "MYR" }] },
        ],
        defaults: { monthly: 120000, workDays: 22, hoursPerDay: 8, currency: "INR" },
        compute: (v: Record<string, any>) => {
          const monthly = Math.max(0, n(v["monthly"]));
          const workDays = clamp(n(v["workDays"], 22), 1, 31);
          const hoursPerDay = clamp(n(v["hoursPerDay"], 8), 1, 24);
          const currency = String(v["currency"] || "INR");

          const daily = monthly / workDays;
          const hourly = daily / hoursPerDay;

          return [
            { label: "Daily rate", value: fmtMoney(daily, currency), hint: "Monthly ÷ working days" },
            { label: "Hourly rate", value: fmtMoney(hourly, currency), hint: "Daily ÷ hours/day" },
          ];
        },
      },

      {
        slug: "overtime-pay",
        title: "Overtime Pay Calculator",
        desc: "Estimate overtime pay based on hourly rate and OT multiplier.",
        category: "Work",
        keywords: ["overtime", "ot pay", "hourly", "multiplier"],
        fields: [
          { key: "hourly", label: "Hourly rate", type: "number", min: 0, step: 10, suffix: "₹/MYR" },
          { key: "hours", label: "Overtime hours", type: "number", min: 0, step: 0.5 },
          { key: "mult", label: "OT multiplier", type: "number", min: 1, max: 5, step: 0.1, suffix: "×" },
          { key: "currency", label: "Currency", type: "select", options: [{ label: "INR", value: "INR" }, { label: "MYR", value: "MYR" }] },
        ],
        defaults: { hourly: 500, hours: 10, mult: 1.5, currency: "INR" },
        compute: (v: Record<string, any>) => {
          const hourly = Math.max(0, n(v["hourly"]));
          const hours = Math.max(0, n(v["hours"]));
          const mult = clamp(n(v["mult"], 1.5), 1, 5);
          const currency = String(v["currency"] || "INR");

          const pay = hourly * hours * mult;

          return [
            { label: "Overtime pay", value: fmtMoney(pay, currency) },
            { label: "Formula", value: "Hourly × OT hours × Multiplier", hint: `${hourly} × ${hours} × ${mult}` },
          ];
        },
      },

      {
        slug: "leave-encashment",
        title: "Leave Encashment Calculator",
        desc: "Estimate leave encashment using per-day salary and number of leaves.",
        category: "Work",
        keywords: ["leave encashment", "earned leave", "per day salary"],
        fields: [
          { key: "monthly", label: "Monthly salary (basic or gross)", type: "number", min: 0, step: 1000, suffix: "₹/MYR" },
          { key: "daysInMonth", label: "Salary days/month", type: "number", min: 26, max: 31, step: 1 },
          { key: "leaveDays", label: "Leave days to encash", type: "number", min: 0, step: 1 },
          { key: "currency", label: "Currency", type: "select", options: [{ label: "INR", value: "INR" }, { label: "MYR", value: "MYR" }] },
        ],
        defaults: { monthly: 120000, daysInMonth: 30, leaveDays: 10, currency: "INR" },
        compute: (v: Record<string, any>) => {
          const monthly = Math.max(0, n(v["monthly"]));
          const daysInMonth = clamp(n(v["daysInMonth"], 30), 26, 31);
          const leaveDays = Math.max(0, Math.floor(n(v["leaveDays"])));
          const currency = String(v["currency"] || "INR");

          const perDay = monthly / daysInMonth;
          const amount = perDay * leaveDays;

          return [
            { label: "Per-day salary", value: fmtMoney(perDay, currency), hint: "Monthly ÷ salary days" },
            { label: "Encashment amount", value: fmtMoney(amount, currency) },
          ];
        },
      },

      {
        slug: "notice-period-buyout",
        title: "Notice Period Buyout Calculator",
        desc: "Estimate notice pay buyout cost based on monthly salary and days to buyout.",
        category: "Work",
        keywords: ["notice period", "buyout", "notice pay", "resignation"],
        fields: [
          { key: "monthly", label: "Monthly salary (gross)", type: "number", min: 0, step: 1000, suffix: "₹/MYR" },
          { key: "salaryDays", label: "Salary days/month", type: "number", min: 26, max: 31, step: 1 },
          { key: "buyoutDays", label: "Days to buyout", type: "number", min: 0, step: 1 },
          { key: "currency", label: "Currency", type: "select", options: [{ label: "INR", value: "INR" }, { label: "MYR", value: "MYR" }] },
        ],
        defaults: { monthly: 120000, salaryDays: 30, buyoutDays: 30, currency: "INR" },
        compute: (v: Record<string, any>) => {
          const monthly = Math.max(0, n(v["monthly"]));
          const salaryDays = clamp(n(v["salaryDays"], 30), 26, 31);
          const buyoutDays = Math.max(0, Math.floor(n(v["buyoutDays"])));
          const currency = String(v["currency"] || "INR");

          const perDay = monthly / salaryDays;
          const cost = perDay * buyoutDays;

          return [
            { label: "Per-day salary", value: fmtMoney(perDay, currency), hint: "Monthly ÷ salary days" },
            { label: "Buyout cost", value: fmtMoney(cost, currency), hint: "Per-day × buyout days" },
          ];
        },
      },

      {
        slug: "wfh-cost",
        title: "WFH Cost Calculator (Internet + Electricity + Meals)",
        desc: "Track your monthly WFH costs and compare against office days.",
        category: "Work",
        keywords: ["wfh", "work from home", "internet", "electricity", "meal cost", "utilities"],
        fields: [
          { key: "internet", label: "Internet (monthly)", type: "number", min: 0, step: 10, suffix: "₹/MYR" },
          { key: "electricity", label: "Electricity (monthly)", type: "number", min: 0, step: 10, suffix: "₹/MYR" },
          { key: "meals", label: "Meals/coffee (monthly)", type: "number", min: 0, step: 10, suffix: "₹/MYR" },
          { key: "other", label: "Other WFH costs (monthly)", type: "number", min: 0, step: 10, suffix: "₹/MYR" },
          { key: "currency", label: "Currency", type: "select", options: [{ label: "INR", value: "INR" }, { label: "MYR", value: "MYR" }] },
        ],
        defaults: { internet: 1000, electricity: 1500, meals: 2000, other: 500, currency: "INR" },
        compute: (v: Record<string, any>) => {
          const internet = Math.max(0, n(v["internet"]));
          const electricity = Math.max(0, n(v["electricity"]));
          const meals = Math.max(0, n(v["meals"]));
          const other = Math.max(0, n(v["other"]));
          const currency = String(v["currency"] || "INR");

          const total = internet + electricity + meals + other;

          return [
            { label: "Total WFH costs (monthly)", value: fmtMoney(total, currency) },
            { label: "Annual WFH costs", value: fmtMoney(total * 12, currency) },
            { label: "Daily cost (30 days)", value: fmtMoney(total / 30, currency) },
          ];
        },
        breakdown: (v: Record<string, any>) => {
          const internet = Math.max(0, n(v["internet"]));
          const electricity = Math.max(0, n(v["electricity"]));
          const meals = Math.max(0, n(v["meals"]));
          const other = Math.max(0, n(v["other"]));
          if (internet + electricity + meals + other <= 0) return [];
          return [
            { key: "internet", label: "Internet", value: internet },
            { key: "electricity", label: "Electricity", value: electricity },
            { key: "meals", label: "Meals / coffee", value: meals },
            { key: "other", label: "Other", value: other },
          ].filter((x) => x.value > 0);
        },
      },

      {
        slug: "commute-cost",
        title: "Commute Cost Calculator (Office Days)",
        desc: "Estimate monthly commute cost based on per-day travel, parking, and meals.",
        category: "Work",
        keywords: ["commute", "travel cost", "parking", "office days", "transport"],
        fields: [
          { key: "officeDays", label: "Office days / month", type: "number", min: 0, max: 31, step: 1 },
          { key: "travelPerDay", label: "Travel cost per day", type: "number", min: 0, step: 1, suffix: "₹/MYR" },
          { key: "parkingPerDay", label: "Parking per day", type: "number", min: 0, step: 1, suffix: "₹/MYR" },
          { key: "mealsPerDay", label: "Meals/coffee per day", type: "number", min: 0, step: 1, suffix: "₹/MYR" },
          { key: "currency", label: "Currency", type: "select", options: [{ label: "INR", value: "INR" }, { label: "MYR", value: "MYR" }] },
        ],
        defaults: { officeDays: 12, travelPerDay: 200, parkingPerDay: 50, mealsPerDay: 150, currency: "INR" },
        compute: (v: Record<string, any>) => {
          const officeDays = clamp(n(v["officeDays"], 12), 0, 31);
          const travel = Math.max(0, n(v["travelPerDay"]));
          const parking = Math.max(0, n(v["parkingPerDay"]));
          const meals = Math.max(0, n(v["mealsPerDay"]));
          const currency = String(v["currency"] || "INR");

          const perDay = travel + parking + meals;
          const total = perDay * officeDays;
          // Approximate monthly equivalents for 2/4/8 office days per week
          const d2 = perDay * 8;
          const d4 = perDay * 17;
          const d8 = perDay * 22;

          return [
            { label: "Commute cost per office day", value: fmtMoney(perDay, currency), hint: "Travel + Parking + Meals" },
            { label: "Monthly cost (your schedule)", value: fmtMoney(total, currency), hint: `${officeDays} days × per-day cost` },
            { label: "Annual cost (your schedule)", value: fmtMoney(total * 12, currency) },
            { label: "If 2 days/week (~8/mo)", value: fmtMoney(d2, currency) },
            { label: "If 4 days/week (~17/mo)", value: fmtMoney(d4, currency) },
            { label: "If full office (~22/mo)", value: fmtMoney(d8, currency) },
          ];
        },
        breakdown: (v: Record<string, any>) => {
          const officeDays = clamp(n(v["officeDays"], 12), 0, 31);
          const travel = Math.max(0, n(v["travelPerDay"]));
          const parking = Math.max(0, n(v["parkingPerDay"]));
          const meals = Math.max(0, n(v["mealsPerDay"]));
          if (officeDays <= 0 || travel + parking + meals <= 0) return [];
          return [
            { key: "travel", label: "Travel", value: travel * officeDays },
            { key: "parking", label: "Parking", value: parking * officeDays },
            { key: "meals", label: "Meals", value: meals * officeDays },
          ].filter((x) => x.value > 0);
        },
      },
    ];

    return workCalcs;
  })(),

  // =========================
  // SHOPPING
  // =========================

  {
    slug: "discount",
    title: "Discount Calculator",
    desc: "Find final price after discount and savings amount.",
    category: "Shopping",
    keywords: ["discount", "sale", "offer", "price"],
    fields: [
      { key: "mrp", label: "Original price", type: "number", min: 0, step: 1, suffix: "₹" },
      { key: "off", label: "Discount %", type: "number", min: 0, max: 100, step: 0.1, suffix: "%" },
    ],
    defaults: { mrp: 1999, off: 25 },
    compute: (v: Record<string, any>) => {
      const mrp = n(v["mrp"]);
      const off = clamp(n(v["off"]), 0, 100);
      const save = mrp * pct(off);
      const pay = Math.max(0, mrp - save);
      return [
        { label: "Final price", value: fmtINR(pay) },
        { label: "You save", value: fmtINR(save) },
      ];
    },
  },

  {
    slug: "percentage-off",
    title: "Percentage Off Calculator",
    desc: "Calculate % off between original and final price.",
    category: "Shopping",
    keywords: ["percentage off", "discount percent", "original final"],
    fields: [
      { key: "orig", label: "Original price", type: "number", min: 0, step: 1, suffix: "₹" },
      { key: "final", label: "Final price", type: "number", min: 0, step: 1, suffix: "₹" },
    ],
    defaults: { orig: 2000, final: 1500 },
    compute: (v: Record<string, any>) => {
      const o = n(v["orig"]);
      const f = n(v["final"]);
      const off = o <= 0 ? 0 : ((o - f) / o) * 100;
      return [
        { label: off >= 0 ? "Discount %" : "Price increase %", value: `${round2(Math.abs(off))}%` },
        { label: off >= 0 ? "You save" : "You pay extra", value: fmtINR(Math.abs(o - f)) },
      ];
    },
  },

  {
    slug: "unit-price",
    title: "Unit Price Calculator",
    desc: "Compare items by price per unit (₹/kg, ₹/L, ₹/piece).",
    category: "Shopping",
    keywords: ["unit price", "per kg", "per liter", "compare"],
    fields: [
      { key: "price", label: "Item price", type: "number", min: 0, step: 1, suffix: "₹" },
      { key: "qty", label: "Quantity", type: "number", min: 0.0001, step: 0.1 },
      { key: "unit", label: "Unit label", type: "text", placeholder: "kg / L / pcs" },
    ],
    defaults: { price: 250, qty: 1, unit: "kg" },
    compute: (v: Record<string, any>) => {
      const price = n(v["price"]);
      const qty = Math.max(0.0001, n(v["qty"], 1));
      const unit = String(v["unit"] || "unit");
      const per = price / qty;
      return [{ label: `Unit price (₹/${unit})`, value: `₹${fmtNum(round2(per))}` }];
    },
  },

  {
    slug: "price-compare",
    title: "Price Compare Calculator",
    desc: "Compare two prices and see which one is cheaper (and by how much).",
    category: "Shopping",
    keywords: ["price compare", "compare", "cheaper", "difference"],
    fields: [
      { key: "a", label: "Price A", type: "number", min: 0, step: 1, suffix: "₹" },
      { key: "b", label: "Price B", type: "number", min: 0, step: 1, suffix: "₹" },
    ],
    defaults: { a: 499, b: 559 },
    compute: (v: Record<string, any>) => {
      const a = n(v["a"]);
      const b = n(v["b"]);
      const diff = Math.abs(a - b);
      const winner = a === b ? "Both are equal" : a < b ? "A is cheaper" : "B is cheaper";
      return [
        { label: "Result", value: winner },
        { label: "Difference", value: fmtINR(diff) },
      ];
    },
  },

  {
    slug: "grocery-budget",
    title: "Grocery Budget Calculator",
    desc: "Monthly grocery budget split by weeks and daily target.",
    category: "Shopping",
    keywords: ["grocery budget", "monthly budget", "weekly", "daily"],
    fields: [{ key: "monthly", label: "Monthly budget", type: "number", min: 0, step: 500, suffix: "₹" }],
    defaults: { monthly: 12000 },
    compute: (v: Record<string, any>) => {
      const m = n(v["monthly"]);
      return [
        { label: "Weekly target", value: fmtINR((m / 30) * 7) },
        { label: "Daily target", value: fmtINR(m / 30) },
      ];
    },
  },

  // =========================
  // COMBO / HIGH TRAFFIC
  // =========================

  {
    slug: "gst",
    title: "GST Calculator",
    desc: "Quick GST add/remove calculator (India).",
    category: "Combo",
    keywords: ["gst", "tax", "india", "inclusive", "exclusive"],
    fields: [
      { key: "amount", label: "Amount", type: "number", min: 0, step: 1, suffix: "₹" },
      { key: "rate", label: "GST % (5, 18 or 40)", type: "number", min: 0, max: 40, step: 0.1, suffix: "%" },
      {
        key: "mode",
        label: "Mode",
        type: "select",
        options: [
          { label: "Add GST (exclusive → inclusive)", value: "add" },
          { label: "Remove GST (inclusive → exclusive)", value: "remove" },
        ],
      },
    ],
    defaults: { amount: 1000, rate: 18, mode: "add" },
    compute: (v: Record<string, any>) => {
      const amt = n(v["amount"]);
      const rate = clamp(n(v["rate"]), 0, 40);
      const mode = String(v["mode"] || "add");

      if (mode === "remove") {
        const base = amt / (1 + pct(rate));
        const gst = amt - base;
        return [
          { label: "Base amount", value: fmtINR(base) },
          { label: "GST amount", value: fmtINR(gst) },
          { label: "Total (inclusive)", value: fmtINR(amt) },
        ];
      }

      const gst = amt * pct(rate);
      const total = amt + gst;
      return [
        { label: "GST amount", value: fmtINR(gst) },
        { label: "Total (inclusive)", value: fmtINR(total) },
      ];
    },
  },

  {
    slug: "gst-discount",
    title: "GST + Discount Calculator",
    desc: "Apply discount then GST (common billing scenario).",
    category: "Combo",
    keywords: ["gst discount", "bill", "invoice", "final price"],
    fields: [
      { key: "price", label: "Original price", type: "number", min: 0, step: 1, suffix: "₹" },
      { key: "disc", label: "Discount %", type: "number", min: 0, max: 100, step: 0.1, suffix: "%" },
      { key: "gst", label: "GST % (5, 18 or 40)", type: "number", min: 0, max: 40, step: 0.1, suffix: "%" },
    ],
    defaults: { price: 2000, disc: 10, gst: 18 },
    compute: (v: Record<string, any>) => {
      const price = n(v["price"]);
      const disc = clamp(n(v["disc"]), 0, 100);
      const gst = clamp(n(v["gst"]), 0, 40);

      const afterDisc = price * (1 - pct(disc));
      const gstAmt = afterDisc * pct(gst);
      const total = afterDisc + gstAmt;

      return [
        { label: "Price after discount", value: fmtINR(afterDisc) },
        { label: "GST on discounted price", value: fmtINR(gstAmt) },
        { label: "Final total", value: fmtINR(total) },
      ];
    },
  },

  {
    slug: "discount-tax",
    title: "Discount + Tax Calculator",
    desc: "Apply discount then add tax (generic tax scenario).",
    category: "Combo",
    keywords: ["discount tax", "final price", "after discount"],
    fields: [
      { key: "price", label: "Original price", type: "number", min: 0, step: 1, suffix: "₹" },
      { key: "disc", label: "Discount %", type: "number", min: 0, max: 100, step: 0.1, suffix: "%" },
      { key: "tax", label: "Tax %", type: "number", min: 0, max: 100, step: 0.1, suffix: "%" },
    ],
    defaults: { price: 1500, disc: 15, tax: 5 },
    compute: (v: Record<string, any>) => {
      const price = n(v["price"]);
      const disc = clamp(n(v["disc"]), 0, 100);
      const tax = clamp(n(v["tax"]), 0, 100);

      const afterDisc = price * (1 - pct(disc));
      const taxAmt = afterDisc * pct(tax);
      const total = afterDisc + taxAmt;

      return [
        { label: "After discount", value: fmtINR(afterDisc) },
        { label: "Tax amount", value: fmtINR(taxAmt) },
        { label: "Final total", value: fmtINR(total) },
      ];
    },
  },

  {
    slug: "profit-margin",
    title: "Profit Margin Calculator",
    desc: "Calculate profit, markup, and margin from cost and selling price.",
    category: "Combo",
    keywords: ["profit margin", "markup", "business", "selling price"],
    fields: [
      { key: "cost", label: "Cost price", type: "number", min: 0, step: 1, suffix: "₹" },
      { key: "sell", label: "Selling price", type: "number", min: 0, step: 1, suffix: "₹" },
    ],
    defaults: { cost: 800, sell: 1000 },
    compute: (v: Record<string, any>) => {
      const cost = n(v["cost"]);
      const sell = n(v["sell"]);
      const profit = sell - cost;
      const markup = cost <= 0 ? 0 : (profit / cost) * 100;
      const margin = sell <= 0 ? 0 : (profit / sell) * 100;

      return [
        { label: "Profit", value: fmtINR(profit) },
        { label: "Markup %", value: `${round2(markup)}%` },
        { label: "Margin %", value: `${round2(margin)}%` },
      ];
    },
  },
];

// ✅ Fast lookup by slug (used by calc-detail / segment pages)
export const CALC_BY_SLUG = Object.fromEntries(ALL_CALCS.map((c) => [c.slug, c])) as Record<string, CalcConfig>;
