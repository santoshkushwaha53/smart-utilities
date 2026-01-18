// topups.service.ts
import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../environments/environment';

export interface TopupPack {
  id: number;
  pack_code: string;
  display_name: string;
  tagline: string | null;
  region_band: string | null;
  country_code: string | null;
  currency_code: string;
  local_price: number;
  base_price_usd: number;
  points_amount: number;
  sort_order: number | null;
}

@Injectable({ providedIn: 'root' })
export class TopupsService {
  private http = inject(HttpClient);

  getTopups(filters?: { country_code?: string; currency_code?: string; region_band?: string }) {
    let params = new HttpParams();
    if (filters?.country_code) params = params.set('country_code', filters.country_code);
    if (filters?.currency_code) params = params.set('currency_code', filters.currency_code);
    if (filters?.region_band) params = params.set('region_band', filters.region_band);

    return this.http.get<{ ok: boolean; items: TopupPack[] }>(
      `${environment.apiBase}/topups`,
      { params }
    );
  }
}
