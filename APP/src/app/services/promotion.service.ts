import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams, HttpHeaders } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';

export interface PromoInfo {
  promoId?: string;
  code: string;
  name?: string;
  planLabel?: string;
  days?: number;
  points?: number;
  startAt?: string;
  endAt?: string;
  expiresAt?: string | Date;
  note?: string;
}

export interface PromoRedeemResponse {
  ok: boolean;
  message: string;
  promo?: PromoInfo;
}

@Injectable({ providedIn: 'root' })
export class PromotionService {
  private http = inject(HttpClient);
  private auth = inject(AuthService);

  // ensure exactly one "/api"
  private readonly apiRoot = (() => {
    const root = (environment.apiBase || '').replace(/\/+$/, '');
    return root.endsWith('/api') ? root : `${root}/api`;
  })();

  private readonly base = `${this.apiRoot}/promo`;

  private getTokenFromAnywhere(): string | undefined {
    const t = this.auth.getToken();
    if (t) return t;
    try {
      return (
        localStorage.getItem('token') ||
        localStorage.getItem('jwt') ||
        localStorage.getItem('access_token') ||
        undefined
      ) || undefined;
    } catch {
      return undefined;
    }
  }

  lookup(code: string) {
    const params = new HttpParams().set('code', (code ?? '').trim().toUpperCase());
    return this.http.get<PromoInfo>(`${this.base}/lookup`, { params });
  }

  // /promo/redeem is auth-protected; attach Bearer if we have it
  redeem(code: string, opts?: { email?: string }) {
    const body: any = { code: (code ?? '').trim().toUpperCase() };
    if (opts?.email) body.email = opts.email; // harmless if server ignores it

    const token = this.getTokenFromAnywhere();
    if (token) {
      const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
      return this.http.post<PromoRedeemResponse>(`${this.base}/redeem`, body, { headers });
    }

    // No token → still call (server will 401). If you added /promo/redeem-email, you could fallback:
    // return this.http.post<PromoRedeemResponse>(`${this.base}/redeem-email`, body);
    return this.http.post<PromoRedeemResponse>(`${this.base}/redeem`, body);
  }
}
