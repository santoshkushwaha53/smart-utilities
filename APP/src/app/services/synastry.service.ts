import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';

/* ===== Shared basic types ===== */
export type AspectKey = 'love'|'communication'|'trust'|'passion'|'values';
export type Elements = { fire:number; air:number; water:number; earth:number; };

export type BirthDetails = {
  date: string; time?: string; tz?: string; lat?: number; lon?: number;
};

/* ===== Extended API types (normalized for the app) ===== */
export type HeatType = 'conjunction'|'sextile'|'square'|'trine'|'opposition'|'none';
export type HeatCell = { type: HeatType; orb: number; note?: string };
export interface AspectHeatmap { rows: string[]; cols: string[]; cells: HeatCell[][]; }

export interface SunCompatFull {
  // core
  aspects: Record<AspectKey, number>;
  desc?: string;
  elements?: Elements;
  traits?: Array<{ label:string; you:number; partner:number }>;

  // extras (all optional; provided when API has them)
  elementalDetail?: any;
  aspectHeatmap?: AspectHeatmap;
  houses?: { selected: number[]; notes: Record<number, string> };
  loveLanguage?: { shared: string[]; yours: string[]; partner: string[] };
  ai?: { strengths: string[]; frictions: string[]; glow: string[] };
  transits?: { date: string; label: string; severity: number; note?: string }[];
  compatibility?: { breakdown?: any; commonGround?: any };
}

type ApiEnvelope<T> = { ok?: boolean; data?: T; error?: string };

/* Raw API payload is flexible; we normalize it below */
type SunCompatApiPayload = any;

const symbolToSlug: Record<string,string> = {
  '♈':'aries','♉':'taurus','♊':'gemini','♋':'cancer','♌':'leo','♍':'virgo',
  '♎':'libra','♏':'scorpio','♐':'sagittarius','♑':'capricorn','♒':'aquarius','♓':'pisces'
};
const toSlug = (s: string) => symbolToSlug[s] || s.toLowerCase();

/* Small helpers to keep code tidy */
const asArray = (x: any): string[] => {
  if (!x) return [];
  if (Array.isArray(x)) return x.map(String);
  if (typeof x === 'object') {
    const candidate = x.items ?? x.list ?? x.chips ?? x.values ?? x.tags ?? [];
    return Array.isArray(candidate) ? candidate.map(String) : [];
  }
  return [];
};
const normalizeLoveLang = (src: any) => ({
  shared:  asArray(src?.shared),
  yours:   asArray(src?.you ?? src?.yours),
  partner: asArray(src?.partner)
});
const normalizeHouses = (src: any): { selected:number[]; notes: Record<number,string> } => {
  const selected = Array.isArray(src?.selected) ? src.selected.map((n:any)=>Number(n)) : [];
  const notesObj = (src?.notes && typeof src.notes === 'object') ? src.notes : {};
  const notes: Record<number,string> =
    Object.fromEntries(Object.entries(notesObj).map(([k,v]) => [Number(k), String(v)]));
  return { selected, notes };
};

@Injectable({ providedIn: 'root' })
export class SynastryService {
  private http = inject(HttpClient);
  private base = (environment as any).apiBase?.replace(/\/+$/,'') || '';
  private prefix = ((environment as any).apiPrefix || '').replace(/\/+$/,''); // keep for other calls

  private cache = new Map<string, SunCompatFull>();

  /** Accepts '♌' or 'leo' and returns the FULL, normalized object for the UI */
  async getSunPair(yourSign: string, partnerSign: string): Promise<SunCompatFull> {
    const a = toSlug(yourSign);
    const b = toSlug(partnerSign);
    const cacheKey = [a,b].sort().join('-');
    if (this.cache.has(cacheKey)) return this.cache.get(cacheKey)!;

    const url = `${this.base}/v1/sun-compat/pair`;
    const params = new HttpParams().set('signA', a).set('signB', b);

    const raw = await firstValueFrom(
      this.http.get<ApiEnvelope<SunCompatApiPayload>|SunCompatApiPayload>(url, { params })
    );
    const payload: SunCompatApiPayload =
      (raw as ApiEnvelope<SunCompatApiPayload>)?.data ?? (raw as SunCompatApiPayload);

    if (!payload?.aspects) {
      throw new Error((raw as any)?.error || 'Sun compatibility not available');
    }

    // ----- Normalize to app-friendly shape -----
    const out: SunCompatFull = {
      aspects: payload.aspects,
      desc: payload.desc,
      elements: payload.elements,
      traits: payload.traits,

      elementalDetail: payload.elementalDetail,
      aspectHeatmap: payload.aspectHeatmap,
      houses: payload.houses ? normalizeHouses(payload.houses) : { selected: [], notes: {} },
      loveLanguage: payload.loveLanguage ? normalizeLoveLang(payload.loveLanguage) : undefined,
      ai: payload.ai,
      transits: Array.isArray(payload.transits) ? payload.transits : undefined,
      compatibility: payload.compatibility
    };

    this.cache.set(cacheKey, out);
    return out;
  }

  async getSynastry(A: BirthDetails, B: BirthDetails): Promise<any | null> {
    const path = (environment as any).apiSynastryPath || '/v1/synastry';
    const url  = `${this.base}${this.prefix}${path}`;
    try {
      const resp = await firstValueFrom(this.http.post<ApiEnvelope<any>>(url, { a: A, b: B }));
      return resp?.ok ? (resp.data ?? null) : null;
    } catch { return null; }
  }
}
