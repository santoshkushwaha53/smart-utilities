import { Component, computed, signal,inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink,Router } from '@angular/router';
import { ZODIAC, ZodiacSign as SignMeta } from '../../../data/zodiac';

import {
  IonHeader, IonToolbar, IonTitle, IonButtons, IonBackButton,
  IonContent, IonItem, IonLabel, IonInput, IonSelect, IonSelectOption,
  IonButton, IonToggle, IonIcon, IonProgressBar,IonSearchbar
} from '@ionic/angular/standalone';
type IconSign = { id: string; file: string };

@Component({
  standalone: true,
  selector: 'app-zodiac-list',
  imports: [CommonModule, IonContent, IonHeader, IonToolbar, IonTitle, IonSearchbar, RouterLink,IonIcon,IonButtons,IonButton,IonProgressBar],
  
  templateUrl: './zodiac-list.page.html',
  styleUrls: ['./zodiac-list.page.scss']
})
export class ZodiacListPage {
  // flags + selected
  hasDob = false;
  userZodiac: string | null = null;  // title-cased (“Leo”)
  currentSign = '';                   // used by your hero background
  private router = inject(Router);
  // icons live in /assets/icon/ with same names as ids
  signs: IconSign[] = [
    { id: 'Aries',       file: 'aries.png' },
    { id: 'Taurus',      file: 'taurus.png' },
    { id: 'Gemini',      file: 'gemini.png' },
    { id: 'Cancer',      file: 'cancer.png' },
    { id: 'Leo',         file: 'leo.png' },
    { id: 'Virgo',       file: 'virgo.png' },
    { id: 'Libra',       file: 'libra.png' },
    { id: 'Scorpio',     file: 'scorpio.png' },
    { id: 'Sagittarius', file: 'sagittarius.png' },
    { id: 'Capricorn',   file: 'capricorn.png' },
    { id: 'Aquarius',    file: 'aquarius.png' },
    { id: 'Pisces',      file: 'pisces.png' }
  ];

  // "aries" -> "Mar 21 – Apr 19"
  rangeByName = new Map<string, string>(
    ZODIAC.map((m: SignMeta) => [m.name.toLowerCase(), m.rangeText])
  );

  term = signal<string>('');

  ngOnInit() {
    try {
      const raw = localStorage.getItem('guest_profile');
      if (raw) {
        const p = JSON.parse(raw);
        // DOB present?
        if (p?.dob?.y && p?.dob?.m && p?.dob?.d) {
          this.hasDob = true;
          // if caller didn’t store zodiac, compute from DOB
          const computed = this.computeZodiacFromDob(p.dob.m, p.dob.d);
          this.userZodiac = this.titleCase(computed);
        }
        // if page saved zodiac already, prefer it
        if (p?.zodiac) this.userZodiac = this.titleCase(p.zodiac);
      }
      // fallback to last manual choice
      if (!this.userZodiac) {
        const stored = localStorage.getItem('zodiac.sign');
        if (stored) this.userZodiac = this.titleCase(stored);
      }
    } catch {}

    // feed hero
    this.currentSign = this.userZodiac || 'Aries'; // safe default if nothing yet
  }
// progress bar
  progressValue(): number {
    switch (this.step()) {
      case 1: return 0.33;
      case 2: return 0.66;
      default: return 3;
    }
  }
  private _step = signal<1|2|3>(3);
  step = () => this._step();
  // === helpers ===
  private titleCase(s: string) {
    if (!s) return s;
    return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
  }

  iconUrl(s: IconSign) { return `assets/zodiac/sign/${s.file}`; }

  onSearch(ev: any) {
    this.term.set((ev?.target?.value ?? '').toLowerCase().trim());
  }

  // Filter list by search
  filtered = computed(() => {
    const t = this.term();
    if (!t) return this.signs;
    return this.signs.filter(s => s.id.toLowerCase().includes(t));
  });

  // The hero object (based on currentSign)
  heroSign = computed<IconSign | null>(() => {
    return this.filtered().find(s => s.id === this.currentSign) ?? null;
  });

  // Remaining grid (filtered minus hero)
  gridItems = computed<IconSign[]>(() => {
    const list = this.filtered();
    const hero = this.heroSign();
    if (!hero) return list;
    return list.filter(s => s.id !== hero.id);
  });

  // Remember user choice
  persistSign(id: string) {
    const pretty = this.titleCase(id);
    try { localStorage.setItem('zodiac.sign', pretty); } catch {}
  }

  /**
   * Compute Western zodiac from month (1-12) and day (1-31).
   * Ranges are inclusive of start and end dates.
   */
  private computeZodiacFromDob(month: number, day: number): string {
    const md = (m: number, d: number) => m * 100 + d;
    const k = md(month, day);

    if (k >= md(3,21)  && k <= md(4,19))  return 'Aries';
    if (k >= md(4,20)  && k <= md(5,20))  return 'Taurus';
    if (k >= md(5,21)  && k <= md(6,20))  return 'Gemini';
    if (k >= md(6,21)  && k <= md(7,22))  return 'Cancer';
    if (k >= md(7,23)  && k <= md(8,22))  return 'Leo';
    if (k >= md(8,23)  && k <= md(9,22))  return 'Virgo';
    if (k >= md(9,23)  && k <= md(10,22)) return 'Libra';
    if (k >= md(10,23) && k <= md(11,21)) return 'Scorpio';
    if (k >= md(11,22) && k <= md(12,21)) return 'Sagittarius';
    // Capricorn spans year end
    if (k >= md(12,22) || k <= md(1,19))  return 'Capricorn';
    if (k >= md(1,20)  && k <= md(2,18))  return 'Aquarius';
    return 'Pisces'; // Feb 19 – Mar 20
  }


  // back button
  handleBack() {
   
var usertype= localStorage.getItem("Reqform_Landing");
   if(usertype==="Y")
   {
    localStorage.setItem('allow_guest_details', '1');  // ✅ allow
    this.router.navigateByUrl('/guest-details'); 
   }
   else
    {
    this.router.navigateByUrl('/details'); }
   
  }
}
