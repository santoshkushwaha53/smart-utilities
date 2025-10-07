import { Injectable, isDevMode } from '@angular/core';
import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth, signInWithPopup, signInWithRedirect, GoogleAuthProvider, FacebookAuthProvider,
  RecaptchaVerifier, signInWithPhoneNumber, onAuthStateChanged, signOut, User
} from 'firebase/auth';
import { firebaseConfig } from '../config/firebase';

@Injectable({ providedIn: 'root' })
export class FirebaseAuthService {
  private auth = (() => {
    if (!getApps().length) initializeApp(firebaseConfig);
    return getAuth();
  })();

  user: User | null = null;

  constructor(){
    onAuthStateChanged(this.auth, u => this.user = u);
  }

  async google() {
    const provider = new GoogleAuthProvider();
    if (isDevMode()) return signInWithPopup(this.auth, provider);
    return signInWithRedirect(this.auth, provider);
  }

  async facebook() {
    const provider = new FacebookAuthProvider();
    provider.addScope('email');
    if (isDevMode()) return signInWithPopup(this.auth, provider);
    return signInWithRedirect(this.auth, provider);
  }

  /** Must be called once to prepare the reCAPTCHA container (web) */
  makeRecaptcha(containerId = 'recaptcha-container') {
    // container must exist in the DOM
    // @ts-ignore
    if (!window.recaptchaVerifier) {
      // @ts-ignore
      window.recaptchaVerifier = new RecaptchaVerifier(this.auth, containerId, {
        size: 'invisible'
      });
    }
    // @ts-ignore
    return window.recaptchaVerifier as RecaptchaVerifier;
  }

  async phoneStart(phone: string) {
    const verifier = this.makeRecaptcha();
    return signInWithPhoneNumber(this.auth, phone, verifier);
  }

  async signOut(){ return signOut(this.auth); }
}
