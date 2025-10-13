// src/app/services/startup-prefetch.service.ts
import { Injectable } from '@angular/core';
import { Storage } from '@ionic/storage-angular';
import { HoroscopePublicCacheService } from './horoscope-public-cache.service';
// ⬇️ keep your existing keys, just extend with a tiny auth block
import { environment } from '../../environments/environment';
const LAST_FULL_SYNC_KEY = 'horoscope:lastFullSyncAt';
const FULL_SYNC_MIN_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6h

@Injectable({ providedIn: 'root' })
export class StartupPrefetchService {
  private ready = this.storage.create();

  // defaults; you can wire these to a SettingsService later
  private API_BASE = environment.apiBase; 
  private SYSTEM = 'western';
  private LANG = 'en';

  constructor(
    private storage: Storage,
    private cache: HoroscopePublicCacheService
  ) {}

  /** Safe to call multiple times; it rate-limits itself. */
  async run() {
    await this.ready;
    const last = await this.storage.get(LAST_FULL_SYNC_KEY);
    const now = Date.now();
    if (last && (now - new Date(last).getTime()) < FULL_SYNC_MIN_INTERVAL_MS) return;

    await this.cache.syncAllDefaults(this.API_BASE, this.SYSTEM, this.LANG);
    await this.storage.set(LAST_FULL_SYNC_KEY, new Date().toISOString());
  }

  /** Force a full re-sync after user changes settings (system/lang). */
  async resyncFor(system: string, lang: string) {
    await this.ready;
    this.SYSTEM = system;
    this.LANG = lang;
    await this.cache.syncAllDefaults(this.API_BASE, system, lang);
    await this.storage.set(LAST_FULL_SYNC_KEY, new Date().toISOString());
  }
}
