import { ResultShareComponent } from '../../../../shared/result-share/result-share.component';
import { CommonModule } from '@angular/common';
import { Component, HostBinding, OnInit, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClientModule } from '@angular/common/http';
import { finalize } from 'rxjs/operators';
import { ThemeService } from '../../../../core/theme.service';
import {
  CurrencyApiService,
  CurrencyOption,
  ForecastPoint,
  ForecastResponse,
  HistoryResponse,
  LatestRateResponse,
  RatePoint
} from './currency-api.service';

type ChartPlotPoint = RatePoint & {
  x: number;
  y: number;
};

@Component({
  selector: 'app-currency-converter-page',
  standalone: true,
  imports: [ResultShareComponent, CommonModule, FormsModule, HttpClientModule],
  templateUrl: './currency-converter.page.html',
  styleUrl: './currency-converter.page.scss'
})
export class CurrencyConverterPage implements OnInit {
  @HostBinding('class.light-mode')
  get isLightMode(): boolean {
    return this.themeService.current === 'light';
  }

  @HostBinding('class.dark-mode')
  get isDarkMode(): boolean {
    return this.themeService.current === 'dark';
  }

  readonly ranges = [
    { label: '7D', value: '7d' },
    { label: '30D', value: '30d' },
    { label: '90D', value: '90d' },
    { label: '1Y', value: '1y' },
    { label: '5Y', value: '5y' }
  ];

  readonly forecastRanges = [7, 30, 90];

  readonly quickPairs = [
    { label: '💵 USD → INR', base: 'USD', quote: 'INR' },
    { label: '💵 USD → MYR', base: 'USD', quote: 'MYR' },
    { label: '💶 EUR → INR', base: 'EUR', quote: 'INR' },
    { label: '💷 GBP → INR', base: 'GBP', quote: 'INR' },
    { label: '🪙 SGD → MYR', base: 'SGD', quote: 'MYR' },
    { label: '🌍 AED → INR', base: 'AED', quote: 'INR' }
  ];

  readonly compareOptions = [
    'USD/MYR',
    'USD/INR',
    'EUR/INR',
    'GBP/INR',
    'SGD/MYR',
    'AED/INR'
  ];

  amount = 1;
  fromCurrency = 'USD';
  toCurrency = 'MYR';
  selectedRange = '90d';
  selectedForecastDays = 30;

  compareLeft = 'USD/MYR';
  compareRight = 'USD/INR';

  readonly currencies = signal<CurrencyOption[]>([]);
  readonly latestRate = signal<LatestRateResponse | null>(null);
  readonly history = signal<HistoryResponse | null>(null);
  readonly forecast = signal<ForecastResponse | null>(null);

  readonly loadingCurrencies = signal(false);
  readonly loadingLatest = signal(false);
  readonly loadingHistory = signal(false);
  readonly loadingForecast = signal(false);
  readonly loadingCompare = signal(false);
  readonly refreshingAll = signal(false);

  readonly errorMessage = signal('');
  readonly compareLeftSeries = signal<RatePoint[]>([]);
  readonly compareRightSeries = signal<RatePoint[]>([]);

  readonly lastRefreshAt = signal<number | null>(null);
  readonly autoRefreshEnabled = signal(true);

  private refreshTimer: number | null = null;
  private hasAppliedSmartDefault = false;

  readonly convertedAmount = computed(() => {
    const latest = this.latestRate();
    if (!latest?.rate || !this.amount) return 0;
    return this.amount * latest.rate;
  });

  readonly periodStats = computed(() => {
    const stats = this.history()?.stats;
    if (stats) {
      const trend =
        stats.changePct > 0.6 ? 'Uptrend' :
        stats.changePct < -0.6 ? 'Downtrend' :
        'Sideways';

      const volatilityLevel =
        (stats.volatility ?? 0) >= 0.08 ? 'High' :
        (stats.volatility ?? 0) >= 0.03 ? 'Medium' :
        'Low';

      return {
        high: stats.high ?? 0,
        low: stats.low ?? 0,
        average: stats.average ?? 0,
        changePct: stats.changePct ?? 0,
        changeValue: stats.changeValue ?? 0,
        volatility: volatilityLevel,
        trend
      };
    }

    return {
      high: 0,
      low: 0,
      average: 0,
      changePct: 0,
      changeValue: 0,
      volatility: 'Low',
      trend: 'Sideways'
    };
  });

  readonly chartPath = computed(() => this.buildLinePath(this.history()?.points ?? [], 720, 280));
  readonly chartAreaPath = computed(() => this.buildAreaPath(this.history()?.points ?? [], 720, 280));
  readonly compareLeftPath = computed(() => this.buildLinePath(this.compareLeftSeries(), 720, 240));
  readonly compareRightPath = computed(() => this.buildLinePath(this.compareRightSeries(), 720, 240));
  readonly forecastPath = computed(() => this.buildForecastPath(this.forecast()?.points ?? [], 720, 240));
  readonly forecastBandPath = computed(() => this.buildForecastBandPath(this.forecast()?.points ?? [], 720, 240));

  readonly historyPlotPoints = computed(() => this.buildPlotPoints(this.history()?.points ?? [], 720, 280));
  readonly activeHistoryPoint = signal<ChartPlotPoint | null>(null);

  readonly historyTooltipX = computed(() => {
    const point = this.activeHistoryPoint();
    if (!point) return 0;
    const tooltipWidth = 170;
    const minX = 18;
    const maxX = 720 - tooltipWidth - 18;
    return Math.max(minX, Math.min(point.x - tooltipWidth / 2, maxX));
  });

  readonly historyTooltipY = computed(() => {
    const point = this.activeHistoryPoint();
    if (!point) return 0;
    const tooltipHeight = 60;
    const topPreferred = point.y - tooltipHeight - 16;
    return topPreferred < 18 ? point.y + 16 : topPreferred;
  });

  readonly compareLeftPlotPoints = computed(() => this.buildPlotPoints(this.compareLeftSeries(), 720, 240));
  readonly compareRightPlotPoints = computed(() => this.buildPlotPoints(this.compareRightSeries(), 720, 240));
  readonly activeCompareIndex = signal<number | null>(null);

  readonly activeCompareData = computed(() => {
    const left = this.compareLeftPlotPoints();
    const right = this.compareRightPlotPoints();
    const index = this.activeCompareIndex();
    if (index === null) return null;
    const leftPoint = left[index] ?? null;
    const rightPoint = right[index] ?? null;
    const anchor = leftPoint ?? rightPoint;
    if (!anchor) return null;
    return {
      index,
      x: anchor.x,
      date: leftPoint?.date ?? rightPoint?.date ?? '',
      leftPoint,
      rightPoint
    };
  });

  readonly compareTooltipX = computed(() => {
    const point = this.activeCompareData();
    if (!point) return 0;
    const tooltipWidth = 220;
    const minX = 18;
    const maxX = 720 - tooltipWidth - 18;
    return Math.max(minX, Math.min(point.x - tooltipWidth / 2, maxX));
  });

  readonly compareTooltipY = computed(() => {
    const point = this.activeCompareData();
    if (!point) return 0;
    const candidateYs = [point.leftPoint?.y, point.rightPoint?.y].filter((v): v is number => typeof v === 'number');
    const topMost = candidateYs.length ? Math.min(...candidateYs) : 80;
    const tooltipHeight = 82;
    const preferredTop = topMost - tooltipHeight - 16;
    return preferredTop < 16 ? topMost + 14 : preferredTop;
  });

  readonly pageReady = computed(() => !!this.latestRate() || !!this.history() || !!this.forecast());

  constructor(
    private readonly currencyApi: CurrencyApiService,
    private readonly themeService: ThemeService
  ) {}

  ngOnInit(): void {
    this.loadCurrencies();
    this.startAutoRefresh();
  }

  ngOnDestroy(): void {
    if (this.refreshTimer) {
      window.clearInterval(this.refreshTimer);
      this.refreshTimer = null;
    }
  }

  startAutoRefresh(): void {
    if (this.refreshTimer) window.clearInterval(this.refreshTimer);
    this.refreshTimer = window.setInterval(() => {
      if (!this.autoRefreshEnabled()) return;
      if (!this.currencies().length) return;
      this.refreshAllData(true);
    }, 60000);
  }

  toggleAutoRefresh(): void {
    this.autoRefreshEnabled.set(!this.autoRefreshEnabled());
  }

  refreshAllData(isAuto = false): void {
    if (!isAuto) this.refreshingAll.set(true);
    this.errorMessage.set('');
    this.loadLatest(() => {
      this.refreshingAll.set(false);
      this.lastRefreshAt.set(Date.now());
    });
    this.loadHistory();
    this.loadForecast();
    this.loadCompare();
  }

  loadCurrencies(): void {
    this.loadingCurrencies.set(true);
    this.errorMessage.set('');

    this.currencyApi.getCurrencies()
      .pipe(finalize(() => this.loadingCurrencies.set(false)))
      .subscribe({
        next: ({ data }) => {
          const currencyList = data.currencies ?? [];
          this.currencies.set(currencyList);
          this.applySmartDefaultPair(currencyList);
          this.loadAll();
          this.lastRefreshAt.set(Date.now());
        },
        error: () => {
          this.errorMessage.set('Unable to load currencies right now. Please refresh and try again.');
        }
      });
  }

  private applySmartDefaultPair(currencyList: CurrencyOption[]): void {
    if (this.hasAppliedSmartDefault) return;
    this.hasAppliedSmartDefault = true;

    const available = new Set(currencyList.map((c) => c.code));
    const localCurrency = this.detectLocalCurrency(available);

    this.fromCurrency = 'USD';
    this.toCurrency = localCurrency && localCurrency !== 'USD'
      ? localCurrency
      : (available.has('INR') ? 'INR' : available.has('EUR') ? 'EUR' : currencyList[0]?.code || 'MYR');

    if (available.has('USD') && available.has(this.toCurrency)) {
      this.compareLeft = `USD/${this.toCurrency}`;
    }
  }

  private detectLocalCurrency(available: Set<string>): string | null {
    const byRegion: Record<string, string> = {
      IN: 'INR', MY: 'MYR', SG: 'SGD', AE: 'AED', GB: 'GBP', JP: 'JPY',
      AU: 'AUD', CA: 'CAD', CH: 'CHF', CN: 'CNY', TH: 'THB', ID: 'IDR',
      PH: 'PHP', KR: 'KRW', HK: 'HKD', NZ: 'NZD', NO: 'NOK', SE: 'SEK',
      DK: 'DKK', PL: 'PLN', HU: 'HUF', CZ: 'CZK', RO: 'RON', TR: 'TRY',
      ZA: 'ZAR', BR: 'BRL', MX: 'MXN', US: 'USD', DE: 'EUR', FR: 'EUR',
      ES: 'EUR', IT: 'EUR', NL: 'EUR', IE: 'EUR', AT: 'EUR', BE: 'EUR',
      PT: 'EUR', FI: 'EUR'
    };

    const region = this.detectRegionCode();
    if (region && byRegion[region] && available.has(byRegion[region])) {
      return byRegion[region];
    }

    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    const byTimeZone: Array<[RegExp, string]> = [
      [/Kuala_Lumpur/i, 'MYR'], [/Singapore/i, 'SGD'], [/Kolkata/i, 'INR'],
      [/Dubai/i, 'AED'], [/Tokyo/i, 'JPY'], [/Sydney/i, 'AUD'],
      [/Toronto/i, 'CAD'], [/London/i, 'GBP'], [/Bangkok/i, 'THB'],
      [/Jakarta/i, 'IDR']
    ];

    for (const [pattern, currency] of byTimeZone) {
      if (pattern.test(timeZone) && available.has(currency)) {
        return currency;
      }
    }

    return null;
  }

  private detectRegionCode(): string | null {
    try {
      const locales = [navigator.language, ...(navigator.languages || [])].filter(Boolean);
      for (const locale of locales) {
        const normalized = String(locale).replace('_', '-');
        const parts = normalized.split('-');
        const maybeRegion = parts[parts.length - 1]?.toUpperCase();
        if (maybeRegion && /^[A-Z]{2}$/.test(maybeRegion)) return maybeRegion;
      }
      const intlLocale = new Intl.Locale(navigator.language);
      return intlLocale.region?.toUpperCase() ?? null;
    } catch {
      return null;
    }
  }

  loadAll(): void {
    this.errorMessage.set('');
    this.loadLatest();
    this.loadHistory();
    this.loadForecast();
    this.loadCompare();
  }

  onConvertInputsChanged(): void {
    this.loadLatest();
    this.loadHistory();
    this.loadForecast();
  }

  onRangeChanged(range: string): void {
    this.selectedRange = range;
    this.activeHistoryPoint.set(null);
    this.activeCompareIndex.set(null);
    this.loadHistory();
    this.loadCompare();
  }

  onForecastDaysChanged(days: number): void {
    this.selectedForecastDays = days;
    this.loadForecast();
  }

  applyQuickPair(base: string, quote: string): void {
    this.fromCurrency = base;
    this.toCurrency = quote;
    this.loadAll();
    this.lastRefreshAt.set(Date.now());
  }

  swapCurrencies(): void {
    const temp = this.fromCurrency;
    this.fromCurrency = this.toCurrency;
    this.toCurrency = temp;
    this.loadAll();
    this.lastRefreshAt.set(Date.now());
  }

  setComparePair(slot: 'left' | 'right', value: string): void {
    if (slot === 'left') this.compareLeft = value;
    else this.compareRight = value;
    this.activeCompareIndex.set(null);
    this.loadCompare();
  }

  trackByCurrency(_: number, item: CurrencyOption): string {
    return item.code;
  }

  loadLatest(onDone?: () => void): void {
    this.loadingLatest.set(true);
    this.currencyApi
      .getLatest(this.fromCurrency, this.toCurrency, this.amount)
      .pipe(finalize(() => {
        this.loadingLatest.set(false);
        onDone?.();
      }))
      .subscribe({
        next: ({ data }) => {
          this.latestRate.set(data);
        },
        error: () => {
          this.latestRate.set(null);
          this.errorMessage.set('Unable to load the latest conversion right now.');
        }
      });
  }

  loadHistory(): void {
    this.loadingHistory.set(true);
    this.activeHistoryPoint.set(null);
    this.currencyApi
      .getHistory(this.fromCurrency, this.toCurrency, this.selectedRange)
      .pipe(finalize(() => this.loadingHistory.set(false)))
      .subscribe({
        next: ({ data }) => {
          this.history.set(data);
        },
        error: () => {
          this.history.set(null);
          this.errorMessage.set('Unable to load chart history right now.');
        }
      });
  }

  loadForecast(): void {
    this.loadingForecast.set(true);
    this.currencyApi
      .getForecast(this.fromCurrency, this.toCurrency, this.selectedForecastDays)
      .pipe(finalize(() => this.loadingForecast.set(false)))
      .subscribe({
        next: ({ data }) => {
          this.forecast.set(data);
        },
        error: () => {
          this.forecast.set(null);
          // forecast needs our own API; the empty card says so, no page-wide error
        }
      });
  }

  loadCompare(): void {
    const [leftBase, leftQuote] = this.compareLeft.split('/');
    const [rightBase, rightQuote] = this.compareRight.split('/');

    this.loadingCompare.set(true);
    this.activeCompareIndex.set(null);

    let completed = 0;
    const done = () => {
      completed += 1;
      if (completed >= 2) this.loadingCompare.set(false);
    };

    this.currencyApi.getHistory(leftBase, leftQuote, this.selectedRange).subscribe({
      next: ({ data }) => {
        this.compareLeftSeries.set(data.points ?? []);
        done();
      },
      error: () => {
        this.compareLeftSeries.set([]);
        done();
      }
    });

    this.currencyApi.getHistory(rightBase, rightQuote, this.selectedRange).subscribe({
      next: ({ data }) => {
        this.compareRightSeries.set(data.points ?? []);
        done();
      },
      error: () => {
        this.compareRightSeries.set([]);
        done();
      }
    });
  }

  buildLinePath(points: RatePoint[], width: number, height: number): string {
    if (!points.length) return '';
    const paddingX = 16;
    const paddingY = 16;
    const values = points.map((p) => p.rate);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const xStep = points.length > 1 ? (width - paddingX * 2) / (points.length - 1) : 0;
    const usableHeight = height - paddingY * 2;
    const range = max - min || 1;

    return points.map((point, index) => {
      const x = paddingX + xStep * index;
      const y = height - paddingY - ((point.rate - min) / range) * usableHeight;
      return `${index === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`;
    }).join(' ');
  }

  buildAreaPath(points: RatePoint[], width: number, height: number): string {
    if (!points.length) return '';
    const line = this.buildLinePath(points, width, height);
    const paddingX = 16;
    const lastX = width - paddingX;
    const bottomY = height - 16;
    return `${line} L ${lastX} ${bottomY} L ${paddingX} ${bottomY} Z`;
  }

  buildForecastPath(points: ForecastPoint[], width: number, height: number): string {
    if (!points.length) return '';
    return this.buildLinePath(points.map((p) => ({ date: p.date, rate: p.predicted })), width, height);
  }

  buildForecastBandPath(points: ForecastPoint[], width: number, height: number): string {
    if (!points.length) return '';
    const paddingX = 16;
    const paddingY = 16;
    const values = points.flatMap((p) => [p.lower, p.upper]);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const xStep = points.length > 1 ? (width - paddingX * 2) / (points.length - 1) : 0;
    const usableHeight = height - paddingY * 2;
    const range = max - min || 1;

    const upperPath = points.map((point, index) => {
      const x = paddingX + xStep * index;
      const y = height - paddingY - ((point.upper - min) / range) * usableHeight;
      return `${index === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`;
    }).join(' ');

    const lowerPath = [...points].reverse().map((point, reverseIndex) => {
      const index = points.length - 1 - reverseIndex;
      const x = paddingX + xStep * index;
      const y = height - paddingY - ((point.lower - min) / range) * usableHeight;
      return `L ${x.toFixed(2)} ${y.toFixed(2)}`;
    }).join(' ');

    return `${upperPath} ${lowerPath} Z`;
  }

  buildPlotPoints(points: RatePoint[], width: number, height: number): ChartPlotPoint[] {
    if (!points.length) return [];
    const paddingX = 16;
    const paddingY = 16;
    const values = points.map((p) => p.rate);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const xStep = points.length > 1 ? (width - paddingX * 2) / (points.length - 1) : 0;
    const usableHeight = height - paddingY * 2;
    const range = max - min || 1;

    return points.map((point, index) => {
      const x = paddingX + xStep * index;
      const y = height - paddingY - ((point.rate - min) / range) * usableHeight;
      return { ...point, x, y };
    });
  }

  onHistoryChartMove(event: MouseEvent): void {
    const points = this.historyPlotPoints();
    if (!points.length) {
      this.activeHistoryPoint.set(null);
      return;
    }
    const svg = event.currentTarget as SVGGraphicsElement | null;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (!rect.width) return;

    const pointerX = ((event.clientX - rect.left) / rect.width) * 720;
    let nearest = points[0];
    let minDistance = Math.abs(pointerX - nearest.x);

    for (let i = 1; i < points.length; i++) {
      const distance = Math.abs(pointerX - points[i].x);
      if (distance < minDistance) {
        minDistance = distance;
        nearest = points[i];
      }
    }

    this.activeHistoryPoint.set(nearest);
  }

  setActiveHistoryPoint(point: ChartPlotPoint): void {
    this.activeHistoryPoint.set(point);
  }

  clearActiveHistoryPoint(): void {
    this.activeHistoryPoint.set(null);
  }

  onCompareChartMove(event: MouseEvent): void {
    const left = this.compareLeftPlotPoints();
    const right = this.compareRightPlotPoints();
    const base = left.length ? left : right;
    if (!base.length) {
      this.activeCompareIndex.set(null);
      return;
    }
    const svg = event.currentTarget as SVGGraphicsElement | null;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (!rect.width) return;

    const pointerX = ((event.clientX - rect.left) / rect.width) * 720;
    let nearestIndex = 0;
    let minDistance = Math.abs(pointerX - base[0].x);
    for (let i = 1; i < base.length; i++) {
      const distance = Math.abs(pointerX - base[i].x);
      if (distance < minDistance) {
        minDistance = distance;
        nearestIndex = i;
      }
    }
    this.activeCompareIndex.set(nearestIndex);
  }

  setActiveCompareIndex(index: number): void {
    this.activeCompareIndex.set(index);
  }

  clearActiveComparePoint(): void {
    this.activeCompareIndex.set(null);
  }

  formatRate(value: number, digits = 4): string {
    return Number(value || 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: digits
    });
  }

  formatDate(dateIso: string): string {
    return new Date(dateIso).toLocaleDateString(undefined, {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  }

  formatTime(timestamp: number | null): string {
    if (!timestamp) return '';
    return new Date(timestamp).toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit'
    });
  }

  updatedLabel(): string {
    const latest = this.latestRate();
    if (latest?.updatedAt) return `Updated ${this.formatDate(latest.updatedAt)}`;
    if (this.lastRefreshAt()) return `Updated ${this.formatTime(this.lastRefreshAt())}`;
    return 'Refreshing latest rates';
  }

  refreshLabel(): string {
    const last = this.lastRefreshAt();
    if (!last) return 'Auto refresh every 1 min';
    return `${this.formatTime(last)} • Auto refresh every 1 min`;
  }

  freshnessBadge(): string {
    if (this.loadingLatest() || this.refreshingAll()) return 'Refreshing…';
    return 'Latest result';
  }

  getForecastRangeSummary(): { min: number; max: number } {
    const points = this.forecast()?.points ?? [];
    if (!points.length) return { min: 0, max: 0 };
    return {
      min: Math.min(...points.map((p) => p.lower)),
      max: Math.max(...points.map((p) => p.upper))
    };
  }

  getLastForecastPoint(): ForecastPoint | null {
    const points = this.forecast()?.points ?? [];
    return points.length ? points[points.length - 1] : null;
  }

  isPositive(value: number): boolean {
    return value >= 0;
  }
}
