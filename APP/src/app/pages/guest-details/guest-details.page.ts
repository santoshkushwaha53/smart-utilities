import { Component, signal } from '@angular/core';
import {
  IonHeader, IonToolbar, IonTitle, IonButtons, IonBackButton,
  IonContent, IonItem, IonLabel, IonInput, IonSelect, IonSelectOption,
  IonButton, IonToggle, IonIcon, IonProgressBar
} from '@ionic/angular/standalone';
import { Router } from '@angular/router';
import { NgIf, NgFor } from '@angular/common';
import { FormsModule } from '@angular/forms';

interface GuestDob { y: number; m: number; d: number; }
interface GuestProfile { name?: string|null; dob?: GuestDob|null; zodiac?: string|null; }

const KEY = 'guest_profile';
const STEP_KEY = 'guest_step';

class LocalDbService {
  getProfile(): GuestProfile | null {
    const r = localStorage.getItem(KEY);
    return r ? JSON.parse(r) : null;
  }
  saveProfile(p: GuestProfile) {
    localStorage.setItem(KEY, JSON.stringify(p));
  }
  upsertProfile(partial: Partial<GuestProfile>) {
    const cur = this.getProfile() ?? {};
    this.saveProfile({ ...cur, ...partial });
  }
}

@Component({
  selector: 'app-guest-details',
  standalone: true,
  imports: [
    IonHeader, IonToolbar, IonTitle, IonButtons, IonBackButton,
    IonContent, IonItem, IonLabel, IonInput, IonSelect, IonSelectOption,
    IonButton, IonToggle, IonIcon, IonProgressBar,
    NgIf, NgFor, FormsModule
  ],
  templateUrl: './guest-details.page.html',
  styleUrls: ['./guest-details.page.scss']
})
export class GuestDetailsPage {
  private db = new LocalDbService();

  constructor(private router: Router) {
    // restore saved profile
    const p = this.db.getProfile();
    if (p?.name) this.name = p.name.trim();
    if (p?.dob?.y && p?.dob?.m && p?.dob?.d) {
      this.year = p.dob.y;
      this.month = p.dob.m;
      this.recalcDays();
      this.day = p.dob.d;
      // align wheel if DOB exists
      if (this.isDobValid()) this.onDobChange();
    }

    // restore step (but DO NOT allow step 2 if name is empty)
    const savedStep = Number(localStorage.getItem(STEP_KEY) || '1') as 1|2;
    if (savedStep === 2 && !this.hasValidName()) {
      // 🔒 guard against stale storage after logout or manual tampering
      this._step.set(1);
      localStorage.setItem(STEP_KEY, '1');
    } else {
      this._step.set(savedStep);
    }
  }
name = '';

  onNameInput(ev: Event) {
    const value = (ev as any).detail?.value ?? '';
    const formatted = this.formatName(value);
    if (formatted !== value) {
      this.name = formatted; // ngModel updates the input visually
    }
  }

  formatName(v: string): string {
    if (!v) return '';
    const clean = v.replace(/[^A-Za-z]/g, '').slice(0, 10);
    return clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase();
  }
  // back button
  handleBack() {
    if (this.step() === 2) {
      this.persistStep(1);
      return;
    }
    if (window.history.length > 1) {
      history.back();
    } else {
      this.router.navigateByUrl('/landing-start');
    }
  }

  private _step = signal<1|2>(1);
  step = () => this._step();


  day: number | null = null;
  month: number | null = null;
  year: number | null = null;
  hasBirthTime = false;

  months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  years: number[] = [];
  days: number[] = [];

  // --- Spotlight wheel (minimal state) ---
  ringSrc = 'assets/images/dob-inner2.png';
  angleDeg = 0;
  private currentDeg = 0;
  private offsetDeg = 0; // adjust in ±30° steps if your PNG isn't aligned (try 0 first)

  ngOnInit() {
    const nowY = new Date().getFullYear();
    for (let y = nowY; y >= 1940; y--) this.years.push(y);
    this.recalcDays();
  }

  // progress bar
  progressValue(): number {
    switch (this.step()) {
      case 1: return 0.33;
      case 2: return 0.66;
      default: return 1;
    }
  }

  // header title
  stepName(): string {
    return this.step() === 1 ? 'Name' :
           this.step() === 2 ? 'Birth' :
           'Zodiac';
  }

  private daysInMonth(y: number, m: number) {
    return new Date(y || 2000, m || 1, 0).getDate();
  }

  recalcDays() {
    const y = this.year ?? 2000;
    const m = this.month ?? 1;
    const max = this.daysInMonth(y, m);
    this.days = Array.from({ length: max }, (_, i) => i + 1);
    if (this.day && this.day > max) this.day = max;
  }

  isDobValid() {
    return !!(this.day && this.month && this.year);
  }

  /** ✅ Added: strict name validation used everywhere */
  private hasValidName(): boolean {
    return !!this.name && this.name.trim().length > 0;
  }

  // persist step (but prevent forcing step 2 when name is empty)
  persistStep(s: 1|2) {
    // ✅ Guard: never persist step 2 unless name is valid
    if (s === 2 && !this.hasValidName()) {
      this._step.set(1);
      localStorage.setItem(STEP_KEY, '1');
      return;
    }
    this._step.set(s);
    localStorage.setItem(STEP_KEY, String(s));
  }

  // used by template
  goBackToStepOne() {
    this.persistStep(1);
  }

  next() {
    // ✅ Block advancing to DOB if name is empty
    if (!this.hasValidName()) {
      // keep you on step 1; optionally show a toast in the template
      this.persistStep(1);
      return;
    }
    this.db.upsertProfile({ name: this.name.trim() });
    this.persistStep(2);
  }

  skip() {
    this.router.navigateByUrl('/zodiac');
  }

  save() {
    // store zodiac name too (optional)
    let zodiac: string | null = null;
    if (this.isDobValid()) {
      const idx = this.getZodiacIndex(this.month!, this.day!);
      const names = ['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
      zodiac = names[idx];
    }
    this.db.upsertProfile({
      name: this.name.trim(),
      dob: { y: this.year!, m: this.month!, d: this.day! },
      zodiac
    });
    this.router.navigateByUrl('/zodiac');
  }

  // === minimal spin handlers ===
  onDobChange() {
    if (!this.isDobValid()) return;
    const idx = this.getZodiacIndex(this.month!, this.day!);
    this.spinTo(idx);
  }

  // returns 0..11 (Aries..Pisces) based on month/day
  private getZodiacIndex(m: number, d: number): number {
    const key = m * 100 + d;
    const from = [
      321, 420, 521, 621, 723, 823, 923, 1023, 1122, 1222, 120, 219
      // Aries, Taurus, Gemini, Cancer, Leo, Virgo, Libra, Scorpio, Sag, Capricorn, Aquarius, Pisces
    ];
    if (key >= 1222 || key < 120) return 9; // Capricorn
    let idx = 0;
    for (let i = 0; i < 10; i++) if (key >= from[i]) idx = i;
    if (key >= 120 && key < 219) idx = 10;   // Aquarius
    if (key >= 219 && key < 321) idx = 11;   // Pisces
    return idx;
  }

  private spinTo(signIndex: number) {
    const sector = signIndex * 30;
    const target = this.offsetDeg - sector;
    let d = (target - this.currentDeg) % 360;
    d = (d + 540) % 360 - 180;      // shortest path
    const final = this.currentDeg + d + 360; // add one full spin
    this.currentDeg = final;
    this.angleDeg = final;          // bound to CSS var
  }
}
