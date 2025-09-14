import { Component, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, Validators, ReactiveFormsModule } from '@angular/forms';
import { addIcons } from 'ionicons';
import {
  IonContent, IonItem, IonInput, IonButton, IonLabel, IonToggle,
  IonSelect, IonSelectOption, IonIcon, IonList, ToastController,
  IonProgressBar, IonToolbar, IonHeader, IonButtons, IonTitle
} from '@ionic/angular/standalone';
import { combineLatest, startWith } from 'rxjs';
import { Router, ActivatedRoute } from '@angular/router';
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

const REL_VALUES = ['single','married','engaged','soulmate','difficult'] as const;
type Relationship = typeof REL_VALUES[number];
function isRelationship(v: unknown): v is Relationship {
  return typeof v === 'string' && (REL_VALUES as readonly string[]).includes(v);
}

type Gender = 'male' | 'female' | 'non-binary';
type Analyze = { sign:string; element:string; polarity:string; planet:string };
type EditField = null | 'name' | 'gender' | 'relationship' | 'birth' | 'birthtime' | 'address' | 'zodiac';

@Component({
  standalone: true,
  selector: 'app-details',
  imports: [
    CommonModule, ReactiveFormsModule,
    IonHeader, IonToolbar, IonTitle, IonButtons,
    IonContent, IonItem, IonInput, IonButton, IonLabel, IonToggle,
    IonSelect, IonSelectOption, IonIcon, IonList, IonProgressBar
  ],
  templateUrl: './details.page.html',
  styleUrls: ['./details.page.scss']
})
export class DetailsPage {
  private fb      = inject(FormBuilder);
  private toast   = inject(ToastController);
  private router  = inject(Router);
  private route   = inject(ActivatedRoute);
  private auth    = inject(AuthService);
  private db      = inject(LocalDbService);
  private userApi = inject(UserApiService);
  private session = inject(AuthSessionService);

  constructor() {
    addIcons({ 'chevron-back-outline': chevronBackOutline, 'chevron-forward-outline': chevronForwardOutline });

    // landing flow detection
    const qp = this.route.snapshot.queryParamMap.get('from');
    const st = (history.state && (history.state as any).fromLanding) || false;
    this.landingFlow = qp === 'landing' || !!st;

    // prefill email
    const u = this.auth.currentUser();
    if (u) this.form.patchValue({ email: u.email || '' });

    // server profile → view mode
    const sp = this.session.profile();
    if (sp) {
      const mapped = this.mapSessionProfileToLocal(sp);
      this.profile.set(mapped);
      this.viewMode.set(true);
      this.patchFormFromProfile(mapped);
    }

    // DOB watchers → days + wheel angle + LIVE zodiac
    const y$ = this.form.controls.year.valueChanges.pipe(startWith(this.form.controls.year.value));
    const m$ = this.form.controls.month.valueChanges.pipe(startWith(this.form.controls.month.value));
    const d$ = this.form.controls.day.valueChanges.pipe(startWith(this.form.controls.day.value));

    combineLatest([y$, m$]).subscribe(([y, m]) => {
      this.updateDays(y, m);
    });

    combineLatest([m$, d$]).subscribe(([m, d]) => {
      this.updateWheelAngleFromState();
      this.updateSignFromDobIfPossible(); // keep zodiac synced with DOB
    });

    this.updateDays(this.form.controls.year.value, this.form.controls.month.value);
    this.updateWheelAngleFromState();
    this.updateSignFromDobIfPossible();

    // toggle birth time input + clear when unknown
    this.form.controls.birthTimeKnown.valueChanges
      .pipe(startWith(this.form.controls.birthTimeKnown.value))
      .subscribe(known => {
        if (known) {
          this.form.controls.birthTime.enable({ emitEvent: false });
        } else {
          this.form.controls.birthTime.disable({ emitEvent: false });
          this.form.patchValue({ birthTime: '' }, { emitEvent: false });
        }
      });
  }

  /** ───────── Wizard state (0..6) ─────────
   *  0: Name, 1: Gender, 2: Relationship, 3: Birth, 4: Birth Time, 5: Address, 6: Zodiac
   */
  step = signal<number>(0);

  stepName = computed(() => {
    if (this.viewMode()) return 'Profile view'; // NEW: show Profile view when viewing
    switch (this.step()) {
      case 0: return 'Name';
      case 1: return 'Gender';
      case 2: return 'Relationship';
      case 3: return 'Birth';
      case 4: return 'Birth Time';
      case 5: return 'Address';
      case 6: return 'Zodiac';
      default: return 'Profile';
    }
  });

  // 7 steps total; in view mode show full
  progressValue = computed(() => this.viewMode() ? 1 : (this.step() + 1) / 7);

  /** landing flag */
  landingFlow = false;

  displayGender(v: Gender | string | null | undefined): string {
    if (!v) return '—';
    const map = { male: 'Male', female: 'Female', 'non-binary': 'Non-binary' } as const;
    return map[v as keyof typeof map] ?? (v[0].toUpperCase() + v.slice(1));
  }
  titleCase(v?: string | null) {
    if (!v) return '—';
    return v.charAt(0).toUpperCase() + v.slice(1);
  }
  isGender(value: Gender): boolean {
    return this.form.controls.gender.value === value;
  }

  // view state
  viewMode     = signal(false);
  profile      = signal<ProfileRow | null>(null);
  editFromView = signal<EditField>(null);
  result       = signal<Analyze | null>(null);

  // options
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
  iconUrl(s: ZodiacSign) { return `assets/icon/${s.file}`; }
  chooseSign(id: string) {
    // Selecting a sign should NOT navigate. Just set and update visuals.
    this.selectedSign.set(id);
    this.updateWheelAngleFromState();
  }
  onZodiacChange(id: string | null | undefined) {
    if (!id) return;
    this.chooseSign(id); // same behavior, no redirect
  }

  // hero helpers
  genderSymbol(): string {
    const g = (this.form.controls.gender.value || 'female') as Gender;
    return g === 'male' ? '♂' : g === 'non-binary' ? '⚧' : '♀';
  }
  currentZodiacForHero(): string | null {
    return this.selectedSign() ||
           (this.form.controls.month.value && this.form.controls.day.value
              ? this.signFromDob(this.form.controls.month.value!, this.form.controls.day.value!)
              : null);
  }

  // zodiac wheel
  ringSrc = 'assets/images/dob-inner2.png';
  angleDeg = 0;
  private signIndex: Record<string, number> = {
    aries: 0, taurus: 1, gemini: 2, cancer: 3, leo: 4, virgo: 5,
    libra: 6, scorpio: 7, sagittarius: 8, capricorn: 9, aquarius: 10, pisces: 11
  };
  private updateWheelAngleFromState() {
    const m = this.form.controls.month.value;
    const d = this.form.controls.day.value;
    let sign: string | null = null;
    if (m && d) sign = this.signFromDob(m, d);
    else sign = this.selectedSign();
    if (!sign) { this.angleDeg = 0; return; }
    const idx = this.signIndex[sign.toLowerCase()] ?? 0;
    this.angleDeg = idx * 30;
  }

  /** Keep selectedSign in sync with DOB whenever both are present */
  private updateSignFromDobIfPossible() {
    const m = this.form.controls.month.value;
    const d = this.form.controls.day.value;
    if (m && d) {
      const sign = this.signFromDob(m, d);
      this.selectedSign.set(sign);
    }
  }

  // form
  form = this.fb.group({
    firstName: ['', [Validators.required, Validators.minLength(2)]],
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

  async ionViewWillEnter() { await this.loadProfileToView(); }
  async ngOnInit()         { await this.loadProfileToView(); }

  private async loadProfileToView() {
    const sp = this.session.profile();
    if (sp) {
      const mapped = this.mapSessionProfileToLocal(sp);
      this.profile.set(mapped);
      if (this.landingFlow) { await this.router.navigateByUrl('/home'); return; }
      this.viewMode.set(true);
      this.patchFormFromProfile(mapped);
      return;
    }

    const id = (this.form.controls.email.value || '').toLowerCase().trim();
    if (!id) {
      this.viewMode.set(false);
      if (this.landingFlow) this.step.set(0);
      return;
    }

    const saved = await this.db.get(id);
    if (saved && this.db.isComplete(saved)) {
      if (this.landingFlow) { await this.router.navigateByUrl('/home'); return; }
      this.profile.set(saved);
      this.viewMode.set(true);
      this.patchFormFromProfile(saved);
    } else {
      this.viewMode.set(false);
      if (this.landingFlow) this.step.set(0);
    }
  }

  private patchFormFromProfile(p: ProfileRow) {
    this.form.patchValue({
      firstName: p.firstName,
      lastName:  p.lastName ?? '',
      email:     p.email ?? '',
      gender:    (p.gender?.toLowerCase?.() as Gender) ?? 'female',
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
    this.updateWheelAngleFromState();
    this.updateSignFromDobIfPossible();
  }

  private mapSessionProfileToLocal(sp: any): ProfileRow {
    const isoBirth: string | null | undefined = sp?.birth;
    let birth: ProfileRow['birth'] = { year: 0, month: 0, day: 0 };
    let birthTime: string | undefined;

    if (isoBirth) {
      const dt = new Date(isoBirth);
      if (!isNaN(dt.getTime())) {
        birth = { year: dt.getFullYear(), month: dt.getMonth() + 1, day: dt.getDate() };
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
      countryCode: sp?.country || undefined,
      city: sp?.city || undefined,
      zodiac: sp?.zodiac_sign || undefined,
      createdAt,
      updatedAt,
    };
  }

  formatPlace(p: ProfileRow): string {
    const city = p.city || '—';
    const found = COUNTRIES.find(c => c.code === p.countryCode);
    return found ? `${city}, ${found.name}` : city;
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

  openField(field: Exclude<EditField, null>) {
    // NEW: Always refresh the form from the latest profile so single-field edits
    // carry all other values through to Save.
    const p = this.profile();
    if (p) this.patchFormFromProfile(p); // << NEW

    this.viewMode.set(false);
    this.editFromView.set(field);
    this.step.set(
      field === 'name'        ? 0 :
      field === 'gender'      ? 1 :
      field === 'relationship'? 2 :
      field === 'birth'       ? 3 :
      field === 'birthtime'   ? 4 :
      field === 'address'     ? 5 :
                                6
    );
  }

  /** Back button in header */
  handleBack(): void {
    if (!this.viewMode() && this.step() > 0) {
      this.step.update(v => Math.max(0, v - 1));
      return;
    }
    this.goBack();
  }

  /** Name → Next */
  nextFromName(): void {
    if (this.step() === 0 && this.form.controls.firstName.invalid) {
      this.note('Please enter your name.'); return;
    }
    if (this.editFromView()) { this.finish(); return; }
    this.step.set(this.landingFlow ? 3 : 1);
  }

  async next() {
    if (this.step() === 1 && this.form.controls.gender.invalid) {
      return this.note('Please select your gender.');
    }
    if (this.step() === 2 && this.form.controls.relationship.invalid) {
      return this.note('Please select your relationship status.');
    }
    if (this.step() === 3 &&
        (!this.form.controls.year.value || !this.form.controls.month.value || !this.form.controls.day.value)) {
      return this.note('Please complete your birth date.');
    }
    if (this.step() === 3) {
      this.updateSignFromDobIfPossible(); // ensure computed before moving on
      this.updateWheelAngleFromState();
    }
    this.step.update(v => Math.min(6, v + 1));
  }

  async finish() {
    try {
      await this.saveProfile();
      const id = (this.form.controls.email.value || '').toLowerCase().trim();
      this.profile.set(await this.db.get(id));           // refresh local view
      this.session.setProfile(this.profile() as any);    // keep session in sync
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

  private updateDays(year: number | null, month: number | null) {
    if (!year || !month) { this.days.set([]); this.form.controls.day.setValue(null); return; }
    const dim = new Date(year, month, 0).getDate();
    this.days.set(Array.from({ length: dim }, (_, i) => i + 1));
  }

  onCityInput(q: string) {
    const code = this.form.controls.countryCode.value || '';
    const cities = COUNTRIES.find(c => c.code === code)?.cities || [];
    const query = (q || '').toLowerCase();
    this.citySuggestions.set(query ? cities.filter(c => c.toLowerCase().includes(query)).slice(0, 6) : []);
  }
  pickCity(city: string) { this.form.controls.city.setValue(city); this.citySuggestions.set([]); }

  private signFromDob(month: number, day: number): string {
    const cut = [20,19,21,20,21,21,23,23,23,23,22,22];
    const names = ['Capricorn','Aquarius','Pisces','Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius'];
    return day < cut[month - 1] ? names[(month + 10) % 12] : names[month % 12];
  }

  onPrimaryAction() {
    if (this.editFromView()) this.finish();
    else if (this.step() < 6) this.next();
    else this.finish();
  }

  /** Skip moved from DOB to Birth Time (step 4) */
  async skipBirthTime() {
    this.form.patchValue({ birthTimeKnown: false, birthTime: '' }, { emitEvent: false });

    if (this.editFromView()) {
      // In edit mode, return to view WITHOUT auto-saving anything else
      this.viewMode.set(true);
      this.editFromView.set(null);
      return;
    }
    // In create flow, continue forward
    this.step.update(v => Math.min(6, v + 1));
  }

  /** legacy guest path (kept) */
  async skipDob() {
    const rand = Math.random().toString(36).slice(2, 10);
    const guestId = `guest-${Date.now()}-${rand}`;
    const first = (this.form.controls.firstName.value || 'Guest').trim();

    const row: ProfileRow = {
      id: guestId,
      firstName: first,
      lastName: undefined,
      email: '',
      gender: this.form.controls.gender.value || 'female',
      relationship: undefined,
      birth: { year: 0, month: 0, day: 0 },
      birthTimeKnown: false,
      countryCode: undefined,
      city: undefined,
      zodiac: undefined,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };

    await this.db.upsert(row);
    this.session.setProfile(row as any);
    await this.router.navigateByUrl('/landing');
  }

  private async saveProfile() {
    const v = this.form.getRawValue();
    const email = (v.email || '').toLowerCase().trim();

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
      country_code: (v.countryCode || '').trim() || null,
      city: (v.city || '').trim() || null,
      birth_time: v.birthTimeKnown ? ((v.birthTime || '').trim() || null) : null
    };

    const apiRes = await this.userApi.saveOrUpdate(payload);
    if (!apiRes.ok) throw new Error(apiRes.error || 'Could not save to server');

    const row = await this.db.upsert({
      id: email || `guest-${Date.now()}`,
      firstName: v.firstName!,
      lastName: v.lastName || undefined,
      email,
      gender: v.gender!,
      relationship: isRelationship(v.relationship) ? v.relationship : undefined,
      birth: { year: v.year!, month: v.month!, day: v.day! },
      birthTimeKnown: !!v.birthTimeKnown,
      birthTime: v.birthTimeKnown ? (v.birthTime || undefined) : undefined,
      countryCode: (v.countryCode || undefined),
      city: (v.city || undefined),
      zodiac: this.selectedSign() ?? undefined,
    });

    // keep all stores in sync + reflect everywhere
    this.session.setProfile(row as any);
    this.profile.set(row);
  }

  private async note(message: string) {
    (await this.toast.create({ message, duration: 1600 })).present();
  }

  goBack(): void {
    if (window.history.length > 1) history.back();
    else this.router.navigateByUrl('/home');
  }
}
