// src/app/pages/home/home.ts
import { Component, OnInit, AfterViewInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { HttpClient, HttpClientModule } from '@angular/common/http';
import { switchMap, map, catchError, of, tap } from 'rxjs';

import { DeviceService } from '../../services/device.service';
import { ApkUploadService, ApkInfo } from '../../services/apk-upload.service';
import { environment } from '../../../environments/environment';
import { GeoService } from '../../services/geo.service';

/* ───────────── Pricing models ───────────── */

interface PlanFeatureBullet { icon: string; label: string; }

interface SubscriptionPlan {
  id: number;
  plan_code: string;
  display_name: string;
  tagline: string | null;
  tier?: string;
  horoscope_scope?: string;
  billing_period: 'none' | 'weekly' | 'monthly' | 'yearly' | string;
  base_price_usd: string;
  local_price: string;
  currency_code: string;
  monthly_points: number;
  daily_points?: number;
  rollover_cap?: number;
  max_profiles?: number;
  is_ad_free?: boolean;
  is_active: boolean;
  is_most_popular: boolean;
  sort_order?: number;
  region_band?: string;
  country_code?: string | null;
  feature_bullets?: PlanFeatureBullet[];
}

class PricingPlanVM implements SubscriptionPlan {
  // Required – use definite assignment (!) because we set them in ctor
  id!: number;
  plan_code!: string;
  display_name!: string;
  tagline!: string | null;
  billing_period!: 'none' | 'weekly' | 'monthly' | 'yearly' | string;
  base_price_usd!: string;
  local_price!: string;
  currency_code!: string;
  monthly_points!: number;
  is_active!: boolean;
  is_most_popular!: boolean;

  // Optional/extra API fields
  daily_points?: number;
  rollover_cap?: number;
  max_profiles?: number;
  is_ad_free?: boolean;
  sort_order?: number;
  region_band?: string;
  country_code?: string | null;
  feature_bullets?: PlanFeatureBullet[];
  horoscope_scope?: string;
  tier?: string;

  // choose local vs base depending on country
  private _useLocalPrice: boolean;

  constructor(src: SubscriptionPlan, opts?: { useLocalPrice?: boolean }) {
    // Explicit assignment + safe defaults (fixes TS2564 with strict mode)
    this.id = src.id;
    this.plan_code = src.plan_code ?? '';
    this.display_name = src.display_name ?? '';
    this.tagline = src.tagline ?? null;
    this.billing_period = src.billing_period ?? 'monthly';
    this.base_price_usd = src.base_price_usd ?? '0';
    this.local_price = src.local_price ?? '0';
    this.currency_code = src.currency_code ?? 'USD';
    this.monthly_points = src.monthly_points ?? 0;
    this.is_active = src.is_active ?? true;
    this.is_most_popular = src.is_most_popular ?? false;

    this.daily_points = src.daily_points;
    this.rollover_cap = src.rollover_cap;
    this.max_profiles = src.max_profiles;
    this.is_ad_free = src.is_ad_free;
    this.sort_order = src.sort_order;
    this.region_band = src.region_band;
    this.country_code = src.country_code;
    this.feature_bullets = src.feature_bullets ?? [];
    this.horoscope_scope = src.horoscope_scope;
    this.tier = src.tier;

    this._useLocalPrice = opts?.useLocalPrice ?? true;
  }

  get numericPrice(): number {
    const raw = this._useLocalPrice ? (this.local_price || '0') : (this.base_price_usd || '0');
    const n = Number(raw);
    return Number.isNaN(n) ? 0 : n;
  }

  get currencySymbol(): string {
    if (!this._useLocalPrice) return '$'; // non-IN -> USD
    switch ((this.currency_code || '').toUpperCase()) {
      case 'USD': return '$';
      case 'INR': return '₹';
      case 'MYR': return 'RM';
      case 'SGD': return 'S$';
      case 'EUR': return '€';
      case 'GBP': return '£';
      default: return '$';
    }
  }

  get billingSuffix(): string {
    switch (this.billing_period) {
      case 'none': return 'forever';
      case 'weekly': return '/week';
      case 'monthly': return '/month';
      case 'yearly': return '/year';
      default: return '';
    }
  }

  get priceLabel(): string {
    if (this.numericPrice === 0) return `${this.currencySymbol}0`;
    const rounded = Math.round(this.numericPrice);
    if (Math.abs(this.numericPrice - rounded) < 0.0001) return `${this.currencySymbol}${rounded}`;
    return `${this.currencySymbol}${this.numericPrice.toFixed(2)}`;
  }

  get ctaLabel(): string {
    if (this.billing_period === 'none' || this.plan_code === 'COSMIC_VISITOR_FREE') return 'Start Free';
    if (this.billing_period === 'yearly') return 'Become Elite';
    return 'Go Pro';
  }

  get pointsLabel(): string | null {
    return this.monthly_points && this.monthly_points > 0 ? `${this.monthly_points} Cosmic Points` : null;
  }
}

/* ───────────── Component ───────────── */

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, RouterModule, HttpClientModule],
  templateUrl: './home.html',
  styleUrls: ['./home.scss'],
})
export class HomeComponent implements OnInit, AfterViewInit {
  private readonly webDemoUrl = 'https://m.sohumastroai.com/';
  isDownloadingApk = false;

  monthlyPoints: number | null = null;
  yearlyPoints: number | null = null;

  freePlan: PricingPlanVM | null = null;
  monthlyPlan: PricingPlanVM | null = null;
  yearlyPlan: PricingPlanVM | null = null;

  // kept for compat
  liteMonthlyPlans: PricingPlanVM[] = [];
   weeklyPlans: PricingPlanVM[] = [];  
  // all tiers
  monthlyPlans: PricingPlanVM[] = [];
  yearlyPlans: PricingPlanVM[] = [];

  // UI toggle
  activePeriod: 'weekly' | 'monthly' | 'yearly' = 'monthly';
  loadingPlans = false;

  // geo pricing
  private countryCode: string = 'IN';
  private useLocalPrice = true; // IN -> true, others -> false

  constructor(
    private router: Router,
    private device: DeviceService,
    private apkService: ApkUploadService,
    private http: HttpClient,
    private geoService: GeoService
  ) {}

  ngOnInit(): void { this.fetchPlansWithGeo(); }

  ngAfterViewInit() {
    const toggle = document.getElementById('nav-toggle');
    const menu = document.getElementById('nav-menu');
    if (!toggle || !menu) return;
    toggle.addEventListener('click', () => {
      menu.classList.toggle('open');
      toggle.classList.toggle('is-open');
    });
    menu.querySelectorAll('.nav-link').forEach((link) => {
      link.addEventListener('click', () => {
        menu.classList.remove('open'); toggle.classList.remove('is-open');
      });
    });
  }

  goSignIn() { this.router.navigateByUrl('/signin'); }

  async onWebDemoClick(event: Event) {
    event.preventDefault();
    const platform = this.device.getPlatformType();
    if (platform === 'mobile-app' || platform === 'mobile-browser') { window.open(this.webDemoUrl, '_blank'); return; }
    if (platform === 'desktop-browser' || platform === 'pwa') {
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(this.webDemoUrl);
          alert('We copied the Web Demo link. Open it on your phone:\n\n' + this.webDemoUrl);
        } else {
          alert('Open this link on your phone:\n\n' + this.webDemoUrl);
        }
      } catch {
        alert('Open this link on your phone:\n\n' + this.webDemoUrl);
      }
    }
  }

  onDownloadAndroidApkClick(event: Event) {
    event.preventDefault();
    this.isDownloadingApk = true;
    this.apkService.getCurrentApk('android-apk').subscribe({
      next: (apk: ApkInfo | null) => {
        this.isDownloadingApk = false;
        if (!apk) { alert('No Android APK available.'); return; }
        const url = this.apkService.getFullDownloadUrl(apk);
        if (!url) { alert('Download URL missing.'); return; }
        const a = document.createElement('a');
        a.href = url; a.download = apk.fileName || 'sohumastro-android.apk'; a.target = '_blank';
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
      },
      error: (err) => { console.error('APK fetch failed:', err); this.isDownloadingApk = false; alert('Failed to download the Android app. Try again later.'); },
    });
  }

  // ⬇️ Put both inside: export class HomeComponent implements OnInit, AfterViewInit { ... }

/** Minimal auth token lookup. Replace with AuthService if you have one. */
private getAuthToken(): string | null {
  try {
    return localStorage.getItem('auth_token') || sessionStorage.getItem('auth_token');
  } catch {
    return null;
  }
}

/**
 * CTA handler for plan cards.
 * If logged in → go to /checkout/:planCode (with ?period=... when provided).
 * Else → go to /signin with redirect back to checkout.
 */
onPlanSelect(plan: PricingPlanVM, period: 'monthly' | 'yearly' | 'none' = 'none'): void {
  if (!plan?.plan_code) return;

  // Debug breadcrumbs (helps confirm the click is firing)
  console.log('[Pricing] onPlanSelect ->', plan.plan_code, 'period=', period);

  this.router.navigateByUrl(
    `/plan/${encodeURIComponent(plan.plan_code)}${period !== 'none' ? `?period=${period}` : ''}`,
    {
      state: { plan }, // Selected Plan page will use this, and also refetch on refresh
    }
  );
}

  /* ───────────── Pricing fetch ───────────── */

  private fetchPlansWithGeo(): void {
    this.loadingPlans = true;

    this.geoService.detectCountryCode()
      .pipe(
        tap((code) => {
          const cc = (code || 'IN').toUpperCase();
          this.countryCode = cc;
          this.useLocalPrice = cc === 'IN'; // India uses local INR; others USD
          try { localStorage.setItem('user_country_code', cc); } catch {}
        }),
        switchMap(() =>
          this.http.get<SubscriptionPlan[]>(
            `${environment.apiBase}/admin/plans`,
            { params: { country_code: this.countryCode } }
          )
        ),
        map((plans) => (plans || []).filter(p => p.is_active)),
        tap((activePlans) => this.applyPlans(activePlans)),
        catchError((err) => {
          console.error('[Home] FAILED to load subscription plans', err);
          this.freePlan = this.monthlyPlan = this.yearlyPlan = null;
          this.liteMonthlyPlans = this.monthlyPlans = this.yearlyPlans = [];
          this.monthlyPoints = this.yearlyPoints = 0;
          return of(null);
        })
      )
      .subscribe(() => { this.loadingPlans = false; });
  }

  private applyPlans(activePlans: SubscriptionPlan[]): void {
    const toVm = (p?: SubscriptionPlan | null) =>
      (p ? new PricingPlanVM(p, { useLocalPrice: this.useLocalPrice }) : null);

    // free
    this.freePlan = toVm(
      activePlans.find(p => p.billing_period === 'none') ||
      activePlans.find(p => p.plan_code === 'COSMIC_VISITOR_FREE') ||
      null
    );

    // featured picks
    this.monthlyPlan = toVm(
      activePlans.find(p => p.billing_period === 'monthly' && p.is_most_popular) ||
      activePlans.find(p => p.billing_period === 'monthly') || null
    );
    this.yearlyPlan = toVm(
      activePlans.find(p => p.billing_period === 'yearly' && p.is_most_popular) ||
      activePlans.find(p => p.billing_period === 'yearly') || null
    );

    // existing lite (kept)
    this.liteMonthlyPlans = activePlans
      .filter(p => p.tier === 'lite' && p.billing_period === 'monthly')
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
      .map(p => new PricingPlanVM(p, { useLocalPrice: this.useLocalPrice }));

    // monthly / yearly arrays
     // weekly / monthly / yearly arrays
    this.weeklyPlans = activePlans
      .filter(p => p.billing_period === 'weekly')
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
      .map(p => new PricingPlanVM(p, { useLocalPrice: this.useLocalPrice }));

    this.monthlyPlans = activePlans
      .filter(p => p.billing_period === 'monthly')
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
      .map(p => new PricingPlanVM(p, { useLocalPrice: this.useLocalPrice }));

    this.yearlyPlans = activePlans
      .filter(p => p.billing_period === 'yearly')
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
      .map(p => new PricingPlanVM(p, { useLocalPrice: this.useLocalPrice }));


    this.monthlyPoints = this.monthlyPlan?.monthly_points ?? null;
    this.yearlyPoints = this.yearlyPlan?.monthly_points ?? null;
  }

  /* ───────────── Period switch & helpers ───────────── */

  /* ───────────── Period switch & helpers ───────────── */

  onPeriodSelect(period: 'weekly' | 'monthly' | 'yearly'): void {
    this.activePeriod = period;
  }


  trackByPlanId(_: number, plan: PricingPlanVM) { return plan.id; }

  // Legacy helpers (VM provides most fields directly)
  getCurrencySymbol(plan: SubscriptionPlan | null): string {
    switch (plan?.currency_code?.toUpperCase()) {
      case 'USD': return '$'; case 'INR': return '₹'; case 'MYR': return 'RM';
      case 'SGD': return 'S$'; case 'EUR': return '€'; case 'GBP': return '£';
      default: return '$';
    }
  }
  getPriceAmount(plan: SubscriptionPlan | null, fallback: string): string {
    if (!plan) return fallback;
    const raw = this.useLocalPrice ? (plan.local_price || plan.base_price_usd) : plan.base_price_usd;
    if (!raw) return fallback;
    const n = Number(raw); if (Number.isNaN(n)) return raw;
    const r = Math.round(n); return Math.abs(n - r) < 0.0001 ? String(r) : n.toFixed(2);
  }
  getPriceSuffix(plan: SubscriptionPlan | null, fallback: string): string {
    if (!plan?.billing_period) return fallback;
    switch (plan.billing_period) {
      case 'none': return 'forever'; case 'monthly': return '/month'; case 'yearly': return '/year';
      default: return fallback;
    }
  }
}
