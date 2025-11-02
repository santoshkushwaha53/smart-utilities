// src/app/app.component.ts
import { Component, AfterViewInit, OnDestroy, OnInit } from '@angular/core';
import { NgIf } from '@angular/common';
import { IonApp, IonRouterOutlet } from '@ionic/angular/standalone';
import { Router, NavigationStart, NavigationEnd, GuardsCheckStart, NavigationCancel, NavigationError } from '@angular/router';
import { StartupPrefetchService } from './services/startup-prefetch.service';
import { StorageInitService } from './services/storage-init.service';
import { SplashScreen } from '@capacitor/splash-screen';

import { IntroSplashComponent } from '../shared/intro-splash/intro-splash.component';

// ⬇️ NEW: cosmic loader imports
import { Subscription } from 'rxjs';
import { CosmicLoaderService } from '../shared/cosmic-loader/cosmic-loader.service';
import { CosmicProgressComponent } from '../shared/cosmic-loader/cosmic-progress.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    IonApp,
    IonRouterOutlet,
    IntroSplashComponent,
    NgIf,
    // ⬇️ NEW: mount the cosmic progress component globally
    CosmicProgressComponent,
  ],
  template: `
    <!-- Lottie intro (auto-hides on complete) -->
    <app-intro-splash *ngIf="showIntro" (finished)="hideIntro()"></app-intro-splash>

    <ion-app [class.blur-under-intro]="showIntro">
      <ion-router-outlet></ion-router-outlet>
      <!-- ⬇️ NEW: global loader overlay -->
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

  // ⬇️ NEW: keep a dedicated subscription for loader-router wiring
  private navSub?: Subscription;

  showIntro = true;

  constructor(
    private router: Router,
    private prefetch: StartupPrefetchService,
    private storageInit: StorageInitService,
    // ⬇️ NEW: inject cosmic loader
    private loader: CosmicLoaderService
  ) {
    // existing logs
    this.router.events.subscribe(e => {
      if (e instanceof NavigationStart)  console.log('▶️ NavStart to', e.url);
      if (e instanceof GuardsCheckStart) console.log('🛡️ GuardsCheckStart', e.url);
      if (e instanceof NavigationCancel) console.log('⛔ NavCancel', e.reason);
      if (e instanceof NavigationEnd)    console.log('✅ NavEnd at', e.urlAfterRedirects);
    });

    // existing contrast updater
    this.router.events.subscribe(e => {
      if (e instanceof NavigationEnd) requestAnimationFrame(() => this.updateAutoContrast());
    });

    // ⬇️ NEW: show loader on navigation start, hide on end/cancel/error
   this.navSub = this.router.events.subscribe(e => {
  if (e instanceof NavigationStart) this.loader.show(200); // ⬅️ min 0.2s for nav/cached pages
  if (e instanceof NavigationEnd || e instanceof NavigationCancel || e instanceof NavigationError) {
    this.loader.hide();
  }
});

  }

  async ngOnInit() {
    try { await SplashScreen.hide(); } catch {}

    this.storageInit.init()
      .then(() => {
        const profile = localStorage.getItem('guest_profile');
        if (profile) this.router.navigateByUrl('/home');
        else this.router.navigateByUrl('/guest-details');

        this.prefetch.run().catch(console.warn);

        this.onVisibilityChange = () => {
          if (document.visibilityState === 'visible') this.prefetch.run().catch(() => {});
        };
        document.addEventListener('visibilitychange', this.onVisibilityChange);

        setTimeout(() => this.hideIntro(), 2000);
      })
      .catch(err => {
        console.error('Storage init failed:', err);
        const profile = localStorage.getItem('guest_profile');
        if (profile) this.router.navigateByUrl('/home');
        else this.router.navigateByUrl('/guest-details');
        setTimeout(() => this.hideIntro(), 2000);
      });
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
    // ⬇️ NEW: clean up router-Loader subscription
    this.navSub?.unsubscribe();
  }

  hideIntro() { this.showIntro = false; }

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
