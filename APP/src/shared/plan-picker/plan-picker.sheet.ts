import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  IonHeader, IonToolbar, IonTitle, IonButtons, IonButton,
  IonContent, IonIcon, IonChip, IonBadge, IonSpinner
} from '@ionic/angular/standalone';
import { ModalController } from '@ionic/angular';

import { firstValueFrom } from 'rxjs';

import { addIcons } from 'ionicons';
import {
  closeOutline, sparklesOutline, starOutline,
  checkmarkCircleOutline, rocketOutline, giftOutline, refreshOutline
} from 'ionicons/icons';
import { SubscriptionPlan } from '../../app/models/subscription.models';
// ✅ IMPORTANT: use app services with absolute path
import { PlanService } from 'src/app/services/plan.service';
import { SubscriptionService } from 'src/app/services/subscription';

addIcons({
  closeOutline, sparklesOutline, starOutline,
  checkmarkCircleOutline, rocketOutline, giftOutline, refreshOutline
});

@Component({
  standalone: true,
  selector: 'app-plan-picker-sheet',
  imports: [
    CommonModule,
    IonHeader, IonToolbar, IonTitle, IonButtons, IonButton,
    IonContent, IonIcon, IonChip, IonBadge, IonSpinner
  ],
  templateUrl: './plan-picker.sheet.html',
  styleUrls: ['./plan-picker.sheet.scss']
})
export class PlanPickerSheetComponent {
  @Input() title = 'AI Cosmic Plans';

  loading = true;
  errorMsg = '';

  countryCode = 'IN';
  currentPlanCode: string | null = null;

  plans: SubscriptionPlan[] = [];

  constructor(
    private modal: ModalController,
    private planService: PlanService,
    private subs: SubscriptionService
  ) {}

  ionViewWillEnter() {
    this.loadAll();
  }

  private resolveCountry(): string {
    const cc =
      (localStorage.getItem('user_country_code') ||
       localStorage.getItem('country_code') ||
       localStorage.getItem('country') ||
       'IN').toUpperCase();
    return cc || 'IN';
  }

  async loadAll() {
    this.loading = true;
    this.errorMsg = '';
    this.plans = [];

    try {
      this.countryCode = this.resolveCountry();

      // ✅ guest-safe summary
      const s = await this.subs.ensureFresh().catch(() => null);
      this.currentPlanCode = (s?.planType || 'COSMIC_VISITOR');

      // ✅ PlanService fetch-based => no interceptor redirect
      const plans = await firstValueFrom(this.planService.fetchPlans(this.countryCode));

      this.plans = this.sortPlans(plans || []);

      if (!this.plans.length) {
        this.errorMsg =
          'No plans loaded. In mobile app, ensure environment.apiBase is NOT localhost.';
      }
    } catch (e: any) {
      this.errorMsg = String(e?.message || 'Failed to load plans');
      this.plans = [];
    } finally {
      this.loading = false;
    }
  }

  dismiss() {
    this.modal.dismiss(null, 'cancel');
  }

  pick(plan: SubscriptionPlan) {
    this.modal.dismiss(plan, 'selected');
  }

  isCurrent(p: SubscriptionPlan) {
    return !!this.currentPlanCode && p.plan_code === this.currentPlanCode;
  }

  isFree(p: SubscriptionPlan) {
    const period = String(p.billing_period || '').toLowerCase();
    const price = Number(p.local_price || p.base_price_usd || 0);
    return period === 'none' || price === 0;
  }

  iconName(p: SubscriptionPlan) {
    if (this.isFree(p)) return 'gift-outline';
    if (p.is_most_popular) return 'sparkles-outline';
    return 'star-outline';
  }

  priceText(p: SubscriptionPlan) {
    if (this.isFree(p)) return 'Free';
    const cur = (p.currency_code || '').toUpperCase();
    const amt = (p.local_price || p.base_price_usd || '').toString();
    const per = p.billing_period && p.billing_period !== 'none' ? ` / ${p.billing_period}` : '';
    return cur && amt ? `${cur} ${amt}${per}` : (p.display_name || p.plan_code);
  }

  pointsText(p: SubscriptionPlan) {
    const pts = Number(p.monthly_points || 0);
    if (!pts) return '';
    return `${pts} points / ${p.billing_period || 'cycle'}`;
  }

  accentClass(p: SubscriptionPlan) {
    const code = (p.plan_code || '').toUpperCase();
    if (this.isFree(p) || code.includes('VISITOR') || code.includes('FREE')) return 'accent-mint';
    if (code.includes('PRO')) return 'accent-cyan';
    if (code.includes('YEAR')) return 'accent-gold';
    if (code.includes('LITE')) return 'accent-violet';
    return 'accent-coral';
  }

  private sortPlans(plans: SubscriptionPlan[]) {
    const arr = [...plans];

    const rankPeriod = (p: SubscriptionPlan) => {
      const bp = String(p.billing_period || '').toLowerCase();
      if (bp === 'none') return 0;
      if (bp === 'yearly') return 1;
      if (bp === 'monthly') return 2;
      if (bp === 'weekly') return 3;
      return 9;
    };

    arr.sort((a, b) => {
      const af = this.isFree(a) ? 0 : 1;
      const bf = this.isFree(b) ? 0 : 1;
      if (af !== bf) return af - bf;

      const ap = a.is_most_popular ? 0 : 1;
      const bp = b.is_most_popular ? 0 : 1;
      if (ap !== bp) return ap - bp;

      const aso = Number(a.sort_order ?? 9999);
      const bso = Number(b.sort_order ?? 9999);
      if (aso !== bso) return aso - bso;

      const ar = rankPeriod(a);
      const br = rankPeriod(b);
      if (ar !== br) return ar - br;

      return (a.display_name || '').localeCompare(b.display_name || '');
    });

    return arr;
  }
}
