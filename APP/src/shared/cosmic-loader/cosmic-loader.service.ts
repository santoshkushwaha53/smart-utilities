import { Injectable } from '@angular/core';
import { BehaviorSubject, Subject } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class CosmicLoaderService {
  /** Default mins (HTTP uses this unless overridden) */
  private readonly minDuration = 1000;    // 1s
  private readonly maxDuration = 30000;   // 30s

  private refCount = 0;
  private firstShownAt = 0;
  private sessionMin = this.minDuration;  // ⬅️ per-session min
  private showTimer: any | null = null;
  private maxTimer: any | null = null;
   // 👇 was 60 before
  private readonly showDebounce = 0;      // show immediately

  private readonly _visible$ = new BehaviorSubject<boolean>(false);
  readonly visible$ = this._visible$.asObservable();

  readonly timedOut$ = new Subject<void>();

  /** Optional per-call minimum (ms). Example: show(200) for quick navs */
  show(minMs?: number): void {
    this.refCount++;
    if (this.refCount === 1) {
      // lock the session min for this visible period
      this.sessionMin = Math.max(0, minMs ?? this.minDuration);

      if (this.showTimer) clearTimeout(this.showTimer);
      this.showTimer = setTimeout(() => {
        this.firstShownAt = Date.now();
        this._visible$.next(true);
        if (this.maxTimer) clearTimeout(this.maxTimer);
        this.maxTimer = setTimeout(() => this.forceHide(), this.maxDuration);
      }, this.showDebounce);
    }
  }

  hide(): void {
    if (this.refCount > 0) this.refCount--;
    if (this.refCount === 0) {
      const elapsed = Date.now() - this.firstShownAt;
      const waitMore = Math.max(0, this.sessionMin - elapsed);

      if (this.showTimer) { clearTimeout(this.showTimer); this.showTimer = null; }

      setTimeout(() => { if (this.refCount === 0) this.doHide(); }, waitMore);
    }
  }

  async run<T>(task: Promise<T>): Promise<T> {
    this.show();
    try { return await task; } finally { this.hide(); }
  }

  /** Run with a custom minimum visible duration (e.g., 200ms) */
  async runWithMin<T>(minMs: number, task: Promise<T>): Promise<T> {
    this.show(minMs);
    try { return await task; } finally { this.hide(); }
  }

  private doHide() {
    if (this.maxTimer) { clearTimeout(this.maxTimer); this.maxTimer = null; }
    this._visible$.next(false);
    this.firstShownAt = 0;
    this.sessionMin = this.minDuration; // reset for next session
  }

  private forceHide() {
    this.refCount = 0;
    this.doHide();
    this.timedOut$.next();
  }
}
