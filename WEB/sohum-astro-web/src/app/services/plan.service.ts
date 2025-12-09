// src/app/services/plan.service.ts
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map, shareReplay } from 'rxjs/operators';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface PlanFeatureBullet { icon: string; label: string; }
export interface SubscriptionPlan {
  id: number;
  plan_code: string;
  display_name: string;
  tagline: string | null;
  tier?: string;
  horoscope_scope?: string;
  billing_period: 'none' | 'weekly' | 'monthly' | 'yearly' | string;
  base_price_usd: string;
  local_price: string;
  currency_code: string;
  monthly_points: number;
  daily_points?: number;
  rollover_cap?: number;
  max_profiles?: number;
  is_ad_free?: boolean;
  is_active: boolean;
  is_most_popular: boolean;
  sort_order?: number;
  region_band?: string;
  country_code?: string | null;
  feature_bullets?: PlanFeatureBullet[];
}

@Injectable({ providedIn: 'root' })
export class PlanService {
  private cacheKey(country: string) { return `__plans_${country}`; }
  constructor(private http: HttpClient) {}

  fetchPlans(countryCode: string): Observable<SubscriptionPlan[]> {
    const cc = (countryCode || 'IN').toUpperCase();
    return this.http
      .get<SubscriptionPlan[]>(`${environment.apiBase}/admin/plans`, {
        params: { country_code: cc },
      })
      .pipe(
        map(plans => (plans || []).filter(p => p.is_active)),
        shareReplay(1)
      );
  }

  getPlanByCode(planCode: string, countryCode: string): Observable<SubscriptionPlan | undefined> {
    return this.fetchPlans(countryCode).pipe(
      map(plans => plans.find(p => p.plan_code === planCode))
    );
  }
}
