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
  gridOutline,          // 👈 added
} from 'ionicons/icons';

@Component({
  standalone: true,
  selector: 'app-dock',
  imports: [CommonModule, RouterLink, IonIcon],
  template: `
    <nav class="dock" role="navigation" aria-label="Bottom navigation">
      <div class="dock-inner">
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

        <!-- Birth Chart: decides based on session -->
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
      </div>
    </nav>
  `,
  styles: [`
    :host {
      --dock-height: 82px;
      display: block;
    }

    /* ===== ROOT BAR (safe-area aware, full width) ===== */
    .dock{
      position: fixed;
      left: 0;
      right: 0;
      bottom: 0;
      z-index: 1000;

      padding:
        6px 12px
        calc(8px + max(env(safe-area-inset-bottom, 0px), var(--ion-safe-area-bottom, 0px)));

      background: rgba(6,14,32,.94);
      backdrop-filter: blur(14px) saturate(150%);
      border-top: 1px solid rgba(255,255,255,.08);
    }

    /* Centered on big browsers, full width on phones */
    .dock-inner{
      max-width: 640px;
      margin: 0 auto;

      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 4px;

      min-height: var(--dock-height);
    }

    .dock-btn{
      position: relative;
      flex: 1 1 0;
      min-width: 0;

      display: flex;
      align-items: center;
      justify-content: center;

      text-decoration: none;
      color: #cfe6ff;
    }

    .icon-wrap{
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 4px;
      line-height: 1.1;
      text-align: center;
      min-width: 0;
    }

    .dock-btn ion-icon{
      font-size: 26px;
      opacity: .95;
      transition: transform .18s ease, filter .18s ease, color .18s ease;
    }

    .label{
      font-size: 11px;
      font-weight: 700;
      color: #eaf2ff;
      white-space: nowrap;
    }

    /* Active state */
    .dock-btn.on{
      color: #20e0c7;
    }
    .dock-btn.on ion-icon{
      transform: scale(1.12);
      filter: drop-shadow(0 0 6px rgba(32,224,199,.45));
    }

    .badge{
      position: absolute;
      top: 4px;
      right: 14px;
      font-size: 9px;
      font-weight: 800;
      text-transform: uppercase;
      background: linear-gradient(90deg,#ff5e5e,#ffb347);
      color: #fff;
      padding: 2px 6px;
      border-radius: 999px;
      line-height: 1;
      box-shadow: 0 2px 6px rgba(0,0,0,.3);
      pointer-events: none;
    }

    /* ===== Small screens tuning ===== */
    @media (max-width: 400px){
      .dock-inner{
        gap: 2px;
        min-height: 72px;
      }

      .dock-btn ion-icon{
        font-size: 24px;
      }

      .label{
        font-size: 10px;
      }
    }

    @media (max-width: 360px){
      .dock-inner{
        min-height: 68px;
      }

      .dock-btn ion-icon{
        font-size: 22px;
      }

      .label{
        font-size: 9.5px;
      }

      .badge{
        right: 10px;
      }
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
      'grid-outline': gridOutline,        // 👈 now registered
    });
  }

  private getBirthChartFromSession(): 'western' | 'vedic' {
    const s: any = (this.session as any).user?.() || null;
    const raw = s?.birth_chart ?? 'western';
    return String(raw).toLowerCase() === 'vedic' ? 'vedic' : 'western';
  }

  async openBirthChart(ev?: Event) {
    ev?.preventDefault();
    const chart = this.getBirthChartFromSession();
    const isWestern = chart === 'western';
    await this.router.navigateByUrl(isWestern ? '/birth-chart-viewer' : '/vedic');
  }
}
