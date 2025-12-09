// src/app/services/public-plan.service.ts
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { SubscriptionPlan } from '../services/admin-plan.service';

@Injectable({ providedIn: 'root' })
export class PublicPlanService {
  constructor(private http: HttpClient) {}

  getPlansFor(billing: 'weekly' | 'monthly' | 'yearly' | 'all' = 'monthly'):
    Observable<SubscriptionPlan[]> {
    return this.http.get<SubscriptionPlan[]>(`/api/public/plans?billing=${billing}`);
  }
}
