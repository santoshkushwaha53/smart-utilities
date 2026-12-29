import { Component, Input } from '@angular/core';

export interface Slice { label: string; value: number }
export interface ColumnRow { label: string; values: number[]; note?: string }
export interface Step { label: string; value: number; minus?: boolean }

export function money(v: number, currency = 'INR'): string {
  const n = Math.round(v || 0).toLocaleString(currency === 'INR' ? 'en-IN' : 'en-MY');
  return currency === 'MYR' ? `RM ${n}` : `₹${n}`;
}

/** short form for tight places: ₹12.5L, ₹1.2Cr */
export function shortMoney(v: number, currency = 'INR'): string {
  if (currency !== 'INR') return money(v, currency);
  const trim = (x: number) => String(Math.round(x * 100) / 100);
  if (v >= 1e7) return `₹${trim(v / 1e7)}Cr`;
  if (v >= 1e5) return `₹${trim(v / 1e5)}L`;
  return money(v);
}

/** ring chart: tap a slice or its legend row to read it in the middle */
@Component({
  selector: 'app-viz-donut',
  standalone: true,
  template: `
    @if (total > 0) {
      <figure class="viz">
        @if (title) { <figcaption>{{ title }}</figcaption> }
        <div class="donut">
          <svg viewBox="0 0 120 120" role="img" [attr.aria-label]="title">
            @for (a of arcs; track a.label; let i = $index) {
              <circle cx="60" cy="60" r="46" pathLength="100" [class]="'s' + i" [class.dim]="picked !== null && picked !== i"
                [attr.stroke-dasharray]="a.length + ' ' + (100 - a.length)" [attr.stroke-dashoffset]="-a.start" (click)="pick(i)">
                <title>{{ a.label }}: {{ fmt(a.value) }}</title>
              </circle>
            }
          </svg>
          <div class="mid">
            <span>{{ picked === null ? centerLabel : arcs[picked]?.label }}</span>
            <strong>{{ short(picked === null ? centerValue ?? total : arcs[picked]?.value ?? 0) }}</strong>
          </div>
        </div>
        <ul>
          @for (a of arcs; track a.label; let i = $index) {
            <li><button type="button" [class.on]="picked === i" (click)="pick(i)">
              <i [class]="'s' + i"></i><span>{{ a.label }}</span><b>{{ fmt(a.value) }}</b><em>{{ a.percent }}%</em>
            </button></li>
          }
        </ul>
      </figure>
    }
  `,
  styleUrls: ['./viz.scss'],
})
export class VizDonutComponent {
  @Input() title = '';
  @Input() parts: Slice[] = [];
  @Input() centerLabel = 'Total';
  @Input() centerValue: number | null = null;
  @Input() currency = 'INR';
  picked: number | null = null;

  private get shown() { return this.parts.filter((p) => p.value > 0).slice(0, 5); }
  get total() { return this.shown.reduce((s, p) => s + p.value, 0); }
  get arcs() {
    const total = this.total;
    let at = 0;
    return this.shown.map((p) => {
      const share = (p.value / total) * 100;
      // a small gap keeps neighbouring slices apart
      const arc = { ...p, start: at, length: Math.max(0.4, share - (this.shown.length > 1 ? 0.8 : 0)), percent: share < 1 ? '<1' : Math.round(share) };
      at += share;
      return arc;
    });
  }
  pick(i: number) { this.picked = this.picked === i ? null : i; }
  fmt(v: number) { return money(v, this.currency); }
  short(v: number) { return shortMoney(v, this.currency); }
}

/** stacked columns over time; tap a column to read it */
@Component({
  selector: 'app-viz-columns',
  standalone: true,
  template: `
    @if (rows.length && max > 0) {
      <figure class="viz">
        <figcaption>{{ title }}</figcaption>
        <p class="keys">
          @for (s of series; track s; let i = $index) { <span><i [class]="'s' + i"></i>{{ s }}</span> }
        </p>
        <p class="read" aria-live="polite">
          <b>{{ current.label }}</b>
          @for (s of series; track s; let i = $index) { <span>{{ s }} {{ fmt(current.values[i]) }}</span> }
          @if (current.note) { <span>{{ current.note }}</span> }
        </p>
        <div class="top">{{ short(max) }}</div>
        <div class="columns">
          @for (r of rows; track r.label; let c = $index) {
            <button type="button" [class.on]="current === r" (click)="picked = c" [attr.aria-label]="r.label">
              @for (v of r.values; track $index; let i = $index) { <i [class]="'s' + i" [style.height.%]="(v / max) * 100"></i> }
            </button>
          }
        </div>
        <div class="ends"><span>{{ rows[0].label }}</span><span>{{ rows[rows.length - 1].label }}</span></div>
      </figure>
    }
  `,
  styleUrls: ['./viz.scss'],
})
export class VizColumnsComponent {
  @Input() title = '';
  @Input() series: string[] = [];
  @Input() rows: ColumnRow[] = [];
  @Input() currency = 'INR';
  picked: number | null = null;

  get max() { return Math.max(0, ...this.rows.map((r) => r.values.reduce((a, b) => a + b, 0))); }
  get current() { return this.rows[this.picked ?? 0] ?? this.rows[0]; }
  fmt(v: number) { return money(v, this.currency); }
  short(v: number) { return shortMoney(v, this.currency); }
}

/** horizontal bars that step down from a total (or compare a few totals) */
@Component({
  selector: 'app-viz-steps',
  standalone: true,
  template: `
    @if (steps.length && max > 0) {
      <figure class="viz">
        <figcaption>{{ title }}</figcaption>
        <ol>
          @for (s of bars; track s.label) {
            <li [class.minus]="s.minus">
              <p><span>{{ s.label }}</span><b>{{ s.minus ? '−' : '' }}{{ fmt(s.value) }}</b></p>
              <div class="track"><i [style.margin-left.%]="s.from" [style.width.%]="s.width"></i></div>
            </li>
          }
        </ol>
      </figure>
    }
  `,
  styleUrls: ['./viz.scss'],
})
export class VizStepsComponent {
  @Input() title = '';
  @Input() steps: Step[] = [];
  @Input() currency = 'INR';
  get max() { return Math.max(0, ...this.steps.map((s) => s.value)); }
  get bars() {
    let level = 0;
    return this.steps.map((s) => {
      if (s.minus) level -= s.value;
      else level = s.value;
      return { ...s, from: s.minus ? (Math.max(0, level) / this.max) * 100 : 0, width: (s.value / this.max) * 100 };
    });
  }
  fmt(v: number) { return money(v, this.currency); }
}
