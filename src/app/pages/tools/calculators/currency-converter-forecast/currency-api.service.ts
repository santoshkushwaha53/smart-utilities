import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, of, throwError } from 'rxjs';
import { catchError, map, tap } from 'rxjs/operators';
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
