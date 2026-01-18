import { Injectable, signal, computed } from '@angular/core';
import { Preferences } from '@capacitor/preferences';

const KEY = 'session_v1';

export type SessionPayload = {
  token?: string;
  // user?: { id: string; email: string; name?: string };
  user?:any;
  profile?: any; // whatever you return from /login
};

@Injectable({ providedIn: 'root' })
export class AuthSessionService {
  // in-memory signal (fast reads anywhere)
  private _session = signal<SessionPayload | null>(null);
  session = computed(() => this._session());
  isAuthed = computed(() => !!this._session()?.token);
  user = computed(() => this._session()?.user ?? null);
  profile = computed(() => this._session()?.profile ?? null);
  token = computed(() => this._session()?.token ?? '');

  setProfile(profile: any) {
    const current = this._session();
    this._session.set({
      ...(current || {}),
      profile
    } as SessionPayload);
  }

  /** call once at app start */
  async hydrate(): Promise<void> {
    const raw = (await Preferences.get({ key: KEY })).value;
    if (raw) this._session.set(JSON.parse(raw));

    // [ADD] Fallback: if no token in Preferences, adopt any token mirrored in localStorage
    try {
      const cur = this._session();
      const hasToken = !!cur?.token;
      if (!hasToken) {
        const t =
          localStorage.getItem('token') ||
          localStorage.getItem('jwt') ||
          localStorage.getItem('access_token');
        if (t) {
          const next: SessionPayload = { ...(cur || {}), token: t };
          this._session.set(next);
          await Preferences.set({ key: KEY, value: JSON.stringify(next) });
        }
      }
    } catch {}
  }

  /** set after successful login */
  async setSession(s: SessionPayload): Promise<void> {
    this._session.set(s);
    await Preferences.set({ key: KEY, value: JSON.stringify(s) });

    // [ADD] Mirror token to localStorage so other tabs / native webviews can reuse it
    try {
      if (s?.token) {
        localStorage.setItem('token', s.token);
        localStorage.setItem('jwt', s.token); // some code reads 'jwt'
      }
    } catch {}
  }

  /** update only the profile (avoid re-login) */
  async patchProfile(profile: any): Promise<void> {
    const cur = this._session();
    if (!cur) return;
    const next = { ...cur, profile };
    this._session.set(next);
    await Preferences.set({ key: KEY, value: JSON.stringify(next) });
  }

  /** clear on logout */
  async clear(): Promise<void> {
    this._session.set(null);
    await Preferences.remove({ key: KEY });
    // [ADD] Also clear mirrored tokens
    try {
      localStorage.removeItem('token');
      localStorage.removeItem('jwt');
      localStorage.removeItem('access_token');
    } catch {}
  }

  /** HARD RESET: completely clear session (use on logout). */
  clearAll() {
    this._session.set(null);
    // If you mirror anything to storage, clear it here too:
    try {
      localStorage.removeItem('guest_profile');
      localStorage.removeItem('Reqform_Landing');
      localStorage.removeItem('IsGuestUser');
      localStorage.removeItem('allow_guest_details');
      localStorage.removeItem('STEP_KEY');

      // [ADD] also clear token mirrors in a hard reset
      localStorage.removeItem('token');
      localStorage.removeItem('jwt');
      localStorage.removeItem('access_token');
       localStorage.removeItem('allow_guest_details');
        localStorage.removeItem('Reqform_Landing');
        localStorage.removeItem('guest_profile');
        localStorage.removeItem('STEP_KEY');
        localStorage.removeItem('IsGuestUser');
        localStorage.removeItem('zodiac.sign');
        localStorage.removeItem('tokenKey');
       
    } catch {}
  }

  // =========================
  // [ADD] Quality-of-life APIs
  // =========================

  /** Get the current JWT as a plain string (useful outside signals) */
  getToken(): string | undefined {
    return this._session()?.token || undefined;
  }

  /** Set/replace only the token (preserving user/profile) */
  async setToken(token: string): Promise<void> {
    const cur = this._session() || {};
    const next: SessionPayload = { ...cur, token };
    await this.setSession(next);
  }

  /**
   * Adopt an auth API response and store token/user/profile if present.
   * Works with both:
   *  - /api/auth/login-basic → { ok, token, user, profile }
   *  - /api/auth/register-login → { ok, id, jwt }
   */
  async adoptAuthResponse(resp: any): Promise<void> {
    const cur = this._session() || {};
    const token = resp?.token || resp?.jwt || cur.token;
    const user = resp?.user || cur.user;
    const profile = ('profile' in (resp || {})) ? resp.profile : cur.profile;

    const next: SessionPayload = { token, user, profile };
    await this.setSession(next);
  }

  /** Convenience header for manual calls when you don’t use an interceptor */
  getAuthHeader(): { [k: string]: string } | undefined {
    const t = this.getToken();
    return t ? { Authorization: `Bearer ${t}` } : undefined;
  }

  /** Update only the user object (keep token/profile) */
  async setUser(user: { id: string; email: string; name?: string }): Promise<void> {
    const cur = this._session() || {};
    const next: SessionPayload = { ...cur, user };
    await this.setSession(next);
  }
  private _profile: any = null;

 

  clearProfile() {
    this._profile = null;
  }
}
