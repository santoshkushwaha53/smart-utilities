import {
  Injectable,
  PLATFORM_ID,
  inject,
  signal,
  computed,
  OnDestroy,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

/**
 * PwaService
 *
 * Responsibilities:
 *  - Register /sw.js and handle its lifecycle.
 *  - Capture the beforeinstallprompt event so the app can show its own
 *    install UI at the right moment.
 *  - Detect when a new SW version is waiting and expose it to the UI.
 *  - Let the UI trigger skipWaiting → reload for zero-disruption updates.
 *  - Clear the pages cache on logout (auth-safe).
 *
 * No polling. All state is event-driven.
 */
@Injectable({ providedIn: 'root' })
export class PwaService implements OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);

  /** True once the service worker is registered. */
  readonly swRegistered = signal(false);

  /** True when a new SW version is installed and waiting. */
  readonly updateAvailable = signal(false);

  /** True when the browser has fired beforeinstallprompt. */
  readonly canInstall = signal(false);

  /** The platform this session is on — for platform-specific UI. */
  readonly platform = computed<'ios' | 'android' | 'windows' | 'other'>(() => {
    if (!isPlatformBrowser(this.platformId)) return 'other';
    const ua = navigator.userAgent;
    if (/iphone|ipad|ipod/i.test(ua)) return 'ios';
    if (/android/i.test(ua)) return 'android';
    if (/windows/i.test(ua)) return 'windows';
    return 'other';
  });

  /** True when the current device can either install directly or needs guided iOS steps. */
  readonly canOfferInstall = computed(() => {
    return this.isInstalled() || this.canInstall() || this.platform() === 'ios';
  });

  /** User-facing CTA label that matches the current platform. */
  readonly installButtonLabel = computed(() => {
    if (this.isInstalled()) return 'Installed';
    if (this.platform() === 'ios') return 'Add to Home Screen';
    return 'Install App';
  });

  /** Short helper text that explains the install path on this platform. */
  readonly installHelperText = computed(() => {
    if (this.isInstalled()) {
      return 'SmartUtilitiesAI is already installed and ready for faster private-call access.';
    }

    if (this.platform() === 'ios') {
      return 'On iPhone and iPad, tap Share in Safari, then choose Add to Home Screen.';
    }

    if (this.canInstall()) {
      return 'Tap Install App to open the native browser install prompt.';
    }

    return 'Install becomes available when the browser marks this site as PWA-installable.';
  });

  /** True when running as an installed PWA (standalone mode). */
  readonly isInstalled = computed(() => {
    if (!isPlatformBrowser(this.platformId)) return false;
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true
    );
  });

  private deferredPrompt: BeforeInstallPromptEvent | null = null;
  private registration: ServiceWorkerRegistration | null = null;

  private readonly boundPromptListener  = this.onBeforeInstallPrompt.bind(this);
  private readonly boundAppInstalled    = this.onAppInstalled.bind(this);

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      this.init();
    }
  }

  // ── Public API ─────────────────────────────────────────────────────────────

  /** Trigger the browser-native install prompt. Returns outcome. */
  async promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
    if (!this.deferredPrompt) return 'unavailable';

    this.deferredPrompt.prompt();
    const { outcome } = await this.deferredPrompt.userChoice;
    this.deferredPrompt = null;
    this.canInstall.set(false);
    return outcome as 'accepted' | 'dismissed';
  }

  /**
   * Tell the waiting SW to skip waiting, then reload.
   * Called when user clicks "Update now" in the update banner.
   */
  applyUpdate(): void {
    if (!this.registration?.waiting) return;

    const channel = new MessageChannel();
    channel.port1.onmessage = () => window.location.reload();

    this.registration.waiting.postMessage(
      { type: 'skip-waiting' },
      [channel.port2]
    );

    // Fallback: reload after 2 s if message port never responds
    setTimeout(() => window.location.reload(), 2000);
  }

  /**
   * Call on logout. Evicts the pages cache so no auth'd HTML snapshots remain.
   */
  clearSensitiveCache(): void {
    const sw = navigator.serviceWorker?.controller;
    if (!sw) return;

    const channel = new MessageChannel();
    sw.postMessage({ type: 'clear-sensitive-cache' }, [channel.port2]);
  }

  ngOnDestroy(): void {
    window.removeEventListener('beforeinstallprompt', this.boundPromptListener);
    window.removeEventListener('appinstalled', this.boundAppInstalled);
  }

  // ── Private ────────────────────────────────────────────────────────────────

  private init(): void {
    window.addEventListener('beforeinstallprompt', this.boundPromptListener);
    window.addEventListener('appinstalled', this.boundAppInstalled);

    this.registerSW();
  }

  private async registerSW(): Promise<void> {
    if (!('serviceWorker' in navigator)) return;

    try {
      const reg = await navigator.serviceWorker.register('/sw.js', {
        scope: '/',
        // updateViaCache: 'none' → browser always revalidates sw.js itself
        updateViaCache: 'none',
      });

      this.registration = reg;
      this.swRegistered.set(true);

      // A new SW already waiting on first load (e.g. hard reload during update)
      if (reg.waiting) {
        this.updateAvailable.set(true);
      }

      // New SW installed while user is on the page
      reg.addEventListener('updatefound', () => this.onUpdateFound(reg));

      // Check for a new version every time the user navigates to a page
      // (visibility-aware — don't check when tab is hidden)
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        // Only reload automatically if no user-visible content is at risk.
        // We don't auto-reload here; the update banner handles it explicitly.
      });

      // Periodic update check (once per page load, not on a timer)
      await reg.update().catch(() => null);

    } catch {
      // SW registration silently fails in non-HTTPS or private browsing on Firefox.
      // App still works fully — just no offline support.
    }
  }

  private onUpdateFound(reg: ServiceWorkerRegistration): void {
    const newWorker = reg.installing;
    if (!newWorker) return;

    newWorker.addEventListener('statechange', () => {
      if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
        // A new version is ready. The old SW is still active.
        this.updateAvailable.set(true);
      }
    });
  }

  private onBeforeInstallPrompt(event: Event): void {
    // Prevent the mini-info bar from appearing automatically on Android Chrome.
    // We show our own install UI.
    event.preventDefault();
    this.deferredPrompt = event as BeforeInstallPromptEvent;
    this.canInstall.set(true);
  }

  private onAppInstalled(): void {
    this.deferredPrompt = null;
    this.canInstall.set(false);
  }
}

/** Minimal interface for the non-standard BeforeInstallPromptEvent. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: string }>;
}
