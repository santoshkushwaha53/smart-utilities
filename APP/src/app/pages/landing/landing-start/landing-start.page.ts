// landing-start.page.ts
import { Component, inject, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { AuthSessionService } from '../../../services/auth-session.service';
import { IonButton, IonContent, IonHeader, IonToolbar, IonTitle } from '@ionic/angular/standalone';

@Component({
  standalone: true,
  selector: 'app-landing-start',
  templateUrl: './landing-start.page.html',
  styleUrls: ['./landing-start.page.scss'],
  imports: [IonButton, IonContent, IonHeader, IonToolbar, IonTitle]
})
export class LandingStartPage implements OnInit {
  private router  = inject(Router);
  private session = inject(AuthSessionService);

  ngOnInit(): void {
    // prevent old flags from bouncing you to guest-details
    try {
      localStorage.removeItem('Reqform_Landing');
      localStorage.removeItem('allow_guest_details');
    } catch {}
  }

  goLogin() {
    localStorage.setItem('IsGuestUser', 'N');
    this.router.navigateByUrl('/login');
  }

  goGetStarted(): void {
    localStorage.setItem('IsGuestUser', 'Y');
    localStorage.setItem('Reqform_Landing', 'Y');       // allow via landing
    localStorage.setItem('allow_guest_details', '1');    // one-time allow

    // If user already has a session/profile, go home, else go to guest-details
    const hasToken   = !!this.session.token();
    const hasProfile = !!this.session.profile();
    if (hasToken || hasProfile) {
      this.router.navigateByUrl('/home');
    } else {
      this.router.navigateByUrl('/guest-details');
    }
  }
}
