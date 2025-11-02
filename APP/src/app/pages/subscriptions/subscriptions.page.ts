import { Component, ViewChild, ElementRef, CUSTOM_ELEMENTS_SCHEMA, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule, ToastController, IonicSlides as IonicSlidesModule } from '@ionic/angular';
import { Router, RouterLink } from '@angular/router';
import { register } from 'swiper/element/bundle';
import { ChatWidgetComponent } from '../../chat-widget/chat-widget.component';
import { addIcons } from 'ionicons';
import {
  sparklesOutline, chatbubbleEllipsesOutline, heartOutline, planetOutline, flashOutline,
  moonOutline, shieldCheckmarkOutline, timeOutline, giftOutline, infiniteOutline,
  chevronBackOutline
} from 'ionicons/icons';

// Register Swiper web components once
register();

addIcons({
  sparklesOutline, chatbubbleEllipsesOutline, heartOutline, planetOutline, flashOutline,
  moonOutline, shieldCheckmarkOutline, timeOutline, giftOutline, infiniteOutline,
  chevronBackOutline
});

// If you use IAP, keep this service; otherwise stub the method.
import { PurchasesService } from '../../services/purchases.service';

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

@Component({
  standalone: true,
  selector: 'app-subscriptions',
  templateUrl: './subscriptions.page.html',
  styleUrls: ['./subscriptions.page.scss'],
  imports: [CommonModule, IonicModule, RouterLink,ChatWidgetComponent],
  schemas: [CUSTOM_ELEMENTS_SCHEMA], // ✅ allow <swiper-container> / <swiper-slide>
})
export class SubscriptionsPage {
  private router = inject(Router);
  private toast = inject(ToastController);
  private purchases = inject(PurchasesService);

  @ViewChild('swiperRef') swiperRef?: ElementRef<any>;

  /** Expose IonicSlides module to template: use as [modules]="[IonicSlides]" on <swiper-container> */
  public IonicSlides = IonicSlidesModule;

  // Swiper options (do NOT spread IonicSlides; it's a module, not options)
  slideOpts: any = {
    initialSlide: 0,
    speed: 350,
    centeredSlides: true,
    slidesPerView: 1,
    spaceBetween: 18,
    // pagination is set via template attrs or here depending on your markup
  };

  activeIndex = 0;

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

  slidesLoaded() { this.activeIndex = 0; }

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

  validUntilText(days: number) {
    const dt = new Date(); dt.setDate(dt.getDate() + days);
    return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  }

  private async toastQuick(message: string) {
    const t = await this.toast.create({ message, duration: 1600, position: 'bottom' });
    await t.present();
  }
  onInsightFromChat(msg: string) {
  console.log('AI said:', msg);
  // optional: update UI, log, etc.
}
}
