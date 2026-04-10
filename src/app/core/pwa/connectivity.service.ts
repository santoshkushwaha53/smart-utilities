import {
  Injectable,
  PLATFORM_ID,
  inject,
  signal,
  OnDestroy,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

/**
 * ConnectivityService
 *
 * "Always available" connectivity model:
 *  - online/offline derived from browser events (no polling).
 *  - On reconnect: one real fetch to verify actual connectivity
 *    (navigator.onLine can be true but network unreachable).
 *  - Exponential back-off for failed reconnect probes.
 *  - All timers pause when the tab is hidden (visibilitychange).
 *  - Exposes online$ signal for UI and action-queue consumption.
 *
 * Back-off schedule (seconds): 1, 2, 4, 8, 16, 30, 30, 30…
 * Max delay: 30 s. Stops probing when tab goes hidden.
 */
@Injectable({ providedIn: 'root' })
export class ConnectivityService implements OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);

  /** True when the app has confirmed network access. */
  readonly online = signal(true);

  private probeTimer: ReturnType<typeof setTimeout> | null = null;
  private backOffIndex = 0;
  private readonly backOffDelays = [1, 2, 4, 8, 16, 30]; // seconds

  private readonly boundOnline       = this.handleOnline.bind(this);
  private readonly boundOffline      = this.handleOffline.bind(this);
  private readonly boundVisibility   = this.handleVisibility.bind(this);

  constructor() {
    if (!isPlatformBrowser(this.platformId)) return;

    this.online.set(navigator.onLine);

    window.addEventListener('online',  this.boundOnline);
    window.addEventListener('offline', this.boundOffline);
    document.addEventListener('visibilitychange', this.boundVisibility);
  }

  ngOnDestroy(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    window.removeEventListener('online',  this.boundOnline);
    window.removeEventListener('offline', this.boundOffline);
    document.removeEventListener('visibilitychange', this.boundVisibility);
    this.cancelProbe();
  }

  // ── Handlers ───────────────────────────────────────────────────────────────

  private handleOnline(): void {
    // navigator.onLine fired — but verify with a real request before trusting.
    this.scheduleProbe(0);
  }

  private handleOffline(): void {
    this.cancelProbe();
    this.online.set(false);
    this.backOffIndex = 0;
  }

  private handleVisibility(): void {
    if (document.hidden) {
      // Tab hidden: cancel pending probe to save CPU/battery.
      this.cancelProbe();
    } else if (!this.online()) {
      // Tab visible again and we're offline: try an immediate probe.
      this.scheduleProbe(0);
    }
  }

  // ── Probe logic ────────────────────────────────────────────────────────────

  private scheduleProbe(delayMs: number): void {
    this.cancelProbe();
    this.probeTimer = setTimeout(() => this.probe(), delayMs);
  }

  private async probe(): Promise<void> {
    this.probeTimer = null;

    // Don't probe if tab is hidden — waste of battery.
    if (document.hidden) return;

    try {
      const res = await fetch('/favicon.ico', {
        method: 'HEAD',
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
      });

      if (res.ok || res.status === 304) {
        this.online.set(true);
        this.backOffIndex = 0;
        return;
      }
    } catch {
      // Network still unreachable.
    }

    // Still offline — schedule next probe with back-off.
    if (!document.hidden) {
      const delaySec = this.backOffDelays[
        Math.min(this.backOffIndex, this.backOffDelays.length - 1)
      ];
      this.backOffIndex++;
      this.scheduleProbe(delaySec * 1000);
    }
  }

  private cancelProbe(): void {
    if (this.probeTimer !== null) {
      clearTimeout(this.probeTimer);
      this.probeTimer = null;
    }
  }
}
