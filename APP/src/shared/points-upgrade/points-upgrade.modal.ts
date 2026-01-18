// src/app/shared/points-upgrade/points-upgrade.modal.ts
import { Component, Input, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule, ModalController, ToastController } from '@ionic/angular';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import {
  SubscriptionService,
  SubscriptionSummary,
} from '../../app/services/subscription';
import { PurchasesService } from '../../app/services/purchases.service';
import {
  PlanService,
} from '../../app/services/plan.service';
import { SubscriptionPlan } from '../../app/models/subscription.models';
import {
  TopupsService,
  TopupPack,
} from '../../app/services/topups.service';

type UiTopupPack = {
  id: string;
  points: number;
  priceLabel: string;
  desc: string;
  popular: boolean; // used as "BEST VALUE / recommended"
};

@Component({
  standalone: true,
  selector: 'app-points-upgrade-modal',
  template: `
  <div class="nebula-bg upgrade-modal-shell">
    <main class="upgrade-main">
      <article class="modal-glass modal-glow upgrade-card">
        <!-- header icon + close -->
        <header class="heading-row">
          <div class="icon-orb">
            <div class="orb-core"></div>
            <div class="orb-inner">
              <ion-icon name="sparkles-outline"></ion-icon>
            </div>
          </div>

          <button
            type="button"
            aria-label="Close"
            class="close-btn"
            (click)="close('cancel')"
          >
            <ion-icon name="close-outline"></ion-icon>
          </button>
        </header>

        <!-- main title -->
        <section class="title-block">
          <h1 class="title-text">Unlock Premium Readings</h1>
          <p class="title-sub">
            You've reached your daily free question limit. Upgrade to continue
            your cosmic journey.
          </p>
        </section>

        <!-- required / balance card -->
        <section class="points-card glass-card">
          <!-- <div class="points-row">
            <span class="points-label">Required Points</span>
            <span class="points-value">
              ⚡ {{ cost || 0 }} points
            </span>
          </div> -->
          <div class="points-row">
            <span class="points-label"> Balance Points</span>
            <span class="points-value balance">
              💎 {{ balance || 0 }} points
            </span>
          </div>
        </section>

        <!-- current plan pill -->
        <section class="current-plan-wrap">
          <div class="current-plan-pill">
            <span class="pill-label">Current Plan</span>
            <span class="pill-value">{{ planLabel }}</span>
          </div>
        </section>

        <!-- PLANS: only for FREE users -->
        <h2
          class="section-heading"
          *ngIf="isFreePlan && (plans.length || plansLoading || plansError)"
        >
          Choose your cosmic pass
        </h2>

        <section
          class="plan-list"
          *ngIf="isFreePlan && (plans.length || plansLoading || plansError)"
        >
          <div class="loading-row" *ngIf="plansLoading">
            <ion-spinner name="crescent"></ion-spinner>
            <span>Loading plans…</span>
          </div>

          <div class="error-row" *ngIf="!plansLoading && plansError">
            {{ plansError }}
          </div>

          <div
            class="plan-card glass-card"
            *ngFor="let p of plans; let i = index"
            (click)="selectPlan(p)"
          >
            <div class="plan-main">
              <div class="plan-headline">
                <h3 class="plan-title">{{ p.display_name }}</h3>
                <span
                  class="popular-tag"
                  *ngIf="p.is_most_popular"
                >
                  POPULAR
                </span>
              </div>

              <p class="plan-subtitle" *ngIf="p.tagline">
                {{ p.tagline }}
              </p>

              <div class="plan-meta">
                <span class="plan-price">
                  {{ formatPrice(p) }}
                </span>
                <span class="plan-points" *ngIf="p.monthly_points">
                  ⚡ {{ p.monthly_points }} pts/mo
                </span>
              </div>
            </div>

            <button
              type="button"
              class="btn-cosmic"
              (click)="selectPlan(p); $event.stopPropagation()"
            >
              {{ ctaLabel(p) }}
            </button>
          </div>
        </section>

        <!-- TOPUPS: only for PAID users -->
        <section
          class="topup-section"
          *ngIf="!isFreePlan && (topupPacks.length || topupLoading || topupError)"
        >
          <h2 class="section-heading topup-heading">
            Top up your points
          </h2>

          <div class="plan-list topup-list">
            <div class="loading-row" *ngIf="topupLoading">
              <ion-spinner name="crescent"></ion-spinner>
              <span>Fetching top-ups…</span>
            </div>

            <div class="error-row" *ngIf="!topupLoading && topupError">
              {{ topupError }}
            </div>

            <div
              class="topup-card glass-card"
              *ngFor="let t of topupPacks"
              (click)="selectTopup(t)"
              [class.popular]="t.popular"
            >
              <div class="topup-left">
                <div class="topup-icon">
                  <div class="topup-coin-glow"></div>
                  <div class="topup-coin">
                    <ion-icon name="cash-outline"></ion-icon>
                  </div>
                </div>

                <div class="topup-main">
                  <div class="topup-title">
                    {{ t.points | number }} points
                    <span class="popular-chip" *ngIf="t.popular">
                      BEST VALUE
                    </span>
                  </div>
                  <div class="topup-desc" *ngIf="t.desc">
                    {{ t.desc }}
                  </div>
                </div>
              </div>

              <div class="topup-right">
                <div class="topup-price">
                  {{ t.priceLabel }}
                </div>
                <button
                  type="button"
                  class="btn-cosmic small"
                  (click)="selectTopup(t); $event.stopPropagation()"
                >
                  Top up
                </button>
              </div>
            </div>
          </div>
        </section>

        <!-- footer -->
        <footer class="footer-row">
          <button
            type="button"
            class="btn-dismiss"
            (click)="close('cancel')"
          >
            Not now
          </button>
        </footer>
      </article>
    </main>
  </div>
`,

  styleUrls: ['./points-upgrade.modal.scss'],
  imports: [IonicModule, CommonModule],
})
export class PointsUpgradeModalComponent implements OnInit {
  @Input() cost = 0;
  @Input() balance = 0;

  private modalCtrl = inject(ModalController);
  private subs = inject(SubscriptionService);
  private planSvc = inject(PlanService);
  private purchases = inject(PurchasesService);
  private router = inject(Router);
  private toast = inject(ToastController);
  private topupsSvc = inject(TopupsService);

  summary: SubscriptionSummary | null = null;
  planLabel = 'Cosmic Visitor (Free)';
  daysLeft: number | null = null;
  isFreePlan = true;

  // plans from backend
  plans: SubscriptionPlan[] = [];
  plansLoading = false;
  plansError = '';
  private countryCode = 'IN';

  // topups from backend
  topupPacks: UiTopupPack[] = [];
  topupLoading = false;
  topupError = '';

  async ngOnInit() {
  // 1) subscription snapshot for current plan label
  try {
    await this.subs.ensureFresh(60_000);
  } catch {}
  this.summary = this.subs.snapshot ?? null;

  const s = this.summary;
  const code = (s?.planType || '').toUpperCase();

  if (!code || s?.isFree) {
    this.planLabel = 'Cosmic Visitor (Free)';
    this.isFreePlan = true;
  } else {
    if (code.includes('WEEK')) this.planLabel = 'Weekly Pass';
    else if (code.includes('MONTH')) this.planLabel = 'Pro Monthly';
    else if (code.includes('YEAR')) this.planLabel = 'Elite Yearly';
    else this.planLabel = code.replaceAll('_', ' ');
    this.isFreePlan = false;
  }

  this.daysLeft = s?.daysRemaining ?? null;

  // 🔸 TEMP DEBUG FLAGS (easy to remove later)
//   const DEBUG_FORCE_FREE = false;  // set true to test free user (plans)
//   const DEBUG_FORCE_PAID = true;   // set true to test paid user (topups)

//   if (DEBUG_FORCE_FREE) {
//     this.isFreePlan = true;
//     this.planLabel = 'Cosmic Visitor (Free) • TEST';
//   } else if (DEBUG_FORCE_PAID) {
//     this.isFreePlan = false;
//     this.planLabel = 'Pro Monthly • TEST';
//   }
  // 🔸 END TEMP DEBUG

  // 2) load JUST what we need:
  if (this.isFreePlan) {
    await this.loadPlansFromApi();    // shows subscription plans
  } else {
    await this.loadTopupsFromApi();   // shows top-up points
  }
}

  /* ------------- API: fetch plans via PlanService ------------- */

  private async loadPlansFromApi() {
    this.plansLoading = true;
    this.plansError = '';

    try {
      const stored = localStorage.getItem('user_country_code');
      if (stored) {
        this.countryCode = stored.toUpperCase();
      }
    } catch {
      this.countryCode = 'IN';
    }

    try {
      const activePlans = await firstValueFrom(
        this.planSvc.fetchPlans(this.countryCode)
      );

      // only active paid plans (no 0 amount / no "none" billing)
      const paidPlans = activePlans.filter((p) => !this.isFreeBackendPlan(p));

      // sort by sort_order
      const sorted = paidPlans.sort(
        (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)
      );

      // keep only first 3
      this.plans = sorted.slice(0, 3);
    } catch (err) {
      console.error('[UpgradeModal] failed to load plans', err);
      this.plansError = 'Failed to load plans. Please try again.';
    } finally {
      this.plansLoading = false;
    }
  }

  /* ------------- API: fetch topups via TopupsService ------------- */

  private async loadTopupsFromApi() {
    this.topupLoading = true;
    this.topupError = '';

    try {
      // use same country as plans / user
      const cc = this.countryCode || 'IN';
      const currency_code = cc === 'IN' ? 'INR' : 'USD';

      const resp = await firstValueFrom(
        this.topupsSvc.getTopups({ country_code: cc, currency_code })
      );

      const items = resp?.items || [];
      const ui = items.map((x: TopupPack) => this.toUiTopupPack(x));

      // “increase the points” feeling: recommend a pack that comfortably
      // covers deficit (cost - balance), not the smallest one.
      const deficit = Math.max(0, (this.cost || 0) - (this.balance || 0));
      this.topupPacks = this.decorateTopups(ui, deficit);
    } catch (e: any) {
      console.error('[UpgradeModal] failed to load topups', e);
      this.topupError = e?.message || 'Failed to load top-up packs';
    } finally {
      this.topupLoading = false;
    }
  }

  private toUiTopupPack(x: TopupPack): UiTopupPack {
    const points = Number(x.points_amount ?? 0);
    const price = Number(x.local_price ?? 0);
    const sym = this.currencySymbol(x.currency_code);

    return {
      id: x.pack_code,
      points,
      priceLabel: `${sym}${price.toFixed(2)}`,
      desc: x.tagline ?? '',
      popular: false,
    };
  }

  private decorateTopups(packs: UiTopupPack[], deficit: number): UiTopupPack[] {
    if (!packs.length) return packs;

    // pick recommended pack:
    // 1) first pack with points >= 2x deficit
    // 2) else first pack with points >= deficit
    // 3) else highest points
    let recommendedIndex = -1;

    if (deficit > 0) {
      recommendedIndex = packs.findIndex(p => p.points >= deficit * 2);
      if (recommendedIndex === -1) {
        recommendedIndex = packs.findIndex(p => p.points >= deficit);
      }
    }

    if (recommendedIndex === -1) {
      // fallback: highest points
      let max = -1;
      packs.forEach((p, i) => {
        if (p.points > max) {
          max = p.points;
          recommendedIndex = i;
        }
      });
    }

    return packs.map((p, i) => ({
      ...p,
      popular: i === recommendedIndex,
    }));
  }

  private currencySymbol(code: string | null | undefined): string {
    const c = (code || 'USD').toUpperCase();
    if (c === 'USD') return '$';
    if (c === 'INR') return '₹';
    if (c === 'MYR') return 'RM';
    return c + ' ';
  }

  /* ------------- UI helpers ------------- */

  close(action: 'upgrade' | 'cancel') {
    this.modalCtrl.dismiss({ action });
  }

  formatPrice(plan: SubscriptionPlan): string {
    const cc = (plan.currency_code || 'USD').toUpperCase();
    let sym = '$';
    if (cc === 'INR') sym = '₹';
    else if (cc === 'MYR') sym = 'RM';
    else if (cc !== 'USD') sym = cc + ' ';

    // prefer local_price if present, else base_price_usd
    const raw = (plan.local_price || plan.base_price_usd || '0').toString();
    const price = Number(raw || 0).toFixed(2).replace(/\.00$/, '');

    const period = (plan.billing_period || '').toLowerCase();
    if (period === 'weekly') return `${sym}${price} /week`;
    if (period === 'monthly') return `${sym}${price} /month`;
    if (period === 'yearly') return `${sym}${price} /year`;

    // one-time / none
    return `${sym}${price}`;
  }

  ctaLabel(plan: SubscriptionPlan): string {
    const priceZero =
      plan.base_price_usd === '0' || plan.local_price === '0';

    const period = (plan.billing_period || '').toLowerCase();
    if (priceZero || period === 'none') return 'Redeem & Continue';
    if (period === 'weekly') return 'Start Weekly';
    if (period === 'monthly') return 'Start Monthly';
    if (period === 'yearly') return 'Start Yearly';
    return 'Select Plan';
  }

  async selectPlan(plan: SubscriptionPlan) {
    const priceZero =
      plan.base_price_usd === '0' || plan.local_price === '0';
    const period = (plan.billing_period || '').toLowerCase();

    // free / promo plan → go to redeem / register page
    if (priceZero || period === 'none') {
      this.router.navigateByUrl('/redeem');
      this.close('upgrade');
      return;
    }

    // map billing_period to store product id
    let productId:
      | 'sohum.weekly'
      | 'sohum.monthly'
      | 'sohum.yearly'
      | undefined;
    if (period === 'weekly') productId = 'sohum.weekly';
    else if (period === 'monthly') productId = 'sohum.monthly';
    else if (period === 'yearly') productId = 'sohum.yearly';

    if (!productId) {
      this.toastQuick('Plan not purchasable yet.');
      return;
    }

    try {
      this.purchases.buy(productId);
      this.close('upgrade');
    } catch {
      this.toastQuick('Purchase not available yet.');
    }
  }

  selectTopup(pack: UiTopupPack) {
    this.modalCtrl.dismiss({
      action: 'upgrade',
      mode: 'topup',
      packId: pack.id,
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

  private isFreeBackendPlan(p: SubscriptionPlan): boolean {
    const period = (p.billing_period || '').toLowerCase();

    const base = parseFloat((p.base_price_usd || '0').toString());
    const local = parseFloat((p.local_price || '0').toString());
    const priceZero =
      (!isNaN(base) && base === 0) || (!isNaN(local) && local === 0);

    // free / promo / non-billing plans
    return priceZero || period === 'none';
  }
}
