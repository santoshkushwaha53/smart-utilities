import { Component, Input, Output, EventEmitter, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { IonIcon } from '@ionic/angular/standalone';
import { AppContextService } from '../../app/services/app-context.service';

@Component({
  standalone: true,
  selector: 'app-header',
  imports: [CommonModule, RouterLink, IonIcon],
  styles: [`
    /* ===== Keep everything on ONE ROW ===== */
    .header{
      display:flex !important;
      align-items:center;
      justify-content:space-between; /* left block | right cluster */
      gap:16px;
      padding:14px 18px 10px;
      flex-wrap:nowrap !important;   /* never wrap */
      min-width:0;
    }

    /* left/user block */
    .user{ flex:1 1 auto; min-width:0; }
    .user-row{ display:flex; align-items:center; gap:8px; }

    .title.clicky{
      margin:0; font-size:26px; font-weight:800; letter-spacing:.2px;
      color:#eef7ff !important; text-shadow:0 1px 2px rgba(0,0,0,.55);
      cursor:pointer;
    }

    .back-inline{ font-size:22px; color:#fff; opacity:.95; cursor:pointer; }

    /* Zodiac line — ensure text is visible on dark bg */
    .zodiacs{
      display:flex; gap:14px; font-size:13px; white-space:nowrap;
      color:#eaf2ff;                         /* <— make text light */
      text-shadow:0 1px 2px rgba(0,0,0,.45); /* subtle readability */
      opacity:1;                             /* ensure not faded */
    }
    .zodiacs span{ display:inline-flex; align-items:center; gap:6px; color:#eaf2ff; }
    .zodiacs span ion-icon{ color:#f2d79b; } /* gold icons stay */

    /* ------ RIGHT CLUSTER: toggle + icons (stays together) ------ */
    .right-cluster{
      display:flex;
      align-items:center;
      gap:12px;
      flex:0 0 auto;           /* fixed width cluster */
      white-space:nowrap;
      min-width: max-content;  /* never collapse */
    }

    /* pill toggle */
    .toggle-container{
      display:inline-flex; align-items:center; gap:4px; padding:4px;
      border-radius:28px;
      background:rgba(255,255,255,.08);
      border:1px solid rgba(255,255,255,.14);
      box-shadow:inset 0 0 0 1px rgba(255,255,255,.06);
      backdrop-filter:blur(10px) saturate(140%);
      flex:0 0 auto;
    }
    .toggle-btn{
      border:0; padding:8px 16px; border-radius:22px; background:transparent;
      font-size:13px; font-weight:700; color:rgba(255,255,255,.85);
      cursor:pointer; transition:background .2s, box-shadow .2s, color .2s, transform .1s;
      white-space:nowrap; text-transform:none;
    }
    .toggle-btn.active{
      color:#fff; /* was #111, which looked black on dark */
      background:linear-gradient(45deg,#60a5fa,#a855f7);
      box-shadow:0 4px 14px rgba(96,165,250,.35);
    }

    /* icons next to toggle */
    .header-right{
      display:flex; align-items:center; gap:12px;
      flex:0 0 auto;
    }
    .header-icon{
      width:40px; height:40px; border-radius:999px; display:grid; place-items:center;
      background:rgba(255,255,255,.08);
      border:1px solid rgba(255,255,255,.16);
      box-shadow:0 6px 16px rgba(0,0,0,.25), inset 0 0 0 1px rgba(255,255,255,.06);
      backdrop-filter:blur(8px);
      color:#eaf2ff; cursor:pointer; transition:transform .15s, background .2s, box-shadow .2s;
    }
    .header-icon:hover{ transform:translateY(-1px); background:rgba(255,255,255,.12); }
    .diamond-icon{
      background:radial-gradient(120% 120% at 30% 20%,#FFD66E,#F59E0B 60%);
      border:1px solid rgba(255,255,255,.18);
      box-shadow:0 6px 18px rgba(251,191,36,.35), inset 0 0 0 1px rgba(255,255,255,.08);
      color:#111;
    }

    /* Fallback in case any global rules override color */
    :host ::ng-deep .zodiacs,
    :host ::ng-deep .zodiacs span { color:#eaf2ff !important; }

    /* guard against any global grid/header rules */
    :host ::ng-deep .header{ display:flex !important; flex-wrap:nowrap !important; }
  `],
  template: `
<div class="header">
  <!-- LEFT: profile -->
  <div class="user">
    <div class="user-row">
      <h2 class="title clicky" autoContrast (click)="goProfile()">
        {{ m().username }}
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

  <!-- RIGHT: toggle + icons (locked together) -->
  <div class="right-cluster">
    <div class="toggle-container">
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
      <div class="header-icon diamond-icon" (click)="onPremium()">
        💎
      </div>
    </div>
  </div>
</div>
  `
})
export class HeaderComponent {
  private ctx = inject(AppContextService);
  private router = inject(Router);

  @Input() showBack = false;
  @Input() systemAstro: 'western' | 'vedic' = 'western';

  @Output() toggleSystem = new EventEmitter<'western'|'vedic'>();
  @Output() premiumClick = new EventEmitter<void>();
  @Output() back = new EventEmitter<Event>();
  @Output() profile = new EventEmitter<void>();

  m = computed(() => this.ctx.headerModel());

  onToggle(sys: 'western'|'vedic') { this.toggleSystem.emit(sys); }

  onOpenSettings() { 
    this.router.navigateByUrl('/settings');
  }

  onPremium() { this.premiumClick.emit(); }

  go(url: string) { this.router.navigateByUrl(url); }

  goBack(ev?: Event) {
    ev?.stopPropagation();
    this.back.emit(ev);
    if (window.history.length > 1) history.back();
    else this.router.navigateByUrl('/home');
  }

  goProfile() {
    this.profile.emit();
    const usertype = localStorage.getItem('Reqform_Landing');
    if (usertype === 'Y') {
      localStorage.setItem('allow_guest_details', '1');
      this.router.navigateByUrl('/zodiac');
    } else {
      this.router.navigateByUrl('/details');
    }
  }
}
