import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { environment } from '../../environments/environment';
import { SubscriptionService } from './subscription'; // <-- adjust path if needed

export type AstrochatPayload = {
  expertId: 'sohum'|'oracle'|'maya';
  question: string;
  tone?: 'mystical'|'balanced'|'practical';
  user: {
    name: string;
    dob: string;
    tob: string|null;
    location?: string;
    tz?: string;
    lat?: number;
    lon?: number;
  };
};

// keep it flexible (your backend returns billing)
export type AstrochatResponse = any;

@Injectable({ providedIn: 'root' })
export class AstrochatService {
  private http = inject(HttpClient);
  private subs = inject(SubscriptionService);

  sendMessage(body: AstrochatPayload): Observable<AstrochatResponse> {
    return this.http
      .post<AstrochatResponse>(`${environment.apiBase}/astrochat/v1/message`, body)
      .pipe(
        tap((resp: any) => {
          // ✅ prefer billing.after (most accurate)
          const after = resp?.billing?.after;

          // ✅ fallback: billing.summary.pointsBalance
          const summaryBal = resp?.billing?.summary?.pointsBalance;

          const nextBal =
            Number.isFinite(after) ? Number(after) :
            Number.isFinite(summaryBal) ? Number(summaryBal) :
            null;

          if (nextBal !== null) {
            // ✅ updates only pointsBalance in SubscriptionService store
            this.subs.updatePointsBalanceOnly(nextBal);
          }
        })
      );
  }
}
