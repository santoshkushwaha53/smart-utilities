import { Component, Input, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, Router } from '@angular/router';
import { IonIcon } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { AuthService } from '../../app/services/auth.service';
import { AuthSessionService } from '../../app/services/auth-session.service';

import {
  sparklesOutline,
  chatbubbleEllipsesOutline,
  bookOutline,
  heartOutline,
  personOutline,
  menuOutline,
} from 'ionicons/icons';

@Component({
  standalone: true,
  selector: 'app-dock',
  imports: [CommonModule, RouterLink, IonIcon],
  template: `
    <nav class="dock" role="navigation" aria-label="Bottom navigation">
      <a class="dock-btn" [class.on]="active==='today'" routerLink="/home">
        <div class="icon-wrap">
          <ion-icon name="grid-outline"></ion-icon>
          <span class="label">Today</span>
        </div>
      </a>

      <a class="dock-btn" [class.on]="active==='ai'" routerLink="/astro-chat">
        <div class="icon-wrap">
          <ion-icon name="chatbubble-ellipses-outline"></ion-icon>
          <span class="badge">new</span>
          <span class="label">AI Advisors</span>
        </div>
      </a>

      <!-- ✅ Birth Chart: decide route by session birth_chart -->
      <a class="dock-btn" [class.on]="active==='readings'" (click)="openBirthChart($event)">
        <div class="icon-wrap">
          <ion-icon name="book-outline"></ion-icon>
          <span class="label">Birth Chart</span>
        </div>
      </a>

      <a class="dock-btn" [class.on]="active==='compat'" routerLink="/compatibility">
        <div class="icon-wrap">
          <ion-icon name="heart-outline"></ion-icon>
          <span class="label">Compatibility</span>
        </div>
      </a>

      <a class="dock-btn" [class.on]="active==='menu'" routerLink="/quick-menu">
        <div class="icon-wrap">
          <ion-icon name="menu-outline"></ion-icon>
          <span class="label">Menu</span>
        </div>
      </a>
    </nav>
  `,
  styles: [`
    :host { --dock-height: 92px; }

    .dock{
      position: fixed; left:0; right:0; bottom:0;
      height: var(--dock-height);
      padding: 10px 14px calc(12px + env(safe-area-inset-bottom)) 14px;
      display: grid; grid-template-columns: repeat(5,1fr); gap: 6px;
      background: rgba(6,14,32,.86);
      backdrop-filter: blur(10px) saturate(140%);
      border-top: 1px solid rgba(255,255,255,.08);
      z-index: 1000;
    }

    .dock-btn{
      position:relative;
      display:flex;
      align-items:center;
      justify-content:center;
      text-decoration:none;
      color:#cfe6ff;
      min-width: 0;
    }

    .icon-wrap{
      display:flex;
      flex-direction:column;
      align-items:center;
      justify-content:center;
      gap:4px;
      line-height:1.1;
      text-align:center;
    }

    .dock-btn ion-icon{
      font-size:30px;
      opacity:.95;
      transition: transform .2s ease, filter .2s ease;
    }

    .label{
      font-size:12px;
      font-weight:700;
      color:#eaf2ff;
      white-space:nowrap;
    }

    .dock-btn.on{
      color:#20e0c7;
    }
    .dock-btn.on ion-icon{
      transform: scale(1.12);
      filter: drop-shadow(0 0 6px rgba(32,224,199,.45));
    }

    .badge{
      position:absolute;
      top:-2px; right:-6px;
      font-size:9px; font-weight:700;
      background: linear-gradient(90deg,#ff5e5e,#ffb347);
      color:#fff;
      padding:2px 6px;
      border-radius:999px;
      line-height:1;
      box-shadow:0 2px 6px rgba(0,0,0,.25);
      pointer-events:none;
    }
  `]
})
export class DockComponent {
  @Input() active: 'today'|'ai'|'readings'|'compat'|'menu'|'chart' = 'today';

  private session = inject(AuthSessionService);

  constructor(
    private auth: AuthService,
    private router: Router
  ) {
    addIcons({
      'sparkles-outline': sparklesOutline,
      'chatbubble-ellipses-outline': chatbubbleEllipsesOutline,
      'book-outline': bookOutline,
      'heart-outline': heartOutline,
      'person-outline': personOutline,
      'menu-outline': menuOutline,
    });
  }

  // ✅ Reads birth chart type from session payload (profile/user/settings), supports snake_case + camelCase
private getBirthChartFromSession(): 'western' | 'vedic' {
  const s: any =
    (this.session as any).user?.()  ||
    null;

  const raw =
    // ✅ TOP-LEVEL (this is your case)
    s?.birth_chart ??
    'western';

  return String(raw).toLowerCase() === 'vedic' ? 'vedic' : 'western';
}

async openBirthChart(ev?: Event) {
  ev?.preventDefault();

  const chart = this.getBirthChartFromSession(); // ✅ now reads "vedic"
  const isWestern = chart === 'western';

  await this.router.navigateByUrl(isWestern ? '/birth-chart-viewer' : '/vedic');
}


}
