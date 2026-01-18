import { Component, Input, Output, EventEmitter, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { IonIcon, IonItem, IonModal, IonButton } from '@ionic/angular/standalone';
import { AppContextService } from '../../app/services/app-context.service';
import { SubscriptionService } from 'src/app/services/subscription';
import { AsyncPipe, DecimalPipe, NgIf } from '@angular/common';
import { map } from 'rxjs/operators';
import { addIcons } from 'ionicons';
import {
  settingsOutline,
  chevronBackOutline,
  sunnyOutline,
  moonOutline,
  trendingUpOutline,
  closeOutline,
  gridOutline,chatbubblesOutline,cashOutline, chevronForwardOutline,sparklesOutline
} from 'ionicons/icons';
addIcons({ gridOutline });
@Component({
  standalone: true,
  selector: 'app-header',
 imports: [CommonModule, RouterLink, IonIcon, IonItem, IonModal, IonButton, NgIf, AsyncPipe, DecimalPipe],

  styles: [`
/* ===== HEADER BAR (unchanged layout logic) ===== */
.header{
  display:flex !important;
  align-items:center;
  gap:10px;
  padding:6px 8px;
  flex-wrap:nowrap !important;
  min-width:0;
}
.user{ flex:1 1 auto; min-width:0; }
.user-row{ display:flex; align-items:center; gap:6px; min-width:0; }

.title.clicky{
  flex:1 1 auto;
  min-width:0;
  overflow:hidden;
  text-overflow:ellipsis;
  white-space:nowrap;
  margin:0;
  font-size:clamp(14px,4.4vw,18px);
  font-weight:600;
  letter-spacing:.15px;
  color:#ffffff !important;
  text-shadow:0 1px 2px rgba(0,0,0,.55);
  cursor:pointer;
  text-transform:lowercase;
}
.title.clicky::first-letter{ text-transform:uppercase; }

.back-inline{
  font-size:20px;
  color:#fff;
  opacity:.95;
  cursor:pointer;
}

.zodiacs{
  display:flex;
  gap:12px;
  font-size:13px;
  white-space:nowrap;
  color:#eaf2ff;
  text-shadow:0 1px 2px rgba(0,0,0,.45);
  opacity:1;
}
.zodiacs span{
  display:inline-flex;
  align-items:center;
  gap:6px;
  color:#eaf2ff;
}
.zodiacs span ion-icon{ color:#f2d79b; }

/* right side cluster */
.right-cluster{
  display:flex;
  align-items:center;
  gap:6px;
  flex:0 1 auto;
  white-space:nowrap;
  min-width:max-content;
  margin-left:auto;
  justify-content:flex-end;
}

/* system toggle (‘Western’ / ‘Vedic’) */
.toggle-container{
  display:inline-flex;
  align-items:center;
  gap:4px;
  padding:3px;
  border-radius:28px;
  background:rgba(255,255,255,.08);
  border:1px solid rgba(255,255,255,.14);
  box-shadow:inset 0 0 0 1px rgba(255,255,255,.06);
  backdrop-filter:blur(10px) saturate(140%);
  flex:0 1 auto;
  min-width:0;
}
.toggle-btn{
  border:0;
  padding:6px 10px;
  border-radius:22px;
  background:transparent;
  font-size:12.5px;
  font-weight:700;
  color:rgba(255,255,255,.88);
  cursor:pointer;
  transition:background .2s, box-shadow .2s, color .2s, transform .1s;
  white-space:nowrap;
}
.toggle-btn.active{
  color:#fff;
  background:linear-gradient(45deg,#60a5fa,#a855f7);
  box-shadow:0 4px 14px rgba(96,165,250,.35);
}

/* small icon chips on the right */
.header-right{
  display:flex;
  align-items:center;
  gap:6px;
  flex:0 0 auto;
}
.header-icon{
  width:38px;
  height:38px;
  border-radius:999px;
  display:grid;
  place-items:center;
  background:rgba(255,255,255,.08);
  border:1px solid rgba(255,255,255,.16);
  box-shadow:
    0 6px 16px rgba(0,0,0,.25),
    inset 0 0 0 1px rgba(255,255,255,.06);
  backdrop-filter:blur(8px);
  color:#eaf2ff;
  cursor:pointer;
  transition:transform .15s, background .2s, box-shadow .2s;
}
.header-icon:hover{
  transform:translateY(-1px);
  background:rgba(255,255,255,.12);
}
.diamond-icon{
  background:
    radial-gradient(120% 120% at 30% 20%,#FFD66E,#F59E0B 60%);
  border:1px solid rgba(255,255,255,.18);
  box-shadow:
    0 6px 18px rgba(251,191,36,.35),
    inset 0 0 0 1px rgba(255,255,255,.08);
  color:#111;
}

/* IonItem wrapper around the diamond */
.menu-item{
  --padding-start:0;
  --inner-padding-end:0;
  --background:transparent;
  --min-height:auto;
  padding:0;
  margin:0;
  border-radius:999px;
}
.menu-item::part(native){ padding:0; }

/* guard to fight global styles */
:host ::ng-deep .zodiacs,
:host ::ng-deep .zodiacs span { color:#eaf2ff !important; }
:host ::ng-deep .header{ display:flex !important; flex-wrap:nowrap !important; }

/* tighter for tiny screens */
@media (max-width:375px){
  .header{ gap:8px; }
  .toggle-container{
    transform:scale(.92);
    transform-origin:right center;
  }
  .header-icon{
    width:36px;
    height:36px;
  }
  .toggle-btn{
    font-size:12px;
    padding:6px 9px;
  }
}
@media (max-width:350px){
  .toggle-container{ transform:scale(.86); }
  .title.clicky{ font-size:clamp(13px,4vw,16px); }
}

/* ===== COSMIC PREMIUM MODAL THEME ===== */

/* whole modal overlay body */
.premium-overlay{
  display:flex;
  align-items:center;
  justify-content:center;
  width:100%;
  height:100%;
  padding:24px 20px;
  background:
    radial-gradient(circle at 50% 20%, rgba(14,19,40,.65) 0%, rgba(3,6,18,.85) 60%, rgba(0,0,0,.9) 100%);
  backdrop-filter:blur(6px) brightness(.9) saturate(140%);
  color:#eaf2ff;
}

/* glass cosmic card */
.pm-card{
  position:relative;
  width:100%;
  max-width:360px;
  border-radius:24px;
  padding:20px 20px 16px;
  background:
    radial-gradient(140% 100% at -10% -10%, rgba(96,165,250,.18) 0%, rgba(15,23,42,0) 60%),
    radial-gradient(160% 120% at 110% 10%, rgba(168,85,247,.16) 0%, rgba(0,0,0,0) 60%),
    linear-gradient(180deg, rgba(18,24,48,.92) 0%, rgba(8,12,32,.92) 60%, rgba(5,8,22,.96) 100%);
  box-shadow:
    0 32px 64px rgba(0,0,0,.9),
    0 0 60px rgba(96,165,250,.28),
    0 0 120px rgba(168,85,247,.22);
  border:1px solid rgba(255,255,255,.16);
  box-sizing:border-box;
  color:#eaf2ff;
  font-family:inherit;
}

/* faint inner border glow ring */
.pm-card::after{
  content:"";
  position:absolute;
  inset:0;
  border-radius:24px;
  pointer-events:none;
  box-shadow:
    0 0 40px rgba(56,189,248,.25),
    0 0 80px rgba(99,102,241,.25);
  mix-blend-mode:screen;
  opacity:.4;
}

/* close button floating in corner */
.pm-close-btn{
  position:absolute;
  top:16px;
  right:16px;
  width:40px;
  height:40px;
  border-radius:14px;
  display:grid;
  place-items:center;
  background:rgba(12,18,40,.6);
  border:1px solid rgba(255,255,255,.18);
  box-shadow:
    0 18px 28px rgba(0,0,0,.8),
    inset 0 0 0 1px rgba(255,255,255,.08);
  color:#cfe3ff;
  backdrop-filter:blur(8px) saturate(160%);
  font-size:18px;
}

/* headline + subcopy */
.pm-headline{
  font-size:20px;
  font-weight:800;
  line-height:1.2;
  color:#fff;
  text-align:left;
  padding-right:48px; /* room for close pill */
  display:flex;
  flex-direction:column;
  gap:8px;
}

.pm-title{
  font-size:20px;
  font-weight:800;
  line-height:1.2;
  background:linear-gradient(90deg,#fff 0%,#9fc5ff 40%,#a78bfa 80%);
  -webkit-background-clip:text;
  color:transparent;
  text-shadow:0 2px 4px rgba(0,0,0,.6);
}

.pm-intro{
  font-size:14px;
  color:#cfe3ff;
  opacity:.9;
}

/* feature list */
.pm-list-wrap{
  margin-top:16px;
  background:rgba(255,255,255,.03);
  border:1px solid rgba(255,255,255,.08);
  border-radius:16px;
  padding:12px 14px;
  box-shadow:
    inset 0 0 20px rgba(96,165,250,.08),
    0 20px 40px rgba(0,0,0,.8);
}
.pm-list-head{
  font-size:14px;
  font-weight:600;
  color:#9fc5ff;
  margin-bottom:8px;
  text-shadow:0 1px 2px rgba(0,0,0,.8);
}
.pm-list{
  list-style:none;
  padding:0;
  margin:0;
  display:grid;
  gap:6px;
  font-size:14px;
  line-height:1.4;
  color:#eaf2ff;
}
.pm-list li{
  display:flex;
  align-items:flex-start;
  gap:8px;
}
.pm-bullet{
  font-size:12px;
  line-height:20px;
  min-width:20px;
  height:20px;
  border-radius:6px;
  background:linear-gradient(135deg,#34d399 0%,#38bdf8 50%,#6366f1 100%);
  color:#0a1024;
  font-weight:800;
  display:flex;
  align-items:center;
  justify-content:center;
  box-shadow:0 6px 16px rgba(0,0,0,.6),0 0 8px rgba(99,102,241,.55);
}

/* price / terms */
.pm-price-row{
  margin-top:16px;
  font-size:15px;
  color:#fff;
  font-weight:600;
  text-shadow:0 1px 2px rgba(0,0,0,.7);
}
.pm-small{
  font-size:14px;
  color:#cfe3ff;
  margin-top:4px;
  opacity:.85;
}

/* CTA buttons */
.pm-actions{
  margin-top:20px;
  display:grid;
  gap:12px;
}

/* gradient primary CTA */
.pm-buy-btn{
  width:100%;
  border-radius:16px;
  padding:14px 16px;
  text-align:center;
  font-size:15px;
  font-weight:800;
  letter-spacing:.03em;
  color:#fff;
  border:1px solid rgba(255,255,255,.22);
  background:linear-gradient(90deg,#34d399 0%,#38bdf8 45%,#6366f1 100%);
  box-shadow:
    0 16px 32px rgba(99,102,241,.4),
    0 0 20px rgba(56,189,248,.55),
    0 0 60px rgba(16,185,129,.4);
}
.dash-icon{
  color: #ffffff !important;   /* white */
  font-size: 22px;
}

/* outline secondary CTA */
.pm-later-btn{
  width:100%;
  border-radius:16px;
  padding:14px 16px;
  text-align:center;
  font-size:15px;
  font-weight:700;
  letter-spacing:.02em;
  background:rgba(255,255,255,.03);
  border:1px solid rgba(148,163,184,.45);
  color:#8fa5ff;
  box-shadow:
    inset 0 0 20px rgba(15,23,42,.8),
    0 12px 24px rgba(0,0,0,.8);
}

/* restore link */
.pm-restore{
  margin-top:8px;
  font-size:14px;
  color:#7ab4ff;
  font-weight:600;
  text-align:left;
  text-decoration:underline;
  text-underline-offset:3px;
  cursor:pointer;
}

/* tighten on very small */
@media (max-width:370px){
  .pm-card{ max-width:340px; padding:18px 16px 16px; }
  .pm-close-btn{
    top:12px;
    right:12px;
    width:36px;
    height:36px;
    border-radius:12px;
    font-size:16px;
  }
  .pm-title{ font-size:19px; }
}
.astro-header{
 position: relative;
  overflow: hidden;
  padding: 2px 2px;
  display: flex;
  align-items: center;
  justify-content: space-between;   /* ✅ left + right */
  gap: 0px;

  /* cosmic gradient */
  background: radial-gradient(120% 140% at 15% 0%, #3b2a68 0%, #22163f 45%, #160e2c 100%);
  color: #fff;
}

/* stars layer */
.astro-stars{
  position: absolute;
  inset: 0;
  opacity: 0.55;
  pointer-events: none;
  background:
    radial-gradient(1px 1px at 10% 20%, rgba(255,255,255,.9) 99%, transparent 100%),
    radial-gradient(1px 1px at 22% 65%, rgba(255,255,255,.8) 99%, transparent 100%),
    radial-gradient(1px 1px at 35% 35%, rgba(255,255,255,.75) 99%, transparent 100%),
    radial-gradient(1px 1px at 48% 18%, rgba(255,255,255,.8) 99%, transparent 100%),
    radial-gradient(1px 1px at 62% 42%, rgba(255,255,255,.7) 99%, transparent 100%),
    radial-gradient(1px 1px at 74% 22%, rgba(255,255,255,.85) 99%, transparent 100%),
    radial-gradient(1px 1px at 86% 58%, rgba(255,255,255,.7) 99%, transparent 100%),
    radial-gradient(1px 1px at 92% 30%, rgba(255,255,255,.9) 99%, transparent 100%);

  /* subtle vignette */
  mask-image: radial-gradient(120% 120% at 50% 40%, #000 55%, transparent 100%);
}

/* content over stars */
.astro-left{
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;                     /* ✅ allows truncation */
  flex: 1 1 auto;                   /* ✅ left takes remaining space */
}

.astro-right{
  position: relative;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 auto;                   /* ✅ never stretch */
  min-width: max-content;           /* ✅ keep right compact */
}

.astro-badge{
  width: 44px;
  height: 44px;
  border-radius: 999px;
  display: grid;
  place-items: center;

  background: radial-gradient(120% 120% at 30% 20%, #ff7bd6 0%, #b85cff 55%, #6a3aff 100%);
  box-shadow: 0 10px 22px rgba(0,0,0,.28);
}

.sparkle{
  width: 22px;
  height: 22px;
  fill: #fff;
  opacity: .95;
}

.astro-text{ min-width: 0; }
.astro-title{
  font-size: 18px;
  font-weight: 800;
  line-height: 1;
  letter-spacing: .2px;
}
.astro-subtitle{
  margin-top: 4px;
  font-size: 13px;
  color: rgba(255,255,255,.75);
}

/* Points pill */
.points-pill{
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px;
  border-radius: 999px;

  background: rgba(0,0,0,.18);
  border: 1px solid rgba(255, 210, 90, .55);
  box-shadow: inset 0 0 0 1px rgba(255,255,255,.06);
  backdrop-filter: blur(6px);

  flex: 0 0 auto;         /* ✅ do not stretch */
  max-width: 210px;       /* ✅ important */
}

.pill-text{
  min-width: 0;
}

.pill-points{
  display: flex;
  align-items: baseline;
  gap: 6px;
  white-space: nowrap;    /* ✅ keep number in one line */
}

.pill-label{
  white-space: nowrap;    /* ✅ keep hint in one line */
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 150px;       /* ✅ prevents header break */
}


/* responsive safety */
@media (max-width: 360px){
  .astro-title{ font-size: 18px; }
  .points-pill{ padding: 9px 12px; }
}
.chat-icon{
  font-size: 26px;        /* try 24–30 */
  color: #ffffff;
}
.points-pill.clickable{
  cursor: pointer;
  transition: transform .15s ease, background .2s ease, box-shadow .2s ease;
}
.points-pill.clickable:hover{
  transform: translateY(-1px);
  background: rgba(0,0,0,.22);
}

/* coin icon */
.pill-coin{
  font-size: 18px;
  color: #ffd35a;
  filter: drop-shadow(0 10px 18px rgba(255,211,90,.25));
}

/* number + unit */
.pill-unit{
  margin-left: 6px;
  font-size: 12px;
  font-weight: 800;
  letter-spacing: .02em;
  color: rgba(255, 210, 90, .95);
}

/* right arrow */
.pill-arrow{
  font-size: 16px;
  color: rgba(255,255,255,.75);
  margin-left: 6px;
}

/* zero state emphasis (optional) */
.points-pill:has(.pill-points){
  /* keep as is */
}
.pill-status{
  margin-top: 3px;
  display: flex;
  align-items: center;
  gap: 8px;
}

/* Upgrade chip */
.upgrade-chip{
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 900;
  letter-spacing: .02em;

  background: linear-gradient(90deg, rgba(255,211,90,.22), rgba(168,85,247,.18));
  border: 1px solid rgba(255,211,90,.55);
  color: rgba(255, 230, 165, .98);
  white-space: nowrap;
}

.up-ic{
  font-size: 14px;
  color: #ffd35a;
}

/* Ready chip */
.ok-chip{
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 900;

  background: rgba(34,197,94,.14);
  border: 1px solid rgba(34,197,94,.35);
  color: rgba(200,255,220,.92);
  white-space: nowrap;
}

.ok-dot{
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: #22c55e;
  box-shadow: 0 0 12px rgba(34,197,94,.55);
}

  `],
  template: `
<div class="astro-header">
  <!-- tiny stars layer -->
   <ion-icon name="chatbubbles-outline" class="chat-icon" routerLink="/astro-chat" *ngIf="showChat"></ion-icon>

  <div class="astro-stars"></div>

  <div class="astro-left">
    <div class="astro-badge">
      <!-- sparkle icon (svg) -->
      <svg viewBox="0 0 24 24" class="sparkle" aria-hidden="true">
        <path d="M12 2l1.2 4.2L17.4 8 13.2 9.2 12 13.4 10.8 9.2 6.6 8l4.2-1.8L12 2z"/>
        <path d="M19 12l.7 2.4 2.3.6-2.3.6L19 18l-.7-2.4-2.3-.6 2.3-.6L19 12z"/>
        <path d="M5 13l.6 2.1 2 .5-2 .5L5 18l-.6-2-2-.6 2-.6L5 13z"/>
      </svg>
    </div>

    <div class="astro-text">
      <div class="astro-title">SohumAstroAI</div>
      <div class="astro-subtitle">Your cosmic guide</div>
    </div>
  </div>


  <!-- LEFT: profile + mini zodiac -->
  <div class="user" *ngIf="showProfile">
    <div class="user-row">
      <h2 class="title clicky" autoContrast (click)="goProfile()">
        {{ m().username | titlecase }}
      </h2>

      <ion-icon *ngIf="showBack"
        name="chevron-back-outline"
        class="back-inline"
        role="button"
        (click)="goBack($event)">
      </ion-icon>
    </div>

    <div class="zodiacs">
      <span><ion-icon name="sunny-outline"></ion-icon> {{ m().sun }}</span>
      <span><ion-icon name="moon-outline"></ion-icon> {{ m().moon }}</span>
      <span><ion-icon name="trending-up-outline"></ion-icon> {{ m().rising }}</span>
    </div>
  </div>

  <!-- RIGHT: system toggle + icons -->
  <div class="right-cluster">
    <!-- <div class="toggle-container" *ngIf="showSystemToggle">
      <button class="toggle-btn"
              [class.active]="systemAstro==='western'"
              (click)="onToggle('western')">Western</button>
      <button class="toggle-btn"
              [class.active]="systemAstro==='vedic'"
              (click)="onToggle('vedic')">Vedic</button>
    </div> -->
    <!-- <div class="toggle-container" *ngIf="showSystemToggle">
      <button class="toggle-btn"
              
              (click)="openBirthChart($event)">+ BirthChart</button>
      
    </div> -->
     <div class="astro-right">
  <div class="points-pill clickable" (click)="goPremium()">
    <ion-icon name="cash-outline" class="pill-coin"></ion-icon>

    <div class="pill-text">
      <div class="pill-points">
        {{ (((pointsBalance$ | async) ?? 0) | number) }}
        <span class="pill-unit">Coins</span>
      </div>

        <!-- <div class="pill-status">
      <ng-container *ngIf="isLow$ | async; else okState">
        <span class="upgrade-chip">
          <ion-icon name="sparkles-outline" class="up-ic"></ion-icon>
          Upgrade
        </span>
      </ng-container>

      <ng-template #okState>
        <span class="ok-chip">
          <span class="ok-dot"></span>
          Ready
        </span>
      </ng-template>
    </div> -->
    </div>

    <ion-icon name="chevron-forward-outline" class="pill-arrow"></ion-icon>
  </div>

  <ion-icon name="grid-outline" class="dash-icon" routerLink="/home" *ngIf="showDashbord"></ion-icon>

  <div class="header-right" *ngIf="showSettings">
      <div class="header-icon" (click)="onOpenSettings()">
        <ion-icon name="settings-outline"></ion-icon>
      </div>
<!-- <ion-item routerLink="/home">
  <ion-icon slot="start" name="grid-outline"></ion-icon>

</ion-item> -->




      <!-- Diamond => open premium modal -->
      <ion-item button class="menu-item" (click)="openPremium($event)" *ngIf="showPremimum">
        <div class="header-icon diamond-icon" title="Premium">
          💎
        </div>
      </ion-item>
    </div>
  </div>
</div>

<!-- ===== COSMIC PREMIUM MODAL ===== -->
<ion-modal [isOpen]="premiumOpen" (didDismiss)="premiumOpen=false">
  <ng-template>
    <div class="premium-overlay">
      <div class="pm-card">

        <button class="pm-close-btn" type="button" (click)="premiumOpen=false">
          <ion-icon name="close-outline"></ion-icon>
        </button>

        <div class="pm-headline">
          <div class="pm-title">Go Premium</div>
          <div class="pm-intro">Unlock deeper guidance, no ads, and AI-powered insights tuned to you.</div>
        </div>

        <div class="pm-list-wrap">
          <div class="pm-list-head">You’ll get:</div>
          <ul class="pm-list">
            <li><span class="pm-bullet">★</span><span>Ad-free experience</span></li>
            <li><span class="pm-bullet">AI</span><span>Deeper insights & analysis</span></li>
            <li><span class="pm-bullet">♥</span><span>Compatibility charts & chemistry</span></li>
            <li><span class="pm-bullet">☉</span><span>Weekly transit reports & alerts</span></li>
          </ul>
        </div>

        <div class="pm-price-row">$9.99/month</div>
        <div class="pm-small">Cancel anytime</div>

        <div class="pm-actions">
          <button class="pm-buy-btn" (click)="goPremium()">GET PREMIUM</button>
          <button class="pm-later-btn" (click)="premiumOpen=false">MAYBE LATER</button>
        </div>

        <div class="pm-restore">Restore Purchases</div>
      </div>
    </div>
  </ng-template>
</ion-modal>
  `
})
export class HeaderComponent {
  private ctx = inject(AppContextService);
  private router = inject(Router);
private subs = inject(SubscriptionService);

  pointsBalance$ = this.subs.pointsBalance$;
// define your premium cost threshold (example: 20)
premiumCost = 20;

isLow$ = this.pointsBalance$.pipe(
  map(b => (b ?? 0) < this.premiumCost)
);
  async ngOnInit() {
    await this.subs.ensureFresh(60_000);
  }
  @Input() showBack = false;
  @Input() systemAstro: 'western' | 'vedic' = 'western';
  // 👇 NEW: control visibility of Western/Vedic toggle
  @Input() showSystemToggle = false;
  @Input() showChat= true;
  @Input() showDashbord = false;
    @Input() showPremimum = false;
    @Input() showSettings = true;
      @Input() showProfile= false;
  @Output() toggleSystem = new EventEmitter<'western'|'vedic'>();
  @Output() premiumClick = new EventEmitter<void>();
  @Output() back = new EventEmitter<Event>();
  @Output() profile = new EventEmitter<void>();

  premiumOpen = false;

  m = computed(() => this.ctx.headerModel());

  constructor() {
    addIcons({
      'settings-outline': settingsOutline,
      'chevron-back-outline': chevronBackOutline,
      'sunny-outline': sunnyOutline,
      'moon-outline': moonOutline,
      'trending-up-outline': trendingUpOutline,
      'close-outline': closeOutline,
       'chatbubbles-outline': chatbubblesOutline ,
       'cash-outline': cashOutline,
'chevron-forward-outline': chevronForwardOutline,
'sparkles-outline': sparklesOutline,


    });
  }

  onToggle(sys: 'western'|'vedic') { this.toggleSystem.emit(sys); }

  onOpenSettings() {
    this.router.navigateByUrl('/settings');
  }

  openPremium(ev?: Event) {
    ev?.stopPropagation();
    this.premiumClick.emit(); // keep external hook
    this.premiumOpen = true;
  }

  goPremium() {
    this.premiumOpen = false;
    this.router.navigateByUrl('/subscriptions');
  }

  goBack(ev?: Event) {
    ev?.stopPropagation();
    this.back.emit(ev);
    if (window.history.length > 1) {
      history.back();
    } else {
      this.router.navigateByUrl('/home');
    }
  }

  goProfile() {
    this.profile.emit();
    // const usertype = localStorage.getItem('Reqform_Landing');
    // if (usertype === 'Y') {
    //   localStorage.setItem('details', '1');
    //   //this.router.navigateByUrl('/zodiac');
    // } else {
    //   this.router.navigateByUrl('/details');
    // }
    this.router.navigateByUrl('/details');
  }
  openBirthChart(ev?: Event) {
    ev?.stopPropagation();
    this.router.navigateByUrl('/birth-chart-viewer');
  }
}
