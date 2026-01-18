import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  IonHeader, IonToolbar, IonTitle, IonContent,
  IonButtons, IonBackButton, IonSpinner, IonButton,
  IonCard, IonCardHeader, IonCardTitle, IonCardContent,
  IonChip, IonList, IonItem, IonBadge,
  IonAccordion, IonAccordionGroup,
  IonModal, IonIcon,
  IonLabel,
} from '@ionic/angular/standalone';
import { AuthSessionService } from '../../../services/auth-session.service';
import { HeaderComponent } from '../../../../shared/doc/header.component';
import { DockComponent } from '../../../../shared/doc/dock.component';
import { addIcons } from 'ionicons';
import {
  sparklesOutline,
  informationCircleOutline,
  planetOutline,
  pulseOutline,
  gridOutline,
  closeOutline,
  starOutline,
  timeOutline,
  cloudOutline,
  appsOutline,
  bookOutline,
  briefcaseOutline,
  leafOutline,
  heartOutline,
  ribbonOutline,
  flameOutline,
  analyticsOutline,
  earthOutline,
  moonOutline,
  sunnyOutline,
  diamondOutline,

  chatbubbleEllipsesOutline,

  hourglassOutline,
  infiniteOutline,
} from 'ionicons/icons';

addIcons({
  sparklesOutline,
  informationCircleOutline,
  planetOutline,
  pulseOutline,
  gridOutline,
  closeOutline,
  starOutline,
  timeOutline,
  cloudOutline,
  appsOutline,
  bookOutline,
  briefcaseOutline,
  leafOutline,
  heartOutline,
  ribbonOutline,
  flameOutline,
  analyticsOutline,
  earthOutline,
  moonOutline,
  sunnyOutline,
  diamondOutline,

  chatbubbleEllipsesOutline,

  hourglassOutline,
  infiniteOutline,
});

import { VedicBirthchartService } from 'src/app/services/vedic-birthchart.service';
import { VedicRawDb } from 'src/app/models/vedic-chart.model';

type HouseId = 1|2|3|4|5|6|7|8|9|10|11|12;

type SheetKey =
  | 'overview'
  | 'keyPlanetPlacements'
  | 'keyLifeAreas'
  | 'divisionalInsights'
  | 'guidance';

type KundliHouseBox = {
  house: number;
  top: string;
  left: string;
  width: string;
  height: string;
};

type StrictProfile = {
  first_name?: string;
  last_name?: string;
  name?: string;
  email?: string;

  date_of_birth: string; // required
  time_of_birth?: string | null;

  city?: string;
  tz?: string;
  lat?: number;
  lon?: number;
};

function safeParseJson<T>(v: any): T | null {
  try {
    if (v == null) return null;
    if (typeof v === 'object') return v as T;
    if (typeof v === 'string') return JSON.parse(v) as T;
    return null;
  } catch {
    return null;
  }
}

interface HouseCell {
  house: HouseId;
  x: number;
  y: number;
}

const LOADING_MESSAGES = [
  'Aligning celestial bodies…',
  'Reading the cosmic blueprint…',
  'Mapping your stellar journey…',
  'Decoding planetary positions…',
  'Tuning your chart frequencies…'
];

const AFFIRMATIONS = [
  'The universe conspires in your favor ✨',
  'Trust the timing of your journey 🌙',
  'Your energy is aligned for success 🌟',
  'You are exactly where you need to be 💫'
];

function pickPlanetaryPositions(interpretation: any): any[] {
  if (!interpretation) return [];
  return (
    interpretation?.planetary_positions ||
    interpretation?.planetary_influences ||
    interpretation?.planetaryPositions ||
    interpretation?.keyPlanetPlacements ||
    []
  );
}

@Component({
  standalone: true,
  selector: 'app-vedic-page',
  imports: [
    CommonModule,
    IonHeader, IonToolbar, IonTitle, IonContent,
    IonButtons, IonBackButton, IonSpinner, IonButton,
    IonCard, IonCardHeader, IonCardTitle, IonCardContent,
    IonChip, IonList, IonItem, IonBadge,
    IonAccordion, IonAccordionGroup,
    IonModal, IonIcon,
    IonLabel,HeaderComponent,DockComponent
  ],
  templateUrl: './vedic-chart.html',
  styleUrls: ['./vedic-chart.scss']
})
export class VedicPage implements OnInit {
  private vedicSvc = inject(VedicBirthchartService);
  private sessionSvc = inject(AuthSessionService);

  // NOTE: keep your fallback userId (won't break existing)
  private userId = '';
  private country = '';
  private lang = '';

  // ✅ NEW: store strict profile once, use anywhere (html/methods/load)
  profile = signal<StrictProfile | null>(null);

  loading = true;
  errorMsg = '';
  loadingMessage = '';
  dailyAffirmation = '';
  dataSource = '';

  raw: VedicRawDb | null = null;
  interpretation: any = null;

  // ✅ Modal state
  modalOpen = signal(false);
  activeSheet = signal<SheetKey>('overview');

  byHouse: Record<number, Array<{ name: string; p: any }>> = {};
  private _houseText: Record<number, string> = {};
  private _houseOverflow: Record<number, number> = {};

  ngOnInit() {
    this.dailyAffirmation = AFFIRMATIONS[Math.floor(Math.random() * AFFIRMATIONS.length)];
    this.loadingMessage = LOADING_MESSAGES[Math.floor(Math.random() * LOADING_MESSAGES.length)];

    // ✅ NEW: load cached profile ONCE (safe). Does not break if missing.
    const p = this.getStrictProfileFromCache();
    this.profile.set(p);

    // ✅ Optional: update email used for backend if profile has it (keeps fallback)
    if (p?.email) this.userId = p.email;
  }

  ionViewDidEnter() {
    // keep existing behavior
    this.load(false);
  }

  // --------------------- Modal open/close ---------------------

  openSheet(key: SheetKey) {
    this.activeSheet.set(key);
    this.modalOpen.set(true);
  }

  closeModal() {
    this.modalOpen.set(false);
  }

  modalTitle(): string {
    switch (this.activeSheet()) {
      case 'overview': return 'Birth Chart Overview';
      case 'keyPlanetPlacements': return 'Key Planet Placements';
      case 'keyLifeAreas': return 'Key Life Areas';
      case 'divisionalInsights': return 'Divisional Insights (Vargas)';
      case 'guidance': return 'AI Cosmic Analysis';
      default: return 'Details';
    }
  }

  modalSubtitle(): string {
    switch (this.activeSheet()) {
      case 'overview': return 'Lagna • themes • why factors';
      case 'keyPlanetPlacements': return 'Dignity • strength • nakshatra • why it matters';
      case 'keyLifeAreas': return 'Love • career • money • health';
      case 'divisionalInsights': return 'D-charts • deeper patterns';
      case 'guidance': return 'Do • Avoid • practices remedies • daily alignment';
      default: return 'Cinematic insights • clean • readable';
    }
  }

  // --------------------- NEW: profile helpers (use anywhere) ---------------------

  profileName(): string {
    const p = this.profile();
    if (!p) return '—';
    return (p.name || `${p.first_name || ''} ${p.last_name || ''}`.trim()) || '—';
  }

  profileEmail(): string {
    return this.profile()?.email || this.userId || '';
  }

  // --------------------- Load data ---------------------

  load(forceRefresh = false) {
    // ✅ NEW: ensure profile is available (without breaking existing)
    const p = this.profile() || this.getStrictProfileFromCache();
    if (p && !this.profile()) this.profile.set(p);

    const email = p?.email || this.userId; // keep fallback
    if (!email) {
      this.loading = false;
      this.errorMsg = 'Profile email not found. Please login again.';
      return;
    }

    this.loading = true;
    this.errorMsg = '';
    this.raw = null;
    this.interpretation = null;
    this.byHouse = {};
    this.dataSource = '';
    this._houseText = {};
    this._houseOverflow = {};
    this.loadingMessage = LOADING_MESSAGES[Math.floor(Math.random() * LOADING_MESSAGES.length)];

    // ✅ CHANGED: use resolved email (still same API)
    this.vedicSvc.getOrGenerateVedic(email, this.country, this.lang, { forceRefresh } as any)
      .subscribe({
        next: (vm: any) => {
          this.dataSource = vm?.dataSource || vm?.source || '';

          if (!vm?.raw) {
            this.errorMsg = 'Chart data missing from response. Please retry!';
            this.loading = false;
            return;
          }

          this.raw = vm.raw as VedicRawDb;

          this.interpretation =
            safeParseJson<any>(vm.interpretation) ||
            vm.interpretation ||
            null;

          this.byHouse = this.buildByHouse(this.raw);
          this.buildChartTextCaches();

          this.loading = false;
        },
        error: (e) => {
          console.error('Vedic chart error:', e);
          this.errorMsg = e?.message || 'Cosmic interference detected. Retry?';
          this.loading = false;
        }
      });
  }

  // --------------------- Template helpers ---------------------

  interp() { return this.interpretation; }

  /** ✅ alias requested by you */
  birthChartOverview() { return this.overview(); }

  overview() {
    const lagna = this.getLagna();
    const ov = (this.interpretation?.overview || this.interpretation?.chart_overview || {}) as any;

    const lagnaNak =
      ov?.lagna_nakshatra ||
      this.interpretation?.lagna_personality?.nakshatra ||
      this.interpretation?.overview?.nakshatra ||
      '—';

    return {
      lagna: ov?.lagna || lagna,
      lagna_rashi: ov?.lagna_rashi || ov?.lagna || lagna,
      lagna_nakshatra: lagnaNak,
      lagna_traits: ov?.lagna_traits || this.interpretation?.lagna_personality?.traits || [],
      life_theme: ov?.life_theme || this.interpretation?.summary?.headline || '',
      iso_input: this.interpretation?.iso_input || this.interpretation?.isoInput || '',
      ayanamsa: this.interpretation?.ayanamsa || this.interpretation?.ayanamsha || 'Lahiri',
      coords: this.interpretation?.coords || this.interpretation?.location?.coords || '',
    };
  }

  whyFactors() {
    return (
      this.interpretation?.why_factors ||
      this.interpretation?.whyFactors ||
      this.interpretation?.summary?.why_factors ||
      []
    );
  }

  // --------------------- AI Cosmic Analysis (typed buckets, fixes your TS errors) ---------------------

  /** returns typed array -> NO keyvalue unknown issues */
  cosmicBuckets(): Array<{ key: string; icon: string; value: { summary?: string; do?: string[]; avoid?: string[]; extras?: string[] } }> {
    const g = this.guidance() || {};
    const cb = (g as any)?.career_business || (g as any)?.career || {};
    const wl = (g as any)?.wellness || (g as any)?.health || {};
    const love = (g as any)?.love_relationships || (g as any)?.relationships || {};
    const money = (g as any)?.money_finance || (g as any)?.finance || {};
    const mind = (g as any)?.mindset || {};

    const normalize = (x: any) => ({
      summary: x?.summary || x?.note || '',
      do: Array.isArray(x?.do) ? x.do : [],
      avoid: Array.isArray(x?.avoid) ? x.avoid : [],
      extras: Array.isArray(x?.metrics) ? x.metrics : (Array.isArray(x?.extras) ? x.extras : []),
    });

    return [
      { key: 'Career / Business', icon: 'briefcase-outline', value: normalize(cb) },
      { key: 'Wellness', icon: 'heart-outline', value: normalize(wl) },
      { key: 'Love / Relationships', icon: 'ribbon-outline', value: normalize(love) },
      { key: 'Money / Stability', icon: 'diamond-outline', value: normalize(money) },
      { key: 'Mindset / Energy', icon: 'flame-outline', value: normalize(mind) },
    ];
  }

  guidance() {
    return (
      this.interpretation?.guidance ||
      this.interpretation?.practices ||
      this.interpretation?.guidance_and_practices ||
      this.interpretation?.ai_cosmic_analysis ||
      null
    );
  }

  dailyPractices(): string[] {
    const g: any = this.guidance() || {};
    const p = g?.daily_alignment_practices || g?.dailyPractices || g?.practices || [];
    return Array.isArray(p) ? p : [];
  }

  // --------------------- Key planet placements ---------------------

  planetRows() {
    const list = pickPlanetaryPositions(this.interpretation);

    return (list || []).map((x: any) => {
      const name = x?.graha || x?.name || '—';
      const sign = x?.rashi || x?.sign || x?.zodiac_sign_name || '—';

      return {
        name,
        house: Number(x?.house || x?.bhava || x?.house_number || 0),
        sign,
        nakshatra: x?.nakshatra || x?.nakshatra_name || '—',
        pada: Number(x?.pada || x?.nakshatra_pada || 0) || 1,
        degText: x?.degree != null ? `${Number(x.degree).toFixed(2)}°` : '—',
        retro: x?.retrograde === true || x?.retro === true,
        dignity: x?.dignity || '—',
        strength: x?.strength || '—',
        why: x?.why || x?.meaning || '',
      };
    });
  }

  // --------------------- Key Life Areas ---------------------

  lifeAreas() {
    const src =
      this.interpretation?.key_life_areas ||
      this.interpretation?.keyLifeAreas ||
      this.interpretation?.life_areas ||
      this.interpretation?.lifeAreas ||
      {};

    const x: any = src || {};
    const pack = (title: string, icon: string, obj: any) => ({
      title,
      icon,
      summary: obj?.summary || obj?.headline || '',
      highlights: Array.isArray(obj?.highlights) ? obj.highlights : (Array.isArray(obj?.points) ? obj.points : []),
      watch: Array.isArray(obj?.watchouts) ? obj.watchouts : (Array.isArray(obj?.watch) ? obj.watch : []),
    });

    return [
      pack('Love & Relationships', 'ribbon-outline', x?.love || x?.relationships || {}),
      pack('Career & Purpose', 'briefcase-outline', x?.career || x?.purpose || {}),
      pack('Money & Stability', 'diamond-outline', x?.money || x?.finance || {}),
      pack('Health & Vitality', 'heart-outline', x?.health || x?.wellness || {}),
      pack('Inner Growth', 'flame-outline', x?.spiritual || x?.growth || x?.inner || {}),
    ];
  }

  // --------------------- Vargas ---------------------

  divisionalRows() {
    const vargas = this.interpretation?.vargas || this.interpretation?.divisionals || [];
    if (!Array.isArray(vargas)) return [];
    return vargas.map((v: any) => ({
      code: v?.code || v?.name || 'D?',
      about: v?.about || v?.summary || '',
      rows: Array.isArray(v?.rows) ? v.rows : (v?.planets || []),
    }));
  }

  // --------------------- Chart text ---------------------

  housePlanetsText() { return this._houseText; }
  houseOverflow() { return this._houseOverflow; }

  private buildByHouse(raw: VedicRawDb | null): Record<number, Array<{ name: string; p: any }>> {
    if (!raw) return {};

    const src: any = (raw as any)?.rasi_planet_raw || {};
    const by: Record<number, Array<{ name: string; p: any }>> = {};

    Object.entries(src).forEach(([name, p]: any) => {
      const h = Number(p?.house_number || 0);
      if (!h) return;
      (by[h] ||= []).push({ name, p });
    });

    const order = ['Ascendant', 'Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu', 'Uranus', 'Neptune', 'Pluto'];
    Object.keys(by).forEach((k) => {
      by[Number(k)].sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name));
    });

    return by;
  }

  private buildChartTextCaches() {
    const maxInline = 2;
    const text: Record<number, string> = {};
    const overflow: Record<number, number> = {};

    for (let h = 1; h <= 12; h++) {
      const arr = this.byHouse[h] || [];
      const list = arr.map(it => {
        const retro = this.isRetro(it.p) ? 'R' : '';
        return `${this.shortName(it.name)}${retro}`;
      });

      text[h] = list.slice(0, maxInline).join(' ');
      overflow[h] = Math.max(0, list.length - maxInline);
    }

    this._houseText = text;
    this._houseOverflow = overflow;
  }

  // --------------------- Helpers ---------------------

  getLagna(): string {
    const iLagna = this.interpretation?.lagna_personality?.lagna;
    if (iLagna) return iLagna;

    const asc = (this.raw as any)?.rasi_planet_raw?.Ascendant;
    return asc?.zodiac_sign_name || '—';
  }

  isRetro(p: any): boolean {
    return p?.isRetro === true || p?.isRetro === 'true' || p?.retrograde === true;
  }

  shortName(name: string): string {
    const map: Record<string, string> = {
      Ascendant: 'Asc', Sun: 'Su', Moon: 'Mo', Mars: 'Ma', Mercury: 'Me',
      Jupiter: 'Ju', Venus: 'Ve', Saturn: 'Sa', Rahu: 'Ra', Ketu: 'Ke',
      Uranus: 'Ur', Neptune: 'Ne', Pluto: 'Pl'
    };
    return map[name] || name.slice(0, 2);
  }

  planetGlyph(name: string): string {
    const map: Record<string, string> = {
      Ascendant: 'AC',
      Sun: '☀',
      Moon: '☾',
      Mars: '♂',
      Mercury: '☿',
      Jupiter: '♃',
      Venus: '♀',
      Saturn: '♄',
      Rahu: '☊',
      Ketu: '☋',
      Uranus: '⛢',
      Neptune: '♆',
      Pluto: '♇',
    };
    return map[name] || name?.slice(0, 2) || '—';
  }

  signGlyph(sign: string): string {
    const g: Record<string, string> = {
      Aries: '♈', Taurus: '♉', Gemini: '♊', Cancer: '♋', Leo: '♌', Virgo: '♍',
      Libra: '♎', Scorpio: '♏', Sagittarius: '♐', Capricorn: '♑', Aquarius: '♒', Pisces: '♓'
    };
    return g[sign] || '✦';
  }

  signShort(sign: string): string {
    const s: Record<string, string> = {
      Aries: 'Ar', Taurus: 'Ta', Gemini: 'Ge', Cancer: 'Cn', Leo: 'Le', Virgo: 'Vi',
      Libra: 'Li', Scorpio: 'Sc', Sagittarius: 'Sg', Capricorn: 'Cp', Aquarius: 'Aq', Pisces: 'Pi'
    };
    return s[sign] || sign?.slice(0, 2) || '—';
  }

  trackByName = (_: number, p: any) => p?.name || _;
  trackByDiv = (_: number, v: any) => v?.code || _;
  trackByHouse(_index: number, cell: HouseCell): number { return cell.house; }

  /** Birth Details block (profile-first, then interpretation fallback) */
  birthDetails() {
  const p = this.profile();

  const src =
    this.interpretation?.birth_details ||
    this.interpretation?.birthDetails ||
    this.interpretation?.profile ||
    this.interpretation?.input ||
    {};

  const name =
    this.profileName() !== '—' ? this.profileName() :
    src?.name ||
    this.interpretation?.name ||
    '—';
const dobRaw =
  p?.date_of_birth ||
  src?.dob ||
  src?.date_of_birth ||
  this.interpretation?.dob ||
  this.interpretation?.dateOfBirth ||
  '—';
  const dob =this.dateOnly(dobRaw);

  // ✅ NEW: if time is missing, derive from DOB ISO; otherwise universal default
  const time =
    p?.time_of_birth ||
    src?.time ||
    src?.birth_time ||
    this.interpretation?.time ||
    this.interpretation?.birthTime ||
    (dob && dob !== '—' ? this.timeFromDobIso(dob) : '00:00 UTC');

  const place =
    p?.city ||
    src?.place ||
    src?.location ||
    this.interpretation?.place ||
    this.interpretation?.birthPlace ||
    '—';

  return { name, dob, time, place };
}


  /** House -> Sign label for the diamond cells */
  houseSign(h: number): string {
    const rawAny: any = this.raw as any;

    const a = rawAny?.rasi_house_raw?.[h]?.zodiac_sign_name || rawAny?.rasi_house_raw?.[h]?.sign;
    if (a) return a;

    const houses = rawAny?.houses || rawAny?.rasi_houses || rawAny?.house_raw;
    if (Array.isArray(houses)) {
      const hit = houses.find((x: any) => Number(x?.house_number || x?.house) === Number(h));
      if (hit?.zodiac_sign_name) return hit.zodiac_sign_name;
      if (hit?.sign) return hit.sign;
    }

    return '';
  }

  /** Pastel prediction cards like screenshot */
  predictionCards(): Array<{
    key: string;
    title: string;
    house: number;
    area: string;
    text: string;
    icon: string;
    tone: 'sun'|'moon'|'mars'|'mercury'|'jupiter'|'venus'|'saturn'|'rahu';
  }> {
    const rows = this.planetRows();

    const byName = (nm: string) =>
      rows.find(r => (r?.name || '').toLowerCase() === nm.toLowerCase());

    const pickText = (r: any) =>
      r?.meaning || r?.why || r?.text || r?.summary || '—';

    const mk = (nm: string, icon: string, tone: any, area: string) => {
      const r = byName(nm);
      if (!r) return null;

      return {
        key: nm,
        title: `${nm} in ${r.sign}`,
        house: Number(r.house || 0) || 0,
        area,
        text: pickText(r),
        icon,
        tone,
      };
    };

    const out = [
      mk('Sun', 'sunny-outline', 'sun', 'Soul & Vitality'),
      mk('Moon', 'moon-outline', 'moon', 'Mind & Emotions'),
      mk('Mars', 'flame-outline', 'mars', 'Energy & Action'),
      mk('Mercury', 'chatbubble-ellipses-outline', 'mercury', 'Communication'),
      mk('Jupiter', 'star-outline', 'jupiter', 'Wisdom & Fortune'),
      mk('Venus', 'heart-outline', 'venus', 'Love & Wealth'),
      mk('Saturn', 'hourglass-outline', 'saturn', 'Discipline & Karma'),
      mk('Rahu', 'infinite-outline', 'rahu', 'Desires & Mystery'),
    ].filter(Boolean) as any[];

    return out.map(x => ({ ...x, house: x.house || 1 }));
  }

  trackByPred = (_: number, x: any) => x?.key || _;

  /** Overall analysis text (screenshot box) */
  overallText(): string {
    return (
      this.interpretation?.overall_chart_analysis ||
      this.interpretation?.overall ||
      this.interpretation?.summary?.overall ||
      this.interpretation?.summary?.text ||
      ''
    );
  }

  kundliHouseBoxes: KundliHouseBox[] = [
    { house: 12, top: '5%',  left: '44%', width: '12%', height: '18%' },
    { house: 11, top: '14%', left: '18%', width: '24%', height: '14%' },
    { house: 1,  top: '14%', left: '58%', width: '24%', height: '14%' },
    { house: 10, top: '29%', left: '6%',  width: '20%', height: '20%' },
    { house: 2,  top: '29%', left: '74%', width: '20%', height: '20%' },
    { house: 9,  top: '51%', left: '6%',  width: '20%', height: '20%' },
    { house: 3,  top: '51%', left: '74%', width: '20%', height: '20%' },
    { house: 8,  top: '72%', left: '18%', width: '24%', height: '14%' },
    { house: 4,  top: '72%', left: '58%', width: '24%', height: '14%' },
    { house: 7,  top: '77%', left: '44%', width: '12%', height: '18%' },
    { house: 6,  top: '44%', left: '28%', width: '20%', height: '20%' },
    { house: 5,  top: '44%', left: '52%', width: '20%', height: '20%' },
  ];

  trackByHouseBox = (_: number, h: KundliHouseBox) => h.house;

  houseBoxStyle(h: KundliHouseBox) {
    return { top: h.top, left: h.left, width: h.width, height: h.height };
  }

  // ✅ FIXED: safe version (does NOT call profile() blindly)
  private getStrictProfileFromCache(): StrictProfile | null {
    const svcAny: any = this.sessionSvc as any;

    // supports:
    // - sessionSvc.profile() function
    // - sessionSvc.profile object
    // - sessionSvc.user / sessionSvc.session fallbacks
    const raw =
      (typeof svcAny.profile === 'function' ? svcAny.profile() : svcAny.profile) ||
      svcAny.user ||
      svcAny.session ||
      null;

    if (!raw) return null;

    const dob =
      (raw.date_of_birth || raw.dob || raw.birth_date || raw.birth?.date || raw.birth || '')
        .toString()
        .trim();

    if (!dob) return null;

    const prof: StrictProfile = {
      first_name: raw.first_name || raw.firstName,
      last_name: raw.last_name || raw.lastName,
      name: raw.name,
      email: raw.email,

      date_of_birth: dob,
      time_of_birth: raw.time_of_birth ?? raw.tob ?? raw.birth_time ?? raw.birth?.time ?? null,

      city: raw.city || raw.birth_city || raw.birthplace || raw.location,
      tz: raw.tz || raw.timezone,
      lat: raw.lat ?? raw.latitude,
      lon: raw.lon ?? raw.longitude,
    };

    return prof;
  }
  private pad2(n: number) { return String(n).padStart(2, '0'); }

/** Extracts UTC time from an ISO DOB like 1988-07-30T16:00:00.000Z */
private timeFromDobIso(dobIso: string | null | undefined): string {
  if (!dobIso) return '00:00 UTC';

  // If it already looks like ISO with time
  const d = new Date(dobIso);
  if (!isNaN(d.getTime())) {
    const hh = this.pad2(d.getUTCHours());
    const mm = this.pad2(d.getUTCMinutes());
    return `${hh}:${mm} UTC`;
  }

  // Fallback
  return '00:00 UTC';
}
/** Shows only YYYY-MM-DD from ISO or Date string */
private dateOnly(d: string | null | undefined): string {
  if (!d) return '—';

  // If ISO like 1988-07-30T16:00:00.000Z -> take first 10 chars
  if (typeof d === 'string' && d.length >= 10 && d[4] === '-' && d[7] === '-') {
    return d.slice(0, 10);
  }

  // Try parse anything else
  const dt = new Date(d);
  if (!isNaN(dt.getTime())) {
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const day = String(dt.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  return String(d);
}

}
