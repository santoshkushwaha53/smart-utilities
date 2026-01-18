// src/app/pages/home/home.page.ts
import { Component, signal, computed, inject ,ViewChild,
  SimpleChanges,
  ChangeDetectionStrategy} from '@angular/core';
import { IonicModule ,IonModal,ModalController} from '@ionic/angular';
import { CommonModule } from '@angular/common';
import { HttpClientModule, HttpClient } from '@angular/common/http';
import { addIcons } from 'ionicons';
import {
  sunnyOutline, moonOutline, trendingUpOutline, settingsOutline, diamondOutline,
  leafOutline, alertCircleOutline, starOutline, planetOutline, sparklesOutline,
  peopleOutline, bookOutline, heartOutline, briefcaseOutline, closeOutline, chevronBackOutline,
  optionsOutline, navigateOutline, scanCircleOutline, refreshOutline,
  logoFacebook, logoInstagram, logoWhatsapp, shareSocialOutline
} from 'ionicons/icons';
import { Router, RouterModule, ActivatedRoute } from '@angular/router';
import { trigger, transition, style, animate } from '@angular/animations';
import { TileService, Tile } from '../../services/tile.service';
import { AuthSessionService } from '../../services/auth-session.service';
import { AppContextService } from '../../services/app-context.service';
import { DockComponent } from '../../../shared/doc/dock.component';
import { HeaderComponent } from '../../../shared/doc/header.component';
import { TarotCardComponent } from '../tarot-card/tarot-card.component';
import { TarotSpreadComponent,ApiTarotCard } from '../tarot-spread/tarot-spread.component';
import { DeckService } from '../../services/deck.service';
import { FocusCompareModalComponent ,FocusBucket} from '../home-model/focus-compare.modal';
import { SunMoonWidgetComponent } from '../../sun-moon-widget/sun-moon-widget.component';
import { EclipseWidgetComponent } from '../../eclipse-widget/eclipse-widget.component';
import { PlanetWidgetsComponent } from '../../planet-widget/planet-widgets';
// 📦 cache-only service (it fetches + inserts into local DB when missing)
import { HoroscopePublicCacheService } from '../../services/horoscope-public-cache.service';
import { PublicPeriod } from '../../models/astro';
import { take } from 'rxjs/operators';
// your other service stays (not used for fetching here)
import { HoroscopeService } from '../../services/horoscope.service';
import { CosmicCardsWidgetComponent } from '../cosmic-cards-widget/cosmic-cards-widget'; // <- path to the widget
import { AssetCacheService } from '../../services/asset-cache.service';
//import { Envelope } from '../../planet-widget/types';  // or define a local type
// REMOVE: import { take } from 'rxjs/operators';
import { firstValueFrom } from 'rxjs';
import { BackgroundEffectsComponent } from 'src/shared/background-effects/background-effects.component';
import { ZodiacWheelComponent, ZodiacSign } from '../../horoscope-hero-wheel/zodiac-wheel.component';
// ⬇️ keep your existing keys, just extend with a tiny auth block
import { environment } from '../../../environments/environment';
import { TarotApiService } from '../../../app/services/tarot-api.service';
import { AuspiciousTimeCardComponent } from '../../auspicious/auspicious-time-card.component';
import { SocialShareComponent } from '../../../shared/social-share/social-share.component';

type Period   = 'yesterday' |'today' | 'tomorrow' | 'week' | 'month' | 'year';
type Day      = 'yesterday' | 'today' | 'tomorrow';
type Provider = 'aztro' | 'horoscope-app' | 'ohmanda';

type PlanetStrength = {
  key: string;
  name: string;
  value: number;   // 0..100
  hue: number;
  img?: string;
  modalImg?: string;
  icon?: string;
  zodiac?: string;
  message?: string;
};

interface DailyResponse {
  provider: Provider;
  sign: string;
  day: Day;
  text: string;
  mood: string | null;
  color: string | null;
  compatibility: string | null;
  lucky_number: string | null;
  lucky_time: string | null;
  date_range: string | null;
  current_date: string | null;
  cache?: 'miss'|'fresh'|'refreshed'|'stale';
  note?: string;
}

/* minimal row for your header cards */
interface TableRow {
  sign: string;
  system: 'vedic' | 'western';
  period: string; // today|tomorrow|daily|weekly|monthly|yearly
  requested_date?: string;
  resolved_date?: string;
  today_horoscope?: string;
  love_text?: string;
  love_percent?: number | null;
  lucky_color?: string | null;
  lucky_number?: number | null;
  career_text?: string;
  job_text?: string;
  business_text?: string;
  money_text?: string;
  relationships_text?: string;
  numerology_text?: string;
}

interface UiCard {
  summary: string;
  loveText: string;
  lovePercent: number | null;
  color: string | null;
  number: number | null;
  career: string;
  job: string;
  business: string;
  money: string;
  relationships: string;
  numerology: string;
  health?: string;
  wellness?: string;
  luck?: string;

  careerPercent?: number | null;
  familyPercent?: number | null;
  healthPercent?: number | null;

  requested_date?: string;
  resolved_date?: string;

  /** 👇 add this */
  categories?: AstroCategories;
}

/** One category block from your payload (love, career, health, etc.) */
interface AstroCategory {
  score_percent?: number | null;
  summary?: string;
  tips?: string[];
  do?: string[];
  dont?: string[];
  lucky_color?: string | null;
  lucky_number?: number | string | null;
  // carry unknown extras safely
  [k: string]: any;
}

/** Map of category key -> category payload */
type AstroCategories = Record<string, AstroCategory>;

type MeterKey = 'career'|'love'|'health'|'family'|'wealth'|'wellness'|'luck';
type Meters = Record<MeterKey, number>;

interface MetersResponse {
  career: number;
  love: number;
  health: number;
  family: number;
  wealth: number;
  wellness: number;
  luck: number;
}
type PlanetSource = 'api' | 'local' | 'json';
interface PlanetLoadMeta {
  source: PlanetSource;
  requestedPeriod: Period;
  requestedDate: string;
  updatedAt: string | null;
  count: number;
  sampleBodies: string[];
}

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [IonicModule,AuspiciousTimeCardComponent, SocialShareComponent,CommonModule,SunMoonWidgetComponent,ZodiacWheelComponent, CosmicCardsWidgetComponent,BackgroundEffectsComponent,PlanetWidgetsComponent, EclipseWidgetComponent,HttpClientModule, RouterModule, DockComponent, HeaderComponent,TarotCardComponent,TarotSpreadComponent],
  templateUrl: './home.page.html',
  styleUrls: ['./home.page.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  animations: [
    trigger('slideInFromLeft', [
      transition('* => *', [
        style({ transform: 'translateX(-16px)', opacity: 0 }),
        animate('220ms ease-out', style({ transform: 'translateX(0)', opacity: 1 }))
      ])
    ])
  ]
})
export class HomePage  {
  // ---------------- UI state (kept) ----------------
  username = '';
  currentSign = '';  // Title Case for images (e.g. "Leo")
  dob = '';
  city = '';
   syncedAt = '';
  majorArcana: string[] = []; // fill or fetch
  onDraw(){ /* hook */ }
 deckFromApi: ApiTarotCard[] = [];   // keep your binding [apiDeck]="deckFromApi"
  imgBase = '/assets/images/tarro-card/';

  meters: MetersResponse = { career:0, love:0, health:0, family:0, wealth:0, wellness:0, luck:0 };
  lastPlanetLoad?: PlanetLoadMeta;

  lastSyncedAt: string | null = null;
  serverUpdatedAt: string | null = null;
  syncVersion: string | null = null;
 // defaults (KL). Replace with your own defaults if you like.
  userLat = 3.1390;
  userLon = 101.6869;

  now = new Date();
  // ---------------- DI (kept) ----------------
  private http  = inject(HttpClient);
  private route = inject(ActivatedRoute);
  private appCtx = inject(AppContextService);
  private sessionSvc = inject(AuthSessionService);

  // IMPORTANT: use the ROOT (no trailing /api). Cache service builds the full path.
  private apiRoot = environment.apiBase; 

  // keep period + daily caches
  period = signal<Period>('today');
   private yesterdayData    = signal<DailyResponse | null>(null);
  private todayData    = signal<DailyResponse | null>(null);
  private tomorrowData = signal<DailyResponse | null>(null);

  // UI block (kept)
  uiCard = signal<UiCard | null>(null);
  private hs = inject(HoroscopeService);

  tiles$ = inject(TileService).getTiles();
planetApiEnvelope = {
    ok: true,
    // 👇 paste the exact payload_text string from your API response here
    payload_text: `{{ YOUR_JSON_payload_text_string_here }}`
  };
  // popover (kept)
  isPopoverOpen = false;
  popoverEvent: any;
  tipTitle = '';
  tipBody  = '';

  /* ---------- header/cards state ---------- */
  systemAstro: 'vedic' | 'western' = 'western';  // used for cache keys
  row: TableRow | null = null;
  resolvedDate: string | null = null;
  loadingPivot = false;
  pivotError: string | null = null;
// ➕ add: envelope passed to <cosmic-cards-widget>
cosmicEnvelope?: { ok: boolean; payload_text: string };

// ➕ add: computed inputs for the widget
cosmicSign = computed(() => this.apiSignLower());
// ➕ NEW: clamp to the widget’s 3-option union
cosmicPayloadPeriod = computed<'daily' | 'weekly' | 'monthly'>(() => {
  const p = this.mapUiPeriodToPayloadPeriod(this.mapPeriodToBackend(this.period()));
  // if 'yearly' (or anything unexpected), show monthly view in the widget
  return p === 'weekly' || p === 'monthly' ? p : 'daily';
});

  constructor(
    private tilesApi: TileService,
    private deckSvc: DeckService,
    private router: Router,
    private cache: HoroscopePublicCacheService   // ⬅️ local-first cache
  )
   {
    // icons (kept)
      addIcons({
      sunnyOutline, moonOutline, trendingUpOutline, settingsOutline, diamondOutline,
      leafOutline, alertCircleOutline, starOutline, planetOutline, sparklesOutline,
      peopleOutline, bookOutline, heartOutline, briefcaseOutline,
      'close-outline': closeOutline, 'chevron-back-outline': chevronBackOutline,
      'options-outline': optionsOutline, 'navigate-outline': navigateOutline,
      'scan-circle-outline': scanCircleOutline, 'refresh-outline': refreshOutline,
      'logo-facebook': logoFacebook,
      'logo-instagram': logoInstagram,
      'logo-whatsapp': logoWhatsapp,
      'share-social-outline': shareSocialOutline,
      });


    // 1) hydrate user bits from session/local (kept)
    this.hydrateUserBits();

    // 2) sign selection priority (kept)
    const qpSign = this.route.snapshot.queryParamMap.get('sign');
    const lsSign = !qpSign ? (localStorage.getItem('zodiac.sign') || '') : '';
    const chosen = qpSign || lsSign || this.currentSign || 'Leo';
    this.currentSign = this.titleCaseSign(chosen);
    try { localStorage.setItem('zodiac.sign', this.currentSign); } catch {}

    // 3) react to ?sign= changes (kept)
    this.route.queryParamMap.subscribe(pm => {
      const s = pm.get('sign');
      if (s) {
        this.currentSign = this.titleCaseSign(s);
        try { localStorage.setItem('zodiac.sign', this.currentSign); } catch {}
        this.withLoader(() => this.refreshDaily());                 // (kept stub)
        this.withLoader(() => this.loadPivotTable());               // ⬅️ LOCAL-FIRST
        this.withLoader(() => this.loadFocusFor(this.period()));    // ⬅️ LOCAL-FIRST
      }
    });

    // 4) force a **cache warm-up** on first load (LOCAL DB insert if missing)
    //    This will call API *inside the cache service* only when local is empty/stale.
    this.prefetchCacheDefaults();

    // 5) first screen data (LOCAL-FIRST reads; if warm-up above just ran,
    //    these will read the just-saved local rows and log “from local”)
    this.withLoader(() => this.refreshDaily());                 // (kept stub)
    this.withLoader(() => this.loadPivotTable());               // ⬅️ LOCAL-FIRST
    this.withLoader(() => this.loadFocusFor(this.period()));    // ⬅️ LOCAL-FIRST
    // constructor ...
  this.route.queryParamMap.subscribe(pm => {
  const s = pm.get('sign');
  if (s) {
    this.currentSign = this.titleCaseSign(s);
    try { localStorage.setItem('zodiac.sign', this.currentSign); } catch {}
    this.withLoader(() => this.refreshDaily());
    this.withLoader(() => this.loadPivotTable());
    this.withLoader(() => this.loadFocusFor(this.period()));
    this.withLoader(() => this.loadPlanetsFor(this.period()));   // 👈 add this
  }
});

// After your initial warm-up/first-screen loads:
this.withLoader(() => this.refreshDaily());
this.withLoader(() => this.loadPivotTable());
this.withLoader(() => this.loadFocusFor(this.period()));
this.withLoader(() => this.loadPlanetsFor(this.period()));       // 👈 add this

  }
  
// Put near other fields at top of class (PlanetWidgetsComponent uses it)
planetEnvelope?: { ok: boolean; payload_text: string } | any;
  // 🔭 NEW: resolved URL for eclipse impact JSON
  eclipseImpactUrl: string | null = null;
/** Map UI period to a specific date for planets API (positions are date-based). */
private dateForPeriod(p: Period): string {
  const d = new Date();
  if (p === 'tomorrow') d.setDate(d.getDate() + 1);
  // For week/month/year you can choose “today” or a representative date (start of period).
  // If you prefer start-of-week:
  // if (p === 'week') { d.setDate(d.getDate() - d.getDay()); }
  return d.toISOString().slice(0, 10); // YYYY-MM-DD
}



// replace your current loadPlanetsFor with this version
// HomePage

/** Load planets from LOCAL cache for the selected period; fall back to JSON only if empty */
private async loadPlanetsFor(p: Period) {
  const rawPeriod = this.mapPeriodToBackendRaw(p); // you already have this helper
  const sys = this.systemAstro;
  const lang = 'en';

  try {
    // 1) LOCAL FIRST
    let list = await this.cache.listPeriod(sys, lang, rawPeriod);
    let source: 'local' | 'api' | 'json' = 'local';
console.log(`[planets] Checking local cache for period=${rawPeriod}...`, list?.length || 0);
console.log('list'+list.length);
    if (!list?.length) {
      console.log(`[planets] local MISS for period=${rawPeriod}. Fetching via cache service...`);
      // 2) Cache MISS → fetch from API **inside** the cache service, then re-read local
      await this.cache.syncOne(this.apiRoot, { system: sys, lang, period: rawPeriod });
      list = await this.cache.listPeriod(sys, lang, rawPeriod);
      source = 'api';
    }

    // 3) If still nothing (dev/offline), fall back to bundled JSON file once
    if (!list?.length) {
      const payload = await this.http.get<any>('/assets/data/planet-data.json').pipe(take(1)).toPromise();
      this.planetEnvelope = { ok: true, payload_text: JSON.stringify(payload) };
      this.lastPlanetLoad = {
        source: 'json',
        requestedPeriod: p,
        requestedDate: this.dateForPeriod(p),
        updatedAt: payload?.meta?.updated_at ?? null,
        count: Array.isArray(payload?.planet_status) ? payload.planet_status.length : 0,
        sampleBodies: (payload?.planet_status ?? []).slice(0, 5).map((x: any) => x.body)
      };
      console.log('[planets] loaded (fallback JSON):', this.lastPlanetLoad);
      return;
    }

    // 4) Use newest LOCAL row
    const env = list[0]; // CachedEnvelope
    const payloadText = env.raw?.payload_text ?? JSON.stringify(env.payload_json ?? {});
    this.planetEnvelope = { ok: true, payload_text: payloadText };
    //welbing,ove card
      if (!env) {
        this.uiCard.set(null);
        this.resolvedDate = null;
        this.pivotError = 'No data available yet.';
        this.cosmicEnvelope = undefined;            // ➕ keep widget quiet if nothing yet
        return;
      }
      this.cosmicEnvelope = { ok: true, payload_text: payloadText };  // ➕ expose to widget
    // Optional: small debug object you already log
    const payload = env.payload_json ?? JSON.parse(payloadText);
    this.lastPlanetLoad = {
      source,
      requestedPeriod: p,
      requestedDate: this.dateForPeriod(p),
      updatedAt: env.raw?.meta?.updated_at ?? null,
      count: Array.isArray(payload?.planet_status) ? payload.planet_status.length : 0,
      sampleBodies: (payload?.planet_status ?? []).slice(0, 5).map((x: any) => x.body)
    };

    console.log('[planets] loaded:', this.lastPlanetLoad);
  } catch (err) {
    console.warn('[planets] load error → falling back to JSON', err);
    // last-chance fallback
    try {
      const payload = await this.http.get<any>('/assets/data/planet-data.json').pipe(take(1)).toPromise();
      this.planetEnvelope = { ok: true, payload_text: JSON.stringify(payload) };
      this.lastPlanetLoad = {
        source: 'json',
        requestedPeriod: p,
        requestedDate: this.dateForPeriod(p),
        updatedAt: payload?.meta?.updated_at ?? null,
        count: Array.isArray(payload?.planet_status) ? payload.planet_status.length : 0,
        sampleBodies: (payload?.planet_status ?? []).slice(0, 5).map((x: any) => x.body)
      };
    } catch {}
  }
}




  // ====== FORCE CACHE WARM-UP (runs once on load) ======
  private async prefetchCacheDefaults() {
    const sys = this.systemAstro;
    const lang = 'en';
    try {
      console.log('[cache] warm-up: syncing defaults → (yesterday,today,tomorrow,weekly,monthly,yearly)');
      const beforeKeys = await this.cache.listPeriod(sys, lang, 'today').catch(() => []);
      await this.cache.syncAllDefaults(this.apiRoot, sys, lang); // ⬅️ API inside service if needed
      const afterToday = await this.cache.listPeriod(sys, lang, 'today');
      console.log('[cache] warm-up done. today keys:', afterToday.length,
                  'added?', (afterToday.length > (beforeKeys?.length || 0)));
    } catch (e) {
      console.warn('[cache] warm-up failed', e);
    }
  }

  // ============== VIEW HELPERS (kept) ==============
  openTip(t: Tile, ev: Event) {
    this.tipTitle = t.title;
    this.tipBody  = t.tip || 'You are doing good ✨';
    this.popoverEvent = ev;
    this.isPopoverOpen = true;
  }
  bgStyle(src?: string | null) { return src ? { 'background-image': 'url("' + src + '")' } : {}; }

  private copy: Record<Period, string> = {
    yesterday: 'Yesterday’s stars set the stage—reflect and recharge for today’s opportunities.',
    today:    'Today is a good day—conversations flow and small wins stack up.',
    tomorrow: 'Patience pays off tomorrow. Tie up loose ends and prep for a push.',
    week:     'A balanced week ahead. Mid-week clarity helps you choose wisely.',
    month:    'This month favors growth and new habits. Start small, stay steady.',
    year:     'A defining year—consistency turns potential into momentum.'
  };

  goToAdvice() { this.router.navigateByUrl('/ai-advice'); }

  prediction = computed(() => {
    const p = this.period();
    if (p === 'yesterday')    return this.yesterdayData()?.text    || this.copy.yesterday;
    if (p === 'today')    return this.todayData()?.text    || this.copy.today;
    if (p === 'tomorrow') return this.tomorrowData()?.text || this.copy.tomorrow;
    return this.copy[p];
  });

  rangeLabel = computed(() => {
    const now = new Date();
    switch (this.period()) {
       case 'yesterday': {
        const d = this.todayData();
        if (d?.current_date) return d.date_range ? `${d.current_date} (${d.date_range})` : d.current_date;
        return new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' }).format(now);
      }
      case 'today': {
        const d = this.todayData();
        if (d?.current_date) return d.date_range ? `${d.current_date} (${d.date_range})` : d.current_date;
        return new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' }).format(now);
      }
      case 'tomorrow': {
        const d = this.tomorrowData();
        if (d?.current_date) return d.date_range ? `${d.current_date} (${d.date_range})` : d.current_date;
        const dt = new Date(now); dt.setDate(dt.getDate() + 1);
        return new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' }).format(dt);
      }
      case 'week': {
        const start = new Date(now); start.setDate(start.getDate() - start.getDay());
        const end = new Date(start); end.setDate(start.getDate() + 6);
        const fmt = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
        return `${fmt.format(start)} – ${fmt.format(end)}`;
      }
      case 'month':
        return new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(now);
      case 'year':
        return new Intl.DateTimeFormat(undefined, { year: 'numeric' }).format(now);
    }
  });

  setPeriod(v: Period) {
    this.period.set(v);
    if (v === 'today' && !this.todayData()) this.loadDaily('today');
    if (v === 'tomorrow' && !this.tomorrowData()) this.loadDaily('tomorrow');

    // Every tab change → LOCAL-FIRST
    this.loadPivotTable(); 
    this.loadFocusFor(v);
    this.loadPlanetsFor(v);      //planets load
  }

  titleFor(p: Period) {
    switch (p) {
      case 'yesterday': return 'Your Horoscope Yesterday';
      case 'today': return 'Your Horoscope Today';
      case 'tomorrow': return 'Your Horoscope Tomorrow';
      case 'week': return 'This Week’s Horoscope';
      case 'month': return 'This Month’s Horoscope';
      case 'year': return 'Your Year Ahead';
    }
  }

  activeDaily = () =>
    (this.period() === 'today'
      ? this.todayData()
      : this.period() === 'tomorrow'
        ? this.tomorrowData()
        : null);

  // ============== DATA LOADING (kept stub) ==============
  private async refreshDaily() {
    const sign = this.apiSignLower();
    await Promise.all([this.loadDaily('yesterday', sign),this.loadDaily('today', sign), this.loadDaily('tomorrow', sign)]);
  }
  private async loadDaily(_day: Day, _signArg?: string) {
    // intentionally empty: Home should not call remote APIs directly
  }

  private mergeBest(a: DailyResponse, b?: DailyResponse | null): DailyResponse {
    if (!b) return a;
    return {
      ...a,
      text: (a.text && a.text.trim()) ? a.text : (b.text || a.text),
      mood: a.mood ?? b.mood ?? null,
      color: a.color ?? b.color ?? null,
      compatibility: a.compatibility ?? b.compatibility ?? null,
      lucky_number: a.lucky_number ?? b.lucky_number ?? null,
      lucky_time: a.lucky_time ?? b.lucky_time ?? null,
      date_range: a.date_range ?? b.date_range ?? null,
      current_date: a.current_date ?? b.current_date ?? null,
    };
  }

  // ============== SMALL HELPERS (kept) ==============
  private titleCaseSign(s: string) {
    s = String(s || '');
    return s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : '';
  }
  private apiSignLower(): string {
    return (this.currentSign || 'Leo').toLowerCase();
  }

  /**
   * Hydrate page-level user bits from session OR guest localStorage (kept).
   */
  private hydrateUserBits() {
    const sessionProfile: any = this.sessionSvc.profile?.();
    if (sessionProfile) {
      this.username    = (sessionProfile.first_name && sessionProfile.last_name)
        ? `${sessionProfile.first_name} ${sessionProfile.last_name}`.trim()
        : (sessionProfile.first_name || sessionProfile.name || sessionProfile.email?.split('@')[0] || 'Guest');
      this.currentSign = this.titleCaseSign(sessionProfile.zodiac_sign || sessionProfile.zodiac || 'Leo');
      this.dob         = sessionProfile.date_of_birth || '';
      this.city        = sessionProfile.city || '';
      this.appCtx.updateFromProfile({
        firstName: sessionProfile.first_name,
        lastName:  sessionProfile.last_name,
        email:     sessionProfile.email,
        zodiac:    sessionProfile.zodiac_sign || sessionProfile.zodiac,
        city:      sessionProfile.city
      } as any);
      return;
    }

    try {
      const guestRaw = localStorage.getItem('guest_profile');
      if (guestRaw) {
        const gp = JSON.parse(guestRaw);
        const firstName = gp.firstName || gp.name || 'Guest';
        const lastName  = gp.lastName  || '';
        const email     = gp.email     || '';
        const zodiac    = gp.zodiac || gp.zodiac_sign || 'Leo';

        const dobObj = gp.birth || gp.dob;
        let dob = '';
        if (dobObj) {
          const y = dobObj.year || dobObj.y;
          const m = dobObj.month || dobObj.m;
          const d = dobObj.day || dobObj.d;
          if (y && m && d) dob = `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
        }

        this.username    = `${firstName}${lastName ? ' ' + lastName : ''}`;
        this.currentSign = this.titleCaseSign(zodiac);
        this.dob         = dob;
        this.city        = gp.city || '';

        this.appCtx.updateFromProfile({ firstName, lastName, email, zodiac, city: gp.city } as any);
        return;
      }
    } catch {}
    this.appCtx.updateFromProfile(null);
  }

  /* ======================= PIVOT (LOCAL-FIRST) ======================= */

  /** UI period → backend period names used by /read/table (kept) */
  private mapPeriodToBackend(p: Period): 'yesterday'| 'today'|'tomorrow'|'daily'|'weekly'|'monthly'|'yearly' {
    if (p === 'week')  return 'weekly';
    if (p === 'month') return 'monthly';
    if (p === 'year')  return 'yearly';
    return p;
  }

  // Map UI period to how it's grouped inside payload.signs[...].periods
  private mapUiPeriodToPayloadPeriod(p: string): 'daily' | 'weekly' | 'monthly' | 'yearly' {
    const q = (p || '').toLowerCase();
    if (q === 'weekly')  return 'weekly';
    if (q === 'monthly') return 'monthly';
    if (q === 'yearly')  return 'yearly';
    return 'daily'; // yesterday|today|tomorrow|daily -> 'daily'
  }

  /**
   * LOCAL-FIRST pivot:
   *  1) Check local LevelDB via cache.listPeriod(...)
   *  2) If nothing, call cache.syncOne(...) → this hits API, saves **full payload** locally
   *  3) Read the newest local row and render
   * Console logs confirm whether we used local or inserted new.
   */
  // ⬇️ drop-in replacement
// --- helper: safe number coercion ---
private asNum(v: any): number | null {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

private async loadPivotTable() {
  try {
    this.loadingPivot = true;
    this.pivotError = null;

    const apiPeriod = this.mapPeriodToBackend(this.period()); // today|yesterday|weekly|...
    const sys  = this.systemAstro;
    const lang = 'en';

    // 1) LOCAL FIRST
    let list = await this.cache.listPeriod(sys, lang, apiPeriod as PublicPeriod);
    if (!list?.length) {
      console.log(`[pivot] local MISS for period=${apiPeriod}. Fetching via cache service...`);
      await this.cache.syncOne(this.apiRoot, { system: sys, lang, period: apiPeriod as PublicPeriod });
      list = await this.cache.listPeriod(sys, lang, apiPeriod as PublicPeriod);
      console.log(`[pivot] after sync, local count for ${apiPeriod}:`, list.length);
    } else {
      console.log(`[pivot] local HIT for period=${apiPeriod}. Using newest cached row.`);
    }

    const env = list[0];
    if (!env) {
      this.uiCard.set(null);
      this.resolvedDate = null;
      this.pivotError = 'No data available yet.';
      return;
    }

    // 2) FLAT payload from your API
    const payload = env.payload_json ?? JSON.parse(env.raw.payload_text);

    // -------------------------------------------------
    // ⭐ BUILD CATEGORIES for <app-cosmic-cards-widget>
    // -------------------------------------------------
    const rawCats = payload.categories ?? {};
    const categories: any = {};

    // GENERAL
    categories.general = {
      summary: payload.summary ?? '',
    };

    // LOVE + RELATIONSHIPS
    categories.love = {
      summary:
        payload.loveText ??
        rawCats.love?.bullets?.join(' ') ??
        '',
      score_percent: this.asNum(payload.lovePercent),
    };

    categories.relationships = {
      summary:
        payload.relationships ??
        payload.loveText ??
        '',
    };

    // CAREER / JOB / BUSINESS / MONEY
    categories.career = {
      summary:
        payload.career ??
        rawCats.career?.bullets?.join(' ') ??
        '',
      score_percent: this.asNum(payload.careerPercent),
    };

    categories.business = {
      summary:
        payload.business ??
        rawCats.business?.bullets?.join(' ') ??
        '',
    };

    categories.money = {
      summary:
        payload.money ??
        rawCats.money?.bullets?.join(' ') ??
        '',
    };

    // HEALTH / WELLNESS / FAMILY
    categories.health = {
      summary:
        payload.health ??
        rawCats.health?.bullets?.join(' ') ??
        '',
      score_percent: this.asNum(payload.healthPercent),
    };

    categories.wellness = {
      summary: payload.wellness ?? '',
    };

    categories.family = {
      summary: payload.relationships ?? '',
      score_percent: this.asNum(payload.familyPercent),
    };

    // LUCK
    categories.luck = {
      summary:
        payload.luck ??
        (rawCats.lucky?.timeWindow
          ? `Luck peaks in ${rawCats.lucky.timeWindow}.`
          : ''),
      lucky_color: rawCats.lucky?.color ?? payload.color ?? null,
      lucky_number: rawCats.lucky?.number ?? payload.number ?? null,
    };

    // -------------------------------------------------
    // ⭐ BUILD UiCard (unchanged UI bindings)
    // -------------------------------------------------
    const card: UiCard = {
      summary:       payload.summary        ?? '',
      loveText:      payload.loveText       ?? '',
      lovePercent:   this.asNum(payload.lovePercent),
      color:         payload.color          ?? null,
      number:        this.asNum(payload.number),

      career:        payload.career         ?? '',
      job:           payload.job            ?? '',
      business:      payload.business       ?? '',
      money:         payload.money          ?? '',
      relationships: payload.relationships  ?? '',
      numerology:    payload.numerology     ?? '',
      health:        payload.health         ?? '',
      wellness:      payload.wellness       ?? '',
      luck:          payload.luck           ?? '',

      careerPercent: this.asNum(payload.careerPercent),
      familyPercent: this.asNum(payload.familyPercent),
      healthPercent: this.asNum(payload.healthPercent),

      requested_date: payload.requested_date ?? env.scope ?? undefined,
      resolved_date:  payload.resolved_date  ?? env.raw?.meta?.period_date ?? undefined,

      // 👇 updated to widget-ready categories
      categories,
    };

    this.uiCard.set(card);
    this.resolvedDate = card.resolved_date ?? card.requested_date ?? null;

    console.log('[pivot] uiCard (flat + categories mapped):', {
      period: apiPeriod,
      summaryPreview: (card.summary || '').slice(0, 80),
      lovePercent: card.lovePercent,
      color: card.color,
      number: card.number,
      businessPreview: (card.business || '').slice(0, 80),
    });

  } catch (e: any) {
    console.warn('[pivot] error', e);
    this.pivotError = e?.message || e?.error?.error || 'Failed to load insights';
    this.uiCard.set(null);
    this.resolvedDate = null;
  } finally {
    this.loadingPivot = false;
  }
}




  /* ======================= FOCUS METERS (LOCAL-FIRST) ======================= */

  /** UI tab period → public/raw period for cache-service */
  private mapPeriodToBackendRaw(p: Period): PublicPeriod {
    if (p === 'week')  return 'weekly';
    if (p === 'month') return 'monthly';
    if (p === 'year')  return 'yearly';
    // send 'today' not 'daily'
    return (p === 'today' ? 'today' : p) as PublicPeriod;
  }

  /**
   * LOCAL-FIRST meters:
   *  1) Try local for the requested period
   *  2) If empty, cache.syncOne(...) (API inside service) then re-read local
   *  3) Build meter values from categories and log the source used
   */
  private async loadFocusFor(period: Period) {
  const reqPeriod = this.mapPeriodToBackendRaw(period); // PublicPeriod: today|tomorrow|yesterday|weekly|monthly|yearly
  const sys = this.systemAstro;
  const lang = 'en';

  try {
    // (1) LOCAL FIRST
    let list = await this.cache.listPeriod(sys, lang, reqPeriod);
    if (!list?.length) {
      console.log(`[focus] local MISS for period=${reqPeriod}. Fetching via cache service...`);
      await this.cache.syncOne(this.apiRoot, { system: sys, lang, period: reqPeriod });
      list = await this.cache.listPeriod(sys, lang, reqPeriod);
      console.log(`[focus] after sync, local count for ${reqPeriod}:`, list.length);
    } else {
      console.log(`[focus] local HIT for period=${reqPeriod}. Using newest cached row.`);
    }

    const env = list[0];
    if (!env) {
      const zero = 0 as number;
      this.meters = { career:zero, love:zero, health:zero, family:zero, wealth:zero, wellness:zero, luck:zero };
      this.lastSyncedAt = null;
      return;
    }

    // (2) Parse local payload
    const bundle = env.payload_json ?? JSON.parse(env.raw.payload_text);
    const sKey = this.apiSignLower();

    // ✅ IMPORTANT: payload uses 'daily' bucket for yesterday/today/tomorrow
    const payloadPeriod = this.mapUiPeriodToPayloadPeriod(reqPeriod); // daily|weekly|monthly|yearly

    const cats = bundle?.signs?.[sKey]?.periods?.[payloadPeriod]?.categories ?? {};

    const pct = (key: string, alt?: string) => {
      const v = cats?.[key]?.score_percent ?? (alt ? cats?.[alt]?.score_percent : 0);
      return Number(v || 0);
    };

    const meters: Meters = {
      career:   pct('career'),
      love:     pct('love', 'relationships'),
      health:   pct('health'),
      family:   pct('family'),
      wealth:   pct('wealth', 'money'),
      wellness: pct('wellness'),
      luck:     pct('luck'),
    };

    this.meters = meters;
    this.lastSyncedAt = env.last_synced_at;
    this.serverUpdatedAt = env.raw?.meta?.updated_at ?? null;
    this.syncVersion = env.sync_version;

  } catch (e) {
    console.warn('[focus] error', e);
    const zero = 0 as number;
    this.meters = { career:zero, love:zero, health:zero, family:zero, wealth:zero, wellness:zero, luck:zero };
    this.lastSyncedAt = null;
  }
}


  // Choose a color band from the % value (kept)
  getBand(v?: number | null): 'low' | 'mid' | 'high' | 'none' {
    if (v == null) return 'none';
    if (v < 50) return 'low';
    if (v < 70) return 'mid';
    return 'high';
  }
  private api = inject(TarotApiService);
    private assets = inject(AssetCacheService);
  /* ======================= misc UI bits (kept) ======================= */

  async ngOnInit() {
    // During dev use local JSON; in prod use your API endpoint
     // This call is safe to leave as-is; if you prefer per-card fetching, keep it empty.
    this.api.getMajorArcanaDeck().subscribe({
      next: (cards) => (this.deckFromApi = cards ?? []),
      error: () => (this.deckFromApi = []),
    });
    // 🔮 NEW: resolve eclipse impact JSON through AssetCacheService
  // This will:
  //  • on web: use backend /static/assets/data/eclipse_impact.json
  //  • on native: use cached file in Directory.Data if available
  this.eclipseImpactUrl = await this.assets.resolveUrl('data/eclipse_impact.json');
  }

  isOpen = false;
  selectedPlanet?: PlanetStrength;
  @ViewChild('planetModal', { static: false }) planetModal?: IonModal;

  openPlanet(p: PlanetStrength) {
    this.selectedPlanet = p;
    this.isOpen = true;
  }
  dismissModal() {
    this.planetModal?.dismiss().catch(() => {});
    this.isOpen = false;
  }
  onModalDidDismiss() { this.isOpen = false; }

  private modalImgBase = 'assets/planets-hero/';
  private heroExt = '.png';
  getBarImg(p: PlanetStrength): string { return p.img || `assets/planets/${p.key}.png`; }
  getModalImg(p: PlanetStrength): string { return p.modalImg || `${this.modalImgBase}${p.key}${this.heroExt}`; }

  

  startAnim() {}
  private modalCtrl = inject(ModalController);

  // demo focus placeholders (kept)
  focus = {
    yesterday: { career: 48, love: 62, health: 58, family: 55, wealth: 50, wellness: 50, luck: 50 },
    today:     { career: 50, love: 70, health: 65, family: 60, wealth: 50, wellness: 50, luck: 50 },
    tomorrow:  { career: 57, love: 68, health: 72, family: 63, wealth: 50, wellness: 50, luck: 50 },
  };
get heroCenterImage(): string {
  const slug = this.apiSignLower(); // leo, virgo, etc.
  return `assets/zodiac/sign/${slug}.png`;
}
  async openFocusCompare(bucket: FocusBucket) {
    const modal = await this.modalCtrl.create({
      component: FocusCompareModalComponent,
      componentProps: {
        bucket,
        data: {
          yesterday: this.focus.yesterday[bucket],
          today:     this.focus.today[bucket],
          tomorrow:  this.focus.tomorrow[bucket],
        },
      },
      breakpoints: [0, 0.5, 0.85],
      initialBreakpoint: 0.5,
      cssClass: 'focus-compare-modal',
    });
    await modal.present();
  }
  pickedSign?: ZodiacSign;

 onSignSelected(sign: ZodiacSign) {
  this.pickedSign = sign;  
  // 1) normalize & short-circuit if unchanged
  const next = this.titleCaseSign(sign.key);
  if (next === this.currentSign) return;

  // 2) update local state + persist
  this.currentSign = next;
  try { localStorage.setItem('zodiac.sign', this.currentSign); } catch {}

  // 3) update URL (so refresh/deep-link keeps the pick) without pushing history
  this.router.navigate([], {
    queryParams: { sign: this.currentSign },
    queryParamsHandling: 'merge',
    replaceUrl: true,
  });

  // 4) reload all sections immediately (LOCAL-FIRST as you already do)
  this.withLoader(() => this.refreshDaily());
  this.withLoader(() => this.loadPivotTable());
  this.withLoader(() => this.loadFocusFor(this.period()));
  this.withLoader(() => this.loadPlanetsFor(this.period()));
}
/**
 * Shows the top progress bar while `task` runs.
 * Guarantees the bar is visible for at least `minMs` (default 1000ms).
 */
  // ---- Universal loader state (ADD THESE FIELDS HERE) ----
  loadingCounter = signal(0);                         // concurrent loads count
  isLoading      = computed(() => this.loadingCounter() > 0);
private async withLoader<T>(task: () => Promise<T>, minMs = 1000): Promise<T> {
  const start = performance.now();
  this.loadingCounter.update(n => n + 1);
  try {
    const result = await task();
    const elapsed = performance.now() - start;
    if (elapsed < minMs) {
      await new Promise(r => setTimeout(r, minMs - elapsed));
    }
    return result;
  } finally {
    this.loadingCounter.update(n => Math.max(0, n - 1));
  }
}
private pickPeriodBlock(signBlock: any, apiPeriod: string) {
  const periods = signBlock?.periods ?? {};

  // Try exact key first (today/tomorrow/yesterday/weekly/monthly/yearly)
  if (periods?.[apiPeriod]) return periods[apiPeriod];

  // Then try your old mapping fallback (daily for today-family)
  const mapped = this.mapUiPeriodToPayloadPeriod(apiPeriod);
  if (periods?.[mapped]) return periods[mapped];

  // Extra safety: some payloads store "daily" always
  if (periods?.['daily']) return periods['daily'];

  return null;
}
// ====== END CLASS ======
// social share modal (kept)
// ======== SHARING HELPERS ========

/** Build the share text from current horoscope card */
 buildShareText(): string {
  const card = this.uiCard();
  const sign = this.currentSign || 'Your Sign';
  const periodTitle = this.titleFor(this.period());
  const range = this.rangeLabel();

  const lines: string[] = [];

  lines.push(`${periodTitle} – ${sign}`);
  lines.push(String(range ?? '').trim());
  lines.push(''); // blank line

  if (card?.summary) {
    lines.push(card.summary);
    lines.push('');
  }

  if (card?.loveText) {
    lines.push(`❤️ Love: ${card.loveText}`);
  }
  if (card?.career) {
    lines.push(`💼 Career: ${card.career}`);
  }
  if (card?.money) {
    lines.push(`💰 Money: ${card.money}`);
  }

  // small footer / call-to-action
  lines.push('');
  lines.push('✨ Shared via SohumAstroAI ✨');

  return lines.join('\n');
}

/** Generic Web Share (mobile/share sheet) */
async shareGeneric() {
  try {
    const text = this.buildShareText();
    const title = 'My Horoscope';

    if (typeof navigator !== 'undefined' && (navigator as any).share) {
      await (navigator as any).share({
        title,
        text,
        url: window.location.href,
      });
    } else {
      // fallback: just copy text
      if ((navigator as any)?.clipboard?.writeText) {
        await (navigator as any).clipboard.writeText(text);
        alert('Horoscope text copied! Paste it into your favorite app to share.');
      } else {
        alert('Sharing not supported on this device. You can copy & paste the text manually.');
      }
    }
  } catch (err) {
    console.warn('[shareGeneric] share cancelled or failed', err);
  }
}

/** Share via WhatsApp (opens WhatsApp with pre-filled message) */
shareToWhatsApp() {
  const text = encodeURIComponent(this.buildShareText());
  const url = `https://wa.me/?text=${text}`;
  window.open(url, '_blank');
}

/** Share via Facebook (share current page + quote) */
shareToFacebook() {
  const quote = encodeURIComponent(this.buildShareText());
  const pageUrl = encodeURIComponent(window.location.href || 'https://sohumastro.ai');
  const shareUrl = `https://www.facebook.com/sharer/sharer.php?u=${pageUrl}&quote=${quote}`;
  window.open(shareUrl, '_blank');
}

/**
 * "Share to Instagram"
 * Web can’t deep-link text directly into Instagram posts,
 * so we try Web Share. If not available, we copy text and guide the user.
 */
async shareToInstagram() {
  const text = this.buildShareText();

  try {
    if (typeof navigator !== 'undefined' && (navigator as any).share) {
      await (navigator as any).share({
        title: 'My Horoscope',
        text,
      });
      return;
    }

    if ((navigator as any)?.clipboard?.writeText) {
      await (navigator as any).clipboard.writeText(text);
      alert('Horoscope copied! Open Instagram and paste it into your story or post.');
    } else {
      alert('Sharing not supported here. You can copy this text manually into Instagram.');
    }
  } catch (err) {
    console.warn('[shareToInstagram] share cancelled or failed', err);
  }
}

}
