// src/app/models/horoscope-public.ts
export type PublicPeriod = 'yesterday' | 'today' | 'tomorrow' | 'weekly' | 'monthly' | 'yearly';

export interface PublicRawWrapper {
  ok: boolean;
  meta: {
    period: PublicPeriod | string;   // server-declared period
    lang: string;
    system: string;
    source_id: string;
    updated_at: string;              // server-side last update
    content_type: string;
    // optional server fields (use if present)
    period_date?: string;            // YYYY-MM-DD
    period_start?: string;           // YYYY-MM-DD
    period_end?: string;             // YYYY-MM-DD
  };
  payload_text: string;              // full JSON as string (we store this AS-IS)
}

export interface CachedEnvelope {
  // cache key parts
  system: string;
  lang: string;
  period: PublicPeriod;
  scope: string;                     // e.g. '2025-09-28', '2025-09', '2025', or week-start date

  // full server wrapper (lossless)
  raw: PublicRawWrapper;

  // parsed convenience copy (no data dropped)
  payload_json: any;

  // sync & housekeeping
  sync_version: string;              // fingerprint (or ETag if you add one later)
  last_synced_at: string;            // when device saved it
  created_at: string;                // first time we saved this key
  updated_at: string;                // last time we updated this key
  ttl_ms: number;                    // freshness by period
}
// src/app/models/astro-api.types.ts

/* ──────────────── Top-level server wrapper ──────────────── */
export interface AstroApiResponse {
  ok: boolean;
  meta: {
    period: 'yesterday' | 'today' | 'tomorrow' | 'weekly' | 'monthly' | 'yearly';
    lang: 'en' | string;
    system: 'western' | 'vedic' | string;
    source_id: string;
    updated_at: string;        // ISO timestamp
    content_type: 'application/json' | string;
  };
  /** NOTE: JSON string of the payload below */
  payload_text: string;
}

/* ──────────────── Parsed payload (inside payload_text) ──────────────── */
export interface AstroPayload {
  system: 'western' | 'vedic' | string;
  lang: 'en' | string;
  periods: string[];  // e.g. ["daily"]

  planet_status: PlanetStatus[];
  planet_movements: {
    since_yesterday: MovementItem[];
    into_tomorrow:   MovementItem[];
  };

  /** signs keyed by lowercase sign name: "aries" | "taurus" | ... */
  signs: Record<LowerSign, SignBlock>;
}

/* Primary objects */
export interface PlanetStatus {
  body: string;                 // "Sun","Moon","Ascendant","MC", etc.
  sign: ZodiacSign;             // "Libra", "Sagittarius", ...
  degree: number;               // 0..29.999...
  retrograde: boolean;
  note: string;
}

export interface MovementItem {
  body: string;
  delta_deg: number;            // +/- deg since ref point
  sign_change: boolean;
  to_sign: ZodiacSign;
  retro_flip: boolean;          // retro ↔ direct change flag
}

/* Signs block */
export interface SignBlock {
  movements: {
    since_yesterday: MovementItem[];
    into_tomorrow:   MovementItem[];
  };
  periods: {
    daily?: {
      categories: Partial<Record<CategoryName, CategoryBlock>>;
    };
    // (If you add weekly/monthly/yearly later, extend here)
  };
}

/* Category types found under signs[sign].periods.daily.categories */
export type CategoryName =
  | 'general' | 'love' | 'family' | 'career'
  | 'wealth'  | 'health' | 'wellness' | 'luck';

export interface CategoryBlock {
  score_percent: number;        // 0..100
  summary: string;

  // present in your sample for each category
  tips: string[];
  do: string[];
  dont: string[];

  // lucky metadata often repeated per category
  lucky_color?: string;
  lucky_number?: number | string;
}

/* Helpers */
export type ZodiacSign =
  | 'Aries' | 'Taurus' | 'Gemini' | 'Cancer' | 'Leo' | 'Virgo'
  | 'Libra' | 'Scorpio' | 'Sagittarius' | 'Capricorn' | 'Aquarius' | 'Pisces';

export type LowerSign =
  | 'aries' | 'taurus' | 'gemini' | 'cancer' | 'leo' | 'virgo'
  | 'libra' | 'scorpio' | 'sagittarius' | 'capricorn' | 'aquarius' | 'pisces';

/* ──────────────── Convenience helpers ──────────────── */

/** Safe parse for response.payload_text → AstroPayload */
export function parseAstroPayload(resp: AstroApiResponse): AstroPayload {
  const raw = resp?.payload_text ?? '{}';
  return JSON.parse(raw) as AstroPayload;
}

/** Example: get the daily categories for a sign (e.g. 'leo') */
export function getDailyCategories(p: AstroPayload, signLower: LowerSign) {
  return p.signs?.[signLower]?.periods?.daily?.categories ?? {};
}

