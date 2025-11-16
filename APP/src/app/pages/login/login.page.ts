import { Component, computed, Signal, AfterViewInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, Validators, ReactiveFormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router'; // ✅ NEW: ActivatedRoute
import {
  IonContent, IonHeader, IonToolbar, IonTitle,
  IonList, IonItem, IonInput, IonButton, IonIcon, ToastController, IonNote
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { logoGoogle, logoFacebook, mailOutline, callOutline, logoWhatsapp, moon, planet, sparkles } from 'ionicons/icons';
import { ProfileService } from '../../services/profile.service';
import { AuthService } from '../../services/auth.service';
import { Preferences } from '@capacitor/preferences';
import { AuthSessionService } from '../../services/auth-session.service';
import { FbAuthResult, FacebookAuthService } from '../../services/facebook-auth.service';
import { environment } from '../../../environments/environment';
import { planetOutline, personOutline, sparklesOutline } from 'ionicons/icons';
import { SubscriptionService } from '../../services/subscription';
import { LocalDbService } from '../../db/db.service'
import { DeviceService } from '../../services/device.service'; 
addIcons({
  'planet-outline': planetOutline,
  'person-outline': personOutline,
  'sparkles-outline': sparklesOutline
});
/* ========= allow TS to access window.google (FILE-SCOPE, not inside class) ========= */
declare global {
  interface Window { google?: any; }
}

@Component({
  standalone: true,
  selector: 'app-login',
  imports: [
    CommonModule, ReactiveFormsModule,
    IonContent, IonHeader, IonToolbar, IonTitle,
    IonList, IonItem, IonInput, IonButton, IonIcon, IonNote
  ],
  templateUrl: './login.page.html',
  styleUrls: ['./login.page.scss']
})
export class LoginPage implements AfterViewInit, OnDestroy {
  emailForm = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
  });

  phoneForm = this.fb.group({
    phone: ['', [Validators.required, Validators.pattern(/^[0-9+\-\s]{6,}$/)]],
    otp: [''],
  });

  loading = false;

  // ✅ NEW: remember where to go back and any promo code
  private returnUrl: string | null = null;
  private pendingCode: string | null = null;

  constructor(
    private fb: FormBuilder,
    private auth: AuthService,
    private toast: ToastController,
    private router: Router,
    private session: AuthSessionService,
    private profile: ProfileService,
    private facebook: FacebookAuthService,
    private route: ActivatedRoute ,// ✅ NEW
    private subscriptionApi: SubscriptionService,
    private localDb: LocalDbService,
    private device: DeviceService 
  ) {
    addIcons({ logoGoogle, logoFacebook, mailOutline, callOutline, logoWhatsapp, moon, planet, sparkles });
  }

  ngOnInit() {
    // ✅ NEW: capture returnUrl & code (so we can bounce back to Redeem)
    this.returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
    this.pendingCode = this.route.snapshot.queryParamMap.get('code');

    // Simulate loading for 2s, then show login
    setTimeout(() => this.loading = false, 2000);
  }

  // ✅ Signals derived from FacebookAuthService.snapshot
  name:    Signal<string | null> = computed(() => this.facebook.snapshot?.name    ?? null);
  email:   Signal<string | null> = computed(() => this.facebook.snapshot?.email   ?? null);
  picture: Signal<string | null> = computed(() => this.facebook.snapshot?.picture ?? null);

  // ===== Email login (local) =====
  async loginWithEmail(): Promise<void> {
    if (this.emailForm.invalid) {
      await this.show('Enter a valid email & password');
      return;
    }

    const { email, password } = this.emailForm.value;

    try {
      this.loading = true;
      const res = await this.auth.login(email!, password!);
      // assume it returns { ok, token, user, profile }
      if (res?.ok) {
        await this.session.setSession({
          token: res.token,
          user:  res.user,
          profile: res.profile ?? null
        });

        // ✅ NEW: persist minimal identity for other pages (e.g., Redeem)
        const emailVal = res?.user?.email ?? email!;
        if (emailVal) localStorage.setItem('user_email', emailVal);
        if (res?.token) localStorage.setItem('auth_token', res.token);
        //subscription cache
         await this.postLoginCacheSubscription(); 
      }

      // ✅ NEW: if called from Redeem (or anywhere), go back there first
      if (this.returnUrl) {
        this.router.navigateByUrl(this.returnUrl);
        return;
      }

      const complete = this.auth.profileComplete();
      //this.router.navigateByUrl(complete ? '/home' : '/details');
        //  this.router.navigateByUrl(complete ? '/home' : '/assistant');
        //  this.router.navigateByUrl(complete ? '/astro-chat' : '/assistant');
         this.redirectAfterLogin(complete);
         
    } catch (e: any) {
      await this.show(e?.message || 'Login failed');
    } finally {
      this.loading = false;
    }
  }
  // 🌟 All your redirect logic here
  private redirectAfterLogin(complete: boolean) {
    const platform = this.device.getPlatformType(); // 'mobile-app' | 'mobile-browser' | 'pwa' | 'desktop-browser'

    if (platform === 'mobile-app') {
      // ✅ Android / iOS APP → go to home or assistant
      this.router.navigateByUrl(complete ? '/home' : '/assistant');
      return;
    }

    if (platform === 'mobile-browser' || platform === 'pwa') {
      // ✅ Mobile BROWSER (Chrome / Safari) or PWA → astro-chat or assistant
      this.router.navigateByUrl(complete ? '/astro-chat' : '/assistant');
      return;
    }

    // 💻 Desktop / laptop
    alert('For the best experience, please browse this site on your mobile device.');
    // You can still redirect somewhere after alert:
    this.router.navigateByUrl(complete ? '/home' : '/assistant');
  }
  // ===== Facebook login =====
  async loginWithFacebook(): Promise<void> {
    try {
      const fb: FbAuthResult = await this.facebook.loginWithFacebook();

      // persist the JWT from the popup/callback
      if (fb?.jwt) {
        await this.auth.adoptOAuthJWT(fb.jwt, fb.profile);
      }

      // load freshest claims/profile from the API using the stored JWT
      const me = await this.auth.apiMe();

      // pick the best available email
      const email =
        me?.claims?.email ||
        fb?.profile?.email ||
        this.auth.currentUser()?.email ||
        null;

      // ensure there’s a user row for the email (silent create if missing)
      if (email) {
        await this.auth.apiEnsureEmailExists(email);
      } else {
        await this.router.navigateByUrl('/details');
        return;
      }

      // ✅ NEW: persist for downstream checks
      if (email) localStorage.setItem('user_email', email);
      // If your AuthService exposes a token getter, save it too (safe optional)
      try {
        const token = (this.auth as any)?.token || (this.auth as any)?.getToken?.();
        if (token) localStorage.setItem('auth_token', token);
      } catch {}

      // ✅ NEW: respect returnUrl first
      if (this.returnUrl) {
        this.router.navigateByUrl(this.returnUrl);
        return;
      }

      // route based on whether profile already exists (returning vs first-time)
      const returning = !!me?.profile;
      const complete = this.auth.profileComplete();
    //subscription cache
         await this.postLoginCacheSubscription(); 
      await this.router.navigateByUrl(returning && complete ? '/home' : '/details');
    } catch (e) {
      console.error(e);
    }
  }

  // ===== WhatsApp (not real auth) =====
  loginWithWhatsApp(): void {
    const message = encodeURIComponent('Hello Horoscope AI, I want to sign in.');
    const url = `https://wa.me/?text=${message}`;
    
    window.open(url, '_blank');
  }

  goRegister(): void { this.router.navigateByUrl('/register'); }

  private async show(message: string): Promise<void> {
    (await this.toast.create({ message, duration: 1800 })).present();
  }

  // -------------------------
  // GOOGLE SIGN-IN (APPENDED)
  // -------------------------

  private gisInitialized = false;

  /** Initialize GIS after view mounts (script loads async) */
  ngAfterViewInit(): void {
    const tryInit = () => {
      if (this.gisInitialized) return;
      if (!window.google?.accounts?.id) {
        // script not ready yet – retry shortly
        setTimeout(tryInit, 200);
        return;
      }
      this.googleInit();          // init once
      this.renderGoogleButton();  // optional visible button
    };
    tryInit();
  }

  /** Clean up One Tap prompt on destroy */
  ngOnDestroy(): void {
    try { window.google?.accounts?.id?.cancel(); } catch {}
  }

  // ===== Google Sign-In (web) =====
  async loginWithGoogle(): Promise<void> {
    if (!this.gisInitialized) this.googleInit();
    try {
      window.google?.accounts?.id?.prompt((notification: any) => {
        // Optional: inspect prompt states for debugging
        // console.log('GIS prompt:', notification);
      });
    } catch (e) {
      console.error('GIS prompt failed:', e);
      await this.show('Unable to open Google sign-in.');
    }
    //subscription cache
         await this.postLoginCacheSubscription(); 
  }

  /** Initialize with client id + callback */
  private googleInit(): void {
    const api = window.google?.accounts?.id;
    if (!api) {
      console.error('Google Identity Services not loaded yet');
      return;
    }
    api.initialize({
      client_id: environment.googleClientId,
      ux_mode: 'popup', // better for SPA
      callback: (resp: any) => this.onGoogleCredential(resp),
      // auto_select: true, // enable if you want returning users auto-select
    });
    this.gisInitialized = true;
  }

  /** Render a visible Google button (optional) */
  private renderGoogleButton(): void {
    const api = window.google?.accounts?.id;
    const el = document.getElementById('googleBtn');
    if (!api?.renderButton || !el) return;

    api.renderButton(el, {
      theme: 'outline',
      size: 'large',
      shape: 'pill',
      text: 'signin_with',
      width: 280
    });
  }

  /** Shared callback: send ID token to your API and adopt session */
  private async onGoogleCredential(resp: { credential?: string }) {
    try {
      if (!resp?.credential) {
        console.warn('No Google ID token in response');
        return;
      }
      const credential = resp?.credential;

      const r = await fetch(`${environment.apiBase}/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ credential }),
      });

      if (!r.ok) {
        const text = await r.text().catch(() => '');
        console.error('POST /api/auth/google failed:', r.status, text);
        await this.show('Google sign-in failed.');
        return;
      }

      const data = await r.json();
      if (!data?.ok) {
        console.error('Google auth rejected:', data?.error || data);
        await this.show(data?.error || 'Google sign-in rejected.');
        return;
      }

      await this.session.setSession({
        token: data.token,
        user:  data.user,
        profile: null
      });

      // ✅ NEW: persist for Redeem/auth checks
      const em =
        this.auth.currentUser()?.email ||
        this.email?.() ||
        data?.user?.email ||
        null;
      if (em) localStorage.setItem('user_email', em);
      if (data?.token) localStorage.setItem('auth_token', data.token);

      // ✅ NEW: go back to where we came from (e.g., /redeem?code=XXXX)
      if (this.returnUrl) {
        this.router.navigateByUrl(this.returnUrl);
        return;
      }

      const complete = this.auth.profileComplete();
      await this.router.navigateByUrl(complete ? '/home' : '/details');
    } catch (e: any) {
      console.error('Google login flow failed:', e?.message || e);
      await this.show('Google sign-in failed.');
    }
  }

  loginAsGuest() {
    // redirect to landing page
    this.router.navigateByUrl('/landing-start');
  }
  private async postLoginCacheSubscription(): Promise<void> {
  try {
    const token = localStorage.getItem('auth_token');
    const user = this.auth.currentUser();                  // ensure your AuthService exposes this
    const userId = user?.id ;
    if (!token || !userId) return;                         // nothing to do
    const summary = await this.subscriptionApi.fetchSummary(token);
    await this.localDb.saveSubscription(userId, summary);
  } catch (e) {
    console.warn('Subscription cache skipped:', (e as any)?.message || e);
  }
}
}
