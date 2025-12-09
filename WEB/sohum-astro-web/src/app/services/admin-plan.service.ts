// src/app/admin/services/admin-plan.service.ts
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
export interface FeatureBullet {
  icon: string;
  label: string;
}
export interface FeatureBullet {
  icon: string;
  label: string;
}

export interface SubscriptionPlan {
  id?: number;
  plan_code: string;
  display_name: string;
  tagline?: string | null;
  tier: 'free' | 'lite' | 'pro' | 'universal';
  horoscope_scope: 'select_one' | 'western_only' | 'vedic_only' | 'dual';
  billing_period: 'none' | 'weekly' | 'monthly' | 'yearly';

  base_price_usd: number;

  // NEW
  region_band: 'global' | 'A' | 'B' | 'C';
  country_code?: string | null;   // 'MY', 'IN' etc.
  currency_code: string;          // 'USD', 'MYR', 'INR'
  local_price: number;

  monthly_points: number;
  daily_points: number;
  rollover_cap: number;
  max_profiles: number;
  is_ad_free: boolean;
  is_most_popular: boolean;
  sort_order: number;
  is_active: boolean;

  feature_bullets: FeatureBullet[];
}


@Injectable({ providedIn: 'root' })
export class AdminPlanService {
     private baseUrl = `${environment.apiBase}`;


  constructor(private http: HttpClient) {}

  getPlans() : Observable<SubscriptionPlan[]> {
    return this.http.get<SubscriptionPlan[]>(`${this.baseUrl}/admin/plans`);
  }

  getPlan(id: number) : Observable<SubscriptionPlan> {
    return this.http.get<SubscriptionPlan>(`${this.baseUrl}/admin/plans/${id}`);
  }

  createPlan(plan: SubscriptionPlan) : Observable<SubscriptionPlan> {
    return this.http.post<SubscriptionPlan>(`${this.baseUrl}/admin/plans`, plan);
  }

  updatePlan(id: number, plan: SubscriptionPlan) : Observable<SubscriptionPlan> {
    return this.http.put<SubscriptionPlan>(`${this.baseUrl}/admin/plans/${id}`, plan);
  }

  patchPlan(id: number, patch: Partial<SubscriptionPlan>) : Observable<SubscriptionPlan> {
    return this.http.patch<SubscriptionPlan>(`${this.baseUrl}/admin/plans/${id}`, patch);
  }
}
