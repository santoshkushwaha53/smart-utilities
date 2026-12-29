import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, from, of, throwError } from 'rxjs';
import { catchError, map, switchMap, tap, timeout } from 'rxjs/operators';
import { environment } from '../../../../../environments/environment';

export interface CurrencyOption {
  code: string;
  name: string;
}

export interface RatePoint {
  date: string;
  rate: number;
}

export interface LatestRateResponse {
  success: boolean;
  base: string;
  quote: string;
  amount: number;
  rate: number;
  convertedAmount: number;
  updatedAt: string;
  source: string;
  type: 'reference' | 'live';
}

export interface HistoryResponse {
  success: boolean;
  base: string;
  quote: string;
  range: string | null;
  from: string;
  to: string;
  source: string;
  points: RatePoint[];
  stats?: {
    high: number;
    low: number;
    average: number;
    changePct: number;
    changeValue: number;
    volatility: number;
  };
}

export interface ForecastPoint {
  date: string;
  predicted: number;
  lower: number;
  upper: number;
}

export interface ForecastResponse {
  success: boolean;
  base: string;
  quote: string;
  days: number;
  method: string;
  confidence: number;
  points: ForecastPoint[];
  disclaimer: string;
  source?: string;
}

export interface CurrenciesResponse {
  success: boolean;
  source: string;
  count: number;
  currencies: CurrencyOption[];
}

export interface ApiSourceMeta {
  origin: 'live' | 'cache';
  cachedAt: number | null;
  expiresAt: number | null;
  ageMs: number | null;
}

export interface ApiResult<T> {
  data: T;
  meta: ApiSourceMeta;
}

interface CacheEntry<T> {
  savedAt: number;
  expiresAt: number;
  data: T;
}

@Injectable({
  providedIn: 'root'
})
export class CurrencyApiService {
  private readonly apiBase = `${environment.apiBase}/api/currency`;
  private readonly ttlMs = 5 * 60 * 60 * 1000;

  constructor(private readonly http: HttpClient) {}

  getCurrencies(): Observable<ApiResult<CurrenciesResponse>> {
    return this.fetchWithCache<CurrenciesResponse>('currencies', '/currencies');
  }

  getLatest(base: string, quote: string, amount: number): Observable<ApiResult<LatestRateResponse>> {
    return this.fetchWithCache<LatestRateResponse>('latest', '/latest', {
      base,
      quote,
      amount
    });
  }

  getHistory(base: string, quote: string, range: string): Observable<ApiResult<HistoryResponse>> {
    return this.fetchWithCache<HistoryResponse>('history', '/history', {
      base,
      quote,
      range
    });
  }

  getForecast(base: string, quote: string, days: number): Observable<ApiResult<ForecastResponse>> {
    return this.fetchWithCache<ForecastResponse>('forecast', '/forecast', {
      base,
      quote,
      days
    });
  }

  private fetchWithCache<T>(
    namespace: string,
    endpoint: string,
    query: Record<string, string | number | undefined> = {}
  ): Observable<ApiResult<T>> {
    const cacheKey = this.buildCacheKey(namespace, query);
    const url = `${this.apiBase}${endpoint}`;
    let params = new HttpParams();

    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== null && `${value}`.trim() !== '') {
        params = params.set(key, String(value));
      }
    });

    return this.http.get<T>(url, { params }).pipe(
      timeout(6000),
      // our own API first; free public reference rates if it is unreachable
      catchError((error) =>
        from(this.publicRates(namespace, query)).pipe(
          switchMap((data) => (data ? of(data as T) : throwError(() => error)))
        )
      ),
      tap((data) => this.writeCache(cacheKey, data)),
      map((data) => ({
        data,
        meta: {
          origin: 'live' as const,
          cachedAt: null,
          expiresAt: null,
          ageMs: null
        }
      })),
      catchError((error) => {
        const cached = this.readCache<T>(cacheKey);

        if (cached) {
          return of({
            data: cached.data,
            meta: {
              origin: 'cache' as const,
              cachedAt: cached.savedAt,
              expiresAt: cached.expiresAt,
              ageMs: Date.now() - cached.savedAt
            }
          });
        }

        return throwError(() => error);
      })
    );
  }

  private async getJson(url: string): Promise<any> {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Rate source failed (${res.status})`);
    return res.json();
  }

  /** Frankfurter (central bank rates, with history); open.er-api.com covers the other currencies. */
  private async publicRates(namespace: string, q: Record<string, any>): Promise<unknown> {
    const ecb = 'https://api.frankfurter.dev/v1';
    const base = String(q['base'] ?? '').toUpperCase();
    const quote = String(q['quote'] ?? '').toUpperCase();

    if (namespace === 'currencies') {
      const list = await this.getJson(`${ecb}/currencies`);
      const names: Record<string, string> = { ...list, AED: 'UAE Dirham', SAR: 'Saudi Riyal' };
      const currencies = Object.keys(names).sort().map((code) => ({ code, name: names[code] }));
      return { success: true, source: 'Frankfurter', count: currencies.length, currencies };
    }

    if (namespace === 'latest') {
      const amount = Number(q['amount']) || 1;
      let rate: number;
      let updatedAt: string;
      let source = 'Frankfurter (central bank reference rates)';
      try {
        const data = await this.getJson(`${ecb}/latest?base=${base}&symbols=${quote}`);
        rate = data.rates[quote];
        updatedAt = data.date;
        if (!rate) throw new Error('Pair not covered');
      } catch {
        const data = await this.getJson(`https://open.er-api.com/v6/latest/${base}`);
        rate = data.rates?.[quote];
        updatedAt = data.time_last_update_utc;
        source = 'open.er-api.com (ExchangeRate-API)';
        if (!rate) return null;
      }
      return { success: true, base, quote, amount, rate, convertedAmount: amount * rate, updatedAt, source, type: 'reference' };
    }

    if (namespace === 'history') {
      const days: Record<string, number> = { '7d': 7, '30d': 30, '90d': 90, '1y': 365, '5y': 1825 };
      const start = new Date(Date.now() - (days[String(q['range'])] ?? 90) * 86400000).toISOString().slice(0, 10);
      const data = await this.getJson(`${ecb}/${start}..?base=${base}&symbols=${quote}`);
      const points = Object.entries<any>(data.rates ?? {}).map(([date, r]) => ({ date, rate: r[quote] as number }));
      if (points.length < 2) return null;
      const rates = points.map((p) => p.rate);
      const average = rates.reduce((a, b) => a + b, 0) / rates.length;
      const changeValue = rates[rates.length - 1] - rates[0];
      return {
        success: true, base, quote, range: String(q['range']), from: points[0].date, to: points[points.length - 1].date,
        source: 'Frankfurter', points,
        stats: {
          high: Math.max(...rates), low: Math.min(...rates), average, changeValue,
          changePct: (changeValue / rates[0]) * 100,
          volatility: Math.sqrt(rates.reduce((a, r) => a + (r - average) ** 2, 0) / rates.length) / average,
        },
      };
    }

    return null; // no public source for forecasts
  }

  private buildCacheKey(namespace: string, query: Record<string, string | number | undefined>): string {
    const queryString = Object.entries(query)
      .filter(([, value]) => value !== undefined && value !== null && `${value}`.trim() !== '')
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, value]) => `${key}=${value}`)
      .join('&');

    return `currency-api:${namespace}:${queryString}`;
  }

  private writeCache<T>(key: string, data: T): void {
    const now = Date.now();
    const entry: CacheEntry<T> = {
      savedAt: now,
      expiresAt: now + this.ttlMs,
      data
    };

    localStorage.setItem(key, JSON.stringify(entry));
  }

  private readCache<T>(key: string): CacheEntry<T> | null {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return null;

      const parsed = JSON.parse(raw) as CacheEntry<T>;
      if (!parsed?.savedAt || !parsed?.expiresAt) {
        localStorage.removeItem(key);
        return null;
      }

      if (Date.now() > parsed.expiresAt) {
        localStorage.removeItem(key);
        return null;
      }

      return parsed;
    } catch {
      localStorage.removeItem(key);
      return null;
    }
  }
}
