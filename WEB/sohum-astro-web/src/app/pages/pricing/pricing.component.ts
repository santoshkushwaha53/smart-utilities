import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { PublicPlanService } from '../../services/public-plan.service';
import { SubscriptionPlan } from '../../services/admin-plan.service';

@Component({
  standalone: true,
  selector: 'app-pricing',
  imports: [CommonModule],
  templateUrl: './pricing.component.html',
  styleUrls: ['./pricing.component.scss']
})
export class PricingComponent implements OnInit {
  billing: 'weekly' | 'monthly' | 'yearly' = 'monthly';
  plans: SubscriptionPlan[] = [];
  loading = false;

  constructor(private plansSvc: PublicPlanService) {}

  ngOnInit(): void {
    this.loadPlans();
  }

  setBilling(b: 'weekly' | 'monthly' | 'yearly') {
    if (this.billing === b) return;
    this.billing = b;
    this.loadPlans();
  }

  loadPlans() {
    this.loading = true;
    this.plansSvc.getPlansFor(this.billing).subscribe({
      next: (plans) => {
        this.plans = plans;
        this.loading = false;
      },
      error: (err) => {
        console.error('Failed to load plans', err);
        this.loading = false;
      }
    });
  }

  isFree(plan: SubscriptionPlan): boolean {
    return plan.tier === 'free' || plan.base_price_usd === 0;
  }

priceLabel(plan: SubscriptionPlan): string {
  if (this.isFree(plan)) {
    return '$0';
  }
  const amount = plan.local_price || plan.base_price_usd;
  return `${plan.currency_code} ${amount.toFixed(2)}`;
}


  periodLabel(plan: SubscriptionPlan): string {
    if (this.isFree(plan) && plan.billing_period === 'none') {
      return 'forever';
    }
    if (plan.billing_period === 'weekly') return '/week';
    if (plan.billing_period === 'yearly') return '/year';
    return '/month';
  }

  pointsLabel(plan: SubscriptionPlan): string {
    if (plan.monthly_points && plan.monthly_points > 0) {
      return `✦ ${plan.monthly_points} Cosmic Points / month`;
    }
    if (plan.daily_points && plan.daily_points > 0) {
      return `✦ ${plan.daily_points} Cosmic Points / day`;
    }
    return '';
  }
}
