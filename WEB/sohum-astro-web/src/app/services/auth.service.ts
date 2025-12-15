// src/app/services/auth.service.ts
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import * as CryptoJS from 'crypto-js';

type LoginResponse = {
  ok: boolean;
  token: string;
  user: { id: string; email: string; role?: string };
  profile: any | null;
};

type RegisterLoginResponse = {
  ok: boolean;
  id?: string;
  jwt?: string;
  error?: string;
};

// ✅ OTP response types
type OtpRequestResponse = {
  ok: boolean;
  message?: string;
  error?: string;
};

type OtpVerifyResponse = {
  ok: boolean;
  token?: string;
  user?: { id: string; email: string; role?: string };
  profile?: any | null;
  message?: string;
  error?: string;
};
type OAuthAdoptResponse = {
  ok: boolean;
  token: string;
  user: { id: string; email: string; role?: string; login_provider?: string; email_verified?: boolean };
  profile?: any | null;
};
type ForgotPasswordResponse = { ok: boolean; message?: string; error?: string };
type ResetPasswordResponse = { ok: boolean; message?: string; error?: string };

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly apiRoot = (() => {
    const root = (environment.apiBase || '').replace(/\/+$/, '');
    return root.endsWith('/api') ? root : `${root}/api`;
  })();

  private base = `${this.apiRoot}/auth`;

  // 🔐 MUST match AUTH_SECRET on the backend
  private readonly authSecret =
    (environment as any).authSecret || 'CHANGE_THIS_TO_A_LONG_RANDOM_SECRET';

  constructor(private http: HttpClient) {}

  /** 🔐 AES encrypt + "enc:" prefix (used for PASSWORD only, backend decrypts it) */
  private encryptPassword(plain: string): string {
    const cipher = CryptoJS.AES.encrypt(plain, this.authSecret).toString(); // base64
    return `enc:${cipher}`;
  }

  /**
   * 🔐 AES encrypt OTP + "enc:" prefix
   * NOTE:
   * - You are currently sending PLAIN OTP for login verify + password reset (backend compares plain to bcrypt hash).
   * - So this helper is now "optional" / for older flows only.
   */
  private encryptOtp(otp: string): string {
    const clean = String(otp || '').replace(/\D/g, '').trim();
    const cipher = CryptoJS.AES.encrypt(clean, this.authSecret).toString(); // base64
    return `enc:${cipher}`;
  }

  async login(email: string, password: string): Promise<LoginResponse> {
    email = email.toLowerCase().trim();

    const encryptedPassword = this.encryptPassword(password);

    const res = await this.http
      .post<LoginResponse>(`${this.base}/login-basic`, {
        email,
        password: encryptedPassword,
      })
      .toPromise();

    if (!res?.ok || !res.token) {
      throw new Error('Invalid email or password');
    }

    // ✅ store session info
    try {
      localStorage.setItem('auth_token', res.token);
      localStorage.setItem('user_email', res.user.email);
      if (res.user.role) {
        localStorage.setItem('user_role', res.user.role);
      }
    } catch {}

    return res;
  }

  getToken(): string | null {
    return localStorage.getItem('auth_token');
  }

  isAdmin(): boolean {
    const role = localStorage.getItem('user_role');
    return role === 'admin';
  }

  /**
   * ✅ Existing logout (KEEP as-is)
   * Removes only auth keys (safe, does not clear other app settings).
   */
  logout() {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('user_email');
    localStorage.removeItem('user_role');
  }

  /**
   * ✅ NEW: Strong logout (removes *all* active session + storage values)
   * Use this when you want a "hard logout" like banking apps.
   *
   * What it clears:
   * - auth keys (token/email/role)
   * - sessionStorage (all)
   * - localStorage (optional full wipe)
   * - non-HttpOnly cookies (best-effort)
   *
   * ⚠️ If you store theme/language in localStorage and want to keep them,
   * set `wipeAllLocalStorage = false`.
   */
  logoutAll(wipeAllLocalStorage = true) {
    try {
      // Always remove known auth keys first
      this.logout();

      // Clear all sessionStorage (often used for temporary session state)
      sessionStorage.clear();

      // Clear localStorage fully if requested
      if (wipeAllLocalStorage) {
        localStorage.clear();
      }

      // Clear cookies (only non-HttpOnly cookies can be cleared from JS)
      this.clearAllCookies();
    } catch (e) {
      console.warn('[logoutAll] cleanup failed:', e);
    }
  }

  /**
   * ✅ Helper: clear non-HttpOnly cookies (best-effort)
   * HttpOnly cookies cannot be cleared from JS (server must expire them).
   */
  private clearAllCookies() {
    try {
      const cookies = document.cookie ? document.cookie.split(';') : [];
      for (const c of cookies) {
        const eqPos = c.indexOf('=');
        const name = (eqPos > -1 ? c.substring(0, eqPos) : c).trim();
        document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/`;
      }
    } catch {}
  }

  async register(name: string, email: string, password: string): Promise<void> {
    email = email.toLowerCase().trim();

    const encryptedPassword = this.encryptPassword(password);

    const payload = {
      email,
      password: encryptedPassword,
      // add name here later when your /user_deatils schema supports it
    };

    const res = await this.http
      .post<RegisterLoginResponse>(`${this.base}/register-login`, payload)
      .toPromise();

    if (!res?.ok) {
      throw new Error(res?.error || 'Registration failed');
    }
  }

  /**
   * 🔐 Request OTP for login (email will receive OTP)
   * POST /api/auth/otp/request
   */
  async requestLoginOtp(email: string, name = 'User'): Promise<OtpRequestResponse> {
    email = email.toLowerCase().trim();

    const res = await this.http
      .post<OtpRequestResponse>(`${this.base}/otp/request`, {
        email,
        purpose: 'LOGIN_OTP',
        name,
      })
      .toPromise();

    if (!res?.ok) {
      throw new Error(res?.error || res?.message || 'Failed to send OTP');
    }

    return res;
  }

  /**
   * ✅ Verify OTP for login
   * POST /api/auth/otp/verify
   *
   * IMPORTANT:
   * - You are sending OTP as PLAIN now (backend expects plain & compares with bcrypt hash).
   */
  async verifyLoginOtp(email: string, otp: string): Promise<OtpVerifyResponse> {
    email = email.toLowerCase().trim();

    // NOTE: keep this line if you want (not used), but not harmful
    // const encryptedOtp = this.encryptOtp(otp);

    const res = await this.http
      .post<OtpVerifyResponse>(`${this.base}/otp/verify`, {
        email,
        purpose: 'LOGIN_OTP',
        otp, // ✅ plain
      })
      .toPromise();

    if (!res?.ok) {
      throw new Error(res?.error || res?.message || 'OTP verification failed');
    }

    // ✅ store session info (same as password login)
    if (res?.token) {
      try {
        localStorage.setItem('auth_token', res.token);
        if (res.user?.email) localStorage.setItem('user_email', res.user.email);
        if (res.user?.role) localStorage.setItem('user_role', res.user.role);
      } catch {}
    }

    return res;
  }

  // 🔐 Forgot password – send OTP
  async forgotPassword(email: string): Promise<ForgotPasswordResponse> {
    email = email.toLowerCase().trim();

    const res = await this.http
      .post<ForgotPasswordResponse>(`${this.base}/password/forgot`, { email })
      .toPromise();

    if (!res?.ok) throw new Error(res?.error || res?.message || 'Failed to send OTP');
    return res;
  }

  /**
   * 🔐 Reset password – verify OTP + update password
   *
   * IMPORTANT:
   * - OTP must be PLAIN (your backend compares plain OTP vs bcrypt hash).
   * - newPassword stays encrypted (backend decrypts using AUTH_SECRET).
   */
  async resetPasswordWithOtp(
    email: string,
    otp: string,
    newPassword: string
  ): Promise<ResetPasswordResponse> {
    email = email.toLowerCase().trim();

    // ✅ DO NOT encrypt OTP (backend expects plain digits)
    const plainOtp = String(otp || '').replace(/\D/g, '').trim();

    // ✅ Keep password encrypted (backend decrypts it)
    const encryptedPassword = this.encryptPassword(newPassword);

    const res = await this.http
      .post<ResetPasswordResponse>(`${this.base}/password/reset`, {
        email,
        otp: plainOtp,                 // ✅ plain OTP
        newPassword: encryptedPassword // ✅ encrypted password
      })
      .toPromise();

    if (!res?.ok) throw new Error(res?.error || res?.message || 'Password reset failed');
    return res;
  }
  // auth.service.ts
async oauthAdopt(jwt: string): Promise<OAuthAdoptResponse> {
  const apiRoot = (environment.apiBase || '').replace(/\/+$/, '');
  const root = apiRoot.endsWith('/api') ? apiRoot : `${apiRoot}`;

  const res = await this.http
    .post<OAuthAdoptResponse>(`${root}/auth/oauth/adopt`, { jwt })
    .toPromise();

  if (!res?.ok) throw new Error((res as any)?.error || 'OAuth adopt failed');

  // optional: store token like normal login
  if (res.token) {
    localStorage.setItem('auth_token', res.token);
    if (res.user?.email) localStorage.setItem('user_email', res.user.email);
    if (res.user?.role) localStorage.setItem('user_role', res.user.role);
  }

  return res;
}
apiBase(): string {
  // returns without trailing slash, WITHOUT forcing /api
  return (environment.apiBase || '').replace(/\/+$/, '');
}

googleClientId(): string {
  return String((environment as any).googleClientId || '').trim();
}

}
