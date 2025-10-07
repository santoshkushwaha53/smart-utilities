// src/app/app.component.ts
import { Component, AfterViewInit, OnDestroy, OnInit } from '@angular/core';
import { IonApp, IonRouterOutlet } from '@ionic/angular/standalone';
import { Router, NavigationStart, NavigationEnd, GuardsCheckStart, NavigationCancel } from '@angular/router';
import { StartupPrefetchService } from './services/startup-prefetch.service';
import { StorageInitService } from './services/storage-init.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [IonApp, IonRouterOutlet],
  template: `<ion-app><ion-router-outlet /></ion-app>`
})
export class AppComponent implements OnInit, AfterViewInit, OnDestroy {
  private mo?: MutationObserver;
  private resizeHandler = () => this.updateAutoContrast();
  private onVisibilityChange!: () => void;

  constructor(
    private router: Router,
    private prefetch: StartupPrefetchService,
    private storageInit: StorageInitService      // 🔹 added
  ) {
    // keep your logs intact
    this.router.events.subscribe(e => {
      if (e instanceof NavigationStart)  console.log('▶️ NavStart to', e.url);
      if (e instanceof GuardsCheckStart) console.log('🛡️ GuardsCheckStart', e.url);
      if (e instanceof NavigationCancel) console.log('⛔ NavCancel', e.reason);
      if (e instanceof NavigationEnd)    console.log('✅ NavEnd at', e.urlAfterRedirects);
    });

    // Re-run after each successful navigation
    this.router.events.subscribe(e => {
      if (e instanceof NavigationEnd) {
        // small delay to allow page to render
        requestAnimationFrame(() => this.updateAutoContrast());
      }
    });
  }

  ngOnInit() {
    // 🔹 Ensure storage is initialized BEFORE any code uses it
    // Safe to call multiple times; it will no-op after the first success.
    this.storageInit.init()
      .then(() => {
        // ---- Your existing navigation logic ----
        const profile = localStorage.getItem('guest_profile');
        if (profile) {
          this.router.navigateByUrl('/home');
        } else {
          this.router.navigateByUrl('/guest-details');
        }

        // ---- Prefetch horoscope data on app start (non-blocking) ----
        // Rate-limited inside StartupPrefetchService.
        this.prefetch.run().catch(console.warn);

        // ---- Refresh when app/tab becomes visible again ----
        this.onVisibilityChange = () => {
          if (document.visibilityState === 'visible') {
            // storage already initialized; just rerun prefetch guard
            this.prefetch.run().catch(() => {});
          }
        };
        document.addEventListener('visibilitychange', this.onVisibilityChange);
      })
      .catch(err => {
        console.error('Storage init failed:', err);
        // App can still run, but local cache will be unavailable.
        // Keep your existing navigation logic so the UI continues:
        const profile = localStorage.getItem('guest_profile');
        if (profile) this.router.navigateByUrl('/home');
        else this.router.navigateByUrl('/guest-details');
      });
  }

  ngAfterViewInit(): void {
    // Initial run
    this.updateAutoContrast();

    // Re-run on resize (layout/background may change)
    window.addEventListener('resize', this.resizeHandler, { passive: true });

    // Observe DOM changes (new components, async content)
    this.mo = new MutationObserver(() => this.updateAutoContrast());
    this.mo.observe(document.body, { childList: true, subtree: true, attributes: false });
  }

  ngOnDestroy(): void {
    window.removeEventListener('resize', this.resizeHandler);
    this.mo?.disconnect();
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
  }

  /**
   * Finds all elements that need contrast and sets color to black/white
   * based on computed background brightness of their nearest container.
   */
  private updateAutoContrast(): void {
    const nodes: HTMLElement[] = Array.from(
      document.querySelectorAll<HTMLElement>('.dynamic-text, [autoContrast]')
    );

    nodes.forEach(el => {
      try {
        const bg = this.getEffectiveBackgroundColor(el);
        const rgb = this.parseRGB(bg) ?? [255, 255, 255];
        const brightness = (rgb[0] * 299 + rgb[1] * 587 + rgb[2] * 114) / 1000;
        el.style.color = brightness > 128 ? '#000' : '#fff';
      } catch {
        // fallback
        el.style.color = '#fff';
      }
    });
  }

  /**
   * Walk up the DOM to find the first ancestor with a non-transparent background-color.
   * Falls back to body background or #fff.
   */
  private getEffectiveBackgroundColor(el: HTMLElement): string {
    let node: HTMLElement | null = el;
    while (node && node !== document.documentElement) {
      const cs = getComputedStyle(node);
      const bg = cs.backgroundColor;
      if (bg && !this.isTransparent(bg)) return bg;
      node = node.parentElement;
    }
    const bodyBg = getComputedStyle(document.body).backgroundColor;
    return this.isTransparent(bodyBg) ? 'rgb(255,255,255)' : bodyBg;
  }

  private isTransparent(bg: string): boolean {
    // rgba(0,0,0,0) or transparent keyword
    return (bg.includes('rgba') && bg.endsWith(', 0)')) || bg === 'transparent';
  }

  private parseRGB(bg: string): [number, number, number] | null {
    // handles rgb(a) strings
    const m = bg.match(/\d+,\s*\d+,\s*\d+/);
    if (!m) return null;
    const parts = m[0].split(',').map(x => parseInt(x.trim(), 10));
    return [parts[0], parts[1], parts[2]];
  }
}
// src/app/services/storage-init.service.ts