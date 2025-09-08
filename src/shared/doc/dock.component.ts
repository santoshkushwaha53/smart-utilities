import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular/standalone';

@Component({
  standalone: true,
  selector: 'app-dock',
  imports: [CommonModule, RouterLink, IonIcon],
  template: `
    <nav class="dock" role="navigation" aria-label="Bottom navigation">
      <a class="dock-btn" [class.on]="active==='today'" routerLink="/home">
        <ion-icon name="sparkles-outline"></ion-icon>
        <span>Today</span>
      </a>

      <a class="dock-btn" [class.on]="active==='ai'" routerLink="/ai-home">
        <ion-icon name="chatbubble-ellipses-outline"></ion-icon>
        <span>AI Advisors</span>
        <b class="badge">new</b>
      </a>

      <a class="dock-btn" [class.on]="active==='readings'" routerLink="/readings">
        <ion-icon name="book-outline"></ion-icon>
        <span>Readings</span>
      </a>

      <a class="dock-btn" [class.on]="active==='compat'" routerLink="/compatibility">
        <ion-icon name="heart-outline"></ion-icon>
        <span>Compatibility</span>
      </a>

      <a class="dock-btn" [class.on]="active==='chart'" routerLink="/birth-chart">
        <ion-icon name="planet-outline"></ion-icon>
        <span>Birth Chart</span>
      </a>
    </nav>
  `,
  styles: [`
    :host { --dock-height: 64px; }
    .dock{
      position: fixed; left:0; right:0; bottom:0;
      height: var(--dock-height);
      padding: 8px 16px calc(8px + env(safe-area-inset-bottom)) 16px;
      display: grid; grid-template-columns: repeat(5,1fr); gap: 8px;
      background: rgba(6,14,32,.82);
      backdrop-filter: blur(10px) saturate(140%);
      border-top: 1px solid rgba(255,255,255,.08);
      z-index: 1000;
    }
    .dock-btn{ position:relative; display:grid; place-items:center; gap:2px;
      color:#cfe6ff; text-decoration:none; font-size:11px; }
    .dock-btn ion-icon{ font-size:22px; opacity:.9; }
    .dock-btn.on{ color:#20e0c7; }
    .badge{ position:absolute; top:-2px; right:14px; font-size:9px;
      background:linear-gradient(90deg,#ff6b6b,#ffa94d); color:#101626;
      padding:2px 6px; border-radius:999px; }
  `]
})
export class DockComponent {
  @Input() active: 'today'|'ai'|'readings'|'compat'|'chart' = 'today';
}
