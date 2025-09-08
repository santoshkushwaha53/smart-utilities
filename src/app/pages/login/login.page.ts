import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, Validators, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  IonContent, IonHeader, IonToolbar, IonTitle,
  IonList, IonItem, IonInput, IonButton, IonIcon, ToastController, IonNote
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { logoGoogle, logoFacebook, mailOutline, callOutline, logoWhatsapp, moon, planet, sparkles } from 'ionicons/icons';
import { ProfileService } from '../../services/profile.service'; // <-- add
import { AuthService } from '../../services/auth.service';
import { Preferences } from '@capacitor/preferences';
import { AuthSessionService } from '../../services/auth-session.service';
@Component({
  standalone: true,
  selector: 'app-login',
  imports: [
    CommonModule, ReactiveFormsModule,
    IonContent, IonHeader, IonToolbar, IonTitle,
    IonList, IonItem, IonInput, IonButton, IonIcon, IonNote
  ],
  templateUrl: './login.page.html',
  styleUrls: ['./login.page.scss']
})
export class LoginPage {
  emailForm = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
  });

  phoneForm = this.fb.group({
    phone: ['', [Validators.required, Validators.pattern(/^[0-9+\-\s]{6,}$/)]],
    otp: [''],
  });

  loading = false;

  constructor(
    private fb: FormBuilder,
    private auth: AuthService,
    private toast: ToastController,
    private router: Router,
    private session: AuthSessionService,
    private profile: ProfileService              // <-- add this
  ){
    addIcons({ logoGoogle, logoFacebook, mailOutline, callOutline, logoWhatsapp, moon, planet, sparkles });
  }

  // ===== Email login (local) =====
  async loginWithEmail(): Promise<void> {
  if (this.emailForm.invalid) {
    await this.show('Enter a valid email & password');
    return;
  }

  const { email, password } = this.emailForm.value;

  try {
    this.loading = true;
    const res = await this.auth.login(email!, password!); 
// assume it returns { ok, token, user, profile }
if (res?.ok) {
  await this.session.setSession({
    token: res.token,
    user:  res.user,
    profile: res.profile ?? null
  });
}

    const complete = this.auth.profileComplete();
    this.router.navigateByUrl(complete ? '/home' : '/details');
  } catch (e: any) {
    await this.show(e?.message || 'Login failed');
  } finally {
    this.loading = false;
  }
}


  // ===== Google / Facebook placeholders (replace with Firebase or native later) =====
  async loginWithGoogle(): Promise<void> {
    await this.show('Hook Google Sign-In here (Firebase Auth recommended).');
  }

  async loginWithFacebook(): Promise<void> {
    await this.show('Hook Facebook Login here (Firebase Auth recommended).');
  }

  // ===== WhatsApp (not real auth) =====
  loginWithWhatsApp(): void {
    const message = encodeURIComponent('Hello Horoscope AI, I want to sign in.');
    const url = `https://wa.me/?text=${message}`;
    window.open(url, '_blank');
  }

  // ===== Phone (OTP) demo =====
 



  goRegister(): void { this.router.navigateByUrl('/register'); }


  private async show(message: string): Promise<void> {
    (await this.toast.create({ message, duration: 1800 })).present();
  }
}
