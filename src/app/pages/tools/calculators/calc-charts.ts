import { ColumnRow, Slice } from '../../../shared/viz/viz';

export interface CalcChart {
  title: string;
  centerLabel: string;
  parts: Slice[];
  growth?: { title: string; series: string[]; rows: ColumnRow[] };
}

const num = (v: unknown) => Math.max(0, Number(v) || 0);
const pct = (v: unknown) => Math.min(100, num(v)) / 100;

/** money you put in against what it earns, year by year */
function savings(label: string, years: number, at: (t: number) => [number, number]): CalcChart {
  const [put, value] = at(years);
  const rows: ColumnRow[] = [];
  for (let y = 1; y <= Math.min(40, Math.ceil(years)); y++) {
    const [p, v] = at(Math.min(y, years));
    rows.push({ label: `Year ${y}`, values: [p, Math.max(0, v - p)], note: `Value ₹${Math.round(v).toLocaleString('en-IN')}` });
  }
  return {
    title: 'What you put in, what you earn', centerLabel: 'At the end',
    parts: [{ label, value: put }, { label: 'Returns', value: Math.max(0, value - put) }],
    growth: { title: 'Growth year by year', series: [label, 'Returns'], rows },
  };
}

const split = (title: string, centerLabel: string, parts: [string, number][]): CalcChart => ({
  title, centerLabel, parts: parts.map(([label, value]) => ({ label, value: Math.max(0, value) })),
});

/** chart data for calculators without their own; formulas mirror calculators.registry */
export function chartFor(slug: string, m: Record<string, unknown>): CalcChart | null {
  if (slug === 'sip') {
    const M = num(m['m']), i = num(m['r']) / 1200;
    return savings('Invested', Math.max(1, Math.floor(num(m['y']))), (t) => {
      const n = t * 12;
      return [M * n, i === 0 ? M * n : M * ((Math.pow(1 + i, n) - 1) / i) * (1 + i)];
    });
  }
  if (slug === 'fd') {
    const P = num(m['p']), R = num(m['r']);
    return savings('Deposit', num(m['y']), (t) => [P, P * Math.pow(1 + R / 400, 4 * t)]);
  }
  if (slug === 'rd') {
    const M = num(m['m']), R = num(m['r']);
    return savings('Deposited', Math.max(1, Math.floor(num(m['y']))), (t) => {
      let value = 0;
      for (let left = t * 12; left > 0; left--) value += M * Math.pow(1 + R / 400, left / 3);
      return [M * t * 12, value];
    });
  }
  if (slug === 'compound-interest') {
    const P = num(m['p']), R = num(m['r']);
    return savings('Principal', num(m['t']), (t) => [P, P * Math.pow(1 + R / 100, t)]);
  }
  if (slug === 'simple-interest') {
    const P = num(m['p']), R = num(m['r']);
    return savings('Principal', num(m['t']), (t) => [P, P + (P * R * t) / 100]);
  }
  if (slug === 'discount') {
    const price = num(m['mrp']), save = price * pct(m['off']);
    return split('Price split', 'Original price', [['You pay', price - save], ['You save', save]]);
  }
  if (slug === 'percentage-off') {
    const o = num(m['orig']), f = num(m['final']);
    return f <= o ? split('Price split', 'Original price', [['You pay', f], ['You save', o - f]]) : null;
  }
  if (slug === 'gst' || slug === 'gst-add' || slug === 'gst-remove') {
    const amount = num(m['amount']), rate = Math.min(40, num(m['rate'])) / 100;
    const base = slug === 'gst-remove' || m['mode'] === 'remove' ? amount / (1 + rate) : amount;
    return split('Price and GST', 'Total', [['Price before GST', base], ['GST', base * rate]]);
  }
  if (slug === 'gst-discount' || slug === 'discount-tax') {
    const price = num(m['price']), after = price * (1 - pct(m['disc']));
    const tax = after * pct(slug === 'discount-tax' ? m['tax'] : m['gst']);
    return split('Price, discount and tax', 'You pay', [['Price after discount', after], [slug === 'discount-tax' ? 'Tax' : 'GST', tax]]);
  }
  if (slug === 'profit-margin') {
    const cost = num(m['cost']), sell = num(m['sell']);
    return sell >= cost ? split('Selling price', 'Selling price', [['Cost', cost], ['Profit', sell - cost]]) : null;
  }
  return null;
}
