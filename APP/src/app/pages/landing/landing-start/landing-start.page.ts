// landing-start.page.ts
import {
  Component, inject, OnInit,
  ElementRef, ViewChild, AfterViewInit, OnDestroy
} from '@angular/core';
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
export class LandingStartPage implements OnInit, AfterViewInit, OnDestroy {
  private router  = inject(Router);
  private session = inject(AuthSessionService);

  // ---- NEW: hooks for compact-mode evaluation (auto-hide zodiac ring) ----
  @ViewChild('spaceRef', { static: true }) spaceRef!: ElementRef<HTMLElement>;
  @ViewChild('ctaRef',   { static: true }) ctaRef!: ElementRef<HTMLElement>;
  compactMode = false;
  private ro?: ResizeObserver;

  ngOnInit(): void {
    // prevent old flags from bouncing you to guest-details
    try {
      localStorage.removeItem('Reqform_Landing');
      localStorage.removeItem('allow_guest_details');
    } catch {}
  }

  // ---- NEW: watch layout and toggle compact mode when ring would be clipped ----
  ngAfterViewInit(): void {
    // Guard for SSR (just in case)
    if (typeof window === 'undefined') return;

    this.evaluateCompact();

    // Observe document + the space container for size changes
    this.ro = new ResizeObserver(() => this.evaluateCompact());
    this.ro.observe(document.documentElement);
    if (this.spaceRef?.nativeElement) this.ro.observe(this.spaceRef.nativeElement);
  }

  ngOnDestroy(): void {
    this.ro?.disconnect();
  }

  private evaluateCompact(): void {
    const spaceEl = this.spaceRef?.nativeElement;
    const ctaEl   = this.ctaRef?.nativeElement;
    if (!spaceEl) { this.compactMode = false; return; }

    const space = spaceEl.getBoundingClientRect();
    const cta   = ctaEl?.getBoundingClientRect();

    // keep some clearance for the fixed CTA row
    const bottomGuard = cta ? cta.height + 24 : 120;
    const availableBottom = window.innerHeight - bottomGuard;

    const fullyInside =
      space.top >= 0 &&
      space.left >= 0 &&
      space.right <= window.innerWidth &&
      space.bottom <= availableBottom;

    // if the circle is larger than the safe viewport, consider it “tooSmall” to show chakra
    const minDiameter = Math.min(window.innerWidth, availableBottom);
    const tooSmall = space.width > minDiameter || space.height > minDiameter;

    this.compactMode = !(fullyInside) || tooSmall;
  }

  // ---- YOUR EXISTING NAV HANDLERS (unchanged) ----
  goRegister() {
    localStorage.setItem('IsGuestUser', 'N');
    this.router.navigateByUrl('/register'); 
  
  }

  goGetStarted(): void {
    // localStorage.setItem('IsGuestUser', 'Y');
    // localStorage.setItem('Reqform_Landing', 'Y');       // allow via landing
    // localStorage.setItem('allow_guest_details', '1');    // one-time allow

    // // If user already has a session/profile, go home, else go to guest-details
    // const hasToken   = !!this.session.token();
    // const hasProfile = !!this.session.profile();
    // if (hasToken || hasProfile) {
    //   this.router.navigateByUrl('/home');
    // } else {
    //   //this.router.navigateByUrl('/guest-details');
    //   this.router.navigateByUrl('/assistant');
    // }
      this.router.navigateByUrl('/login');
  }
}
