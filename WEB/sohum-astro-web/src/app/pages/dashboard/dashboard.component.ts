import { Component, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { AdminHeaderComponent } from '../../shared/admin-header/admin-header.component';
import { AuthService } from '../../services/auth.service';

type FeatureUsage = {
  name: string;
  percent: number; // 0–100
};

type ApiStatus = {
  name: string;
  provider: string;
  status: 'healthy' | 'degraded' | 'down';
  latencyMs: number;
  errorRate: string;
};

type RangeKey = 'today' | '7d' | '30d';

type AdminCategoryId =
  | 'horoscope'
  | 'ai'
  | 'monetization'
  | 'infra'
  | 'users';

interface AdminCategory {
  id: AdminCategoryId;
  label: string;
  icon: string;
}

interface AdminLink {
  id: string;
  category: AdminCategoryId;
  icon: string;
  title: string;
  sub: string;
  route?: string;
  tag?: string; // e.g. "Coming soon"
  disabled?: boolean;
}

interface SearchMenuItem {
  label: string;
  icon: string;
  routerLink?: any; // string | string[]
  soon?: boolean;
  disabled?: boolean;
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule, AdminHeaderComponent],
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.scss'],
})
export class DashboardComponent {
  constructor(private router: Router, private auth: AuthService) {}

  // For header date/time
  today = new Date();

  // ───── Sidebar search term (binds to input) ─────
  sidebarSearchTerm = '';

  // 🔹 Range selection (visual for now)
  activeRange = signal<RangeKey>('today');

  setRange(range: RangeKey) {
    this.activeRange.set(range);
  }

  activeRangeLabel = computed(() => {
    const v = this.activeRange();
    if (v === 'today') return 'Today';
    if (v === '7d') return 'Last 7 days';
    return 'Last 30 days';
  });

  // 🔹 Mock stats – later replace with real API data
  totalUsers = signal(12480);
  activeToday = signal(1875);
  apiRequestsToday = signal(34210);
  monthlyApiCostUSD = signal(126.4);
  activeSubscriptions = signal(842);
  freeUsers = signal(9830);
  paidUsers = signal(2650);

  // Revenue cards (for "Revenue Today" summary card)
  revenueTodayUSD = signal(847);
  revenueChangePct = signal(12); // +12%

  // Feature usage – top modules
  features = signal<FeatureUsage[]>([
    { name: 'Daily Horoscope', percent: 92 },
    { name: 'AI Chat Oracle', percent: 78 },
    { name: 'Compatibility / Synastry', percent: 64 },
    { name: 'Tarot Reading', percent: 53 },
    { name: 'Auspicious Time (Muhurta)', percent: 41 },
  ]);

  // Helper to show "Top feature" badge
  topFeature = computed(() => {
    const items = this.features();
    if (!items.length) {
      return { name: 'N/A', percent: 0 };
    }
    return items.reduce((best, curr) =>
      curr.percent > best.percent ? curr : best
    );
  });

  // API status overview (Prokerala, OpenAI, Neon DB, etc.)
  apiStatus = signal<ApiStatus[]>([
    {
      name: 'Prokerala API',
      provider: 'Astrology Core',
      status: 'healthy',
      latencyMs: 124,
      errorRate: '0.2%',
    },
    {
      name: 'OpenAI API',
      provider: 'AI Predictions',
      status: 'healthy',
      latencyMs: 1800,
      errorRate: '0.6%',
    },
    {
      name: 'Neon Database',
      provider: 'PostgreSQL',
      status: 'degraded',
      latencyMs: 89,
      errorRate: '1.8%',
    },
  ]);

  // Overall API health indicator for the pill on the right top
  overallApiHealth = computed<'healthy' | 'warning' | 'critical'>(() => {
    const list = this.apiStatus();
    if (list.some((a) => a.status === 'down')) return 'critical';
    if (list.some((a) => a.status === 'degraded')) return 'warning';
    return 'healthy';
  });

  // Average API latency (for "API Response" card)
  avgApiLatencyMs = computed(() => {
    const list = this.apiStatus();
    if (!list.length) return 0;
    const sum = list.reduce((acc, x) => acc + x.latencyMs, 0);
    return Math.round(sum / list.length);
  });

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

  // API cost by provider (mock for now)
  apiCostBreakdown = signal([
    {
      provider: 'Prokerala',
      calls: 18200,
      costUSD: 46.2,
      sharePct: 41,
      costPerThousand: 2.54,
    },
    {
      provider: 'OpenAI',
      calls: 12600,
      costUSD: 61.8,
      sharePct: 55,
      costPerThousand: 4.9,
    },
    {
      provider: 'Infra / Others',
      calls: 3400,
      costUSD: 18.4,
      sharePct: 4,
      costPerThousand: 5.41,
    },
  ]);

  // Engagement stats
  avgCallsPerActiveUser = computed(() => {
    const active = this.activeToday() || 1;
    return this.apiRequestsToday() / active;
  });

  paidConversionRate = computed(() => {
    const total = this.totalUsers() || 1;
    return (this.paidUsers() / total) * 100;
  });

  // ───────── Admin Actions: tabs + search + show/hide ─────────

  adminCategories = signal<AdminCategory[]>([
    { id: 'horoscope', label: 'Horoscope engine', icon: '🔮' },
    { id: 'ai', label: 'AI & content', icon: '🤖' },
    { id: 'monetization', label: 'Monetization & access', icon: '💰' },
    { id: 'infra', label: 'Infrastructure & ops', icon: '🛠️' },
    { id: 'users', label: 'Users & analytics', icon: '👥' },
  ]);

  adminLinks = signal<AdminLink[]>([
    // HOROSCOPE
    {
      id: 'horoscope-settings',
      category: 'horoscope',
      icon: '🌀',
      title: 'Horoscope Settings',
      sub: 'Manage house system, timezones, orbs & calculation rules.',
      route: '/horoscope-config',
    },
    {
      id: 'horoscope-templates',
      category: 'horoscope',
      icon: '📅',
      title: 'Daily / Weekly / Yearly Templates',
      sub: 'Control text templates, tone & length for generated horoscopes.',
      route: '/horoscope-templates',
    },
    {
      id: 'zodiac-library',
      category: 'horoscope',
      icon: '♈',
      title: 'Zodiac & Nakshatra Library',
      sub: 'Maintain sign traits, nakshatra meanings & compatibility rules.',
      route: '/zodiac-library',
    },
    {
      id: 'transit-rules',
      category: 'horoscope',
      icon: '🪐',
      title: 'Transit & Event Rules',
      sub: 'Configure special events (retrogrades, eclipses, yogas, doshas).',
      tag: 'Coming soon',
      disabled: true,
    },

    // AI & CONTENT
    {
      id: 'ai-prompt-studio',
      category: 'ai',
      icon: '🤖',
      title: 'AI Persona & Prompt Studio',
      sub: 'Configure Oracle / Guru personas, base prompts & guardrails.',
      route: '/admin/ai-masters',
    },
    {
      id: 'chat-flows',
      category: 'ai',
      icon: '💬',
      title: 'Chat Flows & Question Library',
      sub: 'Manage suggested questions, flows & chat entry points.',
      tag: 'Coming soon',
      disabled: true,
    },
    {
      id: 'content-moderation',
      category: 'ai',
      icon: '🛡️',
      title: 'Content Moderation',
      sub: 'Block phrases, define safe-response rules & escalation notes.',
      tag: 'Coming soon',
      disabled: true,
    },

    // MONETIZATION & ACCESS
    {
      id: 'plan-management',
      category: 'monetization',
      icon: '📜',
      title: 'Plan Management',
      sub: 'Define tiers, benefits & limits for all plans.',
      route: '/app-plan-management',
    },
    {
      id: 'api-master',
      category: 'monetization',
      icon: '📜',
      title: 'API Master',
      sub: 'Register APIs, methods, base URLs & ownership.',
      route: '/app-api-admin',
    },
    {
      id: 'prompt-management',
      category: 'monetization',
      icon: '📜',
      title: 'Prompt Management',
      sub: 'Central library of prompts & configurations.',
      route: '/app-ai-config-admin',
    },
    {
      id: 'master-management',
      category: 'monetization',
      icon: '📜',
      title: 'Master Management',
      sub: 'Global master data for your ecosystem.',
      route: '/app-master-admin',
    },
    {
      id: 'service-points',
      category: 'monetization',
      icon: '📜',
      title: 'Service Points Management',
      sub: 'Points per horoscope feature & tier.',
      route: '/app-horoscope-points-admin',
    },
    {
      id: 'subscription-plans-catalog',
      category: 'monetization',
      icon: '🎟️',
      title: 'Subscription Plans Catalog',
      sub: 'Weekly / Monthly / Yearly offerings & bundles.',
      tag: 'Coming soon',
      disabled: true,
    },
    {
      id: 'topup-management',
      category: 'monetization',
      icon: '💳',
      title: 'Top-up Management',
      sub: 'Configure Cosmic Points packs & pricing.',
      tag: 'Coming soon',
      disabled: true,
    },
    {
      id: 'chip-rules',
      category: 'monetization',
      icon: '🪙',
      title: 'Chip & Spend Rules',
      sub: 'Chips, points per action & discounts via promos.',
      route: '/app-chip-admin',
    },
    {
      id: 'billing-reports',
      category: 'monetization',
      icon: '📊',
      title: 'Billing & Revenue Reports',
      sub: 'Export revenue, refunds, promo cost & provider fees.',
      tag: 'Coming soon',
      disabled: true,
    },

    // INFRASTRUCTURE & OPS
    {
      id: 'api-management',
      category: 'infra',
      icon: '⚙️',
      title: 'API Management',
      sub: 'Configure provider keys, limits & failover rules.',
      route: '/api-manager',
    },
     {
      id: 'app-api-job-admin',
      category: 'infra',
      icon: '⚙️',
      title: 'API Job Manager',
      sub: 'Trigger & monitor backend API jobs.',
      route: '/admin/app-api-job-admin',
    },
    {
      id: 'api-analytics',
      category: 'infra',
      icon: '📡',
      title: 'API Usage & Cost Explorer',
      sub: 'Requests, latency, errors and cost per provider.',
      tag: 'Coming soon',
      disabled: true,
    },
    {
      id: 'error-logs',
      category: 'infra',
      icon: '🚨',
      title: 'Error Logs & Alerts',
      sub: 'Trace failed calls, stack traces & alert history.',
      tag: 'Coming soon',
      disabled: true,
    },
    {
      id: 'rate-limits',
      category: 'infra',
      icon: '📉',
      title: 'Rate Limits & Throttling',
      sub: 'Control per-user / per-IP call caps & burst rules.',
      tag: 'Coming soon',
      disabled: true,
    },
    {
      id: 'cache-performance',
      category: 'infra',
      icon: '🚀',
      title: 'Cache & Performance',
      sub: 'Cache warmup, invalidation & heavy query monitoring.',
      tag: 'Coming soon',
      disabled: true,
    },
    {
      id: 'feature-flags',
      category: 'infra',
      icon: '🧪',
      title: 'Feature Flags & Experiments',
      sub: 'Gradual rollout for new modules & A/B tests.',
      tag: 'Coming soon',
      disabled: true,
    },
    {
      id: 'upload-apk',
      category: 'infra',
      icon: '📦',
      title: 'Upload Android APK',
      sub: 'Publish the latest build for end users.',
      route: '/upload-apk',
    },

    // USERS & ANALYTICS
    {
      id: 'users-analytics',
      category: 'users',
      icon: '👥',
      title: 'Users & Usage Analytics',
      sub: 'User growth, cohorts, retention & power-user analysis.',
      tag: 'Coming soon',
      disabled: true,
    },
  ]);

  activeAdminCategory = signal<AdminCategoryId>('horoscope');
  adminSearchTerm = signal('');
  adminPanelVisible = signal(true);

  setActiveAdminCategory(cat: AdminCategoryId) {
    this.activeAdminCategory.set(cat);
  }

  toggleAdminPanel() {
    this.adminPanelVisible.update((v) => !v);
  }

  updateAdminSearchTerm(term: string) {
    this.adminSearchTerm.set(term || '');
  }

  activeCategoryLabel = computed(() => {
    const id = this.activeAdminCategory();
    const cat = this.adminCategories().find((c) => c.id === id);
    return cat?.label ?? '';
  });

  filteredAdminLinks = computed(() => {
    const cat = this.activeAdminCategory();
    const term = this.adminSearchTerm().toLowerCase().trim();

    return this.adminLinks().filter((link) => {
      if (link.category !== cat) return false;
      if (!term) return true;
      return (
        link.title.toLowerCase().includes(term) ||
        link.sub.toLowerCase().includes(term)
      );
    });
  });

  // navigation helper (kept for future direct calls)
  goToApiAnalytics() {
    this.router.navigate(['/api-analytics']);
  }

  openUploadApk() {
    // using routerLink in template; keep this if you want programmatic navigation later
  }

  // ───── API cost breakdown with computed share & cost / 1k ─────
  decoratedApiCostBreakdown = computed(() => {
    const list = this.apiCostBreakdown();
    if (!list || list.length === 0) return [];

    const totalCost =
      list.reduce(
        (sum: number, x: any) => sum + (x.costUSD || 0),
        0
      ) || 1;

    return list.map((x: any) => ({
      ...x,
      sharePct: Math.round((x.costUSD / totalCost) * 100),
      costPerThousand: x.calls > 0 ? (x.costUSD / x.calls) * 1000 : 0,
    }));
  });

  // ───── Sidebar global-search index ─────
  private readonly sidebarSearchIndex: SearchMenuItem[] = [
    // Overview
    { label: 'Dashboard', icon: '🌟', routerLink: ['/dashboard'] },
    { label: 'Analytics & Charts', icon: '📊', routerLink: ['/api-analytics'] },

    // Horoscope engine
    {
      label: 'Horoscope Settings',
      icon: '🌀',
      routerLink: ['/horoscope-config'],
    },
    {
      label: 'Daily / Weekly / Yearly Templates',
      icon: '📅',
      routerLink: ['/horoscope-templates'],
    },
    {
      label: 'Zodiac & Nakshatra Library',
      icon: '♈',
      routerLink: ['/zodiac-library'],
    },
    {
      label: 'Transit & Event Rules',
      icon: '🪐',
      routerLink: ['/transit-rules'],
      soon: true,
    },

    // AI & content
    {
      label: 'AI Persona & Prompt Studio',
      icon: '🤖',
      routerLink: ['/admin/ai-masters'],
    },
    {
      label: 'Chat Flows & Question Library',
      icon: '💬',
      routerLink: ['/chat-flows'],
      soon: true,
    },
    {
      label: 'Content Moderation',
      icon: '🛡️',
      routerLink: ['/content-moderation'],
      soon: true,
    },

    // Monetization & access
    {
      label: 'Plan Management',
      icon: '📜',
      routerLink: ['/app-plan-management'],
    },
    {
      label: 'API Master',
      icon: '📡',
      routerLink: ['/app-api-admin'],
    },
    {
      label: 'Prompt Management',
      icon: '✨',
      routerLink: ['/app-ai-config-admin'],
    },
    {
      label: 'Master Management',
      icon: '📂',
      routerLink: ['/app-master-admin'],
    },
    {
      label: 'Service Points Management',
      icon: '🪙',
      routerLink: ['/app-horoscope-points-admin'],
    },
    {
      label: 'Subscription Plans Catalog',
      icon: '🎟️',
      routerLink: ['/promotions'],
      soon: true,
    },
    {
      label: 'Top-up Management',
      icon: '💳',
      routerLink: ['/app-topup-management'],
      soon: true,
    },
    {
      label: 'Chip & Spend Rules',
      icon: '🪙',
      routerLink: ['/app-chip-admin'],
    },
    {
      label: 'Billing & Revenue Reports',
      icon: '📊',
      routerLink: ['/billing-reports'],
      soon: true,
    },

    // Infra & ops
    {
      label: 'API Management',
      icon: '⚙️',
      routerLink: ['/api-manager'],
    },
    {
      label: 'API Usage & Cost Explorer',
      icon: '📡',
      routerLink: ['/api-analytics'],
      soon: true,
    },
    {
      label: 'Error Logs & Alerts',
      icon: '🚨',
      routerLink: ['/error-logs'],
      soon: true,
    },
    {
      label: 'Rate Limits & Throttling',
      icon: '📉',
      routerLink: ['/rate-limits'],
      soon: true,
    },
    {
      label: 'Cache & Performance',
      icon: '🚀',
      routerLink: ['/cache-performance'],
      soon: true,
    },
    {
      label: 'Feature Flags & Experiments',
      icon: '🧪',
      routerLink: ['/feature-flags'],
      soon: true,
    },
    {
      label: 'Upload Android APK',
      icon: '📦',
      routerLink: ['/upload-apk'],
    },

    // Users & analytics
    {
      label: 'Users & Usage Analytics',
      icon: '👥',
      routerLink: ['/users-analytics'],
      soon: true,
    },
  ];

  // computed search results – best matches first
  searchResults(): SearchMenuItem[] {
    const term = this.sidebarSearchTerm.trim().toLowerCase();
    if (!term) return [];

    return this.sidebarSearchIndex
      .map((item) => {
        const label = item.label.toLowerCase();
        const idx = label.indexOf(term);
        return { item, idx };
      })
      .filter((x) => x.idx !== -1)
      .sort((a, b) => {
        if (a.idx !== b.idx) return a.idx - b.idx; // earlier match first
        return a.item.label.localeCompare(b.item.label);
      })
      .map((x) => x.item);
  }
  /* ─────────── Logout (FIXED) ─────────── */

  onLogout() {
    // ✅ Safe logout: clears stored token + user values (your AuthService already does this)
    this.auth.logout();

 
    // ✅ Send user back to sign-in screen
    this.router.navigateByUrl('/signin');
  }
}
