// src/app/services/vedic-birthchart.service.ts
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map, catchError, switchMap, of, from, throwError, Observable } from 'rxjs';
import { environment } from 'src/environments/environment';

import { LocalDbService } from '../db/db.service';
import { VedicApiResponse, VedicInterpretationJson, VedicRawDb } from '../models/vedic-chart.model';

// ✅ EXPORT THIS (so your page can import it)
export type VedicDataSource = 'cache' | 'api' | '';

export interface VedicViewModel {
  raw: VedicRawDb;
  interpretation: VedicInterpretationJson | any | null;
  source?: VedicDataSource;
}

@Injectable({ providedIn: 'root' })
export class VedicBirthchartService {
  private http = inject(HttpClient);
  private db = inject(LocalDbService);
  private baseUrl = environment.apiBase; // e.g. http://localhost:4000

  /**
   * Cache-first:
   * 1) read cache (LocalDbService already checks expiresAt)
   * 2) if missing/forceRefresh -> call api
   * 3) save cache
   */
  getOrGenerateVedic(
    email: string,
    country = 'IN',
    lang = 'en',
    opts?: { forceRefresh?: boolean; ttlMs?: number }
  ): Observable<VedicViewModel> {
    const forceRefresh = !!opts?.forceRefresh;
    const ttlMs = opts?.ttlMs;

    return from(this.db.getVedicChartCache(email, country, lang)).pipe(
      switchMap((cached) => {
        // ✅ cache hit (already expiry-checked in LocalDbService)
        if (!forceRefresh && cached?.raw?.rasi_planet_raw) {
          const vm: VedicViewModel = {
            raw: cached.raw as VedicRawDb,
            interpretation: cached.interpretation ?? null,
            source: 'cache',
          };
          return of(vm);
        }

        // ✅ cache miss -> API
        const url = `${this.baseUrl}/birthchart/get-or-generate`;
        const body = { email, country, system: 'vedic', lang };

        return this.http.post<VedicApiResponse>(url, body).pipe(
          map((res) => {
            const raw: VedicRawDb | null =
              (res as any)?.db?.raw ??
              (res as any)?.generatorResponse?.db?.raw ??
              null;

            if (!raw) throw new Error('Missing db.raw in response');
            if (!(raw as any)?.rasi_planet_raw) throw new Error('Missing db.raw.rasi_planet_raw in response');

            let interp: any =
              (res as any)?.db?.interpretation?.responseJson?.answerJson ??
              (res as any)?.generatorResponse?.interpretationResponse?.responseJson?.answerJson ??
              null;

            if (!interp) {
              const s =
                (res as any)?.generatorResponse?.interpretationResponse?.interpretation ??
                (res as any)?.generatorResponse?.db?.interpretation ??
                (res as any)?.db?.interpretation ??
                null;

              interp =
                safeJsonParse(s) ??
                safeJsonParse((s as any)?.responseJson?.answerJson) ??
                safeJsonParse((s as any)?.response_json) ??
                null;
            }

            const vm: VedicViewModel = {
              raw,
              interpretation: interp ?? null,
              source: 'api',
            };
            return vm;
          }),

          // ✅ save cache then return
          switchMap((vm) =>
            from(
              this.db.saveVedicChartCache(
                email,
                country,
                lang,
                { raw: vm.raw, interpretation: vm.interpretation },
                ttlMs
              )
            ).pipe(map(() => vm))
          ),

          // ✅ fallback to cache if API fails
          catchError((err) =>
            from(this.db.getVedicChartCache(email, country, lang)).pipe(
              switchMap((cached2) => {
                if (cached2?.raw?.rasi_planet_raw) {
                  const vm2: VedicViewModel = {
                    raw: cached2.raw as VedicRawDb,
                    interpretation: cached2.interpretation ?? null,
                    source: 'cache',
                  };
                  return of(vm2);
                }
                return throwError(() => err);
              })
            )
          )
        );
      })
    );
  }
}

function safeJsonParse(input: any): any | null {
  if (!input) return null;
  if (typeof input === 'object') return input;
  if (typeof input !== 'string') return null;
  try {
    return JSON.parse(input);
  } catch {
    try {
      return JSON.parse(input.trim());
    } catch {
      return null;
    }
  }
}
