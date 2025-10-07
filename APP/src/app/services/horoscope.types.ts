export type Period = 'daily' | 'weekly' | 'monthly' | 'yearly';
export type Day = 'yesterday' | 'today' | 'tomorrow';
export type Provider = 'aztro' | 'horoscope-app' | 'ohmanda';

export interface BaseHoroscope {
  provider: Provider;
  period: Period;
  sign: string;
  text: string;
  current_date: string | null;
  date_range: string | null;
  cache?: 'miss' | 'fresh' | 'refreshed' | 'stale';
  note?: string | null;

  // Extras (mainly available when provider === 'aztro' for daily)
  mood?: string | null;
  color?: string | null;
  compatibility?: string | null;
  lucky_number?: string | null;
  lucky_time?: string | null;
}

export interface DailyOpts {
  day?: Day;               // default 'today'
  prefer?: string;         // e.g. 'aztro' or 'ohmanda,horoscope-app'
}

export interface GenericOpts {
  prefer?: string;
  // you could add other period-specific params later (e.g., weekNo, month)
}

export type AnyOpts = DailyOpts | GenericOpts;

// Helpful merge: take best non-empty values from b onto a
export function mergeBest(a: BaseHoroscope, b?: BaseHoroscope | null): BaseHoroscope {
  if (!b) return a;
  return {
    ...a,
    text: (a.text?.trim()) ? a.text : (b.text || a.text),
    current_date: a.current_date ?? b.current_date ?? null,
    date_range: a.date_range ?? b.date_range ?? null,
    mood: a.mood ?? b.mood ?? null,
    color: a.color ?? b.color ?? null,
    compatibility: a.compatibility ?? b.compatibility ?? null,
    lucky_number: a.lucky_number ?? b.lucky_number ?? null,
    lucky_time: a.lucky_time ?? b.lucky_time ?? null,
  };
}
