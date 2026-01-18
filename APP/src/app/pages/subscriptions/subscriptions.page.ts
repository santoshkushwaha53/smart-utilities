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
//import { TopupWidgetService } from 'src/app/pages/topup/topup-widget.service';
import { firstValueFrom } from 'rxjs';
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
import { SubscriptionService, SubscriptionSummary } from 'src/app/services/subscription';
import { Observable } from 'rxjs';
import { map, startWith } from 'rxjs/operators';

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
  id: string;                // use pack_code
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
  schemas: [CUSTOM_ELEMENTS_SCHEMA], // ✅ allow <swiper-container> / <swiper-slide>
})
export class SubscriptionsPage {
  private router = inject(Router);
  private toast = inject(ToastController);
  private purchases = inject(PurchasesService);
  private subs = inject(SubscriptionService);
 //private topup = inject(TopupWidgetService);
  @ViewChild('swiperRef') swiperRef?: ElementRef<any>;
private topupsSvc = inject(TopupsService);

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

  plans: Plan[] = [
    {
      id: 'free',
      title: 'Free (Promo)',
      subtitle: 'Use a promo/offer code',
      priceLabel: '$0',
      cta: 'Redeem & Continue',
      points: 200,
      pointsValidityDays: 7,
      features: [
        { icon: 'gift-outline', text: 'Limited-time premium access' },
        { icon: 'sparkles-outline', text: 'Daily Horoscope (enhanced)' },
        { icon: 'chatbubble-ellipses-outline', text: 'AI Chat — 10 Q/day' },
        { icon: 'moon-outline', text: 'Transit alerts (basic)' },
      ],
    },
    {
      id: 'weekly',
      title: 'Weekly Pass',
      subtitle: 'Best to try',
      priceLabel: '$2.99 /week',
      cta: 'Start Weekly',
      storeProductId: 'sohum.weekly',
      points: 200,
      pointsValidityDays: 7,
      features: [
        { icon: 'flash-outline', text: 'Ad-free experience' },
        { icon: 'chatbubble-ellipses-outline', text: 'AI Chat — up to 30 Q/day' },
        { icon: 'heart-outline', text: 'Compatibility — unlimited basic matches' },
        { icon: 'time-outline', text: 'Weekly transit timeline' },
      ],
    },
    {
      id: 'monthly',
      title: 'Pro Monthly',
      subtitle: 'Most popular',
      priceLabel: '$7.99 /month',
      cta: 'Start Monthly',
      storeProductId: 'sohum.monthly',
      points: 1100,
      pointsValidityDays: 30,
      features: [
        { icon: 'sparkles-outline', text: 'Priority AI Chat (longer replies)' },
        { icon: 'heart-outline', text: 'Synastry Deep-Dive (Moon & Venus)' },
        { icon: 'planet-outline', text: 'Advanced transit timeline (weekly + monthly)' },
        { icon: 'shield-checkmark-outline', text: 'Premium support' },
      ],
    },
    {
      id: 'yearly',
      title: 'Elite Yearly',
      subtitle: 'Best value',
      priceLabel: '$59 /year',
      cta: 'Start Yearly',
      storeProductId: 'sohum.yearly',
      points: 15000,
      pointsValidityDays: 365,
      features: [
        { icon: 'infinite-outline', text: 'Everything in Pro, for a year' },
        { icon: 'sparkles-outline', text: 'Annual Life Themes (AI-crafted)' },
        { icon: 'heart-outline', text: 'Relationship Journey Map (guided)' },
        { icon: 'time-outline', text: 'Programs (guided cycles)' },
      ],
    },
  ];

  async ionViewWillEnter() {
    await this.subs.ensureFresh(60_000);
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
    // change route if needed
    this.router.navigateByUrl('/wallet'); // or '/topup' or '/subscriptions'
  }

  goTopUp() {
    this.router.navigateByUrl('/app-plan-picker-sheet'); // your topup page route
  }
async openTopup(ev?: Event) {
  ev?.stopPropagation();
  this.isTopupOpen = true;

  // load only if empty (or always reload - your choice)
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

    // TODO: replace with your real user country/currency from profile/app context
    const country_code = 'IN';
    const currency_code = 'INR';

    const resp = await firstValueFrom(
      this.topupsSvc.getTopups({ country_code, currency_code })
    );

    const ui = (resp?.items || []).map((x) => this.toUiTopupPack(x));
    const decorated = this.decoratePacks(ui);

    this.topupPacks = decorated;

    if (!this.selectedPackId && this.topupPacks.length) {
      // default select popular if any
      const popular = this.topupPacks.find(p => p.popular);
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
  // Topup modal state
isTopupOpen = false;

topupLoading = false;
topupError = '';

topupPacks: UiTopupPack[] = [];
selectedPackId = '';



closeTopup() {
  this.isTopupOpen = false;
}

selectPack(id: string) {
  this.selectedPackId = id;
}

async confirmTopup() {
  const pack = this.topupPacks.find(x => x.id === this.selectedPackId);
  if (!pack) return;

  // TODO: integrate purchase flow here
  // Example:
  // await this.subscriptionService.purchaseTopup(pack.id);

  this.closeTopup();
}
goToPayment(pack: any, ev?: Event) {
  ev?.stopPropagation(); // prevent row click

  // optional: mark selected
  this.selectedPackId = pack?.id ?? this.selectedPackId;

  // close modal (if you use it)
  this.isTopupOpen = false;

  // redirect to your payment page
  this.router.navigate(['/payment'], {
    queryParams: {
      type: 'topup',
      packId: pack?.id,
      points: pack?.points,
      price: pack?.priceLabel
    }
  });
}
private currencySymbol(code: string) {
  const c = (code || '').toUpperCase();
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
    id: x.pack_code,                 // IMPORTANT: stable id for selection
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
  // Mark "popular" as the middle pack (or highest value rule)
  if (!packs.length) return packs;

  // Example rule: popular = highest points among smallest 2-3? (simple: mark 2nd item if exists)
  const idx = packs.length >= 2 ? 1 : 0;
  packs = packs.map((p, i) => ({ ...p, popular: i === idx }));

  // Example save labels: based on points per price vs the smallest pack
  const base = packs[0];
  const baseRatio = base.local_price > 0 ? base.points / base.local_price : 0;

  return packs.map((p) => {
    const ratio = p.local_price > 0 ? p.points / p.local_price : 0;
    const extra = baseRatio > 0 ? Math.round(((ratio / baseRatio) - 1) * 100) : 0;
    const saveLabel = extra >= 10 ? `Best value +${extra}%` : '';
    return { ...p, saveLabel };
  });
}

}
