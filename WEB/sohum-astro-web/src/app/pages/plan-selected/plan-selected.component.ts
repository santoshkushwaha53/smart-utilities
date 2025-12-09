// src/app/pages/plan-selected/plan-selected.component.ts
import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { HttpClientModule } from '@angular/common/http';
import { switchMap, tap } from 'rxjs/operators';
import { of } from 'rxjs';
import { GeoService } from '../../services/geo.service';
import { environment } from '../../../environments/environment';

/* ── Shared shapes (aligned with Home) ── */
interface PlanFeatureBullet { icon: string; label: string; }
interface SubscriptionPlan {
  id: number; plan_code: string; display_name: string; tagline: string | null;
  tier?: string; horoscope_scope?: string;
  billing_period: 'none'|'weekly'|'monthly'|'yearly'|string;
  base_price_usd: string; local_price: string; currency_code: string;
  monthly_points: number; daily_points?: number; rollover_cap?: number; max_profiles?: number;
  is_ad_free?: boolean; is_active: boolean; is_most_popular: boolean; sort_order?: number;
  region_band?: string; country_code?: string | null; feature_bullets?: PlanFeatureBullet[];
}

class PlanVM implements SubscriptionPlan {
  id!: number; plan_code!: string; display_name!: string; tagline!: string | null;
  billing_period!: 'none'|'weekly'|'monthly'|'yearly'|string;
  base_price_usd!: string; local_price!: string; currency_code!: string;
  monthly_points!: number; is_active!: boolean; is_most_popular!: boolean;
  daily_points?: number; rollover_cap?: number; max_profiles?: number; is_ad_free?: boolean;
  sort_order?: number; region_band?: string; country_code?: string | null;
  feature_bullets?: PlanFeatureBullet[]; horoscope_scope?: string; tier?: string;
  constructor(src: SubscriptionPlan, private useLocalPrice: boolean) {
    Object.assign(this, { ...src, feature_bullets: src.feature_bullets ?? [] });
  }
  get numericPrice(): number {
    const raw = this.useLocalPrice ? (this.local_price || '0') : (this.base_price_usd || '0');
    const n = Number(raw); return Number.isNaN(n) ? 0 : n;
  }
  get currencySymbol(): string {
    if (!this.useLocalPrice) return '$';
    switch ((this.currency_code || '').toUpperCase()) {
      case 'USD': return '$'; case 'INR': return '₹'; case 'MYR': return 'RM';
      case 'SGD': return 'S$'; case 'EUR': return '€'; case 'GBP': return '£';
      default: return '$';
    }
  }
  get billingSuffix(): string {
    switch (this.billing_period) { case 'monthly': return '/month'; case 'yearly': return '/year'; case 'none': return 'forever'; default: return ''; }
  }
  get ctaLabel(): string {
    if (this.billing_period === 'none' || this.plan_code === 'COSMIC_VISITOR_FREE') return 'Start Free';
    if (this.billing_period === 'yearly') return 'Become Elite';
    return 'Go Pro';
  }
  get approxMonthlyFromYearly(): string | null {
    if (this.billing_period !== 'yearly') return null;
    const pm = this.numericPrice / 12; const r = Math.round(pm * 100) / 100;
    return r % 1 ? r.toFixed(2) : String(r);
  }
}

@Component({
  standalone: true,
  selector: 'app-plan-selected',
  templateUrl: './plan-selected.html',
  styleUrls: ['./plan-selected.scss'],
  imports: [CommonModule, RouterModule, HttpClientModule],
})
export class PlanSelectedComponent implements OnInit {
  // data
  loading = signal(true);
  error = signal<string | null>(null);
  vm = signal<PlanVM | null>(null);
  countryCode = signal<'IN' | 'OTHER'>('IN');
  useLocalPrice = signal(true);

  // payment UI state
  paymentMethod = signal<'card' | 'upi' | 'paypal'>('card');
  coupon = signal<string>(''); discountPct = signal<number>(0);
  cardName = signal(''); cardNumber = signal(''); cardExpiry = signal(''); cardCvv = signal('');
  upiId = signal(''); paypalEmail = signal('');
  processing = signal(false);

  // derived totals
  subtotal = computed(() => this.vm()?.numericPrice ?? 0);
  discount = computed(() => Math.round(this.subtotal() * (this.discountPct() / 100) * 100) / 100);
  total = computed(() => Math.max(0, this.subtotal() - this.discount()));

  // simple validation
  isCardValid = computed(() => {
    const num = this.cardNumber().replace(/\s+/g, '');
    const exp = this.cardExpiry(); const cvv = this.cardCvv();
    const name = this.cardName().trim();
    return name.length >= 2 && /^\d{16}$/.test(num) && /^(0[1-9]|1[0-2])\/\d{2}$/.test(exp) && /^\d{3,4}$/.test(cvv);
  });
  isUpiValid = computed(() => /^[\w.\-]{2,}@[a-z]{2,}$/i.test(this.upiId().trim()));
  isPaypalValid = computed(() => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.paypalEmail().trim()));
  canPay = computed(() => {
    switch (this.paymentMethod()) {
      case 'card': return this.isCardValid();
      case 'upi': return this.isUpiValid();
      case 'paypal': return this.isPaypalValid();
    }
  });

  // masked/pretty values for preview
  maskedNumber = computed(() => {
    const raw = this.cardNumber().replace(/\D/g, '').slice(0, 16);
    const padded = raw.padEnd(16, '•');
    return padded.match(/.{1,4}/g)?.join(' ') ?? '•••• •••• •••• ••••';
  });
  prettyExpiry = computed(() => this.cardExpiry() || 'MM/YY');
  prettyName = computed(() => this.cardName() || 'YOUR NAME');

  constructor(private route: ActivatedRoute, private router: Router, private geo: GeoService) {}

  ngOnInit(): void {
    this.geo.detectCountryCode().pipe(
      tap(code => {
        const cc = (code || 'IN').toUpperCase();
        this.countryCode.set(cc === 'IN' ? 'IN' : 'OTHER');
        this.useLocalPrice.set(cc === 'IN');
      }),
      switchMap(() => {
        const planCode = this.route.snapshot.paramMap.get('planCode') || '';
        const statePlan = history.state?.plan as SubscriptionPlan | undefined;
        if (statePlan && statePlan.plan_code === planCode) {
          this.vm.set(new PlanVM(statePlan, this.useLocalPrice())); return of(null);
        }
        const api = `${environment.apiBase}/admin/plans`;
        const cc = this.countryCode() === 'IN' ? 'IN' : 'US';
        return fetch(`${api}?country_code=${cc}`)
          .then(r => r.json())
          .then((plans: SubscriptionPlan[]) => plans.find(p => p.plan_code === planCode) || null);
      })
    ).subscribe({
      next: (p: SubscriptionPlan | null) => {
        if (p) this.vm.set(new PlanVM(p, this.useLocalPrice()));
        if (!this.vm()) this.error.set('Selected plan not found.');
        this.loading.set(false);
      },
      error: () => { this.error.set('Failed to load plan.'); this.loading.set(false); }
    });
  }

  backToPricing(): void { this.router.navigateByUrl('/#pricing'); }

  applyCoupon(): void {
    const code = this.coupon().trim().toUpperCase();
    this.discountPct.set(code === 'COSMIC10' ? 10 : code === 'STAR20' ? 20 : 0);
  }

  // formatting helpers
  onCardNumberInput(v: string): void {
    const digits = v.replace(/\D/g, '').slice(0, 16);
    this.cardNumber.set(digits.replace(/(\d{4})(?=\d)/g, '$1 ').trim());
  }
  onExpiryInput(v: string): void {
    const digits = v.replace(/\D/g, '').slice(0, 4);
    const out = digits.length >= 3 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
    this.cardExpiry.set(out);
  }
  onCvvInput(v: string): void { this.cardCvv.set(v.replace(/\D/g, '').slice(0, 4)); }

  private token(): string | null {
    try { return localStorage.getItem('auth_token') || sessionStorage.getItem('auth_token'); }
    catch { return null; }
  }

  // press Pay
  payNow(): void {
    if (!this.canPay()) return;
    this.processing.set(true);
    setTimeout(() => { // simulate gateway spin
      this.processing.set(false);
      this.continueToPayment();
    }, 1100);
  }

  continueToPayment(): void {
    const plan = this.vm(); if (!plan) return;
    const checkoutUrl = `/checkout/${encodeURIComponent(plan.plan_code)}`;
    const period = plan.billing_period === 'yearly' ? 'yearly' : (plan.billing_period === 'monthly' ? 'monthly' : 'none');
    const t = this.token();
    if (t) {
      this.router.navigate([checkoutUrl], { queryParams: period !== 'none' ? { period } : undefined });
    } else {
      this.router.navigate(['/signin'], { queryParams: { redirect: checkoutUrl, ...(period !== 'none' ? { period } : {}) } });
    }
  }
}
