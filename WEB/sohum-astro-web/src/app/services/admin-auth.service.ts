import { Injectable } from '@angular/core';
import { Router } from '@angular/router';

@Injectable({ providedIn: 'root' })
export class AdminAuthService {
  private readonly TOKEN_KEY = 'sohum_admin_token';
  private readonly NAME_KEY = 'sohum_admin_name';

  constructor(private router: Router) {}

  // Call this after successful login
  login(token: string, adminName: string) {
    localStorage.setItem(this.TOKEN_KEY, token);
    localStorage.setItem(this.NAME_KEY, adminName);
  }

  logout() {
    localStorage.removeItem(this.TOKEN_KEY);
    localStorage.removeItem(this.NAME_KEY);
    this.router.navigate(['/admin-login']);
  }

  isLoggedIn(): boolean {
    return !!localStorage.getItem(this.TOKEN_KEY);
  }

  getAdminName(): string {
    return localStorage.getItem(this.NAME_KEY) || 'Admin';
  }
}
