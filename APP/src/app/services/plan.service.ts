// src/app/services/plan.service.ts
import { Injectable } from '@angular/core';
import { Observable, from } from 'rxjs';
import { map, shareReplay } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import { SubscriptionPlan } from '../models/subscription.models';




@Injectable({ providedIn: 'root' })
export class PlanService {
  private cache = new Map<string, Observable<SubscriptionPlan[]>>();

  private resolveToken(jwt?: string): string {
    return (jwt || localStorage.getItem('auth_token') || '').trim();
  }

  private buildPlansUrl(countryCode: string): string {
    // ✅ keep in one place
    //return `${environment.apiBase}/subscription/plans?country_code=${encodeURIComponent(countryCode)}`;
    // If later you need:
    return `${environment.apiBase}/admin/plans?country_code=${encodeURIComponent(countryCode)}`;
  }

  fetchPlans(countryCode: string, jwt?: string): Observable<SubscriptionPlan[]> {
    const cc = (countryCode || 'IN').toUpperCase();

    // ✅ per-country cache
    if (this.cache.has(cc)) return this.cache.get(cc)!;

    const obs = from(this.fetchPlansSafe(cc, jwt)).pipe(
      map(plans => (plans || []).filter(p => p?.is_active)),
      shareReplay(1)
    );

    this.cache.set(cc, obs);
    return obs;
  }

  private async fetchPlansSafe(countryCode: string, jwt?: string): Promise<SubscriptionPlan[]> {
    const token = this.resolveToken(jwt);

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const url = this.buildPlansUrl(countryCode);

    try {
      // ✅ IMPORTANT: show in console (works in web + app)
      console.log('[PlanService] fetching plans:', url);

      const r = await fetch(url, {
        method: 'GET',
        headers,
        credentials: 'include'
      });

      // ✅ never throw auth errors (prevents redirect patterns)
      if (r.status === 401 || r.status === 403) {
        console.warn('[PlanService] unauthorized plans request', r.status);
        return [];
      }

      if (!r.ok) {
        const txt = await r.text().catch(() => '');
        console.warn('[PlanService] plans request failed', r.status, txt);
        return [];
      }

      const j = await r.json().catch(() => null);

      // ✅ normalize shapes
      const arr =
        Array.isArray(j) ? j :
        Array.isArray((j as any)?.items) ? (j as any).items :
        Array.isArray((j as any)?.data) ? (j as any).data : [];

      return arr as SubscriptionPlan[];
    } catch (e: any) {
      // ✅ network error (common in native when apiBase=localhost)
      console.warn('[PlanService] plans fetch error', e?.message || e);
      return [];
    }
  }

  clearCache(countryCode?: string) {
    if (!countryCode) this.cache.clear();
    else this.cache.delete(countryCode.toUpperCase());
  }

  getPlanByCode(planCode: string, countryCode: string): Observable<SubscriptionPlan | undefined> {
    return this.fetchPlans(countryCode).pipe(
      map(plans => plans.find(p => p.plan_code === planCode))
    );
  }
}
