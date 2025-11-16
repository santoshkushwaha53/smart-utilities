import { Component, Input, Output, EventEmitter, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { IonIcon, IonItem, IonModal, IonButton } from '@ionic/angular/standalone';
import { AppContextService } from '../../app/services/app-context.service';

import { addIcons } from 'ionicons';
import {
  settingsOutline,
  chevronBackOutline,
  sunnyOutline,
  moonOutline,
  trendingUpOutline,
  closeOutline
} from 'ionicons/icons';

@Component({
  standalone: true,
  selector: 'app-header',
  imports: [CommonModule, RouterLink, IonIcon, IonItem, IonModal, IonButton],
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
  `],
  template: `
<div class="header">
  <!-- LEFT: profile + mini zodiac -->
  <div class="user">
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
    <div class="toggle-container" *ngIf="showSystemToggle">
      <button class="toggle-btn"
              [class.active]="systemAstro==='western'"
              (click)="onToggle('western')">Western</button>
      <button class="toggle-btn"
              [class.active]="systemAstro==='vedic'"
              (click)="onToggle('vedic')">Vedic</button>
    </div>

    <div class="header-right">
      <div class="header-icon" (click)="onOpenSettings()">
        <ion-icon name="settings-outline"></ion-icon>
      </div>

      <!-- Diamond => open premium modal -->
      <ion-item button class="menu-item" (click)="openPremium($event)">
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

  @Input() showBack = false;
  @Input() systemAstro: 'western' | 'vedic' = 'western';
  // 👇 NEW: control visibility of Western/Vedic toggle
  @Input() showSystemToggle = true;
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
      'close-outline': closeOutline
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
}
