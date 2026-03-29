import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AdminAuthService } from '../../../core/services/admin-auth.service';

@Component({
  selector: 'app-admin-login',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './admin-login.page.html',
  styleUrl: './admin-login.page.scss',
})
export class AdminLoginPage {
  private readonly auth   = inject(AdminAuthService);
  private readonly router = inject(Router);

  password    = '';
  showPass    = false;
  loading     = signal(false);
  error       = signal('');
  attempts    = 0;
  lockedUntil = 0;

  get isLocked(): boolean {
    return Date.now() < this.lockedUntil;
  }

  get lockSecondsLeft(): number {
    return Math.ceil((this.lockedUntil - Date.now()) / 1000);
  }

  async submit(): Promise<void> {
    if (this.isLocked) return;
    if (!this.password.trim()) {
      this.error.set('Enter your password.');
      return;
    }

    this.loading.set(true);
    this.error.set('');

    try {
      const ok = await this.auth.login(this.password);
      if (ok) {
        this.router.navigate(['/admin/seo']);
      } else {
        this.attempts++;
        this.password = '';

        if (this.attempts >= 5) {
          this.lockedUntil = Date.now() + 60_000; // 60 s lockout
          this.error.set('Too many attempts. Try again in 60 seconds.');
          this.attempts = 0;
        } else {
          this.error.set(`Incorrect password. ${5 - this.attempts} attempt${5 - this.attempts === 1 ? '' : 's'} remaining.`);
        }
      }
    } finally {
      this.loading.set(false);
    }
  }

  onKeyDown(e: KeyboardEvent): void {
    if (e.key === 'Enter') this.submit();
  }
}
