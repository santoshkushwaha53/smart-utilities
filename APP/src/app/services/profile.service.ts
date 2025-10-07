import { Injectable } from '@angular/core';
import { Preferences } from '@capacitor/preferences';

const PROFILE_KEY = 'profile_v1';

export interface Profile {
  firstName: string;
  lastName: string;
  email: string;
  gender: 'male' | 'female' | 'other';
  birth: { year: number; month: number; day: number };
  birthTimeKnown?: boolean;
  birthTime?: string;
  countryCode?: string;
  city?: string;
  mobile?: string;
  createdAt: number;
}

@Injectable({ providedIn: 'root' })
export class ProfileService {
  async get(): Promise<Profile | null> {
    const { value } = await Preferences.get({ key: PROFILE_KEY });
    return value ? JSON.parse(value) as Profile : null;
  }

  async isComplete(): Promise<boolean> {
    const p = await this.get();
    if (!p) return false;
    // Required fields check
    return !!(p.firstName && p.lastName && p.email && p.birth?.year && p.birth?.month && p.birth?.day);
  }
}
