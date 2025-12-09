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

  /** 🔐 AES encrypt + "enc:" prefix */
  private encryptPassword(plain: string): string {
    const cipher = CryptoJS.AES.encrypt(plain, this.authSecret).toString(); // base64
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

  logout() {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('user_email');
    localStorage.removeItem('user_role');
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
}
