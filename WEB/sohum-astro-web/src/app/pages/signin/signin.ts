import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { RouterModule, Router } from '@angular/router';
import { SkyLayerComponent } from '../../shared/sky-layer/sky-layer.component';
import { SkyFxLayerComponent } from '../../shared/sky-fx/sky-fx.component';
import { AuthService } from '../../services/auth.service';

@Component({
  standalone: true,
  selector: 'app-signin',
  imports: [CommonModule, ReactiveFormsModule, RouterModule, SkyLayerComponent, SkyFxLayerComponent],
  templateUrl: './signin.html',
  styleUrls: ['./signin.scss'],
})
export class SigninComponent {
  loading = false;
  errorMsg: string | null = null;

  constructor(
    private fb: FormBuilder,
    private router: Router,
    private auth: AuthService
  ) {}

  form = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
  });

  async submit() {
    if (this.form.invalid || this.loading) return;

    const { email, password } = this.form.value;
    if (!email || !password) return;

    this.loading = true;
    this.errorMsg = null;

    try {
      // 👇 SAME backend call as your mobile app
      const res = await this.auth.login(email, password);

      const userEmail = res.user.email;
      const isAdmin = this.auth.isAdmin(userEmail);

      // 🔁 ONE login button, TWO flows:
      if (isAdmin) {
        // admin section (dashboard + upload APK etc.)
        this.router.navigate(['/dashboard']);
      } else {
        // normal horoscope user – send to main site
        this.router.navigate(['/user-dashboard']);
      }
    } catch (e: any) {
      console.error(e);
      this.errorMsg = e?.message || 'Login failed. Please try again.';
    } finally {
      this.loading = false;
    }
  }

  back() {
    this.router.navigateByUrl('/');
  }
}
