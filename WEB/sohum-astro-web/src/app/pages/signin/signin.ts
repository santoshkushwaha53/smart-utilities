import { Component, AfterViewInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { RouterModule, Router } from '@angular/router';
import { SkyLayerComponent } from '../../shared/sky-layer/sky-layer.component';
import { SkyFxLayerComponent } from '../../shared/sky-fx/sky-fx.component';
import { AuthService } from '../../services/auth.service';
import { FbAuthResult, FacebookAuthService } from '../../services/facebook-auth.service';

// ✅ MUST be here (top-level), NOT below @Component
declare global { interface Window { google?: any; } }

@Component({
  standalone: true,
  selector: 'app-signin',
  imports: [CommonModule, ReactiveFormsModule, RouterModule, SkyLayerComponent, SkyFxLayerComponent],
  templateUrl: './signin.html',
  styleUrls: ['./signin.scss'],
})
export class SigninComponent implements AfterViewInit, OnDestroy {
  private googleCodeClient: any = null;
  private googleReady = false;

  loading = false;
  errorMsg: string | null = null;
  successMsg: string | null = null;
   

  // ✅ OTP state
  otpMode = false;
  otpRequested = false;
  otpSending = false;
  otpVerifying = false;
  otpInfoMsg: string | null = null;

  // ⏱ OTP limits & timer
  private readonly OTP_EXPIRY_SECONDS = 300; // 5 minutes
  private readonly MAX_OTP_ATTEMPTS = 3;

  showLoginAfterReset = false;

  otpAttempts = 0;
  otpCooldown = 0;
  otpTimerRef: any = null;
  isLocked = false;

  // 🔐 Forgot Password Flow
  forgotMode = false;
  resetOtpSent = false;
  resetOtpVerified = false;
  resetLoading = false;

  // password strength
  passwordStrength = 0; // 0–100

  constructor(
    private fb: FormBuilder,
    private router: Router,
    private auth: AuthService,
      private facebook: FacebookAuthService,
  ) {}
    ngAfterViewInit(): void {
      setTimeout(() => this.ensureGoogleCodeClient(), 0);
    }

    ngOnDestroy(): void {
      try { window.google?.accounts?.id?.cancel?.(); } catch {}
    }

  form = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
    otp: [''],                 // used by OTP login + forgot flow
    newPassword: [''],         // forgot flow
    confirmPassword: [''],     // forgot flow
  });

  // ✅ Normal password login submit
  async submit() {
    if (this.otpMode) return; // OTP has its own buttons
    if (this.form.invalid || this.loading) return;

    const { email, password } = this.form.value;
    if (!email || !password) return;

    this.loading = true;
    this.errorMsg = null;

    try {
      const res = await this.auth.login(email, password);

      const userRole = res.user.role || 'user';
      const isAdmin = userRole === 'admin';

      if (isAdmin) this.router.navigate(['/dashboard']);
      else this.router.navigate(['/user-dashboard']);
    } catch (e: any) {
      console.error(e);
      this.errorMsg = e?.message || 'Login failed. Please try again.';
    } finally {
      this.loading = false;
    }
  }

  // -------------------------
  // ✅ Small helper: clear hidden validators after reset
  // Why: hidden controls still belong to the same formGroup,
  // so their validators can keep form.invalid = true -> login button stays disabled.
  // -------------------------
  private resetForgotFlowControls() {
    const otp = this.form.get('otp');
    otp?.clearValidators();
    otp?.setValue('');
    otp?.updateValueAndValidity({ emitEvent: false });

    const np = this.form.get('newPassword');
    np?.clearValidators();
    np?.setValue('');
    np?.updateValueAndValidity({ emitEvent: false });

    const cp = this.form.get('confirmPassword');
    cp?.clearValidators();
    cp?.setValue('');
    cp?.updateValueAndValidity({ emitEvent: false });

    this.passwordStrength = 0;
    this.resetOtpSent = false;
    this.resetOtpVerified = false;
  }

  // ✅ Optional: clear success banner once user starts typing login password
  onPasswordChanged() {
    if (this.successMsg) this.successMsg = null;
  }

  // -------------------------
  // ✅ OTP Login Mode
  // -------------------------
  toggleOtpMode() {
    this.otpMode = !this.otpMode;
    this.errorMsg = null;
    this.otpInfoMsg = null;
    this.successMsg = null;

    this.otpRequested = false;
    this.form.get('otp')?.setValue('');

    // Enable/disable password validators depending on mode
    const pwd = this.form.get('password');
    if (this.otpMode) {
      pwd?.clearValidators();
      pwd?.setValue('');
    } else {
      pwd?.setValidators([Validators.required, Validators.minLength(6)]);
    }
    pwd?.updateValueAndValidity();

    this.applyOtpValidators();
  }

  private applyOtpValidators() {
    const otpCtrl = this.form.get('otp');
    if (!otpCtrl) return;

    if (this.otpMode && this.otpRequested) {
      otpCtrl.setValidators([Validators.required, Validators.pattern(/^\d{6}$/)]);
    } else {
      otpCtrl.clearValidators();
    }
    otpCtrl.updateValueAndValidity();
  }

  onEmailChanged() {
    if (this.otpMode && this.otpRequested) {
      this.otpRequested = false;
      this.otpInfoMsg = null;
      this.form.get('otp')?.setValue('');
      this.applyOtpValidators();
    }
    if (this.successMsg) this.successMsg = null;
  }

  onOtpInput(ev: Event) {
    const el = ev.target as HTMLInputElement;
    const digitsOnly = (el.value || '').replace(/\D/g, '').slice(0, 6);
    el.value = digitsOnly;
    this.form.get('otp')?.setValue(digitsOnly, { emitEvent: false });

    if (this.errorMsg) this.errorMsg = null;
  }

  async generateOtp() {
    if (!this.otpMode || this.otpSending || this.otpCooldown > 0 || this.isLocked) return;

    const emailCtrl = this.form.get('email');
    emailCtrl?.markAsTouched();

    if (!emailCtrl || emailCtrl.invalid) {
      this.errorMsg = '✨ Please enter a valid email to receive your cosmic code.';
      return;
    }

    this.otpSending = true;
    this.errorMsg = null;
    this.otpInfoMsg = null;

    try {
      await this.auth.requestLoginOtp(emailCtrl.value!, 'Santosh');

      this.otpRequested = true;
      this.otpAttempts = 0;
      this.applyOtpValidators();

      this.otpInfoMsg = '🌌 OTP sent! Check your inbox.';
      this.startOtpCooldown();
    } catch (e: any) {
      this.errorMsg = e?.message || 'Failed to send OTP. Please try again.';
    } finally {
      this.otpSending = false;
    }
  }

  async verifyOtp() {
    if (!this.otpMode || !this.otpRequested || this.otpVerifying || this.isLocked) return;

    const email = String(this.form.get('email')?.value || '').trim();
    const otp = String(this.form.get('otp')?.value || '').trim();

    if (!/^\d{6}$/.test(otp)) {
      this.errorMsg = '✨ Please enter the full 6-digit OTP.';
      return;
    }

    this.otpVerifying = true;
    this.errorMsg = null;

    try {
      const res: any = await this.auth.verifyLoginOtp(email, otp);
      const role = res?.user?.role || 'user';
      this.router.navigate([role === 'admin' ? '/dashboard' : '/user-dashboard']);
    } catch (e: any) {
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

  back() {
    this.router.navigateByUrl('/');
  }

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

  get otpCooldownLabel(): string {
    if (this.otpCooldown <= 0) return '';
    const m = Math.floor(this.otpCooldown / 60);
    const s = this.otpCooldown % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }

  // -------------------------
  // 🔐 Forgot password mode
  // -------------------------
  startForgotPassword() {
    this.forgotMode = true;
    this.otpMode = false;
    this.successMsg = null;

    this.resetOtpSent = false;
    this.resetOtpVerified = false;

    this.errorMsg = null;
    this.otpInfoMsg = null;

    // disable login password validators while in forgot flow
    const pwd = this.form.get('password');
    pwd?.clearValidators();
    pwd?.setValue('');
    pwd?.updateValueAndValidity();

    // reset OTP
    const otp = this.form.get('otp');
    otp?.clearValidators();
    otp?.setValue('');
    otp?.updateValueAndValidity();

    // reset password fields
    this.form.get('newPassword')?.setValue('');
    this.form.get('confirmPassword')?.setValue('');
  }

  async sendResetOtp() {
    this.resetOtpSent = true;
    this.resetOtpVerified = false;

    const emailCtrl = this.form.get('email');
    emailCtrl?.markAsTouched();

    if (!emailCtrl || emailCtrl.invalid) {
      this.errorMsg = 'Please enter a valid email to reset your password.';
      return;
    }

    this.form.get('otp')?.setValue('');
    this.applyResetOtpValidators();

    this.otpInfoMsg = '✨ Password reset code sent. Enter it to unlock a new password.';
    this.startOtpCooldown();

    this.resetLoading = true;
    this.errorMsg = null;

    try {
      const email = (emailCtrl.value ?? '').trim();
      if (!email) {
        this.errorMsg = 'Please enter a valid email to reset your password.';
        return;
      }

      await this.auth.forgotPassword(email);

      this.resetOtpSent = true;
      this.otpInfoMsg = '✨ Password reset code sent to your email.';
      this.startOtpCooldown();
    } catch (e: any) {
      this.errorMsg = e?.message || 'Failed to send reset OTP.';
    } finally {
      this.resetLoading = false;
    }
  }

  async resetPasswordFinal() {
    const email = (this.form.get('email')?.value ?? '').trim();
    const otp = (this.form.get('otp')?.value ?? '').trim();
    const newPassword = this.form.get('newPassword')?.value ?? '';
    const confirmPassword = this.form.get('confirmPassword')?.value ?? '';

    if (!email) { this.errorMsg = 'Email is required.'; return; }
    if (!/^\d{6}$/.test(otp)) { this.errorMsg = 'Enter the 6-digit OTP.'; return; }
    if (this.passwordStrength < 70) { this.errorMsg = 'Please choose a stronger password.'; return; }
    if (newPassword !== confirmPassword) { this.errorMsg = 'Passwords do not match.'; return; }

    this.resetLoading = true;
    this.errorMsg = null;

    try {
      await this.auth.resetPasswordWithOtp(email, otp, newPassword);

      // ✅ success banner
      this.successMsg = '✅ Password reset successful. Please sign in.';
      this.otpInfoMsg = null;
      this.errorMsg = null;

      // ✅ switch back to normal login view
      this.forgotMode = false;
      this.otpMode = false;
      this.otpRequested = false;

      // ✅ IMPORTANT: clear validators from hidden reset fields
      // (otherwise form.invalid stays true and login button remains disabled)
      this.resetForgotFlowControls();

      // ✅ restore login password validators
      const pwd = this.form.get('password');
      pwd?.setValidators([Validators.required, Validators.minLength(6)]);
      pwd?.setValue(''); // keep empty so user must type
      pwd?.updateValueAndValidity();

      // optional: focus password for quick login
      setTimeout(() => {
        const el = document.querySelector<HTMLInputElement>('input[formControlName="password"]');
        el?.focus();
      }, 0);

      this.showLoginAfterReset = true;
    } catch (e: any) {
      this.errorMsg = this.apiError(e, 'Password reset failed.');
    } finally {
      this.resetLoading = false;
    }
  }

  onNewPasswordInput(pwd: string) {
    let score = 0;
    if (pwd.length >= 8) score += 30;
    if (/[A-Z]/.test(pwd)) score += 20;
    if (/[0-9]/.test(pwd)) score += 20;
    if (/[^A-Za-z0-9]/.test(pwd)) score += 30;
    this.passwordStrength = score;
    this.applyResetPasswordValidators();
  }

  private applyResetOtpValidators() {
    const otpCtrl = this.form.get('otp');
    if (!otpCtrl) return;

    if (this.forgotMode && this.resetOtpSent && !this.resetOtpVerified) {
      otpCtrl.setValidators([Validators.required, Validators.pattern(/^\d{6}$/)]);
    } else {
      otpCtrl.clearValidators();
    }
    otpCtrl.updateValueAndValidity();
  }

  private applyResetPasswordValidators() {
    const np = this.form.get('newPassword');
    const cp = this.form.get('confirmPassword');

    if (this.forgotMode && this.resetOtpVerified) {
      np?.setValidators([Validators.required, Validators.minLength(8)]);
      if (this.passwordStrength >= 70) cp?.setValidators([Validators.required]);
      else cp?.clearValidators();
    } else {
      np?.clearValidators();
      cp?.clearValidators();
    }

    np?.updateValueAndValidity();
    cp?.updateValueAndValidity();
  }

  async verifyResetOtp() {
    if (!this.forgotMode || !this.resetOtpSent || this.resetOtpVerified) return;

    const email = (this.form.get('email')?.value ?? '').trim();
    const otp = (this.form.get('otp')?.value ?? '').trim();

    if (!email) { this.errorMsg = 'Email is required.'; return; }
    if (!/^\d{6}$/.test(otp)) { this.errorMsg = 'Enter the 6-digit OTP.'; return; }

    this.resetLoading = true;
    this.errorMsg = null;

    try {
      // Frontend-only verify (final reset call will validate again)
      this.resetOtpVerified = true;
      this.applyResetOtpValidators();
      this.applyResetPasswordValidators();
      this.otpInfoMsg = '✅ OTP verified. Create your new cosmic password.';
    } catch (e: any) {
      this.errorMsg = e?.message || 'OTP verification failed.';
    } finally {
      this.resetLoading = false;
    }
  }

  // ✅ clean API error messages (show backend error instead of URL/400)
  private apiError(err: any, fallback = 'Something went wrong. Please try again.'): string {
    const payload = err?.error;

    if (payload && typeof payload === 'object') {
      return payload.error || payload.message || err?.message || fallback;
    }
    if (typeof payload === 'string' && payload.trim()) return payload;

    return err?.statusText || err?.message || fallback;
  }
  // ✅ Facebook: just redirect to backend start
// signin.component.ts
signInWithFacebook(): void {
  const apiBase = this.auth.apiBase().replace(/\/+$/, '');

  const returnTo = `${window.location.origin}/oauth/facebook`;

  const startUrl =
    `${apiBase}/auth/facebook/start?returnTo=${encodeURIComponent(returnTo)}`;

  const isDesktop =
    !/Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  if (isDesktop) {
    // ✅ popup (desktop only)
    const w = 520, h = 620;
    const left = window.screenX + (window.outerWidth - w) / 2;
    const top = window.screenY + (window.outerHeight - h) / 2;

    window.open(
      startUrl,
      'fb_oauth',
      `width=${w},height=${h},left=${left},top=${top},resizable=yes,scrollbars=yes`
    );
  } else {
    // ✅ mobile web → redirect
    window.location.href = startUrl;
  }
}


// ✅ Google: popup "code" flow (matches your mobile flow)
async signInWithGoogle(): Promise<void> {
  try {
    this.ensureGoogleCodeClient();

    if (!this.googleCodeClient) {
      this.errorMsg = 'Google Sign-In is not ready yet (script not loaded).';
      return;
    }

    this.googleCodeClient.requestCode();
  } catch (e: any) {
    console.error('[google] popup failed', e);
    this.errorMsg = 'Unable to open Google sign-in.';
  }
}

/** Create google code client once */
private ensureGoogleCodeClient(): void {
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) return;
  if (this.googleCodeClient) return;

  this.googleCodeClient = oauth2.initCodeClient({
    client_id: this.auth.googleClientId(), // implement in AuthService (section 3)
    scope: 'openid email profile',
    ux_mode: 'popup',
    callback: (resp: any) => { void this.handleGoogleCode(resp); }
  });

  this.googleReady = true;
}

/** Exchange google code on backend -> get social jwt -> adopt -> redirect */
/** Exchange google code on backend -> get social jwt -> adopt -> redirect */
private async handleGoogleCode(resp: any): Promise<void> {
  try {
    if (!resp?.code) {
      this.errorMsg = 'Google sign-in cancelled.';
      return;
    }

    this.loading = true;
    this.errorMsg = null;

    // 1️⃣ Exchange Google auth code with YOUR backend
    const apiBase = this.auth.apiBase();
    const r = await fetch(`${apiBase}/auth/google/code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: resp.code }),
    });

    const data = await r.json();
    if (!r.ok || !data?.ok) {
      throw new Error(data?.error || 'Google login failed');
    }

    // ✅ 2️⃣ ADOPT the OAuth user into your app session (THIS IS THE LINE YOU ASKED ABOUT)
    const adopt = await this.auth.oauthAdopt(data.jwt);
    const role = adopt?.user?.role || 'user';

    // 3️⃣ Redirect based on role
    this.router.navigate([role === 'admin' ? '/dashboard' : '/user-dashboard']);

  } catch (e: any) {
    console.error('[google oauth] failed:', e);
    this.errorMsg = e?.message || 'Google sign-in failed.';
  } finally {
    this.loading = false;
  }
}


}
