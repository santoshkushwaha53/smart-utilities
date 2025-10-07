// src/app/services/horoscope.service.ts
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, catchError, map, of, switchMap } from 'rxjs';
import { environment } from '../../environments/environment';
import { AnyOpts, BaseHoroscope, Day, Period, Provider, mergeBest } from './horoscope.types';

/** Backend systems your API supports */
export type System = 'vedic' | 'western';

/** ---- UI-only period helpers (decoupled from backend Period) ---- */
type DailyParam = 'daily' | 'today' | 'tomorrow';
type WindowedParam = 'weekly' | 'monthly' | 'yearly';

/** Public-raw endpoint periods (server also accepts these) */
type PublicPeriod =
  | 'yesterday' | 'today' | 'tomorrow'
  | 'daily' | 'weekly' | 'monthly' | 'yearly';

/** Public-raw normalized keys (how data is stored in the JSON) */
type NormalizedPeriod = 'yesterday' | 'daily' | 'tomorrow' | 'weekly' | 'monthly' | 'yearly';

/** Type guards */
function isDailyLike(p: unknown): p is DailyParam {
  return (['daily', 'today', 'tomorrow'] as const).includes(p as any);
}
function isWindowedLike(p: unknown): p is WindowedParam {
  return (['weekly', 'monthly', 'yearly'] as const).includes(p as any);
}

/** ---- Read/table response shapes (kept) ---- */
export interface TableResponseDaily {
  sign: string;
  system: System;
  period: Extract<Period, 'today' | 'tomorrow' | 'daily'>; // narrows to 'daily' if Period lacks today/tomorrow
  requested_date?: string;
  resolved_date?: string;
  today_horoscope?: string;
  love_text?: string;
  love_percent?: number | null;
  lucky_color?: string | null;
  lucky_number?: number | null;
  career_text?: string;
  job_text?: string;
  business_text?: string;
  money_text?: string;
  relationships_text?: string;
  numerology_text?: string;
}
export interface TableResponseWindowed {
  sign: string;
  system: System;
  period: Extract<Period, 'weekly' | 'monthly' | 'yearly'>;
  today_horoscope?: string;
  love_text?: string;
  love_percent?: number | null;
  lucky_color?: string | null;
  lucky_number?: number | null;
  career_text?: string;
  job_text?: string;
  business_text?: string;
  money_text?: string;
  relationships_text?: string;
  numerology_text?: string;
}

/** Bulk read response (kept) */
export interface BulkResponse {
  sign: string;
  system: System;
  period: Period;
  date?: string;
  items: Record<string, { text: string; model?: string }>;
  misses?: string[];
}

/** ---- Public-raw endpoint types ---- */
interface PublicRawResponse {
  ok: boolean;
  meta: {
    period: string; lang: string; system: string;
    source_id: string; updated_at: string; content_type: string;
  };
  payload_text: string; // JSON string
}

interface RawCategory {
  score_percent?: number;
  summary?: string;
  tips?: string[];
  do?: string[];
  dont?: string[];
  lucky_color?: string;
  lucky_number?: number;
}

interface RawBundle {
  system: string;
  lang: string;
  periods?: string[];
  planet_status?: any[];
  planet_movements?: any;
  signs: Record<
    string,
    {
      movements?: any;
      periods: Record<
        string,
        {
          categories: {
            general?: RawCategory;
            love?: RawCategory;
            family?: RawCategory;
            career?: RawCategory;
            wealth?: RawCategory;
            health?: RawCategory;
            wellness?: RawCategory;
            luck?: RawCategory;
            /** possible alternates from models */
            money?: RawCategory;
            relationships?: RawCategory;
          };
        }
      >;
    }
  >;
}

@Injectable({ providedIn: 'root' })
export class HoroscopeService {
  private base = environment.apiBase; // e.g. http://localhost:4000/api
  private supported = new Set<Period>();
  private unsupported = new Set<Period>();

  constructor(private http: HttpClient) {
    // assume available until proven otherwise
    environment.availablePeriods.forEach((p: string) => this.supported.add(p as Period));
  }

  // ------------------------------------------------------------------------------------------
  // EXISTING: Best-effort fetcher (community providers) — kept
  // ------------------------------------------------------------------------------------------
  getBestHoroscope(period: Period, sign: string, opts: AnyOpts = {}) {
    return this.fetch(period, sign, opts).pipe(
      switchMap(main => {
        if (period === 'daily') {
          const d = (opts as any);
          const missingExtras = !main.mood && !main.color && !main.lucky_number && !main.lucky_time && !main.compatibility;
          const textMissing = !main.text || !main.text.trim();

          if (!missingExtras && !textMissing) return of(main);

          const aztro$ = missingExtras
            ? this.fetch('daily', sign, { ...d, prefer: 'aztro' }).pipe(catchError(() => of(null)))
            : of(null);

          const ohmanda$ = textMissing
            ? this.fetch('daily', sign, { ...d, prefer: 'ohmanda,horoscope-app' }).pipe(catchError(() => of(null)))
            : of(null);

          return aztro$.pipe(
            switchMap(az => ohmanda$.pipe(
              map(oh => mergeBest(mergeBest(main, az || undefined), oh || undefined))
            ))
          );
        }

        if (!main.text || !main.text.trim()) {
          const preferFallback = 'ohmanda,horoscope-app,aztro';
          return this.fetch(period, sign, { ...opts, prefer: preferFallback }).pipe(
            catchError(() => of(main))
          );
        }
        return of(main);
      }),
      catchError(() => of(this.minimalFallback(period, sign)))
    );
  }

  private minimalFallback(period: Period, sign: string): BaseHoroscope {
    return {
      provider: 'horoscope-app' as Provider,
      period,
      sign,
      text: 'Horoscope is temporarily unavailable. Please try again later.',
      current_date: null,
      date_range: null,
      mood: null, color: null, compatibility: null, lucky_number: null, lucky_time: null
    };
  }

  private fetch(period: Period, sign: string, opts: AnyOpts = {}) {
    const url = `${this.base}/horoscope/${period}`;
    let params = new HttpParams().set('sign', sign);

    if (period === 'daily') {
      const day = (opts as any).day as Day | undefined;
      if (day) params = params.set('day', day);
    }
    const prefer = (opts as any).prefer as string | undefined;
    if (prefer) params = params.set('prefer', prefer);

    return this.http.get<BaseHoroscope>(url, { params }).pipe(
      map(h => ({ ...h, period })), // ensure period set
      catchError(err => {
        const status = err?.status;
        if (status === 404 || status === 501) {
          this.supported.delete(period);
          this.unsupported.add(period);
        }
        throw err;
      })
    );
  }

  isPeriodAvailable(p: Period) {
    return this.supported.has(p) && !this.unsupported.has(p);
  }
  visiblePeriods(): Period[] {
    return (environment.availablePeriods as unknown as Period[]).filter(p => this.isPeriodAvailable(p));
  }

  // ------------------------------------------------------------------------------------------
  // EXISTING: Read endpoints to your backend cache (kept)
  // ------------------------------------------------------------------------------------------
  getTable(params: {
    sign: string;
    system: System;
    period: Period | DailyParam | WindowedParam; // widened to accept UI periods
    lang?: string;
    date?: string;
  }): Observable<TableResponseDaily | TableResponseWindowed> {
    const url = `${this.base}/horoscope/read/table`;
    let hp = new HttpParams()
      .set('sign', params.sign)
      .set('system', params.system)
      .set('period', params.period);
    if (params.lang) hp = hp.set('lang', params.lang);
    if (params.date) hp = hp.set('date', params.date);

    return this.http.get<TableResponseDaily | TableResponseWindowed>(url, { params: hp });
  }

  getBulk(params: {
    sign: string;
    system: System;
    period: Period;
    topics: string[];
    lang?: string;
    date?: string;
  }): Observable<BulkResponse> {
    const url = `${this.base}/horoscope/read/bulk`;
    let hp = new HttpParams()
      .set('sign', params.sign)
      .set('system', params.system)
      .set('period', params.period)
      .set('topics', params.topics.join(','));
    if (params.lang) hp = hp.set('lang', params.lang);
    if (params.date) hp = hp.set('date', params.date);

    return this.http.get<BulkResponse>(url, { params: hp });
  }

  getAvailable(params: {
    sign: string;
    system: System;
    period: Period;
    lang?: string;
  }): Observable<{ entries?: Array<{ date: string; topics: string[] }>; windows?: Array<{ start: string; end: string; topics: string[] }> }> {
    const url = `${this.base}/horoscope/available`;
    let hp = new HttpParams()
      .set('sign', params.sign)
      .set('system', params.system)
      .set('period', params.period);
    if (params.lang) hp = hp.set('lang', params.lang);

    return this.http.get<{ entries?: any[]; windows?: any[] }>(url, { params: hp }).pipe(
      map((res) => ({
        entries: res.entries as Array<{ date: string; topics: string[] }> | undefined,
        windows: res.windows as Array<{ start: string; end: string; topics: string[] }> | undefined
      }))
    );
  }

  /** Daily/today/tomorrow table → UI card */
  getUiDailyTable(sign: string, system: System, period: DailyParam, lang = 'en', date?: string) {
    return this.getTable({ sign, system, period, lang, date }).pipe(
      map(row => ({
        summary: row?.today_horoscope ?? '',
        loveText: row?.love_text ?? '',
        lovePercent: (row as TableResponseDaily)?.love_percent ?? null,
        color: (row as TableResponseDaily)?.lucky_color ?? null,
        number: (row as TableResponseDaily)?.lucky_number ?? null,
        career: row?.career_text ?? '',
        job: (row as TableResponseDaily)?.job_text ?? '',
        business: (row as TableResponseDaily)?.business_text ?? '',
        money: row?.money_text ?? '',
        relationships: row?.relationships_text ?? '',
        numerology: row?.numerology_text ?? '',
        requested_date: (row as TableResponseDaily)?.requested_date,
        resolved_date: (row as TableResponseDaily)?.resolved_date
      }))
    );
  }

  /** Weekly/Monthly/Yearly table → UI card */
  getUiWindowedTable(sign: string, system: System, period: WindowedParam, lang = 'en') {
    return this.getTable({ sign, system, period, lang }).pipe(
      map(row => ({
        summary: row?.today_horoscope ?? '',
        loveText: row?.love_text ?? '',
        lovePercent: (row as TableResponseWindowed)?.love_percent ?? null,
        color: (row as TableResponseWindowed)?.lucky_color ?? null,
        number: (row as TableResponseWindowed)?.lucky_number ?? null,
        career: row?.career_text ?? '',
        job: (row as TableResponseWindowed)?.job_text ?? '',
        business: (row as TableResponseWindowed)?.business_text ?? '',
        money: row?.money_text ?? '',
        relationships: row?.relationships_text ?? '',
        numerology: row?.numerology_text ?? ''
      }))
    );
  }

  // ==========================================================================================
  // NEW: PUBLIC RAW ENDPOINT INTEGRATION  (/api/public/horoscope/raw)
  //      - parses payload_text (JSON string)
  //      - caches in localStorage (TTL)
  //      - converts to same UI card shape as above
  // ==========================================================================================

  /** Map UI period to normalized period key (e.g., 'today' → 'daily') */
  private normPublicPeriod(p: PublicPeriod): NormalizedPeriod {
    return (p === 'today' ? 'daily' : p) as NormalizedPeriod;
  }

  /** Build cache key for public-raw bundle */
  private cacheKeyRaw(period: PublicPeriod, system: System, lang: string) {
    const np = this.normPublicPeriod(period);
    return `pubraw:${np}:${system.toLowerCase()}:${(lang || 'en').toLowerCase()}`;
  }

  /**
   * Fetch /api/public/horoscope/raw, parse payload_text, and cache in localStorage.
   * Default TTL = 6h. Pass { force:true } to bypass cache.
   */
  getPublicRawBundle(params: {
    period: PublicPeriod;
    system: System;
    lang?: string;
    force?: boolean;
    ttlMs?: number;
  }): Observable<RawBundle> {
    const period = params.period;
    const lang   = params.lang ?? 'en';
    const ttl    = params.ttlMs ?? 6 * 60 * 60 * 1000; // 6h
    const cacheKey = this.cacheKeyRaw(period, params.system, lang);

    if (!params.force) {
      try {
        const cached = localStorage.getItem(cacheKey);
        if (cached) {
          const { ts, value } = JSON.parse(cached);
          if (Date.now() - ts < ttl && value?.signs) {
            return of(value as RawBundle);
          }
        }
      } catch {}
    }

    const url = `${this.base}/public/horoscope/raw`;
    let hp = new HttpParams()
      .set('period', period)              // server normalizes 'today' too
      .set('system', params.system)       // 'western' | 'vedic'
      .set('lang', lang);

    return this.http.get<PublicRawResponse>(url, { params: hp }).pipe(
      map(r => {
        if (!r?.ok) throw new Error('public-raw: not ok');
        const bundle = JSON.parse(r.payload_text) as RawBundle;
        try { localStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), value: bundle })); } catch {}
        return bundle;
      })
    );
  }

  /** Convert raw bundle → UI card (daily/today/tomorrow) */
  getUiDailyFromPublicRaw(
    sign: string,
    system: System,
    period: DailyParam = 'daily',
    lang = 'en',
    opts?: { force?: boolean; ttlMs?: number }
  ) {
    const norm = this.normPublicPeriod(period);
    return this.getPublicRawBundle({ period, system, lang, force: opts?.force, ttlMs: opts?.ttlMs }).pipe(
      map((b) => {
        const sKey = sign.toLowerCase();
        const cats = b?.signs?.[sKey]?.periods?.[norm]?.categories || {} as any;

        // handle common alias keys
        const general  = (cats.general ?? {}) as RawCategory;
        const love     = (cats.love ?? cats.relationships ?? {}) as RawCategory;
        const wealth   = (cats.wealth ?? cats.money ?? {}) as RawCategory;
        const family   = (cats.family ?? {}) as RawCategory;
        const career   = (cats.career ?? {}) as RawCategory;
        const health   = (cats.health ?? {}) as RawCategory;
        const wellness = (cats.wellness ?? {}) as RawCategory;
        const luck     = (cats.luck ?? {}) as RawCategory;

        return {
          summary: general.summary || '',
          loveText: love.summary || '',
          lovePercent: love.score_percent ?? null,
          color: general.lucky_color || love.lucky_color || wealth.lucky_color || null,
          number: general.lucky_number || love.lucky_number || wealth.lucky_number || null,
          career: career.summary || '',
          job: '',          // not present in raw
          business: '',     // not present in raw
          money: wealth.summary || '',
          relationships: family.summary || '',
          numerology: '',   // not present in raw
          health: health.summary || '',
          wellness: wellness.summary || '',
          luck: luck.summary || ''
        };
      })
    );
  }

  /** Convert raw bundle → UI card (weekly/monthly/yearly) */
  getUiWindowedFromPublicRaw(
    sign: string,
    system: System,
    period: WindowedParam,
    lang = 'en',
    opts?: { force?: boolean; ttlMs?: number }
  ) {
    const norm = this.normPublicPeriod(period);
    return this.getPublicRawBundle({ period, system, lang, force: opts?.force, ttlMs: opts?.ttlMs }).pipe(
      map((b) => {
        const sKey = sign.toLowerCase();
        const cats = b?.signs?.[sKey]?.periods?.[norm]?.categories || {} as any;

        const general  = (cats.general ?? {}) as RawCategory;
        const love     = (cats.love ?? cats.relationships ?? {}) as RawCategory;
        const wealth   = (cats.wealth ?? cats.money ?? {}) as RawCategory;
        const family   = (cats.family ?? {}) as RawCategory;
        const career   = (cats.career ?? {}) as RawCategory;
        const health   = (cats.health ?? {}) as RawCategory;
        const wellness = (cats.wellness ?? {}) as RawCategory;
        const luck     = (cats.luck ?? {}) as RawCategory;

        return {
          summary: general.summary || '',
          loveText: love.summary || '',
          lovePercent: love.score_percent ?? null,
          color: general.lucky_color || love.lucky_color || wealth.lucky_color || null,
          number: general.lucky_number || love.lucky_number || wealth.lucky_number || null,
          career: career.summary || '',
          job: '',
          business: '',
          money: wealth.summary || '',
          relationships: family.summary || '',
          numerology: '',
          health: health.summary || '',
          wellness: wellness.summary || '',
          luck: luck.summary || ''
        };
      })
    );
  }

  /**
   * Try your /read/table endpoints first (fast, pivoted). If empty/error, fall back to public-raw.
   * Keeps your existing UI code simple: call this method for any period.
   */
  getUiTableAuto(
    sign: string,
    system: System,
    period: Period | DailyParam | WindowedParam,
    lang = 'en',
    date?: string,
    opts?: { force?: boolean; ttlMs?: number }
  ) {
    const daily = isDailyLike(period);

    const first$ = daily
      ? this.getUiDailyTable(sign, system, period as DailyParam, lang, date)
      : this.getUiWindowedTable(sign, system, period as WindowedParam, lang);

    const fallback$ = daily
      ? this.getUiDailyFromPublicRaw(sign, system, period as DailyParam, lang, opts)
      : this.getUiWindowedFromPublicRaw(sign, system, period as WindowedParam, lang, opts);

    return first$.pipe(
      switchMap(card => {
        const looksEmpty = !card?.summary && !card?.loveText && !card?.career && !card?.money && !card?.relationships;
        return looksEmpty ? fallback$ : of(card);
      }),
      catchError(() => fallback$)
    );
  }
}
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { IonicModule } from '@ionic/angular';
import { CommonModule } from '@angular/common';