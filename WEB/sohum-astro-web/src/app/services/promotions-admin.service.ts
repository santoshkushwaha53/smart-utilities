// src/app/admin/promotions/promotions-admin.service.ts
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export type PromoStatus = 'draft' | 'active' | 'paused' | 'expired';

export interface AdminPromotion {
  id: string;
  kind: string;
  code?: string | null;
  name: string;
  description?: string | null;
  points: number;
  days_valid: number;
  start_at: string;
  end_at: string;
  status: PromoStatus;
  max_global_redemptions?: number | null;
  max_per_user?: number | null;
  metadata: any;
  created_at: string;
  updated_at: string;
}

export interface PromoStats {
  promo: any;
  usage: {
    pending_count: number;
    redeemed_count: number;
    expired_count: number;
    total_records: number;
    total_points_awarded: number;
  };
  codes: {
    total_codes: number;
    claimed_codes: number;
    blocked_codes: number;
  };
}

export interface PromoCode {
  id: string;
  promo_id: string;
  code: string;
  issued_to_user?: string | null;
  issued_at?: string | null;
  claimed_by_user?: string | null;
  claimed_at?: string | null;
  is_blocked: boolean;
  created_at: string;
}

export interface PromoUsageRow {
  id: string;
  user_id: string;
  promo_id: string;
  code_used: string;
  assigned_at: string;
  expires_at?: string | null;
  status: string;
  redeemed_at?: string | null;
  points_awarded: number;
  note?: string | null;
  created_at: string;
  email?: string | null;
}

export interface PromoCreatePayload {
  kind: string;
  code?: string | null;
  name: string;
  description?: string | null;
  points: number;
  days_valid: number;
  start_at: string;
  end_at: string;
  max_global_redemptions?: number | null;
  max_per_user?: number | null;
  metadata?: any;
}

/**
 * Flat config that your form uses
 */
export interface PromoAssignmentConfig {
  enable_for_all: boolean;
  target_new_users: boolean;
  target_premium_users: boolean;
  target_free_users: boolean;
  target_birthday_week: boolean;
  target_inactive_30d: boolean;
  zodiac_signs: string[];
  max_assignments_per_day: number | null;
}

/**
 * Nested structure that the BACKEND expects (matches Zod schema)
 */
export interface AssignmentRules {
  target: {
    scope: 'all_users' | 'segment' | 'plan_only';
    segment_keys: string[];
    plans: string[];
  };
  quota: {
    max_assignments_total?: number | null;
    max_assignments_per_user?: number | null;
  };
  channels: {
    web: boolean;
    android: boolean;
    ios: boolean;
  };
  auto_trigger: {
    on_signup: boolean;
    on_first_purchase: boolean;
    on_daily_login: boolean;
  };
}

export interface AssignmentResponse {
  ok: boolean;
  assignment_rules: AssignmentRules;
}

export interface PromoUpdatePayload extends Partial<PromoCreatePayload> {
  status?: PromoStatus;
}

@Injectable({ providedIn: 'root' })
export class PromotionsAdminService {
  private readonly apiRoot = (() => {
    const root = (environment.apiBase || '').replace(/\/+$/, '');
    return root.endsWith('/api') ? root : `${root}/api`;
  })();

  private readonly base = `${this.apiRoot}/admin/promotions`;

  constructor(private http: HttpClient) {}

  list(status?: string, kind?: string): Observable<AdminPromotion[]> {
    let params = new HttpParams();
    if (status) params = params.set('status', status);
    if (kind) params = params.set('kind', kind);
    return this.http.get<AdminPromotion[]>(this.base, { params });
  }

  get(promoId: string): Observable<AdminPromotion> {
    return this.http.get<AdminPromotion>(`${this.base}/${promoId}`);
  }

  stats(promoId: string): Observable<PromoStats> {
    return this.http.get<PromoStats>(`${this.base}/${promoId}/stats`);
  }

  create(payload: PromoCreatePayload): Observable<AdminPromotion> {
    return this.http.post<AdminPromotion>(this.base, payload);
  }

  update(
    promoId: string,
    payload: PromoUpdatePayload
  ): Observable<AdminPromotion> {
    return this.http.patch<AdminPromotion>(`${this.base}/${promoId}`, payload);
  }

  generateCodes(
    promoId: string,
    prefix: string,
    count: number
  ): Observable<{ ok: boolean; codes: PromoCode[] }> {
    return this.http.post<{ ok: boolean; codes: PromoCode[] }>(
      `${this.base}/${promoId}/generate-codes`,
      { prefix, count }
    );
  }

  listCodes(promoId: string): Observable<PromoCode[]> {
    return this.http.get<PromoCode[]>(`${this.base}/${promoId}/codes`);
  }

  listUsage(promoId: string): Observable<PromoUsageRow[]> {
    return this.http.get<PromoUsageRow[]>(`${this.base}/${promoId}/usage`);
  }

  // ===============================
  //  ASSIGNMENT API (group-based)
  // ===============================

  /**
   * Get group-based assignment rules for a promotion.
   * We keep the raw nested structure from backend.
   */
  getAssignment(promoId: string): Observable<AssignmentResponse> {
    return this.http.get<AssignmentResponse>(
      `${this.base}/${promoId}/assignment`
    );
  }

  /**
   * Save group-based assignment rules for a promotion.
   * Takes your FLAT config (PromoAssignmentConfig),
   * converts it into nested AssignmentRules,
   * then sends it to backend as { assignment_rules: ... }.
   */
  saveAssignment(
    promoId: string,
    config: PromoAssignmentConfig
  ): Observable<AssignmentResponse> {
    // 🔹 Map flat config → nested object that backend Zod expects
    const rules: AssignmentRules = {
      target: {
        // if admin says "enable for all", we treat it as all_users,
        // otherwise use 'segment' with derived segment_keys/plans
        scope: config.enable_for_all ? 'all_users' : 'segment',
        segment_keys: [
          ...(config.target_new_users ? ['new_users'] : []),
          ...(config.target_birthday_week ? ['birthday_week'] : []),
          ...(config.target_inactive_30d ? ['inactive_30d'] : []),
          ...(config.zodiac_signs && config.zodiac_signs.length
            ? config.zodiac_signs.map((z) => `zodiac_${z}`)
            : []),
        ],
        plans: [
          ...(config.target_premium_users ? ['premium'] : []),
          ...(config.target_free_users ? ['free'] : []),
        ],
      },
      quota: {
        // interpret your "max_assignments_per_day" as total quota;
        // adjust this later if you add more fields
        max_assignments_total: config.max_assignments_per_day ?? null,
        max_assignments_per_user: null,
      },
      channels: {
        // for now: all channels enabled; later you can add checkboxes for these
        web: true,
        android: true,
        ios: true,
      },
      auto_trigger: {
        // simple mapping: new users toggle → trigger on signup
        on_signup: config.target_new_users,
        on_first_purchase: false,
        on_daily_login: false,
      },
    };

    const payload = { assignment_rules: rules };

    // Use PUT (or POST) – but it must match your backend route
    return this.http.put<AssignmentResponse>(
      `${this.base}/${promoId}/assignment`,
      payload
    );
  }
}
