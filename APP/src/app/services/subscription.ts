import { Injectable } from '@angular/core';
import { BehaviorSubject, map, Observable } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class SubscriptionService {
  // default: not subscribed → landing shows
  private readonly _sub$ = new BehaviorSubject<boolean>(false);

  isSubscribed$ = this._sub$.asObservable();
  isSubscribed(): boolean { return this._sub$.value; }

  // call this after successful purchase
  setSubscribed(v: boolean) { this._sub$.next(v); }
}
