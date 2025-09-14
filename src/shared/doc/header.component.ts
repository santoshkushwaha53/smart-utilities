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
    <!-- header.component.html (inline template in your standalone) -->
<div class="header">
  <div class="user">
    <!-- name + back on the same row -->
    <div class="user-row">
      <h2 class="title clicky" autoContrast (click)="goProfile()">
        {{ m().username }}
      </h2>

      <!-- back icon BESIDE the name; independent click -->
      <ion-icon
        *ngIf="showBack"
        name="chevron-back-outline"
        class="back-inline"
        role="button"
        tabindex="0"
        aria-label="Go back"
        (click)="goBack($event)"
        (keydown.enter)="goBack($event)"
        (keydown.space)="goBack($event)">
      </ion-icon>
    </div>

    <div class="zodiacs">
      <span><ion-icon name="sunny-outline"></ion-icon> {{ m().sun }}</span>
      <span><ion-icon name="moon-outline"></ion-icon> {{ m().moon }}</span>
      <span><ion-icon name="trending-up-outline"></ion-icon> {{ m().rising }}</span>
    </div>
  </div>

  <div class="actions">
    <!-- keep other actions; removed the 2nd/duplicate back here -->
    <ion-icon name="settings-outline" class="btn" (click)="go(m().settingsLink)"></ion-icon>
    <ion-icon name="diamond-outline"  class="btn" (click)="go(m().premiumLink)"></ion-icon>
  </div>
</div>

  `
})
export class HeaderComponent {
  private ctx = inject(AppContextService);
  private router = inject(Router);

  @Input() showBack = false;

  m = computed(() => this.ctx.headerModel());

  go(url: string) { this.router.navigateByUrl(url); }

goBack(ev?: Event) {
  ev?.stopPropagation(); // prevent bubbling to the name click
  if (window.history.length > 1) {
    history.back();
  } else {
    this.router.navigateByUrl('/home');
  }
}


  goProfile() { 
   var usertype= localStorage.getItem("Reqform_Landing");
   if(usertype==="Y")
   {
     localStorage.setItem('allow_guest_details', '1');
      this.router.navigateByUrl('/zodiac');
   }
   else
    {
    this.router.navigateByUrl('/details'); }
   }
}
