import { Injectable, signal } from '@angular/core';
import { environment } from '../../../environments/environment';

const SESSION_KEY = 'smartai_admin_v1';
const SESSION_TTL = 8 * 60 * 60 * 1000; // 8 hours

interface StoredSession {
  token: string;
  expires: number;
}

/**
 * AdminAuthService — lightweight client-side admin authentication.
 *
 * Strategy:
 *  1. On login, SHA-256 the entered password using the Web Crypto API.
 *  2. Compare the hex digest against environment.adminPasswordHash.
 *  3. On match, store a time-limited session token in localStorage.
 *  4. The guard checks isLoggedIn() on every navigation to /admin/*.
 *
 * To change the password:
 *  - Pick a new password.
 *  - Run in the browser console:
 *      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('newpass'));
 *      console.log([...new Uint8Array(buf)].map(b=>b.toString(16).padStart(2,'0')).join(''));
 *  - Paste the hash into environment.adminPasswordHash in both env files.
 *  - Redeploy.
 */
@Injectable({ providedIn: 'root' })
export class AdminAuthService {
  readonly loggedIn = signal(this.checkSession());

  // ─── Public API ──────────────────────────────────────────────────────────

  isLoggedIn(): boolean {
    return this.checkSession();
  }

  async login(password: string): Promise<boolean> {
    const hash = await this.sha256(password);
    if (hash !== environment.adminPasswordHash) return false;

    const session: StoredSession = {
      token: crypto.randomUUID(),
      expires: Date.now() + SESSION_TTL,
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    this.loggedIn.set(true);
    return true;
  }

  logout(): void {
    localStorage.removeItem(SESSION_KEY);
    this.loggedIn.set(false);
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  private checkSession(): boolean {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return false;
      const session: StoredSession = JSON.parse(raw);
      if (Date.now() > session.expires) {
        localStorage.removeItem(SESSION_KEY);
        return false;
      }
      return !!session.token;
    } catch {
      return false;
    }
  }

  private async sha256(text: string): Promise<string> {
    const buf = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(text)
    );
    return [...new Uint8Array(buf)]
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
}
