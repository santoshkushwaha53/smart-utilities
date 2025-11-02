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