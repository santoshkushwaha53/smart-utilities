// src/app/core/local-db.service.ts
import { Injectable } from '@angular/core';

export interface GuestDob { y: number; m: number; d: number; }
export interface GuestProfile {
  name?: string | null;
  dob?: GuestDob | null;
  zodiac?: string | null;
}

const KEY = 'guest_profile';

@Injectable({ providedIn: 'root' })
export class LocalDbService {
  getProfile(): GuestProfile | null {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : null;
  }

  saveProfile(p: GuestProfile) {
    localStorage.setItem(KEY, JSON.stringify(p));
  }

  upsertProfile(partial: Partial<GuestProfile>) {
    const current = this.getProfile() ?? {};
    this.saveProfile({ ...current, ...partial });
  }

  upsertZodiac(sign: string) {
    this.upsertProfile({ zodiac: sign });
  }

  hasCompleteProfile(): boolean {
    const p = this.getProfile();
    return !!(p?.name && p?.dob?.y && p?.dob?.m && p?.dob?.d && p?.zodiac);
  }
  clearProfile() {
    localStorage.removeItem(KEY);
  }
}
