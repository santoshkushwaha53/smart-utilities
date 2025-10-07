import { Injectable, NgZone } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { APP_CONFIG } from '../config/app.config';

type Decoded = { sub?: string; name?: string; email?: string; picture?: string; [k: string]: any };
export interface FbAuthResult {
  ok: boolean;
  jwt?: string;
  profile?: { email?: string | null; name?: string | null; picture?: string | null } | null;
  claims?: { sub?: string; name?: string; email?: string; picture?: string; [k: string]: any } | null;
}
function decodeJwt(token: string): Decoded | null {
  try {
    const [, payload] = token.split('.');
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    // decodeURIComponent(escape()) keeps compatibility for non-UTF8 payloads
    return JSON.parse(decodeURIComponent(escape(json)));
  } catch { return null; }
}

/** ⬅️ NEW: typed result your pages can use */
export interface FbAuthResult {
  ok: boolean;
  jwt?: string;
  /** optional profile coming from server or derived from claims */
  profile?: { email?: string | null; name?: string | null; picture?: string | null } | null;
  /** decoded claims from the JWT (handy if you need sub/email/etc) */
  claims?: Decoded | null;
}

@Injectable({ providedIn: 'root' })
export class FacebookAuthService {
  private tokenKey = 'token';
  private user$ = new BehaviorSubject<Decoded | null>(null);

  constructor(private zone: NgZone) {
    // hydrate from storage
    const t = this.getToken();
    if (t) this.user$.next(decodeJwt(t));
  }

  getToken(): string | null {
    try { return localStorage.getItem(this.tokenKey); } catch { return null; }
  }

  get user() { return this.user$.asObservable(); }
  get snapshot() { return this.user$.value; }

  logout() {
    try { localStorage.removeItem(this.tokenKey); } catch {}
    this.user$.next(null);
  }

  /** ⬅️ CHANGED: returns FbAuthResult instead of void (old callers can still ignore the value) */
  async loginWithFacebook(): Promise<FbAuthResult> {
  const API = APP_CONFIG.apiBase;                       // e.g. http://localhost:4000
  const API_ORIGIN = new URL(API).origin;               // sender origin
  const START = `${API}${APP_CONFIG.oauth.facebook.startPath}`;
  const { width: w, height: h } = APP_CONFIG.oauth.facebook.popup;

  const topWin = window.top ?? window;
  const y = (topWin.outerHeight ?? window.innerHeight) / 2 + (topWin.screenY ?? 0) - (h / 2);
  const x = (topWin.outerWidth ?? window.innerWidth) / 2 + (topWin.screenX ?? 0) - (w / 2);
  const popup = window.open(START, 'fbLogin', `width=${w},height=${h},left=${x},top=${y}`);
  if (!popup) throw new Error('Popup blocked. Please allow popups and try again.');

  return new Promise<FbAuthResult>((resolve, reject) => {
    const timeout = setTimeout(() => {
      window.removeEventListener('message', onMsg);
      try { popup.close(); } catch {}
      reject(new Error('Login timed out'));
    }, 120000);

    const onMsg = (ev: MessageEvent) => {
      // DEBUG: you should see this once the popup posts the token
      console.log('FB msg from', ev.origin, 'expected', API_ORIGIN, ev.data);

      if (ev.origin !== API_ORIGIN) return;
      const data = ev.data as { ok?: boolean; jwt?: string; profile?: any; error?: string };
      if (data?.error && !data?.ok) {
        clearTimeout(timeout);
        window.removeEventListener('message', onMsg);
        try { popup.close(); } catch {}
        return reject(new Error(data.error));
      }
      if (!data?.ok || !data?.jwt) return;

      clearTimeout(timeout);
      window.removeEventListener('message', onMsg);
      try { popup.close(); } catch {}

      // store raw token for later
      try { localStorage.setItem(this.tokenKey, data.jwt); } catch {}
      const decoded = decodeJwt(data.jwt);
      this.zone.run(() => this.user$.next(decoded));

      const profile =
        data.profile ??
        (decoded ? { email: decoded.email ?? null, name: decoded.name ?? null, picture: decoded.picture ?? null } : null);

      resolve({ ok: true, jwt: data.jwt, profile, claims: decoded });
    };

    window.addEventListener('message', onMsg);
  });
}
}
