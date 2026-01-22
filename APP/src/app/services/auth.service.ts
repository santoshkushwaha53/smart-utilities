import { Injectable, signal,inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Preferences } from '@capacitor/preferences';
import { environment } from '../../environments/environment';
import { LocalDbService } from '../db/db.service';
import { AppContextService } from '../services/app-context.service';
import { Router } from '@angular/router';
// Profile/session service
import { AuthSessionService } from './auth-session.service';
// guest_profile localStorage service
import { LocalDbService as GuestProfileDbService } from '../db/guest-db.service';
import * as CryptoJS from 'crypto-js';
// keep your existing keys
const CURRENT_USER_KEY = 'current_user_v1';

type CurrentUser = {
  id?: string;            // from API
  name: string;
  email: string;
  passwordHash?: string;  // local fallback only
  token?: string;         // JWT from API (/login-basic or OAuth or /register-login)
  profile?: any | null;   // optional profile blob returned by API
};

type LoginResponse = {
  ok: boolean;
  token: string;
  user: { id: string; email: string };
  profile: any | null;
   error?: string;
  message?: string;
};

/* -------------------- NEW: API response helpers (non-breaking) -------------------- */
type ApiRegisterLoginResponse = {
  ok: boolean;
  id?: string;
  jwt?: string;           // /register-login returns jwt
  error?: string;
};

type ApiRegisterFullResponse = {
  ok: boolean;
  id?: string;
  token?: string;         // /user_deatils (full register) returns token
  error?: string;
};

type ApiMeResponse = {
  ok: boolean;
  claims?: {
    sub: string;
    email?: string;
    name?: string | null;
    picture?: string | null;
    providers?: string[];
    needs_email?: boolean;
  };
  profile?: any | null;
  error?: string;
};
export interface ProfileRow {
  id: string; // primary key (email in lowercase)
  firstName: string;
  lastName?: string;
  email: string;
  gender: 'male' | 'female' | 'non-binary';
  relationship?: 'single' | 'married' | 'engaged' | 'soulmate' | 'difficult';
  birth: { year: number; month: number; day: number };
  birthTimeKnown?: boolean;
  birthTime?: string;
  countryCode?: string;
  city?: string;
  zodiac?: string;
  createdAt: number;
  updatedAt: number;
}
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

type ForgotPasswordResponse = { ok: boolean; message?: string; error?: string };
type ResetPasswordResponse = { ok: boolean; message?: string; error?: string };
@Injectable({ providedIn: 'root' })
export class AuthService {
    // 🔐 MUST match AUTH_SECRET on the backend
  private readonly authSecret =
    (environment as any).authSecret || 'CHANGE_THIS_TO_A_LONG_RANDOM_SECRET';// ✅ normalize base so it always targets /api/auth
  private readonly apiRoot = (() => {
    const root = (environment.apiBase || '').replace(/\/+$/, '');
    return root.endsWith('/api') ? root : `${root}/api`;
  })();
  private base = `${this.apiRoot}/auth`;

  currentUser = signal<CurrentUser | null>(null);
private router = inject(Router);
  private session = inject(AuthSessionService);
  private prefsDb = inject(LocalDbService);
  private guestDb = inject(GuestProfileDbService);
  // ---- idle handling (5 minutes) ----
  private readonly idleMs = 5 * 60 * 1000;
  private idleTimer: any = null;
  private activityUnsubs: Array<() => void> = [];

  constructor(private http: HttpClient,private localDb: LocalDbService,   // 👈 add this
    private ctx: AppContextService,) {
    // restore session on app start
    this.restoreFromStorage().then(() => {
      if (this.currentUser()) this.startIdleWatch();
    });
  }

  // ------- OLD HELPERS you already had (kept for fallback) -------
  private async loadUsers(): Promise<Array<{name:string; email:string; passwordHash:string}>> {
    const raw = (await Preferences.get({ key: 'users_v1' })).value;
    return raw ? JSON.parse(raw) : [];
  }
  private async saveUsers(users: Array<{name:string; email:string; passwordHash:string}>) {
    await Preferences.set({ key: 'users_v1', value: JSON.stringify(users) });
  }
  private async sha256Hex(text: string) {
    const data = new TextEncoder().encode(text);
    const buf = await crypto.subtle.digest('SHA-256', data);
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2,'0')).join('');
  }

  // -------------------- REGISTER (unchanged behavior) --------------------
  async register(name: string, email: string, password: string) {
    email = email.toLowerCase().trim();

    // split full name into first/last for the API if you ever send them
    const parts = (name || '').trim().split(/\s+/);
    const first_name = parts[0] || '';
    const last_name  = parts.slice(1).join(' ') || null;

    try {
      const payload = { email, password };
      const res = await this.http
        .post<{ ok: boolean; id?: string; error?: string; jwt?: string }>(`${this.base}/register-login`, payload)
        .toPromise();

      if (!res?.ok || !res.id) {
        throw new Error(res?.error || 'Registration failed');
      }

      // Store JWT too if API returned it
      const cu: CurrentUser = { id: res.id, name, email, token: res.jwt || undefined, profile: null };
      await Preferences.set({ key: CURRENT_USER_KEY, value: JSON.stringify(cu) });
      this.currentUser.set(cu);

      // mirror token (optional but helpful across webviews/tabs)
      try { if (cu.token) { localStorage.setItem('token', cu.token); localStorage.setItem('jwt', cu.token); } } catch {}

      this.startIdleWatch();
      return cu;

    } catch (err: any) {
      // graceful fallback to local register if API unreachable
      if (err?.status === 0 || err?.name === 'HttpErrorResponse') {
        console.warn('API unreachable, falling back to local register()', err);
        return this.registerLocal(name, email, password);
      }
      const msg = err?.error?.error || err?.message || 'Registration error';
      throw new Error(msg);
    }
  }

  // --------- Optional: your original local register as fallback ----------
  private async registerLocal(name: string, email: string, password: string) {
    const users = await this.loadUsers();
    if (users.some(u => u.email === email)) throw new Error('Email already registered');
    const passwordHash = await this.sha256Hex(password);
    users.push({ name, email, passwordHash });
    await this.saveUsers(users);

    const cu: CurrentUser = { name, email, passwordHash, token: undefined, profile: null };
    await Preferences.set({ key: CURRENT_USER_KEY, value: JSON.stringify(cu) });
    this.currentUser.set(cu);
    this.startIdleWatch();
    return cu;
  }
  /** 🔐 AES encrypt + "enc:" prefix */
  private encryptPassword(plain: string): string {
    const cipher = CryptoJS.AES.encrypt(plain, this.authSecret).toString(); // base64
    return `enc:${cipher}`;
  }
  // -------------------- LOGIN VIA API --------------------
  async login(email: string, password: string): Promise<LoginResponse> {
  email = email.toLowerCase().trim();
    const encryptedPassword = this.encryptPassword(password);
  try {
    const res = await this.http
      .post<LoginResponse>(`${this.base}/login-basic`, { email, password: encryptedPassword, })
      .toPromise();

    if (!res?.ok || !res.token) throw new Error('Login failed');

    const primaryEmail = (res.profile?.email ?? res.user?.email ?? email).toLowerCase();

    // Build the local snapshot for auth
    const cu: CurrentUser = {
      id: res.user?.id,
      name: res.profile?.first_name
        ? `${res.profile.first_name} ${res.profile?.last_name ?? ''}`.trim()
        : (this.currentUser()?.name ?? ''),
      email: primaryEmail,
      token: res.token,
      profile: res.profile ?? null
    };

    // 1) Save auth snapshot to Capacitor Preferences (existing behavior)
    await Preferences.set({ key: CURRENT_USER_KEY, value: JSON.stringify(cu) });
    this.currentUser.set(cu);

    // 2) Save full profile into LocalDbService
    if (res.profile) {
      const row = this.mapApiProfileToRow(res.profile, primaryEmail);
      await this.localDb.upsert(row);
      // 3) Update header from the same profile row
      this.ctx.updateFromProfile({
        firstName: row.firstName,
        lastName: row.lastName,
        email: row.email,
        zodiac_sign: row.zodiac,
      });
    } else {
      // if no profile returned, at least update header with email/name
      this.ctx.updateFromProfile({
        firstName: cu.name,
        email: cu.email,
      });
    }

    // 4) (Optional) mirror full user snapshot for AppContextService.hydrate on reload:
    try {
      localStorage.setItem('current_user_v1', JSON.stringify(cu));
    } catch {}

    // 5) Mirror token (existing)
    try {
      if (cu.token) {
        localStorage.setItem('token', cu.token);
        localStorage.setItem('jwt', cu.token);
      }
    } catch {}

    // 6) Restart idle watcher
    this.startIdleWatch();

    return res;
  } catch (err: any) {
    // existing error handling
    if (err?.status === 0 || err?.name === 'HttpErrorResponse') {
      console.warn('API unreachable, trying local login()', err);
      return this.loginLocal(email, password);
    }
    const msg = err?.error?.error || err?.message || 'Login failed';
    throw new Error(msg);
  }
}


  // ---------- Local login fallback (uses users_v1 list) ----------
  private async loginLocal(email: string, password: string): Promise<LoginResponse> {
    const users = await this.loadUsers();
    const u = users.find(x => x.email.toLowerCase() === email);
    if (!u) throw new Error('Invalid email or password');

    const hash = await this.sha256Hex(password);
    if (hash !== u.passwordHash) throw new Error('Invalid email or password');

    const cu: CurrentUser = { name: u.name, email: u.email, passwordHash: u.passwordHash, token: undefined, profile: null };
    await Preferences.set({ key: CURRENT_USER_KEY, value: JSON.stringify(cu) });
    this.currentUser.set(cu);
    this.startIdleWatch();

    // shape it like the API for consistency
    return {
      ok: true,
      token: '', // none in local mode
      user: { id: cu.id || '', email: cu.email },
      profile: null
    };
  }

  // -------------------- LOGOUT --------------------
 /**
   * Full logout:
   * - clear in-memory session
   * - clear Capacitor Preferences DB for this user
   * - clear guest_profile and flags from localStorage
   * - redirect to landing-start
   */
  async logout(): Promise<void> {
    try {
      const profile = this.session.profile();

      // if you store id/email in profile, extract it (adapt field names)
      const userId: string | undefined =
        profile?.id ||
        profile?.email ||
        profile?.userId;

      // 1️⃣ Clear in-memory profile
      this.session.clearProfile();

      // 2️⃣ Clear Capacitor Preferences DB for this user
      if (userId) {
        await this.prefsDb.clearUserData(userId.toLowerCase());
      }

      // 3️⃣ Clear guest_profile and flags from localStorage
      this.guestDb.clearProfile();             // removes 'guest_profile'
      localStorage.removeItem('IsGuestUser');  // your guest flag if used

      // Optionally: clear any other app-specific keys
      // localStorage.removeItem('SomeOtherKey');

      // 4️⃣ Clear sessionStorage (short-lived stuff, safe to wipe)
      sessionStorage.clear();

      // 5️⃣ Redirect to landing start – clean entry point
      await this.router.navigateByUrl('/landing-start', { replaceUrl: true });
    } catch (err) {
      console.error('Error during logout:', err);
      // Fallback redirect
      await this.router.navigateByUrl('/landing-start', { replaceUrl: true });
    }
  }

  /** Treats both registered and guest users the same way; simply clears session. */
  async signOut(): Promise<void> {
    await this.logout();
  }

  /** Lightweight helper if you ever want different treatment for guest users. */
  isGuestUser(): boolean {
    const cu = this.currentUser();
    // consider “guest” if no token & no passwordHash, or an id prefixed with guest-
    return !!cu && !cu.token && !cu.passwordHash || !!cu?.id?.startsWith?.('guest-');
  }

  // -------------------- SESSION HELPERS --------------------
  private async restoreFromStorage() {
    const raw = (await Preferences.get({ key: CURRENT_USER_KEY })).value;
    if (raw) {
      try { this.currentUser.set(JSON.parse(raw)); } catch { await Preferences.remove({ key: CURRENT_USER_KEY }); }
    }
    // ✅ adopt token from localStorage if Preferences missing it (helps webviews/tabs)
  try {
  const cur = this.currentUser();
  if (!cur?.token) {
    const t = localStorage.getItem('token') || localStorage.getItem('jwt') || localStorage.getItem('access_token');
    if (t) {
      const merged: CurrentUser = { ...(cur || { name: '', email: '' }), token: t };
      await Preferences.set({ key: CURRENT_USER_KEY, value: JSON.stringify(merged) }).catch(() => {});
      this.currentUser.set(merged);
    }
  }
} catch {}
  }

  // quick helpers your pages can use
  getToken(): string | undefined { return this.currentUser()?.token; }
  // ✅ compat with code/interceptors that call auth.token()
  token(): string { return this.getToken() ?? ''; }

  profile(): any | null { return this.currentUser()?.profile ?? null; }
  profileComplete(): boolean {
    const p = this.profile();
    return !!(p && (p.first_name || p.last_name || p.zodiac_sign)); // adjust rules as you like
  }
  isLoggedIn(): boolean { return !!this.currentUser()?.email && (!!this.currentUser()?.token || !!this.currentUser()?.passwordHash); }

  // -------------------- IDLE WATCH --------------------
  private startIdleWatch() {
    this.stopIdleWatch(); // clear any previous
    const events: Array<keyof WindowEventMap> = ['mousemove', 'keydown', 'click', 'touchstart', 'scroll', 'focus'];
    const reset = () => this.resetIdleTimer();
    events.forEach(evt => {
      const handler = () => reset();
      window.addEventListener(evt, handler, { passive: true });
      this.activityUnsubs.push(() => window.removeEventListener(evt, handler as EventListener));
    });
    this.resetIdleTimer();
  }

  private resetIdleTimer() {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => { this.logout(); }, this.idleMs);
  }

  private stopIdleWatch() {
    if (this.idleTimer) { clearTimeout(this.idleTimer); this.idleTimer = null; }
    this.activityUnsubs.forEach(unsub => { try { unsub(); } catch {} });
    this.activityUnsubs = [];
  }

  /* =============================================================================
   *                      APPENDED AUTH-API METHODS (UI SIDE)
   * ============================================================================= */

  /** Call unified API: POST /api/auth/register-login */
  async apiRegisterOrLogin(email: string, password: string): Promise<ApiRegisterLoginResponse> {
    const payload = { email: email.toLowerCase().trim(), password };
    const res = await this.http
      .post<ApiRegisterLoginResponse>(`${this.base}/register-login`, payload)
      .toPromise();

    // If a JWT is returned, adopt it (non-breaking enhancement)
    if (res?.ok && res.jwt) {
      await this.adoptOAuthJWT(res.jwt);
    }
    return res!;
  }

  /** Call full register SP: POST /api/auth/user_deatils (typo kept to avoid breaking) */
  async apiRegisterFull(body: {
    email: string; password: string; first_name: string;
    last_name?: string | null; date_of_birth?: string | null;
    gender?: 'male'|'female'|'non-binary'|'other'|null;
    relationship?: 'single'|'married'|'engaged'|'soulmate'|'difficult'|null;
    zodiac_sign?: string | null;
  }): Promise<ApiRegisterFullResponse> {
    const res = await this.http
      .post<ApiRegisterFullResponse>(`${this.base}/user_deatils`, {
        ...body,
        email: body.email.toLowerCase().trim()
      })
      .toPromise();

    if (res?.ok && res.token) {
      await this.setToken(res.token);
    }
    return res!;
  }

  /** Fetch current claims/profile (if you create /api/auth/me later) */
  async apiMe(): Promise<{ ok: boolean; claims?: any; profile?: any } | null> {
    const token = this.getToken();
    if (!token) return null;
    try {
      return (await this.http.get<{ ok: boolean; claims?: any; profile?: any }>(
        `${this.base}/me`,
        { headers: { Authorization: `Bearer ${token}` } }
      ).toPromise()) ?? null;
    } catch {
      return null;
    }
  }

  /** Store a JWT */
  async setToken(token: string) {
    const cu = this.currentUser() || ({ name: '', email: '' } as CurrentUser);
    const merged: CurrentUser = { ...cu, token };
    await Preferences.set({ key: CURRENT_USER_KEY, value: JSON.stringify(merged) });
    this.currentUser.set(merged);
    try { localStorage.setItem('token', token); localStorage.setItem('jwt', token); } catch {}
    this.startIdleWatch();
  }

  /** Adopt a JWT coming from OAuth popup or /register-login */
  async adoptOAuthJWT(jwt: string, profile?: { email?: string | null; name?: string | null; picture?: string | null } | null) {
    const snapshot = this.currentUser() || { name: '', email: '' };
    const cu = {
      ...snapshot,
      token: jwt,
      name: profile?.name || snapshot.name || '',
      email: profile?.email || snapshot.email || '',
      profile: snapshot.profile ?? null
    };

    await Preferences.set({ key: CURRENT_USER_KEY, value: JSON.stringify(cu) });
    this.currentUser.set(cu);
    try { if (jwt) { localStorage.setItem('token', jwt); localStorage.setItem('jwt', jwt); } } catch {}
    this.startIdleWatch();
  }

  /** Check if an app_userlogin row exists for email */
  async apiUserExists(email: string): Promise<boolean> {
    const e = email.toLowerCase().trim();
    try {
      const res = await this.http.get<any>(`${this.base}/who/${encodeURIComponent(e)}`).toPromise();
      return !!res?.email; // your /who returns a row or null
    } catch {
      return false;
    }
  }

  /** Ensure email is present in app_userlogin (requires Bearer) */
  async apiEnsureEmailExists(email: string): Promise<{ ok: boolean }> {
    const token = this.getToken();
    if (!token) return { ok: false };
    try {
      return await this.http.post<{ ok: boolean }>(
        `${this.base}/ensure-email`,
        { email },
        { headers: { Authorization: `Bearer ${token}` } }
      ).toPromise() as { ok: boolean };
    } catch {
      return { ok: false };
    }
  }
  private mapApiProfileToRow(
  profile: any,
  fallbackEmail: string
): Omit<ProfileRow, 'createdAt' | 'updatedAt'> {
  const email = (profile?.email ?? fallbackEmail).toLowerCase();
  const birthIso = profile?.birth as string | undefined;

  let birth = { year: 0, month: 0, day: 0 };
  if (birthIso) {
    const d = new Date(birthIso);
    // use UTC to avoid timezone shifts
    birth = {
      year: d.getUTCFullYear(),
      month: d.getUTCMonth() + 1,
      day: d.getUTCDate(),
    };
  }

  return {
    id: email, // primary key = email lowercase
    firstName: profile?.first_name ?? '',
    lastName: profile?.last_name ?? undefined,
    email,
    gender: (profile?.gender as 'male' | 'female' | 'non-binary') ?? 'male',
    relationship: profile?.relationship as any, // your API already sends 'single'
    birth,
    birthTimeKnown: false,
    birthTime: undefined,
    countryCode: profile?.country ?? undefined,
    city: profile?.city ?? undefined,
    zodiac: profile?.zodiac_sign ?? undefined,
  };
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
  async requestOtp(
  email: string,
  purpose: 'LOGIN_OTP' | 'VERIFY_EMAIL',
  name = 'User'
): Promise<OtpRequestResponse> {
  email = email.toLowerCase().trim();

  const res = await this.http
    .post<OtpRequestResponse>(`${this.base}/otp/request`, {
      email,
      purpose,
      name,
    })
    .toPromise();

  if (!res?.ok) throw new Error(res?.error || res?.message || 'Failed to send OTP');
  return res;
}

async verifyOtp(
  email: string,
  otp: string,
  purpose: 'LOGIN_OTP' | 'VERIFY_EMAIL'
): Promise<OtpVerifyResponse> {
  email = email.toLowerCase().trim();

  const res = await this.http
    .post<OtpVerifyResponse>(`${this.base}/otp/verify`, {
      email,
      purpose,
      otp, // plain
    })
    .toPromise();

  if (!res?.ok) throw new Error(res?.error || res?.message || 'OTP verification failed');

  // optional localStorage mirrors (same as your existing)
  if (res?.token) {
    try {
      localStorage.setItem('auth_token', res.token);
      if (res.user?.email) localStorage.setItem('user_email', res.user.email);
      if (res.user?.role) localStorage.setItem('user_role', res.user.role);
    } catch {}
  }

  return res;
}
// auth.service.ts
async adoptOAuth(jwt: string) {
  return this.http.post(
    `${environment.apiBase}/auth/oauth/adopt`,
    { jwt }
  ).toPromise();
}
// ---------- SETTINGS/PROFILE SNAPSHOT (non-breaking) ----------
private readonly SNAPSHOT_KEY = 'session_snapshot_v1';

saveSessionSnapshot(res: any) {
  try {
    const snap = {
      user: res?.user ?? null,
      profile: res?.profile ?? null,
      savedAt: new Date().toISOString(),
    };
    localStorage.setItem(this.SNAPSHOT_KEY, JSON.stringify(snap));
  } catch {}
}


/** Read snapshot from localStorage. */
private readSnapshot(): any | null {
  try {
    return JSON.parse(localStorage.getItem(this.SNAPSHOT_KEY) || 'null');
  } catch {
    return null;
  }
}
checkEmailExists(email: string): Promise<{
  ok: boolean;
  email: string;
  email_valid: boolean;
  exists: boolean;
  email_verified: boolean;
  active?: boolean;
  is_block?: boolean;
}> {
  return this.http
    .post<any>(`${environment.apiBase}/auth/check-email`, { email })
    .toPromise();
}
// auth.service.ts
setInitialPassword(email: string, newPassword: string) {
  return this.http.post(`${environment.apiBase}/auth/password/initial`, {
    email,
    newPassword, // encrypt here if you’re doing that
  });
}
/**
 * Get value by "property name" from profile first, then user.
 * Supports nested paths like: "notification_prefs.notifyHour"
 *
 * Examples:
 *  getSetting('theme') -> profile.theme OR user.theme
 *  getSetting('birth_chart') -> profile.birth_chart OR user.birth_chart
 *  getSetting('notification_prefs.notifyHour') -> profile.notification_prefs.notifyHour
 */
getSetting<T = any>(path: string, fallback?: T): T {
  const snap = this.readSnapshot();
  const profile = snap?.profile ?? null;
  const user = snap?.user ?? null;

  const pick = (obj: any, p: string) => {
    if (!obj || !p) return undefined;
    const parts = p.split('.').filter(Boolean);
    let cur = obj;
    for (const k of parts) {
      if (cur == null) return undefined;
      cur = cur[k];
    }
    return cur;
  };

  // profile wins
  const v1 = pick(profile, path);
  if (v1 !== undefined && v1 !== null) return v1 as T;

  // then user
  const v2 = pick(user, path);
  if (v2 !== undefined && v2 !== null) return v2 as T;

  return fallback as T;
}

/** Optional: clear snapshot on logout */
private clearSnapshot() {
  try { localStorage.removeItem(this.SNAPSHOT_KEY); } catch {}
}

}

// 🔁 optional alias if some parts inject AuthSessionService
export { AuthService as AuthSessionService };
