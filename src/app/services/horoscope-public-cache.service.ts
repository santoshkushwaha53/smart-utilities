// src/app/services/horoscope-public-cache.service.ts

import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { Storage } from '@ionic/storage-angular';
import { CachedEnvelope, PublicPeriod, PublicRawWrapper } from '../models/astro';
import { StorageInitService } from './storage-init.service';

/**
 * STORAGE NAMESPACE
 * Every key we write into Ionic Storage begins with this prefix.
 * Actual key shape: `${NS}${system}:${lang}:${period}:${scope}`
 * Example: "horoscope:public:western:en:today:2025-09-28"
 */
const NS = 'horoscope:public:';   // storage namespace

/**
 * MAX ITEMS
 * Simple guard so cached items can’t grow forever.
 * If we exceed this number, the oldest entries are evicted.
 */
const MAX_ITEMS = 800;            // prevent unbounded growth

@Injectable({ providedIn: 'root' })
export class HoroscopePublicCacheService {
  /**
   * READY PROMISE
   * Ionic Storage requires a one-time `create()` before get/set/keys.
   * We await this where needed to ensure the local store is ready.
   * NOTE: This promise only initializes the storage instance; the actual
   * driver (IndexedDB/LocalStorage/Memory) is determined by your app init.
   */
  private ready = this.storage.create();

  constructor(
    private http: HttpClient,
    private storage: Storage,
    private storageInit: StorageInitService
  ) {}

  // ---------- PUBLIC: bulk sync for all default periods ----------
  /**
   * syncAllDefaults
   * PURPOSE: Fetch from API and SAVE LOCALLY for all default periods:
   * ['yesterday','today','tomorrow','weekly','monthly','yearly'].
   *
   * WHAT HAPPENS:
   * 1) For each period we call `syncOne` (which calls the API once).
   * 2) Each response is saved to local storage with a scoped key.
   * 3) We return all envelopes so the caller can use them immediately.
   */
  async syncAllDefaults(apiBase: string, system: string, lang: string): Promise<CachedEnvelope[]> {
    const periods: PublicPeriod[] = ['yesterday', 'today', 'tomorrow', 'weekly', 'monthly', 'yearly'];
    const out: CachedEnvelope[] = [];
    for (const p of periods) {
      const env = await this.syncOne(apiBase, { system, lang, period: p });
      out.push(env);
    }
    return out;
  }

  /**
   * ensureReady
   * Ensures a driver exists (IndexedDB, LocalStorage, or memory fallback)
   * before any storage operation. This is a no-op if already initialized.
   * NOTE: Call this before using storage in public methods if needed.
   */
  private async ensureReady() {
    await this.storageInit.init(); // guarantees a driver exists
  }

  // ---------- PUBLIC: sync one period and save the full payload ----------
  /**
   * syncOne
   * PURPOSE: Fetch **one** period from the server and WRITE the full
   * payload into local storage so the app can use it offline later.
   *
   * WHERE THE API IS CALLED:
   * - The HTTP GET happens right here:
   *     this.http.get<PublicRawWrapper>(`${apiBase}/api/public/horoscope/raw`, { params })
   *
   * WHAT IS SAVED LOCALLY:
   * - We construct a `CachedEnvelope` with:
   *   - `raw`      → full server wrapper (headers/meta/payload_text)
   *   - `payload_json` → parsed JSON from `payload_text` (entire content)
   *   - `sync_version`, `last_synced_at`, `created_at`, `updated_at`, `ttl_ms`
   * - The local key is `${NS}${system}:${lang}:${period}:${scope}`
   *   (e.g. "horoscope:public:western:en:today:2025-09-28")
   */
  async syncOne(
    apiBase: string,
    opts: { system: string; lang: string; period: PublicPeriod; extraParams?: Record<string, string | number | boolean> }
  ): Promise<CachedEnvelope> {
    await this.ready;             // ensure the storage instance is created
    // await this.ensureReady();   // (optional) ensures a driver exists

    // Build query params for the API call (system/lang/period + optional extras)
    let params = new HttpParams().set('system', opts.system).set('lang', opts.lang).set('period', opts.period);
    if (opts.extraParams) {
      for (const [k, v] of Object.entries(opts.extraParams)) params = params.set(k, String(v));
    }

    // ------------------------------
    // 🔵 API CALL HAPPENS RIGHT HERE
    // ------------------------------
    const url = `${apiBase}/api/public/horoscope/raw`;

    // `firstValueFrom` converts the Observable to a Promise and keeps the type defined
    const wrapper = await firstValueFrom(
      this.http.get<PublicRawWrapper>(url, { params })
    );

    // Basic shape validation for safety
    if (!wrapper || !wrapper.ok || !wrapper.payload_text || !wrapper.meta) {
      throw new Error('Unexpected response shape from /api/public/horoscope/raw');
    }

    // Fully parse the JSON payload string into an object we can use/store
    const payload_json = JSON.parse(wrapper.payload_text);

    // Compute a scope that identifies the date or range (e.g., YYYY-MM-DD, YYYY-MM, or YYYY)
    const scope = this.computeScope(wrapper.meta, opts.period);

    // Our LOCAL STORAGE KEY where we will save the entry
    const key = this.key(wrapper.meta.system, wrapper.meta.lang, opts.period, scope);

    // If something was already cached for the same key, we preserve its original created_at
    const existing: CachedEnvelope | null = await this.storage.get(key);

    const now = new Date().toISOString();

    // Build the envelope we will WRITE to local storage
    const env: CachedEnvelope = {
      system: wrapper.meta.system,
      lang: wrapper.meta.lang,
      period: opts.period,
      scope,                          // e.g. "2025-09-28" or "2025-09" or "2025"
      raw: wrapper,                    // raw server shape (includes meta & payload_text)
      payload_json,                    // parsed, full JSON payload (entire content saved locally)
      sync_version: this.fingerprint(wrapper.payload_text), // quick change detector
      last_synced_at: now,
      created_at: existing?.created_at ?? now, // keep old creation time if we’re updating same key
      updated_at: now,
      ttl_ms: this.ttl(opts.period),   // how long we consider this fresh
    };

    // --------------------------------
    // 🟢 LOCAL SAVE HAPPENS RIGHT HERE
    // --------------------------------
    await this.storage.set(key, env);  // <— writes to IndexedDB/LocalStorage/Memory (depending on driver)

    // Trim old entries if we crossed our cap
    await this.evictIfNeeded();

    await this.storage.set(key, env);
console.log('[STORAGE] saved key', key, 'driver=', this.storage.driver);

    // Return the saved envelope to the caller
    return env;
  }
  /** Return true if the cached row is still within its TTL window. */
private isFresh(env: CachedEnvelope): boolean {
  try {
    const updated = new Date(env.updated_at).getTime();
    const ttl = env.ttl_ms ?? this.ttl(env.period);
    return (Date.now() - updated) <= ttl;
  } catch {
    return false;
  }
}

/**
 * LOCAL-FIRST helper used by Home:
 * 1) Try newest local row for (system, lang, period).
 * 2) If missing or stale -> call syncOne() to fetch + save.
 * 3) Return the cached row (fresh after sync, or the last known stale row if fetch fails).
 */
async getOrSync(
  apiBase: string,
  system: string,
  lang: string,
  period: PublicPeriod
): Promise<CachedEnvelope | null> {
  // make sure the storage driver is ready
  await this.ensureReady?.();

  // 1) newest local
  const list = await this.listPeriod(system, lang, period);
  let env = list[0] ?? null;

  // 2) fresh enough? use it
  if (env && this.isFresh(env)) return env;

  // 3) fetch-and-save (may throw; we swallow and fall back to stale)
  try {
    env = await this.syncOne(apiBase, { system, lang, period });
    return env;
  } catch {
    // network failed: give the last known local value (can be null)
    return env;
  }
}

// Later Remove
// anywhere convenient (e.g., in your cache service, after save)
async debugStorage() {
  // 1) Which driver is Ionic Storage / localForage using?
  const driver =
    // localForage standard constants -> 'INDEXEDDB' | 'LOCALSTORAGE'
    (await import('localforage')).default.driver();

  // 2) List keys via Ionic Storage
  // (inject `Storage` if you're inside a different class)
  const keys = await this.storage.keys();

  console.log('[Storage] driver =', driver); // expect: "INDEXEDDB"
  console.log('[Storage] keys(', keys.length, ')=', keys);

  // Optional: read a known key back
  const sample = await this.storage.get('horoscope:public:western:en:today:2025-09-28');
  console.log('[Storage] sample exists?', !!sample);
}

  // ---------- PUBLIC: read helpers ----------

  /**
   * getFromCache
   * PURPOSE: Read a SPECIFIC entry from local storage (no network).
   * HOW: We reconstruct the same key used when saving and read it.
   * RETURNS: The `CachedEnvelope` or null if not present.
   */
  async getFromCache(system: string, lang: string, period: PublicPeriod, scope: string): Promise<CachedEnvelope | null> {
    await this.ready;
    return await this.storage.get(this.key(system, lang, period, scope)); // <— purely LOCAL READ
  }

  // remove later (kept as you had it)
  /**
   * listPeriod
   * PURPOSE: List ALL locally saved items for a given (system/lang/period).
   * HOW: We scan local keys with the given prefix and load each one.
   * RETURNS: Most-recently-updated first.
   */
  async listPeriod(system: string, lang: string, period: PublicPeriod): Promise<CachedEnvelope[]> {
    await this.ready;
    const prefix = `${NS}${system}:${lang}:${period}:`;
    const keys = await this.storage.keys(); // <— purely LOCAL KEY ENUMERATION
    const out: CachedEnvelope[] = [];
    for (const k of keys) {
      if (!k.startsWith(prefix)) continue;
      const v = await this.storage.get(k); // <— purely LOCAL READ
      if (v) out.push(v);
    }
    out.sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
    return out;
  }

  /**
   * clearAll
   * PURPOSE: Remove ONLY this feature's cached keys from local storage.
   * HOW: Iterate keys with our namespace and delete them.
   */
  async clearAll() {
    await this.ready;
    const keys = await this.storage.keys();
    for (const k of keys) if (k.startsWith(NS)) await this.storage.remove(k); // <— LOCAL DELETE
  }

  // ---------- internals ----------

  /**
   * key
   * Builds the storage key for a single cached item.
   */
  private key(system: string, lang: string, period: PublicPeriod, scope: string) {
    return `${NS}${system}:${lang}:${period}:${scope}`;
  }

  /**
   * fingerprint
   * Light fingerprint of the payload (used to detect changes).
   * Not cryptographically strong—just a quick stable flag for "has it changed?"
   */
  private fingerprint(text: string) {
    try {
      return btoa(unescape(encodeURIComponent(text.slice(0, 2048)))); // light, deterministic
    } catch {
      return `ts-${Date.now()}`;
    }
  }

  /**
   * ttl
   * Returns freshness window per period (in milliseconds).
   * You can use this later to decide when to re-sync.
   */
  private ttl(period: PublicPeriod) {
    switch (period) {
      case 'yesterday': return 12 * 60 * 60 * 1000;
      case 'today':     return 12 * 60 * 60 * 1000;
      case 'tomorrow':  return 18 * 60 * 60 * 1000;
      case 'weekly':    return 48 * 60 * 60 * 1000;
      case 'monthly':   return 7  * 24 * 60 * 60 * 1000;
      case 'yearly':    return 30 * 24 * 60 * 60 * 1000;
    }
  }

  /**
   * computeScope
   * Creates a stable "scope" segment for the key based on server meta
   * (preferred) or local date calculation. This makes keys predictable
   * (e.g., daily → YYYY-MM-DD, monthly → YYYY-MM, yearly → YYYY).
   */
  private computeScope(meta: PublicRawWrapper['meta'], requested: PublicPeriod): string {
    // Prefer explicit server range/date if present
    if (meta.period_date) return meta.period_date;                 // YYYY-MM-DD
    if (meta.period_start && meta.period_end) return `${meta.period_start}..${meta.period_end}`;

    // Fallbacks from local time for a stable key
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm   = String(now.getMonth() + 1).padStart(2, '0');
    const dd   = String(now.getDate()).padStart(2, '0');

    if (requested === 'yesterday') {
      const d = new Date(now.getTime() - 86400000);
      return d.toISOString().slice(0, 10);
    }
    if (requested === 'today') return `${yyyy}-${mm}-${dd}`;
    if (requested === 'tomorrow') {
      const d = new Date(now.getTime() + 86400000);
      return d.toISOString().slice(0, 10);
    }
    if (requested === 'weekly') {
      const d = new Date(now);
      const day = (d.getDay() + 6) % 7; // 0=Mon
      d.setDate(d.getDate() - day);
      return d.toISOString().slice(0, 10); // week-start date
    }
    if (requested === 'monthly') return `${yyyy}-${mm}`;
    return `${yyyy}`; // yearly
  }

  /**
   * evictIfNeeded
   * If we exceed MAX_ITEMS, remove the oldest (by updated_at) entries
   * only within our namespace. This keeps storage under control.
   */
  private async evictIfNeeded() {
    const keys = await this.storage.keys();
    const mine = keys.filter(k => k.startsWith(NS));
    if (mine.length <= MAX_ITEMS) return;

    const entries: CachedEnvelope[] = [];
    for (const k of mine) {
      const v = await this.storage.get(k);
      if (v?.updated_at) entries.push(v);
    }
    entries.sort((a, b) => new Date(a.updated_at).getTime() - new Date(b.updated_at).getTime());
    const toDelete = entries.length - MAX_ITEMS;
    for (let i = 0; i < toDelete; i++) {
      const k = this.key(entries[i].system, entries[i].lang, entries[i].period, entries[i].scope);
      await this.storage.remove(k);
    }
  }
}
