import {
  Component,
  ViewChild,
  ElementRef,
  CUSTOM_ELEMENTS_SCHEMA,
  inject,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  IonicModule,
  ToastController,
  IonicSlides as IonicSlidesModule,
} from '@ionic/angular';
import { Router, RouterLink } from '@angular/router';
import { register } from 'swiper/element/bundle';
import { ChatWidgetComponent } from '../../chat-widget/chat-widget.component';
import { Observable, firstValueFrom } from 'rxjs';
import { TopupsService, TopupPack } from 'src/app/services/topups.service';
import { starOutline, closeOutline } from 'ionicons/icons';
import { addIcons } from 'ionicons';
import {
  sparklesOutline,
  chatbubbleEllipsesOutline,
  heartOutline,
  planetOutline,
  flashOutline,
  moonOutline,
  shieldCheckmarkOutline,
  timeOutline,
  giftOutline,
  infiniteOutline,
  chevronBackOutline,
  cashOutline,
  chevronForwardOutline,
  arrowUpCircleOutline,
} from 'ionicons/icons';

import { PurchasesService } from '../../services/purchases.service';
import {
  SubscriptionService,
  SubscriptionSummary,
} from 'src/app/services/subscription';
import { map, startWith } from 'rxjs/operators';

import { PlanService } from 'src/app/services/plan.service';
import { SubscriptionPlan } from 'src/app/models/subscription.models';

// Register Swiper web components once
register();

// Register icons once
addIcons({
  sparklesOutline,
  chatbubbleEllipsesOutline,
  heartOutline,
  planetOutline,
  flashOutline,
  moonOutline,
  shieldCheckmarkOutline,
  timeOutline,
  giftOutline,
  infiniteOutline,
  chevronBackOutline,
  cashOutline,
  chevronForwardOutline,
  arrowUpCircleOutline,
  starOutline,
  closeOutline,
});

type PlanId = 'free' | 'weekly' | 'monthly' | 'yearly';

interface Plan {
  id: PlanId;
  title: string;
  subtitle: string;
  priceLabel: string;
  cta: string;
  storeProductId?: 'sohum.weekly' | 'sohum.monthly' | 'sohum.yearly';
  points: number;
  pointsValidityDays: number;
  features: { icon: string; text: string }[];
}

type UiTopupPack = {
  id: string; // use pack_code
  pack_code: string;
  points: number;
  priceLabel: string;
  desc: string;
  icon: string;
  tag: string;
  popular: boolean;
  saveLabel: string;
  currency_code: string;
  local_price: number;
};

@Component({
  standalone: true,
  selector: 'app-subscriptions',
  templateUrl: './subscriptions.page.html',
  styleUrls: ['./subscriptions.page.scss'],
  imports: [CommonModule, IonicModule, RouterLink, ChatWidgetComponent],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
})
export class SubscriptionsPage {
  private router = inject(Router);
  private toast = inject(ToastController);
  private purchases = inject(PurchasesService);
  private subs = inject(SubscriptionService);
  private topupsSvc = inject(TopupsService);
  private planSvc = inject(PlanService);

  @ViewChild('swiperRef') swiperRef?: ElementRef<any>;

  /** Expose IonicSlides module to template */
  public IonicSlides = IonicSlidesModule;

  slideOpts: any = {
    initialSlide: 0,
    speed: 350,
    centeredSlides: true,
    slidesPerView: 1,
    spaceBetween: 18,
  };

  activeIndex = 0;

  // ✅ subscription summary + balance
  summary$: Observable<SubscriptionSummary | null> =
    this.subs.summary$.pipe(startWith(this.subs.snapshot ?? null));

  balance$: Observable<number> = this.subs.pointsBalance$;

  planLabel$ = this.summary$.pipe(
    map((s) => {
      const code = (s?.planType || '').toUpperCase();
      if (!code || s?.isFree) return 'Cosmic Visitor (Free)';
      if (code.includes('WEEK')) return 'Weekly Pass';
      if (code.includes('MONTH')) return 'Pro Monthly';
      if (code.includes('YEAR')) return 'Elite Yearly';
      return code.replaceAll('_', ' ');
    })
  );

  isActive$ = this.summary$.pipe(map((s) => !!s?.hasActiveSubscription));

  endsText$ = this.summary$.pipe(
    map((s) =>
      s?.endAt
        ? new Date(s.endAt).toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          })
        : '—'
    )
  );

  daysLeft$ = this.summary$.pipe(map((s) => s?.daysRemaining ?? null));

  // Premium threshold (example)
  premiumCost = 20;
  lowCoins$ = this.balance$.pipe(map((v) => (v ?? 0) < this.premiumCost));

  // 🔥 plans from API (no static plans)
  plans: Plan[] = [];
  plansLoading = false;
  plansError = '';
  private countryCode = 'IN';

  // Topup modal state
  isTopupOpen = false;
  topupLoading = false;
  topupError = '';

  topupPacks: UiTopupPack[] = [];
  selectedPackId = '';

  async ionViewWillEnter() {
    await this.subs.ensureFresh(60_000);

    // same pattern as upgrade modal
    try {
      const stored = localStorage.getItem('user_country_code');
      if (stored) this.countryCode = stored.toUpperCase();
    } catch {
      this.countryCode = 'IN';
    }

    await this.loadPlansFromApi();
  }

  slidesLoaded() {
    this.activeIndex = 0;
  }

  slideChanged(ev: any) {
    const idx = ev?.target?.swiper?.activeIndex ?? 0;
    this.activeIndex = idx;
  }

  async goTo(i: number) {
    const swiper = this.swiperRef?.nativeElement?.swiper;
    swiper?.slideTo(i);
    this.activeIndex = i;
  }

  act(plan: Plan) {
    if (plan.id === 'free') {
      this.router.navigateByUrl('/redeem');
      return;
    }
    try {
      if (plan.storeProductId) this.purchases.buy(plan.storeProductId);
      else this.toastQuick('Plan not purchasable yet.');
    } catch {
      this.toastQuick('Purchase not available yet.');
    }
  }

  goWallet() {
    this.router.navigateByUrl('/wallet');
  }

  goTopUp() {
    this.router.navigateByUrl('/app-plan-picker-sheet');
  }

  async openTopup(ev?: Event) {
    ev?.stopPropagation();
    this.isTopupOpen = true;

    if (this.topupPacks.length) {
      this.selectedPackId = this.selectedPackId || this.topupPacks[0].id;
      return;
    }

    await this.loadTopupsForModal();
  }

  private async loadTopupsForModal() {
    try {
      this.topupLoading = true;
      this.topupError = '';

      const cc = this.countryCode || 'IN';
      const currency_code = cc === 'IN' ? 'INR' : 'USD';

      const resp = await firstValueFrom(
        this.topupsSvc.getTopups({ country_code: cc, currency_code })
      );

      const ui = (resp?.items || []).map((x) => this.toUiTopupPack(x));
      const decorated = this.decoratePacks(ui);

      this.topupPacks = decorated;

      if (!this.selectedPackId && this.topupPacks.length) {
        const popular = this.topupPacks.find((p) => p.popular);
        this.selectedPackId = (popular ?? this.topupPacks[0]).id;
      }
    } catch (e: any) {
      this.topupError = e?.message || 'Failed to load top-up packs';
    } finally {
      this.topupLoading = false;
    }
  }

  validUntilText(days: number) {
    const dt = new Date();
    dt.setDate(dt.getDate() + days);
    return dt.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }

  private async toastQuick(message: string) {
    const t = await this.toast.create({
      message,
      duration: 1600,
      position: 'bottom',
    });
    await t.present();
  }

  onInsightFromChat(msg: string) {
    console.log('AI said:', msg);
  }

  // ===== TOPUP helpers =====

  closeTopup() {
    this.isTopupOpen = false;
  }

  selectPack(id: string) {
    this.selectedPackId = id;
  }

  async confirmTopup() {
    const pack = this.topupPacks.find((x) => x.id === this.selectedPackId);
    if (!pack) return;
    this.closeTopup();
  }

  goToPayment(pack: any, ev?: Event) {
    ev?.stopPropagation();

    this.selectedPackId = pack?.id ?? this.selectedPackId;
    this.isTopupOpen = false;

    this.router.navigate(['/payment'], {
      queryParams: {
        type: 'topup',
        packId: pack?.id,
        points: pack?.points,
        price: pack?.priceLabel,
      },
    });
  }

  private currencySymbol(code: string | null | undefined): string {
    const c = (code || 'USD').toUpperCase();
    if (c === 'USD') return '$';
    if (c === 'INR') return '₹';
    if (c === 'MYR') return 'RM';
    return c + ' ';
  }

  private pickIcon(points: number) {
    if (points >= 1000) return 'planet-outline';
    if (points >= 300) return 'sparkles-outline';
    return 'flash-outline';
  }

  private toUiTopupPack(x: TopupPack): UiTopupPack {
    const points = Number(x.points_amount ?? 0);
    const price = Number(x.local_price ?? 0);
    const sym = this.currencySymbol(x.currency_code);

    return {
      id: x.pack_code,
      pack_code: x.pack_code,
      points,
      priceLabel: `${sym}${price.toFixed(2)}`,
      desc: x.tagline ?? '',
      icon: this.pickIcon(points),
      tag: x.country_code ? x.country_code : 'Global',
      popular: false,
      saveLabel: '',
      currency_code: x.currency_code,
      local_price: price,
    };
  }

  private decoratePacks(packs: UiTopupPack[]) {
    if (!packs.length) return packs;

    const idx = packs.length >= 2 ? 1 : 0;
    packs = packs.map((p, i) => ({ ...p, popular: i === idx }));

    const base = packs[0];
    const baseRatio = base.local_price > 0 ? base.points / base.local_price : 0;

    return packs.map((p) => {
      const ratio = p.local_price > 0 ? p.points / p.local_price : 0;
      const extra =
        baseRatio > 0 ? Math.round((ratio / baseRatio - 1) * 100) : 0;
      const saveLabel = extra >= 10 ? `Best value +${extra}%` : '';
      return { ...p, saveLabel };
    });
  }

  // ===== PLANS FROM API (PlanService + SubscriptionPlan) =====

  private async loadPlansFromApi() {
    try {
      this.plansLoading = true;
      this.plansError = '';

      const activePlans: SubscriptionPlan[] =
        (await firstValueFrom(this.planSvc.fetchPlans(this.countryCode))) || [];

      const sorted = activePlans.slice().sort(
        (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)
      );

      this.plans = sorted.map((p) => this.toUiPlan(p));
      this.activeIndex = 0;
    } catch (e: any) {
      console.warn('[SubscriptionsPage] loadPlansFromApi error', e);
      this.plansError = e?.message || 'Failed to load subscription plans.';
    } finally {
      this.plansLoading = false;
    }
  }

  private toUiPlan(p: SubscriptionPlan): Plan {
    const period = (p.billing_period || '').toLowerCase();
    const isFree = this.isFreeBackendPlan(p);
    const code = (p.plan_code || '').toLowerCase();

    let id: PlanId = 'free';
    if (!isFree) {
      if (period === 'weekly' || code.includes('week')) id = 'weekly';
      else if (period === 'monthly' || code.includes('month')) id = 'monthly';
      else if (period === 'yearly' || code.includes('year')) id = 'yearly';
    }

    const title =
      p.display_name ||
      (code ? this.capitalize(code.replace(/_/g, ' ')) : 'Subscription Plan');

    const subtitle = p.tagline || '';
    const priceLabel = this.formatPrice(p);
    const cta = this.ctaLabelFromPlan(p);

    let storeProductId:
      | 'sohum.weekly'
      | 'sohum.monthly'
      | 'sohum.yearly'
      | undefined;
    if (!isFree) {
      if (period === 'weekly') storeProductId = 'sohum.weekly';
      else if (period === 'monthly') storeProductId = 'sohum.monthly';
      else if (period === 'yearly') storeProductId = 'sohum.yearly';
    }

    const points = Number(p.monthly_points ?? 0);
    const pointsValidityDays = this.validityFromPlan(p);
    const features = this.featuresForPlan(id);

    return {
      id,
      title,
      subtitle,
      priceLabel,
      cta,
      storeProductId,
      points,
      pointsValidityDays,
      features,
    };
  }

  private validityFromPlan(p: SubscriptionPlan): number {
    const period = (p.billing_period || '').toLowerCase();
    if (period === 'weekly') return 7;
    if (period === 'monthly') return 30;
    if (period === 'yearly') return 365;
    return 30;
  }

  private isFreeBackendPlan(p: SubscriptionPlan): boolean {
    const period = (p.billing_period || '').toLowerCase();

    const base = parseFloat((p.base_price_usd || '0').toString());
    const local = parseFloat((p.local_price || '0').toString());
    const priceZero =
      (!isNaN(base) && base === 0) || (!isNaN(local) && local === 0);

    return priceZero || period === 'none';
  }

  private formatPrice(plan: SubscriptionPlan): string {
    const cc = (plan.currency_code || 'USD').toUpperCase();
    let sym = '$';
    if (cc === 'INR') sym = '₹';
    else if (cc === 'MYR') sym = 'RM';
    else if (cc !== 'USD') sym = cc + ' ';

    const raw = (plan.local_price || plan.base_price_usd || '0').toString();
    const price = Number(raw || 0).toFixed(2).replace(/\.00$/, '');

    const period = (plan.billing_period || '').toLowerCase();
    if (period === 'weekly') return `${sym}${price} /week`;
    if (period === 'monthly') return `${sym}${price} /month`;
    if (period === 'yearly') return `${sym}${price} /year`;
    return `${sym}${price}`;
  }

  private ctaLabelFromPlan(plan: SubscriptionPlan): string {
    const base = parseFloat((plan.base_price_usd || '0').toString());
    const local = parseFloat((plan.local_price || '0').toString());
    const priceZero =
      (!isNaN(base) && base === 0) || (!isNaN(local) && local === 0);

    const period = (plan.billing_period || '').toLowerCase();
    if (priceZero || period === 'none') return 'Redeem & Continue';
    if (period === 'weekly') return 'Start Weekly';
    if (period === 'monthly') return 'Start Monthly';
    if (period === 'yearly') return 'Start Yearly';
    return 'Select Plan';
  }

  private featuresForPlan(id: PlanId): { icon: string; text: string }[] {
    // These are just UX labels, not pricing — all pricing is from API
    if (id === 'weekly') {
      return [
        { icon: 'flash-outline', text: 'Ad-free experience' },
        { icon: 'chatbubble-ellipses-outline', text: 'AI Chat — up to 30 Q/day' },
        { icon: 'heart-outline', text: 'Compatibility — unlimited basic matches' },
        { icon: 'time-outline', text: 'Weekly transit timeline' },
      ];
    }

    if (id === 'monthly') {
      return [
        { icon: 'sparkles-outline', text: 'Priority AI Chat (longer replies)' },
        { icon: 'heart-outline', text: 'Synastry Deep-Dive (Moon & Venus)' },
        {
          icon: 'planet-outline',
          text: 'Advanced transit timeline (weekly + monthly)',
        },
        { icon: 'shield-checkmark-outline', text: 'Premium support' },
      ];
    }

    if (id === 'yearly') {
      return [
        { icon: 'infinite-outline', text: 'Everything in Pro, for a year' },
        {
          icon: 'sparkles-outline',
          text: 'Annual Life Themes (AI-crafted)',
        },
        {
          icon: 'heart-outline',
          text: 'Relationship Journey Map (guided)',
        },
        { icon: 'time-outline', text: 'Programs (guided cycles)' },
      ];
    }

    return [
      { icon: 'gift-outline', text: 'Limited-time premium access' },
      { icon: 'sparkles-outline', text: 'Daily Horoscope (enhanced)' },
      { icon: 'chatbubble-ellipses-outline', text: 'AI Chat — limited per day' },
      { icon: 'moon-outline', text: 'Transit alerts (basic)' },
    ];
  }

  private capitalize(x: string) {
    if (!x) return x;
    return x.charAt(0).toUpperCase() + x.slice(1);
  }
}
