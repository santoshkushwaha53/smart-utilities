export type TopupPack = {
  id: string;
  points: number;
  price: number;
  tag?: string;
  save?: string;
  desc?: string;
  accent?: 'blue' | 'orange' | 'purple' | 'yellow';
};

export type TopupConfig = {
  title?: string;
  subtitle?: string;

  balance: number;
  balanceLabel?: string;

  currency?: string;     // "$"
  pointsLabel?: string;  // "Coins" / "Points"

  primary?: string;      // "#667eea"
  secondary?: string;    // "#764ba2"

  plans?: TopupPack[];
};
