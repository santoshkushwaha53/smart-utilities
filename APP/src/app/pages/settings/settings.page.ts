// src/app/pages/settings/settings.page.ts
import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { Router } from '@angular/router';
import { AfterViewInit, ViewChild, ViewChildren, ElementRef, QueryList, NgZone } from '@angular/core';

import { AuthService } from '../../services/auth.service';
import { AuthSessionService } from '../../services/auth-session.service';
import { AppContextService } from '../../services/app-context.service';
import { addIcons } from 'ionicons';
import { RouterLink } from '@angular/router';
import { BackgroundEffectsComponent } from 'src/shared/background-effects/background-effects.component';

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
  cloudDownloadOutline
} from 'ionicons/icons';

import { SubscriptionService, SubscriptionSummary } from '../../services/subscription';
import { LocalDbService } from '../../db/db.service';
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
  cloudDownloadOutline
});

// ---- Points History (local-first) ----
type PointsHistoryRow = {
  id: string;
  opening: number;
  spend: number;
  closing: number;
  reason: string;
  location?: string | null;
  question?: string | null;
  clientTs?: string | null;
  serverTs?: string | null;
};

// Keys that appear in your HTML as modal.<key>
type ModalName =
  | 'premium'
  | 'about'
  | 'privacy'
  | 'language'
  | 'theme'
  | 'notifications'
  | 'subscription'
  | 'faq'
  | 'terms'
  | 'pointsHistory';

@Component({
  standalone: true,
  selector: 'app-settings',
  templateUrl: './settings.page.html',
  styleUrls: ['./settings.page.scss'],
  imports: [CommonModule, FormsModule, IonicModule, RouterLink,BackgroundEffectsComponent],
})
export class SettingsPage implements AfterViewInit {
  // ----- Injected services -----
  private router = inject(Router);
  private auth = inject(AuthService);
  private session = inject(AuthSessionService, { optional: true });
  private ctx = inject(AppContextService, { optional: true });

  private subscriptionApi: SubscriptionService = inject(SubscriptionService);
  private localDb = inject(LocalDbService);

  // ----------------- Header / account state used by HTML -----------------
  isLoggedIn = false;

  // ---- Points History UI state ----
  historyRange: '1m' | '3m' = '1m';
  history: PointsHistoryRow[] = [];
  loadingHistory = false;
  historyError: string | null = null;
  lastSyncedAt: string | null = null;

  pointsModalOpen = false;
  pointsRows: import('../../db/db.service').PointsHistoryRow[] = [];
  historyLastSync: string | null = null;

  // ----------------- Modals -----------------
  modal: Record<ModalName, boolean> = {
    premium: false,
    about: false,
    privacy: false,
    language: false,
    theme: false,
    notifications: false,
    subscription: false,
    faq: false,
    terms: false,
    pointsHistory: false,
  };

  // Open/close helpers (non-breaking)
  openModal(key: ModalName) {
    this.modal[key] = true;

    if (key === 'subscription') {
      this.loadSubscriptionSummary().catch(() => {});
    }

    // ✅ Ensure Points History actually loads when opened
    if (key === 'pointsHistory') {
      this.pointsModalOpen = true; // keep old binding working too
      // align quick range → date filter
      this.setHistoryRange(this.historyRange);
      // load local cache first; if empty and logged in, auto-sync
      this.loadLocalHistory()
        .then(async () => {
          if (!this.allRows.length) {
            const token = (localStorage.getItem('auth_token') || '').trim();
            if (token) await this.syncPointsHistory();
          }
        })
        .catch(() => {});
    }
  }
  closeModal(key: ModalName) {
    this.modal[key] = false;
    if (key === 'pointsHistory') this.pointsModalOpen = false;
  }

  // ----------------- Support drawer (bottom sheet) -----------------------
  supportOpen = false;
  openSupportDrawer() { this.supportOpen = true; }

  // ----------------- Notifications modal state ---------------------------
  toggles = {
    daily: true,
    weekly: true,
    mercury: true,
    moon: false,
    transit: false,
    compatibility: false,
  };
  notifyHour = 9;
  toggle(key: keyof typeof this.toggles) { this.toggles[key] = !this.toggles[key]; }
  saveNotifications() {
    alert('Notification settings saved! 🔔');
    this.closeModal('notifications');
  }

  // ----------------- Language modal state --------------------------------
  selectedLanguage: 'en' | 'hi' | 'es' | 'fr' | 'de' = 'en';
  selectLanguage(code: 'en' | 'hi' | 'es' | 'fr' | 'de') { this.selectedLanguage = code; }
  saveLanguage() {
    const names = { en: 'English', hi: 'हिंदी', es: 'Español', fr: 'Français', de: 'Deutsch' } as const;
    alert(`Language changed to ${names[this.selectedLanguage]}! 🌍`);
    this.closeModal('language');
  }

  // ----------------- Theme modal state -----------------------------------
  selectedTheme: 'cosmic' | 'dark' | 'light' | 'auto' = 'cosmic';
  selectTheme(theme: 'cosmic' | 'dark' | 'light' | 'auto') { this.selectedTheme = theme; }
  saveTheme() {
    alert(`Theme changed to ${this.selectedTheme}! 🎨`);
    this.closeModal('theme');
  }

  // ----------------- Support chat in drawer ------------------------------
  messages: Array<{ role: 'user' | 'bot'; text: string }> = [
    { role: 'bot', text: `Hi! I'm here to help you with any questions about Cosmic Horoscope. How can I assist you today?` },
  ];
  chatText = '';

  quick(topic: 'billing' | 'technical' | 'account' | 'privacy') {
    const map = {
      billing: 'I need help with billing',
      technical: "I'm having a technical issue",
      account: 'I have an account question',
      privacy: 'I have a privacy question',
    } as const;
    this.messages.push({ role: 'user', text: map[topic] });
    setTimeout(() => {
      const replies = {
        billing: 'Are you looking to upgrade, cancel, or need help with a charge?',
        technical: "Is it login, horoscope loading, or something else?",
        account: 'Do you want to update birth details or change settings?',
        privacy: 'Your privacy is important. What can I clarify?',
      } as const;
      this.messages.push({ role: 'bot', text: replies[topic] });
    }, 400);
  }

  send() {
    const txt = (this.chatText || '').trim();
    if (!txt) return;
    this.messages.push({ role: 'user', text: txt });
    this.chatText = '';
    setTimeout(() => {
      this.messages.push({ role: 'bot', text: 'Thanks! A support specialist will reply shortly. Anything else?' });
    }, 600);
  }

  // ----------------- Account & subscription (used in HTML) ---------------
  toggleLogin() { this.isLoggedIn = !this.isLoggedIn; }
  restorePurchases() {
    alert('Restoring purchases…\n\n✓ Premium Monthly subscription restored\n✓ Ad-free experience activated');
  }
  cancelSubscription() {
    const ok = confirm('Cancel Premium subscription?\nYou will keep access until the end of this billing period.');
    if (ok) { alert('Subscription cancelled.'); this.closeModal('subscription'); }
  }
  switchPlan() { alert('Switching to yearly plan (demo).\nIntegrate your real billing flow here.'); }
  openSystemBilling() { alert('Opening system billing settings… (App Store / Google Play)'); }
  upgradeToPremium() { alert('Redirecting to store for Premium upgrade…'); this.closeModal('premium'); }

  // ----------------- Danger zone buttons in HTML -------------------------
  confirmLogout() { if (confirm('Are you sure you want to logout?')) this.logout(); }
  openDeleteModal() {
    const txt = prompt('⚠️ DELETE ACCOUNT\n\nThis will permanently delete your data.\n\nType "DELETE" to confirm:');
    if (txt === 'DELETE') alert('Account deletion initiated. You will receive a confirmation email.');
    else if (txt !== null) alert('Deletion cancelled. Please type "DELETE" exactly to confirm.');
  }

  // ----------------- Navigation / helpers --------------------------------
  goBack() { if (history.length > 1) history.back(); else this.router.navigateByUrl('/home'); }
  goLogin() { this.router.navigateByUrl('/login'); }
  async logout() {
    await this.auth.logout('user-request');
    localStorage.removeItem('allow_guest_details');
    localStorage.removeItem('Reqform_Landing');
    localStorage.removeItem('guest_profile');
    localStorage.removeItem('STEP_KEY');
    localStorage.removeItem('IsGuestUser');
    localStorage.removeItem('zodiac.sign');
    localStorage.removeItem('tokenKey');
    try { this.session?.clearAll?.(); } catch {}
    try { (this.ctx as any)?.clear?.(); } catch {}
    this.router.navigateByUrl('/landing-start', { replaceUrl: true });
  }

  // ----------------- Legacy fields (kept) --------------------------------
  currentLanguage = 'English';
  readonly languages = ['English', 'हिंदी', 'Español', 'Français', 'Deutsch'];
  theme: 'dark' | 'cosmic' = 'cosmic';
  setLanguage(lang: string) { this.currentLanguage = lang; }
  setTheme(next: 'dark' | 'cosmic') { this.theme = next; }
  notify = { daily: true, compat: true };
  appVersion = '2.1.0';
  year = new Date().getFullYear();
  confirmDelete = '';
  botMsgs: Array<{ me: boolean; text: string }> = [{ me: false, text: `Hi! I'm here to help. What can I do for you?` }];
  botText = '';
  fakeRestore() {
    this.botMsgs.push({ me: false, text: '🔄 Restoring purchases…' });
    setTimeout(() => this.botMsgs.push({ me: false, text: '✅ Purchases restored. Premium re-activated.' }), 1000);
  }
  confirmDeleteAccount() {
    if (this.confirmDelete === 'DELETE') {
      this.botMsgs.push({ me: false, text: '🗑️ Account deletion requested. You will receive a confirmation email.' });
      this.confirmDelete = '';
    }
  }
  botQuick(topic: string) {
    this.botMsgs.push({ me: true, text: topic });
    setTimeout(() => {
      const replies: Record<string, string> = {
        Billing: 'Billing help: upgrade, cancel, or a charge question?',
        'Technical Issue': 'Is it login, loading horoscopes, or something else?',
        Account: 'Update birth details, change settings, or reset password?',
        Privacy: 'Your privacy matters. What can I help with?',
      };
      this.botMsgs.push({ me: false, text: replies[topic] ?? 'How can I help?' });
    }, 500);
  }
  botSend() {
    const txt = this.botText.trim();
    if (!txt) return;
    this.botMsgs.push({ me: true, text: txt });
    this.botText = '';
    setTimeout(() => this.botMsgs.push({ me: false, text: 'Thanks! A support specialist will reply shortly. Anything else?' }), 800);
  }

  // ===== NEW: subscription summary state + loader =====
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
      const userId =
        (this.auth as any)?.currentUser?.()?.id ||
        localStorage.getItem('user_id') ||
        '';
      if (userId) await this.localDb.saveSubscription(userId, result);
    } catch (e: any) {
      this.summaryError = e?.message || 'Failed to load subscription';
      try {
        const userId =
          (this.auth as any)?.currentUser?.()?.id ||
          localStorage.getItem('user_id') ||
          '';
        if (userId) this.summary = await this.localDb.getSubscription(userId);
      } catch {}
    } finally {
      this.loadingSummary = false;
    }
  }

  /** promo input model */
  promoCode: string = '';
  applyPromo(): void {
    const code = (this.promoCode || '').trim();
    if (!code) { alert('Enter a promo code'); return; }
    alert(`Applying code: ${code}`);
  }

  // === Carousel wiring ===
  @ViewChild('plansRow', { static: false }) plansRow!: ElementRef<HTMLDivElement>;
  @ViewChildren('planCard') planCards!: QueryList<ElementRef<HTMLDivElement>>;

  activePlanIndex = 0;
  planDots: number[] = [];
  private io?: IntersectionObserver;
  private rafPending = false;
  private zone = inject(NgZone);

  ngAfterViewInit(): void {
    setTimeout(() => this.setupPlansObserver(), 0);
    this.planCards?.changes?.subscribe(() => this.setupPlansObserver());
  }

  private setupPlansObserver(): void {
    const row = this.plansRow?.nativeElement;
    if (!row) return;

    const cards = Array.from(row.querySelectorAll('.plan-card')) as HTMLElement[];
    this.planDots = Array.from({ length: cards.length }, (_, i) => i);

    if (this.io) this.io.disconnect();

    const thresholds: number[] = [];
    for (let t = 0; t <= 1.0; t += 0.05) thresholds.push(+t.toFixed(2));

    this.io = new IntersectionObserver((entries) => {
      let bestIdx = this.activePlanIndex;
      let best = 0;
      for (const e of entries) {
        const idx = cards.indexOf(e.target as HTMLElement);
        if (idx !== -1 && e.intersectionRatio > best) { best = e.intersectionRatio; bestIdx = idx; }
      }
      if (bestIdx !== this.activePlanIndex) this.zone.run(() => (this.activePlanIndex = bestIdx));
    }, { root: row, threshold: thresholds });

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

  // -------- Points history helpers --------
  private uid(): string {
    return (this.auth as any)?.currentUser?.()?.id || localStorage.getItem('user_id') || '';
  }
  private getUserId(): string { return this.uid(); }

  openPointsHistoryModal() {
    this.pointsModalOpen = true;
    this.setHistoryRange(this.historyRange);
    this.loadLocalHistory().catch(() => {});
  }
  closePointsHistoryModal() { this.pointsModalOpen = false; }

  // Local-first loader (auto-sync if empty)
  async loadLocalHistory() {
    this.historyError = null;
    const uid = this.getUserId();
    if (!uid) { this.historyError = 'Not logged in'; this.pointsRows = []; this.allRows = []; return; }

    const raw = await this.localDb.getPointsHistory(uid);
    const rows: PHRow[] = Array.isArray(raw) ? raw : [];
    rows.sort(
      (a, b) =>
        new Date(b.serverTs || b.clientTs || 0).getTime() -
        new Date(a.serverTs || a.clientTs || 0).getTime()
    );
    this.allRows = rows;

    const set = new Set<string>();
    for (const r of rows) set.add(this.categoryOf(r));
    this.categories = ['All', ...Array.from(set).sort((a, b) => a.localeCompare(b))];

    this.applyFilters();

    if (!rows.length) {
      const token = (localStorage.getItem('auth_token') || '').trim();
      if (token) { try { await this.syncPointsHistory(); } catch {} }
    }
  }

  // Server sync (also populates local via service)
  async syncPointsHistory() {
    if (this.loadingHistory) return;
    this.loadingHistory = true; this.historyError = null;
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
        serverTs: it.serverTs ?? null
      }));
      norm.sort(
        (a, b) =>
          new Date(b.serverTs || b.clientTs || 0).getTime() -
          new Date(a.serverTs || a.clientTs || 0).getTime()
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

  // Range switch (1m / 3m) + align date filter
  setHistoryRange(v?: '1m' | '3m' | string | null) {
    const val: '1m' | '3m' = v === '3m' ? '3m' : '1m';
    this.historyRange = val;
    const days = (val === '3m') ? 90 : 30;
    this.filter.from = this.dateIso(this.daysAgo(days));
    this.filter.to   = this.dateIso(new Date());
    this.loadLocalHistory().catch(() => {});
  }

  // ---------- Filters & apply ----------
  allRows: PHRow[] = [];
  tab: 'time' | 'cat' = 'time';
  filter = {
    from: this.dateIso(this.daysAgo(30)),
    to:   this.dateIso(new Date()),
    category: 'All',
    query: ''
  };
  categories: string[] = ['All'];
  stats = { totalQ: 0, totalPts: 0, avgPerQ: 0, topCategory: '—' };
  timeChart = { path: '', max: 0, labels: [] as string[] };
  catChart  = { rows: [] as Array<{ label: string; value: number }>, max: 0 };

  applyFilters() {
    const fromTs = new Date(this.filter.from + 'T00:00:00').getTime();
    const toTs   = new Date(this.filter.to   + 'T23:59:59').getTime();
    const q = (this.filter.query || '').trim().toLowerCase();
    const cat = this.filter.category;

    const rows = this.allRows.filter(r => {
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
      to:   this.dateIso(new Date()),
      category: 'All',
      query: ''
    };
    this.applyFilters();
  }

  setQuick(days: number) {
    this.filter.from = this.dateIso(this.daysAgo(days));
    this.filter.to   = this.dateIso(new Date());
    this.applyFilters();
  }

  // ---------- Stats & charts ----------
  computeStats(rows: PHRow[]) {
    const totalQ = rows.length;
    const totalPts = rows.reduce((s, r) => s + (Number(r.spend) || 0), 0);
    const avg = totalQ ? Math.round(totalPts / totalQ) : 0;

    const byCat = new Map<string, number>();
    for (const r of rows) {
      const c = this.categoryOf(r);
      byCat.set(c, (byCat.get(c) || 0) + (Number(r.spend) || 0));
    }
    let topCategory = '—', max = -1;
    for (const [k, v] of byCat.entries()) if (v > max) { max = v; topCategory = k; }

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
    buckets.forEach((v, i) => { path += `${i === 0 ? 'M' : 'L'}${x(i)},${y(v)} `; });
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
    const max = Math.max(10, ...arr.map(a => a.value));
    this.catChart = { rows: arr, max };
  }

  // ---------- CSV ----------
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
    a.href = url; a.download = `points-history.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // ---------- formatting & utils ----------
  asDateTime(ts?: string | null) { return this.asDate(ts); }
  daysAgo(n: number) { const d = new Date(); d.setDate(d.getDate() - n); return d; }
  dateIso(d: Date) { const p = (x: number) => String(x).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; }

  // made public so template can call it
  categoryOf(r: PHRow): string {
    const key = (r.reason || '').toLowerCase();
    const map: Record<string, string> = {
      'ai_message': 'Personal AI Insight',
      'daily': 'Daily Horoscope',
      'weekly': 'Weekly Forecast',
      'monthly': 'Monthly Outlook',
      'compat': 'Compatibility',
      'tarot': 'Tarot Reading',
      'panchang': 'Panchang'
    };
    return map[key] || this.titleCase(key || 'Other');
  }
  private titleCase(s: string) {
    return s.replace(/[_-]+/g, ' ').replace(/\b\w/g, m => m.toUpperCase());
  }

  // expose Math for template usage (e.g., Math.max)
  readonly Math = Math;

  // helper to format a timestamp safely
  asDate(ts?: string | null): string {
    if (!ts) return '—';
    const d = new Date(ts);
    if (isNaN(d.valueOf())) return '—';
    return d.toLocaleString();
  }
}
