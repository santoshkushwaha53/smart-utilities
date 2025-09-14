import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { catchError, map, of, switchMap } from 'rxjs';
import { environment } from '../../environments/environment';
import { AnyOpts, BaseHoroscope, Day, Period, Provider, mergeBest } from './horoscope.types';

@Injectable({ providedIn: 'root' })
export class HoroscopeService {
  private base = environment.apiBase;
  // cache UI knowledge of which periods the backend actually supports
  private supported = new Set<Period>();        // confirmed
  private unsupported = new Set<Period>();      // 404/501 seen

  constructor(private http: HttpClient) {
    // assume enabled until proven otherwise
    environment.availablePeriods.forEach(p => this.supported.add(p as Period));
  }

  /** Public: always returns best-possible data for the selected period. */
  getBestHoroscope(period: Period, sign: string, opts: AnyOpts = {}) {
    // 1) try main call
    return this.fetch(period, sign, opts).pipe(
      switchMap(main => {
        // If period is DAILY, try enrichment when extras are missing
        if (period === 'daily') {
          const d = (opts as any);
          const missingExtras = !main.mood && !main.color && !main.lucky_number && !main.lucky_time && !main.compatibility;

          // If text missing/blank, try ohmanda for text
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

        // Non-daily periods: if text empty, try alternate provider order once.
        if (!main.text || !main.text.trim()) {
          const preferFallback = 'ohmanda,horoscope-app,aztro';
          return this.fetch(period, sign, { ...opts, prefer: preferFallback }).pipe(
            catchError(() => of(main)) // keep main if fallback fails
          );
        }
        return of(main);
      }),
      catchError(() => of(this.minimalFallback(period, sign)))
    );
  }

  /** Returns a simple object if everything fails (won't break your UI). */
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

  /** Low-level fetch for any period. 404/501 mark the period unsupported. */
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
      map(h => ({ ...h, period })), // ensure period is set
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

  /** UI helper: only show tabs the API supports (auto-learns at runtime). */
  isPeriodAvailable(p: Period) {
    return this.supported.has(p) && !this.unsupported.has(p);
  }

  /** Optional: expose which periods are visible in UI right now. */
  visiblePeriods(): Period[] {
    return (environment.availablePeriods as unknown as Period[]).filter(p => this.isPeriodAvailable(p));
  }
}
