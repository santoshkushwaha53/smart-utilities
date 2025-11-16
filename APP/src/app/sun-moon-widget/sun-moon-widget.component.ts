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
<!-- inside your ion-card, replace the current .row.two block with this -->
<div class="wx-row">
  <!-- SUN tile -->
  <button class="wx-tile sun" type="button" (click)="openModal('sun')" aria-label="Sun details">
    <div class="tile-header">
      <div class="tile-label">SUNRISE</div>
      <div class="tile-time">{{ srStr12 }}</div>
    </div>

    <!-- compact arc like iOS -->
    <div class="sun-mini">
      <svg [attr.viewBox]="'0 0 ' + VW + ' 54'" class="sun-mini-svg" preserveAspectRatio="xMidYMid slice">
        <line [attr.x1]="AX0" y1="42" [attr.x2]="AX1" y2="42" class="horizon"/>
        <path [attr.d]="sunLineD" class="sun-line"></path>
        <circle [attr.cx]="sunLineX" [attr.cy]="sunLineY" r="5.5" class="sun-dot"/>
      </svg>
    </div>

    <div class="tile-foot">
      <span>Sunset</span><b>{{ ssStr12 }}</b>
    </div>
  </button>

  <!-- MOON tile -->
  <button class="wx-tile moon" type="button" (click)="openModal('moon')" aria-label="Moon details">
    <div class="moon-grid">
      <div class="moon-left">
        <div class="tile-label">{{ phaseTitle | uppercase }}</div>
        <div class="stat"><span>Illumination</span><b>{{ (moonFraction()*100) | number:'1.0-0' }}%</b></div>
        <div class="divider"></div>
        <div class="stat"><span>Moonset</span><b>{{ msStr12 }}</b></div>
        <div class="divider"></div>
        <div class="stat"><span>Next Full Moon</span><b>{{ daysToFull() }} DAYS</b></div>
      </div>

      <div class="moon-disk">
        <svg [attr.viewBox]="'0 0 ' + (MOON_R*2+12) + ' ' + (MOON_R*2+12)"
             class="moon-svg" preserveAspectRatio="xMidYMid meet">
          <g [attr.transform]="'translate(' + (MOON_R+6) + ' ' + (MOON_R+6) + ')'">
            <defs><clipPath [attr.id]="clipId"><circle cx="0" cy="0" [attr.r]="MOON_R"/></clipPath></defs>
            <circle cx="0" cy="0" [attr.r]="MOON_R" class="moon-dark"/>
            <g [attr.clip-path]="'url(#' + clipId + ')'">
              <rect x="0" [attr.y]="-MOON_R" [attr.width]="MOON_R" [attr.height]="2*MOON_R" class="moon-lit"/>
              <ellipse [attr.cx]="phaseCxLocal" cy="0" [attr.rx]="phaseRx" [attr.ry]="MOON_R" class="moon-mask"/>
            </g>
          </g>
        </svg>
        <div class="moon-gloss"></div>
      </div>
    </div>
  </button>
</div>


  <!-- FULL-SCREEN MODAL (Cosmic skin) -->
  <ion-modal
  [isOpen]="showModal()"
  (willDismiss)="onModalWillDismiss()"
  backdropDismiss="true"
  [cssClass]="['cu-modal','sky-modal', fullModal ? 'full' : 'sheet']">
  <ng-template>
    <ion-content class="cu-content" [fullscreen]="true">
      <div class="sheet sky-wrapper">

        <!-- top controls -->
        <div class="sky-topbar">
          <div class="segmented">
            <button (click)="activeView.set('sun')" [class.active]="activeView()==='sun'">Sun</button>
            <button (click)="activeView.set('moon')" [class.active]="activeView()==='moon'">Moon</button>
          </div>
          <button class="xbtn" (click)="closeModal()" aria-label="Close">✕</button>
        </div>

        <!-- ============== SUN PANEL (DAY SKY) ============== -->
        <section class="sky-panel day" [class.active]="activeView()==='sun'">

          <!-- SKY HEADER with HERO + ARC AT TOP -->
          <div class="sky-hero day">
            <!-- animated clouds -->
            <svg class="clouds" viewBox="0 0 600 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
              <g class="cloud c1"><path d="M60 110c20-26 60-26 80 0 22-14 56-12 72 6 26-4 45 10 45 30H20c0-23 18-36 40-36z" /></g>
              <g class="cloud c2"><path d="M330 80c14-18 42-18 56 0 16-10 34-8 44 2 14-2 24 6 24 18H310c0-14 10-20 20-20z" /></g>
            </svg>

            <!-- SUN ARC AT TOP -->
            <div class="sun-arc-wrap">
          <svg [attr.viewBox]="'0 0 ' + VW + ' 120'" class="sun-arc" preserveAspectRatio="xMidYMid slice">
            <line [attr.x1]="AX0" y1="96" [attr.x2]="AX1" y2="96" class="horizon"/>
            <path [attr.d]="sunLineDModal" class="sun-line thick"></path>
            <circle [attr.cx]="sunLineX" [attr.cy]="sunLineYModal" r="13" class="sun-dot"/>
          </svg>

          <!-- Time labels on the horizon -->
          <span class="time-label left">{{ srStr12 }}</span>
          <span class="time-label right">{{ ssStr12 }}</span>
        </div>

            <!-- BIG SUN BADGE -->
            <div class="badge sun">
              <div class="sun-core"></div>
              <i class="ray r1"></i><i class="ray r2"></i><i class="ray r3"></i><i class="ray r4"></i>
            </div>
            <h2 class="hero-title">Sun</h2>

            <!-- helper bubble -->
            <div class="tip-bubble">
              Today’s daylight arc and times for your location.
            </div>
          </div>

          <!-- STATS -->
          <div class="stats-grid">
            <div class="stat"><span>First light</span><b>{{ firstLight12 }}</b></div>
            <div class="stat"><span>Sunrise</span><b>{{ srStr12 }}</b></div>
            <div class="stat"><span>Sunset</span><b>{{ ssStr12 }}</b></div>
            <div class="stat"><span>Last light</span><b>{{ lastLight12 }}</b></div>
            <div class="stat"><span>Total daylight</span><b>{{ totalDaylightStr }}</b></div>
            <div class="stat"><span>Remaining</span><b>{{ daylightRemainingStr }}</b></div>
          </div>
        </section>

        <!-- ============== MOON PANEL (NIGHT SKY) ============== -->
        <section class="sky-panel night" [class.active]="activeView()==='moon'">

          <!-- NIGHT SKY HEADER -->
          <div class="sky-hero night">
            <!-- stars -->
            <div class="stars">
              <i *ngFor="let _ of starsRow; let i = index; trackBy: trackByIndex"
   class="star"
   [style.left.%]="(i * 7) % 100"
   [style.top.%]="(i * 11) % 100"></i>   </div>
            <!-- meteor -->
            <div class="meteor"></div>

            <!-- BIG MOON BADGE -->
            <div class="badge moon">
              <svg [attr.viewBox]="'0 0 ' + (MOON_R*2+12) + ' ' + (MOON_R*2+12)"
                   class="moon-svg big" preserveAspectRatio="xMidYMid meet">
                <g [attr.transform]="'translate(' + (MOON_R+6) + ' ' + (MOON_R+6) + ')'">
                  <defs><clipPath [attr.id]="clipId"><circle cx="0" cy="0" [attr.r]="MOON_R"/></clipPath></defs>
                  <circle cx="0" cy="0" [attr.r]="MOON_R" class="moon-dark"/>
                  <g [attr.clip-path]="'url(#' + clipId + ')'">
                    <rect x="0" [attr.y]="-MOON_R" [attr.width]="MOON_R" [attr.height]="2*MOON_R" class="moon-lit"/>
                    <ellipse [attr.cx]="phaseCxLocal" cy="0" [attr.rx]="phaseRx" [attr.ry]="MOON_R" class="moon-mask"/>
                  </g>
                </g>
              </svg>
            </div>

            <h2 class="hero-title">{{ phaseTitle }}</h2>
            <div class="tip-bubble night">
              Moon phase, illumination and rise/set at your location.
            </div>
          </div>

          <!-- MOON STATS -->
          <div class="stats-grid">
            <div class="stat"><span>Illumination</span><b>{{ (moonFraction()*100) | number:'1.0-0' }}%</b></div>
            <div class="stat"><span>Moonrise</span><b>{{ mrStr12 }}</b></div>
            <div class="stat"><span>Moonset</span><b>{{ msStr12 }}</b></div>
            <div class="stat"><span>Next Full Moon</span><b>{{ daysToFull() }} days</b></div>
            <div class="stat"><span>Distance</span><b>{{ moonDistanceKm | number:'1.0-0' }} km</b></div>
          </div>
        </section>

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
    /* iOS Weather-style row */
/* ========= Tiles (iOS Weather-like) ========= */
.wx-row{ display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px }
@media (max-width:768px){ .wx-row{ grid-template-columns:1fr } }

.wx-tile{
  position:relative; border-radius:18px; overflow:hidden;
  border:1px solid rgba(255,255,255,.12);
  background:linear-gradient(180deg, rgba(255,255,255,.05), rgba(0,0,0,.08));
  box-shadow:inset 0 0 0 1px rgba(255,255,255,.04);
  padding:12px; display:flex; flex-direction:column; gap:8px; cursor:pointer;
  transition:transform .2s ease, box-shadow .2s ease;
}
.wx-tile:active{ transform:scale(.99) }
.tile-header{ display:flex; align-items:flex-end; justify-content:space-between }
.tile-label{ color:#cfe0ff; font-weight:800; font-size:11px; letter-spacing:.3px; opacity:.95 }
.tile-time{ color:#fff; font-weight:900; font-size:28px; line-height:1 }
.tile-foot{ display:flex; justify-content:space-between; align-items:baseline; font-size:12px; color:rgba(255,255,255,.86) }
.tile-foot b{ color:#fff; font-weight:900 }

/* Sun mini arc in tile */
.sun-mini{ height:64px; border:1px solid rgba(255,255,255,.08); border-radius:14px; overflow:hidden;
  background: radial-gradient(140% 120% at 20% 0%, #1b2c4d 0%, #10213f 45%, #0b162e 100%); }
.sun-mini-svg{ width:100%; height:100% }
.horizon{ stroke:rgba(255,255,255,.5); stroke-width:2 }
.sun-line{ fill:none; stroke:#fff; stroke-width:2.5; filter:drop-shadow(0 0 6px rgba(255,255,255,.45)) }
.sun-dot{ fill:#ffd166; stroke:#d6a021; stroke-width:1.3; filter:drop-shadow(0 0 8px rgba(255,209,102,.75)) }

/* Moon tile */
.moon-grid{ display:grid; grid-template-columns:1.3fr .9fr; gap:8px; align-items:center }
.stat{ display:flex; justify-content:space-between; font-size:12px; color:rgba(255,255,255,.86) }
.stat b{ color:#fff; font-weight:900 }
.divider{ height:1px; background:rgba(255,255,255,.08); margin:6px 0 }
.moon-disk{ position:relative; width:96px; height:96px; border-radius:50%; justify-self:end;
  display:grid; place-items:center; background: radial-gradient(120% 120% at 30% 30%, rgba(255,255,255,.08), transparent);
  border:1px solid rgba(255,255,255,.08); }
.moon-svg{ width:86px; height:86px }
.moon-dark{ fill:#0a1328 } .moon-lit{ fill:#f5faff } .moon-mask{ fill:#0a1328 }
.moon-gloss{ position:absolute; top:10px; left:10px; width:46px; height:46px; border-radius:50%;
  background: radial-gradient(circle at 30% 30%, rgba(255,255,255,.16), transparent 70%) }

/* ========= Modal (shared) ========= */
ion-modal.sky-modal::part(backdrop){ background:rgba(0,0,0,.85); backdrop-filter:blur(10px) }
ion-modal.sky-modal::part(content){ --border-radius:0; background:transparent }

/* FULL vs SHEET sizes */
ion-modal.sky-modal.full::part(content){ --width:100vw; --height:100vh }
ion-modal.sky-modal.sheet::part(content){ --width:min(920px,92vw); --height:min(86vh,760px) }

/* blur the underlying page when sheet mode is active */
body.blur-bg ion-app > .ion-page:not(.ion-page-invisible){ 
  filter: blur(10px) brightness(.8); transform: scale(.985); transition: all .25s ease;
}

/* wrapper & topbar */
.cu-content{ --background:transparent }
.sky-wrapper{ position:relative; width:100%; height:100%; margin:0; padding:0; display:flex; flex-direction:column }
.sky-topbar{ display:flex; justify-content:center; align-items:center; padding:58px 12px 6px; position:relative; z-index:5 }
.segmented{ display:flex; gap:8px }
.segmented button{
  padding:8px 14px; border-radius:14px; border:1px solid rgba(255,255,255,.18);
  background:rgba(255,255,255,.08); color:#fff; font-weight:800;
}
.segmented button.active{ background:rgba(255,255,255,.22) }
.xbtn{
  position:absolute; top:10px; right:12px; z-index:10;
  width:40px; height:40px; border-radius:50%; border:0;
  background:rgba(0,0,0,.35); color:#fff; font-size:18px; backdrop-filter: blur(8px);
}

/* panels */
.sky-panel{ display:none; border-radius:22px; overflow:hidden; border:1px solid rgba(255,255,255,.12) }
.sky-panel.active{ display:block; animation: fadeIn .4s ease both }
@keyframes fadeIn{ from{opacity:0; transform:translateY(8px)} to{opacity:1; transform:none} }

/* DAY panel */
.sky-panel.day{
  background: linear-gradient(180deg,#7ec8ff 0%, #4f86ff 35%, #1d2b64 100%);
  box-shadow: inset 0 0 120px rgba(255,255,255,.25);
}
.sky-hero.day{ position:relative; padding:12px 12px 6px; min-height:200px }
.sun-arc-wrap{ position:relative; width:100%; height:120px }
.sun-arc{ position:absolute; inset:0; width:100%; height:100% }
.time-label{
  position:absolute; bottom:8px; font-weight:900; font-size:12px; color:#fff;
  padding:4px 8px; border-radius:10px; background:rgba(0,0,0,.28);
  border:1px solid rgba(255,255,255,.18); backdrop-filter: blur(8px);
}
.time-label.left{ left:12px } .time-label.right{ right:12px }

/* clouds + sun badge */
.clouds{ position:absolute; inset:0; pointer-events:none }
.cloud path{ fill:rgba(255,255,255,.9) }
.cloud.c1{ animation: cloudDrift 38s linear infinite } .cloud.c2{ animation: cloudDrift 52s linear infinite reverse; opacity:.75 }
@keyframes cloudDrift{ from{transform:translateX(-8%)} to{transform:translateX(30%)} }
.badge.sun{ position:absolute; right:16px; top:16px; width:86px; height:86px; border-radius:50%; display:grid; place-items:center; filter:drop-shadow(0 8px 24px rgba(0,0,0,.25)) }
.sun-core{ width:66px; height:66px; border-radius:50%; background: radial-gradient(circle at 35% 30%, #fff3ad 0%, #ffd166 35%, #ffad42 70%, #ff8a00 100%); animation: pulse 3.2s ease-in-out infinite }
.ray{ position:absolute; inset:0; border-radius:50%; box-shadow:0 0 0 10px rgba(255,209,102,.15) inset }
@keyframes pulse{ 0%,100%{transform:scale(1)} 50%{transform:scale(1.06)} }

.hero-title{ margin:10px 14px 8px; font-size:28px; font-weight:900; color:#fff; text-shadow:0 4px 14px rgba(0,0,0,.2) }
.tip-bubble{ margin:0 12px 12px; padding:12px 14px; max-width:560px; border-radius:14px; background: rgba(255,255,255,.2); border:1px solid rgba(255,255,255,.35); color:#08213a; font-weight:700 }

/* NIGHT panel */
.sky-panel.night{ background: radial-gradient(120% 140% at 50% -10%, #0a1224 0%, #101c3a 40%, #0a0f1e 100%) }
.sky-hero.night{ position:relative; padding:18px 12px 6px; min-height:220px }
.stars{ position:absolute; inset:0; overflow:hidden; pointer-events:none }
.star{ position:absolute; width:2px; height:2px; background:#fff; border-radius:50%; animation: twinkle 3s ease-in-out infinite; opacity:.75 }
@keyframes twinkle{ 0%,100%{opacity:.35; transform:scale(.9)} 50%{opacity:1; transform:scale(1)} }
.meteor{ position:absolute; top:42px; left:-20%; width:220px; height:2px; border-radius:2px; background: linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,.9)); transform: rotate(12deg); animation: shoot 7s ease-in-out infinite }
@keyframes shoot{ 0%{opacity:0; transform:translateX(0) rotate(12deg)} 15%{opacity:1} 55%{transform:translateX(140%) rotate(12deg)} 75%{opacity:0} 100%{opacity:0} }
.badge.moon{ position:absolute; right:16px; top:16px; width:100px; height:100px; border-radius:50%; display:grid; place-items:center; background: radial-gradient(120% 120% at 30% 30%, rgba(255,255,255,.08), transparent); border:1px solid rgba(255,255,255,.12) }
.moon-svg.big{ width:90px; height:90px }
.tip-bubble.night{ background: rgba(12,22,44,.6); color:#d9e7ff; border-color: rgba(255,255,255,.18) }

/* Stats grid centered */
.stats-grid{
  max-width: 680px; margin: 12px auto 18px;
  display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:10px;
  padding:12px; background:rgba(0,0,0,.18); border-top:1px solid rgba(255,255,255,.14);
}
@media (max-width:768px){ .stats-grid{ grid-template-columns:1fr 1fr; max-width:560px } }
.stat{ background: rgba(255,255,255,.08); border:1px solid rgba(255,255,255,.16); padding:12px; border-radius:14px; color:#e8f1ff }
.stat span{ font-size:12px; opacity:.9 } .stat b{ display:block; margin-top:2px; font-size:14px; color:#fff; font-weight:900 }
/* --- stop clipping anywhere in the modal --- */
.sky-panel, .sky-panel * {
  box-sizing: border-box;
  min-width: 0;                /* let flex/grid children shrink */
}

/* --- header: give space so title doesn't collide with the hero badge --- */
.sky-hero.day .hero-title,
.sky-hero.night .hero-title {
  padding-right: 120px;        /* width of the badge + buffer */
  line-height: 1.15;
  white-space: normal;         /* allow wrap */
  overflow: visible;
}

/* If your moon badge is bigger, bump this: */
.badge.moon { width: 110px; height: 110px; }
.moon-svg.big { width: 100px; height: 100px; }

/* --- stats grid: allow wrapping and prevent crop --- */
.stats-grid {
  align-content: start;
}
.stat {
  min-height: 56px;
  display: grid;
  grid-template-rows: auto 1fr;
  align-content: center;
  gap: 2px;
  overflow: visible;
}
.stat span {
  font-size: 12px;
  line-height: 1.15;
  white-space: normal;
  overflow: visible;
}
.stat b {
  font-size: 14px;
  line-height: 1.2;
  font-weight: 900;
  white-space: normal;         /* break onto 2nd line when needed */
  word-break: break-word;      /* break long numbers/words if needed */
}

/* --- value units on new line look nicer (e.g., “km”) --- */
.stat b .unit {
  display: block;              /* moves unit under the number */
  font-weight: 800;
  opacity: .9;
}

/* --- sunrise/sunset pills: keep numbers inside the chip --- */
.time-label {
  max-width: calc(50% - 18px); /* keeps pills from colliding */
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* --- small screens: widen right padding a bit less --- */
@media (max-width: 390px){
  .sky-hero.day .hero-title,
  .sky-hero.night .hero-title { padding-right: 96px; }
}

  `]
})
export class SunMoonWidgetComponent {
  @Input() date = new Date();
  @Input() coords: Coords = { lat: 3.1390, lon: 101.6869 };
  @Input() width = 250;
fullModal = true;                 // true = full screen, false = blurred sheet
private BLUR_CLASS = 'blur-bg';   // applied to <body> when modal opens (sheet mode)
  showModal = signal(false);
  activeView = signal<'sun' | 'moon'>('sun');
 openModal(view: 'sun' | 'moon') {
  this.activeView.set(view);
  this.showModal.set(true);
  if (!this.fullModal) document.body.classList.add(this.BLUR_CLASS);
}
closeModal() {
  this.showModal.set(false);
  document.body.classList.remove(this.BLUR_CLASS);
}
  onModalWillDismiss() {
  this.showModal.set(false);
  document.body.classList.remove(this.BLUR_CLASS);
}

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
// inside export class SunMoonWidgetComponent { ... }

starsRow = Array.from({ length: 28 }).map((_, i) => i);  // for *ngFor in the night sky
trackByIndex = (i: number) => i;                         // optional: better *ngFor perf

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
