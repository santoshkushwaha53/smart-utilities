import { Component, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';

type FeatureUsage = {
  name: string;
  percent: number;   // 0–100
};

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.scss'],
})
export class DashboardComponent {
  // 🔹 Mock stats – later replace with real API data
  totalUsers = signal(12480);
  activeToday = signal(1875);
  apiRequestsToday = signal(34210);
  monthlyApiCostUSD = signal(126.4);
  activeSubscriptions = signal(842);
  freeUsers = signal(9830);
  paidUsers = signal(2650);

  // Feature usage – top modules
  features = signal<FeatureUsage[]>([
    { name: 'Daily Horoscope', percent: 92 },
    { name: 'AI Chat Oracle', percent: 78 },
    { name: 'Compatibility / Synastry', percent: 64 },
    { name: 'Tarot Reading', percent: 53 },
    { name: 'Auspicious Time (Muhurta)', percent: 41 },
  ]);

  // API status overview (Prokerala, OpenAI, Neon DB, etc.)
  apiStatus = signal([
    {
      name: 'Astrology Core API',
      provider: 'Prokerala',
      status: 'healthy',
      latencyMs: 180,
      errorRate: '0.2%',
    },
    {
      name: 'AI Prediction Engine',
      provider: 'OpenAI',
      status: 'healthy',
      latencyMs: 420,
      errorRate: '0.6%',
    },
    {
      name: 'Horoscope DB',
      provider: 'Neon/Postgres',
      status: 'degraded',
      latencyMs: 900,
      errorRate: '1.8%',
    },
  ]);

  subscriptionBreakdown = computed(() => {
    const free = this.freeUsers();
    const paid = this.paidUsers();
    const total = free + paid || 1;
    return {
      free,
      paid,
      freePct: Math.round((free / total) * 100),
      paidPct: Math.round((paid / total) * 100),
    };
  });

  promoInfo = signal({
    activeCodes: 12,
    redemptionsThisMonth: 328,
    costImpactUSD: 74.5,
  });

  // when you create dedicated pages, you can navigate from here
  openUploadApk() {
    // using routerLink in template; keep this if you want programmatic navigation later
  }
}
