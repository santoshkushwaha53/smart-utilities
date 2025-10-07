import { Component, inject } from '@angular/core';
import {
  IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonIcon,
  IonContent, IonList, IonItem, IonLabel
} from '@ionic/angular/standalone';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';

// NEW imports
import { AuthSessionService } from '../../services/auth-session.service';
import { AppContextService } from '../../services/app-context.service';

@Component({
  standalone: true,
  selector: 'app-settings',
  imports: [
    CommonModule,
    IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonIcon,
    IonContent, IonList, IonItem, IonLabel
  ],
  templateUrl: './settings.page.html',
  styleUrls: ['./settings.page.scss']
})
export class SettingsPage {
  private router  = inject(Router);
  private auth    = inject(AuthService);
  private session = inject(AuthSessionService);   // 👈 session signals
  private ctx     = inject(AppContextService);    // 👈 header context

  goBack() {
    // Go back if history exists, else land on /home
    if (history.length > 1) history.back();
    else this.router.navigateByUrl('/home');
  }

  // settings.page.ts (REPLACE ONLY THE logout METHOD BODY)
async logout() {
  // 1) central logout
  await this.auth.logout('user-request');

  // 2) clear extras your app uses (you already had these)
  localStorage.removeItem('allow_guest_details');
  localStorage.removeItem('Reqform_Landing');
  localStorage.removeItem('guest_profile');
  localStorage.removeItem('STEP_KEY');
  localStorage.removeItem('IsGuestUser');
  localStorage.removeItem('zodiac.sign');
  localStorage.removeItem('tokenKey');

  // 3) if you have AuthSessionService and/or AppContextService, clear them too
  try {
    const { AuthSessionService } = await import('../../services/auth-session.service');
    const session = (new (AuthSessionService as any)());
    session.clear?.();
  this.session.clearAll();
    const { AppContextService } = await import('../../services/app-context.service');

    const ctx = (new (AppContextService as any)());

    
    
  } catch {}

  // 4) navigate fresh (prevents back to stale view)
  this.router.navigateByUrl('/landing-start', { replaceUrl: true });
}


  goLogin() {
    // Redirect user to login page
    this.router.navigateByUrl('/login');
  }
}
