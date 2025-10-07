import { Injectable, signal, computed } from '@angular/core';
import { Preferences } from '@capacitor/preferences';

const KEY = 'session_v1';

export type SessionPayload = {
  token?: string;
  user?: { id: string; email: string; name?: string };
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
  }

  /** set after successful login */
  async setSession(s: SessionPayload): Promise<void> {
    this._session.set(s);
    await Preferences.set({ key: KEY, value: JSON.stringify(s) });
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
    } catch {}
  }
}
