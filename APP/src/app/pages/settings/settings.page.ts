// src/app/pages/settings/settings.page.ts
import {
  Component,
  inject,
  AfterViewInit,
  ViewChild,
  ViewChildren,
  ElementRef,
  QueryList,
  NgZone,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule,ToastController } from '@ionic/angular';
import { Router, RouterLink } from '@angular/router';

import { AuthService } from '../../services/auth.service';
import { AuthSessionService } from '../../services/auth-session.service';
import { AppContextService } from '../../services/app-context.service';

import { BackgroundEffectsComponent } from 'src/shared/background-effects/background-effects.component';
import { environment } from '../../../environments/environment';
import { ChatWidgetComponent } from '../../chat-widget/chat-widget.component';
import { addIcons } from 'ionicons';
import {
  chevronBackOutline,
  chevronForwardOutline,
  diamondOutline,
  cardOutline,
  refreshOutline,
  languageOutline,
  colorPaletteOutline,
  notificationsOutline,
  chatbubblesOutline,
  helpCircleOutline,
  informationCircleOutline,
  shieldCheckmarkOutline,
  documentTextOutline,
  logOutOutline,
  logInOutline,
  trashOutline,
  closeOutline,
  sendOutline,
  timeOutline,
  calendarOutline,
  giftOutline,
  checkmarkDoneOutline,
  settingsOutline,
  closeCircleOutline,
  barChartOutline,
  trendingUpOutline,
  timerOutline,
  searchOutline,
  funnelOutline,
  statsChartOutline,
  cloudDownloadOutline,
  // used in Points modal
  speedometerOutline,
  radioButtonOnOutline,
  filterOutline,
} from 'ionicons/icons';
import { HttpClient } from '@angular/common/http';
import { SubscriptionService, SubscriptionSummary } from '../../services/subscription';
import { LocalDbService } from '../../db/db.service';
import { Browser } from '@capacitor/browser';
type PHRow = import('../../db/db.service').PointsHistoryRow;

addIcons({
  chevronBackOutline,
  chevronForwardOutline,
  diamondOutline,
  cardOutline,
  refreshOutline,
  languageOutline,
  colorPaletteOutline,
  notificationsOutline,
  chatbubblesOutline,
  helpCircleOutline,
  informationCircleOutline,
  shieldCheckmarkOutline,
  documentTextOutline,
  logOutOutline,
  logInOutline,
  trashOutline,
  closeOutline,
  sendOutline,
  timeOutline,
  calendarOutline,
  giftOutline,
  checkmarkDoneOutline,
  settingsOutline,
  closeCircleOutline,
  barChartOutline,
  trendingUpOutline,
  timerOutline,
  searchOutline,
  funnelOutline,
  statsChartOutline,
  cloudDownloadOutline,
  speedometerOutline,
  radioButtonOnOutline,
  filterOutline,
});

// Keys used by HTML: modal.<key>
type ModalName =
  | 'premium'
  | 'about'
  | 'privacy'
  | 'language'
  | 'theme'
  | 'birthchart'
  | 'notifications'
  | 'subscription'
  | 'faq'
  | 'terms'
  | 'pointsHistory';

export type UserSettings = {
  language: 'en' | 'hi' | 'es' | 'fr' | 'de';
  theme: 'cosmic' | 'dark' | 'light' | 'auto';
  birthChart: 'western' | 'vedic';
  notifications: {
    daily: boolean;
    weekly: boolean;
    mercury: boolean;
    moon: boolean;
    transit: boolean;
    compatibility: boolean;
    notifyHour: number; // 0-23
  };
  version: number;
  updatedAt?: string;
};

type SettingsPatch = Partial<Pick<UserSettings, 'language' | 'theme' | 'birthChart' | 'notifications'>>;
interface SupportFaq {
  id: string;
  category: 'account' | 'billing' | 'technical' | 'privacy' | string;
  question: string;
  keywords: string[];
  answer: string;
}

interface SupportMessage {
  role: 'user' | 'bot';
  text: string;
}
interface SupportTicket {
  subject: string;
  details: string;
  screenshot?: File | null;
  screenshotName?: string | null;
  captcha: boolean;
}
@Component({
  standalone: true,
  selector: 'app-settings',
  templateUrl: './settings.page.html',
  styleUrls: ['./settings.page.scss'],
  imports: [CommonModule, FormsModule, IonicModule, RouterLink, BackgroundEffectsComponent, ChatWidgetComponent],
})
export class SettingsPage implements AfterViewInit {
   constructor(
    private http: HttpClient,
    /* your other injections */
  ) {}
  // ----------------- Injected services -----------------
  private router = inject(Router);
  private auth = inject(AuthService);
  private session = inject(AuthSessionService, { optional: true });
  private ctx = inject(AppContextService, { optional: true });
  private toastCtrl = inject(ToastController);
 @ViewChild('supportBody') supportBodyRef?: ElementRef<HTMLDivElement>;
  @ViewChild('fileInput') fileInputRef?: ElementRef<HTMLInputElement>;
  private subscriptionApi = inject(SubscriptionService);
  private localDb = inject(LocalDbService);

  private zone = inject(NgZone);

  // ----------------- Header / account state -----------------
  isLoggedIn = false;

  // ----------------- Settings: local-first cache + server sync -----------------
  settingsLoading = false;
  settingsError: string | null = null;
  private currentSettings: UserSettings | null = null;

  // ----------------- Modals -----------------
  modal: Record<ModalName, boolean> = {
    premium: false,
    about: false,
    privacy: false,
    language: false,
    theme: false,
    birthchart: false,
    notifications: false,
    subscription: false,
    faq: false,
    terms: false,
    pointsHistory: false,
  };
 supportOpen = false;

  messages: SupportMessage[] = [];
  chatText = '';

  faqs: SupportFaq[] = [];
  suggestions: SupportFaq[] = [];

  showForm = false;
  ticket: SupportTicket = {
    subject: '',
    details: '',
    screenshot: null,
    screenshotName: null,
    captcha: false
  };
  ticketError: string | null = null;
  ticketSuccess: string | null = null;
  openModal(key: ModalName) {
    this.modal[key] = true;

    if (key === 'subscription') {
      this.loadSubscriptionSummary().catch(() => {});
    }

    if (key === 'pointsHistory') {
      this.pointsModalOpen = true;
      this.setHistoryRange(this.historyRange);
      this.loadLocalHistory()
        .then(async () => {
          if (!this.allRows.length) {
            const token = (localStorage.getItem('auth_token') || '').trim();
            if (token) await this.syncPointsHistory();
          }
        })
        .catch(() => {});
    }

    // ensure latest settings for settings modals
    if (key === 'language' || key === 'theme' || key === 'birthchart' || key === 'notifications') {
      if (!this.isLoggedIn) return;
      this.loadUserSettingsLocalFirst().catch(() => {});
    }
  }

  closeModal(key: ModalName) {
    this.modal[key] = false;
    if (key === 'pointsHistory') this.pointsModalOpen = false;
  }

 

  // ----------------- Notifications modal state -----------------
  toggles = {
    daily: true,
    weekly: true,
    mercury: true,
    moon: false,
    transit: false,
    compatibility: false,
  };
  notifyHour = 9;

  toggle(key: keyof typeof this.toggles) {
    this.toggles[key] = !this.toggles[key];
  }

  async saveNotifications() {
    const patch: SettingsPatch = {
      notifications: {
        daily: !!this.toggles.daily,
        weekly: !!this.toggles.weekly,
        mercury: !!this.toggles.mercury,
        moon: !!this.toggles.moon,
        transit: !!this.toggles.transit,
        compatibility: !!this.toggles.compatibility,
        notifyHour: Number(this.notifyHour) || 0,
      },
    };

    await this.persistSettingsPatch(patch);
    alert('Notification settings saved! 🔔');
    this.closeModal('notifications');
  }

  // ----------------- Language modal state -----------------
  selectedLanguage: 'en' | 'hi' | 'es' | 'fr' | 'de' = 'en';

  selectLanguage(code: 'en' | 'hi' | 'es' | 'fr' | 'de') {
    this.selectedLanguage = code;
  }

 async saveLanguage() {
  const before = this.currentSettings?.language || this.selectedLanguage;

  await this.persistSettingsPatch({ language: this.selectedLanguage });

  const after = this.currentSettings?.language || this.selectedLanguage;

  this.closeModal('language');

  // logout only if changed
  if (before !== after) {
    await this.logoutAfterToast('language');
  }
}


  // ----------------- Theme modal state -----------------
  selectedTheme: 'cosmic' | 'dark' | 'light' | 'auto' = 'cosmic';

  selectTheme(theme: 'cosmic' | 'dark' | 'light' | 'auto') {
    this.selectedTheme = theme;
  }

 async saveTheme() {
  const before = this.currentSettings?.theme || this.selectedTheme;

  await this.persistSettingsPatch({ theme: this.selectedTheme });

  const after = this.currentSettings?.theme || this.selectedTheme;

  this.closeModal('theme');

  if (before !== after) {
    await this.logoutAfterToast('theme');
  }
}


  // ----------------- Birth chart modal state -----------------
  // NOTE: keep your typo 'westren' (used in HTML bindings), map to western in save
  selectedBirthChart: 'westren' | 'vedic' = 'westren';

  selectBirthChart(bir: 'westren' | 'vedic') {
    this.selectedBirthChart = bir;
  }

  async saveBirthChart() {
  const before = this.currentSettings?.birthChart || (this.selectedBirthChart === 'vedic' ? 'vedic' : 'western');

  const mapped: 'western' | 'vedic' = this.selectedBirthChart === 'vedic' ? 'vedic' : 'western';
  await this.persistSettingsPatch({ birthChart: mapped });

  const after = this.currentSettings?.birthChart || mapped;

  this.closeModal('birthchart');

  if (before !== after) {
    await this.logoutAfterToast('birthChart');
  }
}

  // ----------------- Support chat (drawer) -----------------
  
  // ----------------- Account & subscription -----------------
  toggleLogin() {
    this.isLoggedIn = !this.isLoggedIn;
  }
async openExternalUrl(url: string): Promise<void> {
  try {
    // Prefer in-app browser (Capacitor)
    await Browser.open({ url });
  } catch (err) {
    // Fallback for web / if Browser not available
    window.open(url, '_blank');
  }
}
  restorePurchases() {
    alert('Restoring purchases…\n\n✓ Premium Monthly subscription restored\n✓ Ad-free experience activated');
  }

  cancelSubscription() {
    const ok = confirm('Cancel Premium subscription?\nYou will keep access until the end of this billing period.');
    if (ok) {
      alert('Subscription cancelled.');
      this.closeModal('subscription');
    }
  }

  switchPlan() {
    alert('Switching plan (demo).\nIntegrate your real billing flow here.');
  }

  openSystemBilling() {
    alert('Opening system billing settings… (App Store / Google Play)');
  }

  upgradeToPremium() {
    alert('Redirecting to store for Premium upgrade…');
    this.closeModal('premium');
  }

  // ----------------- Danger zone -----------------
  confirmLogout() {
    if (confirm('Are you sure you want to logout?')) this.logout();
  }

  openDeleteModal() {
    const txt = prompt('⚠️ DELETE ACCOUNT\n\nThis will permanently delete your data.\n\nType "DELETE" to confirm:');
    if (txt === 'DELETE') alert('Account deletion initiated. You will receive a confirmation email.');
    else if (txt !== null) alert('Deletion cancelled. Please type "DELETE" exactly to confirm.');
  }

  // ----------------- Navigation -----------------
  goBack() {
    if (history.length > 1) history.back();
    else this.router.navigateByUrl('/home');
  }

  goLogin() {
    this.router.navigateByUrl('/login');
  }

  async logout() {
    this.session?.clearAll();
    localStorage.clear();
    sessionStorage.clear();
    await this.auth.logout();

    try {
      this.session?.clearAll?.();
    } catch {}
    try {
      (this.ctx as any)?.clear?.();
    } catch {}

    this.router.navigateByUrl('/landing-start', { replaceUrl: true });
  }

  goToAccountProfile() {
    this.router.navigateByUrl('/details');
  }

  // ----------------- Subscription summary -----------------
  summary: SubscriptionSummary | null = null;
  loadingSummary = false;
  summaryError: string | null = null;

  async loadSubscriptionSummary(): Promise<void> {
    this.loadingSummary = true;
    this.summaryError = null;

    try {
      const token = localStorage.getItem('auth_token') || '';
      if (!token) throw new Error('Missing auth token');

      const result = await this.subscriptionApi.fetchSummary(token);
      this.summary = result;

      const userId = this.getUserEmail(); // email as key
      if (userId) await this.localDb.saveSubscription(userId, result);
    } catch (e: any) {
      this.summaryError = e?.message || 'Failed to load subscription';
      try {
        const userId = this.getUserEmail();
        if (userId) this.summary = await this.localDb.getSubscription(userId);
      } catch {}
    } finally {
      this.loadingSummary = false;
    }
  }

  // promo input model
  promoCode = '';
  applyPromo(): void {
    const code = (this.promoCode || '').trim();
    if (!code) {
      alert('Enter a promo code');
      return;
    }
    alert(`Applying code: ${code}`);
  }

  // ----------------- Carousel wiring (plans) -----------------
  @ViewChild('plansRow', { static: false }) plansRow!: ElementRef<HTMLDivElement>;
  @ViewChildren('planCard') planCards!: QueryList<ElementRef<HTMLDivElement>>;

  activePlanIndex = 0;
  planDots: number[] = [];
  private io?: IntersectionObserver;
  private rafPending = false;

  ngAfterViewInit(): void {
    setTimeout(() => this.setupPlansObserver(), 0);
    this.planCards?.changes?.subscribe(() => this.setupPlansObserver());
  }

  // Ionic lifecycle
  ionViewWillEnter(): void {
    this.isLoggedIn = this.isAuthed();
    if (this.isLoggedIn) this.loadUserSettingsLocalFirst().catch(() => {});
  }

  private setupPlansObserver(): void {
    const row = this.plansRow?.nativeElement;
    if (!row) return;

    const cards = Array.from(row.querySelectorAll('.plan-card')) as HTMLElement[];
    this.planDots = Array.from({ length: cards.length }, (_, i) => i);

    if (this.io) this.io.disconnect();

    const thresholds: number[] = [];
    for (let t = 0; t <= 1.0; t += 0.05) thresholds.push(+t.toFixed(2));

    this.io = new IntersectionObserver(
      (entries) => {
        let bestIdx = this.activePlanIndex;
        let best = 0;

        for (const e of entries) {
          const idx = cards.indexOf(e.target as HTMLElement);
          if (idx !== -1 && e.intersectionRatio > best) {
            best = e.intersectionRatio;
            bestIdx = idx;
          }
        }

        if (bestIdx !== this.activePlanIndex) this.zone.run(() => (this.activePlanIndex = bestIdx));
      },
      { root: row, threshold: thresholds }
    );

    cards.forEach((el) => this.io!.observe(el));
  }

  onPlansScroll(): void {
    if (this.rafPending) return;

    this.rafPending = true;
    requestAnimationFrame(() => {
      this.rafPending = false;

      const row = this.plansRow?.nativeElement;
      if (!row) return;

      const first = row.querySelector('.plan-card') as HTMLElement | null;
      if (!first) return;

      const gap = 12;
      const cardW = first.getBoundingClientRect().width;
      const idx = Math.round(row.scrollLeft / (cardW + gap));
      const clamped = Math.max(0, Math.min(idx, this.planDots.length - 1));

      if (clamped !== this.activePlanIndex) this.zone.run(() => (this.activePlanIndex = clamped));
    });
  }

  scrollToPlan(i: number): void {
    const row = this.plansRow?.nativeElement;
    if (!row) return;

    const cards = row.querySelectorAll('.plan-card');
    const target = cards[i] as HTMLElement | undefined;
    if (!target) return;

    target.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  }

  // ----------------- Points History -----------------
  historyRange: '1m' | '3m' = '1m';
  pointsModalOpen = false;

  pointsRows: PHRow[] = [];
  allRows: PHRow[] = [];

  loadingHistory = false;
  historyError: string | null = null;
  historyLastSync: string | null = null;

  tab: 'time' | 'cat' = 'time';
  filter = {
    from: this.dateIso(this.daysAgo(30)),
    to: this.dateIso(new Date()),
    category: 'All',
    query: '',
  };

  categories: string[] = ['All'];
  stats = { totalQ: 0, totalPts: 0, avgPerQ: 0, topCategory: '—' };

  timeChart = { path: '', max: 0, labels: [] as string[] };
  catChart = { rows: [] as Array<{ label: string; value: number }>, max: 0 };

  openPointsHistoryModal() {
    this.pointsModalOpen = true;
    this.setHistoryRange(this.historyRange);
    this.loadLocalHistory().catch(() => {});
  }

  closePointsHistoryModal() {
    this.pointsModalOpen = false;
  }

  setHistoryRange(v?: '1m' | '3m' | string | null) {
    const val: '1m' | '3m' = v === '3m' ? '3m' : '1m';
    this.historyRange = val;

    const days = val === '3m' ? 90 : 30;
    this.filter.from = this.dateIso(this.daysAgo(days));
    this.filter.to = this.dateIso(new Date());

    this.loadLocalHistory().catch(() => {});
  }

  // Local-first loader (auto-sync if empty)
  async loadLocalHistory() {
    this.historyError = null;

    const uid = this.getUserEmail();
    if (!uid) {
      this.historyError = 'Not logged in';
      this.pointsRows = [];
      this.allRows = [];
      return;
    }

    const raw = await this.localDb.getPointsHistory(uid);
    const rows: PHRow[] = Array.isArray(raw) ? raw : [];

    rows.sort(
      (a, b) =>
        new Date(b.serverTs || b.clientTs || 0).getTime() - new Date(a.serverTs || a.clientTs || 0).getTime()
    );

    this.allRows = rows;

    const set = new Set<string>();
    for (const r of rows) set.add(this.categoryOf(r));
    this.categories = ['All', ...Array.from(set).sort((a, b) => a.localeCompare(b))];

    this.applyFilters();

    if (!rows.length) {
      const token = (localStorage.getItem('auth_token') || '').trim();
      if (token) {
        try {
          await this.syncPointsHistory();
        } catch {}
      }
    }
  }

  // Server sync
  async syncPointsHistory() {
    if (this.loadingHistory) return;

    this.loadingHistory = true;
    this.historyError = null;

    try {
      const serverRows: any[] = await this.subscriptionApi.getHistory(200);

      const norm: PHRow[] = (serverRows || []).map((it: any) => ({
        id: it.id,
        opening: +it.opening || 0,
        spend: +it.spend || 0,
        closing: +it.closing || 0,
        reason: it.reason,
        location: it.location ?? null,
        question: it.question ?? null,
        clientTs: it.clientTs ?? null,
        serverTs: it.serverTs ?? null,
      }));

      norm.sort(
        (a, b) =>
          new Date(b.serverTs || b.clientTs || 0).getTime() - new Date(a.serverTs || a.clientTs || 0).getTime()
      );

      this.allRows = norm;

      const set = new Set<string>();
      for (const r of this.allRows) set.add(this.categoryOf(r));
      this.categories = ['All', ...Array.from(set).sort((a, b) => a.localeCompare(b))];

      this.applyFilters();
      this.historyLastSync = new Date().toISOString();
    } catch (e: any) {
      this.historyError = e?.message || 'Sync failed';
    } finally {
      this.loadingHistory = false;
    }
  }

  applyFilters() {
    const fromTs = new Date(this.filter.from + 'T00:00:00').getTime();
    const toTs = new Date(this.filter.to + 'T23:59:59').getTime();

    const q = (this.filter.query || '').trim().toLowerCase();
    const cat = this.filter.category;

    const rows = this.allRows.filter((r) => {
      const t = new Date(r.serverTs || r.clientTs || 0).getTime();
      if (!(t >= fromTs && t <= toTs)) return false;
      if (cat && cat !== 'All' && this.categoryOf(r) !== cat) return false;
      if (q && !(r.question || '').toLowerCase().includes(q)) return false;
      return true;
    });

    this.pointsRows = rows;
    this.computeStats(rows);
    this.buildTimeChart(rows, fromTs, toTs);
    this.buildCatChart(rows);
  }

  resetFilters() {
    this.filter = {
      from: this.dateIso(this.daysAgo(this.historyRange === '3m' ? 90 : 30)),
      to: this.dateIso(new Date()),
      category: 'All',
      query: '',
    };
    this.applyFilters();
  }

  setQuick(days: number) {
    this.filter.from = this.dateIso(this.daysAgo(days));
    this.filter.to = this.dateIso(new Date());
    this.applyFilters();
  }

  computeStats(rows: PHRow[]) {
    const totalQ = rows.length;
    const totalPts = rows.reduce((s, r) => s + (Number(r.spend) || 0), 0);
    const avg = totalQ ? Math.round(totalPts / totalQ) : 0;

    const byCat = new Map<string, number>();
    for (const r of rows) {
      const c = this.categoryOf(r);
      byCat.set(c, (byCat.get(c) || 0) + (Number(r.spend) || 0));
    }

    let topCategory = '—',
      max = -1;
    for (const [k, v] of byCat.entries()) {
      if (v > max) {
        max = v;
        topCategory = k;
      }
    }

    this.stats = { totalQ, totalPts, avgPerQ: avg, topCategory };
  }

  buildTimeChart(rows: PHRow[], fromTs: number, toTs: number) {
    const oneDay = 86400000;
    const n = Math.max(1, Math.round((toTs - fromTs) / oneDay) + 1);

    const buckets = new Array(n).fill(0);
    const labels: string[] = [];

    for (let i = 0; i < n; i++) {
      const d = new Date(fromTs + i * oneDay);
      labels.push(d.toLocaleDateString(undefined, { day: '2-digit', month: 'short' }));
    }

    for (const r of rows) {
      const t = new Date(r.serverTs || r.clientTs || 0).getTime();
      const idx = Math.min(n - 1, Math.max(0, Math.floor((t - fromTs) / oneDay)));
      buckets[idx] += Number(r.spend) || 0;
    }

    const h = 120;
    const max = Math.max(10, ...buckets);
    const y = (v: number) => h - (v / max) * h;
    const x = (i: number) => 12 + i * 24;

    let path = '';
    buckets.forEach((v, i) => {
      path += `${i === 0 ? 'M' : 'L'}${x(i)},${y(v)} `;
    });

    this.timeChart = { path, max, labels };
  }

  buildCatChart(rows: PHRow[]) {
    const byCat = new Map<string, number>();
    for (const r of rows) {
      const c = this.categoryOf(r);
      byCat.set(c, (byCat.get(c) || 0) + (Number(r.spend) || 0));
    }

    const arr = Array.from(byCat.entries())
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value);

    const max = Math.max(10, ...arr.map((a) => a.value));
    this.catChart = { rows: arr, max };
  }

  exportCsv() {
    const head = ['Date', 'Category', 'Question', 'Spend', 'Opening', 'Closing'];
    const lines = [head.join(',')];

    for (const r of this.pointsRows) {
      const d = this.asDateTime(r.serverTs || r.clientTs);
      const row = [
        d,
        `"${this.categoryOf(r)}"`,
        `"${(r.question || '').replace(/"/g, '""')}"`,
        `-${Number(r.spend) || 0}`,
        `${Number(r.opening) || 0}`,
        `${Number(r.closing) || 0}`,
      ];
      lines.push(row.join(','));
    }

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = `points-history.csv`;
    a.click();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // ----------------- Formatting & utils -----------------
  asDateTime(ts?: string | null) {
    return this.asDate(ts);
  }

  daysAgo(n: number) {
    const d = new Date();
    d.setDate(d.getDate() - n);
    return d;
  }

  dateIso(d: Date) {
    const p = (x: number) => String(x).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  asDate(ts?: string | null): string {
    if (!ts) return '—';
    const d = new Date(ts);
    if (isNaN(d.valueOf())) return '—';
    return d.toLocaleString();
  }

  categoryOf(r: PHRow): string {
    const key = (r.reason || '').toLowerCase();
    const map: Record<string, string> = {
      ai_message: 'Personal AI Insight',
      daily: 'Daily Horoscope',
      weekly: 'Weekly Forecast',
      monthly: 'Monthly Outlook',
      compat: 'Compatibility',
      tarot: 'Tarot Reading',
      panchang: 'Panchang',
    };
    return map[key] || this.titleCase(key || 'Other');
  }

  private titleCase(s: string) {
    return s.replace(/[_-]+/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase());
  }

  // ----------------- Auth helpers (matches your storage) -----------------
  private getAuthToken(): string {
    return (localStorage.getItem('auth_token') || '').trim();
  }

  private getUserEmail(): string {
    const sesEmail =
      (this.session as any)?.snapshot?.user?.email ||
      (this.session as any)?.getSession?.()?.user?.email ||
      (this.auth as any)?.currentUser?.()?.email ||
      '';

    return String(sesEmail || localStorage.getItem('user_email') || '')
      .trim()
      .toLowerCase();
  }

  private isAuthed(): boolean {
    return !!this.getAuthToken() && !!this.getUserEmail();
  }

  // ----------------- Settings URL normalizer (prevents /api/api) -----------------
  private settingsEndpoint(): string {
    const base = String(environment.apiBase || '').replace(/\/+$/, '');
    const withApi = /\/api$/.test(base) ? base : `${base}/api`;
    return `${withApi}/me/settings`;
  }

  // ----------------- Settings cache + sync -----------------
  private cacheKeyForSettings(userEmail: string): string {
    return `settings_cache::${String(userEmail || '').toLowerCase()}`;
  }

  private readSettingsCache(userEmail: string): UserSettings | null {
    try {
      const raw = localStorage.getItem(this.cacheKeyForSettings(userEmail));
      if (!raw) return null;

      const obj = JSON.parse(raw);
      if (!obj || typeof obj !== 'object') return null;

      return obj as UserSettings;
    } catch {
      return null;
    }
  }

  private writeSettingsCache(userEmail: string, settings: UserSettings): void {
    try {
      localStorage.setItem(this.cacheKeyForSettings(userEmail), JSON.stringify(settings));
    } catch {}
  }

  private applySettingsToUI(settings: UserSettings): void {
    this.currentSettings = settings;

    if (settings.language) this.selectedLanguage = settings.language;
    if (settings.theme) this.selectedTheme = settings.theme;

    if (settings.birthChart) {
      this.selectedBirthChart = settings.birthChart === 'vedic' ? 'vedic' : 'westren';
    }

    const n = settings.notifications;
    if (n) {
      this.toggles.daily = !!n.daily;
      this.toggles.weekly = !!n.weekly;
      this.toggles.mercury = !!n.mercury;
      this.toggles.moon = !!n.moon;
      this.toggles.transit = !!n.transit;
      this.toggles.compatibility = !!n.compatibility;
      this.notifyHour = Number(n.notifyHour ?? 9);
    }
  }

  private async fetchSettingsFromServer(): Promise<UserSettings | null> {
    const token = this.getAuthToken();
    if (!token) throw new Error('Missing auth token');

    const r = await fetch(this.settingsEndpoint(), {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });

    const data = await r.json().catch(() => ({} as any));
    if (!r.ok || !data?.ok) return null;

    return data.settings as UserSettings;
  }

  private async patchSettingsToServer(clientVersion: number, patch: SettingsPatch): Promise<UserSettings | null> {
    const token = this.getAuthToken();
    if (!token) throw new Error('Missing auth token');

    const r = await fetch(this.settingsEndpoint(), {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ clientVersion, patch }),
    });

    const data = await r.json().catch(() => ({} as any));
    if (!r.ok || !data?.ok) throw new Error(data?.error || 'settings_patch_failed');

    return data.settings as UserSettings;
  }

  async loadUserSettingsLocalFirst(): Promise<void> {
    if (!this.isAuthed()) return;

    const email = this.getUserEmail();
    if (!email) return;

    this.settingsLoading = true;
    this.settingsError = null;

    try {
      const cached = this.readSettingsCache(email);
      if (cached) this.applySettingsToUI(cached);

      const server = await this.fetchSettingsFromServer();
      if (server) {
        this.writeSettingsCache(email, server);
        this.applySettingsToUI(server);
      }
    } catch (e: any) {
      this.settingsError = e?.message || 'Failed to load settings';
    } finally {
      this.settingsLoading = false;
    }
  }

  private async persistSettingsPatch(patch: SettingsPatch): Promise<void> {
    if (!this.isAuthed()) {
      this.goLogin();
      return;
    }

    const email = this.getUserEmail();
    if (!email) {
      this.goLogin();
      return;
    }

    const base: UserSettings =
      this.currentSettings ||
      this.readSettingsCache(email) ||
      ({
        language: this.selectedLanguage,
        theme: this.selectedTheme,
        birthChart: this.selectedBirthChart === 'vedic' ? 'vedic' : 'western',
        notifications: {
          daily: !!this.toggles.daily,
          weekly: !!this.toggles.weekly,
          mercury: !!this.toggles.mercury,
          moon: !!this.toggles.moon,
          transit: !!this.toggles.transit,
          compatibility: !!this.toggles.compatibility,
          notifyHour: Number(this.notifyHour) || 0,
        },
        version: 0,
        updatedAt: new Date().toISOString(),
      } as UserSettings);

    const merged: UserSettings = {
      ...base,
      ...patch,
      notifications: patch.notifications ? (patch.notifications as any) : base.notifications,
      version: base.version ?? 0,
      updatedAt: new Date().toISOString(),
    };

    // local-first UX
    this.writeSettingsCache(email, merged);
    this.applySettingsToUI(merged);

    // server sync
    try {
      const clientVersion = Number(base?.version ?? 0) || 0;
      const saved = await this.patchSettingsToServer(clientVersion, patch);
      if (saved) {
        this.writeSettingsCache(email, saved);
        this.applySettingsToUI(saved);
      }
    } catch (e: any) {
      this.settingsError = e?.message || 'Failed to sync settings to server';
    }
  }
private async toastLogoutRequired(reason: 'language'|'theme'|'birthChart'): Promise<void> {
  const label =
    reason === 'language' ? 'Language' :
    reason === 'theme' ? 'Theme' :
    'Birth chart';

  const t = await this.toastCtrl.create({
    message: `✅ ${label} updated. For changes to take effect, the app will logout. Please login again.`,
    duration: 2200,
    position: 'bottom',
    buttons: [{ text: 'OK', role: 'cancel' }],
  });

  await t.present();
}

private async logoutAfterToast(reason: 'language'|'theme'|'birthChart') {
  // show toast first
  await this.toastLogoutRequired(reason);

  // give user a moment to read it
  setTimeout(() => {
    void this.logout();
  }, 1500);
}

  readonly Math = Math;
  // 🔢 Pagination state
pageSize = 10;
currentPage = 1;

get totalPages(): number {
  return this.pointsRows && this.pointsRows.length
    ? Math.ceil(this.pointsRows.length / this.pageSize)
    : 1;
}

get pagedRows() {
  if (!this.pointsRows) return [];
  const start = (this.currentPage - 1) * this.pageSize;
  return this.pointsRows.slice(start, start + this.pageSize);
}

goToPage(page: number) {
  if (!this.pointsRows?.length) return;
  const safe = Math.min(Math.max(page, 1), this.totalPages);
  this.currentPage = safe;
}

nextPage() {
  this.goToPage(this.currentPage + 1);
}

prevPage() {
  this.goToPage(this.currentPage - 1);
}
 onInsightFromChat(event: any) {
    console.log('Insight from chat:', event);
    // 👉 You can map insights to toasts, logs, or tracking here
  }
   ngOnInit(): void {
    this.loadSupportFaqs();
  }

  openSupportDrawer() {
    this.router.navigate(['/support']);
  }
async showComingSoon(kind: 'language' | 'theme'): Promise<void> {
  const msg =
    kind === 'language'
      ? 'More languages are coming soon ✨'
      : 'More themes are coming soon ✨';

  const t = await this.toastCtrl.create({
    message: msg,
    duration: 2000,
    position: 'bottom',
  });

  await t.present();
}


  private loadSupportFaqs() {
    this.http
      .get<SupportFaq[]>('assets/support/support-faq.json')
      .subscribe({
        next: (data) => (this.faqs = data || []),
        error: (err) => {
          console.error('Failed to load support FAQ JSON', err);
          this.faqs = [];
        }
      });
  }

  quick(kind: 'privacy' | 'billing' | 'technical' | 'account') {
    let preset = '';

    if (kind === 'billing') {
      preset = 'I have a question about my subscription and billing.';
    } else if (kind === 'technical') {
      preset = 'I am facing a technical issue in the app.';
    } else if (kind === 'account') {
      preset = 'I need help with my login or account.';
    } else if (kind === 'privacy') {
      preset = 'I have a question about my data and privacy.';
    }

    if (preset) {
      this.chatText = preset;
      this.send();
    }
  }

   send() {
    const text = (this.chatText || '').trim();
    if (!text) return;

    this.messages.push({ role: 'user', text });
    this.chatText = '';
    this.suggestions = [];

    const reply = this.findBestAnswer(text);
    this.messages.push({ role: 'bot', text: reply });

    this.scrollConversationToBottom();
  }

  private findBestAnswer(userText: string): string {
    if (!this.faqs || !this.faqs.length) {
      return 'Thanks for your message ✨ Our support team will review it and get back to you soon.';
    }

    const text = userText.toLowerCase();
    let best: SupportFaq | null = null;
    let bestScore = 0;

    for (const faq of this.faqs) {
      let score = 0;
      for (const kw of faq.keywords || []) {
        if (text.includes(kw.toLowerCase())) {
          score++;
        }
      }
      if (score > bestScore) {
        bestScore = score;
        best = faq;
      }
    }

    if (best && bestScore > 0) {
      return best.answer;
    }

    return 'Thank you for your question 💫 I couldn’t match it to our quick answers, but your message has been captured. You can also send a detailed ticket via “Still need help?”.';
  }
  onChatTextChange(ev: any) {
    const value: string = ev?.detail?.value ?? this.chatText ?? '';
    this.chatText = value;
    this.updateSuggestions(value);
  }

  private updateSuggestions(text: string) {
    const q = (text || '').toLowerCase().trim();
    if (!q || q.length < 2 || !this.faqs?.length) {
      this.suggestions = [];
      return;
    }

    const results: { faq: SupportFaq; score: number }[] = [];

    for (const faq of this.faqs) {
      let score = 0;
      const lcQuestion = faq.question.toLowerCase();

      if (lcQuestion.includes(q)) {
        score += 2;
      }

      for (const kw of faq.keywords || []) {
        const k = kw.toLowerCase();
        if (q.includes(k) || k.includes(q)) {
          score += 1;
        }
      }

      if (score > 0) {
        results.push({ faq, score });
      }
    }

    results.sort((a, b) => b.score - a.score);
    this.suggestions = results.slice(0, 4).map((r) => r.faq);
  }

  selectSuggestion(faq: SupportFaq) {
    this.chatText = faq.question;
    this.suggestions = [];
    this.send();
  }

  insertMagic() {
    if (!this.chatText || !this.chatText.trim()) {
      this.chatText = 'I have a question about my SohumAstro AI account.';
    } else {
      this.chatText = this.chatText.trimEnd() + ' ✨';
    }
  }

 

  

  private scrollConversationToBottom() {
    const el = this.supportBodyRef?.nativeElement;
    if (!el) return;

    setTimeout(() => {
      try {
        el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
      } catch {
        el.scrollTop = el.scrollHeight;
      }
    }, 50);
  }

  // 📝 Ticket form

  toggleSupportForm() {
    this.showForm = !this.showForm;
    this.ticketError = null;
    this.ticketSuccess = null;
    this.scrollConversationToBottom();
  }

  onScreenshotSelected(event: any) {
    const file: File | undefined = event?.target?.files?.[0];
    this.ticket.screenshot = file || null;
    this.ticket.screenshotName = file ? file.name : null;
  }

  submitSupportForm() {
    this.ticketError = null;
    this.ticketSuccess = null;

    const subject = (this.ticket.subject || '').trim();
    const details = (this.ticket.details || '').trim();

    if (!subject) {
      this.ticketError = 'Please enter your question (max 240 characters).';
      return;
    }
    if (subject.length > 240) {
      this.ticketError = 'Your question is too long. Please keep it under 240 characters.';
      return;
    }
    if (!details) {
      this.ticketError = 'Please describe the issue you are facing.';
      return;
    }
    if (!this.ticket.captcha) {
      this.ticketError = 'Please confirm you are not a robot.';
      return;
    }

    // TODO: send to backend API
    console.log('Support ticket payload', this.ticket);

    this.ticketSuccess = 'Thank you! Your request has been sent to our support team.';

    // Reset fields (keep form open so user sees success)
    this.ticket = {
      subject: '',
      details: '',
      screenshot: null,
      screenshotName: null,
      captcha: false
    };
    if (this.fileInputRef?.nativeElement) {
      this.fileInputRef.nativeElement.value = '';
    }
  }
  ticketSummary = '';
ticketDetails = '';
ticketFileName = '';
ticketFile: File | null = null;
ticketCaptchaChecked = false;


onTicketFileChange(ev: Event) {
  const input = ev.target as HTMLInputElement;
  const file = input.files?.[0] || null;
  this.ticketFile = file;
  this.ticketFileName = file ? file.name : '';
}

backToChat() {
  this.showForm = false;
  this.ticketError = '';
  this.ticketSuccess = '';
}

submitTicket() {
  this.ticketError = '';
  this.ticketSuccess = '';

  if (!this.ticketSummary.trim()) {
    this.ticketError = 'Please enter a short question.';
    return;
  }
  if (!this.ticketCaptchaChecked) {
    this.ticketError = 'Please confirm you are not a robot.';
    return;
  }

  // TODO: send to backend
  // include: ticketSummary, ticketDetails, ticketFile

  this.ticketSuccess = 'Your support request has been sent. 💫';
}
}
