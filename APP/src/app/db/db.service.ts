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
}

type Table = Record<string, ProfileRow>;
const TABLE_KEY = 'db_profiles_v1';

@Injectable({ providedIn: 'root' })
export class LocalDbService {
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
}
