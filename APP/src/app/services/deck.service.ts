// services/deck.service.ts
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Storage } from '@ionic/storage-angular';
import { firstValueFrom } from 'rxjs';
import { TarotCard, ApiTarotCard } from '../models/tarot';

@Injectable({ providedIn: 'root' })
export class DeckService {
  private readonly STORAGE_KEY = 'tarot:deck:v1';
  private readonly META_KEY    = 'tarot:meta:v1';
  private readonly TTL_MS      = 1000 * 60 * 60 * 24 * 7; // 7 days

  /** Change when you change data shape to force refresh */
  private readonly SCHEMA_VERSION = 1;

  constructor(private http: HttpClient, private storage: Storage) {}

  private async ensureReady() {
    // no-op after first call; safe to call every time
    await this.storage.create();
  }

  /**
   * Public: Get the deck with offline-first logic.
   * 1) Try local cache (and check TTL/version)
   * 2) If missing/stale → fetch API, normalize, persist, return
   */
  async getDeck(opts: {
    apiUrl?: string;       // e.g. '/assets/data/tarot-deck.json' during dev
    imgBase?: string;      // e.g. '/assets/images/tarro-carc/'
    forceRefresh?: boolean;
  }): Promise<TarotCard[]> {
    await this.ensureReady();

    const meta = (await this.storage.get(this.META_KEY)) as { t: number; v: number } | null;
    const now = Date.now();
    let cached = (await this.storage.get(this.STORAGE_KEY)) as TarotCard[] | null;

    const isExpired = !meta || (now - meta.t) > this.TTL_MS || meta.v !== this.SCHEMA_VERSION;

    if (!opts.forceRefresh && cached && !isExpired) {
      return cached;
    }

    // Fallback to API if provided; else, return cached even if stale
    if (opts.apiUrl) {
      try {
        const apiCards = await firstValueFrom(this.http.get<ApiTarotCard[]>(opts.apiUrl));
        const normalized = this.normalizeApiDeck(apiCards, opts.imgBase ?? '/assets/images/tarro-card/');
        await this.storage.set(this.STORAGE_KEY, normalized);
        await this.storage.set(this.META_KEY, { t: now, v: this.SCHEMA_VERSION });
        return normalized;
      } catch (e) {
        console.warn('[DeckService] API fetch failed, using cache if any', e);
        if (cached) return cached;
      }
    }

    // Last resort
    return cached ?? [];
  }

  /** Clears the local cache (useful for debugging or pull-to-refresh) */
  async clearCache() {
    await this.ensureReady();
    await this.storage.remove(this.STORAGE_KEY);
    await this.storage.remove(this.META_KEY);
  }

  /** Map API JSON (filenames) → full URLs using base path */
  private normalizeApiDeck(api: ApiTarotCard[], base: string): TarotCard[] {
    const prefix = base.endsWith('/') ? base : base + '/';
    return api.map(c => ({
      key: c.key,
      title: c.title,
      arcana: c.arcana,
      suit: c.suit,
      img: c.img.startsWith('http') || c.img.startsWith('/') ? c.img : (prefix + c.img),
      glyph: c.glyph,
      upright: c.upright,
      reversed: c.reversed
    }));
  }
}
