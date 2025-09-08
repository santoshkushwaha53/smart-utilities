import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, Validators, ReactiveFormsModule } from '@angular/forms';
import { addIcons } from 'ionicons';
import {
  IonContent, IonItem, IonInput, IonButton, IonLabel, IonToggle,
  IonSelect, IonSelectOption, IonIcon, IonList, ToastController
} from '@ionic/angular/standalone';
import { combineLatest, startWith } from 'rxjs';
import { Router } from '@angular/router';
import { chevronBackOutline, chevronForwardOutline } from 'ionicons/icons';
import { AuthService } from '../../services/auth.service';
import { LocalDbService, ProfileRow } from '../../db/db.service';
import { UserApiService } from '../../services/user-store.service';
import { AuthSessionService } from '../../services/auth-session.service';

type Country = { code: string; name: string; cities?: string[] };
type ZodiacSign = { id: string; file: string };

const COUNTRIES: Country[] = [
  { code: 'US', name: 'United States',  cities: ['New York','Los Angeles','Chicago','San Francisco','Boston','Seattle'] },
  { code: 'IN', name: 'India',          cities: ['Mumbai','Delhi','Bengaluru','Hyderabad','Pune','Kolkata'] },
  { code: 'GB', name: 'United Kingdom', cities: ['London','Manchester','Birmingham','Leeds','Glasgow'] },
  { code: 'CA', name: 'Canada',         cities: ['Toronto','Vancouver','Montreal','Calgary','Ottawa'] },
  { code: 'AU', name: 'Australia',      cities: ['Sydney','Melbourne','Brisbane','Perth','Adelaide'] },
  { code: 'SG', name: 'Singapore',      cities: ['Singapore'] },
];
type Gender = 'male' | 'female' | 'non-binary';
const REL_VALUES = ['single','married','engaged','soulmate','difficult'] as const;
type Relationship = typeof REL_VALUES[number];
function isRelationship(v: unknown): v is Relationship {
  return typeof v === 'string' && (REL_VALUES as readonly string[]).includes(v);
}

type Analyze = { sign:string; element:string; polarity:string; planet:string };
type EditField = null | 'name' | 'gender' | 'birth' | 'zodiac';

@Component({
  standalone: true,
  selector: 'app-details',
  imports: [
    CommonModule, ReactiveFormsModule,
    IonContent, IonItem, IonInput, IonButton, IonLabel, IonToggle,
    IonSelect, IonSelectOption, IonIcon, IonList
  ],
  templateUrl: './details.page.html',
  styleUrls: ['./details.page.scss']
})
export class DetailsPage {
  private fb      = inject(FormBuilder);
  private toast   = inject(ToastController);
  private router  = inject(Router);
  private auth    = inject(AuthService);
  private db      = inject(LocalDbService);
  private userApi = inject(UserApiService);
  private session = inject(AuthSessionService);
displayGender(v: Gender | string | null | undefined): string {
    if (!v) return '—';
    const map = { male: 'Male', female: 'Female', 'non-binary': 'Non-binary' } as const;
    return map[v as keyof typeof map] ?? (v[0].toUpperCase() + v.slice(1));
  }
  titleCase(v?: string | null) {
  if (!v) return '—';
  return v.charAt(0).toUpperCase() + v.slice(1);
}
// inside DetailsPage class
isGender(value: 'male' | 'female' | 'non-binary'): boolean {
  return this.form.controls.gender.value === value;
}

  // --- UI state ------------------------------------------------
  step         = signal(0);                 // 0..3
  viewMode     = signal(false);             // read-only card
  profile      = signal<ProfileRow | null>(null);
  editFromView = signal<EditField>(null);   // when tapped a single row

  // --- analysis (optional) ------------------------------------
  result = signal<Analyze | null>(null);

  // --- Options -------------------------------------------------
  now   = new Date();
  years = signal<number[]>(Array.from({ length: 101 }, (_, i) => this.now.getFullYear() - i));
  months = signal(
    [
      'January','February','March','April','May','June',
      'July','August','September','October','November','December'
    ].map((label, i) => ({ value: i + 1, label }))
  );
  days = signal<number[]>([]);
  countries = signal<Country[]>(COUNTRIES);
  citySuggestions = signal<string[]>([]);

  // Zodiac icons (put PNGs in /assets/icon/)
  signs: ZodiacSign[] = [
    { id: 'Aries',       file: 'Aries.png' },
    { id: 'Taurus',      file: 'Taurus.png' },
    { id: 'Gemini',      file: 'Gemini.png' },
    { id: 'Cancer',      file: 'Cancer.png' },
    { id: 'Leo',         file: 'Leo.png' },
    { id: 'Virgo',       file: 'Virgo.png' },
    { id: 'Libra',       file: 'Libra.png' },
    { id: 'Scorpio',     file: 'Scorpio.png' },
    { id: 'Sagittarius', file: 'Sagittarius.png' },
    { id: 'Capricorn',   file: 'Capricorn.png' },
    { id: 'Aquarius',    file: 'Aquarius.png' },
    { id: 'Pisces',      file: 'Pisces.png' }
  ];
  selectedSign = signal<string | null>(null);
  iconUrl(s: ZodiacSign) { return `/assets/icon/${s.file}`; }
  chooseSign(id: string) { this.selectedSign.set(id); }

  // --- Form ----------------------------------------------------
 form = this.fb.group({
  firstName: ['', [Validators.required, Validators.minLength(2)]],
  // lock to lowercase + nonNullable (no null/undefined)
  gender: this.fb.control<Gender>('female', { nonNullable: true }),
  relationship: ['single', [Validators.required]],
  lastName: [''],
  email: [''],
  year:  [null as number | null, [Validators.required]],
  month: [null as number | null, [Validators.required]],
  day:   [null as number | null, [Validators.required]],
  birthTimeKnown: [false],
  birthTime: [{ value: '', disabled: true }],
  countryCode: [''],
  city: ['']
});


  constructor() {
     addIcons({
    'chevron-back-outline': chevronBackOutline,
    'chevron-forward-outline': chevronForwardOutline,
  });
    // Prefill email from login session (if present)
    const u = this.auth.currentUser();
    if (u) this.form.patchValue({ email: u.email || '' });

    // If session already has a server profile, show it
    const sp = this.session.profile();
    if (sp) {
      const mapped = this.mapSessionProfileToLocal(sp);
      this.profile.set(mapped);
      this.viewMode.set(true);
      this.patchFormFromProfile(mapped);
    }

    // Watchers
    const y$ = this.form.controls.year.valueChanges.pipe(startWith(this.form.controls.year.value));
    const m$ = this.form.controls.month.valueChanges.pipe(startWith(this.form.controls.month.value));
    combineLatest([y$, m$]).subscribe(([y, m]) => this.updateDays(y, m));
    this.updateDays(this.form.controls.year.value, this.form.controls.month.value);

    this.form.controls.birthTimeKnown.valueChanges
      .pipe(startWith(this.form.controls.birthTimeKnown.value))
      .subscribe(known => {
        if (known) this.form.controls.birthTime.enable({ emitEvent: false });
        else       this.form.controls.birthTime.disable({ emitEvent: false });
      });
      
  }

  // Refresh when entering (also works on back navigation)
  async ionViewWillEnter() { await this.loadProfileToView(); }
  async ngOnInit()         { await this.loadProfileToView(); }

  private async loadProfileToView() {
    // Prefer session profile
    const sp = this.session.profile();
    if (sp) {
      const mapped = this.mapSessionProfileToLocal(sp);
      this.profile.set(mapped);
      this.viewMode.set(true);
      this.patchFormFromProfile(mapped);
      return;
    }

    // Fallback to local DB by email
    const id = (this.form.controls.email.value || '').toLowerCase().trim();
    if (!id) { this.viewMode.set(false); return; }
    const saved = await this.db.get(id); // ProfileRow | null

    if (saved && this.db.isComplete(saved)) {
      this.profile.set(saved);
      this.viewMode.set(true);
      this.patchFormFromProfile(saved);
    } else {
      this.viewMode.set(false);
    }
  }

  private patchFormFromProfile(p: ProfileRow) {
    this.form.patchValue({
      firstName: p.firstName,
      lastName:  p.lastName ?? '',
      email:     p.email ?? '',
      gender:    p.gender,
      relationship: p.relationship ?? 'single',
      year:  (p.birth?.year  || null),
      month: (p.birth?.month || null),
      day:   (p.birth?.day   || null),
      birthTimeKnown: !!p.birthTimeKnown,
      birthTime: p.birthTime ?? '',
      countryCode: p.countryCode ?? '',
      city: p.city ?? ''
    }, { emitEvent: false });

    if (p.zodiac) this.selectedSign.set(p.zodiac);
    this.updateDays(this.form.controls.year.value, this.form.controls.month.value);
  }

private mapSessionProfileToLocal(sp: any): ProfileRow {
  // sp.birth is ISO like "2025-02-02T17:01:00.000Z"
  const isoBirth: string | null | undefined = sp?.birth;
  let birth: ProfileRow['birth'] = { year: 0, month: 0, day: 0 };
  let birthTime: string | undefined;

  if (isoBirth) {
    const dt = new Date(isoBirth);
    if (!isNaN(dt.getTime())) {
      // Use local date parts for friendlier UX;
      // if you prefer UTC, switch to getUTC*
      birth = {
        year: dt.getFullYear(),
        month: dt.getMonth() + 1,
        day: dt.getDate(),
      };
      // Store HH:mm (24h) for the <input type="time">
      const hh = String(dt.getHours()).padStart(2, '0');
      const mm = String(dt.getMinutes()).padStart(2, '0');
      birthTime = `${hh}:${mm}`;
    }
  }

  const createdAt = sp?.created_at ? new Date(sp.created_at).getTime() : Date.now();
  const updatedAt = sp?.updated_at ? new Date(sp.updated_at).getTime() : Date.now();

  return {
    id: (sp?.email || '').toLowerCase(),
    firstName: sp?.first_name || '',
    lastName: sp?.last_name || undefined,
    email: sp?.email || '',
    gender: sp?.gender || 'Female',
    relationship: sp?.relationship || undefined,

    birth,
    birthTimeKnown: !!birthTime,
    birthTime,

    countryCode: sp?.country || undefined,   // keep code in the model…
    city: sp?.city || undefined,
    zodiac: sp?.zodiac_sign || undefined,

    createdAt,
    updatedAt,
  };
}
formatLabel(v: string | null | undefined): string {
  if (!v) return '—';
  if (v === 'non-binary') return 'Non-binary';
  return v.charAt(0).toUpperCase() + v.slice(1);
}

private countryName(code?: string | null): string {
  if (!code) return '—';
  const found = this.countries().find(c => c.code === code);
  return found ? found.name : code; // fallback to code if unknown
}

formatPlace(p: ProfileRow): string {
  const city = p.city || '—';
  const country = this.countryName(p.countryCode);
  return country && country !== '—' ? `${city}, ${country}` : city;
}

formatTime12(hhmm?: string): string {
  if (!hhmm) return '—';
  const [hStr, mStr] = hhmm.split(':');
  let h = Number(hStr);
  if (!Number.isFinite(h)) return '—';
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${mStr} ${ampm}`;
}


  // ---- view grid row -> open specific section ----------------
  openField(field: Exclude<EditField, null>) {
    this.viewMode.set(false);
    this.editFromView.set(field);
    switch (field) {
      case 'name':   this.step.set(0); break;
      case 'gender': this.step.set(1); break;
      case 'birth':  this.step.set(2); break;
      case 'zodiac': this.step.set(3); break;
    }
  }

  // ---- wizard helpers ----------------------------------------
  back() { if (!this.viewMode()) this.step.update(v => Math.max(0, v - 1)); }

  async next() {
    if (this.step() === 0 && this.form.controls.firstName.invalid) {
      return this.note('Please enter your name.');
    }
    if (this.step() === 1 &&
        (this.form.controls.gender.invalid || this.form.controls.relationship.invalid)) {
      return this.note('Please select your gender and relationship status.');
    }
    if (this.step() === 2 &&
       (!this.form.controls.year.value || !this.form.controls.month.value || !this.form.controls.day.value)) {
      return this.note('Please complete your birth details.');
    }
    if (this.step() === 2) {
      const sign = this.signFromDob(this.form.controls.month.value!, this.form.controls.day.value!);
      this.selectedSign.set(sign);
    }
    this.step.update(v => Math.min(3, v + 1));
  }

  async finish() {
    try {
      await this.saveProfile();
      const id = (this.form.controls.email.value || '').toLowerCase().trim();
      this.profile.set(await this.db.get(id));
      this.viewMode.set(true);
      this.editFromView.set(null);
    } catch (err: any) {
      this.note(err?.message || 'Could not save.');
    }
  }

  startEdit() {
    const p = this.profile();
    if (p) this.patchFormFromProfile(p);
    this.viewMode.set(false);
    this.step.set(0);
    this.editFromView.set(null);
  }

  // ---- data helpers ------------------------------------------
  private updateDays(year: number | null, month: number | null) {
    if (!year || !month) { this.days.set([]); this.form.controls.day.setValue(null); return; }
    const dim = new Date(year, month, 0).getDate();
    this.days.set(Array.from({ length: dim }, (_, i) => i + 1));
  }

  onCityInput(q: string) {
    const code = this.form.controls.countryCode.value || '';
    const cities = this.countries().find(c => c.code === code)?.cities || [];
    const query = (q || '').toLowerCase();
    this.citySuggestions.set(query ? cities.filter(c => c.toLowerCase().includes(query)).slice(0, 6) : []);
  }

  pickCity(city: string) {
    this.form.controls.city.setValue(city);
    this.citySuggestions.set([]);
  }

  private signFromDob(month: number, day: number): string {
    const cut = [20,19,21,20,21,21,23,23,23,23,22,22];
    const names = ['Capricorn','Aquarius','Pisces','Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius'];
    return day < cut[month - 1] ? names[(month + 10) % 12] : names[month % 12];
  }
onPrimaryAction() {
  if (this.editFromView()) {
    // single-field edit → just save
    this.finish();
  } else {
    // wizard flow
    if (this.step() < 3) {
      this.next();
    } else {
      this.finish();
    }
  }
}

  private async saveProfile() {
  const v = this.form.getRawValue();
  const email = (v.email || '').toLowerCase().trim();

  // Build payload for server (all optional fields -> null if empty)
  const payload = {
    email,
    first_name: v.firstName!,
    last_name: v.lastName || null,
    date_of_birth:
      (v.year && v.month && v.day)
        ? `${v.year}-${String(v.month).padStart(2,'0')}-${String(v.day).padStart(2,'0')}`
        : null,
    gender: v.gender || null,
    relationship: isRelationship(v.relationship) ? v.relationship : null,
    zodiac_sign: this.selectedSign() ?? null,

    // ⬇️ NEW: pass country & city to API
    country_code: (v.countryCode || '').trim() || null,
    city: (v.city || '').trim() || null,

    // ⬇️ Optional: pass birth time if toggled on
    birth_time: v.birthTimeKnown
      ? ((v.birthTime || '').trim() || null)
      : null
  };

  // 1) Save/Update on server
  const apiRes = await this.userApi.saveOrUpdate(payload);
  if (!apiRes.ok) throw new Error(apiRes.error || 'Could not save to server');

  // 2) Mirror to local DB (unchanged)
  const row = await this.db.upsert({
    id: email,
    firstName: v.firstName!,
    lastName: v.lastName || undefined,
    email,
    gender: v.gender!,
    relationship: isRelationship(v.relationship) ? v.relationship : undefined,

    birth: { year: v.year!, month: v.month!, day: v.day! },
    birthTimeKnown: !!v.birthTimeKnown,
    birthTime: v.birthTimeKnown ? (v.birthTime || undefined) : undefined,

    // ⬇️ NEW locally too
    countryCode: (v.countryCode || undefined),
    city: (v.city || undefined),

    zodiac: this.selectedSign() ?? undefined,
  });

  // 3) Update session profile so other pages can read instantly
  this.session.setProfile(row as any);

  await this.note(apiRes.upserted === 'updated' ? 'Profile updated.' : 'Profile saved.');
}


  private async note(message: string) {
    (await this.toast.create({ message, duration: 1600 })).present();
  }
  // Pretty DOB for view sheet
formatDob(p: ProfileRow): string {
  const y = p.birth?.year, m = p.birth?.month, d = p.birth?.day;
  if (!y || !m || !d) return '—';
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString(undefined, { year:'numeric', month:'long', day:'numeric' });
}



// Back button (previous page or /home)
goBack(): void {
  if (window.history.length > 1) history.back();
  else this.router.navigateByUrl('/home');
}

}
