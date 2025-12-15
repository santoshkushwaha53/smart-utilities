// src/app/services/facebook-auth.service.ts
import { Injectable, NgZone } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { APP_CONFIG } from '../config/app.config';

type Decoded = {
  sub?: string;
  name?: string;
  email?: string;
  picture?: string;
  [k: string]: any;
};

export interface FbAuthResult {
  ok: boolean;
  jwt?: string;
  profile?: { email?: string | null; name?: string | null; picture?: string | null } | null;
  claims?: Decoded | null;
}

function decodeJwt(token: string): Decoded | null {
  try {
    const [, payload] = token.split('.');
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    return JSON.parse(decodeURIComponent(escape(json)));
  } catch {
    return null;
  }
}

function buildStartUrl(apiBase: string, startPath: string) {
  const base = apiBase.replace(/\/+$/, '');
  const path = startPath.startsWith('/') ? startPath : `/${startPath}`;
  return `${base}${path}`;
}

@Injectable({ providedIn: 'root' })
export class FacebookAuthService {
  private tokenKey = 'token';
  private user$ = new BehaviorSubject<Decoded | null>(null);

  constructor(private zone: NgZone) {
    const t = this.getToken();
    if (t) this.user$.next(decodeJwt(t));
  }

  getToken(): string | null {
    try { return localStorage.getItem(this.tokenKey); } catch { return null; }
  }

  get snapshot() { return this.user$.value; }

  async loginWithFacebook(): Promise<FbAuthResult> {
    const START = buildStartUrl(APP_CONFIG.apiBase, APP_CONFIG.oauth.facebook.startPath);
    const { width: w, height: h } = APP_CONFIG.oauth.facebook.popup;

    // center popup
    const topWin = window.top ?? window;
    const y = (topWin.outerHeight ?? innerHeight) / 2 + (topWin.screenY ?? 0) - (h / 2);
    const x = (topWin.outerWidth ?? innerWidth) / 2 + (topWin.screenX ?? 0) - (w / 2);

    console.log('[FB OAuth] opening popup:', START);

    const popup = window.open(
      START,
      'fbLogin',
      `width=${w},height=${h},left=${x},top=${y}`
    );

    if (!popup) throw new Error('Popup blocked');

    const ALLOWED_SENDER = new Set(APP_CONFIG.oauth.allowedMessageSenderOrigins);

    return new Promise<FbAuthResult>((resolve, reject) => {
      let done = false;

      const cleanup = () => {
        window.removeEventListener('message', onMsg);
        clearTimeout(timeout);
      };

      const finish = (data: any) => {
        if (done) return;

        // ✅ you will see this log in MAIN window console once fixed
        console.log('[FB OAuth] received payload:', data);

        if (!data?.ok || !data?.jwt) return;

        done = true;
        cleanup();

        try { popup.close(); } catch {}

        try { localStorage.setItem(this.tokenKey, data.jwt); } catch {}
        const decoded = decodeJwt(data.jwt);

        this.zone.run(() => this.user$.next(decoded));

        const profile =
          data.profile ??
          (decoded
            ? {
                email: decoded.email ?? null,
                name: decoded.name ?? null,
                picture: decoded.picture ?? null,
              }
            : null);

        resolve({ ok: true, jwt: data.jwt, profile, claims: decoded });
      };

      const onMsg = (ev: MessageEvent) => {
        // ✅ MUST match backend origin, ex: http://localhost:4000
        if (!ALLOWED_SENDER.has(ev.origin)) {
          // helpful during debugging
          console.log('[FB OAuth] ignored message from:', ev.origin);
          return;
        }

        finish(ev.data);
      };

      window.addEventListener('message', onMsg);

      const timeout = setTimeout(() => {
        if (done) return;
        done = true;
        cleanup();
        try { popup.close(); } catch {}
        reject(new Error('Login timed out'));
      }, 120000);
    });
  }
}
