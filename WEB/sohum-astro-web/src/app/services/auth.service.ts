import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';

type LoginResponse = {
  ok: boolean;
  token: string;
  user: { id: string; email: string };
  profile: any | null;
};
type RegisterLoginResponse = {
  ok: boolean;
  id?: string;
  jwt?: string;
  error?: string;
};

@Injectable({ providedIn: 'root' })
export class AuthService {
  // 👇 same normalization logic as your APP AuthService
  private readonly apiRoot = (() => {
    const root = (environment.apiBase || '').replace(/\/+$/, '');
    return root.endsWith('/api') ? root : `${root}/api`;
  })();

  private base = `${this.apiRoot}/auth`;

  constructor(private http: HttpClient) {}

  /** SAME endpoint as the app: POST /api/auth/login-basic */
  async login(email: string, password: string): Promise<LoginResponse> {
    email = email.toLowerCase().trim();

    const res = await this.http
      .post<LoginResponse>(`${this.base}/login-basic`, { email, password })
      .toPromise();

    if (!res?.ok || !res.token) {
      throw new Error('Invalid email or password');
    }

    // minimal persistence for web
    try {
      localStorage.setItem('auth_token', res.token);
      localStorage.setItem('user_email', res.user.email);
    } catch {}

    return res;
  }

  /** Simple way to decide admin vs user on WEB.
   *  Adjust the email list or later hook into a real role API.
   */
  isAdmin(email: string): boolean {
    const adminEmails = [
      'admin@sohumastroai.com',
      'you@yourcompany.com',
      // add more admin emails here
    ];
    return adminEmails.includes(email.toLowerCase());
  }

  getToken(): string | null {
    return localStorage.getItem('auth_token');
  }

  logout() {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('user_email');
  }
  async register(name: string, email: string, password: string): Promise<void> {
  // normalise
  email = email.toLowerCase().trim();

  const payload = { email, password };

  // hit the same endpoint as your app: /api/auth/register-login
  const res = await this.http
    .post<RegisterLoginResponse>(`${this.base}/register-login`, payload)
    .toPromise();

  if (!res?.ok) {
    // backend sends { error: '...' } when it fails
    throw new Error(res?.error || 'Registration failed');
  }

  // For the web flow we don't need to auto-login.
  // User will go to /signin and use email+password to login.
  // If you want auto-login later, we can extend this to store token etc.
}
}
