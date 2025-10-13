// src/app/eclipse-widget/eclipse-widget.component.ts
import { Component, Input, OnInit, OnChanges, SimpleChanges, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient, HttpClientModule } from '@angular/common/http';
import { IonicModule } from '@ionic/angular';
import * as Astronomy from 'astronomy-engine';

export type Coords = { lat: number; lon: number; elev?: number };

type SolarKind = 'partial' | 'annular' | 'total';
type LunarKind = 'penumbral' | 'partial' | 'total';

type SolarSummary = {
  kind: SolarKind;
  obscuration: number;         // 0..1 at this location
  peak?: Date;
  partialBegin?: Date; partialEnd?: Date;
  totalBegin?: Date;   totalEnd?: Date;   // central phase when applicable
};

type LunarSummary = {
  kind: LunarKind;
  peak?: Date;
  penumbralBegin?: Date; penumbralEnd?: Date;
  partialBegin?: Date;   partialEnd?: Date;
  totalBegin?: Date;     totalEnd?: Date;
};

type EclipseImpact = {
  signs: {
    [signLower: string]: {
      solar?: Partial<Record<SolarKind, string>>;
      lunar?: Partial<Record<LunarKind, string>>;
    };
  };
};

@Component({
  selector: 'eclipse-widget',
  standalone: true,
  imports: [CommonModule, HttpClientModule, IonicModule],
  template: `
    <ion-card class="horoscope-card planet-strength">
  <ion-card-header>
    <ion-card-title>Eclipses</ion-card-title>
    <ion-card-subtitle>Next Solar & Lunar Eclipses (local)</ion-card-subtitle>
  </ion-card-header> 

  <div class="smw-card">
   
    <!-- Two compact tiles (Solar + Lunar) -->
    <div class="row two">
      <!-- ===== SOLAR TILE ===== -->
      <button class="tile solar" (click)="openModal('solar')" type="button" aria-label="Solar eclipse details">
        <div class="tile-title">
          <span>Solar Eclipse</span>
          <span class="pill"
            [class.total]="solar()?.kind==='total'"
            [class.annular]="solar()?.kind==='annular'"
            [class.partial]="solar()?.kind==='partial'">
            {{ solarKindLabel }}
          </span>
        </div>

        <!-- mini image (fallback to vector if image fails or useImages=false) -->
        <ng-container *ngIf="useImages && miniSolarOk(); else solarMiniFallback">
          <img class="mini-img" [src]="solarImgMini" alt="Solar eclipse" (error)="miniSolarOk.set(false)"/>
        </ng-container>
        <ng-template #solarMiniFallback>
          <svg class="mini-illu" viewBox="0 0 240 120" preserveAspectRatio="xMidYMid meet">
            <defs>
              <radialGradient id="sunMini" cx="50%" cy="50%" r="65%">
                <stop offset="0%" stop-color="#fff7cc"/>
                <stop offset="55%" stop-color="#ffe37a"/>
                <stop offset="100%" stop-color="#ffcc66"/>
              </radialGradient>
            </defs>
            <circle cx="118" cy="60" r="34" fill="url(#sunMini)"></circle>
            <circle [attr.cx]="118 + solarMoonOffsetScaled" cy="60" r="30" fill="#0a1328" opacity="0.96"></circle>
          </svg>
        </ng-template>

        <div class="tile-line">
          <div class="key">Max</div>
          <div class="val">{{ maxObscuration }}%</div>
        </div>
        <div class="tile-line" *ngIf="solar()?.peak as p">
          <div class="key">Peak</div>
          <div class="val">{{ dateWithWeekday(p) }} • {{ timeShort(p) }}</div>
        </div>
      </button>

      <!-- ===== LUNAR TILE ===== -->
      <button class="tile lunar" (click)="openModal('lunar')" type="button" aria-label="Lunar eclipse details">
        <div class="tile-title">
          <span>Lunar Eclipse</span>
          <span class="pill"
            [class.total]="lunar()?.kind==='total'"
            [class.partial]="lunar()?.kind==='partial'"
            [class.penumbral]="lunar()?.kind==='penumbral'">
            {{ lunarKindLabel }}
          </span>
        </div>

        <!-- mini image (fallback to vector if image fails or useImages=false) -->
        <ng-container *ngIf="useImages && miniLunarOk(); else lunarMiniFallback">
          <img class="mini-img" [src]="lunarImgMini" alt="Lunar eclipse" (error)="miniLunarOk.set(false)"/>
        </ng-container>
        <ng-template #lunarMiniFallback>
          <svg class="mini-illu" viewBox="0 0 240 120" preserveAspectRatio="xMidYMid meet">
            <rect width="240" height="120" rx="10" fill="rgba(10,18,40,.35)"></rect>
            <circle cx="120" cy="60" r="34" fill="#ffffff" stroke="#e7eeff" stroke-width="1"></circle>
            <circle [attr.cx]="120 + lunarShadowOffsetScaled" cy="60" r="40" fill="#0a1328" opacity="0.95"></circle>
          </svg>
        </ng-template>

        <div class="tile-line" *ngIf="lunar()?.peak as p">
          <div class="key">Peak</div>
          <div class="val">{{ dateWithWeekday(p) }} • {{ timeShort(p) }}</div>
        </div>
        <div class="tile-line">
          <div class="key">Kind</div>
          <div class="val">{{ lunarKindLabel }}</div>
        </div>
      </button>
    </div>
  </div>
    </ion-card>
  <!-- ===== FULL-SCREEN MODAL ===== -->
  <ion-modal
    [isOpen]="showModal()"
    (willDismiss)="onModalWillDismiss()"
    backdropDismiss="true"
    cssClass="planet-modal"
  >
    <ng-template>
      <ion-content class="planet-modal-content" [fullscreen]="true">
        <div class="planet-sheet">
          <div class="modal-header">
            <h3 *ngIf="activeView()==='solar'">Solar Eclipse</h3>
            <h3 *ngIf="activeView()==='lunar'">Lunar Eclipse</h3>
            <button class="modal-close" (click)="closeModal()" type="button" aria-label="Close">&times;</button>
          </div>

          <!-- ==== Solar body ==== -->
          <ng-container *ngIf="activeView()==='solar'">
            <ng-container *ngIf="useImages && heroSolarOk(); else solarHeroFallback">
              <img class="hero-img" [src]="solarImgHero" alt="Solar eclipse" (error)="heroSolarOk.set(false)"/>
            </ng-container>
            <ng-template #solarHeroFallback>
              <svg viewBox="0 0 420 220" class="hero-svg" preserveAspectRatio="xMidYMid meet">
                <defs>
                  <radialGradient id="sunGlow" cx="50%" cy="50%" r="60%">
                    <stop offset="0%" stop-color="#fff7cc"/>
                    <stop offset="55%" stop-color="#ffe37a"/>
                    <stop offset="100%" stop-color="rgba(255,255,255,0)"/>
                  </radialGradient>
                </defs>
                <rect width="420" height="220" fill="rgba(255,255,255,.04)"></rect>
                <circle cx="210" cy="110" r="62" fill="#ffd55a"></circle>
                <circle cx="210" cy="110" r="110" fill="url(#sunGlow)"></circle>
                <circle [attr.cx]="210 + (solarMoonOffsetScaled*1.2)" cy="110" r="50" fill="#0a1328" opacity="0.98"></circle>
              </svg>
            </ng-template>

            <div class="modal-sub" *ngIf="solar()?.peak as p">
              {{ dateWithWeekday(p) }} • {{ timeShort(p) }} — Max {{ maxObscuration }}%
            </div>

            <ul class="kv">
              <li><span>Phase</span><b>{{ solarPhaseLabel }}</b></li>
              <li><span>Peak</span><b>{{ timeShort(solar()?.peak) }}</b></li>
              <li><span>{{ solarPhaseLabel }} start</span><b>{{ timeShort(solar()?.totalBegin || solar()?.partialBegin) }}</b></li>
              <li><span>{{ solarPhaseLabel }} end</span><b>{{ timeShort(solar()?.totalEnd || solar()?.partialEnd) }}</b></li>
              <li *ngIf="solarPartialDurStr!=='—'"><span>Partial duration</span><b>{{ solarPartialDurStr }}</b></li>
              <li *ngIf="solarCentralDurStr!=='—'"><span>{{ solarCentralLabel }} duration</span><b>{{ solarCentralDurStr }}</b></li>
              <li><span>Visibility</span><b>{{ solarVisibilityLine }}</b></li>
            </ul>

            <div class="impact">
              <div class="impact-title">🌟 Impact for {{ sign }}</div>
              <div class="impact-text">{{ solarImpact }}</div>
            </div>
          </ng-container>

          <!-- ==== Lunar body ==== -->
          <ng-container *ngIf="activeView()==='lunar'">
            <ng-container *ngIf="useImages && heroLunarOk(); else lunarHeroFallback">
              <img class="hero-img" [src]="lunarImgHero" alt="Lunar eclipse" (error)="heroLunarOk.set(false)"/>
            </ng-container>
            <ng-template #lunarHeroFallback>
              <svg viewBox="0 0 420 220" class="hero-svg" preserveAspectRatio="xMidYMid meet">
                <rect width="420" height="220" fill="#0a1228"></rect>
                <g fill="#a5b4fc" opacity="0.9">
                  <circle *ngFor="let s of stars" [attr.cx]="s.x" [attr.cy]="s.y" [attr.r]="s.r"></circle>
                </g>
                <circle cx="210" cy="110" r="90" fill="#ffffff" stroke="#dfe8ff" stroke-width="1"></circle>
                <circle [attr.cx]="210 + (lunarShadowOffsetScaled*1.4)" cy="110" r="108" fill="#0a1328" opacity="0.96"></circle>
              </svg>
            </ng-template>

            <div class="modal-sub" *ngIf="lunar()?.peak as p">
              {{ dateWithWeekday(p) }} • {{ timeShort(p) }} — {{ lunarKindLabel }}
            </div>

            <ul class="kv">
              <li><span>{{ lunarPhaseStartLabel }}</span><b>{{ timeShort(lunar()?.totalBegin || lunar()?.partialBegin || lunar()?.penumbralBegin) }}</b></li>
              <li><span>{{ lunarPhaseEndLabel }}</span><b>{{ timeShort(lunar()?.totalEnd || lunar()?.partialEnd || lunar()?.penumbralEnd) }}</b></li>
              <li *ngIf="lunarTotalDurStr!=='—'"><span>Totality duration</span><b>{{ lunarTotalDurStr }}</b></li>
              <li *ngIf="lunarPartialDurStr!=='—'"><span>Partial duration</span><b>{{ lunarPartialDurStr }}</b></li>
              <li *ngIf="lunarPenumbralDurStr!=='—'"><span>Penumbral duration</span><b>{{ lunarPenumbralDurStr }}</b></li>
              <li><span>Visibility</span><b>{{ lunarVisibilityLine }}</b></li>
            </ul>

            <div class="impact" *ngIf="lunarImpact">
              <div class="impact-title">🌙 Impact for {{ sign }}</div>
              <div class="impact-text">{{ lunarImpact }}</div>
            </div>
          </ng-container>
        </div>
      </ion-content>
    </ng-template>
  </ion-modal>
  `,
  styles: [`
    /* Head – match Sun/Moon widget */
    .smw-card{padding:8px 0 0;background:transparent;color:#eaf2ff;margin:6px}
    .smw-head h3{margin:2px 0 8px;font-weight:800;letter-spacing:.2px;font-size:26px}
    .smw-head h5{margin:0 0 2px;font-weight:600;letter-spacing:.1px;font-size:15px;color:#aebfe6;opacity:.9}

    /* Two compact columns */
    .row.two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}

    /* Tiles (compact) */
    .tile{border:0;border-radius:16px;padding:12px;
          background:linear-gradient(180deg, rgba(23,33,64,.65), rgba(12,18,38,.55));
          box-shadow:0 6px 22px rgba(0,0,0,.25);color:#eaf2ff;text-align:left;cursor:pointer}
    .tile:focus-visible{outline:2px solid #93c5fd;outline-offset:2px}

    .tile-title{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;font-weight:800}
    .pill{font-size:11px;padding:3px 9px;border-radius:999px;border:1px solid rgba(207,224,255,.35);background:#3b496b}
    .pill.total{background:#c1121f;border-color:#c1121f}
    .pill.annular{background:#e07a00;border-color:#e07a00}
    .pill.partial{background:#6b7280;border-color:#6b7280}
    .pill.penumbral{background:#475569;border-color:#475569}

    /* Mini images */
    .mini-img{width:100%;height:86px;border-radius:12px;object-fit:cover;display:block}
    .mini-illu{width:100%;height:86px;border-radius:12px;display:block;overflow:hidden;background:rgba(10,18,40,.22)}

    .tile-line{display:flex;justify-content:space-between;margin-top:6px;font-size:13px}
    .tile-line .key{color:#cfdcff}
    .tile-line .val{font-weight:800}

    /* IonModal skin */
    ion-modal.planet-modal::part(backdrop){
      background: linear-gradient(135deg, rgba(0,0,0,.92), rgba(10,12,20,.96));
      backdrop-filter: blur(10px);
    }
    ion-modal.planet-modal::part(content){
      --width: 100vw; --height: 100vh; --border-radius: 0; --box-shadow: none;
      background: transparent; padding: 0;
    }
    .planet-modal-content{ --background: transparent; }

    .planet-sheet{
      margin: 12px auto;
      width: min(980px, calc(100% - 24px));
      background: linear-gradient(135deg, rgba(10,12,20,.95), rgba(26,27,46,.95));
      border-radius: 20px;
      border: 1px solid rgba(255,255,255,0.1);
      box-shadow: 0 20px 60px rgba(0,0,0,.5);
      color: #e6f7f4;
      overflow: hidden;
    }
    .modal-header{display:flex;align-items:center;justify-content:space-between;
      padding:20px 24px;border-bottom:1px solid rgba(255,255,255,0.1)}
    .modal-close{pointer-events:auto;background:none;border:0;color:#e6f7f4;font-size:24px;
      line-height:1;cursor:pointer;padding:6px;border-radius:50%;
      transition:background .2s ease, transform .2s ease}
    .modal-close:hover{background:rgba(255,255,255,.08);transform:rotate(90deg)}
    .modal-sub{font-size:13px;color:#c7d2fe;margin:10px 24px 8px}

    .hero-img{width:100%;height:220px;object-fit:cover;display:block}
    .hero-svg{width:100%;height:220px;display:block}

    .kv{list-style:none;margin:8px 24px 22px;padding:0;display:grid;grid-template-columns:1fr auto;row-gap:10px}
    .kv li{display:contents}
    .kv span{opacity:.9}
    .kv b{font-weight:800}

    .impact{margin:0 24px 24px}
    .impact-title{font-weight:800;margin-bottom:6px}
    .impact-text{opacity:.96;line-height:1.45}
  `]
})
export class EclipseWidgetComponent implements OnInit, OnChanges {
  /* == Inputs == */
  @Input() date = new Date();
  @Input() coords: Coords = { lat: 3.139, lon: 101.6869 };

  // show/hide PNGs (fallback to vector when false or on error)
  @Input() useImages = true;

  // Sign & optional impact copy
  @Input() sign = 'Aries';
  @Input() impactUrl = 'assets/eclipse_impact.json';

  // Image sets (override these paths if you like)
  @Input() solarImages: Record<SolarKind, string> = {
    total:   'assets/eclipse/solar_total.png',
    annular: 'assets/eclipse/solar_annular.png',
    partial: 'assets/eclipse/solar_partial.png'
  };
  @Input() lunarImages: Record<LunarKind, string> = {
    total:     'assets/eclipse/lunar_total.png',
    partial:   'assets/eclipse/lunar_partial.png',
    penumbral: 'assets/eclipse/lunar_penumbral.png'
  };
  @Input() solarHeroImages: Record<SolarKind, string> = {
    total:   'assets/eclipse/hero/solar_total.png',
    annular: 'assets/eclipse/hero/solar_annular.png',
    partial: 'assets/eclipse/hero/solar_partial.png'
  };
  @Input() lunarHeroImages: Record<LunarKind, string> = {
    total:     'assets/eclipse/hero/lunar_total.png',
    partial:   'assets/eclipse/hero/lunar_partial.png',
    penumbral: 'assets/eclipse/hero/lunar_penumbral.png'
  };

  /** Disc motion scaling for vector fallbacks */
  @Input() scale = 1.0;

  /* == State == */
  solar = signal<SolarSummary | null>(null);
  lunar = signal<LunarSummary | null>(null);

  // Modal
  showModal = signal(false);
  activeView = signal<'solar' | 'lunar'>('solar');
  openModal(v: 'solar' | 'lunar'){ this.activeView.set(v); this.showModal.set(true); }
  closeModal(){ this.showModal.set(false); }
  onModalWillDismiss(){ this.showModal.set(false); }

  // Impact JSON (optional)
  private impacts: EclipseImpact | null = null;

  /* Image load fallbacks */
  miniSolarOk = signal(true);
  miniLunarOk = signal(true);
  heroSolarOk = signal(true);
  heroLunarOk = signal(true);

  /* Visual helpers (vector fallback) */
  readonly nightFill = '#0B1328';
  stars = Array.from({length: 42}, () => ({
    x: Math.floor(Math.random()*420),
    y: Math.floor(Math.random()*220),
    r: Math.random() < 0.7 ? 1 : 1.8
  }));

  constructor(private http: HttpClient) {}

  ngOnInit(): void {
    // Load optional impact copy
    this.http.get<EclipseImpact>(this.impactUrl).subscribe({
      next: data => this.impacts = data,
      error: () => this.impacts = { signs: {} }
    });
    this.recompute();
  }
  ngOnChanges(_: SimpleChanges): void { this.recompute(); }

  private recompute() { this.computeNextSolar(); this.computeNextLunar(); }

  /* == Current image pickers == */
  get solarImgMini(): string {
    const kind = (this.solar()?.kind ?? 'partial') as SolarKind;
    return this.solarImages[kind];
  }
  get solarImgHero(): string {
    const kind = (this.solar()?.kind ?? 'partial') as SolarKind;
    return this.solarHeroImages[kind];
  }
  get lunarImgMini(): string {
    const kind = (this.lunar()?.kind ?? 'partial') as LunarKind;
    return this.lunarImages[kind];
  }
  get lunarImgHero(): string {
    const kind = (this.lunar()?.kind ?? 'partial') as LunarKind;
    return this.lunarHeroImages[kind];
  }

  /* == Formatting == */
  dateWithWeekday(d?: Date){ return d ? d.toLocaleDateString(undefined,{ weekday:'short', day:'2-digit', month:'short' }) : '—'; }
  timeShort(d?: Date){ return d ? d.toLocaleTimeString(undefined,{ hour:'2-digit', minute:'2-digit', hour12:false }) : '—'; }

  /* == Labels == */
  get solarKindLabel() { const k = this.solar()?.kind; return k ? k[0].toUpperCase()+k.slice(1) : '—'; }
  get lunarKindLabel() { const k = this.lunar()?.kind; return k ? k[0].toUpperCase()+k.slice(1) : '—'; }

  get solarPhaseLabel() {
    const k = this.solar()?.kind;
    return k === 'total' ? 'Totality' : (k === 'annular' ? 'Annularity' : 'Partial');
  }
  get solarCentralLabel() {
    const k = this.solar()?.kind;
    // ✅ fixed missing ')'
    return k === 'total' ? 'Totality' : (k === 'annular' ? 'Annularity' : 'Central');
  }

  get lunarPhaseStartLabel() {
    const k = this.lunar()?.kind;
    return k === 'total' ? 'Totality start' : (k === 'partial' ? 'Partial start' : 'Penumbral start');
  }
  get lunarPhaseEndLabel() {
    const k = this.lunar()?.kind;
    return k === 'total' ? 'Totality end' : (k === 'partial' ? 'Partial end' : 'Penumbral end');
  }
  get maxObscuration() { return Math.round((this.solar()?.obscuration ?? 0) * 100); }

  /* == Geometry for vector fallbacks in tiles == */
  readonly SCX = 118; readonly SCY = 60;
  readonly LCX = 120; readonly LCY = 60;
  get solarMoonOffset(): number {
    const ob = this.solar()?.obscuration ?? 0;  // 0..1
    return ob * 28 - 6;
  }
  get lunarShadowOffset(): number {
    const k = this.lunar()?.kind;
    if (k === 'total')   return 0;
    if (k === 'partial') return 16;
    return 30; // penumbral
  }
  get solarMoonOffsetScaled()  { return this.solarMoonOffset * this.scale; }
  get lunarShadowOffsetScaled(){ return this.lunarShadowOffset * this.scale; }

  /* == Durations == */
  private minutes(a?: Date, b?: Date): number | undefined {
    if (!a || !b) return undefined;
    return Math.max(0, Math.round((b.getTime() - a.getTime())/60000));
  }
  private fmtDur(m?: number): string {
    if (m == null) return '—';
    const h = Math.floor(m/60), mm = m % 60;
    return h ? `${h}h ${mm}m` : `${mm}m`;
  }
  get solarPartialDurStr(): string {
    const s = this.solar(); return this.fmtDur(this.minutes(s?.partialBegin, s?.partialEnd));
  }
  get solarCentralDurStr(): string {
    const s = this.solar(); return this.fmtDur(this.minutes(s?.totalBegin, s?.totalEnd));
  }
  get lunarPenumbralDurStr(): string {
    const l = this.lunar(); return this.fmtDur(this.minutes(l?.penumbralBegin, l?.penumbralEnd));
  }
  get lunarPartialDurStr(): string {
    const l = this.lunar(); return this.fmtDur(this.minutes(l?.partialBegin, l?.partialEnd));
  }
  get lunarTotalDurStr(): string {
    const l = this.lunar(); return this.fmtDur(this.minutes(l?.totalBegin, l?.totalEnd));
  }

  /* == Visibility summary == */
  private continentFor(lat: number, lon: number): string {
    if (lat < -50) return 'Antarctica';
    if (lon >= -170 && lon <= -30) return 'Americas';
    if (lon > -30 && lon < 60)     return 'Europe/Africa';
    if (lon >= 60 && lon <= 180)   return 'Asia/Oceania';
    return 'Pacific';
  }
  get solarVisibilityLine(): string {
    const s = this.solar();
    const localCont = this.continentFor(this.coords.lat, this.coords.lon);
    if (!s?.peak) return 'Visibility: —';
    if ((s.obscuration ?? 0) > 0.001) {
      return `Visible locally (${localCont}) • Max ${Math.round((s.obscuration ?? 0)*100)}%`;
    }
    return `Not visible at your location • Global path varies by region`;
  }
  get lunarVisibilityLine(): string {
    const l = this.lunar();
    const localCont = this.continentFor(this.coords.lat, this.coords.lon);
    if (!l?.peak) return 'Visibility: —';
    const kind = l.kind === 'penumbral' ? 'Penumbral' : (l.kind === 'partial' ? 'Partial' : 'Total');
    return `${kind} lunar eclipse • Visible across night side (you’re in ${localCont})`;
  }

  /* == Impact text == */
  get solarImpact(): string {
    const k = (this.solar()?.kind ?? 'partial').toString().toLowerCase() as SolarKind;
    const signKey = (this.sign || '').toLowerCase();
    const bySign = this.impacts?.signs?.[signKey];
    return bySign?.solar?.[k] ||
      'General note: energy shifts can heighten awareness and invite gentle course-corrections.';
  }
  get lunarImpact(): string {
    const k = (this.lunar()?.kind ?? 'partial').toString().toLowerCase() as LunarKind;
    const signKey = (this.sign || '').toLowerCase();
    const bySign = this.impacts?.signs?.[signKey];
    return bySign?.lunar?.[k] || '';
  }

  /* == Astronomy lookups == */
  private toDate(x: any): Date | undefined {
    if (!x) return undefined;
    if (x instanceof Date) return x;
    if (x.date instanceof Date) return x.date;
    if (x.time && x.time.date instanceof Date) return x.time.date;
    if (x.date) return new Date(x.date);
    if (x.time && x.time.date) return new Date(x.time.date);
    return undefined;
  }
  private addDays(d: Date, n: number): Date { return new Date(d.getTime() + n*86400000); }

  private computeNextSolar() {
    const obs = new Astronomy.Observer(this.coords.lat, this.coords.lon, this.coords.elev ?? 0);
    let start = Astronomy.MakeTime(this.date);
    const now = new Date();

    for (let i = 0; i < 8; i++) {
      const info = Astronomy.SearchLocalSolarEclipse(start, obs);
      const peak = this.toDate(info?.peak);
      if (peak && peak.getTime() > now.getTime() + 60_000) {
        this.solar.set({
          kind: info.kind as SolarKind,
          obscuration: info.obscuration ?? 0,
          peak,
          partialBegin: this.toDate(info.partial_begin),
          partialEnd:   this.toDate(info.partial_end),
          totalBegin:   this.toDate(info.total_begin),
          totalEnd:     this.toDate(info.total_end),
        });
        return;
      }
      const adv = peak ?? new Date(this.date.getTime() + 86400000);
      start = Astronomy.MakeTime(this.addDays(adv, 1));
    }
  }

  private computeNextLunar() {
    let start = Astronomy.MakeTime(this.date);
    const now = new Date();

    for (let i = 0; i < 8; i++) {
      const info = Astronomy.SearchLunarEclipse(start);
      const peak = this.toDate(info?.peak);
      if (peak && peak.getTime() > now.getTime() + 60_000) {
        const add = (m: number) => new Date(peak.getTime() + m*60000);
        const penBeg = info.sd_penum   > 0 ? add(-info.sd_penum)   : undefined;
        const penEnd = info.sd_penum   > 0 ? add( info.sd_penum)   : undefined;
        const parBeg = info.sd_partial > 0 ? add(-info.sd_partial) : undefined;
        const parEnd = info.sd_partial > 0 ? add( info.sd_partial) : undefined;
        const totBeg = info.sd_total   > 0 ? add(-info.sd_total)   : undefined;
        const totEnd = info.sd_total   > 0 ? add( info.sd_total)   : undefined;

        this.lunar.set({
          kind: info.kind as LunarKind,
          peak,
          penumbralBegin: penBeg, penumbralEnd: penEnd,
          partialBegin:   parBeg, partialEnd:   parEnd,
          totalBegin:     totBeg, totalEnd:     totEnd,
        });
        return;
      }
      const adv = peak ?? new Date(this.date.getTime() + 86400000);
      start = Astronomy.MakeTime(this.addDays(adv, 1));
    }
  }
}
