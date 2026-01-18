// src/app/app.component.ts
import { Component, AfterViewInit, OnDestroy, OnInit } from '@angular/core';
import { NgIf } from '@angular/common';
import { IonApp, IonRouterOutlet } from '@ionic/angular/standalone';
import { SettingsCacheService } from './services/settings-cache.service';
import {
  Router,
  NavigationStart,
  NavigationEnd,
  GuardsCheckStart,
  NavigationCancel,
  NavigationError
} from '@angular/router';
import { StartupPrefetchService } from './services/startup-prefetch.service';
import { StorageInitService } from './services/storage-init.service';
import { SplashScreen } from '@capacitor/splash-screen';

import { IntroSplashComponent } from '../shared/intro-splash/intro-splash.component';

// Cosmic loader imports
import { Subscription } from 'rxjs';
import { CosmicLoaderService } from '../shared/cosmic-loader/cosmic-loader.service';
import { CosmicProgressComponent } from '../shared/cosmic-loader/cosmic-progress.component';

// Device detection
import { DeviceService } from './services/device.service';

// ⭐ Asset caching service (your new feature)
import { AssetCacheService } from './services/asset-cache.service';
import { StatusBar, Style } from '@capacitor/status-bar';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    IonApp,
    IonRouterOutlet,
    IntroSplashComponent,
    NgIf,
    CosmicProgressComponent,
  ],
  template: `
    <!-- Lottie intro animation -->
    <app-intro-splash *ngIf="showIntro" (finished)="hideIntro()"></app-intro-splash>

    <ion-app [class.blur-under-intro]="showIntro">
      <ion-router-outlet></ion-router-outlet>
      <cosmic-progress></cosmic-progress>
    </ion-app>
  `,
  styles: [`
    .blur-under-intro { filter: blur(1.5px); }
  `]
})
export class AppComponent implements OnInit, AfterViewInit, OnDestroy {
  private mo?: MutationObserver;
  private resizeHandler = () => this.updateAutoContrast();
  private onVisibilityChange!: () => void;
  ready = false;

  private navSub?: Subscription;

  showIntro = true;

  constructor(
    private router: Router,
    private prefetch: StartupPrefetchService,
    private storageInit: StorageInitService,
    private loader: CosmicLoaderService,
    private device: DeviceService,
    private assetCache: AssetCacheService ,  // ⭐ injected,
    private settingsCache: SettingsCacheService
  ) {

    // ========== Navigation logs ==========
    this.router.events.subscribe(e => {
      if (e instanceof NavigationStart)  console.log('▶️ NavStart to', e.url);
      if (e instanceof GuardsCheckStart) console.log('🛡️ GuardsCheckStart', e.url);
      if (e instanceof NavigationCancel) console.log('⛔ NavCancel', e.reason);
      if (e instanceof NavigationEnd)    console.log('✅ NavEnd at', e.urlAfterRedirects);
    });

    // ========== Auto contrast on route change ==========
    this.router.events.subscribe(e => {
      if (e instanceof NavigationEnd) {
        requestAnimationFrame(() => this.updateAutoContrast());
      }
    });

    // ========== Cosmic loader global show/hide ==========
    this.navSub = this.router.events.subscribe(e => {
      if (e instanceof NavigationStart) {
        this.loader.show(200);
      }
      if (e instanceof NavigationEnd || e instanceof NavigationCancel || e instanceof NavigationError) {
        this.loader.hide();
      }
    });
  }
async ngOnInit() {
  // Show global loader for at least ~1.5s on first launch
  this.loader.show(1500);

  try {
    await SplashScreen.hide();

    await StatusBar.setOverlaysWebView({ overlay: false });
    await StatusBar.setStyle({ style: Style.Dark });
    await StatusBar.setBackgroundColor({ color: '#020312' });
  } catch {}

  this.settingsCache.sync('IN');

  this.storageInit.init()
    .then(() => {
      const path = window.location.pathname || '';

      // ✅ OAuth popup: short intro + short loader
      if (path.startsWith('/oauth/')) {
        console.log('✅ OAuth callback detected. Skipping bootstrap redirect:', path);

        this.prefetch.run().catch(console.warn);

        setTimeout(() => {
          this.hideIntro();
          this.loader.hide();   // 👈 release startup loader
        }, 500);

        return;
      }

      const profile = localStorage.getItem('guest_profile');
      const platform = this.device.getPlatformType();

      if (!profile) {
        this.router.navigateByUrl('/landing-start', { replaceUrl: true });
      } else {
        this.routeByPlatformAfterBootstrap(platform);
      }

      this.prefetch.run().catch(console.warn);

      this.onVisibilityChange = () => {
        if (document.visibilityState === 'visible') {
          this.prefetch.run().catch(() => {});
        }
      };
      document.addEventListener('visibilitychange', this.onVisibilityChange);

      // 👇 intro + loader end together after ~1.5–2s
      setTimeout(() => {
        this.hideIntro();
        this.loader.hide();   // 👈 IMPORTANT: balance the show(1500)
      }, 1500);
    })
    .catch(err => {
      console.error('Storage init failed:', err);

      const path = window.location.pathname || '';
      if (path.startsWith('/oauth/')) {
        console.log('✅ OAuth callback detected. Skipping bootstrap redirect (catch):', path);

        setTimeout(() => {
          this.hideIntro();
          this.loader.hide();   // 👈 also hide on error path
        }, 500);

        return;
      }

      const profile = localStorage.getItem('guest_profile');
      const platform = this.device.getPlatformType();

      if (!profile) {
        this.router.navigateByUrl('/landing-start', { replaceUrl: true });
      } else {
        this.routeByPlatformAfterBootstrap(platform);
      }

      setTimeout(() => {
        this.hideIntro();
        this.loader.hide();     // 👈 hide after intro even if init failed
      }, 1500);
    });

  // asset cache…
  console.log("⚡ [ASSET CACHE] Starting background image download...");
  try {
    await this.assetCache.init();
    console.log("✅ [ASSET CACHE] Completed");
  } catch (error) {
    console.error("❌ [ASSET CACHE] Failed:", error);
  }

  this.ready = true;
}

  /**
   * Centralised platform-based routing
   */
  private routeByPlatformAfterBootstrap(platform: string) {
    if (platform === 'mobile-app') {
      this.router.navigateByUrl('/home', { replaceUrl: true });
      return;
    }

    if (platform === 'mobile-browser') {
      this.router.navigateByUrl('/landing-start', { replaceUrl: true });
      return;
    }

    if (platform === 'pwa' || platform === 'desktop-browser') {
      const proceed = window.confirm(
        'SohumAstro AI works best in our mobile app or on a mobile browser.\n\n' +
        'Do you want to open the website version now?'
      );

      if (proceed) {
        window.location.href = 'https://sohumastroai.com/';
      }
      return;
    }

    this.router.navigateByUrl('/assistant', { replaceUrl: true });
  }

  ngAfterViewInit(): void {
    this.updateAutoContrast();
    window.addEventListener('resize', this.resizeHandler, { passive: true });

    this.mo = new MutationObserver(() => this.updateAutoContrast());
    this.mo.observe(document.body, { childList: true, subtree: true, attributes: false });
  }

  ngOnDestroy(): void {
    window.removeEventListener('resize', this.resizeHandler);
    this.mo?.disconnect();
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.navSub?.unsubscribe();
  }

  hideIntro() {
    this.showIntro = false;
  }

  // ========== Auto Contrast System ==========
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
        el.style.color = '#fff';
      }
    });
  }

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
    return (bg.includes('rgba') && bg.endsWith(', 0)')) || bg === 'transparent';
  }

  private parseRGB(bg: string): [number, number, number] | null {
    const m = bg.match(/\d+,\s*\d+,\s*\d+/);
    if (!m) return null;
    const parts = m[0].split(',').map(x => parseInt(x.trim(), 10));
    return [parts[0], parts[1], parts[2]];
  }
}
