import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Preferences } from '@capacitor/preferences';
import { environment } from '../../environments/environment';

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

@Injectable({ providedIn: 'root' })
export class AuthService {
  // ✅ normalize base so it always targets /api/auth
  private readonly apiRoot = (() => {
    const root = (environment.apiBase || '').replace(/\/+$/, '');
    return root.endsWith('/api') ? root : `${root}/api`;
  })();
  private base = `${this.apiRoot}/auth`;

  currentUser = signal<CurrentUser | null>(null);

  // ---- idle handling (5 minutes) ----
  private readonly idleMs = 5 * 60 * 1000;
  private idleTimer: any = null;
  private activityUnsubs: Array<() => void> = [];

  constructor(private http: HttpClient) {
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

  // -------------------- LOGIN VIA API --------------------
  async login(email: string, password: string): Promise<LoginResponse> {
    email = email.toLowerCase().trim();
    try {
      const res = await this.http
        .post<LoginResponse>(`${this.base}/login-basic`, { email, password })
        .toPromise();

      if (!res?.ok || !res.token) throw new Error('Login failed');

      // Build the local snapshot
      const cu: CurrentUser = {
        id: res.user?.id,
        name: res.profile?.first_name
          ? `${res.profile.first_name} ${res.profile?.last_name ?? ''}`.trim()
          : (this.currentUser()?.name ?? ''), // preserve old name if any
        email: res.user?.email ?? email,
        token: res.token,
        profile: res.profile ?? null
      };

      await Preferences.set({ key: CURRENT_USER_KEY, value: JSON.stringify(cu) });
      this.currentUser.set(cu);

      // mirror token (optional)
      try { if (cu.token) { localStorage.setItem('token', cu.token); localStorage.setItem('jwt', cu.token); } } catch {}

      // (re)start idle watcher on successful login
      this.startIdleWatch();

      return res;
    } catch (err: any) {
      // fallback to local auth if server unreachable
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
  async logout(reason?: string) {
    this.stopIdleWatch();
    this.currentUser.set(null);
    await Preferences.remove({ key: CURRENT_USER_KEY });
    try {
      // clear mirrors / cached copies (if any)
      localStorage.removeItem('current_user_v1'); // mirror of Preferences (used by UI/header)
      localStorage.removeItem('token');
      localStorage.removeItem('jwt');
      localStorage.removeItem('access_token');
      sessionStorage.clear(); // optional, safe
      // let any open pages react immediately
      window.dispatchEvent(new Event('app:logout'));
    } catch {}
    // optional: you could broadcast reason
    console.log('Logged out', reason ? `(${reason})` : '');
  }

  /** Treats both registered and guest users the same way; simply clears session. */
  async signOut(): Promise<void> {
    await this.logout('manual-signout');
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
    this.idleTimer = setTimeout(() => { this.logout('idle-timeout'); }, this.idleMs);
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
}

// 🔁 optional alias if some parts inject AuthSessionService
export { AuthService as AuthSessionService };
