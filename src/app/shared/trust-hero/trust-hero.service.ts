import { Injectable } from "@angular/core";
import { BehaviorSubject } from "rxjs";
import type { TrustHeroConfig } from "./trust-hero.component";

@Injectable({ providedIn: "root" })
export class TrustHeroService {
  private _override$ = new BehaviorSubject<TrustHeroConfig | null>(null);

  /** Current override stream (null = no override) */
  readonly override$ = this._override$.asObservable();

  /** Snapshot getter (used by hero) */
  get current(): TrustHeroConfig | null {
    return this._override$.value;
  }

  /** Set/override the hero config */
  set(cfg: TrustHeroConfig) {
    this._override$.next(cfg);
  }

  /** Clear override → route config takes over */
  clear() {
    this._override$.next(null);
  }
}
