// src/app/services/settings-cache.service.ts
import { Injectable } from '@angular/core';
import { Preferences } from '@capacitor/preferences';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from 'src/environments/environment';

/* ---------------- Types ---------------- */
const base = environment.apiBase?.replace(/\/$/, '') || '';
export type SettingValue =
  | string
  | number
  | boolean
  | Record<string, any>
  | any[];

export interface CachedSettingRow {
  key: string;
  value: SettingValue;
  valueType: 'string' | 'number' | 'boolean' | 'json';
  rowVersion: number;
  updatedAt: string; // ISO
}

export interface SettingsMeta {
  version: number;
  updatedAt: string;
}

/* ---------------- Storage Keys ---------------- */

const SETTINGS_TABLE_KEY = 'db_app_settings_v1';
const SETTINGS_META_KEY  = 'db_app_settings_meta_v1';

/* ---------------- Service ---------------- */

@Injectable({ providedIn: 'root' })
export class SettingsCacheService {

  constructor(private http: HttpClient) {}

  /* ---------- low-level storage ---------- */

  private async readTable(): Promise<Record<string, CachedSettingRow>> {
    const { value } = await Preferences.get({ key: SETTINGS_TABLE_KEY });
    return value ? JSON.parse(value) : {};
  }

  private async writeTable(table: Record<string, CachedSettingRow>) {
    await Preferences.set({
      key: SETTINGS_TABLE_KEY,
      value: JSON.stringify(table),
    });
  }

  private async readMeta(): Promise<SettingsMeta> {
    const { value } = await Preferences.get({ key: SETTINGS_META_KEY });
    return value
      ? JSON.parse(value)
      : { version: 0, updatedAt: '' };
  }

  private async writeMeta(meta: SettingsMeta) {
    await Preferences.set({
      key: SETTINGS_META_KEY,
      value: JSON.stringify(meta),
    });
  }

  /* ---------- public getters (safe pre-login) ---------- */

  async get(key: string): Promise<SettingValue | null> {
    const table = await this.readTable();
    return table[key]?.value ?? null;
  }

  async getString(key: string, fallback: string | null = null): Promise<string | null> {
    const v = await this.get(key);
    return typeof v === 'string' ? v : fallback;
  }

  async getNumber(key: string, fallback: number | null = null): Promise<number | null> {
    const v = await this.get(key);
    return typeof v === 'number' ? v : fallback;
  }

  async getBoolean(key: string, fallback: boolean | null = null): Promise<boolean | null> {
    const v = await this.get(key);
    return typeof v === 'boolean' ? v : fallback;
  }

  async getJson<T = any>(key: string, fallback: T | null = null): Promise<T | null> {
    const v = await this.get(key);
    return v && typeof v === 'object' ? v as T : fallback;
  }

  /* ---------- sync logic ---------- */

  /**
   * Sync settings from server.
   * - No login required
   * - Uses manifest + delta
   */
  async sync(country?: string): Promise<boolean> {
    try {
      const meta = await this.readMeta();

      // 1️⃣ Fetch manifest (cheap)
      const manifest = await firstValueFrom(
  this.http.get<any>(`${base}/misc-settings/manifest`)
);

      if (!manifest?.version) return false;

      // Already up-to-date
      if (meta.version === manifest.version) {
        return true;
      }

      // 2️⃣ Fetch delta / full settings
      const params: any = {
        sinceVersion: meta.version || 0,
      };
      if (country) params.country = country;

      const syncResp = await firstValueFrom(
        this.http.get<any>(`${base}/misc-settings/sync`, { params })
        );

      if (!syncResp?.changes) return false;

      // 3️⃣ Apply changes locally
      const table = await this.readTable();

      for (const c of syncResp.changes) {
        table[c.key] = {
          key: c.key,
          value: c.value,
          valueType: c.type,
          rowVersion: c.row_version,
          updatedAt: c.updated_at,
        };
      }

      await this.writeTable(table);

      // 4️⃣ Update meta
      await this.writeMeta({
        version: syncResp.version,
        updatedAt: syncResp.updated_at,
      });

      return true;
    } catch (err) {
      console.warn('Settings sync failed (offline?)', err);
      return false;
    }
  }

  /* ---------- utilities ---------- */

  /** Clear cached settings (rarely needed) */
  async clear(): Promise<void> {
    await Preferences.remove({ key: SETTINGS_TABLE_KEY });
    await Preferences.remove({ key: SETTINGS_META_KEY });
  }

  /** Debug helper */
  async dump(): Promise<Record<string, CachedSettingRow>> {
    return await this.readTable();
  }
}
