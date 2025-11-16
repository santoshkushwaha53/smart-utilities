// src/app/services/auspicious-time.service.ts
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';

export type Coords = { lat: number; lon: number; elev?: number };

export interface AuspiciousWindow {
  start: string;              // ISO
  end: string;                // ISO
  score: number;              // 0..100
  kind: string;               // e.g., "Wealth • Meetings", "Travel", "Learning"
  planets: string[];          // e.g., ["Moon","Jupiter","Venus"]
  reason?: string;            // human-readable explanation
}

export interface AuspiciousDayResult {
  dateISO: string;
  hourlyScores: number[];     // 24 items
  windows: AuspiciousWindow[];
  peak?: AuspiciousWindow;
  tags: string[];             // quick-purpose tags
}

export interface DayRequest {
  zodiacSign: string;
  birthDateTimeISO?: string;
  coords?: Coords;
  userId?: string;
  dayOffset?: number;         // 0 today, 1 tomorrow
}

@Injectable({ providedIn: 'root' })
export class AuspiciousTimeService {
  constructor(private http: HttpClient) {}

  // === SAME PATTERN AS PromotionService =====================================
  // ensure exactly one "/api", and no trailing slashes elsewhere
  private readonly apiRoot = (() => {
    const root = (environment.apiBase || '').replace(/\/+$/, '');
    return root.endsWith('/api') ? root : `${root}/api`;
  })();

  private readonly base = `${this.apiRoot}/astro`; // -> http(s)://.../api/astro
  // ==========================================================================

  async getAuspiciousDay(req: DayRequest): Promise<AuspiciousDayResult> {
    // Build query params (match backend names)
    let params = new HttpParams()
      .set('sign', req.zodiacSign)
      .set('dayOffset', String(req.dayOffset ?? 0));

    if (req.userId) params = params.set('userId', req.userId); // backend expects userId
    if (req.coords?.lat != null) params = params.set('lat', String(req.coords.lat));
    if (req.coords?.lon != null) params = params.set('lon', String(req.coords.lon));
    if (req.birthDateTimeISO) params = params.set('dob', req.birthDateTimeISO);

    const url = `${this.base}/auspicious`; // GET /api/astro/auspicious

    try {
      const data = await firstValueFrom(
        this.http.get<AuspiciousDayResult>(url, { params })
      );
      if (data?.hourlyScores?.length === 24) return data;
      return this.mockResult(req); // shape guard
    } catch {
      // If dev server returns HTML (index.html), this will throw → fallback to mock
      return this.mockResult(req);
    }
  }

  // ---------- Realistic mock with morning/evening peaks + planets/kinds ----------
  private mockResult(req: DayRequest): AuspiciousDayResult {
    const dayOffset = req.dayOffset ?? 0;
    const baseDate = new Date();
    baseDate.setDate(baseDate.getDate() + dayOffset);
    baseDate.setHours(0,0,0,0);

    const seed = this.hash(`${req.zodiacSign}|${req.birthDateTimeISO ?? ''}|${dayOffset}`);
    const rnd = (n: number) => this.rand01(seed + n);

    // Hourly curve
    const scores: number[] = [];
    for (let h = 0; h < 24; h++) {
      const morning  = 62 * Math.exp(-Math.pow((h - 9)/3.1, 2));
      const evening  = 74 * Math.exp(-Math.pow((h - 19)/3.0, 2));
      const dip      = -8 * Math.exp(-Math.pow((h - 3)/2.2, 2));
      const wobble   = (rnd(h) - 0.5) * 12;
      const val = Math.max(0, Math.min(100, 24 + morning + evening + dip + wobble));
      scores.push(val);
    }

    // Windows ≥ 60
    const windows = this.extractWindows(baseDate, scores, 60).map((w, i) => {
      const kind = this.pickKind(rnd(100 + i));
      const planets = this.pickPlanets(rnd(200 + i));
      return {
        ...w,
        kind,
        planets,
        reason: this.makeReason(kind, planets)
      };
    });

    // Peak
    const pIdx = scores.reduce((bi, v, i) => v > scores[bi] ? i : bi, 0);
    const peak = {
      start: this.iso(baseDate, pIdx, 0),
      end:   this.iso(baseDate, pIdx, 59),
      score: Math.round(scores[pIdx]),
      kind: this.pickKind(rnd(777)),
      planets: this.pickPlanets(rnd(888)),
      reason: 'Strong benefic support with minimal affliction during this hour.'
    };

    const tagPool = ['Wealth', 'Meetings', 'Learning', 'Health', 'Travel', 'Romance', 'Contracts', 'Launch'];
    const tags = tagPool.sort(() => rnd(999) - 0.5).slice(0, 3);

    return { dateISO: baseDate.toISOString(), hourlyScores: scores, windows, peak, tags };
  }

  private extractWindows(base: Date, hourly: number[], thr: number): Array<{start:string; end:string; score:number}> {
    const out: Array<{start:string; end:string; score:number}> = [];
    let runStart: number | null = null;
    for (let h = 0; h <= 24; h++) {
      const s = hourly[h] ?? -1;
      if (s >= thr && runStart === null) runStart = h;
      if ((s < thr || h === 24) && runStart !== null) {
        const endH = h - 1;
        const maxScore = Math.max(...hourly.slice(runStart, endH + 1));
        out.push({ start: this.iso(base, runStart, 0), end: this.iso(base, endH, 59), score: Math.round(maxScore) });
        runStart = null;
      }
    }
    return out;
  }

  private iso(base: Date, hour: number, minute: number) { const d = new Date(base); d.setHours(hour, minute, 0, 0); return d.toISOString(); }

  private hash(s: string) { let h = 2166136261 >>> 0; for (let i=0;i<s.length;i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619);} return h>>>0; }
  private rand01(seed: number) { let x = seed || 123456789; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return ((x>>>0) % 1000) / 1000; }

  private pickKind(r: number) {
    const kinds = ['Wealth • Meetings','Travel','Learning','Health • Wellness','Romance','Contracts • Deals','Creative Work'];
    return kinds[Math.floor(r * kinds.length) % kinds.length];
  }
  private pickPlanets(r: number) {
    const all = ['Sun','Moon','Mars','Mercury','Jupiter','Venus','Saturn','Rahu','Ketu'];
    const count = 2 + Math.floor(r * 3) % 3; // 2-4
    const shuffled = all.slice().sort(() => (r - 0.5));
    return shuffled.slice(0, count);
  }
  private makeReason(kind: string, planets: string[]) {
    return `${kind} favored by ${planets.join(', ')} influences and supportive transit aspects.`;
  }
}
