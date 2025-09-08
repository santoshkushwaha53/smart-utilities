import { Component, Input, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { IonIcon } from '@ionic/angular/standalone';
import { AppContextService } from '../../app/services/app-context.service';

@Component({
  standalone: true,
  selector: 'app-header',
  imports: [CommonModule, RouterLink, IonIcon],
  template: `
    <div class="header">
      <div class="user">
        <h2 class="title" (click)="goProfile()">
          {{ m().username }} <ion-icon name="chevron-forward-outline"></ion-icon>
        </h2>
        <div class="zodiacs">
          <span><ion-icon name="sunny-outline"></ion-icon> {{ m().sun }}</span>
          <span><ion-icon name="moon-outline"></ion-icon> {{ m().moon }}</span>
          <span><ion-icon name="trending-up-outline"></ion-icon> {{ m().rising }}</span>
        </div>
      </div>

      <div class="actions">
        <ion-icon name="chevron-back-outline" class="btn back"
                  *ngIf="showBack" (click)="goBack()"></ion-icon>

        <ion-icon name="settings-outline" class="btn" (click)="go(m().settingsLink)"></ion-icon>
        <ion-icon name="diamond-outline"  class="btn" (click)="go(m().premiumLink)"></ion-icon>
      </div>
    </div>
  `
    
})
export class HeaderComponent {
  private ctx = inject(AppContextService);
  private router = inject(Router);

  /** Optional override: show a back arrow on pages like ai-advice */
  @Input() showBack = false;

  // Model = global context (you can also add @Inputs to override parts if needed)
  m = computed(() => this.ctx.headerModel());

  go(url: string) { this.router.navigateByUrl(url); }
  goBack() { history.length > 1 ? history.back() : this.router.navigateByUrl('/home'); }
  goProfile() { this.router.navigateByUrl('/details'); }
}
