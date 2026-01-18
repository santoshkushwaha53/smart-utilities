// src/app/services/db-service.ts
import { Injectable } from '@angular/core';
import { Preferences } from '@capacitor/preferences';

export interface ProfileRow {
  id: string; // primary key (email in lowercase)
  firstName: string;
  lastName?: string;
  email: string;
  gender: 'male' | 'female' | 'non-binary';
  relationship?: 'single' | 'married' | 'engaged' | 'soulmate' | 'difficult';
  birth: { year: number; month: number; day: number };
  birthTimeKnown?: boolean;
  birthTime?: string;
  countryCode?: string;
  city?: string;
  zodiac?: string;
  createdAt: number;
  updatedAt: number;
  longitude?: number | null;
  latitude?: number | null;
  timezone?: number | null; // ex: 5.5
  system?: 'western' | 'vedic' | null;
}
export interface PointsHistoryRow {
  id: string;               // uuid (request or server id); client-side if missing
  opening: number;
  spend: number;
  closing: number;
  reason: string;
  location?: string | null;
  question?: string | null;
  clientTs?: string | null; // ISO
  serverTs?: string | null; // ISO (fill from API)
}
const POINTS_TABLE_PREFIX = 'db_points_history_v1:'; // per user ring buffer
const POINTS_MAX = 100;
// ✅ NEW: Vedic Chart Cache (Preferences)
// --------------------------------------

export interface VedicChartCacheRow {
  id: string; // primary key: e.g. "vedic:email:IN:en"
  email: string;
  country: string;
  lang: string;
  system: 'vedic';
  raw: any;                 // VedicRawDb (kept as any to avoid circular deps)
  interpretation: any | null; // VedicInterpretationJson
  fetchedAt: number;        // Date.now()
  expiresAt: number;        // fetchedAt + TTL
}

type VedicChartTable = Record<string, VedicChartCacheRow>;

const VEDIC_CHART_TABLE_KEY = 'db_vedic_chart_cache_v1';
const VEDIC_CHART_DEFAULT_TTL_MS = 1000 * 60 * 60 * 24 * 7; // ✅ 7 days (change as you like)

/** Why: app needs a quick JSON snapshot for subscription UI/offline. */
export interface SubscriptionSummary {
  hasActiveSubscription: boolean;
  planType: string | null;
  isFree: boolean | null;
  startAt: string | null;
  endAt: string | null;
  daysRemaining: number | null;
  points: number;                    // granted points for the plan
  pointsBalance: number;             // running balance
  remainingPointsToExpire: number | null; // currently null unless you add expiry logic
  grantedBy: string | null;
  fetchedAt: string;                 // client timestamp when cached
}

type Table = Record<string, ProfileRow>;
type SubTable = Record<string, SubscriptionSummary>;

const TABLE_KEY = 'db_profiles_v1';
const SUB_TABLE_KEY = 'db_subscriptions_v1';

@Injectable({ providedIn: 'root' })
export class LocalDbService {
  /* -------- profiles (existing) -------- */
  private async read(): Promise<Table> {
    const { value } = await Preferences.get({ key: TABLE_KEY });
    return value ? JSON.parse(value) as Table : {};
  }
  private async write(table: Table) {
    await Preferences.set({ key: TABLE_KEY, value: JSON.stringify(table) });
  }

  /** Upsert by id (email). */
  async upsert(row: Omit<ProfileRow, 'createdAt'|'updatedAt'>): Promise<ProfileRow> {
    const table = await this.read();
    const prev = table[row.id];
    const now = Date.now();
    const saved: ProfileRow = {
      ...prev,
      ...row,
      createdAt: prev?.createdAt ?? now,
      updatedAt: now,
    };
    table[row.id] = saved;
    await this.write(table);
    return saved;
  }

  async get(id: string): Promise<ProfileRow | null> {
    const table = await this.read();
    return table[id] ?? null;
  }

  isComplete(p: ProfileRow | null): boolean {
    if (!p) return false;
    return !!(p.firstName && p.email && p.birth?.year && p.birth?.month && p.birth?.day);
  }

  /* -------- subscriptions (NEW) -------- */
  // Why: separate key avoids breaking existing profile storage.
  private async subRead(): Promise<SubTable> {
    const { value } = await Preferences.get({ key: SUB_TABLE_KEY });
    return value ? JSON.parse(value) as SubTable : {};
  }
  private async subWrite(table: SubTable) {
    await Preferences.set({ key: SUB_TABLE_KEY, value: JSON.stringify(table) });
  }

  /** Save/overwrite the subscription summary for a user. */
  async saveSubscription(userId: string, summary: SubscriptionSummary): Promise<void> {
    if (!userId) return;
    const table = await this.subRead();
    table[userId] = summary;
    await this.subWrite(table);
  }

  /** Read the cached subscription summary for a user. */
  async getSubscription(userId: string): Promise<SubscriptionSummary | null> {
    if (!userId) return null;
    const table = await this.subRead();
    return table[userId] ?? null;
  }

  /** Optional: remove cached subscription for a user (e.g., logout). */
  async clearSubscription(userId: string): Promise<void> {
    if (!userId) return;
    const table = await this.subRead();
    if (table[userId]) {
      delete table[userId];
      await this.subWrite(table);
    }
  }
  private async readPoints(userId: string): Promise<PointsHistoryRow[]> {
    const { value } = await Preferences.get({ key: POINTS_TABLE_PREFIX + userId });
    return value ? JSON.parse(value) as PointsHistoryRow[] : [];
  }
  private async writePoints(userId: string, rows: PointsHistoryRow[]) {
    await Preferences.set({ key: POINTS_TABLE_PREFIX + userId, value: JSON.stringify(rows.slice(0, POINTS_MAX)) });
  }

async addPointsHistory(userId: string, row: PointsHistoryRow) {
  const list = await this.readPoints(userId);
  const without = row.id ? list.filter(r => r.id !== row.id) : list;
  const next = [row, ...without].slice(0, POINTS_MAX);
  await this.writePoints(userId, next);
}

async getPointsHistory(userId: string): Promise<PointsHistoryRow[]> {
  const rows = await this.readPoints(userId);
  return rows.sort(
    (a, b) =>
      Date.parse(b.serverTs || b.clientTs || '0') -
      Date.parse(a.serverTs || a.clientTs || '0')
  );
}

  async clearPointsHistory(userId: string) {
    await Preferences.remove({ key: POINTS_TABLE_PREFIX + userId });
  }
 // nice-to-have: replace all on sync
async replacePointsHistory(userId: string, rows: PointsHistoryRow[]) {
  const sorted = (rows ?? []).sort(
    (a, b) =>
      Date.parse(b.serverTs || b.clientTs || '0') -
      Date.parse(a.serverTs || a.clientTs || '0')
  );
  await this.writePoints(userId, sorted.slice(0, POINTS_MAX));
}
/**
   * Clear all saved profile + subscription + points for a single user.
   * Call this on logout when you know the user id or email.
   */
  async clearUserData(userId: string): Promise<void> {
    if (!userId) return;

    // 1) Remove profile row from db_profiles_v1
    const profileTable = await this.read();
    if (profileTable[userId]) {
      delete profileTable[userId];
      await this.write(profileTable);
    }

    // 2) Remove subscription summary from db_subscriptions_v1
    const subTable = await this.subRead();
    if (subTable[userId]) {
      delete subTable[userId];
      await this.subWrite(subTable);
    }

    // 3) Remove points history for this user
    await this.clearPointsHistory(userId);
  }

  /**
   * (Optional) Hard reset: clear *all* app tables from Preferences.
   * Only use if you are sure you don't store other things in Preferences.
   */
  async clearAll(): Promise<void> {
    await Preferences.remove({ key: TABLE_KEY });
    await Preferences.remove({ key: SUB_TABLE_KEY });

    // Remove all points keys (db_points_history_v1:*)
    const { keys } = await Preferences.keys();
    const toDelete = keys.filter(k => k.startsWith(POINTS_TABLE_PREFIX));
    for (const key of toDelete) {
      await Preferences.remove({ key });
    }
  }
  /* =========================
     VEDIC CHART CACHE (NEW)
     ========================= */

  private vedicKey(email: string, country: string, lang: string) {
    const e = String(email || '').trim().toLowerCase();
    const c = String(country || 'IN').trim().toUpperCase();
    const l = String(lang || 'en').trim().toLowerCase();
    return `vedic:${e}:${c}:${l}`;
  }

  private async vedicRead(): Promise<VedicChartTable> {
    const { value } = await Preferences.get({ key: VEDIC_CHART_TABLE_KEY });
    return value ? (JSON.parse(value) as VedicChartTable) : {};
  }

  private async vedicWrite(table: VedicChartTable) {
    await Preferences.set({ key: VEDIC_CHART_TABLE_KEY, value: JSON.stringify(table) });
  }

  async getVedicChartCache(email: string, country = 'IN', lang = 'en'): Promise<VedicChartCacheRow | null> {
    const table = await this.vedicRead();
    const key = this.vedicKey(email, country, lang);
    const row = table[key] ?? null;

    if (!row) return null;

    // ✅ expire check
    const now = Date.now();
    if (row.expiresAt && now > row.expiresAt) return null;

    return row;
  }

  async saveVedicChartCache(
    email: string,
    country: string,
    lang: string,
    payload: { raw: any; interpretation: any | null },
    ttlMs = VEDIC_CHART_DEFAULT_TTL_MS
  ): Promise<void> {
    const table = await this.vedicRead();
    const key = this.vedicKey(email, country, lang);
    const now = Date.now();

    table[key] = {
      id: key,
      email: String(email || '').trim().toLowerCase(),
      country: String(country || 'IN').trim().toUpperCase(),
      lang: String(lang || 'en').trim().toLowerCase(),
      system: 'vedic',
      raw: payload.raw,
      interpretation: payload.interpretation ?? null,
      fetchedAt: now,
      expiresAt: now + Math.max(60_000, ttlMs), // ✅ minimum 1 min
    };

    await this.vedicWrite(table);
  }

  async clearVedicChartCache(email: string, country = 'IN', lang = 'en'): Promise<void> {
    const table = await this.vedicRead();
    const key = this.vedicKey(email, country, lang);
    if (table[key]) {
      delete table[key];
      await this.vedicWrite(table);
    }
  }

  async clearAllVedicChartCache(): Promise<void> {
    await Preferences.remove({ key: VEDIC_CHART_TABLE_KEY });
  }
}
