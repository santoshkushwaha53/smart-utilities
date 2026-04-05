import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { HttpClient, HttpClientModule } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, interval, map, of, startWith, switchMap } from 'rxjs';

type CurrencyCode = 'USD' | 'INR' | 'MYR';
type RangeKey = '1D' | '7D' | '30D' | '1Y';
type WeightUnit = 'oz' | 'g' | 'kg' | 'tola';

interface MetalSeriesPoint {
  label: string;
  value: number;
}

interface MetalStat {
  ounce: number;
  gram: number;
  change24h: number;
  changePct24h: number;
  history: MetalSeriesPoint[];
}

interface MetalsResponse {
  success: boolean;
  baseCurrency: CurrencyCode;
  updatedAt: string;
  source?: string;
  gold: MetalStat;
  silver: MetalStat;
}

@Component({
  selector: 'app-gold-silver-rates-page',
  standalone: true,
  imports: [CommonModule, HttpClientModule],
  templateUrl: './gold-silver-rates.page.html',
  styleUrl: './gold-silver-rates.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoldSilverRatesPage {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);

  readonly currencies: CurrencyCode[] = ['USD', 'INR', 'MYR'];
  readonly ranges: RangeKey[] = ['1D', '7D', '30D', '1Y'];
  readonly weightUnits: WeightUnit[] = ['oz', 'g', 'kg', 'tola'];

  readonly selectedCurrency = signal<CurrencyCode>('USD');
  readonly selectedRange = signal<RangeKey>('7D');
  readonly convertQty = signal(1);
  readonly convertUnit = signal<WeightUnit>('oz');

  readonly loading = signal(true);
  readonly error = signal('');
  readonly data = signal<MetalsResponse | null>(null);

  readonly refreshEverySeconds = 8 * 60 * 60; // 8 hours
  readonly countdown = signal(this.refreshEverySeconds);
  readonly refreshLabel = signal('Refreshing...');

  // Chart dims
  readonly chartWidth = 100;
  readonly chartHeight = 46;

  // ── Derived / computed ─────────────────────────────────────────────────────

  readonly ratio = computed(() => {
    const live = this.data();
    if (!live?.gold?.ounce || !live?.silver?.ounce) return null;
    return live.gold.ounce / live.silver.ounce;
  });

  readonly goldHigh = computed(() => {
    const h = this.data()?.gold?.history ?? [];
    return h.length ? Math.max(...h.map((x) => x.value)) : null;
  });

  readonly goldLow = computed(() => {
    const h = this.data()?.gold?.history ?? [];
    return h.length ? Math.min(...h.map((x) => x.value)) : null;
  });

  readonly silverHigh = computed(() => {
    const h = this.data()?.silver?.history ?? [];
    return h.length ? Math.max(...h.map((x) => x.value)) : null;
  });

  readonly silverLow = computed(() => {
    const h = this.data()?.silver?.history ?? [];
    return h.length ? Math.min(...h.map((x) => x.value)) : null;
  });

  readonly goldTenGram = computed(() => {
    const g = this.data()?.gold?.gram;
    return g != null ? this.round(g * 10) : null;
  });

  readonly silverTenGram = computed(() => {
    const g = this.data()?.silver?.gram;
    return g != null ? this.round(g * 10) : null;
  });

  readonly convertedGold = computed(() => {
    const live = this.data();
    if (!live?.gold?.ounce) return null;
    return this.round(live.gold.ounce * this.convertQty() * this.unitToOz(this.convertUnit()));
  });

  readonly convertedSilver = computed(() => {
    const live = this.data();
    if (!live?.silver?.ounce) return null;
    return this.round(live.silver.ounce * this.convertQty() * this.unitToOz(this.convertUnit()));
  });

  // Main chart lines
  readonly goldPoints = computed(() => this.toPolylinePoints('gold'));
  readonly silverPoints = computed(() => this.toPolylinePoints('silver'));

  // Main chart area fills
  readonly goldAreaPoints = computed(() => this.toAreaPoints('gold'));
  readonly silverAreaPoints = computed(() => this.toAreaPoints('silver'));

  // Mini sparklines in rate cards (self-normalised per metal)
  readonly goldMiniPoints = computed(() => this.toMiniPoints('gold'));
  readonly silverMiniPoints = computed(() => this.toMiniPoints('silver'));
  readonly goldMiniArea = computed(() => this.toMiniArea('gold'));
  readonly silverMiniArea = computed(() => this.toMiniArea('silver'));

  readonly chartLabels = computed(() => {
    const live = this.data();
    return live?.gold?.history?.map((x) => x.label) ?? [];
  });

  readonly summaryCards = computed(() => {
    const live = this.data();
    return [
      {
        icon: '⚖️',
        label: 'Gold / Silver Ratio',
        value: this.ratio() ? this.ratio()!.toFixed(2) : '--',
      },
      {
        icon: '🔄',
        label: 'Next Refresh',
        value: this.formatCountdown(this.countdown()),
      },
      {
        icon: '💱',
        label: 'Currency',
        value: live?.baseCurrency ?? '--',
      },
    ];
  });

  constructor() {
    this.startAutoRefresh();
    this.startCountdown();
  }

  // ── Event handlers ─────────────────────────────────────────────────────────

  onCurrencyChange(currency: CurrencyCode): void {
    if (this.selectedCurrency() === currency) return;
    this.selectedCurrency.set(currency);
    this.fetchLiveRates().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
  }

  onRangeChange(range: RangeKey): void {
    if (this.selectedRange() === range) return;
    this.selectedRange.set(range);
    this.fetchLiveRates().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
  }

  onQtyInput(e: Event): void {
    const val = parseFloat((e.target as HTMLInputElement).value);
    this.convertQty.set(isNaN(val) || val < 0 ? 0 : val);
  }

  onUnitChange(u: WeightUnit): void {
    this.convertUnit.set(u);
  }

  manualRefresh(): void {
    this.fetchLiveRates().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
  }

  // ── Formatting helpers ─────────────────────────────────────────────────────

  formatSigned(value?: number | null): string {
    if (value == null) return '--';
    if (value > 0) return `+${value.toFixed(2)}`;
    if (value < 0) return value.toFixed(2);
    return '0.00';
  }

  formatSignedPct(value?: number | null): string {
    if (value == null) return '--';
    if (value > 0) return `+${value.toFixed(2)}%`;
    if (value < 0) return `${value.toFixed(2)}%`;
    return '0.00%';
  }

  trendClass(value?: number | null): 'up' | 'down' | 'flat' {
    if ((value ?? 0) > 0) return 'up';
    if ((value ?? 0) < 0) return 'down';
    return 'flat';
  }

  trackByValue(_: number, value: string): string {
    return value;
  }

  // ── Private helpers ────────────────────────────────────────────────────────

  private startAutoRefresh(): void {
    interval(this.refreshEverySeconds * 1000)
      .pipe(
        startWith(0),
        switchMap(() => this.fetchLiveRates()),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe();
  }

  private startCountdown(): void {
    interval(1000)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((tick) => {
        const left = this.refreshEverySeconds - (tick % this.refreshEverySeconds);
        this.countdown.set(left === 0 ? this.refreshEverySeconds : left);
        this.refreshLabel.set(`Auto refresh in ${this.formatCountdown(this.countdown())}`);
      });
  }

  formatCountdown(seconds: number): string {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    if (h > 0) return `${h}h ${m.toString().padStart(2, '0')}m`;
    if (m > 0) return `${m}m ${s.toString().padStart(2, '0')}s`;
    return `${s}s`;
  }

  private fetchLiveRates() {
    this.loading.set(true);
    this.error.set('');

    const currency = this.selectedCurrency();
    const range = this.selectedRange();

    return this.http
      .get<MetalsResponse>('/api/market/metals/current', { params: { currency, range } })
      .pipe(
        catchError(() => of(this.buildFallbackData(currency, range))),
        map((response) => {
          const safe = this.normalizeResponse(response, currency, range);
          this.data.set(safe);
          this.loading.set(false);
          this.countdown.set(this.refreshEverySeconds);
          this.refreshLabel.set('Updated just now');
          return safe;
        }),
        catchError(() => {
          this.loading.set(false);
          this.error.set('Unable to load metal prices right now.');
          return of(null);
        })
      );
  }

  private normalizeResponse(
    response: MetalsResponse,
    currency: CurrencyCode,
    range: RangeKey
  ): MetalsResponse {
    const goldOunce = response?.gold?.ounce ?? 0;
    const silverOunce = response?.silver?.ounce ?? 0;

    return {
      success: response?.success ?? true,
      baseCurrency: response?.baseCurrency ?? currency,
      updatedAt: response?.updatedAt ?? new Date().toISOString(),
      source: response?.source ?? 'fallback',
      gold: {
        ounce: goldOunce,
        gram: response?.gold?.gram ?? this.toGram(goldOunce),
        change24h: response?.gold?.change24h ?? 0,
        changePct24h: response?.gold?.changePct24h ?? 0,
        history: response?.gold?.history?.length
          ? response.gold.history
          : this.buildHistory(goldOunce || this.baseGold(currency), range, 'gold'),
      },
      silver: {
        ounce: silverOunce,
        gram: response?.silver?.gram ?? this.toGram(silverOunce),
        change24h: response?.silver?.change24h ?? 0,
        changePct24h: response?.silver?.changePct24h ?? 0,
        history: response?.silver?.history?.length
          ? response.silver.history
          : this.buildHistory(silverOunce || this.baseSilver(currency), range, 'silver'),
      },
    };
  }

  private buildFallbackData(currency: CurrencyCode, range: RangeKey): MetalsResponse {
    const gold = this.baseGold(currency);
    const silver = this.baseSilver(currency);
    return {
      success: true,
      baseCurrency: currency,
      updatedAt: new Date().toISOString(),
      source: 'demo',
      gold: {
        ounce: gold,
        gram: this.toGram(gold),
        change24h: this.round(gold * 0.0034),
        changePct24h: 0.34,
        history: this.buildHistory(gold, range, 'gold'),
      },
      silver: {
        ounce: silver,
        gram: this.toGram(silver),
        change24h: this.round(-silver * 0.0021),
        changePct24h: -0.21,
        history: this.buildHistory(silver, range, 'silver'),
      },
    };
  }

  private baseGold(currency: CurrencyCode): number {
    switch (currency) {
      case 'INR': return 270845.12;
      case 'MYR': return 15320.48;
      default: return 3238.45;
    }
  }

  private baseSilver(currency: CurrencyCode): number {
    switch (currency) {
      case 'INR': return 3198.84;
      case 'MYR': return 180.24;
      default: return 38.26;
    }
  }

  private buildHistory(base: number, range: RangeKey, metal: 'gold' | 'silver'): MetalSeriesPoint[] {
    const count = this.historyCount(range);
    const labels = this.historyLabels(range, count);
    const volatility = metal === 'gold' ? 0.012 : 0.02;
    return labels.map((label, index) => {
      const wave1 = Math.sin((index + 1) * 0.75) * volatility;
      const wave2 = Math.cos((index + 1) * 0.35) * (volatility * 0.5);
      const drift = ((index - count / 2) / count) * volatility * 0.4;
      return { label, value: this.round(base * (1 + wave1 + wave2 + drift)) };
    });
  }

  private historyCount(range: RangeKey): number {
    switch (range) {
      case '1D': return 8;
      case '7D': return 7;
      case '30D': return 10;
      case '1Y': return 12;
    }
  }

  private historyLabels(range: RangeKey, count: number): string[] {
    if (range === '1D') return ['2h', '4h', '6h', '8h', '10h', '12h', '18h', '24h'];
    if (range === '7D') return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    if (range === '30D') return Array.from({ length: count }, (_, i) => `D${(i + 1) * 3}`);
    return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  }

  private toPolylinePoints(metal: 'gold' | 'silver'): string {
    const live = this.data();
    const goldSeries = live?.gold?.history ?? [];
    const silverSeries = live?.silver?.history ?? [];
    const series = metal === 'gold' ? goldSeries : silverSeries;
    if (!series.length) return '';

    const allValues = [...goldSeries, ...silverSeries].map((x) => x.value);
    const min = Math.min(...allValues);
    const max = Math.max(...allValues);
    const usableHeight = this.chartHeight - 6;

    return series.map((point, index) => {
      const x = series.length === 1 ? this.chartWidth / 2 : (index / (series.length - 1)) * this.chartWidth;
      const normalized = max === min ? 0.5 : (point.value - min) / (max - min);
      const y = this.chartHeight - 3 - normalized * usableHeight;
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    }).join(' ');
  }

  private toAreaPoints(metal: 'gold' | 'silver'): string {
    const live = this.data();
    const goldSeries = live?.gold?.history ?? [];
    const silverSeries = live?.silver?.history ?? [];
    const series = metal === 'gold' ? goldSeries : silverSeries;
    if (!series.length) return '';

    const allValues = [...goldSeries, ...silverSeries].map((x) => x.value);
    const min = Math.min(...allValues);
    const max = Math.max(...allValues);
    const usableHeight = this.chartHeight - 6;

    const pts = series.map((point, index) => {
      const x = series.length === 1 ? this.chartWidth / 2 : (index / (series.length - 1)) * this.chartWidth;
      const normalized = max === min ? 0.5 : (point.value - min) / (max - min);
      const y = this.chartHeight - 3 - normalized * usableHeight;
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    });

    const firstX = series.length === 1 ? this.chartWidth / 2 : 0;
    const lastX = series.length === 1 ? this.chartWidth / 2 : this.chartWidth;
    return [`${firstX},${this.chartHeight}`, ...pts, `${lastX},${this.chartHeight}`].join(' ');
  }

  private toMiniPoints(metal: 'gold' | 'silver'): string {
    const live = this.data();
    const series = (metal === 'gold' ? live?.gold : live?.silver)?.history ?? [];
    if (series.length < 2) return '';

    const min = Math.min(...series.map((x) => x.value));
    const max = Math.max(...series.map((x) => x.value));
    const W = 80, H = 28;

    return series.map((pt, i) => {
      const x = (i / (series.length - 1)) * W;
      const normalized = max === min ? 0.5 : (pt.value - min) / (max - min);
      const y = H - normalized * (H - 4) - 2;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');
  }

  private toMiniArea(metal: 'gold' | 'silver'): string {
    const live = this.data();
    const series = (metal === 'gold' ? live?.gold : live?.silver)?.history ?? [];
    if (series.length < 2) return '';

    const min = Math.min(...series.map((x) => x.value));
    const max = Math.max(...series.map((x) => x.value));
    const W = 80, H = 28;

    const pts = series.map((pt, i) => {
      const x = (i / (series.length - 1)) * W;
      const normalized = max === min ? 0.5 : (pt.value - min) / (max - min);
      const y = H - normalized * (H - 4) - 2;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });

    return [`0,${H}`, ...pts, `${W},${H}`].join(' ');
  }

  private unitToOz(unit: WeightUnit): number {
    switch (unit) {
      case 'oz': return 1;
      case 'g': return 1 / 31.1034768;
      case 'kg': return 1000 / 31.1034768;
      case 'tola': return 11.6638 / 31.1034768;
    }
  }

  private toGram(ounce: number): number {
    return this.round(ounce / 31.1034768);
  }

  private round(value: number): number {
    return Math.round(value * 100) / 100;
  }
}
