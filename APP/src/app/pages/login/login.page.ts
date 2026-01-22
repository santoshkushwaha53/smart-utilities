import { Component, computed, Signal, AfterViewInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, Validators, ReactiveFormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import {
  IonContent, IonHeader, IonToolbar, IonTitle,
  IonList, IonItem, IonInput, IonButton, IonIcon, ToastController, IonNote
} from '@ionic/angular/standalone';

import { addIcons } from 'ionicons';
import { logoGoogle, logoFacebook, mailOutline, callOutline, logoWhatsapp, moon, planet, sparkles ,refreshCircleOutline} from 'ionicons/icons';
import { AssetCacheService } from '../../services/asset-cache.service';

import { ProfileService } from '../../services/profile.service';
import { AuthService } from '../../services/auth.service';
import { AuthSessionService } from '../../services/auth-session.service';
import { FbAuthResult, FacebookAuthService } from '../../services/facebook-auth.service';
import { environment } from '../../../environments/environment';
import { planetOutline, personOutline, sparklesOutline } from 'ionicons/icons';
import { SubscriptionService } from '../../services/subscription';
import { LocalDbService } from '../../db/db.service';
import { DeviceService } from '../../services/device.service';

addIcons({
  'planet-outline': planetOutline,
  'person-outline': personOutline,
  'sparkles-outline': sparklesOutline,
  'refresh-circle-outline': refreshCircleOutline
});

/** Allow TypeScript to access `window.google` (GIS script) */
declare global { interface Window { google?: any; } }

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
// 🌌 register prompt state
showRegisterPrompt = false;
pendingRegisterEmail: string | null = null;
private registerPromptResolver?: (value: boolean) => void;

  /* =========================================================================
   * ✅ SINGLE FORM:
   *    - Email (always)
   *    - Password (normal login)
   *    - OTP (OTP login + Forgot reset)
   *    - New password + confirm (Forgot reset)
   * ========================================================================= */
  emailForm = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', []],          // validators depend on mode
    otp: [''],                   // validators depend on mode
    newPassword: [''],           // forgot mode
    confirmPassword: [''],       // forgot mode
  });

  // ✅ Facebook popup refs (so we can close it)
  private fbPopup: Window | null = null;
  private fbPopupTimer: any = null;

  /** Easy getters for template */
  get emailCtrl() { return this.emailForm.get('email'); }
  get otpCtrl() { return this.emailForm.get('otp'); }
  get emailValue(): string { return String(this.emailCtrl?.value || '').trim(); }
  get emailValid(): boolean { return !!this.emailValue && !!this.emailCtrl && this.emailCtrl.valid; }
  get otpValue(): string { return String(this.otpCtrl?.value || '').trim(); }
  get otpComplete(): boolean { return /^\d{6}$/.test(this.otpValue); }

  /* =========================================================================
   * KEEP OLD phoneForm (not used in UI now, but kept to avoid breaking anything)
   * ========================================================================= */
  phoneForm = this.fb.group({
    phone: ['', [Validators.required, Validators.pattern(/^[0-9+\-\s]{6,}$/)]],
    otp: [''],
  });

  /** Global page loading flag */
  loading = false;

  /** Email-first flow flags */
  emailExists = false;       // becomes true once backend confirms
  checkingEmail = false;     // while calling API to check email

  /** Capture query params to return back after login (redeem page etc.) */
  private returnUrl: string | null = null;
  private pendingCode: string | null = null;

  /* =========================================================================
   * UI STATE (OTP + Forgot)
   * ========================================================================= */
  errorMsg: string | null = null;
  successMsg: string | null = null;
  otpInfoMsg: string | null = null;

  /** OTP login flags */
  otpMode = false;
  otpRequested = false;
  otpSending = false;
  otpVerifying = false;

  /** OTP security / timing */
  private readonly OTP_EXPIRY_SECONDS = 300;  // 5 minutes
  private readonly MAX_OTP_ATTEMPTS = 3;

  otpAttempts = 0;
  otpCooldown = 0;
  otpTimerRef: any = null;
  isLocked = false;
  /** New-user flow: after email OTP verify, ask for password */
  newUserPasswordStage = false;
  creatingNewUserPassword = false;

  /** Forgot password flags */
  forgotMode = false;
  resetOtpSent = false;
  resetOtpVerified = false;
  resetLoading = false;

  /** Password strength meter */
  passwordStrength = 0; // 0-100

  // ✅ Email verification flow (NEW)
  emailVerifyPending = false;

  // ✅ OTP purpose: normal login OR email verification (NEW)
  otpPurpose: 'LOGIN_OTP' | 'VERIFY_EMAIL' = 'LOGIN_OTP';

  // ✅ Facebook OAuth listener refs
  private fbMsgHandler?: (ev: MessageEvent) => void;
  private fbBC?: BroadcastChannel;
  private fbLoginInProgress = false;

  wheelBg = ''; // will hold "url('...')" string

  constructor(
    private fb: FormBuilder,
    private auth: AuthService,
    private toast: ToastController,
    private router: Router,
    private session: AuthSessionService,
    private profile: ProfileService,
    private facebook: FacebookAuthService,
    private route: ActivatedRoute,
    private subscriptionApi: SubscriptionService,
    private localDb: LocalDbService,
    private device: DeviceService,
    private assetCache: AssetCacheService
  ) {
    addIcons({ logoGoogle, logoFacebook, mailOutline, callOutline, logoWhatsapp, moon, planet, sparkles });

    // Default mode = password login
    this.setPasswordModeValidators();
  }

  async ngOnInit() {
    // ✅ remember where to go back and promo code (if any)
    this.returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
    this.pendingCode = this.route.snapshot.queryParamMap.get('code');

    // You had a fake loader before. Keep it safe:
    setTimeout(() => this.loading = false, 2000);

    // ✅ NEW: listen for Facebook OAuth popup result
    this.registerFacebookOAuthListener();

    const url = await this.assetCache.resolveUrl('images/zodiac-wheel4.png');
    this.wheelBg = `url('${url}')`;
  }

  /** Facebook snapshot signals (kept) */
  name: Signal<string | null> = computed(() => this.facebook.snapshot?.name ?? null);
  email: Signal<string | null> = computed(() => this.facebook.snapshot?.email ?? null);
  picture: Signal<string | null> = computed(() => this.facebook.snapshot?.picture ?? null);
// lock email after successful verify for brand-new registration
emailLockedForRegistration = false;

// brand-new registration: we re-use this OTP to set initial password
lastVerifiedOtpForNewUser: string | null = null;

// show the "create password" section for a new user
newUserPasswordPhase = false;

  /* =========================================================================
   * EMAIL-FIRST WRAPPER
   * ========================================================================= */
  async loginWithEmail(): Promise<void> {
  // In new-user password creation phase, submit button is hidden,
  // but just in case, ignore this handler.
  if (this.newUserPasswordPhase) {
    return;
  }

  // If we are still in pure email step (no emailExists yet and not in otp/forgot),
  if (!this.emailExists && !this.otpMode && !this.forgotMode) {
    await this.checkEmailAndPrepare();
    return;
  }

  // In OTP or Forgot mode the submit button is hidden; other buttons handle actions.
  if (this.otpMode || this.forgotMode) return;

  // Normal password login once emailExists=true
  await this.doPasswordLogin();
}


  /** Check if email exists → decide login vs registration */
private async checkEmailAndPrepare(): Promise<void> {
  const emailCtrl = this.emailForm.get('email');
  emailCtrl?.markAsTouched();

  if (!emailCtrl || emailCtrl.invalid) {
    await this.show('Please enter a valid email address.');
    return;
  }

  const email = this.emailValue;
  this.checkingEmail = true;
  this.errorMsg = null;

  try {
    const res = await this.auth.checkEmailExists(email);

    if (!res.ok || !res.email_valid) {
      this.showTopError('Please enter a valid email.', 4000);
      return;
    }

    // === CASE: EMAIL EXISTS ===
    if (res.exists) {
      this.emailExists = true;
      this.setPasswordModeValidators();
      return;
    }

    // === CASE: EMAIL DOES NOT EXIST ===
    const goRegister = await this.confirmRegisterDialog(email);
    if (!goRegister) {
      return; // user cancelled registration
    }

    // → We will trigger OTP verify for registration
    this.otpPurpose = 'VERIFY_EMAIL';
    this.otpMode = true;
    this.forgotMode = false;

    this.emailExists = false;
    this.otpRequested = false;
    this.emailForm.get('otp')?.setValue('');
    this.setOtpModeValidators();

    this.showTopError('One last step — verify your cosmic email.', 4000);
// 🌟 directly send OTP using your existing flow
await this.generateOtp();
    // Now user presses "Generate OTP" → verify → redirect
  } catch (err) {
    console.error(err);
    this.showTopError('Email check failed. Please try again.', 5000);
  } finally {
    this.checkingEmail = false;
  }
}

private confirmRegisterDialog(email: string): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    this.pendingRegisterEmail = email;
    this.showRegisterPrompt = true;
    this.registerPromptResolver = resolve;
  });
}

/** Called by modal buttons */
onRegisterPrompt(choice: boolean): void {
  this.showRegisterPrompt = false;
  const resolver = this.registerPromptResolver;
  this.registerPromptResolver = undefined;

  if (resolver) {
    resolver(choice);
  }
}




  /* =========================================================================
   * ✅ PASSWORD LOGIN (normal flow)
   *  (moved into its own method; logic unchanged)
   * ========================================================================= */
  private async doPasswordLogin(): Promise<void> {
    // IMPORTANT: password login only when not in OTP or Forgot mode
    if (this.otpMode || this.forgotMode) return;

    // Validate form (email+password)
    if (this.emailForm.invalid) {
      await this.show('Enter a valid email & password');
      return;
    }

    const { email, password } = this.emailForm.value;
    if (!email || !password) {
      await this.show('Enter email & password');
      return;
    }

    try {
      this.loading = true;
      this.errorMsg = null;

      // Call your backend login
      const res: any = await this.auth.login(email, password);

      if (res && res.ok === false) {
        const msg = res.error || 'Invalid email or password';
        this.showTopError(msg, 5000);
        this.errorMsg = msg;
        return; // stop flow
      }

      // Save session if ok
      if (res?.ok) {
        await this.session.setSession({
          token: res.token,
          user: res.user,
          profile: res.profile ?? null
        });

        // Save minimal identity for other pages
        const emailVal = res?.user?.email ?? email;
        if (emailVal) localStorage.setItem('user_email', emailVal);
        if (res?.token) localStorage.setItem('auth_token', res.token);

        // Cache subscription summary in local DB
        await this.postLoginCacheSubscription();

        // ✅ If email not verified → force OTP verification flow (NEW)
        const emailVerified = (res?.user as any)?.email_verified;
        if (emailVerified === false) {
          this.emailVerifyPending = true;

          // Force OTP mode (but use VERIFY_EMAIL purpose)
          this.otpPurpose = 'VERIFY_EMAIL';
          this.otpMode = true;
          this.forgotMode = false;

          // reset OTP UI
          this.otpRequested = false;
          this.otpAttempts = 0;
          this.isLocked = false;
          this.emailForm.get('otp')?.setValue('');

          // apply OTP validators as per OTP mode
          this.setOtpModeValidators();

          // popup/banner message
          this.showTopError(
            'Email verification is pending. Please generate OTP and confirm to unlock personalized info.',
            6000
          );

          // ✅ stop redirect now
          return;
        }

        // ✅ If profile missing/incomplete → go assistant and STOP normal navigation
        if (this.redirectToAssistantIfProfileIncomplete(res)) {
          return;
        }
      }

      // If page came from redeem/returnUrl - go back there first
      if (this.returnUrl) {
        this.router.navigateByUrl(this.returnUrl);
        return;
      }

      // Redirect based on device/platform rules
      const complete = this.auth.profileComplete();
      this.redirectAfterLogin(complete);

    } catch (e: any) {
      console.error(e);

      // ✅ Try to extract error from API response:
      const apiMsg =
        e?.error?.error ||     // axios-like
        e?.error?.message ||
        e?.error ||
        e?.message ||
        null;

      if (apiMsg) {
        // show top banner for 5 seconds
        this.showTopError(String(apiMsg), 5000);
        // also keep errorMsg (optional)
        this.errorMsg = String(apiMsg);
      } else {
        this.showTopError('Invalid email or password', 5000);
        this.errorMsg = 'Invalid email or password';
      }

      // ✅ Your rule: on mobile family, ask signup first ONLY when it’s NOT "invalid password"
      const isInvalidCred = String(apiMsg || '').toLowerCase().includes('invalid email or password');
      if (!isInvalidCred && this.isMobileFamily()) {
        await this.showSignupFirst();
      }
    } finally {
      this.loading = false;
    }
  }

  /* =========================================================================
   * ✅ OTP MODE
   * ========================================================================= */
  toggleOtpMode() {
    // do not allow OTP toggle while forgot mode is active
    if (this.forgotMode) return;

    // switch otp mode
    this.otpMode = !this.otpMode;

    // ✅ if user manually toggles OTP, set purpose back to LOGIN_OTP
    // BUT: if email verification pending, keep VERIFY_EMAIL
    if (!this.emailVerifyPending) {
      this.otpPurpose = 'LOGIN_OTP';
    }

    // UI reset
    this.errorMsg = null;
    this.successMsg = null;
    this.otpInfoMsg = null;

    // OTP reset
    this.otpRequested = false;
    this.otpAttempts = 0;
    this.isLocked = false;

    // Clear OTP control
    this.emailForm.get('otp')?.setValue('');

    // Apply correct validators based on new mode
    if (this.otpMode) this.setOtpModeValidators();
    else this.setPasswordModeValidators();
  }

  /** Step 1: Generate OTP (request OTP from backend) */
  async generateOtp() {
    if (!this.otpMode || this.otpSending || this.otpCooldown > 0 || this.isLocked) return;

    // Ensure email is valid
    const emailCtrl = this.emailForm.get('email');
    emailCtrl?.markAsTouched();

    if (!emailCtrl || emailCtrl.invalid) {
      this.errorMsg = '✨ Please enter a valid email to receive your cosmic code.';
      return;
    }

    this.otpSending = true;
    this.errorMsg = null;
    this.otpInfoMsg = null;

    try {
      const email = String(emailCtrl.value || '').trim();

      // ✅ NEW: use purpose-based OTP request (LOGIN_OTP or VERIFY_EMAIL)
      await this.auth.requestOtp(email, this.otpPurpose, 'Sohum');

      // Now show OTP box
      this.otpRequested = true;
      this.otpAttempts = 0;

      // OTP validators become active after requesting
      this.applyOtpValidators();

      // Message + cooldown
      this.otpInfoMsg =
        this.otpPurpose === 'VERIFY_EMAIL'
          ? '📩 Verification OTP sent! Please verify to unlock personalized info.'
          : '🌌 OTP sent! Check your inbox/spam.';

      this.startOtpCooldown();

    } catch (e: any) {
      this.errorMsg = e?.message || 'Failed to send OTP. Please try again.';
    } finally {
      this.otpSending = false;
    }
  }
get isEmailVerifyFlow(): boolean {
  return this.otpPurpose === 'VERIFY_EMAIL';
}

  /** Step 2: Verify OTP and login */
  async verifyOtp() {
    if (!this.otpMode || !this.otpRequested || this.otpVerifying || this.isLocked) return;

    const email = String(this.emailForm.get('email')?.value || '').trim();
    const otp = String(this.emailForm.get('otp')?.value || '').trim();

    if (!/^\d{6}$/.test(otp)) {
      this.errorMsg = '✨ Please enter the full 6-digit OTP.';
      return;
    }

    this.otpVerifying = true;
       this.errorMsg = null;

    try {
      // ✅ NEW: verify by purpose (LOGIN_OTP or VERIFY_EMAIL)
      const res: any = await this.auth.verifyOtp(email, otp, this.otpPurpose);

      // Adopt session same as password login
      if (res?.ok && res?.token) {
        await this.session.setSession({
          token: res.token,
          user: res.user,
          profile: res.profile ?? null
        });

        if (res?.user?.email) localStorage.setItem('user_email', res.user.email);
        localStorage.setItem('auth_token', res.token);

        await this.postLoginCacheSubscription();
      }

      // ✅ If this was email verification, clear pending and reset purpose (NEW)
    // ✅ If this was email verification, clear pending and reset purpose (NEW)
if (this.otpPurpose === 'VERIFY_EMAIL') {
  if (!this.emailExists) {
    // 🔒 lock email for this registration
    this.emailLockedForRegistration = true;
    this.emailForm.get('email')?.disable({ emitEvent: false });

    // ⭐ store the OTP to use later for password setup
    this.lastVerifiedOtpForNewUser = otp;

    // switch UI from OTP mode → password creation step
    this.newUserPasswordPhase = true;
    this.otpMode = false;        // hide OTP UI now that it's verified
    this.otpRequested = false;

    // prepare new password controls
    this.emailForm.get('newPassword')?.setValue('');
    this.emailForm.get('confirmPassword')?.setValue('');
    this.passwordStrength = 0;
    this.applyResetPasswordValidators(); // reuse your strength logic

    // nice success copy
    this.successMsg = '✅ Email verified. Now create your cosmic password.';
    this.otpInfoMsg = null;
    return;
  }
  // ...existing block for existing users stays as-is...
}



      if (this.redirectToAssistantIfProfileIncomplete(res)) return;

      // ReturnUrl first
      if (this.returnUrl) {
        this.router.navigateByUrl(this.returnUrl);
        return;
      }

      // Redirect based on platform rules
      const complete = this.auth.profileComplete();
      this.redirectAfterLogin(complete);

    } catch (e: any) {
      // Handle wrong OTP attempts
      this.otpAttempts++;
      if (this.otpAttempts >= this.MAX_OTP_ATTEMPTS) {
        this.isLocked = true;
        this.errorMsg = '⛔ Too many incorrect attempts. Please retry after a few minutes.';
      } else {
        this.errorMsg = '😅 Oops! That OTP doesn’t seem right. Please enter the correct code.';
      }
    } finally {
      this.otpVerifying = false;
    }
  }

  /** Clean OTP input: only digits, max 6 */
  onOtpInput(ev: any) {
    const raw = ev?.detail?.value ?? ev?.target?.value ?? '';
    const digitsOnly = String(raw).replace(/\D/g, '').slice(0, 6);
    this.emailForm.get('otp')?.setValue(digitsOnly, { emitEvent: false });
    if (this.errorMsg) this.errorMsg = null;
  }

  /** Email change resets OTP / forgot state + emailExists flag */
  onEmailChanged() {
    // NEW: whenever email changes, we are back to "email-first" step
    this.newUserPasswordStage = false;
    this.emailExists = false;
    this.emailVerifyPending = false;
    this.otpMode = false;
    this.forgotMode = false;

    // In OTP mode if user changes email after OTP requested -> reset otp UI
    if (this.otpRequested) {
      this.otpRequested = false;
      this.otpInfoMsg = null;
      this.emailForm.get('otp')?.setValue('');
      this.applyOtpValidators();
    }

    // In forgot mode, email change resets forgot flow
    if (this.forgotMode) {
      this.resetOtpSent = false;
      this.resetOtpVerified = false;
      this.passwordStrength = 0;
      this.emailForm.get('otp')?.setValue('');
      this.emailForm.get('newPassword')?.setValue('');
      this.emailForm.get('confirmPassword')?.setValue('');
      this.setForgotModeValidators();
    }

    // Reset validators to password-mode defaults for email-first step
    this.setPasswordModeValidators();

    if (this.successMsg) this.successMsg = null;
  }

  onPasswordChanged() {
    if (this.successMsg) this.successMsg = null;
  }

  /** OTP cooldown timer */
  private startOtpCooldown() {
    this.otpCooldown = this.OTP_EXPIRY_SECONDS;
    if (this.otpTimerRef) clearInterval(this.otpTimerRef);

    this.otpTimerRef = setInterval(() => {
      this.otpCooldown--;
      if (this.otpCooldown <= 0) {
        clearInterval(this.otpTimerRef);
        this.otpTimerRef = null;
        this.otpCooldown = 0;
      }
    }, 1000);
  }

  /** For UI: "mm:ss" */
  get otpCooldownLabel(): string {
    if (this.otpCooldown <= 0) return '';
    const m = Math.floor(this.otpCooldown / 60);
    const s = this.otpCooldown % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }

  ngAfterViewInit(): void {
    // Just prepare google code client after view is ready
    setTimeout(() => this.ensureGoogleCodeClient(), 0);
  }

  /* =========================================================================
   * ✅ FORGOT PASSWORD (RESET FLOW)
   * ========================================================================= */
  startForgotPassword() {
    // enter forgot mode
    this.forgotMode = true;

    // OTP login must be OFF when forgot starts
    this.otpMode = false;

    // ✅ forgot password should NOT keep email-verify pending flow
    if (!this.emailVerifyPending) {
      this.otpPurpose = 'LOGIN_OTP';
    }

    // reset messages
    this.errorMsg = null;
    this.successMsg = null;
    this.otpInfoMsg = null;

    // reset forgot flags
    this.resetOtpSent = false;
    this.resetOtpVerified = false;
    this.passwordStrength = 0;

    // clear fields
    this.emailForm.get('otp')?.setValue('');
    this.emailForm.get('newPassword')?.setValue('');
    this.emailForm.get('confirmPassword')?.setValue('');

    // apply forgot validators
    this.setForgotModeValidators();
  }

  /** Back button: leave forgot mode, return to normal login */
  cancelForgot() {
    this.forgotMode = false;
    this.resetForgotFlowControls();
    this.setPasswordModeValidators();
  }

  /** Step 1: send reset OTP */
  async sendResetOtp() {
    if (!this.forgotMode || this.resetLoading || this.otpCooldown > 0 || this.isLocked) return;

    const emailCtrl = this.emailForm.get('email');
    emailCtrl?.markAsTouched();

    if (!emailCtrl || emailCtrl.invalid) {
      this.errorMsg = 'Please enter a valid email to reset your password.';
      return;
    }

    this.resetLoading = true;
    this.errorMsg = null;

    try {
      const email = String(emailCtrl.value || '').trim();

      // ✅ calls your backend reset OTP email
      await this.auth.forgotPassword(email);

      this.resetOtpSent = true;
      this.resetOtpVerified = false;

      // OTP validators active now
      this.applyResetOtpValidators();

      this.otpInfoMsg = '✨ Reset OTP sent. Please check inbox/spam.';
      this.startOtpCooldown();

    } catch (e: any) {
      this.errorMsg = e?.message || 'Failed to send reset OTP.';
    } finally {
      this.resetLoading = false;
    }
  }

  /** Step 2: verify reset OTP (UI unlock) */
  async verifyResetOtp() {
    if (!this.forgotMode || !this.resetOtpSent || this.resetOtpVerified) return;

    const otp = String(this.emailForm.get('otp')?.value || '').trim();
    if (!/^\d{6}$/.test(otp)) { this.errorMsg = 'Enter the 6-digit OTP.'; return; }

    // We unlock next step here; final API will re-check OTP again
    this.resetOtpVerified = true;
    this.otpInfoMsg = '✅ OTP verified. Create your new cosmic password.';
    this.errorMsg = null;

    this.applyResetPasswordValidators();
  }

  /** Track password strength and update validators */
  onNewPasswordInput(pwd: string) {
    const p = String(pwd || '');
    let score = 0;
    if (p.length >= 8) score += 30;
    if (/[A-Z]/.test(p)) score += 20;
    if (/[0-9]/.test(p)) score += 20;
    if (/[^A-Za-z0-9]/.test(p)) score += 30;
    this.passwordStrength = score;

    // Confirm password becomes required only when strong enough
    this.applyResetPasswordValidators();
  }

  /** Step 3: final reset call */
  async resetPasswordFinal() {
    if (!this.forgotMode || !this.resetOtpVerified) return;

    const email = String(this.emailForm.get('email')?.value || '').trim();
    const otp = String(this.emailForm.get('otp')?.value || '').trim();
    const newPassword = String(this.emailForm.get('newPassword')?.value || '');
    const confirmPassword = String(this.emailForm.get('confirmPassword')?.value || '');

    if (!email) { this.errorMsg = 'Email is required.'; return; }
    if (!/^\d{6}$/.test(otp)) { this.errorMsg = 'Enter the 6-digit OTP.'; return; }
    if (this.passwordStrength < 70) { this.errorMsg = 'Please choose a stronger password.'; return; }
    if (newPassword !== confirmPassword) { this.errorMsg = 'Passwords do not match.'; return; }

    this.resetLoading = true;
    this.errorMsg = null;

    try {
      // ✅ calls your backend reset password endpoint
      await this.auth.resetPasswordWithOtp(email, otp, newPassword);

      // success message
      this.successMsg = '✅ Password reset successful. Please sign in with password.';
      this.otpInfoMsg = null;

      // go back to normal login mode (show password + login button)
      this.forgotMode = false;
      this.otpMode = false;
      this.otpRequested = false;

      // keep email, clear password fields
      this.resetForgotFlowControls();
      this.setPasswordModeValidators();

    } catch (e: any) {
      this.errorMsg = this.apiError(e, 'Password reset failed.');
    } finally {
      this.resetLoading = false;
    }
  }

  /** Reset forgot form controls + flags */
  private resetForgotFlowControls() {
    // otp
    const otp = this.emailForm.get('otp');
    otp?.clearValidators();
    otp?.setValue('');
    otp?.updateValueAndValidity({ emitEvent: false });

    // new password
    const np = this.emailForm.get('newPassword');
    np?.clearValidators();
    np?.setValue('');
    np?.updateValueAndValidity({ emitEvent: false });

    // confirm
    const cp = this.emailForm.get('confirmPassword');
    cp?.clearValidators();
    cp?.setValue('');
    cp?.updateValueAndValidity({ emitEvent: false });

    this.passwordStrength = 0;
    this.resetOtpSent = false;
    this.resetOtpVerified = false;
  }

  /* =========================================================================
   * VALIDATORS (very important to avoid breaking old login)
   * ========================================================================= */

  /** OTP validators (only required after OTP is requested) */
  private applyOtpValidators() {
    const otpCtrl = this.emailForm.get('otp');
    if (!otpCtrl) return;

    if (this.otpMode && this.otpRequested) {
      otpCtrl.setValidators([Validators.required, Validators.pattern(/^\d{6}$/)]);
    } else {
      otpCtrl.clearValidators();
    }
    otpCtrl.updateValueAndValidity({ emitEvent: false });
  }

  /** Reset OTP validators (active only during reset OTP step) */
  private applyResetOtpValidators() {
    const otpCtrl = this.emailForm.get('otp');
    if (!otpCtrl) return;

    if (this.forgotMode && this.resetOtpSent && !this.resetOtpVerified) {
      otpCtrl.setValidators([Validators.required, Validators.pattern(/^\d{6}$/)]);
    } else {
      otpCtrl.clearValidators();
    }
    otpCtrl.updateValueAndValidity({ emitEvent: false });
  }

  /** Reset password validators (active after reset OTP is verified) */
    /** Reset/new password validators (reset OTP or new-user stage) */
  /** Reset/new password validators (reset OTP or new-user stage) */
private applyResetPasswordValidators() {
  const np = this.emailForm.get('newPassword');
  const cp = this.emailForm.get('confirmPassword');

  if ((this.forgotMode && this.resetOtpVerified) || this.newUserPasswordPhase) {
    np?.setValidators([Validators.required, Validators.minLength(8)]);

    if (this.passwordStrength >= 70) {
      cp?.setValidators([Validators.required]);
    } else {
      cp?.clearValidators();
    }
  } else {
    np?.clearValidators();
    cp?.clearValidators();
  }

  np?.updateValueAndValidity({ emitEvent: false });
  cp?.updateValueAndValidity({ emitEvent: false });
}



  /** Default password mode validators (email-first friendly) */
  private setPasswordModeValidators() {
    const pwd = this.emailForm.get('password');
    if (!pwd) return;

    // Only require password AFTER we know email exists and we are in pure password mode
    if (this.emailExists && !this.otpMode && !this.forgotMode) {
      pwd.setValidators([Validators.required, Validators.minLength(6)]);
    } else {
      pwd.clearValidators();
      pwd.setValue('');
    }
    pwd.updateValueAndValidity({ emitEvent: false });

    // OTP cleared
    this.emailForm.get('otp')?.clearValidators();
    this.emailForm.get('otp')?.setValue('');
    this.emailForm.get('otp')?.updateValueAndValidity({ emitEvent: false });

    // ✅ reset OTP flow state (safe)
    this.otpRequested = false;
    this.otpAttempts = 0;
    this.isLocked = false;
    if (!this.emailVerifyPending) this.otpPurpose = 'LOGIN_OTP';

    // Reset fields cleared
    this.emailForm.get('newPassword')?.clearValidators();
    this.emailForm.get('confirmPassword')?.clearValidators();
    this.emailForm.get('newPassword')?.setValue('');
    this.emailForm.get('confirmPassword')?.setValue('');
    this.emailForm.get('newPassword')?.updateValueAndValidity({ emitEvent: false });
    this.emailForm.get('confirmPassword')?.updateValueAndValidity({ emitEvent: false });
  }

  /** OTP mode validators */
  private setOtpModeValidators() {
    // Password NOT required
    this.emailForm.get('password')?.clearValidators();
    this.emailForm.get('password')?.setValue('');
    this.emailForm.get('password')?.updateValueAndValidity({ emitEvent: false });

    // OTP only required after requested
    this.applyOtpValidators();

    // Reset fields not used
    this.emailForm.get('newPassword')?.clearValidators();
    this.emailForm.get('confirmPassword')?.clearValidators();
    this.emailForm.get('newPassword')?.setValue('');
    this.emailForm.get('confirmPassword')?.setValue('');
  }

  /** Forgot mode validators */
  private setForgotModeValidators() {
    // Password NOT required
    this.emailForm.get('password')?.clearValidators();
    this.emailForm.get('password')?.setValue('');
    this.emailForm.get('password')?.updateValueAndValidity({ emitEvent: false });

    // Reset OTP required only after sent
    this.applyResetOtpValidators();

    // Password fields required only after OTP verified
    this.applyResetPasswordValidators();
  }

  /** Friendly API error extraction */
  private apiError(err: any, fallback = 'Something went wrong. Please try again.'): string {
    const payload = err?.error;
    if (payload && typeof payload === 'object') return payload.error || payload.message || err?.message || fallback;
    if (typeof payload === 'string' && payload.trim()) return payload;
    return err?.statusText || err?.message || fallback;
  }

  /* =========================================================================
   * ✅ Redirect logic (your latest rules)
   * ========================================================================= */
  private redirectAfterLogin(complete: boolean) {
    const platform = this.device.getPlatformType(); // 'mobile-app' | 'mobile-browser' | 'pwa' | 'desktop-browser'

    // Desktop: hard redirect to main website
    if (platform === 'desktop-browser') {
      this.redirectToMainSite();
      return;
    }

    // Mobile app + PWA: go home
    if (platform === 'mobile-app' || platform === 'pwa') {
      this.router.navigateByUrl('/home');
      return;
    }

    // Mobile browser: go to astro-chat
    if (platform === 'mobile-browser') {
      this.router.navigateByUrl('/astro-chat');
      // this.router.navigateByUrl('/birth-chart-viewer');
      return;
    }

    // fallback
    this.router.navigateByUrl('/home');
  }

  /* =========================================================================
   * ✅ Facebook login (kept)
   * ========================================================================= */
  async loginWithFacebook(): Promise<void> {
    try {
      const startUrl = `${environment.apiBase}/auth/facebook/start`;

      // ✅ ensure listener is registered
      this.registerFacebookOAuthListener();

      // close previous popup (if any)
      try { this.fbPopup?.close(); } catch {}
      this.fbPopup = null;
      if (this.fbPopupTimer) { clearInterval(this.fbPopupTimer); this.fbPopupTimer = null; }

      // Desktop popup (OPEN BLANK FIRST)
      const w = 520, h = 620;
      const left = window.screenX + (window.outerWidth - w) / 2;
      const top = window.screenY + (window.outerHeight - h) / 2;

      this.fbPopup = window.open(
        'about:blank',
        'fb_oauth',
        `width=${w},height=${h},left=${left},top=${top},resizable=yes,scrollbars=yes`
      );

      // popup blocked → fallback to redirect
      if (!this.fbPopup) {
        window.location.href = startUrl;
        return;
      }

      // now navigate popup to actual oauth url
      this.fbPopup.location.href = startUrl;

      // optional: detect manual close
      this.fbPopupTimer = setInterval(() => {
        if (!this.fbPopup || this.fbPopup.closed) {
          clearInterval(this.fbPopupTimer);
          this.fbPopupTimer = null;
          this.fbPopup = null;
          this.fbLoginInProgress = false;
        }
      }, 400);

    } catch (e: any) {
      console.error(e);
      this.showTopError('Unable to open Facebook login.', 4000);
    }
  }

  /* =========================================================================
   * WhatsApp (kept)
   * ========================================================================= */
  loginWithWhatsApp(): void {
    const message = encodeURIComponent('Hello Horoscope AI, I want to sign in.');
    const url = `https://wa.me/?text=${message}`;
    window.open(url, '_blank');
  }

  goRegister(): void { this.router.navigateByUrl('/register'); }

  private async show(message: string): Promise<void> {
    (await this.toast.create({ message, duration: 1800 })).present();
  }

  /* =========================================================================
   * ✅ Google GIS (kept)
   * ========================================================================= */

  ngOnDestroy(): void {
    try { window.google?.accounts?.id?.cancel(); } catch {}
    if (this.otpTimerRef) clearInterval(this.otpTimerRef);
    if (this.topErrTimer) clearTimeout(this.topErrTimer);
    // ✅ cleanup facebook listeners
    if (this.fbMsgHandler) window.removeEventListener('message', this.fbMsgHandler);
    try { this.fbBC?.close(); } catch {}
  }

  /* =========================================================================
   * ✅ Google OAuth (keep YOUR icon button) - Code Client popup
   * ========================================================================= */
  private googleCodeClient: any = null;

  private ensureGoogleCodeClient(): void {
    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2) return;

    if (this.googleCodeClient) return;

    this.googleCodeClient = oauth2.initCodeClient({
      client_id: environment.googleClientId,
      scope: 'openid email profile',
      ux_mode: 'popup',
      callback: (resp: any) => {
        // IMPORTANT: do not return anything from callback
        void this.handleGoogleCodeCallback(resp);
      }
    });
  }

  private async handleGoogleCodeCallback(resp: any): Promise<void> {
    try {
      if (!resp?.code) {
        this.showTopError('Google sign-in cancelled.', 4000);
        return;
      }

      // 1) Send Google code to backend -> get social jwt (like facebook)
      const r1 = await fetch(`${environment.apiBase}/auth/google/code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: resp.code }),
      });

      const d1 = await r1.json();
      if (!r1.ok || !d1?.ok || !d1?.jwt) throw new Error(d1?.error || 'Google code exchange failed');

      // 2) Adopt into your system (DB insert/update happens here, same as facebook)
      const r2 = await fetch(`${environment.apiBase}/auth/oauth/adopt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jwt: d1.jwt }),
      });

      const data = await r2.json();
      if (!r2.ok || !data?.ok) throw new Error(data?.error || 'Google login adopt failed');

      // ✅ same post-login, but SKIP email verification gate
      await this.postLoginSuccess(data, { skipEmailVerifyGate: true });
      await this.session.setSession({
        token: data.token,
        user: data.user,
        profile: data.profile ?? null,
      });

      // save the settings
      this.auth.saveSessionSnapshot(r2 as any);
      if (data?.user?.email) localStorage.setItem('user_email', data.user.email);
      if (data?.token) localStorage.setItem('auth_token', data.token);

      await this.postLoginCacheSubscription();

      if (this.redirectToAssistantIfProfileIncomplete(data)) return;

      if (this.returnUrl) {
        await this.router.navigateByUrl(this.returnUrl);
        return;
      }

      await this.postLoginSuccess(data, { skipEmailVerifyGate: true });
    } catch (e: any) {
      console.error('[google oauth] failed:', e);
      this.showTopError(e?.message || 'Google sign-in failed.', 5000);
    }
  }

  async loginWithGoogle(): Promise<void> {
    try {
      console.log('[google] googleClientId=', environment.googleClientId);
      // ensure script loaded + client initialized
      this.ensureGoogleCodeClient();

      if (!this.googleCodeClient) {
        await this.show('Google Sign-In is not ready yet.');
        return;
      }

      console.log('[google] requesting code...');
      // open popup
      this.googleCodeClient.requestCode();

    } catch (e: any) {
      console.error('Google popup failed:', e);
      await this.show('Unable to open Google sign-in.');
    }
  }

  /* =========================================================================
   * Guest user rule (your latest request):
   * - If guest user not signed up -> redirect to assistant page
   * ========================================================================= */
  loginAsGuest() {
    this.router.navigateByUrl('/assistant');
  }

  /* =========================================================================
   * Cache subscription summary (kept)
   * ========================================================================= */
  private async postLoginCacheSubscription(): Promise<void> {
    try {
      const token = localStorage.getItem('auth_token');
      const user = this.auth.currentUser();
      const userId = user?.id;
      if (!token || !userId) return;

      const summary = await this.subscriptionApi.fetchSummary(token);
      await this.localDb.saveSubscription(userId, summary);
    } catch (e) {
      console.warn('Subscription cache skipped:', (e as any)?.message || e);
    }
  }

  /* =========================================================================
   * Platform helpers + desktop redirect
   * ========================================================================= */
  private isMobileFamily(): boolean {
    const platform = this.device.getPlatformType();
    return platform === 'mobile-app' || platform === 'mobile-browser' || platform === 'pwa';
  }

  private redirectToMainSite(): void {
    try { window.location.replace('https://sohumastroai.com'); }
    catch { window.location.href = 'https://sohumastroai.com'; }
  }

  private async showSignupFirst(): Promise<void> {
    await this.show('Please sign up first to continue.');
  }

  // Top error banner (shows for 5 seconds)
  topErrorMsg: string | null = null;
  private topErrTimer: any = null;

  private showTopError(msg: string, ms = 5000) {
    this.topErrorMsg = msg;

    if (this.topErrTimer) clearTimeout(this.topErrTimer);
    this.topErrTimer = setTimeout(() => {
      this.topErrorMsg = null;
      this.topErrTimer = null;
    }, ms);
  }

  /** Required profile fields for letting user skip assistant (works for social too) */
  private getMissingProfileFields(resOrProfile: any): string[] {
    // allow passing full response OR profile
    const profile = resOrProfile?.profile ?? resOrProfile ?? null;
    const user = resOrProfile?.user ?? null;

    const missing: string[] = [];

    // social login sometimes has name/email only in `user`
    const firstName =
      String(profile?.first_name || profile?.firstName || user?.first_name || user?.given_name || user?.name || '').trim();

    const birth = profile?.birth || profile?.date_of_birth || profile?.dob || null;

    const zodiac =
      String(profile?.zodiac_sign || profile?.zodiacSign || profile?.sun_sign || '').trim();

    const country =
      String(profile?.country || profile?.country_code || profile?.countryCode || '').trim();

    const city =
      String(profile?.city || profile?.location_city || profile?.location?.city || '').trim();

    if (!firstName) missing.push('name');
    if (!birth) missing.push('birth');
    if (!zodiac) missing.push('zodiac_sign');
    if (!country) missing.push('country');
    if (!city) missing.push('city');

    return missing;
  }

  /** Redirect to assistant if profile missing/incomplete */
  private redirectToAssistantIfProfileIncomplete(res: any): boolean {
    const missing = this.getMissingProfileFields(res);

    if (missing.length > 0) {
      this.router.navigate(['/assistant'], {
        queryParams: { missing: missing.join(',') },
        replaceUrl: true,
      });
      return true;
    }

    return false;
  }

  private fbListenerRegistered = false;

  /** ✅ Listen for popup → postMessage payload */
  private registerFacebookOAuthListener() {
    if (this.fbListenerRegistered) return;
    this.fbListenerRegistered = true;
    const allowedOrigins = new Set<string>([
      window.location.origin, // safest for local/prod
      // if you have multiple origins, add them here
      // 'http://localhost:8100',
    ]);

    // 1) postMessage listener
    this.fbMsgHandler = async (ev: MessageEvent) => {
      try {
        if (!allowedOrigins.has(ev.origin)) return;

        const data: any = ev.data;
        if (!data || data.ok !== true) return;
        if (!data.jwt) return;

        // prevent double handling
        if (this.fbLoginInProgress) return;
        this.fbLoginInProgress = true;

        await this.finishFacebookLogin(data.jwt);

      } catch (e) {
        console.error('[fb oauth] message handler failed:', e);
        this.fbLoginInProgress = false;
        this.showTopError('Facebook login failed. Please try again.', 5000);
      }
    };
    window.addEventListener('message', this.fbMsgHandler);

    // 2) optional fallback: BroadcastChannel (if your popup also sends it)
    try {
      const channel = 'sohum_fb_oauth'; // must match your backend payload/channel
      this.fbBC = new BroadcastChannel(channel);
      this.fbBC.onmessage = async (ev: MessageEvent) => {
        const data: any = (ev as any)?.data;
        if (!data || data.ok !== true || !data.jwt) return;
        if (this.fbLoginInProgress) return;
        this.fbLoginInProgress = true;
        await this.finishFacebookLogin(data.jwt);
      };
    } catch {}
  }

  /** ✅ Do what your loginWithFacebook() should do AFTER popup returns */
  private async finishFacebookLogin(fbJwt: string) {
    try {
      this.loading = true;
      this.errorMsg = null;

      // 1) Backend adopt
      const res: any = await this.auth.adoptOAuth(fbJwt);
      if (!res?.ok || !res?.token) throw new Error(res?.error || 'Facebook login failed');

      // ✅ close popup immediately
      try { this.fbPopup?.close(); } catch {}
      this.fbPopup = null;
      if (this.fbPopupTimer) { clearInterval(this.fbPopupTimer); this.fbPopupTimer = null; }

      // ✅ SAME post-login as email login, but SKIP email verification gate
      await this.postLoginSuccess(res, { skipEmailVerifyGate: true });

      // save the settings
      this.auth.saveSessionSnapshot(res);
    } catch (e: any) {
      console.error('[fb oauth] failed:', e);
      this.showTopError(e?.message || 'Facebook login failed.', 5000);
    } finally {
      this.loading = false;
      this.fbLoginInProgress = false;
    }
  }

  /**
   * ✅ Shared post-login logic
   * - Saves session + localStorage
   * - Caches subscription
   * - Checks profile completeness → /assistant
   * - Applies returnUrl → redirectAfterLogin()
   *
   * Social login should SKIP email OTP verification gating.
   */
  private async postLoginSuccess(
    res: any,
    opts?: { skipEmailVerifyGate?: boolean }
  ): Promise<void> {
    const skipEmailVerifyGate = !!opts?.skipEmailVerifyGate;

    // 1) Save session
    await this.session.setSession({
      token: res.token,
      user: res.user,
      profile: res.profile ?? null,
    });

    // 2) Save minimal identity
    const emailVal = res?.user?.email;
    if (emailVal) {
      localStorage.setItem('user_email', emailVal);
      this.emailForm.get('email')?.setValue(emailVal, { emitEvent: false });
    }
    if (res?.token) localStorage.setItem('auth_token', res.token);

    // 3) Cache subscription summary
    await this.postLoginCacheSubscription();

    // 4) Email verification gate (ONLY for email/password login)
    if (!skipEmailVerifyGate) {
      const emailVerified = (res?.user as any)?.email_verified;
      if (emailVerified === false) {
        this.emailVerifyPending = true;

        this.otpPurpose = 'VERIFY_EMAIL';
        this.otpMode = true;
        this.forgotMode = false;

        this.otpRequested = false;
        this.otpAttempts = 0;
        this.isLocked = false;
        this.emailForm.get('otp')?.setValue('');

        this.setOtpModeValidators();

        this.showTopError(
          'Email verification is pending. Please generate OTP and confirm to unlock personalized info.',
          6000
        );
        return; // ⛔ stop navigation
      }
    }

    // 5) Profile completeness rule
    if (this.redirectToAssistantIfProfileIncomplete(res)) return;

    // 6) ReturnUrl first
    if (this.returnUrl) {
      await this.router.navigateByUrl(this.returnUrl);
      return;
    }

    // 7) Platform redirect
    this.redirectAfterLogin(this.auth.profileComplete());
  }
async completeNewUserPasswordSetup(): Promise<void> {
  const email = this.emailValue;
  const newPassword = String(this.emailForm.get('newPassword')?.value || '').trim();
  const confirmPassword = String(this.emailForm.get('confirmPassword')?.value || '').trim();

  if (!email) {
    this.errorMsg = 'Email is required.';
    return;
  }

  if (this.passwordStrength < 70) {
    this.errorMsg = 'Please choose a stronger password.';
    return;
  }

  if (newPassword !== confirmPassword) {
    this.errorMsg = 'Passwords do not match.';
    return;
  }

  try {
    this.loading = true;
    this.errorMsg = null;

    // 🔥 call the NEW endpoint (email + newPassword, no OTP)
    const res: any = await this.auth.setInitialPassword(email, newPassword).toPromise();

    if (!res || res.ok === false) {
      this.errorMsg = res?.error || 'Unable to save password. Please try again.';
      return;
    }

    // 🎯 go straight to assistant for profile setup
    await this.router.navigate(['/assistant'], {
      queryParams: { email, mode: 'register' },
      replaceUrl: true,
    });

  } catch (e: any) {
    console.error('initial password setup failed:', e);
    this.errorMsg = this.apiError(e, 'Could not save your cosmic password. Please try again.');
  } finally {
    this.loading = false;
  }
}


}
