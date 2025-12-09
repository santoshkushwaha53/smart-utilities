import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
export interface TopupPack {
  id: number | null;
  pack_code: string;
  display_name: string;
  tagline?: string | null;

  region_band: string;      // global / A / B / C
  country_code?: string | null;
  currency_code: string;
  local_price: number;
  base_price_usd: number;

  points_amount: number;
  sort_order: number;
  is_active: boolean;

  created_at?: string;
  updated_at?: string;
    usage_label?: string | null;
  benefits_text?: string | null;
  available_from?: string | null;  // ISO string or ''
  available_until?: string | null;
}

@Injectable({ providedIn: 'root' })
export class AdminTopupService {
private baseUrl = `${environment.apiBase}`+'/admin/topups';
  constructor(private http: HttpClient) {}

  getTopups(): Observable<TopupPack[]> {
    
    return this.http.get<TopupPack[]>(this.baseUrl);
  }

  createTopup(payload: Omit<TopupPack, 'id' | 'created_at' | 'updated_at'>): Observable<TopupPack> {
    return this.http.post<TopupPack>(this.baseUrl, payload);
  }

  updateTopup(id: number, payload: Partial<TopupPack>): Observable<TopupPack> {
    return this.http.put<TopupPack>(`${this.baseUrl}/${id}`, payload);
  }
}
