import { Component } from '@angular/core';
import { CommonModule, NgIf } from '@angular/common';
import {
  FormBuilder, Validators, ReactiveFormsModule,
  AbstractControl, ValidationErrors, ValidatorFn
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  IonContent, IonItem, IonInput, IonButton, ToastController
,IonSpinner} from '@ionic/angular/standalone';
import { AuthService } from '../../services/auth.service';

// ---- Validators ----
const strongPassword: ValidatorFn = (ctrl: AbstractControl) => {
  const v = String(ctrl.value ?? '');
  return v.length >= 6 && /[A-Za-z]/.test(v) && /\d/.test(v) ? null : { weak: true };
};
const match = (other: string): ValidatorFn => (ctrl: AbstractControl) => {
  const parent = ctrl.parent; if (!parent) return null;
  const o = parent.get(other);
  return o && ctrl.value === o.value ? null : { mismatch: true };
};

@Component({
  standalone: true,
  selector: 'app-register',
  imports: [
    CommonModule, NgIf, ReactiveFormsModule, RouterLink,
    IonContent, IonItem, IonInput, IonButton,IonSpinner
  ],
  templateUrl: './register.page.html',
  styleUrls: ['./register.page.scss']
})
export class RegisterPage {
  form = this.fb.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, strongPassword]],
    confirm: ['', [Validators.required, match('password')]],
  });

  loading = false;

  constructor(
    private fb: FormBuilder,
    private auth: AuthService,
    private toast: ToastController,
    private router: Router
  ) {}

 async submit(): Promise<void> {
  if (this.loading) return; // prevent double click

  // Normalize early
  const raw = this.form.getRawValue();
  const name = (raw.name ?? '').trim();
  const email = (raw.email ?? '').trim().toLowerCase();
  const password = raw.password ?? '';

  // Client validation
  this.form.patchValue({ name, email }); // keep UI in sync
  if (this.form.invalid) {
    this.form.markAllAsTouched();
    await this.show('Please fix the highlighted fields.');
    return;
  }

  // (Optional) quick strength check
  if (password.length < 8) {
    await this.show('Password must be at least 8 characters.');
    this.form.controls['password']?.markAsTouched();
    return;
  }

  try {
    this.loading = true;

    await this.auth.register(name, email, password);

    await this.show('Account created!');
    // go to Details page after successful registration
    await this.router.navigateByUrl('/details', { replaceUrl: true });
  } catch (e: any) {
    // Handle common API error shapes
    const msg =
      e?.error?.error ||            // { error: "..." }
      e?.error?.message ||          // { message: "..." }
      e?.message ||                 // Error("...")
      'Failed to create account.';

    // Friendly message for common cases
    if ((e?.status ?? 0) === 409 || /exists|registered/i.test(msg)) {
      await this.show('This email is already registered.');
      this.form.controls['email']?.setErrors({ taken: true });
    } else {
      await this.show(msg);
    }
  } finally {
    this.loading = false;
  }
}


  get f() { return this.form.controls; }

  private async show(message: string) {
    (await this.toast.create({ message, duration: 1800 })).present();
  }
}
