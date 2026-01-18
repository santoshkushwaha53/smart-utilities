export interface SubscriptionSummary {
  hasActiveSubscription: boolean;
  planType: string | null;
  isFree: boolean | null;
  startAt: string | null;
  endAt: string | null;
  daysRemaining: number | null;
  points: number;              // plan points (granted)
  pointsBalance: number;       // current balance
  remainingPointsToExpire: number | null; // null until expiry logic exists
  grantedBy: string | null;
  fetchedAt: string;           // client timestamp
}
export interface SubscriptionPlan {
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
export interface PlanFeatureBullet { icon: string; label: string; }