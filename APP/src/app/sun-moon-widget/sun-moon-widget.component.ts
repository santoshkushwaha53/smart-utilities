// src/app/components/sun-moon-widget/sun-moon-widget.component.ts
import { Component, Input, computed, effect, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import SunCalc from 'suncalc';

export type Coords = { lat: number; lon: number };

@Component({
  selector: 'sun-moon-widget',
  standalone: true,
  imports: [CommonModule, IonicModule],
  template: `
     <ion-card class="horoscope-card smw-card cosmic-scope">
  <ion-card-header>
    <ion-card-title>Sun & Moon</ion-card-title>
    <ion-card-subtitle>Rise/Set • Sun Position • Moon Phase & Light</ion-card-subtitle>
  </ion-card-header> 

 
    <div class="row two">
      <!-- SUN CARD -->
      <button class="cosmic-card" (click)="openModal('sun')" type="button" aria-label="Sun details">
        <div class="card-icon cosmic-sun">
          <svg [attr.viewBox]="'0 0 ' + VW + ' 60'" class="sun-svg" preserveAspectRatio="xMidYMid slice">
            <line [attr.x1]="AX0" y1="52" [attr.x2]="AX1" y2="52" class="horizon"/>
            <path [attr.d]="sunLineD" class="sun-line"></path>
            <circle [attr.cx]="sunLineX" [attr.cy]="sunLineY" r="7.5" class="sun-dot"/>
          </svg>
        </div>

        <div class="card-text-overlay">
          <h3 class="card-title">Sun</h3>
          <p class="card-subtitle">Sunset <b>{{ ssStr12 }}</b> • Sunrise <b>{{ srStr12 }}</b></p>
        </div>
      </button>

      <!-- MOON CARD -->
      <button class="cosmic-card" (click)="openModal('moon')" type="button" aria-label="Moon details">
        <div class="card-icon cosmic-moon">
          <svg [attr.viewBox]="'0 0 ' + (MOON_R*2+12) + ' ' + (MOON_R*2+12)"
               class="moon-svg" preserveAspectRatio="xMidYMid meet">
            <g [attr.transform]="'translate(' + (MOON_R+6) + ' ' + (MOON_R+6) + ')'">
              <defs><clipPath [attr.id]="clipId"><circle cx="0" cy="0" [attr.r]="MOON_R"/></clipPath></defs>
              <circle cx="0" cy="0" [attr.r]="MOON_R + 6" fill="rgba(0,0,0,0.2)"/>
              <circle cx="0" cy="0" [attr.r]="MOON_R" class="moon-dark"/>
              <g [attr.clip-path]="'url(#' + clipId + ')'">
                <rect x="0" [attr.y]="-MOON_R" [attr.width]="MOON_R" [attr.height]="2*MOON_R" class="moon-lit"/>
                <ellipse [attr.cx]="phaseCxLocal" cy="0" [attr.rx]="phaseRx" [attr.ry]="MOON_R" class="moon-mask"/>
              </g>
            </g>
          </svg>
        </div>

        <div class="card-text-overlay">
          <h3 class="card-title">Moon</h3>
          <p class="card-subtitle">
            {{ phaseTitle }} • {{ (moonFraction()*100) | number:'1.0-0' }}% lit
          </p>
        </div>
      </button>
   
  </div></ion-card>

  <!-- FULL-SCREEN MODAL (Cosmic skin) -->
  <ion-modal
    [isOpen]="showModal()"
    (willDismiss)="onModalWillDismiss()"
    backdropDismiss="true"
    cssClass="planet-modal cosmic-modal"
  >
    <ng-template>
      <ion-content class="planet-modal-content" [fullscreen]="true">
        <div class="detail-content">
          <div class="detail-header">
            <div class="pagination-dots">
              <div class="dot" [class.active]="activeView()==='sun'" (click)="activeView.set('sun')"></div>
              <div class="dot" [class.active]="activeView()==='moon'" (click)="activeView.set('moon')"></div>
            </div>
            <button class="close-btn" (click)="closeModal()" type="button" aria-label="Close">×</button>
          </div>

          <!-- PANELS -->
          <div class="detail-panel" [class.active]="activeView()==='sun'">
            <div class="panel-top">
              <div class="detail-hero-icon">☀️</div>
              <h2 class="detail-title">Sun</h2>
              <p class="ai-insight">
                Today’s daylight arc and times for your location.
              </p>

              <svg [attr.viewBox]="'0 0 ' + VW + ' 140'" class="modal-sun" preserveAspectRatio="xMidYMid slice">
                <rect x="0" y="0" [attr.width]="VW" height="140" class="modal-bg"></rect>
                <line [attr.x1]="AX0" y1="100" [attr.x2]="AX1" y2="100" class="horizon"/>
                <path [attr.d]="sunLineDModal" class="sun-line thick"></path>
                <circle [attr.cx]="sunLineX" [attr.cy]="sunLineYModal" r="11" class="sun-dot"/>
              </svg>

              <ul class="kv">
                <li><span>First Light</span><b>{{ firstLight12 }}</b></li>
                <li><span>Sunrise</span><b>{{ srStr12 }}</b></li>
                <li><span>Sunset</span><b>{{ ssStr12 }}</b></li>
                <li><span>Last Light</span><b>{{ lastLight12 }}</b></li>
                <li><span>Total Daylight</span><b>{{ totalDaylightStr }}</b></li>
                <li><span>Daylight Remaining</span><b>{{ daylightRemainingStr }}</b></li>
              </ul>
              <p class="cosmic-footer">🌟 Powered by Cosmic AI</p>
            </div>
          </div>

          <div class="detail-panel" [class.active]="activeView()==='moon'">
            <div class="panel-top">
              <div class="detail-hero-icon">🌙</div>
              <h2 class="detail-title">{{ phaseTitle }}</h2>
              <p class="ai-insight">
                Illumination, rise/set and days to the next full moon.
              </p>

              <ul class="kv">
                <li><span>Illumination</span><b>{{ (moonFraction()*100) | number:'1.0-0' }}%</b></li>
                <li><span>Moonset</span><b>{{ msStr12 }}</b></li>
                <li><span>Moonrise</span><b>{{ mrStr12 }}</b></li>
                <li><span>Next Full Moon</span><b>{{ daysToFull() }} DAYS</b></li>
                <li><span>Distance</span><b>{{ moonDistanceKm | number:'1.0-0' }} KM</b></li>
              </ul>
              <p class="cosmic-footer">🌟 Powered by Cosmic AI</p>
            </div>
          </div>
        </div>
      </ion-content>
    </ng-template>
  </ion-modal>
  `,
  styles: [`
    /* ---------- Cosmic background scope (keeps your page clean) ---------- */
    .cosmic-scope {
      position: relative;
      background: radial-gradient(ellipse at center, #1a1a3a 0%, #0f0f2a 40%, #0a0a1a 75%, #000014 100%);
      border-radius: 24px;
      padding: 18px 14px 16px;
      border: 1px solid rgba(255,255,255,0.06);
      box-shadow: 0 10px 40px rgba(0,0,0,0.4);
      overflow: hidden;
    }

    .smw-head h3{margin:0 0 8px;font-weight:800;letter-spacing:.2px;font-size:24px;
      background: linear-gradient(135deg,#14B8A6,#22D3EE,#A855F7);
      -webkit-background-clip: text; -webkit-text-fill-color: transparent;}
    .smw-head h5{margin:0 0 6px;font-weight:600;letter-spacing:.1px;font-size:13px;color:#c9d6ff;opacity:.85}

    .row.two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}

    /* ---------- Cosmic Card (matches wellbeing-card look) ---------- */
    .cosmic-card{
      position: relative;
      overflow: hidden;
      width: 100%;
      height: 200px;
      border-radius: 22px;
      border: 1px solid rgba(255,255,255,0.12);
      background: rgba(255,255,255,0.07);
      backdrop-filter: blur(24px);
      box-shadow:
        0 0 0 1px rgba(20,184,166,.18),
        0 10px 26px rgba(0,0,0,.35),
        inset 0 0 40px rgba(20,184,166,.08);
      display:flex; align-items:center; justify-content:center;
      cursor: pointer;
      padding: 0;
      transition: transform .45s cubic-bezier(0.4,0,0.2,1), box-shadow .45s;
    }
    .cosmic-card::before{
      content:''; position:absolute; inset:0;
      background: linear-gradient(135deg, rgba(20,184,166,.09), transparent 50%, rgba(168,85,247,.07));
      opacity: 0; transition: opacity .35s ease;
    }
    .cosmic-card::after{
      content:''; position:absolute; top:-50%; left:-50%; width:200%; height:200%;
      background: conic-gradient(from 0deg, transparent, rgba(20,184,166,.28), transparent);
      opacity:0; animation: rotate 3s linear infinite; transition: opacity .45s;
    }
    .cosmic-card:hover{ transform: translateY(-10px) scale(1.02);
      box-shadow: 0 0 0 2px rgba(20,184,166,.55), 0 30px 60px rgba(0,0,0,.55); }
    .cosmic-card:hover::before{ opacity: 1; }
    .cosmic-card:hover::after{ opacity: 1; }

    .card-icon{
      position:absolute; inset:0; display:flex; align-items:center; justify-content:center;
    }
    .cosmic-sun .sun-svg{ width: 82%; height: 60px; transform: translateY(8px); }
    .cosmic-moon .moon-svg{ width: 90px; height: 90px; }

    .card-text-overlay{
      position:absolute; left:0; right:0; bottom:0;
      padding: 36px 14px 14px;
      background: linear-gradient(transparent, rgba(0,0,0,.78));
      text-align: center;
      z-index: 2;
    }
    .card-title{ margin:0 0 4px; font-size:16px; font-weight:800; color:#fff; }
    .card-subtitle{ margin:0; font-size:11px; color:rgba(255,255,255,.9); opacity:.9; }

    /* Sun line look (white, subtle glow) */
    .sun-svg{display:block}
    .horizon{stroke:rgba(255,255,255,.7);stroke-width:2}
    .sun-line{fill:none;stroke:#ffffff;stroke-width:2.5;opacity:.95;filter:drop-shadow(0 0 6px rgba(255,255,255,.55))}
    .sun-line.thick{stroke-width:3}
    .sun-dot{fill:#ffd166;stroke:#d6a021;stroke-width:1.5;filter:drop-shadow(0 0 8px rgba(255,209,102,.7))}

    .moon-dark{fill:#0a1328}
    .moon-lit{fill:#f5faff}
    .moon-mask{fill:#0a1328}

    @keyframes rotate{0%{transform:rotate(0)}100%{transform:rotate(360deg)}}

    /* ---------- Modal: Cosmic detail style ---------- */
    ion-modal.cosmic-modal::part(backdrop){
      background: rgba(0,0,0,.92);
      backdrop-filter: blur(14px);
    }
    ion-modal.cosmic-modal::part(content){
      --width: 100vw; --height: 100vh; --border-radius: 0; --box-shadow: none;
      background: transparent; padding: 0;
    }
    .planet-modal-content{ --background: transparent; }

    .detail-content{
      width: min(940px, 95vw);
      height: 95vh;
      margin: 10px auto;
      background: linear-gradient(145deg, rgba(15,23,42,.96), rgba(30,41,59,.92));
      border-radius: 32px;
      border: 1px solid rgba(255,255,255,.12);
      box-shadow:
        0 0 0 1px rgba(20,184,166,.25),
        0 0 100px rgba(20,184,166,.18),
        0 30px 100px rgba(0,0,0,.6);
      position: relative; overflow: hidden;
    }
    .detail-content::before{
      content:''; position:absolute; inset:0;
      background: conic-gradient(from 0deg, rgba(20,184,166,.08), rgba(168,85,247,.08), rgba(34,211,238,.08), rgba(20,184,166,.08));
      animation: rotate 20s linear infinite; z-index:-1;
    }

    .detail-header{
      display:flex; justify-content:space-between; align-items:center;
      padding: 20px 24px;
      background: linear-gradient(90deg, rgba(20,184,166,.06), rgba(168,85,247,.06));
      border-bottom: 1px solid rgba(255,255,255,.1);
      position: relative;
    }
    .detail-header::after{
      content:''; position:absolute; left:0; right:0; bottom:0; height:2px;
      background: linear-gradient(90deg,#14B8A6,#22D3EE,#A855F7,#14B8A6);
      background-size: 200% 100%; animation: gradientShift 3s ease-in-out infinite;
    }
    @keyframes gradientShift{0%,100%{background-position:0% 50%}50%{background-position:100% 50%}}

    .pagination-dots{ display:flex; gap:12px; align-items:center; }
    .dot{ width:12px;height:12px;border-radius:50%;background:rgba(255,255,255,.25);
      transition:all .35s; position:relative; border:2px solid transparent; cursor:pointer; }
    .dot.active{ background:#14B8A6; box-shadow:0 0 20px rgba(20,184,166,.6),0 0 40px rgba(20,184,166,.35); transform:scale(1.15); }

    .close-btn{
      width:40px;height:40px;border:none;border-radius:50%;
      background: rgba(255,255,255,.12); color:#fff; font-size:20px;
      display:flex;align-items:center;justify-content:center; cursor:pointer;
      transition: all .35s; position: relative; overflow:hidden;
    }
    .close-btn:hover{ background: rgba(239,68,68,.25); transform: rotate(90deg) scale(1.05); }

    .detail-panel{ display:none; padding: 32px 24px; height: calc(95vh - 82px); overflow:auto; }
    .detail-panel.active{ display:block; animation: panelSlideIn .6s ease both; }
    @keyframes panelSlideIn{from{opacity:0; transform: translateY(30px);}to{opacity:1; transform:none;}}

    .panel-top{ display:flex; flex-direction:column; align-items:center; gap:14px; }
    .detail-hero-icon{
      width:120px;height:120px;border-radius:50%; font-size:64px;
      display:flex;align-items:center;justify-content:center;
      background: radial-gradient(circle, rgba(20,184,166,.15), rgba(168,85,247,.1), transparent);
      border: 3px solid rgba(20,184,166,.35);
      box-shadow: 0 0 32px rgba(20,184,166,.25);
      animation: iconFloat 4s ease-in-out infinite;
    }
    @keyframes iconFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-10px)}}

    .detail-title{
      margin:6px 0 4px;
      font-size:30px; font-weight:800;
      background: linear-gradient(135deg,#14B8A6,#22D3EE,#A855F7);
      -webkit-background-clip: text; -webkit-text-fill-color: transparent;
      animation: titleGlow 3s ease-in-out infinite;
    }
    @keyframes titleGlow{0%,100%{filter:brightness(1)}50%{filter:brightness(1.18)}}

    .ai-insight{
      font-size:16px; line-height:1.6; max-width:640px; text-align:center;
      background: rgba(255,255,255,.05);
      padding:18px 20px; border-radius:16px; border:1px solid rgba(255,255,255,.1);
      color:#eaf2ff; margin-bottom:18px; position:relative;
    }
    .ai-insight::before{
      content:'🤖'; position:absolute; top:-12px; left:16px;
      background: linear-gradient(135deg,#14B8A6,#22D3EE);
      padding:6px; border-radius:50%; font-size:14px;
    }

    .modal-sun{width:100%;height:140px;border-radius:14px;overflow:hidden;margin:0 0 12px}
    .modal-bg{fill:rgba(30,41,99,.28)}

    .kv{list-style:none;margin:6px auto 18px;padding:0;display:grid;grid-template-columns:1fr auto;row-gap:10px;max-width:560px}
    .kv li{display:contents}
    .kv span{opacity:.9}
    .kv b{font-weight:800}

    .cosmic-footer{
      font-size:12px; opacity:.65; color:rgba(255,255,255,.8);
      padding:12px 14px; border:1px solid rgba(255,255,255,.1);
      border-radius:16px; background: rgba(0,0,0,.22); margin-top:8px;
    }

    /* Responsive tweaks */
    @media (max-width: 768px){
      .cosmic-card{ height: 180px; }
      .cosmic-sun .sun-svg{ width: 86%; }
      .cosmic-moon .moon-svg{ width: 84px; height: 84px; }
      .detail-title{ font-size:24px; }
    }
  `]
})
export class SunMoonWidgetComponent {
  @Input() date = new Date();
  @Input() coords: Coords = { lat: 3.1390, lon: 101.6869 };
  @Input() width = 250;

  showModal = signal(false);
  activeView = signal<'sun' | 'moon'>('sun');
  openModal(view: 'sun' | 'moon'){ this.activeView.set(view); this.showModal.set(true); }
  closeModal(){ this.showModal.set(false); }
  onModalWillDismiss(){ this.showModal.set(false); }

  get VW() { return this.width; }
  readonly AX0 = 12;
  get AX1() { return this.VW - 12; }

  get MOON_R() { return 36; }
  clipId = 'moonClip-' + Math.random().toString(36).slice(2);

  stars = Array.from({length: 40}, () => ({
    x: Math.floor(Math.random()*420),
    y: Math.floor(Math.random()*220),
    r: Math.random() < 0.7 ? 1 : 1.8
  }));

  private sun = signal(this.getSunData());
  private moon = signal(this.getMoonData());
  private moonPos = signal(SunCalc.getMoonPosition(this.date, this.coords.lat, this.coords.lon));

  constructor() {
    effect(() => {
      this.sun.set(this.getSunData());
      this.moon.set(this.getMoonData());
      this.moonPos.set(SunCalc.getMoonPosition(this.date, this.coords.lat, this.coords.lon));
    });
  }

  private getSunData() {
    const { lat, lon } = this.coords;
    return { times: SunCalc.getTimes(this.date, lat, lon) };
  }
  private getMoonData() {
    const { lat, lon } = this.coords;
    return {
      ...SunCalc.getMoonIllumination(this.date),
      times: SunCalc.getMoonTimes(this.date, lat, lon),
    };
  }

  /* progress + arcs (unchanged, just restyled) */
  get dayProgress(): number {
    const t = this.sun().times;
    const sr = t.sunrise, ss = t.sunset;
    if (sr && ss) {
      const p = (this.date.getTime() - sr.getTime()) / (ss.getTime() - sr.getTime());
      return Math.min(1, Math.max(0, p));
    }
    return 0.5;
  }
  private readonly BASE_Y = 52;
  private readonly PEAK_Y = 42;
  get sunLineD(): string {
    const x0 = this.AX0, x3 = this.AX1, y = this.BASE_Y, yPeak = this.PEAK_Y;
    const x1 = x0 + (x3 - x0) * 0.28;
    const x2 = x0 + (x3 - x0) * 0.72;
    return `M ${x0},${y} C ${x1},${yPeak} ${x2},${yPeak} ${x3},${y}`;
  }
  get sunLineDModal(): string {
    const x0 = this.AX0, x3 = this.AX1, y = 100, yPeak = 84;
    const x1 = x0 + (x3 - x0) * 0.28;
    const x2 = x0 + (x3 - x0) * 0.72;
    return `M ${x0},${y} C ${x1},${yPeak} ${x2},${yPeak} ${x3},${y}`;
  }
  private bezierPoint(t: number, p0: number, p1: number, p2: number, p3: number) {
    const u = 1 - t;
    return u*u*u*p0 + 3*u*u*t*p1 + 3*u*t*t*p2 + t*t*t*p3;
  }
  get sunLineX(): number {
    const t = this.dayProgress;
    const x0 = this.AX0, x3 = this.AX1;
    const x1 = x0 + (x3 - x0) * 0.28;
    const x2 = x0 + (x3 - x0) * 0.72;
    return this.bezierPoint(t, x0, x1, x2, x3);
  }
  get sunLineY(): number {
    const t = this.dayProgress;
    const y0 = this.BASE_Y, y3 = this.BASE_Y, y1 = this.PEAK_Y, y2 = this.PEAK_Y;
    return this.bezierPoint(t, y0, y1, y2, y3);
  }
  get sunLineYModal(): number {
    const t = this.dayProgress;
    const y0 = 100, y3 = 100, y1 = 84, y2 = 84;
    return this.bezierPoint(t, y0, y1, y2, y3);
  }

  moonFraction = computed(() => this.moon().fraction);
  get phaseTitle(): string { return this.phaseName; }
  get phaseName(): string {
    const p = this.moon().phase;
    if (p < 0.03 || p > 0.97) return 'New Moon';
    if (p < 0.22) return 'Waxing Crescent';
    if (p < 0.28) return 'First Quarter';
    if (p < 0.47) return 'Waxing Gibbous';
    if (p < 0.53) return 'Full Moon';
    if (p < 0.72) return 'Waning Gibbous';
    if (p < 0.78) return 'Last Quarter';
    return 'Waning Crescent';
  }
  get phaseRx(): number {
    const f = this.moonFraction();
    const k = Math.abs(0.5 - f) * 2;
    return this.MOON_R * Math.max(0.05, 1 - k);
  }
  get phaseCxLocal(): number {
    const f = this.moonFraction();
    const waxing = this.moon().phase < 0.5;
    const shift = (1 - 2 * Math.abs(0.5 - f)) * (this.MOON_R * 0.43);
    return waxing ? -shift : shift;
  }

  private fmtTime12(d: Date | undefined | null) {
    return d ? d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', hour12: true }).replace(' ', '')
             : '—';
  }
  get srStr12() { return this.fmtTime12(this.sun().times.sunrise); }
  get ssStr12() { return this.fmtTime12(this.sun().times.sunset); }
  get mrStr12() { return this.fmtTime12(this.moon().times.rise); }
  get msStr12() { return this.fmtTime12(this.moon().times.set); }
  get firstLight12() { return this.fmtTime12(this.sun().times.dawn); }
  get lastLight12()  { return this.fmtTime12(this.sun().times.dusk); }

  get totalDaylightStr(): string {
    const t = this.sun().times; if (!t.sunrise || !t.sunset) return '—';
    const ms = t.sunset.getTime() - t.sunrise.getTime();
    const h = Math.floor(ms/3_600_000); const m = Math.round((ms%3_600_000)/60_000);
    return `${h}HRS ${m}MIN`;
  }
  get daylightRemainingStr(): string {
    const now = this.date.getTime();
    const t = this.sun().times; if (!t.sunset) return '—';
    const left = Math.max(0, t.sunset.getTime() - now);
    const h = Math.floor(left/3_600_000); const m = Math.round((left%3_600_000)/60_000);
    return `${h}HRS ${m}MIN`;
  }

  get moonDistanceKm(): number { return this.moonPos().distance; }

  daysToFull(): number {
    const phase = this.moon().phase; // 0=new, 0.5=full
    const P = 29.530588;
    const remaining = phase <= 0.5 ? (0.5 - phase) * P : (1 - phase + 0.5) * P;
    return Math.max(0, Math.round(remaining));
  }
}
