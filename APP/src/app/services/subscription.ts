// src/app/services/subscription.ts
import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { map, distinctUntilChanged } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import { LocalDbService } from '../db/db.service';

export interface SubscriptionSummary {
  hasActiveSubscription: boolean;
  planType: string | null;
  isFree: boolean | null;
  startAt: string | null;
  endAt: string | null;
  daysRemaining: number | null;
  points: number;
  pointsBalance: number;
  remainingPointsToExpire: number | null;
  grantedBy: string | null;
  fetchedAt: string;
}

export interface SpendExtra {
  location?: string;
  question?: string;   // keep short; UI input text
  clientTs?: string;   // ISO timestamp from client
  requestId?: string;  // idempotency key (crypto.randomUUID())
}

@Injectable({ providedIn: 'root' })
export class SubscriptionService {
  private readonly _summary$ = new BehaviorSubject<SubscriptionSummary | null>(null);

  readonly summary$: Observable<SubscriptionSummary | null> = this._summary$.asObservable();
  readonly points$: Observable<number> = this.summary$.pipe(map(s => s?.points ?? 0), distinctUntilChanged());
  readonly pointsBalance$: Observable<number> = this.summary$.pipe(map(s => s?.pointsBalance ?? 0), distinctUntilChanged());

  constructor(private localDb: LocalDbService) {}

  get snapshot(): SubscriptionSummary | null { return this._summary$.value; }
  setSummary(s: SubscriptionSummary | null): void { this._summary$.next(s); }

  private resolveToken(jwt?: string): string { return (jwt || localStorage.getItem('auth_token') || '').trim(); }

  // inside SubscriptionService

private buildFreeSummary(): SubscriptionSummary {
  return {
    hasActiveSubscription: false,
    planType: 'COSMIC_VISITOR',   // set your free plan code
    isFree: true,
    startAt: null,
    endAt: null,
    daysRemaining: null,
    points: 0,
    pointsBalance: 0,
    remainingPointsToExpire: null,
    grantedBy: null,
    fetchedAt: new Date().toISOString()
  };
}

async fetchSummary(jwt?: string): Promise<SubscriptionSummary> {
  const token = this.resolveToken(jwt);

  // ✅ If no token, DO NOT throw → return Free summary
  if (!token) {
    const free = this.buildFreeSummary();
    this.setSummary(free);
    return free;
  }

  let r: Response;
  try {
    r = await fetch(`${environment.apiBase}/subscription/summary`, {
      method: 'GET',
      headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
      credentials: 'include'
    });
  } catch {
    // network error → keep app stable
    const free = this.buildFreeSummary();
    this.setSummary(free);
    return free;
  }

  // ✅ If unauthorized, DO NOT throw → return Free summary (prevents redirect)
  if (r.status === 401 || r.status === 403) {
    const free = this.buildFreeSummary();
    this.setSummary(free);
    return free;
  }

  if (!r.ok) {
    // other server errors: you can either throw or fallback
    // fallback is usually better for UI stability
    const free = this.buildFreeSummary();
    this.setSummary(free);
    return free;
  }

  const json = await r.json();

  const summary: SubscriptionSummary = { ...json, fetchedAt: new Date().toISOString() };
  this.setSummary(summary);

  // persist if available
  try {
    const userId = localStorage.getItem('user_id') || '';
    if (userId && (this.localDb as any)?.saveSubscription) {
      await (this.localDb as any).saveSubscription(userId, summary);
    }
  } catch {}

  return summary;
}


  async ensureFresh(maxAgeMs = 60_000, jwt?: string): Promise<SubscriptionSummary> {
    const curr = this._summary$.value;
    if (curr?.fetchedAt && Date.now() - Date.parse(curr.fetchedAt) < maxAgeMs) return curr;
    return this.fetchSummary(jwt);
  }

  async getPointsBalance(jwt?: string): Promise<number> {
    const s = await this.ensureFresh(60_000, jwt);
    return s.pointsBalance ?? 0;
  }

  /** Lightweight balance read (server). */
  async getServerBalance(jwt?: string): Promise<number> {
    const token = this.resolveToken(jwt);
    if (!token) throw new Error('Missing auth token');
    const r = await fetch(`${environment.apiBase}/points/balance`, {
      method: 'GET',
      headers: { 'Authorization': `Bearer ${token}` },
      credentials: 'include'
    });
    if (!r.ok) throw new Error((await r.text().catch(() => '')) || `HTTP ${r.status}`);
    const j = await r.json();
    return Number(j?.balance ?? 0);
  }

  /** Authoritative debit on server; back-compatible signature. */
  async spendPointsServer(
  cost: number,
  reason = 'ai_message',
  jwt?: string,
  extra?: { location?: string; question?: string; clientTs?: string; requestId?: string }
): Promise<{ before: number; after: number; spent: number; summary: SubscriptionSummary }> {
  if (!Number.isFinite(cost) || cost <= 0) throw new Error('Invalid cost');
  const token = (jwt || localStorage.getItem('auth_token') || '').trim();
  if (!token) throw new Error('Missing auth token');

  const r = await fetch(`${environment.apiBase}/points/spend`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({
      cost,
      reason,
      location: extra?.location ?? null,
      question: extra?.question ?? null,        // ← ensure it’s sent
      clientTs: extra?.clientTs ?? null,
      requestId: extra?.requestId ?? null
    })
  });

  if (!r.ok) {
    const text = await r.text().catch(() => '');
    const err: any = new Error(text || `HTTP ${r.status}`);
    err.code = text.includes('INSUFFICIENT') ? 'INSUFFICIENT' : 'SPEND_FAILED';
    throw err;
  }

  const json = await r.json();
  const srvSummary = json?.summary as any;
  if (srvSummary) {
    const next: SubscriptionSummary = { ...srvSummary, fetchedAt: new Date().toISOString() };
    this.setSummary(next);
    try {
      const userId = localStorage.getItem('user_id') || '';
      if (userId && (this.localDb as any)?.saveSubscription) {
        await (this.localDb as any).saveSubscription(userId, next);
      }
    } catch {}
  } else {
    await this.fetchSummary(token);
  }

  // optional: write to local history if available
  try {
    const userId = localStorage.getItem('user_id') || '';
    const addLocal = (this.localDb as any)?.addPointsHistory;
    if (userId && typeof addLocal === 'function') {
      await addLocal(userId, {
        id: extra?.requestId || `${Date.now()}`,
        opening: Number(json?.before ?? 0),
        spend: Number(json?.spent ?? cost),
        closing: Number(json?.after ?? 0),
        reason,
        location: extra?.location ?? null,
        question: extra?.question ?? null,      // ← keep locally too
        clientTs: extra?.clientTs ?? new Date().toISOString(),
        serverTs: new Date().toISOString()
      });
    }
  } catch {}

  return {
    before: Number(json?.before ?? 0),
    after:  Number(json?.after ?? 0),
    spent:  Number(json?.spent ?? cost),
    summary: this.snapshot as SubscriptionSummary
  };
}

  /** Server history (and refresh local cache if available). */
  // inside SubscriptionService class
// src/app/services/subscription.ts  (inside SubscriptionService)
// --- inside SubscriptionService (replace your getHistory) ---
async getHistory(limit = 50, jwt?: string): Promise<any[]> {
  const token = this.resolveToken(jwt);
  if (!token) throw new Error('Missing auth token');

  const url = `${environment.apiBase}/points/history?limit=${encodeURIComponent(String(limit))}`;
  const r = await fetch(url, {
    method: 'GET',
    headers: { 'Authorization': `Bearer ${token}` },
    credentials: 'include'
  });

  if (!r.ok) {
    const text = await r.text().catch(() => '');
    throw new Error(text || `HTTP ${r.status}`);
  }

  const raw = await r.json();
  const items = this.normalizeHistory(raw);   // <- map shapes defensively

  // Write to local cache (replace all if helper exists)
  try {
    const userId = localStorage.getItem('user_id') || '';
    const api: any = this.localDb as any;
    if (userId) {
      if (typeof api.replacePointsHistory === 'function') {
        await api.replacePointsHistory(userId, items);
      } else if (typeof api.addPointsHistory === 'function') {
        for (const it of items) await api.addPointsHistory(userId, it);
      }
    }
  } catch {}

  return items;
}
/** Update only pointsBalance in the store (no fetch, no subscription changes). */
updatePointsBalanceOnly(nextBalance: number): void {
  if (!Number.isFinite(nextBalance)) return;

  const curr = this._summary$.value;

  // If summary not loaded yet, create a minimal free summary so UI has a store.
  if (!curr) {
    const base = this.buildFreeSummary();
    this.setSummary({ ...base, pointsBalance: Math.max(0, Math.floor(nextBalance)) });
    return;
  }

  // If unchanged, skip emitting
  if ((curr.pointsBalance ?? 0) === nextBalance) return;

  this.setSummary({
    ...curr,
    pointsBalance: Math.max(0, Math.floor(nextBalance)),
    fetchedAt: new Date().toISOString(), // optional: keeps "fresh" semantics
  });
}

// Map snake_case / variant keys coming from API
private normalizeHistory(raw: any) {
  const arr =
    Array.isArray(raw) ? raw :
    Array.isArray(raw?.items) ? raw.items :
    Array.isArray(raw?.data) ? raw.data : [];

  return arr.map((it: any) => {
    const opening =
      it.opening ?? it.opening_balance ?? it.openingBalance ?? it.before ?? 0;

    const spendRaw = it.spend ?? it.cost ?? it.delta ?? 0;
    const spend = typeof spendRaw === 'number'
      ? (spendRaw < 0 ? Math.abs(spendRaw) : spendRaw)
      : Number(spendRaw || 0);

    const closing =
      it.closing ?? it.closing_balance ?? it.closingBalance ?? it.after ?? 0;

    const serverTs =
      it.serverTs ?? it.server_ts ?? it.ts ?? it.created_at ?? it.createdAt ?? null;

    const clientTs = it.clientTs ?? it.client_ts ?? null;

    return {
      id: it.id ?? it.requestId ?? it.request_id ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      opening: Number(opening) || 0,
      spend: Number(spend) || 0,
      closing: Number(closing) || 0,
      reason: it.reason ?? it.source ?? 'spend',
      location: it.location ?? null,
      question: it.question ?? null,
      clientTs,
      serverTs
    };
    
  });
}

}


// -------------------------------------------------------------------
// HOW TO USE ANYWHERE (example snippets)
// -------------------------------------------------------------------

// A) Reactive in any component:
// --------------------------------
// import { Component, inject } from '@angular/core';
// import { SubscriptionService } from '../services/subscription.service';
// export class AnyComponent {
//   private subs = inject(SubscriptionService);
//   pointsBalance$ = this.subs.pointsBalance$; // async pipe in template
//   points$        = this.subs.points$;
//   async ngOnInit() {
//     await this.subs.ensureFresh(); // refresh once on enter
//   }
// }

// B) Imperative (e.g., inside a click handler):
// ---------------------------------------------
// const { points, pointsBalance } = await this.subs.getPointsInfo();
// console.log(points, pointsBalance);

// C) In your existing loadSubscriptionSummary (optional 1-liner):
// ---------------------------------------------------------------
// after: const result = await this.subscriptionApi.fetchSummary(token);
// NOTE: fetchSummary() already sets the store, so no extra call needed.
// If you prefer explicit, you can still do:
// this.subscriptionApi.setSummary(result);
// In any component/service
// const subs = inject(SubscriptionService);

// // Before sending a message
// const cost = 2;
// try {
//   await subs.spendPoints(cost, {
//     reason: 'ai_message',
//     userId: localStorage.getItem('user_id') || undefined,
//     server: false,           // set true when backend /points/spend exists
//     rollbackOnFail: true
//   });
//   // proceed with action
// } catch (e: any) {
//   if (e?.code === 'INSUFFICIENT') {
//     // open upgrade modal
//   } else {
//     // toast error
//   }
// }
