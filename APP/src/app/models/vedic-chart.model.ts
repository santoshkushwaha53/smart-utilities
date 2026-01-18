export type GrahaKey =
  | 'Sun' | 'Moon' | 'Mars' | 'Mercury' | 'Jupiter' | 'Venus' | 'Saturn'
  | 'Rahu' | 'Ketu' | 'Ascendant'
  | 'Uranus' | 'Neptune' | 'Pluto';

export interface VedicPlanetRaw {
  house_number: number;
  zodiac_sign_name: string;
  localized_name: string;
  isRetro: 'true' | 'false';
  fullDegree: number;
  normDegree: number;
  nakshatra_name?: string;
  nakshatra_pada?: number;
}

export interface VedicRawDb {
  vedic_raw_id: string;
  user_id: string;
  system: 'vedic';
  ayanamsha: string;
  iso_input: string;
  latitude: string;
  longitude: string;
  timezone_offset: string;
  lang: string;

  coord_str?: string;

  rasi_planet_raw: Record<string, VedicPlanetRaw>;
  extended_planet_raw?: Record<string, VedicPlanetRaw>;
}

export interface VedicInterpretationJson {
  meta?: any;
  summary?: { headline?: string; bullets?: string[] };
  lagna_personality?: { lagna?: string; traits?: string[]; work_style?: string[] };
  planetary_influences?: Array<{
    graha: string; rasi: string; bhava: number; status: string;
    key_effects?: string[]; career?: string[]; wellness?: string[];
    why?: string; confidence?: string;
  }>;
  timelines?: {
    next_30_days?: any[];
    next_3_months?: any[];
    next_12_months?: any[];
  };
  guidance?: any;
  disclaimer?: string;
}

export interface VedicApiResponse {
  ok: boolean;
  generatorResponse?: any;
  db?: {
    raw?: VedicRawDb;
    interpretation?: {
      responseJson?: { answerJson?: VedicInterpretationJson };
      html?: string;
      createdAt?: string;
    };
  };
}
