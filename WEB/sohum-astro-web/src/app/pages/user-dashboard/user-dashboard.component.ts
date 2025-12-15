// src/app/pages/user-dashboard/user-dashboard.component.ts

import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  FormBuilder,
  FormGroup,
  Validators,
  ReactiveFormsModule,
} from '@angular/forms';
import { RouterModule, Router } from '@angular/router';
import { HttpClient, HttpClientModule } from '@angular/common/http';
import { switchMap, map, catchError, of, tap } from 'rxjs';

import { SkyLayerComponent } from '../../shared/sky-layer/sky-layer.component';
import { SkyFxLayerComponent } from '../../shared/sky-fx/sky-fx.component';
import { GeoService } from '../../services/geo.service';
import { environment } from '../../../environments/environment';

// ✅ FIX: You were calling this.auth.logout(...) but AuthService was not imported/injected.
import { AuthService } from '../../services/auth.service';

/* ───────────── Dashboard subscription + payments ───────────── */

type SubStatus = 'active' | 'trial' | 'expired' | 'canceled';
type ModalView = 'none' | 'overview' | 'history' | 'billing' | 'upgrade' | 'delete';

interface SubscriptionSummary {
  planName: string;
  status: SubStatus;
  renewsOn?: string;
  startedOn?: string;
  creditsLeft?: number;
  billingCycle?: 'Weekly' | 'Monthly' | 'Yearly';
  amount?: number;
  currency?: string;
}

interface PaymentRow {
  id: string;
  date: string;
  amount: number;
  currency: string;
  status: 'succeeded' | 'pending' | 'failed';
  method: string;
  description?: string;
}

/* ───────────── Pricing models (copied from HomeComponent) ───────────── */

interface PlanFeatureBullet {
  icon: string;
  label: string;
}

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

  private _useLocalPrice: boolean;

  constructor(src: SubscriptionPlan, opts?: { useLocalPrice?: boolean }) {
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
    const raw = this._useLocalPrice
      ? this.local_price || '0'
      : this.base_price_usd || '0';
    const n = Number(raw);
    return Number.isNaN(n) ? 0 : n;
  }

  get currencySymbol(): string {
    if (!this._useLocalPrice) return '$';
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
    if (Math.abs(this.numericPrice - rounded) < 0.0001) {
      return `${this.currencySymbol}${rounded}`;
    }
    return `${this.currencySymbol}${this.numericPrice.toFixed(2)}`;
  }

  get ctaLabel(): string {
    if (this.billing_period === 'none' || this.plan_code === 'COSMIC_VISITOR_FREE') {
      return 'Start Free';
    }
    if (this.billing_period === 'yearly') return 'Become Elite';
    return 'Go Pro';
  }

  get pointsLabel(): string | null {
    return this.monthly_points && this.monthly_points > 0
      ? `${this.monthly_points} Cosmic Points`
      : null;
  }
}

/* ───────────── Component ───────────── */

@Component({
  standalone: true,
  selector: 'app-user-dashboard',
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterModule,
    HttpClientModule,
    SkyLayerComponent,
    SkyFxLayerComponent,
  ],
  templateUrl: './user-dashboard.component.html',
  styleUrls: ['./user-dashboard.component.scss'],
})
export class UserDashboardComponent implements OnInit {
  accountForm!: FormGroup;

  // signals for UI state
  savingAccount = signal(false);
  saveMessage = signal<string | null>(null);

  subLoading = signal(true);
  subscription = signal<SubscriptionSummary | null>(null);

  paymentsLoading = signal(true);
  payments = signal<PaymentRow[]>([]);

  // settings + upgrade modal UI
  settingsOpen = false;
  activeSettingsTab: 'overview' | 'history' | 'billing' = 'overview';
  upgradeModalOpen = false;

  // pricing data
  activePeriod: 'weekly' | 'monthly' | 'yearly' = 'monthly';
  loadingPlans = false;

  monthlyPoints: number | null = null;
  yearlyPoints: number | null = null;

  freePlan: PricingPlanVM | null = null;
  weeklyPlans: PricingPlanVM[] = [];
  monthlyPlans: PricingPlanVM[] = [];
  yearlyPlans: PricingPlanVM[] = [];

  private countryCode: string = 'IN';
  private useLocalPrice = true; // IN → local, others → USD

  // SETTINGS MENU + MODAL LOGIC
  isSettingsMenuOpen = false;
  activeModalView: ModalView = 'none';

  constructor(
    private fb: FormBuilder,
    private router: Router,
    private http: HttpClient,
    private geoService: GeoService,
    private auth: AuthService // ✅ FIX: inject AuthService so onLogout works
  ) {}

  ngOnInit(): void {
    const storedName = localStorage.getItem('user_name') ?? '';
    const storedEmail = localStorage.getItem('user_email') ?? '';

    this.accountForm = this.fb.group({
      name: [storedName, [Validators.required, Validators.minLength(2)]],
      email: [storedEmail, [Validators.required, Validators.email]],
    });

    this.loadSubscriptionMock();
    this.loadPaymentsMock();
    this.fetchPlansWithGeo();
  }

  get f() {
    return this.accountForm.controls;
  }

  /* ─────────── Account update ─────────── */

  async saveAccount() {
    if (this.accountForm.invalid) {
      this.accountForm.markAllAsTouched();
      this.saveMessage.set('Please fix the highlighted fields.');
      return;
    }

    this.savingAccount.set(true);
    this.saveMessage.set(null);

    const { name, email } = this.accountForm.value;

    try {
      localStorage.setItem('user_name', name || '');
      localStorage.setItem('user_email', (email || '').toLowerCase());
      this.saveMessage.set('Your account details have been updated ✨');
    } catch (e: any) {
      console.error(e);
      this.saveMessage.set('We hit a small glitch while saving. Please try again in a moment.');
    } finally {
      this.savingAccount.set(false);
    }
  }

  /* ─────────── Subscription + payments (mock) ─────────── */

  private loadSubscriptionMock() {
    this.subLoading.set(true);

    setTimeout(() => {
      this.subscription.set({
        planName: 'Sohum Pro Monthly',
        status: 'active',
        billingCycle: 'Monthly',
        amount: 9.99,
        currency: 'USD',
        creditsLeft: 842,
        startedOn: '2025-10-02',
        renewsOn: '2025-11-02',
      });
      this.subLoading.set(false);
    }, 500);
  }

  private loadPaymentsMock() {
    this.paymentsLoading.set(true);

    setTimeout(() => {
      this.payments.set([
        {
          id: 'INV-2025-1101',
          date: '2025-11-01',
          amount: 9.99,
          currency: 'USD',
          status: 'succeeded',
          method: 'Visa •••• 4242',
          description: 'Sohum Pro Monthly (Nov)',
        },
        {
          id: 'INV-2025-1001',
          date: '2025-10-01',
          amount: 9.99,
          currency: 'USD',
          status: 'succeeded',
          method: 'Visa •••• 4242',
          description: 'Sohum Pro Monthly (Oct)',
        },
        {
          id: 'INV-2025-0901',
          date: '2025-09-01',
          amount: 0,
          currency: 'USD',
          status: 'succeeded',
          method: 'Promo code',
          description: 'Free trial – Sohum Pro',
        },
      ]);
      this.paymentsLoading.set(false);
    }, 600);
  }

  statusLabel(s: SubStatus | undefined | null): string {
    switch (s) {
      case 'active': return 'Active';
      case 'trial': return 'On trial';
      case 'expired': return 'Expired';
      case 'canceled': return 'Canceled';
      default: return 'No active plan';
    }
  }

  statusClass(s: SubStatus | undefined | null): string {
    return s ? `status-${s}` : 'status-none';
  }

  /* ─────────── Settings & upgrade modal ─────────── */

  openSettings() {
    this.settingsOpen = true;
    this.activeSettingsTab = 'overview';
  }

  closeSettings() {
    this.settingsOpen = false;
  }

  setSettingsTab(tab: 'overview' | 'history' | 'billing') {
    this.activeSettingsTab = tab;
  }

  openUpgradeModal() {
    this.upgradeModalOpen = true;
  }

  closeUpgradeModal() {
    this.upgradeModalOpen = false;
  }

  goManagePlan() {
    this.openUpgradeModal();
  }

  goHome() {
    this.router.navigateByUrl('/home');
  }

  /* ─────────── Pricing fetch ─────────── */

  private fetchPlansWithGeo(): void {
    this.loadingPlans = true;

    this.geoService
      .detectCountryCode()
      .pipe(
        tap((code) => {
          const cc = (code || 'IN').toUpperCase();
          this.countryCode = cc;
          this.useLocalPrice = cc === 'IN';
          try {
            localStorage.setItem('user_country_code', cc);
          } catch {}
        }),
        switchMap(() =>
          this.http.get<SubscriptionPlan[]>(
            `${environment.apiBase}/admin/plans`,
            { params: { country_code: this.countryCode } }
          )
        ),
        map((plans) => (plans || []).filter((p) => p.is_active)),
        tap((activePlans) => this.applyPlans(activePlans)),
        catchError((err) => {
          console.error('[Dashboard] FAILED to load subscription plans', err);
          this.freePlan = null;
          this.weeklyPlans = this.monthlyPlans = this.yearlyPlans = [];
          this.monthlyPoints = this.yearlyPoints = 0;
          return of(null);
        })
      )
      .subscribe(() => {
        this.loadingPlans = false;
      });
  }

  private applyPlans(activePlans: SubscriptionPlan[]): void {
    const toVm = (p?: SubscriptionPlan | null) =>
      p ? new PricingPlanVM(p, { useLocalPrice: this.useLocalPrice }) : null;

    this.freePlan = toVm(
      activePlans.find((p) => p.billing_period === 'none') ||
      activePlans.find((p) => p.plan_code === 'COSMIC_VISITOR_FREE') ||
      null
    );

    this.weeklyPlans = activePlans
      .filter((p) => p.billing_period === 'weekly')
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
      .map((p) => new PricingPlanVM(p, { useLocalPrice: this.useLocalPrice }));

    this.monthlyPlans = activePlans
      .filter((p) => p.billing_period === 'monthly')
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
      .map((p) => new PricingPlanVM(p, { useLocalPrice: this.useLocalPrice }));

    this.yearlyPlans = activePlans
      .filter((p) => p.billing_period === 'yearly')
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
      .map((p) => new PricingPlanVM(p, { useLocalPrice: this.useLocalPrice }));

    this.monthlyPoints = this.monthlyPlans[0]?.monthly_points ?? null;
    this.yearlyPoints = this.yearlyPlans[0]?.monthly_points ?? null;
  }

  onPeriodSelect(period: 'weekly' | 'monthly' | 'yearly'): void {
    this.activePeriod = period;
  }

  trackByPlanId(_: number, plan: PricingPlanVM) {
    return plan.id;
  }

  onPlanSelect(plan: PricingPlanVM, period: 'weekly' | 'monthly' | 'yearly' | 'none' = 'none'): void {
    if (!plan?.plan_code) return;

    console.log('[Dashboard Pricing] onPlanSelect ->', plan.plan_code, 'period=', period);

    const suffix = period !== 'none' ? `?period=${encodeURIComponent(period)}` : '';

    this.router.navigateByUrl(
      `/plan/${encodeURIComponent(plan.plan_code)}${suffix}`,
      { state: { plan } }
    );

    this.closeUpgradeModal();
  }

  /* ─────────── Settings menu helpers ─────────── */

  openSettingsMenu() {
    this.isSettingsMenuOpen = !this.isSettingsMenuOpen;
  }

  toggleSettingsMenu() {
    this.isSettingsMenuOpen = !this.isSettingsMenuOpen;
  }

  openModal(view: ModalView): void {
    this.activeModalView = view;
    this.isSettingsMenuOpen = false; // close dropdown after click
  }

  closeSettingsMenu(): void {
    this.isSettingsMenuOpen = false;
  }

  closeModal(): void {
    this.activeModalView = 'none';
  }

  /* ─────────── Logout (FIXED) ─────────── */

  onLogout() {
    // ✅ Safe logout: clears stored token + user values (your AuthService already does this)
    this.auth.logout();

    // ✅ Close any open UI overlays (optional but neat UX)
    this.isSettingsMenuOpen = false;
    this.activeModalView = 'none';
    this.settingsOpen = false;
    this.upgradeModalOpen = false;

    // ✅ Send user back to sign-in screen
    this.router.navigateByUrl('/signin');
  }
}
