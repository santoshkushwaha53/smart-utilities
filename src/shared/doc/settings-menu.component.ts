import { Component, EventEmitter, Output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonIcon } from '@ionic/angular/standalone';
import { Router } from '@angular/router';
import { AuthService } from '../../app/services/auth.service';

@Component({
  standalone: true,
  selector: 'app-settings-menu',
  imports: [CommonModule, IonIcon],
  styles: [`
    :host { position: fixed; inset: 0; z-index: 9999; }
    .backdrop {
      position: absolute; inset: 0;
      background: rgba(0,0,0,.45);
      backdrop-filter: blur(2px);
    }
    .panel {
      position: absolute; top: 0; right: 0; height: 100dvh;
      width: min(60vw, 200px);
    --background: none;
  background:
    //radial-gradient(140% 80% at 50% -10%, #2a0a5a 0%, #0a1130 35%, #070d24 100%),
    url('/assets/images/app-inner-bg.png') center/cover repeat;
  color: #fff;
 
      box-shadow: -10px 0 30px rgba(0,0,0,.35);
      transform: translateX(100%);
      animation: slideIn .22s ease-out forwards;
      display: flex; flex-direction: column;
    }
    @keyframes slideIn { to { transform: translateX(0); } }
    @keyframes slideOut { to { transform: translateX(100%); } }

    .head {
      display:flex; align-items:center; justify-content:space-between;
      padding: 16px 18px;
      /* themed “settings” chip look */
      background:
        radial-gradient(140% 80% at 50% -10%, #2a0a5a 0%, #0a1130 35%, #070d24 100%);
      border-bottom: 1px solid rgba(255,255,255,.12);
    }
    .head .ttl { font-size: 16px; font-weight: 600; letter-spacing:.3px }
    .head ion-icon { font-size: 22px; cursor: pointer; opacity:.9 }

    .list { padding: 6px 10px; overflow:auto; }
    .item {
      display:flex; align-items:center; gap:12px;
      padding: 12px 10px; border-radius: 12px; cursor:pointer;
      transition: background .15s ease;
    }
    .item:hover { background: rgba(255,255,255,.06); }
    .item ion-icon { font-size: 20px; opacity:.95 }
    .label { font-size: 15px; }

    .danger { color: #ffb4b4; }
  `],
  template: `
    <!-- backdrop (click to close) -->
    <div class="backdrop" (click)="close()"></div>

    <!-- drawer -->
    <div class="panel" #panel>
      <div class="head">
        <div class="ttl">
          <ion-icon name="settings-outline" style="vertical-align:-2px;margin-right:8px"></ion-icon>
          Settings
        </div>
        <ion-icon name="close-outline" (click)="close()"></ion-icon>
      </div>

      <div class="list">
        <div class="item" (click)="goto('/details')">
          <ion-icon name="person-outline"></ion-icon>
          <div class="label">Profile</div>
        </div>

        <div class="item" (click)="goto('/zodiac')">
          <ion-icon name="sparkles-outline"></ion-icon>
          <div class="label">My Zodiac</div>
        </div>

        <div class="item danger" (click)="doLogout()">
          <ion-icon name="log-out-outline"></ion-icon>
          <div class="label">Logout</div>
        </div>
      </div>
    </div>
  `
})
export class SettingsMenuComponent {
  @Output() closed = new EventEmitter<void>();

  private router = inject(Router);
  private auth   = inject(AuthService);

  close() {
    this.closed.emit();
  }

  async doLogout() {
    try {
      await this.auth.logout();      // works for guest or logged-in
      this.close();
      this.router.navigateByUrl('/landing'); // or '/home' if you prefer
    } catch {
      this.close();
    }
  }

  goto(url: string) {
    this.close();
    this.router.navigateByUrl(url);
  }
}
