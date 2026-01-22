import {
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  OnInit,
  ViewChild,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Subscription } from 'rxjs';
import { CommonModule } from '@angular/common';

import {
  BirthChartService,
  BirthChartPlanet,
  BirthChartHouse,
  BirthChartAspect,
} from '../../services/birth-chart.service';

import { AuthSessionService } from '../../services/auth-session.service';
import { HeaderComponent } from '../../../shared/doc/header.component';
import {
  IonContent,
  IonSpinner,
  IonIcon,IonHeader
} from '@ionic/angular/standalone';

import { addIcons } from 'ionicons';
import {
  chevronBackOutline,
  downloadOutline,
  calendarOutline,
  timeOutline,
  locationOutline,
  personOutline,
} from 'ionicons/icons';
import { WesternBirthchartService } from '../../services/western-birthchart.service';

type Tone = 'balanced' | 'mystical' | 'practical';

type PlacementCard = {
  tone: 'gold' | 'violet' | 'sky' | 'mint' | 'rose';
  glyph: string;
  title: string;
  sub: string;
  signGlyph: string;
  degText: string;
  desc: string;
};

type AspectCard = {
  kind: 'hard' | 'soft';
  left: string;
  right: string;
  symbol: string;
  type: string;
  orb: string;
  desc: string;
};

@Component({
  selector: 'app-birth-chart-viewer',
  standalone: true,
  templateUrl: './birth-chart-viewer.page.html',
  styleUrls: ['./birth-chart-viewer.page.scss'],
  imports: [
    CommonModule,
    IonContent,
    IonSpinner,
    IonIcon,
    IonHeader,
    HeaderComponent
  ],
})
export class BirthChartViewerPage implements OnInit, OnDestroy {
  @ViewChild('wheelCanvas', { static: false })
  wheelCanvas?: ElementRef<HTMLCanvasElement>;

  loading = true;
  errorMsg: string | null = null;

  userId = '';
  chart_Id = 0;
  lang = 'en';
  purpose = 'natal';
  tone: Tone = 'balanced';

  planets: BirthChartPlanet[] = [];
  houses: BirthChartHouse[] = [];
  aspects: BirthChartAspect[] = [];
  predictionHtml: string | null = null;

  // UI models
  coreCards: PlacementCard[] = [];
  outerCards: PlacementCard[] = [];
  aspectCards: AspectCard[] = [];

  synthesisPattern = '';
  synthesisElements = '';
  synthesisIntegration = '';

  private sub?: Subscription;
  private redrawTimer?: any;

  private majorBodies = new Set([
    'Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn',
    'Uranus', 'Neptune', 'Pluto',
    'Ascendant', 'MC', 'IC', 'Descendant', 'True Node', 'Mean Node', 'Chiron',
  ]);

  private zodiac = [
    { name: 'Aries',       glyph: '♈', element: 'Fire',  modality: 'Cardinal' },
    { name: 'Taurus',      glyph: '♉', element: 'Earth', modality: 'Fixed' },
    { name: 'Gemini',      glyph: '♊', element: 'Air',   modality: 'Mutable' },
    { name: 'Cancer',      glyph: '♋', element: 'Water', modality: 'Cardinal' },
    { name: 'Leo',         glyph: '♌', element: 'Fire',  modality: 'Fixed' },
    { name: 'Virgo',       glyph: '♍', element: 'Earth', modality: 'Mutable' },
    { name: 'Libra',       glyph: '♎', element: 'Air',   modality: 'Cardinal' },
    { name: 'Scorpio',     glyph: '♏', element: 'Water', modality: 'Fixed' },
    { name: 'Sagittarius', glyph: '♐', element: 'Fire',  modality: 'Mutable' },
    { name: 'Capricorn',   glyph: '♑', element: 'Earth', modality: 'Cardinal' },
    { name: 'Aquarius',    glyph: '♒', element: 'Air',   modality: 'Fixed' },
    { name: 'Pisces',      glyph: '♓', element: 'Water', modality: 'Mutable' },
  ];

  // birth details (for display/helpers)
  private birthDateIso: string | null = null;
  private birthTimeRaw: string | null = null;
  private birthLat: number | null = null;
  private birthLon: number | null = null;
  private tzOffset: number | null = null;

  constructor(
    private route: ActivatedRoute,
    private bc: BirthChartService,
    private session: AuthSessionService,
    private westernSvc: WesternBirthchartService,
  ) {
    addIcons({
      chevronBackOutline,
      downloadOutline,
      calendarOutline,
      timeOutline,
      locationOutline,
      personOutline,
    });
  }

  async ngOnInit() {
    const qp = this.route.snapshot.queryParamMap;
    this.lang = qp.get('lang') || 'en';

    const t = (qp.get('tone') || 'balanced') as Tone;
    this.tone =
      t === 'mystical' || t === 'practical' || t === 'balanced'
        ? t
        : 'balanced';

    const ok = this.resolveFromSession();
    if (!ok) return;

    this.loadAll();
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
    if (this.redrawTimer) clearTimeout(this.redrawTimer);
  }

  @HostListener('window:resize')
  onResize() {
    if (this.redrawTimer) clearTimeout(this.redrawTimer);
    this.redrawTimer = setTimeout(() => this.drawChart(), 80);
  }

  // ------------------ profile display helpers ------------------

    get userName(): string {
    const p: any = this.session.profile?.() || null;
    if (p) {
      if (p.first_name || p.last_name) {
        return `${p.first_name || ''} ${p.last_name || ''}`.trim();
      }
      if (p.full_name) return String(p.full_name);
      if (p.name) return String(p.name);
    }
    return this.userId ? this.userId.split('@')[0] : 'Guest';
  }

  get birthDateText(): string {
    const p: any = this.session.profile?.() || null;
    // prefer parsed YYYY-MM-DD from birth ISO
    const raw =
      this.birthDateIso ||
      p?.birth_date_display ||
      p?.dob_display ||
      p?.birth_date ||
      p?.birth ||
      null;

    return raw ? String(raw) : '—';
  }

  get birthTimeText(): string {
    const p: any = this.session.profile?.() || null;
    const raw =
      this.birthTimeRaw ||
      p?.birth_time_display ||
      p?.birth_time ||
      p?.time_of_birth ||
      p?.tob ||
      null;

    return raw ? String(raw) : '—';
  }

  get calcLocationText(): string {
    const p: any = this.session.profile?.() || null;

    // 👇 use city from your object
    const place =
      p?.birth_place_display ||
      p?.location_display ||
      p?.birth_place ||
      p?.city ||
      '';

    const lat = p?.birth_lat || p?.lat || this.birthLat || '';
    const lon = p?.birth_lon || p?.lon || this.birthLon || '';
    const coord = (lat && lon) ? ` • ${lat} ${lon}` : '';

    return place || coord ? `${place}${coord}` : '—';
  }

  get locationShortText(): string {
    const full = this.calcLocationText || '';
    const [place] = full.split('•');
    return place.trim() || full || '—';
  }


  // helper: best profile/user/session object
  private getSessionProfileObject(): any | null {
    const svcAny: any = this.session as any;

    const fromProfile =
      (typeof svcAny.profile === 'function'
        ? svcAny.profile()
        : svcAny.profile) || null;
    if (fromProfile) return fromProfile;

    const fromUser =
      (typeof svcAny.user === 'function' ? svcAny.user() : svcAny.user) ||
      null;
    if (fromUser) return fromUser;

    const fromSession =
      (typeof svcAny.session === 'function'
        ? svcAny.session()
        : svcAny.session) || null;
    if (fromSession) return fromSession;

    return null;
  }

  // if date+time ever needed again
  private buildIsoFromBirth(): string | null {
    if (!this.birthDateIso) return null;

    if (this.birthDateIso.includes('T')) {
      return this.birthDateIso;
    }

    let time = this.birthTimeRaw || '12:00:00';
    if (time.length === 5) time = time + ':00';

    return `${this.birthDateIso}T${time}`;
  }

  private resolveFromSession(): boolean {
  const svcAny: any = this.session as any;
  let profile = this.getSessionProfileObject();

  if (!profile) {
    const isGuestFlag = localStorage.getItem('IsGuestUser') === 'Y';
    if (isGuestFlag) {
      const stored = localStorage.getItem('GuestProfile');
      if (stored) {
        try {
          profile = JSON.parse(stored);
        } catch {
          profile = null;
        }
      }
    }
  }

  if (!profile) {
    this.loading = false;
    this.errorMsg = 'Profile not found. Please complete your profile first.';
    return false;
  }

  let email: string | null =
    profile.email ||
    profile.o_email ||
    profile.login_email ||
    profile.primary_email ||
    svcAny.user?.email ||
    svcAny.session?.email ||
    null;

  if (!email) {
    const lsEmail = localStorage.getItem('user_email');
    if (lsEmail && lsEmail.trim()) {
      email = lsEmail.trim();
    }
  }

  if (!email) {
    this.loading = false;
    this.errorMsg = 'Profile email not found. Please login again.';
    return false;
  }

  const rawChartId =
    profile.chart_id ??
    profile.chartId ??
    profile.chartid ??
    null;

  this.userId = String(email);
  this.chart_Id = rawChartId ? Number(rawChartId) : 0;

  // 🔹 Birth date/time handling (supports "birth": "2020-12-04T16:00:00.000Z")
  const birthRaw =
    profile.birth ||
    profile.date_of_birth ||
    profile.birth_date ||
    null;

  const birthTimeField =
    profile.birth_time ||
    profile.time_of_birth ||
    profile.tob ||
    null;

  if (typeof birthRaw === 'string' && birthRaw.includes('T')) {
    // e.g. "2020-12-04T16:00:00.000Z"
    const [datePart, timePartRaw] = birthRaw.split('T');
    this.birthDateIso = datePart; // "2020-12-04"

    if (birthTimeField) {
      this.birthTimeRaw = String(birthTimeField);
    } else {
      // strip ms + Z → "16:00:00"
      const clean = timePartRaw.replace('Z', '').split('.')[0];
      this.birthTimeRaw = clean;
    }
  } else {
    this.birthDateIso = birthRaw;
    this.birthTimeRaw = birthTimeField ?? this.birthTimeRaw;
  }

  const lat = profile.latitude ?? profile.lat ?? null;
  const lon = profile.longitude ?? profile.lon ?? null;
  const tz = profile.timezone ?? profile.tz ?? null;

  this.birthLat = lat;
  this.birthLon = lon;
  this.tzOffset = typeof tz === 'number' ? Number(tz) : null;

  if (this.tzOffset == null) {
    this.tzOffset = -new Date().getTimezoneOffset() / 60;
  }

  console.log('[BirthChartViewer] resolveFromSession', {
    email: this.userId,
    chart_Id: this.chart_Id,
    birth: birthRaw,
    birthDateIso: this.birthDateIso,
    birthTimeRaw: this.birthTimeRaw,
    birthLat: this.birthLat,
    birthLon: this.birthLon,
    city: profile.city,
    tzOffset: this.tzOffset,
  });

  return true;
}


  // 🔵 ALWAYS use western service -> /birthchart/get-or-generate
  async loadAll(): Promise<void> {
    this.loading = true;
    this.errorMsg = null;

    const sessionId = localStorage.getItem('session_id') || 'sess_ui';

    try {
      const prof = this.getSessionProfileObject();
      const country =
        prof?.country ||
        prof?.birth_country ||
        prof?.country_code ||
        prof?.location_country ||
        'IN';

      const vm = await this.westernSvc
        .getOrGenerateWestern(this.userId, country, this.lang, sessionId)
        .toPromise();

      if (!vm) {
        throw new Error('Birth chart get-or-generate returned empty payload.');
      }

      this.chart_Id = vm.chartId;
      this.planets = vm.planets || [];
      this.houses = vm.houses || [];
      this.aspects = vm.aspects || [];
      this.predictionHtml = vm.predictionHtml ?? null;

      if (!this.planets.length || !this.houses.length) {
        await new Promise<void>((resolve, reject) => {
          this.sub = this.bc
            .getFullChart({
              chartId: this.chart_Id,
              userId: this.userId,
              lang: this.lang,
              purpose: this.purpose,
              tone: this.tone,
              sessionId,
              system: 'western',
            } as any)
            .subscribe({
              next: (resp) => {
                this.planets = resp?.chart?.planets || [];
                this.houses = resp?.chart?.houses || [];
                this.aspects = resp?.chart?.aspects || [];
                if (!this.predictionHtml) {
                  this.predictionHtml = resp?.prediction?.html ?? null;
                }
                resolve();
              },
              error: (err) => {
                reject(
                  new Error(
                    err?.error?.detail ||
                    err?.message ||
                    'Failed to load chart after generation.'
                  )
                );
              },
            });
        });
      }

      if (!this.predictionHtml || !String(this.predictionHtml).trim()) {
        await this.generatePrediction(sessionId);
      }

      this.buildCards();
      this.buildSynthesis();

      this.loading = false;
      setTimeout(() => this.drawChart(), 40);
    } catch (err: any) {
      console.error('[BirthChartViewer] loadAll get-or-generate error', err);
      this.loading = false;
      this.errorMsg =
        err?.message || 'Failed to load or generate your birth chart.';
    }
  }

  async generatePrediction(sessionId: string): Promise<void> {
    return new Promise((resolve) => {
      this.bc
        .predict({
          chartId: this.chart_Id,
          userId: this.userId,
          lang: this.lang,
          purpose: this.purpose,
          tone: this.tone,
          sessionId,
          system: 'western',
        } as any)
        .subscribe({
          next: (r) => {
            this.predictionHtml = r?.prediction ?? null;
            resolve();
          },
          error: (err) => {
            this.predictionHtml = `<div class="msg-meta">Prediction unavailable</div><p>${
              err?.error?.detail || err?.message || 'Prediction failed'
            }</p>`;
            resolve();
          },
        });
    });
  }

  goBack() {
    history.back();
  }

  // 🔽 button handler: save canvas as PNG
  saveChartAsImage(): void {
    const canvas = this.wheelCanvas?.nativeElement;
    if (!canvas) return;

    try {
      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      const baseName = (this.userName || 'chart')
        .replace(/[^\w\-]+/g, '_')
        .toLowerCase();
      link.download = `${baseName}_natal_chart.png`;
      link.href = dataUrl;
      link.click();
    } catch (e) {
      console.error('[BirthChartViewer] saveChartAsImage failed', e);
    }
  }

  // ─────────────────────────────────────────────
  // Build cards, synthesis, drawing helpers
  // ─────────────────────────────────────────────

  private buildCards(): void {
    const getP = (name: string) =>
      (this.planets as any[]).find(p => String(p.planet) === name) || null;

    const coreOrder = [
      { key: 'Sun', tone: 'gold' as const, glyph: '☉', label: 'Core Identity & Ego', houseLabel: 'House' },
      { key: 'Moon', tone: 'violet' as const, glyph: '☽', label: 'Emotions & Inner Self', houseLabel: 'House' },
      { key: 'Ascendant', tone: 'sky' as const, glyph: 'AC', label: 'Rising Sign & Persona', houseLabel: 'House' },
      { key: 'Mercury', tone: 'mint' as const, glyph: '☿', label: 'Communication & Mind', houseLabel: 'House' },
      { key: 'Venus', tone: 'rose' as const, glyph: '♀', label: 'Love, Beauty & Values', houseLabel: 'House' },
      { key: 'Mars', tone: 'gold' as const, glyph: '♂', label: 'Drive, Action & Passion', houseLabel: 'House' },
    ];

    this.coreCards = coreOrder
      .map(cfg => this.makePlacementCard(
        getP(cfg.key),
        cfg.key,
        cfg.glyph,
        cfg.tone,
        cfg.label,
      ))
      .filter(Boolean) as PlacementCard[];

    const outerOrder = [
      { key: 'Jupiter', tone: 'mint' as const, glyph: '♃', label: 'Expansion, Luck & Philosophy' },
      { key: 'Saturn',  tone: 'gold' as const, glyph: '♄', label: 'Discipline, Lessons & Responsibility' },
      { key: 'Uranus',  tone: 'sky'  as const, glyph: '♅', label: 'Change, Freedom & Awakening' },
      { key: 'Neptune', tone: 'violet' as const, glyph: '♆', label: 'Dreams, Intuition & Spirituality' },
      { key: 'Pluto',   tone: 'rose'   as const, glyph: '♇', label: 'Transformation & Power' },
      { key: 'True Node', tone: 'gold' as const, glyph: '☊', label: 'Life Path & Growth (Node)' },
      { key: 'Chiron',  tone: 'violet' as const, glyph: '⚷', label: 'Wounds & Healing' },
    ];

    this.outerCards = outerOrder
      .map(cfg => this.makePlacementCard(
        getP(cfg.key) || (cfg.key === 'True Node' ? getP('Mean Node') : null),
        cfg.key,
        cfg.glyph,
        cfg.tone,
        cfg.label,
      ))
      .filter(Boolean) as PlacementCard[];

    this.aspectCards = this.makeAspectCards(this.aspects, 8);
  }

  private makePlacementCard(
    p: any,
    planetName: string,
    glyph: string,
    tone: PlacementCard['tone'],
    domainLabel: string
  ): PlacementCard | null {
    if (!p) return null;

    const sign = String(p.sign || '—');
    const house =
      Number(p.house || 0) ||
      this.computeHouseFromCusps(
        Number(p.full_degree ?? 0),
        this.houses
      );

    const title = `${planetName === 'Ascendant' ? 'Ascendant' : planetName} in ${sign}`;
    const sub = `${house ? `${this.toOrdinal(house)} House` : '—'} • ${domainLabel}`;

    const degText = this.formatDmsFromFullDegree(Number(p.full_degree ?? 0));
    const signGlyph = this.signGlyph(sign);

    const desc = this.defaultMeaning(planetName, sign, house);

    return { tone, glyph, title, sub, signGlyph, degText, desc };
  }

  private makeAspectCards(aspects: BirthChartAspect[], max: number): AspectCard[] {
    const list = Array.isArray(aspects) ? (aspects as any[]) : [];

    const major = list.filter(a => {
      const t = String(a.type || a.aspect || a.aspect_type || a.name || '').toLowerCase();
      return ['conjunction', 'opposition', 'square', 'trine', 'sextile']
        .some(k => t.includes(k));
    });

    major.sort(
      (a, b) =>
        Number(a.orb ?? a.orb_degree ?? 999) -
        Number(b.orb ?? b.orb_degree ?? 999)
    );

    return major.slice(0, max).map(a => {
      const p1 = String(a.planet_1 || a.p1 || a.left || '—');
      const p2 = String(a.planet_2 || a.p2 || a.right || '—');
      const tRaw = String(a.type || a.aspect || a.aspect_type || a.name || 'Aspect');

      const norm = tRaw.toLowerCase();
      const isHard = norm.includes('square') || norm.includes('opposition');
      const kind: AspectCard['kind'] = isHard ? 'hard' : 'soft';

      const symbol =
        norm.includes('square') ? '□' :
        norm.includes('trine')  ? '△' :
        norm.includes('sextile')? '✶' :
        norm.includes('opposition') ? '☍' :
        norm.includes('conjunction') ? '☌' : '•';

      const angle =
        norm.includes('square') ? '90°' :
        norm.includes('trine')  ? '120°' :
        norm.includes('sextile')? '60°' :
        norm.includes('opposition') ? '180°' :
        norm.includes('conjunction') ? '0°' : '';

      const orbVal = Number(a.orb ?? a.orb_degree ?? a.orb_deg ?? NaN);
      const orb = Number.isFinite(orbVal) ? `${this.round2(orbVal)}° orb` : '';

      return {
        kind,
        left: p1,
        right: p2,
        symbol,
        type: `${this.titleCaseAspect(norm)} ${angle}`.trim(),
        orb,
        desc: this.aspectMeaning(norm, p1, p2),
      };
    });
  }

  private buildSynthesis(): void {
    const majors = (this.planets as any[])
      .filter(p => this.majorBodies.has(String(p.planet)))
      .filter(p =>
        ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter',
         'Saturn', 'Uranus', 'Neptune', 'Pluto', 'Ascendant']
          .includes(String(p.planet))
      );

    const elementCount: Record<string, number> = {
      Fire: 0, Earth: 0, Air: 0, Water: 0,
    };
    const modalityCount: Record<string, number> = {
      Cardinal: 0, Fixed: 0, Mutable: 0,
    };

    for (const p of majors) {
      const sign = String(p.sign || '').toLowerCase();
      const z = this.zodiac.find(x => x.name.toLowerCase() === sign);
      if (!z) continue;
      elementCount[z.element] = (elementCount[z.element] || 0) + 1;
      modalityCount[z.modality] = (modalityCount[z.modality] || 0) + 1;
    }

    const topElement = this.topKey(elementCount) || '—';
    const topModality = this.topKey(modalityCount) || '—';

    const asp = Array.isArray(this.aspects) ? (this.aspects as any[]) : [];
    const hard = asp.filter(a => {
      const t = String(a.type || a.aspect || a.aspect_type || a.name || '').toLowerCase();
      return t.includes('square') || t.includes('opposition');
    }).length;

    const soft = asp.filter(a => {
      const t = String(a.type || a.aspect || a.aspect_type || a.name || '').toLowerCase();
      return t.includes('trine') || t.includes('sextile');
    }).length;

    if (hard > soft + 2) {
      this.synthesisPattern =
        `Your chart leans toward growth-through-challenge: there’s more dynamic tension (squares/oppositions) than easy-flow aspects. You’ll do best when you turn pressure into structure—choose clear priorities, then commit consistently.`;
    } else if (soft > hard + 2) {
      this.synthesisPattern =
        `Your chart leans toward natural flow: supportive aspects (trines/sextiles) outnumber the challenging ones. Your best results come from saying “yes” to the doors that open easily—then building routine so talent becomes mastery.`;
    } else {
      this.synthesisPattern =
        `Your chart is fairly balanced between challenge and ease. That’s a great signature for steady progress: you can handle pressure when needed, and you also have enough supportive flow to recover and reset without losing momentum.`;
    }

    this.synthesisElements =
      `Dominant element: ${topElement}. Dominant modality: ${topModality}. ` +
      `This combination describes *how* you operate—your element shows your natural style, and your modality shows how you move (start, sustain, or adapt).`;

    const sun = (this.planets as any[]).find(p => String(p.planet) === 'Sun') || null;
    const moon = (this.planets as any[]).find(p => String(p.planet) === 'Moon') || null;
    const asc = (this.planets as any[]).find(p => String(p.planet) === 'Ascendant') || null;

    const sunS = String(sun?.sign || '—');
    const moonS = String(moon?.sign || '—');
    const ascS = String(asc?.sign || '—');

    this.synthesisIntegration =
      `Your Sun (${sunS}) describes your core direction, your Moon (${moonS}) describes emotional needs, and your Ascendant (${ascS}) describes how you’re perceived at first glance. When these three are aligned in daily choices, you feel “in your lane” and life gets noticeably smoother.`;
  }

  private drawChart(): void {
    const canvas = this.wheelCanvas?.nativeElement;
    if (!canvas) return;

    const parent = canvas.parentElement;
    const cssSize = Math.min(420, Math.max(320, parent?.clientWidth || 360));

    const dpr = Math.max(1, window.devicePixelRatio || 1);
    canvas.style.width = `${cssSize}px`;
    canvas.style.height = `${cssSize}px`;
    canvas.width = Math.floor(cssSize * dpr);
    canvas.height = Math.floor(cssSize * dpr);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssSize, cssSize);

    this.drawWesternWheel(ctx, cssSize);
  }

  private drawWesternWheel(ctx: CanvasRenderingContext2D, size: number) {
    const cx = size / 2, cy = size / 2;
    const R = Math.min(cx, cy) - 10;

    const gold = 'rgba(212,175,55,0.62)';
    const goldSoft = 'rgba(212,175,55,0.22)';
    const ringSoft = 'rgba(255,255,255,0.10)';
    const houseLine = 'rgba(140,150,210,0.20)';
    const axisGold = 'rgba(212,175,55,0.45)';
    const zodiacFill = 'rgba(140,80,220,0.85)';
    const zodiacBorder = 'rgba(255,255,255,0.18)';
    const text = 'rgba(255,255,255,0.82)';
    const textSoft = 'rgba(255,255,255,0.55)';
    const aspectLine = 'rgba(170,90,255,0.14)';

    const bg = ctx.createRadialGradient(cx, cy, R * 0.1, cx, cy, R);
    bg.addColorStop(0, 'rgba(147,51,234,0.14)');
    bg.addColorStop(0.55, 'rgba(0,212,255,0.05)');
    bg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineWidth = 2;
    ctx.strokeStyle = gold;
    this.circle(ctx, cx, cy, R);

    const rZOuter = R * 0.985;
    const rZInner = R * 0.80;
    const rHouseOuter = R * 0.74;
    const rAspect = R * 0.56;

    ctx.lineWidth = 1.2;
    ctx.strokeStyle = goldSoft;
    this.circle(ctx, cx, cy, rZOuter);
    this.circle(ctx, cx, cy, rZInner);

    ctx.lineWidth = 1;
    ctx.strokeStyle = ringSoft;
    this.circle(ctx, cx, cy, rHouseOuter);
    this.circle(ctx, cx, cy, rAspect);

    ctx.strokeStyle = axisGold;
    ctx.lineWidth = 1.6;
    [0, 90, 180, 270].forEach((d) => this.drawAxis(ctx, cx, cy, rZOuter, d));

    this.drawTicks(ctx, cx, cy, rZOuter, 'rgba(255,255,255,0.12)');

    ctx.strokeStyle = goldSoft;
    ctx.lineWidth = 1.1;
    for (let i = 0; i < 12; i++) {
      const a = this.degToRad(i * 30) - Math.PI / 2;
      const x1 = cx + Math.cos(a) * rZInner;
      const y1 = cy + Math.sin(a) * rZInner;
      const x2 = cx + Math.cos(a) * rZOuter;
      const y2 = cy + Math.sin(a) * rZOuter;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    this.drawZodiacBadges(
      ctx,
      cx,
      cy,
      rZOuter,
      zodiacFill,
      zodiacBorder,
      'rgba(255,255,255,0.92)'
    );
    this.drawHouseCuspsCircular(
      ctx,
      cx,
      cy,
      rHouseOuter,
      this.houses,
      houseLine,
      textSoft
    );

    ctx.strokeStyle = aspectLine;
    ctx.lineWidth = 1;
    this.drawAspects(ctx, cx, cy, rAspect, this.planets, this.aspects);

    this.drawPlanetsCircular(
      ctx,
      cx,
      cy,
      rHouseOuter,
      this.planets,
      text
    );

    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.arc(cx, cy, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawAxis(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    deg: number
  ) {
    const a = this.degToRad(deg) - Math.PI / 2;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(x, y);
    ctx.stroke();
  }

  private drawTicks(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    rOuter: number,
    color: string
  ) {
    ctx.strokeStyle = color;
    for (let deg = 0; deg < 360; deg += 5) {
      const a = this.degToRad(deg) - Math.PI / 2;
      const isMajor = deg % 30 === 0;
      const len = isMajor ? 10 : 6;
      const r1 = rOuter - len;
      const r2 = rOuter;
      const x1 = cx + Math.cos(a) * r1;
      const y1 = cy + Math.sin(a) * r1;
      const x2 = cx + Math.cos(a) * r2;
      const y2 = cy + Math.sin(a) * r2;
      ctx.lineWidth = isMajor ? 1.3 : 1;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
  }

  private drawZodiacBadges(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    fill: string,
    border: string,
    glyphColor: string
  ) {
    const badgeR = 13;
    const orbit = r * 0.965;

    for (let i = 0; i < 12; i++) {
      const a = this.degToRad(i * 30) - Math.PI / 2;
      const x = cx + Math.cos(a) * orbit;
      const y = cy + Math.sin(a) * orbit;

      this.roundRect(
        ctx,
        x - badgeR,
        y - badgeR,
        badgeR * 2,
        badgeR * 2,
        6,
        fill,
        border
      );

      ctx.fillStyle = glyphColor;
      ctx.font = '14px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.zodiac[i].glyph, x, y + 0.5);
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }

  private drawHouseCuspsCircular(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    rHouseOuter: number,
    houses: BirthChartHouse[],
    lineColor: string,
    textColor: string
  ) {
    const cusps = this.getCusps(houses);

    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 1;
    for (const c of cusps) {
      const a = this.degToRad(c.deg) - Math.PI / 2;
      const x = cx + Math.cos(a) * rHouseOuter;
      const y = cy + Math.sin(a) * rHouseOuter;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(x, y);
      ctx.stroke();
    }

    ctx.fillStyle = textColor;
    ctx.font = '12px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < cusps.length; i++) {
      const cur = cusps[i];
      const next = cusps[(i + 1) % cusps.length];
      let d1 = cur.deg;
      let d2 = next.deg;
      if (i === cusps.length - 1) d2 += 360;

      const mid = (d1 + d2) / 2;
      const aMid = this.degToRad(mid) - Math.PI / 2;

      const rLabel = rHouseOuter * 0.68;
      const lx = cx + Math.cos(aMid) * rLabel;
      const ly = cy + Math.sin(aMid) * rLabel;

      ctx.fillText(this.toRoman(cur.house), lx, ly);
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }

  private drawPlanetsCircular(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    rPlanet: number,
    planets: BirthChartPlanet[],
    textColor: string
  ) {
    const list = (planets as any[])
      .filter((p) => this.majorBodies.has(String(p.planet)));

    const sorted = [...list].sort(
      (a, b) =>
        Number(a.full_degree ?? 0) -
        Number(b.full_degree ?? 0)
    );
    const placed: { x: number; y: number }[] = [];

    for (const p of sorted) {
      const deg = Number(p.full_degree ?? 0);
      const angle = this.degToRad(deg) - Math.PI / 2;

      let rr = rPlanet;
      let x = cx + Math.cos(angle) * rr;
      let y = cy + Math.sin(angle) * rr;

      for (let tries = 0; tries < 6; tries++) {
        const tooClose = placed.some(
          (q) => Math.hypot(q.x - x, q.y - y) < 18
        );
        if (!tooClose) break;
        rr -= 10;
        x = cx + Math.cos(angle) * rr;
        y = cy + Math.sin(angle) * rr;
      }
      placed.push({ x, y });

      const pg = this.shortPlanet(String(p.planet));
      const dInSign = this.degreeInSign(deg);

      ctx.fillStyle = 'rgba(255,255,255,0.90)';
      ctx.beginPath();
      ctx.arc(x, y, 3.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = textColor;
      ctx.font = '13px system-ui';
      ctx.fillText(pg, x + 6, y - 2);

      ctx.fillStyle = 'rgba(255,255,255,0.68)';
      ctx.font = '11px system-ui';
      ctx.fillText(
        `${dInSign}°${(p as any).retrograde ? '℞' : ''}`,
        x + 6 + 14,
        y - 2
      );
    }
  }

  private drawAspects(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    rAspect: number,
    planets: BirthChartPlanet[],
    aspects: BirthChartAspect[]
  ) {
    const degByPlanet = new Map<string, number>();
    for (const p of planets as any[]) {
      degByPlanet.set(
        String(p.planet),
        Number(p.full_degree ?? 0)
      );
    }

    const toDraw = (aspects || []).filter((a: any) =>
      degByPlanet.has(String(a.planet_1)) &&
      degByPlanet.has(String(a.planet_2))
    );

    for (const a of toDraw as any[]) {
      const d1 = degByPlanet.get(String(a.planet_1))!;
      const d2 = degByPlanet.get(String(a.planet_2))!;
      const ang1 = this.degToRad(d1) - Math.PI / 2;
      const ang2 = this.degToRad(d2) - Math.PI / 2;

      const x1 = cx + Math.cos(ang1) * rAspect;
      const y1 = cy + Math.sin(ang1) * rAspect;
      const x2 = cx + Math.cos(ang2) * rAspect;
      const y2 = cy + Math.sin(ang2) * rAspect;

      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
  }

  private computeHouseFromCusps(
    fullDeg: number,
    houses: BirthChartHouse[]
  ): number {
    const cusps = this.getCusps(houses);
    if (cusps.length !== 12) return 0;

    const d = ((fullDeg % 360) + 360) % 360;

    for (let i = 0; i < 12; i++) {
      const cur = cusps[i];
      const next = cusps[(i + 1) % 12];

      let a = cur.deg;
      let b = next.deg;
      if (i === 11) b += 360;

      const dd = d < a ? d + 360 : d;
      if (dd >= a && dd < b) return cur.house;
    }
    return 0;
  }

  private getCusps(
    houses: BirthChartHouse[]
  ): { house: number; deg: number }[] {
    const cusps: { house: number; deg: number }[] = [];

    const useCusps =
      Array.isArray(houses) &&
      houses.length >= 12 &&
      (houses as any[]).some((h) => (h as any)?.cusp_degree != null);

    if (useCusps) {
      for (const h of houses as any[]) {
        const houseNum = Number(
          (h as any).house ?? (h as any).house_no ?? 0
        );
        const deg = Number((h as any).cusp_degree ?? 0);
        if (houseNum >= 1 && houseNum <= 12) {
          cusps.push({
            house: houseNum,
            deg: ((deg % 360) + 360) % 360,
          });
        }
      }
      cusps.sort((a, b) => a.house - b.house);
      if (cusps.length === 12) return cusps;
    }

    for (let i = 1; i <= 12; i++) {
      cusps.push({ house: i, deg: (i - 1) * 30 });
    }
    return cusps;
  }

  private defaultMeaning(
    planet: string,
    sign: string,
    house: number
  ): string {
    const s = String(sign || '—');
    const h = house ? `${this.toOrdinal(house)} house` : 'your chart';
    switch (planet) {
      case 'Sun':
        return `Your identity shines through ${s} qualities—learning, expression, and purpose come alive in the ${h}.`;
      case 'Moon':
        return `Emotionally, you process life through ${s} energy. In the ${h}, your needs are shaped by daily rhythms and what feels safe.`;
      case 'Ascendant':
        return `You come across as ${s}-like—this is your “first impression” signature and how you naturally navigate new situations.`;
      case 'Mercury':
        return `Your mind and communication style is colored by ${s}. In the ${h}, you learn fast and refine how you share ideas.`;
      case 'Venus':
        return `Your values and relationship style express through ${s}. In the ${h}, you’re drawn to what feels stable, meaningful, and real.`;
      case 'Mars':
        return `Your drive moves like ${s}: you act when inspired. In the ${h}, motivation grows through creativity, goals, and confident steps.`;
      case 'Jupiter':
        return `Growth expands through ${s}. In the ${h}, you gain luck by staying curious and saying yes to bigger horizons.`;
      case 'Saturn':
        return `Saturn in ${s} teaches mastery through patience. In the ${h}, long-term effort becomes your superpower.`;
      case 'Uranus':
        return `Uranus in ${s} brings originality. In the ${h}, you’re meant to do things differently and innovate confidently.`;
      case 'Neptune':
        return `Neptune in ${s} heightens intuition. In the ${h}, imagination and sensitivity become guidance when grounded.`;
      case 'Pluto':
        return `Pluto in ${s} signals deep transformation. In the ${h}, your growth comes from releasing what’s outdated and stepping into power.`;
      case 'True Node':
      case 'Mean Node':
        return `The Node in ${s} points to your growth-edge. In the ${h}, you develop through new experiences that stretch comfort zones.`;
      case 'Chiron':
        return `Chiron in ${s} highlights healing. In the ${h}, your wisdom grows from turning pain into purpose and support for others.`;
      default:
        return `${planet} in ${s} influences the ${h} theme in your life.`;
    }
  }

  private aspectMeaning(
    typeLower: string,
    p1: string,
    p2: string
  ): string {
    if (typeLower.includes('square')) {
      return `A productive friction between ${p1} and ${p2}. This pushes growth—your best results come from channeling tension into skill.`;
    }
    if (typeLower.includes('opposition')) {
      return `A polarity between ${p1} and ${p2}. Balance is the key—integrate two needs instead of choosing only one side.`;
    }
    if (typeLower.includes('trine')) {
      return `Natural flow between ${p1} and ${p2}. Your gifts come easily here—use structure so this strength becomes consistent.`;
    }
    if (typeLower.includes('sextile')) {
      return `Supportive opportunities between ${p1} and ${p2}. You grow fast when you take initiative and practice.`;
    }
    if (typeLower.includes('conjunction')) {
      return `${p1} and ${p2} are fused—strong focus and intensity. This becomes powerful when directed with intention.`;
    }
    return `A meaningful relationship between ${p1} and ${p2}.`;
  }

  private circle(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number
  ) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  private degToRad(deg: number) {
    return (deg * Math.PI) / 180;
  }

  private degreeInSign(fullDeg: number): number {
    const d = ((fullDeg % 360) + 360) % 360;
    return Math.round(d % 30);
  }

  private shortPlanet(p: string): string {
    const map: Record<string, string> = {
      Sun: '☉',
      Moon: '☽',
      Mercury: '☿',
      Venus: '♀',
      Mars: '♂',
      Jupiter: '♃',
      Saturn: '♄',
      Uranus: '♅',
      Neptune: '♆',
      Pluto: '♇',
      Ascendant: 'ASC',
      Descendant: 'DSC',
      MC: 'MC',
      IC: 'IC',
      'True Node': '☊',
      'Mean Node': '☊',
      Chiron: '⚷',
    };
    return map[p] || p.slice(0, 3).toUpperCase();
  }

  private signGlyph(sign: string): string {
    const z = this.zodiac.find(
      (x) => x.name.toLowerCase() === String(sign || '').toLowerCase()
    );
    return z?.glyph || '✦';
  }

  private toRoman(n: number): string {
    const romans = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
    return romans[n] || String(n);
  }

  private toOrdinal(n: number): string {
    const s = ['th', 'st', 'nd', 'rd'];
    const v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  }

  private formatDmsFromFullDegree(full: number): string {
    if (!Number.isFinite(full)) return '—';
    const d = ((full % 360) + 360) % 360;
    const deg = Math.floor(d);
    const minFloat = (d - deg) * 60;
    const min = Math.floor(minFloat);
    const sec = Math.floor((minFloat - min) * 60);
    const pad2 = (x: number) => String(x).padStart(2, '0');
    return `${pad2(deg)}°${pad2(min)}'${pad2(sec)}"`;
  }

  private round2(x: number): string {
    return (Math.round(x * 100) / 100).toString();
  }

  private titleCaseAspect(norm: string): string {
    if (norm.includes('square')) return 'Square';
    if (norm.includes('trine')) return 'Trine';
    if (norm.includes('sextile')) return 'Sextile';
    if (norm.includes('opposition')) return 'Opposition';
    if (norm.includes('conjunction')) return 'Conjunction';
    return 'Aspect';
  }

  private topKey(obj: Record<string, number>): string | null {
    let best: string | null = null;
    let bestV = -1;
    for (const k of Object.keys(obj)) {
      if (obj[k] > bestV) {
        bestV = obj[k];
        best = k;
      }
    }
    return best;
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    fill: string,
    stroke: string
  ) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();

    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}
