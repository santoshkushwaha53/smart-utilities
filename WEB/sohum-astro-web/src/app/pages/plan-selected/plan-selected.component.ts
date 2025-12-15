// src/app/pages/plan-selected/plan-selected.component.ts

import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { HttpClientModule } from '@angular/common/http';
import { switchMap, tap } from 'rxjs/operators';
import { GeoService } from '../../services/geo.service';
import { environment } from '../../../environments/environment';

/* =======================
   PAYMENT CONFIG SHAPES
======================= */
interface PaymentProvider {
  provider_code: string;
  provider_name: string;
  logo_url?: string | null;
}

interface PaymentMethodConfig {
  method_code: 'card' | 'netbanking' | 'upi' | 'ewallet' | 'promo';
  display_name: string;
  icon_key: string;
  providers: PaymentProvider[];
}

/* =======================
   PLAN SHAPE
======================= */
interface SubscriptionPlan {
  id: number;
  plan_code: string;
  display_name: string;
  tagline: string | null;
  billing_period: string;
  base_price_usd: string;
  local_price: string;
  currency_code: string;
  monthly_points: number;
  is_active: boolean;
  is_most_popular: boolean;
}

/* =======================
   VIEW MODEL
======================= */
class PlanVM {
  constructor(private p: SubscriptionPlan, private useLocal: boolean) {}

  get display_name() { return this.p.display_name; }
  get tagline() { return this.p.tagline; }
  get is_most_popular() { return this.p.is_most_popular; }
  get monthly_points() { return this.p.monthly_points; }

  get numericPrice(): number {
    return Number(this.useLocal ? this.p.local_price : this.p.base_price_usd) || 0;
  }

  get currencySymbol(): string {
    switch (this.p.currency_code) {
      case 'INR': return '₹';
      case 'MYR': return 'RM';
      case 'SGD': return 'S$';
      default: return '$';
    }
  }

  get billingSuffix(): string {
    return this.p.billing_period === 'monthly'
      ? '/month'
      : this.p.billing_period === 'yearly'
      ? '/year'
      : '';
  }
}

type PaymentMethod = 'card' | 'netbanking' | 'upi' | 'ewallet' | 'promo';

@Component({
  standalone: true,
  selector: 'app-plan-selected',
  templateUrl: './plan-selected.html',
  styleUrls: ['./plan-selected.scss'],
  imports: [CommonModule, RouterModule, HttpClientModule],
})
export class PlanSelectedComponent implements OnInit {
processing = signal(false);
  /* CORE */
  loading = signal(true);
  error = signal<string | null>(null);
  vm = signal<PlanVM | null>(null);

  countryCode = signal<'IN' | 'OTHER'>('IN');
  useLocalPrice = signal(true);

  /* PAYMENT CONFIG */
  paymentMethods = signal<PaymentMethodConfig[]>([]);
  paymentMethod = signal<PaymentMethod>('card');

  /* INPUTS */
  cardName = signal('');
  cardNumber = signal('');
  cardExpiry = signal('');
  cardCvv = signal('');

  upiId = signal('');
  selectedBank = signal('');
  ewalletProvider = signal('');

  coupon = signal('');
  discountPct = signal(0);

  /* ========= FIXED: REQUIRED UI COMPUTEDS ========= */
  maskedNumber = computed(() => {
    const raw = this.cardNumber().replace(/\D/g, '').slice(0, 16);
    const padded = raw.padEnd(16, '•');
    return padded.match(/.{1,4}/g)?.join(' ') ?? '•••• •••• •••• ••••';
  });

  prettyName = computed(() => this.cardName() || 'YOUR NAME');
  prettyExpiry = computed(() => this.cardExpiry() || 'MM/YY');

  subtotal = computed(() => this.vm()?.numericPrice ?? 0);
  discount = computed(() => (this.subtotal() * this.discountPct()) / 100);
  total = computed(() => Math.max(0, this.subtotal() - this.discount()));

  /* ========= PROVIDERS FROM API (NO BREAK) ========= */
  netBankProviders = computed(() =>
    this.paymentMethods().find(m => m.method_code === 'netbanking')?.providers ?? []
  );

  upiProviders = computed(() =>
    this.paymentMethods().find(m => m.method_code === 'upi')?.providers ?? []
  );

  ewalletProviders = computed(() =>
    this.paymentMethods().find(m => m.method_code === 'ewallet')?.providers ?? []
  );

  /* ========= VALIDATION ========= */
  canPay = computed(() => {
    switch (this.paymentMethod()) {
      case 'card': return this.cardName().length > 2;
      case 'upi': return this.upiId().includes('@');
      case 'netbanking': return !!this.selectedBank();
      case 'ewallet': return !!this.ewalletProvider();
      case 'promo': return true;
      default: return false;
    }
  });

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private geo: GeoService
  ) {}

  ngOnInit(): void {
    this.geo.detectCountryCode().pipe(
      tap(cc => {
        const c = (cc || 'IN').toUpperCase();
        this.countryCode.set(c === 'IN' ? 'IN' : 'IN');
        this.useLocalPrice.set(c === 'IN');
      }),
      tap(() => this.loadPaymentConfig()),
      switchMap(() => this.loadPlan())
    ).subscribe(plan => {
      if (plan) this.vm.set(new PlanVM(plan, this.useLocalPrice()));
      this.loading.set(false);
    });
  }

  private loadPlan() {
    const code = this.route.snapshot.paramMap.get('planCode');
    return fetch(`${environment.apiBase}/admin/plans`)
      .then(r => r.json())
      .then((plans: SubscriptionPlan[]) =>
        plans.find(p => p.plan_code === code) ?? null
      );
  }

  private loadPaymentConfig(): void {
    const token = localStorage.getItem('auth_token');
    if (!token) return;

    fetch(`${environment.apiBase}/payments/config?country=${this.countryCode()}`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(r => r.json())
      .then(res => {
        console.log('✅ payment config', res);
        if (res.ok && Array.isArray(res.methods)) {
          this.paymentMethods.set(res.methods);
          this.paymentMethod.set(res.methods[0]?.method_code ?? 'card');
        }
      });
  }

  payNow(): void {
    if (!this.canPay()) return;
    console.log('PAY WITH', {
      method: this.paymentMethod(),
      bank: this.selectedBank(),
      ewallet: this.ewalletProvider(),
      upi: this.upiId()
    });
    this.router.navigate(['/checkout']);
  }

  backToPricing(): void {
    this.router.navigateByUrl('/#pricing');
  }
}
