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
  token?: string;         // JWT from /login-basic
  profile?: any | null;   // optional profile blob returned by API
};

type LoginResponse = {
  ok: boolean;
  token: string;
  user: { id: string; email: string };
  profile: any | null;
};

@Injectable({ providedIn: 'root' })
export class AuthService {
  private base = `${environment.apiBase}/auth`;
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

  // -------------------- REGISTER (unchanged) --------------------
  async register(name: string, email: string, password: string) {
    email = email.toLowerCase().trim();

    // split full name into first/last for the API if you ever send them
    const parts = (name || '').trim().split(/\s+/);
    const first_name = parts[0] || '';
    const last_name  = parts.slice(1).join(' ') || null;

    try {
      const payload = { email, password };
      const res = await this.http
        .post<{ ok: boolean; id?: string; error?: string }>(`${this.base}/register-login`, payload)
        .toPromise();

      if (!res?.ok || !res.id) {
        throw new Error(res?.error || 'Registration failed');
      }

      const cu: CurrentUser = { id: res.id, name, email, token: undefined, profile: null };
      await Preferences.set({ key: CURRENT_USER_KEY, value: JSON.stringify(cu) });
      this.currentUser.set(cu);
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

  // -------------------- NEW: LOGIN VIA API --------------------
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
    // optional: you could broadcast reason
    console.log('Logged out', reason ? `(${reason})` : '');
  }

  // -------------------- SESSION HELPERS --------------------
  private async restoreFromStorage() {
    const raw = (await Preferences.get({ key: CURRENT_USER_KEY })).value;
    if (!raw) return;
    try {
      const parsed: CurrentUser = JSON.parse(raw);
      this.currentUser.set(parsed);
    } catch {
      // corrupted storage, clear it
      await Preferences.remove({ key: CURRENT_USER_KEY });
    }
  }

  // quick helpers your pages can use
  getToken(): string | undefined { return this.currentUser()?.token; }
  isLoggedIn(): boolean { return !!this.currentUser()?.email && (!!this.currentUser()?.token || !!this.currentUser()?.passwordHash); }
  profile(): any | null { return this.currentUser()?.profile ?? null; }
  profileComplete(): boolean {
    const p = this.profile();
    return !!(p && (p.first_name || p.last_name || p.zodiac_sign)); // adjust rules as you like
  }

  // -------------------- IDLE WATCH --------------------
  private startIdleWatch() {
    this.stopIdleWatch(); // clear any previous

    const events: Array<keyof WindowEventMap> = ['mousemove', 'keydown', 'click', 'touchstart', 'scroll', 'focus'];
    const reset = () => this.resetIdleTimer();

    // attach listeners
    events.forEach(evt => {
      const handler = () => reset();
      window.addEventListener(evt, handler, { passive: true });
      this.activityUnsubs.push(() => window.removeEventListener(evt, handler as EventListener));
    });

    // start timer
    this.resetIdleTimer();
  }

  private resetIdleTimer() {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => {
      // force logout after idle
      this.logout('idle-timeout');
    }, this.idleMs);
  }

  private stopIdleWatch() {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    this.activityUnsubs.forEach(unsub => {
      try { unsub(); } catch {}
    });
    this.activityUnsubs = [];
  }
}
