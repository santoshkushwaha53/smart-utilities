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
  obscuration: number;
  peak?: Date;
  partialBegin?: Date; partialEnd?: Date;
  totalBegin?: Date;   totalEnd?: Date;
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
        <div class="row two">
          <!-- ===== SOLAR TILE (iPhone Weather style) ===== -->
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

            <div class="sun-sky">
              <div class="sun-orb">
                <div class="sun-core"></div>
                <div class="sun-glow"></div>
                <div class="sun-rays"></div>
              </div>

              <div class="eclipse-moon" [style.transform]="'translateX(' + (solarMoonOffsetScaled*1.2) + 'px)'"></div>

              <div class="cloud c1"></div>
              <div class="cloud c2"></div>
              <div class="cloud c3"></div>
            </div>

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

            <div class="moon-sky">
              <div class="stars-layer"></div>
              <div class="moon-disc"></div>
              <div class="earth-shadow" [style.transform]="'translateX(' + (lunarShadowOffsetScaled*1.3) + 'px)'"></div>
            </div>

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

    <!-- ===== COSMIC FROSTED MODAL ===== -->
    <ion-modal
      [isOpen]="showModal()"
      (willDismiss)="onModalWillDismiss()"
      backdropDismiss="true"
      cssClass="planet-modal"
    >
      <ng-template>
        <ion-content class="planet-modal-content" [fullscreen]="true">
          <div class="planet-sheet">
            <div class="modal-drag-handle" aria-hidden="true"></div>

            <!-- Window chrome strip -->
            <div class="window-chrome">
              <div class="dots"><i></i><i></i><i></i></div>
              <div class="chrome-glow"></div>
            </div>

            <!-- Header row: big glyph + title + pill + close -->
            <div class="modal-header">
              <div class="cosmic-title">
                <div class="big-glyph" [class.sun]="activeView()==='solar'" [class.moon]="activeView()==='lunar'">
                  <span *ngIf="activeView()==='solar'">🌞</span>
                  <span *ngIf="activeView()==='lunar'">🌙</span>
                </div>

                <div class="title-wrap">
                  <h2 class="title-rainbow">
                    <span *ngIf="activeView()==='solar'">Solar Eclipse</span>
                    <span *ngIf="activeView()==='lunar'">Lunar Eclipse</span>
                  </h2>
                  <div class="subtitle-line">
                    <span *ngIf="activeView()==='solar' && solar()?.peak as sp">
                      {{ dateWithWeekday(sp) }} • {{ timeShort(sp) }} — Max {{ maxObscuration }}%
                    </span>
                    <span *ngIf="activeView()==='lunar' && lunar()?.peak as lp">
                      {{ dateWithWeekday(lp) }} • {{ timeShort(lp) }} — {{ lunarKindLabel }}
                    </span>
                  </div>
                </div>

                <div class="phase-badge"
                     [class.total]="(activeView()==='solar' ? solar()?.kind : lunar()?.kind) === 'total'"
                     [class.annular]="activeView()==='solar' && solar()?.kind==='annular'"
                     [class.partial]="(activeView()==='solar' ? solar()?.kind : lunar()?.kind) === 'partial'"
                     [class.penumbral]="activeView()==='lunar' && lunar()?.kind==='penumbral'">
                  {{ activeView()==='solar' ? solarKindLabel : lunarKindLabel }}
                </div>
              </div>

              <button class="modal-close" (click)="closeModal()" type="button" aria-label="Close">
                <span aria-hidden="true">×</span>
              </button>
            </div>

            <!-- Helper tip -->
            <div class="ai-tip">
              <div class="ai-emoji">🤖</div>
              <div class="ai-bubble">
                <div *ngIf="activeView()==='solar'">Illumination, timings & visibility near you.</div>
                <div *ngIf="activeView()==='lunar'">Phase timing, durations & visibility near you.</div>
              </div>
            </div>

            <!-- ==== SOLAR BODY ==== -->
            <ng-container *ngIf="activeView()==='solar'">
              <div class="hero-sun">
                <div class="sun-orb big">
                  <div class="sun-core"></div>
                  <div class="sun-glow"></div>
                  <div class="sun-rays"></div>
                </div>
                <div class="eclipse-moon big" [style.transform]="'translateX(' + (solarMoonOffsetScaled*2.2) + 'px)'"></div>
                <div class="cloud hc1"></div>
                <div class="cloud hc2"></div>
                <div class="cloud hc3"></div>
              </div>

              <div class="ggrid">
                <div class="gbox">
                  <div class="gtitle">Phase</div>
                  <div class="gval">{{ solarPhaseLabel }}</div>
                </div>
                <div class="gbox">
                  <div class="gtitle">Peak</div>
                  <div class="gval">{{ timeShort(solar()?.peak) }}</div>
                </div>
                <div class="gbox">
                  <div class="gtitle">{{ solarPhaseLabel }} start</div>
                  <div class="gval">{{ timeShort(solar()?.totalBegin || solar()?.partialBegin) }}</div>
                </div>
                <div class="gbox">
                  <div class="gtitle">{{ solarPhaseLabel }} end</div>
                  <div class="gval">{{ timeShort(solar()?.totalEnd || solar()?.partialEnd) }}</div>
                </div>
                <div class="gbox" *ngIf="solarPartialDurStr!=='—'">
                  <div class="gtitle">Partial duration</div>
                  <div class="gval">{{ solarPartialDurStr }}</div>
                </div>
                <div class="gbox" *ngIf="solarCentralDurStr!=='—'">
                  <div class="gtitle">{{ solarCentralLabel }} duration</div>
                  <div class="gval">{{ solarCentralDurStr }}</div>
                </div>
                <div class="gbox span2">
                  <div class="gtitle">Visibility</div>
                  <div class="gval">{{ solarVisibilityLine }}</div>
                </div>
              </div>

              <div class="impact">
                <div class="impact-title themed-title">🌟 Impact for {{ sign }}</div>
                <div class="impact-text themed-body">{{ solarImpact }}</div>
              </div>
            </ng-container>

            <!-- ==== LUNAR BODY ==== -->
            <ng-container *ngIf="activeView()==='lunar'">
              <div class="hero-moon">
                <div class="stars-layer big"></div>
                <div class="moon-disc big"></div>
                <div class="earth-shadow big" [style.transform]="'translateX(' + (lunarShadowOffsetScaled*1.8) + 'px)'"></div>
                <div class="halo"></div>
              </div>

              <div class="ggrid">
                <div class="gbox">
                  <div class="gtitle">{{ lunarPhaseStartLabel }}</div>
                  <div class="gval">{{ timeShort(lunar()?.totalBegin || lunar()?.partialBegin || lunar()?.penumbralBegin) }}</div>
                </div>
                <div class="gbox">
                  <div class="gtitle">{{ lunarPhaseEndLabel }}</div>
                  <div class="gval">{{ timeShort(lunar()?.totalEnd || lunar()?.partialEnd || lunar()?.penumbralEnd) }}</div>
                </div>
                <div class="gbox" *ngIf="lunarTotalDurStr!=='—'">
                  <div class="gtitle">Totality duration</div>
                  <div class="gval">{{ lunarTotalDurStr }}</div>
                </div>
                <div class="gbox" *ngIf="lunarPartialDurStr!=='—'">
                  <div class="gtitle">Partial duration</div>
                  <div class="gval">{{ lunarPartialDurStr }}</div>
                </div>
                <div class="gbox" *ngIf="lunarPenumbralDurStr!=='—'">
                  <div class="gtitle">Penumbral duration</div>
                  <div class="gval">{{ lunarPenumbralDurStr }}</div>
                </div>
                <div class="gbox span2">
                  <div class="gtitle">Visibility</div>
                  <div class="gval">{{ lunarVisibilityLine }}</div>
                </div>
              </div>

              <div class="impact" *ngIf="lunarImpact">
                <div class="impact-title themed-title">🌙 Impact for {{ sign }}</div>
                <div class="impact-text themed-body">{{ lunarImpact }}</div>
              </div>
            </ng-container>
          </div>
        </ion-content>
      </ng-template>
    </ion-modal>
  `,
  styles: [`
    /* === CARD WRAPPER === */
    .smw-card{padding:8px 0 0;background:transparent;color:#eaf2ff;margin:6px}
    .row.two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}

    /* === TILES === */
    .tile{border:0;border-radius:18px;padding:12px;position:relative;overflow:hidden;
      background:linear-gradient(180deg, rgba(23,33,64,.65), rgba(12,18,38,.55));
      box-shadow:0 6px 22px rgba(0,0,0,.25);color:#eaf2ff;text-align:left;cursor:pointer}
    .tile:focus-visible{outline:2px solid #93c5fd;outline-offset:2px}
    .tile-title{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;font-weight:800}
    .pill{font-size:11px;padding:3px 9px;border-radius:999px;border:1px solid rgba(207,224,255,.35);background:#3b496b}
    .pill.total{background:#c1121f;border-color:#c1121f}
    .pill.annular{background:#e07a00;border-color:#e07a00}
    .pill.partial{background:#6b7280;border-color:#6b7280}
    .pill.penumbral{background:#475569;border-color:#475569}
    .tile-line{display:flex;justify-content:space-between;margin-top:6px;font-size:13px}
    .tile-line .key{color:#cfdcff}.tile-line .val{font-weight:800}

    /* === iPhone Weather style SUN TILE === */
    .sun-sky{
      position:relative;height:110px;border-radius:14px;overflow:hidden;
      background: radial-gradient(120% 120% at 10% 10%, #6ecbff 0%, #3aa8ff 35%, #1a56d6 75%, #0a1a33 100%);
      box-shadow: inset 0 0 40px rgba(255,255,255,.12);
    }
    .sun-orb{position:absolute;left:18px;top:26px;width:64px;height:64px}
    .sun-orb.big{left:24px;top:28px;width:120px;height:120px}
    .sun-core, .sun-glow, .sun-rays{position:absolute;inset:0;border-radius:999px}
    .sun-core{
      background: radial-gradient(circle at 40% 40%, #fff9d6 0%, #ffe37a 45%, #ffcc66 70%, #ffb347 100%);
      box-shadow: 0 8px 24px rgba(255, 204, 102, .6), inset 0 -8px 16px rgba(255,140,0,.25);
    }
    .sun-glow{ transform: scale(1.35); filter: blur(14px);
      background: radial-gradient(circle, rgba(255,215,120,.55) 0%, rgba(255,215,120,0) 65%); pointer-events:none; }
    .sun-rays{
      mask: radial-gradient(circle at 50% 50%, transparent 38%, black 39%);
      background:
        conic-gradient(from 0deg,
          rgba(255,240,180,.45), rgba(255,240,180,0) 8%,
          rgba(255,240,180,.45) 16%, rgba(255,240,180,0) 24%,
          rgba(255,240,180,.45) 32%, rgba(255,240,180,0) 40%,
          rgba(255,240,180,.45) 48%, rgba(255,240,180,0) 56%,
          rgba(255,240,180,.45) 64%, rgba(255,240,180,0) 72%,
          rgba(255,240,180,.45) 80%, rgba(255,240,180,0) 88%, rgba(255,240,180,.45) 96%, rgba(255,240,180,0) 100%);
      animation: spinRays 16s linear infinite; opacity:.7; pointer-events:none;
    }
    @keyframes spinRays { to { transform: rotate(360deg); } }

    .eclipse-moon{
      position:absolute;left:30px;top:38px;width:52px;height:52px;border-radius:999px;
      background:#0a1328;box-shadow:0 0 0 1px rgba(0,0,0,.25) inset;opacity:.98;transition: transform .6s ease;
    }
    .eclipse-moon.big{
      left:42px;top:48px;width:96px;height:96px;filter: drop-shadow(0 8px 24px rgba(0,0,0,.45));
    }

    /* soft clouds */
    .cloud{position:absolute;height:22px;border-radius:999px;filter: blur(6px);opacity:.65;background:rgba(255,255,255,.85)}
    .cloud:before,.cloud:after{content:"";position:absolute;height:22px;border-radius:999px;background:inherit}
    .c1{width:90px;left:48px;bottom:18px}.c1:before{width:44px;left:-22px;top:-6px}.c1:after{width:36px;right:-18px;top:-4px}
    .c2{width:70px;right:18px;top:20px}.c2:before{width:36px;left:-18px;top:-8px}.c2:after{width:32px;right:-16px;top:-6px}
    .c3{width:60px;right:34px;bottom:10px}.c3:before{width:30px;left:-14px;top:-6px}.c3:after{width:26px;right:-12px;top:-4px}

    /* === LUNAR TILE SKY === */
    .moon-sky{
      position:relative;height:110px;border-radius:14px;overflow:hidden;
      background: radial-gradient(120% 120% at 85% 10%, #0b1328 0%, #0b1638 55%, #0a0f24 100%);
    }
    .stars-layer, .stars-layer.big{
      position:absolute;inset:0;background-image:
        radial-gradient(2px 2px at 20% 30%, rgba(255,255,255,.9) 50%, transparent 51%),
        radial-gradient(1.5px 1.5px at 60% 60%, rgba(255,255,255,.7) 50%, transparent 51%),
        radial-gradient(1.5px 1.5px at 80% 20%, rgba(255,255,255,.8) 50%, transparent 51%),
        radial-gradient(1.8px 1.8px at 35% 75%, rgba(255,255,255,.85) 50%, transparent 51%);
      opacity:.85; animation: twinkle 6s ease-in-out infinite alternate;
    }
    @keyframes twinkle { 0%{opacity:.6} 100%{opacity:1} }

    .moon-disc, .moon-disc.big{
      position:absolute;left:22px;top:26px;width:66px;height:66px;border-radius:999px;
      background: radial-gradient(circle at 35% 35%, #ffffff 0%, #e9f0ff 45%, #cfd8ff 70%, #b7c2ff 100%);
      box-shadow: 0 8px 20px rgba(180,190,255,.25), inset 0 -8px 16px rgba(70,80,140,.25);
    }
    .moon-disc.big{left:40px;top:44px;width:120px;height:120px}

    .earth-shadow, .earth-shadow.big{
      position:absolute;left:10px;top:18px;width:86px;height:86px;border-radius:999px;background:#0a1328;opacity:.96;
      mix-blend-mode: multiply;transition: transform .6s ease;
    }
    .earth-shadow.big{left:24px;top:32px;width:160px;height:160px;filter: drop-shadow(0 8px 24px rgba(0,0,0,.45))}
    .halo{
      position:absolute;left:32px;top:36px;width:180px;height:180px;border-radius:999px;pointer-events:none;
      background: radial-gradient(circle, rgba(180,190,255,.25), rgba(180,190,255,0) 65%); filter: blur(8px);
    }

    /* === MODAL BACKDROP/CONTENT === */
    ion-modal.planet-modal::part(backdrop){
      background: linear-gradient(135deg, rgba(0,0,0,.92), rgba(10,12,20,.96));
      backdrop-filter: blur(10px);
    }
    ion-modal.planet-modal::part(content){
      --width: 100vw; --height: 100vh; --border-radius: 0; --box-shadow: none;
      background: transparent; padding: 0;
    }
    .planet-modal-content{ --background: transparent; scrollbar-width: none; }
    .planet-modal-content::-webkit-scrollbar{ width:0; height:0 }

    .planet-sheet{
      margin: 5px auto; width: min(980px, calc(100% - 10px));
      background: linear-gradient(135deg, rgba(10,12,20,.86), rgba(26,27,46,.86));
      -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px);
      border-radius: 22px; border: 1px solid rgba(255,255,255,0.12);
      box-shadow: 0 22px 70px rgba(0,0,0,.55); color: #e6f7f4; overflow: hidden;
      display:flex; flex-direction:column;
    }
    .modal-drag-handle{ width:48px;height:5px;border-radius:99px;background:rgba(255,255,255,.25);margin:10px auto 6px; }

    /* window chrome */
    .window-chrome{
      position: relative; height: 22px; margin: 6px 12px 12px;
      border-radius: 10px; background: linear-gradient(180deg, rgba(255,255,255,.05), rgba(255,255,255,.02));
      border: 1px solid rgba(255,255,255,.08); overflow: hidden;
    }
    .window-chrome .dots{ display:flex; gap:6px; padding:6px 10px; }
    .window-chrome .dots i{
      width:10px; height:10px; border-radius:50%;
      background: radial-gradient(circle at 35% 35%, #89d2ff, #3ac8ff 55%, #1a7bff);
      box-shadow: 0 0 8px rgba(100,197,255,.35);
    }
    .window-chrome .chrome-glow{
      position:absolute; inset:auto 0 0 0; height:2px;
      background: linear-gradient(90deg, rgba(100,197,255,.0), rgba(100,197,255,.7), rgba(18,214,197,.0));
      filter: blur(1px);
    }

    .modal-header{
      display:flex; align-items:center; justify-content:space-between; gap:12px;
      padding:0 12px 6px 12px; border-bottom:1px solid rgba(255,255,255,0.08)
    }

    /* title group */
    .cosmic-title{ display:grid; grid-template-columns:auto 1fr auto; align-items:center; gap:12px; }
    .big-glyph{ width:62px; height:62px; border-radius:50%; display:grid; place-items:center; font-size:30px;
      background: radial-gradient(100% 100% at 35% 35%, rgba(255,255,255,.12), rgba(255,255,255,.02));
      border: 1px solid rgba(255,255,255,.12);
      box-shadow: 0 10px 28px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.06);
    }
    .big-glyph.sun span{ filter: drop-shadow(0 0 12px rgba(255,215,120,.8)); }
    .big-glyph.moon span{ filter: drop-shadow(0 0 12px rgba(160,180,255,.8)); }

    .title-wrap{ min-width:0; }
    .title-rainbow{
      margin:0; font-size:22px; letter-spacing:.3px; font-weight:900; line-height:1.1;
      background: linear-gradient(90deg, #a7e9ff 0%, #3affd5 38%, #1a7bff 72%, #c0a9ff 100%);
      -webkit-background-clip:text; background-clip:text; color: transparent;
      text-shadow: 0 0 18px rgba(58,255,213,.22);
    }
    .subtitle-line{
      margin-top:4px; font-size:12px; color:#cbd8ff; opacity:.95; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;
    }

    .phase-badge{
      justify-self:end; padding:6px 10px; font-size:12px; font-weight:800; border-radius:999px;
      border:1px solid rgba(255,255,255,.16);
      background: linear-gradient(180deg, rgba(255,255,255,.10), rgba(255,255,255,.04));
      box-shadow: 0 6px 16px rgba(0,0,0,.25);
    }
    .phase-badge.total{ background: linear-gradient(180deg, #ff6374, #c1121f); color:#fff; border-color:rgba(255,255,255,.25) }
    .phase-badge.annular{ background: linear-gradient(180deg, #ffbe5b, #e07a00); color:#1a0f05 }
    .phase-badge.partial{ background: linear-gradient(180deg, #aab3c5, #6b7280); color:#0e1117 }
    .phase-badge.penumbral{ background: linear-gradient(180deg, #9fb0c6, #475569); color:#0e1117 }

    .modal-close{
      background: rgba(255,255,255,.08); width:44px; height:44px; border-radius:12px; display:grid; place-items:center;
      box-shadow: inset 0 0 0 1px rgba(255,255,255,.12); color:#e6f7f4; font-size:22px; line-height:1;
      transition:transform .2s ease, background .2s ease;
    }
    .modal-close:hover{background:rgba(255,255,255,.14);transform:scale(1.05)}
    .modal-close:active{transform:scale(.98)}
    .modal-close:focus-visible{ outline:2px solid #93c5fd; outline-offset:2px }

    /* AI tip */
    .ai-tip{ display:flex; gap:8px; align-items:center; margin: 8px 14px 10px; }
    .ai-tip .ai-emoji{
      width:26px; height:26px; border-radius:50%; display:grid; place-items:center; font-size:14px;
      background: radial-gradient(100% 100% at 35% 35%, rgba(255,255,255,.18), rgba(255,255,255,.06));
      border:1px solid rgba(255,255,255,.16)
    }
    .ai-tip .ai-bubble{
      flex:1; padding:10px 12px; border-radius:12px;
      background: linear-gradient(180deg, rgba(255,255,255,.08), rgba(255,255,255,.04));
      border:1px solid rgba(255,255,255,.12); color:#d6e4ff; font-size:.9rem; text-align:left;
      box-shadow: 0 10px 24px rgba(0,0,0,.25), inset 0 1px 0 rgba(255,255,255,.06);
    }

    /* HEROS */
    .hero-sun{
      position:relative;height:240px;overflow:hidden;
      background: radial-gradient(140% 140% at 10% 10%, #79d2ff 0%, #3aa8ff 35%, #1a56d6 75%, #0a1a33 100%);
      border-bottom:1px solid rgba(255,255,255,.08);
    }
    .hero-moon{
      position:relative;height:240px;overflow:hidden;
      background: radial-gradient(140% 140% at 85% 10%, #0b1328 0%, #0b1638 55%, #0a0f24 100%);
      border-bottom:1px solid rgba(255,255,255,.08);
    }
    .hc1,.hc2,.hc3{position:absolute;border-radius:999px;background:rgba(255,255,255,.9);filter:blur(10px);opacity:.55}
    .hc1{left:160px;bottom:34px;width:180px;height:30px}
    .hc2{left:280px;top:44px;width:220px;height:34px}
    .hc3{right:40px;bottom:20px;width:160px;height:26px}

    /* GRID + IMPACT */
    .ggrid{ display:grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap:12px; padding:16px; }
    .gbox{
      position:relative; padding:12px 14px; border-radius:16px;
      background:
        linear-gradient(180deg, rgba(255,255,255,.08), rgba(255,255,255,.02)),
        radial-gradient(120% 120% at 10% 0%, rgba(100,197,255,.22), rgba(27,181,154,.10) 45%, rgba(10,18,40,.0) 80%);
      border:1px solid rgba(255,255,255,.12);
      box-shadow: 0 10px 28px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.06);
      backdrop-filter: blur(10px);
    }
    .gbox::after{
      content:""; position:absolute; inset:0; border-radius:16px;
      box-shadow: 0 0 0 1px rgba(100,197,255,.18), 0 0 18px rgba(27,181,154,.18) inset; pointer-events:none;
    }
    .gbox .gtitle{ font-size:12px; letter-spacing:.2px; color: var(--muted, #98a7bf); margin-bottom:6px; }
    .gbox .gval{
      font-weight:900; font-size:15px; line-height:1.25;
      background: radial-gradient(circle at 0% 0%, var(--cyan, #64c5ff) 0%, var(--teal-2, #12d6c5) 45%, #a0a8ff 95%);
      -webkit-background-clip:text; background-clip:text; color: transparent;
      text-shadow: 0 0 10px rgba(100,197,255,.25);
    }
    .gbox.span2{ grid-column: span 2; }

    .impact{margin:0 16px 20px}.impact-title{font-weight:800;margin-bottom:6px}.impact-text{opacity:.96;line-height:1.45}
    .themed-title{
      font-weight:900; margin: 8px 16px 6px;
      background: radial-gradient(120% 120% at 0% 0%, var(--cyan, #64c5ff), var(--teal, #1bb59a) 60%, #8ca6ff 100%);
      -webkit-background-clip:text; background-clip:text; color:transparent;
      text-shadow: 0 0 14px rgba(27,181,154,.25);
    }
    .themed-body{ margin: 0 16px 18px; color: var(--text, #e7eefc); opacity:.96; }

    /* Motion respect */
    @media (prefers-reduced-motion: reduce){
      .sun-rays{animation:none} .stars-layer{animation:none}
      .tile, .earth-shadow, .eclipse-moon{transition:none}
    }
  `]
})
export class EclipseWidgetComponent implements OnInit, OnChanges {
  @Input() date = new Date();
  @Input() coords: Coords = { lat: 3.139, lon: 101.6869 };
  @Input() useImages = true;
  @Input() sign = 'Aries';
  @Input() impactUrl = 'assets/eclipse_impact.json'; // dynamic copy text per sign/kind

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

  @Input() scale = 1.0;

  solar = signal<SolarSummary | null>(null);
  lunar = signal<LunarSummary | null>(null);

  showModal = signal(false);
  activeView = signal<'solar' | 'lunar'>('solar');
  openModal(v: 'solar' | 'lunar'){ this.activeView.set(v); this.showModal.set(true); }
  closeModal(){ this.showModal.set(false); }
  onModalWillDismiss(){ this.showModal.set(false); }

  private impacts: EclipseImpact | null = null;

  readonly nightFill = '#0B1328';

  constructor(private http: HttpClient) {}

  ngOnInit(): void {
    // dynamic impact copy
    this.http.get<EclipseImpact>(this.impactUrl).subscribe({
      next: data => this.impacts = data,
      error: () => this.impacts = { signs: {} }
    });
    this.recompute();
  }
  ngOnChanges(_: SimpleChanges): void { this.recompute(); }
  private recompute() { this.computeNextSolar(); this.computeNextLunar(); }

  // Labels / formatting
  dateWithWeekday(d?: Date){ return d ? d.toLocaleDateString(undefined,{ weekday:'short', day:'2-digit', month:'short' }) : '—'; }
  timeShort(d?: Date){ return d ? d.toLocaleTimeString(undefined,{ hour:'2-digit', minute:'2-digit', hour12:false }) : '—'; }

  get solarKindLabel() { const k = this.solar()?.kind; return k ? k[0].toUpperCase()+k.slice(1) : '—'; }
  get lunarKindLabel() { const k = this.lunar()?.kind; return k ? k[0].toUpperCase()+k.slice(1) : '—'; }

  get solarPhaseLabel() {
    const k = this.solar()?.kind;
    return k === 'total' ? 'Totality' : (k === 'annular' ? 'Annularity' : 'Partial');
  }
  get solarCentralLabel() {
    const k = this.solar()?.kind;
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

  // simple offsets for visuals
  get solarMoonOffset(): number {
    const ob = this.solar()?.obscuration ?? 0;
    return ob * 28 - 6;
  }
  get lunarShadowOffset(): number {
    const k = this.lunar()?.kind;
    if (k === 'total')   return 0;
    if (k === 'partial') return 16;
    return 30;
  }
  get solarMoonOffsetScaled()  { return this.solarMoonOffset * this.scale; }
  get lunarShadowOffsetScaled(){ return this.lunarShadowOffset * this.scale; }

  // durations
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

  // visibility lines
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

  // dynamic impact copy
  get solarImpact(): string {
    const k = (this.solar()?.kind ?? 'partial') as SolarKind;
    const signKey = (this.sign || '').toLowerCase();
    const bySign = this.impacts?.signs?.[signKey];
    return bySign?.solar?.[k] ||
      'General note: energy shifts can heighten awareness and invite gentle course-corrections.';
  }
  get lunarImpact(): string {
    const k = (this.lunar()?.kind ?? 'partial') as LunarKind;
    const signKey = (this.sign || '').toLowerCase();
    const bySign = this.impacts?.signs?.[signKey];
    return bySign?.lunar?.[k] || '';
  }

  // helpers to coerce Astronomy times -> JS Date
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
