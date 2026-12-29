/**
 * India CTC to in-hand, tax year 2026-27. All amounts are annual rupees.
 * Sources: Code on Wages 50% rule; EPF wage ceiling ₹25,000 from 17 Sep 2026; ESI ceiling ₹21,000.
 */
export interface CtcInput {
  ctc: number;
  basicPct: number; // of CTC
  hraPct: number; // of basic
  variable: number; // yearly bonus / variable pay inside CTC
  pfOnFullBasic: boolean;
  gratuityInCtc: boolean;
  insurance: number; // employer-paid premium inside CTC
  npsPct: number; // employer NPS, % of basic
  profTax: number; // a year
  regime: 'new' | 'old';
  deductions: number; // old regime only: 80C (besides PF), HRA exemption, 80D, home loan…
  other80c: number; // old regime only: 80C besides PF
}

export const PF_CEILING = 25000;
export const ESI_CEILING = 21000;

const NEW_SLABS: [number, number][] = [[400000, 0], [800000, 0.05], [1200000, 0.1], [1600000, 0.15], [2000000, 0.2], [2400000, 0.25], [Infinity, 0.3]];
const OLD_SLABS: [number, number][] = [[250000, 0], [500000, 0.05], [1000000, 0.2], [Infinity, 0.3]];

function slabTax(income: number, slabs: [number, number][]): number {
  let tax = 0;
  let low = 0;
  for (const [high, rate] of slabs) {
    if (income <= low) break;
    tax += (Math.min(income, high) - low) * rate;
    low = high;
  }
  return tax;
}

/** tax for the year: rebate, surcharge (both with marginal relief) and 4% cess */
export function incomeTax(taxable: number, regime: 'new' | 'old'): number {
  const slabs = regime === 'new' ? NEW_SLABS : OLD_SLABS;
  let tax = slabTax(taxable, slabs);
  if (regime === 'new') {
    // nil up to 12L, and never more than the amount above 12L
    tax = taxable <= 1200000 ? 0 : Math.min(tax, taxable - 1200000);
  } else if (taxable <= 500000) {
    tax = 0;
  }

  const bands: [number, number][] = [[5000000, 0.1], [10000000, 0.15], [20000000, 0.25]];
  if (regime === 'old') bands.push([50000000, 0.37]);
  let rate = 0;
  let edge = 0;
  let previous = 0;
  for (const [from, r] of bands) {
    if (taxable > from) {
      previous = rate;
      rate = r;
      edge = from;
    }
  }
  if (rate) {
    const atEdge = slabTax(edge, slabs) * (1 + previous);
    tax = Math.min(tax * (1 + rate), atEdge + (taxable - edge));
  }
  return tax * 1.04;
}

export function computeCtc(i: CtcInput) {
  const ctc = Math.max(0, i.ctc);
  const variable = Math.min(Math.max(0, i.variable), ctc);
  const basic = (ctc * Math.min(Math.max(i.basicPct, 0), 100)) / 100;
  const nps = (basic * Math.max(0, i.npsPct)) / 100;
  const insurance = Math.max(0, i.insurance);

  // PF, gratuity and ESI depend on "wages", which depend on what is left of CTC: settle by repeating
  let wages = basic;
  let employerPf = 0;
  let gratuity = 0;
  let employerEsi = 0;
  let gross = 0;
  let esiApplies = false;
  for (let pass = 0; pass < 8; pass++) {
    const monthly = wages / 12;
    employerPf = 0.12 * (i.pfOnFullBasic ? monthly : Math.min(monthly, PF_CEILING)) * 12;
    gratuity = i.gratuityInCtc ? (wages * 15) / 26 / 12 : 0;
    esiApplies = monthly > 0 && monthly <= ESI_CEILING;
    employerEsi = esiApplies ? wages * 0.0325 : 0;
    gross = Math.max(0, ctc - variable - employerPf - gratuity - employerEsi - insurance - nps);
    // at least half of total pay counts as wages
    wages = Math.max(basic, (gross + employerPf + nps) / 2);
  }

  const hra = Math.min((basic * Math.max(0, i.hraPct)) / 100, Math.max(0, gross - basic));
  const special = Math.max(0, gross - basic - hra);
  const employeePf = employerPf;
  const employeeEsi = esiApplies ? wages * 0.0075 : 0;
  const profTax = gross > 0 ? Math.min(Math.max(0, i.profTax), 2500) : 0;

  const npsLimit = basic * (i.regime === 'new' ? 0.14 : 0.1);
  const retirementExcess = Math.max(0, employerPf + nps - 750000);
  const taxableFor = (bonus: number) => {
    let t = gross + bonus + retirementExcess + Math.max(0, nps - npsLimit);
    if (i.regime === 'new') return Math.max(0, t - 75000);
    const c80 = Math.min(150000, employeePf + Math.max(0, i.other80c));
    t -= 50000 + profTax + c80 + Math.max(0, i.deductions);
    return Math.max(0, t);
  };
  const tax = incomeTax(taxableFor(variable), i.regime);
  const taxOnFixed = incomeTax(taxableFor(0), i.regime);

  const inHandFixed = Math.max(0, gross - employeePf - employeeEsi - profTax - taxOnFixed);
  const bonusAfterTax = Math.max(0, variable - (tax - taxOnFixed));

  return {
    ctc, basic, hra, special, gross, variable, employerPf, gratuity, employerEsi, insurance, nps,
    employeePf, employeeEsi, profTax, tax, taxOnFixed, taxable: taxableFor(variable), wages,
    monthlyInHand: inHandFixed / 12,
    bonusAfterTax,
    yearlyInHand: inHandFixed + bonusAfterTax,
    ruleApplied: wages > basic + 1,
  };
}
