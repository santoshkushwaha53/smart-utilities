// src/app/pages/register/register.component.ts
import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  FormBuilder,
  Validators,
  ReactiveFormsModule,
  AbstractControl,
  ValidationErrors,
  ValidatorFn,
} from '@angular/forms';
import { RouterModule, Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { SkyLayerComponent } from '../../shared/sky-layer/sky-layer.component';
import { SkyFxLayerComponent } from '../../shared/sky-fx/sky-fx.component';

// ---- validators (same logic as mobile RegisterPage) ----
const strongPassword: ValidatorFn = (ctrl: AbstractControl): ValidationErrors | null => {
  const v = String(ctrl.value ?? '');
  return v.length >= 6 && /[A-Za-z]/.test(v) && /\d/.test(v) ? null : { weak: true };
};

const match = (other: string): ValidatorFn => (ctrl: AbstractControl): ValidationErrors | null => {
  const parent = ctrl.parent;
  if (!parent) return null;
  const o = parent.get(other);
  return o && ctrl.value === o.value ? null : { mismatch: true };
};

@Component({
  standalone: true,
  selector: 'app-register',
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterModule,
    SkyLayerComponent,
    SkyFxLayerComponent,
  ],
  templateUrl: './register.component.html',
  styleUrls: ['./register.component.scss'],
})
export class RegisterComponent {
  loading = false;
  errorMsg: string | null = null;
  successMsg: string | null = null;

  form = this.fb.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, strongPassword]],
    confirm: ['', [Validators.required, match('password')]],
  });

  constructor(
    private fb: FormBuilder,
    private http: HttpClient,
    private router: Router
  ) {}

  get f() {
    return this.form.controls;
  }

  async submit() {
    if (this.loading) return;

    // normalize
    const raw = this.form.getRawValue();
    const name = (raw.name ?? '').trim();
    const email = (raw.email ?? '').trim().toLowerCase();
    const password = raw.password ?? '';

    this.form.patchValue({ name, email });

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.errorMsg = 'Please fix the highlighted fields.';
      return;
    }

    this.loading = true;
    this.errorMsg = null;
    this.successMsg = null;

    // same base logic as app AuthService
    const apiRoot = (environment.apiBase || '').replace(/\/+$/, '');
    const root = apiRoot.endsWith('/api') ? apiRoot : `${apiRoot}/api`;
    const url = `${root}/auth/register-login`;

    this.http
      .post<{ ok: boolean; id?: string; error?: string; jwt?: string }>(url, {
        email,
        password,
      })
      .subscribe({
        next: (res) => {
          if (!res?.ok || !res.id) {
            this.errorMsg = res?.error || 'Failed to create account.';
            return;
          }

          this.successMsg = 'Account created! You can now sign in.';
          // optional: small delay then go to signin
          setTimeout(() => this.router.navigate(['/signin']), 1000);
        },
        error: (err) => {
          console.error(err);
          const msg =
            err?.error?.error ||
            err?.error?.message ||
            err?.message ||
            'Failed to create account.';
          if ((err?.status ?? 0) === 409 || /exists|registered/i.test(msg)) {
            this.errorMsg = 'This email is already registered.';
            this.f.email.setErrors({ taken: true });
          } else {
            this.errorMsg = msg;
          }
        },
        complete: () => {
          this.loading = false;
        },
      });
  }

  goSignin() {
    this.router.navigate(['/signin']);
  }

  goHome() {
    this.router.navigate(['/']);
  }
}
