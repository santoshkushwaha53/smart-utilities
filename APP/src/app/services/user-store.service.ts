import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';

type UpsertUserRequest = {
  email: string;
  first_name: string;
  last_name?: string | null;
  date_of_birth?: string | null;

  gender?: 'male'|'female'|'non-binary'|'other' | null;
  relationship?: 'single'|'married'|'engaged'|'soulmate'|'difficult' | null;
  zodiac_sign?: string | null;

  // ✅ NEW (match backend)
  country?: string | null;
  birth_place?: string | null;

  birth_time?: string | null;    // "HH:mm" or "HH:mm:ss"
  latitude?: number | null;
  longitude?: number | null;
  timezone?: number | null;      // ex: 5.5
  system?: 'western' | 'vedic' | null;
};


type UpsertUserResponse = {
  ok: boolean;
  id?: string;                       // user id from DB
  upserted?: 'inserted' | 'updated';
  error?: string;
};

@Injectable({ providedIn: 'root' })
export class UserApiService {
  private http = inject(HttpClient);
  private base = `${environment.apiBase}/user`; // -> your Node route base

  async saveOrUpdate(body: UpsertUserRequest): Promise<UpsertUserResponse> {
    try {
      
      const url = `${this.base}/details`; // POST /api/user/details
      const res = await firstValueFrom(
        this.http.post<UpsertUserResponse>(url, body, { withCredentials: true })
      );
      return { ok: !!res?.ok, id: res?.id, upserted: res?.upserted, error: res?.error };
    } catch (err: any) {
      const msg = err?.error?.error || err?.message || 'Failed to save details';
      return { ok: false, error: msg };
    }
  }
}
