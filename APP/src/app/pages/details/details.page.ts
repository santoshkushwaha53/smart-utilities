import { Component, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, Validators, ReactiveFormsModule } from '@angular/forms';
import { FormsModule } from '@angular/forms';
import { addIcons } from 'ionicons';
import {
  IonContent,
  IonItem,
  IonInput,
  IonButton,
  IonLabel,
  IonToggle,
  IonSelect,
  IonSelectOption,
  IonIcon,
  IonList,
  ToastController,
  IonProgressBar,
  IonToolbar,
  IonHeader,
  IonButtons,
  IonTitle
} from '@ionic/angular/standalone';
import { combineLatest, startWith } from 'rxjs';
import { Router, ActivatedRoute } from '@angular/router';
// details.page.ts (imports)
import {
  chevronBackOutline,
  chevronForwardOutline,
  personOutline,
  personCircleOutline,
  mailOutline,
  heartOutline,
  maleFemale,
  calendarOutline,
  locationOutline,
  timeOutline,
  starOutline,
} from 'ionicons/icons';

import { AuthService } from '../../services/auth.service';
import { LocalDbService, ProfileRow } from '../../db/db.service';
import { UserApiService } from '../../services/user-store.service';
import { AuthSessionService } from '../../services/auth-session.service';
import { AppContextService } from '../../services/app-context.service';
import * as L from 'leaflet';
import { DeviceService } from '../../services/device.service'; 
import { SettingsCacheService } from '../../services/settings-cache.service';
import { ToastxService } from '../../services/toastx.service';
type Country = { code: string; name: string; cities?: string[] };
type ZodiacSign = { id: string; file: string };

const COUNTRIES: Country[] = [
  { code: 'US', name: 'United States', cities: ['New York', 'Los Angeles', 'Chicago', 'San Francisco', 'Boston', 'Seattle'] },
  { code: 'IN', name: 'India', cities: ['Mumbai', 'Delhi', 'Bengaluru', 'Hyderabad', 'Pune', 'Kolkata'] },
  { code: 'GB', name: 'United Kingdom', cities: ['London', 'Manchester', 'Birmingham', 'Leeds', 'Glasgow'] },
  { code: 'CA', name: 'Canada', cities: ['Toronto', 'Vancouver', 'Montreal', 'Calgary', 'Ottawa'] },
  { code: 'AU', name: 'Australia', cities: ['Sydney', 'Melbourne', 'Brisbane', 'Perth', 'Adelaide'] },
  { code: 'SG', name: 'Singapore', cities: ['Singapore'] }
];

const REL_VALUES = ['single', 'married', 'engaged', 'soulmate', 'difficult'] as const;
type Relationship = (typeof REL_VALUES)[number];
function isRelationship(v: unknown): v is Relationship {
  return typeof v === 'string' && (REL_VALUES as readonly string[]).includes(v);
}

type Gender = 'male' | 'female' | 'non-binary';
type Analyze = { sign: string; element: string; polarity: string; planet: string };
type EditField =
  | null
  | 'name'
  | 'gender'
  | 'relationship'
  | 'birth'
  | 'birthtime'
  | 'address'
  | 'zodiac';

@Component({
  standalone: true,
  selector: 'app-details',
  imports: [
    CommonModule,
    ReactiveFormsModule,
    FormsModule,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonContent,
    IonItem,
    IonInput,
    IonButton,
    IonLabel,
    IonToggle,
    IonSelect,
    IonSelectOption,
    IonIcon,
    IonList,
    IonProgressBar,
    
  ],
  templateUrl: './details.page.html',
  styleUrls: ['./details.page.scss']
})

export class DetailsPage {
  private fb = inject(FormBuilder);
  private toast = inject(ToastController);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private auth = inject(AuthService);
  private db = inject(LocalDbService);
  private userApi = inject(UserApiService);
  private session = inject(AuthSessionService);
  private ctx = inject(AppContextService);
  private toastx = inject(ToastxService);
  birthLat: number | null = null;
birthLng: number | null = null;
birthTimezone: number | null = null;
// profile edits left this month
  private freeEdits = 1;

// ✅ birth-change warning tracking
private baseBirthSig: string | null = null;
private confirmBirthChangeOnce = false;
private readonly BIRTH_EDIT_COST_POINTS = 200;

private makeBirthSigFromProfile(p: ProfileRow | null): string | null {
  if (!p) return null;

  const dob =
    p.birth?.year && p.birth?.month && p.birth?.day
      ? `${p.birth.year}-${String(p.birth.month).padStart(2, '0')}-${String(p.birth.day).padStart(2, '0')}`
      : '';

  const city = (p.city || '').trim().toLowerCase();
  const cc = (p.countryCode || '').trim().toUpperCase();

  // prefer lat/lng if available
  const lat = this.birthLat ?? '';
  const lng = this.birthLng ?? '';

  return `${dob}|${cc}|${city}|${lat}|${lng}`;
}

private makeBirthSigFromForm(): string {
  const v = this.form.getRawValue();

  const dob =
    v.year && v.month && v.day
      ? `${v.year}-${String(v.month).padStart(2, '0')}-${String(v.day).padStart(2, '0')}`
      : '';

  const city = (String(v.city || '')).trim().toLowerCase();
  const cc = (String(v.countryCode || '')).trim().toUpperCase();

  const lat = this.birthLat ?? '';
  const lng = this.birthLng ?? '';

  return `${dob}|${cc}|${city}|${lat}|${lng}`;
}

private async confirmIfBirthSensitiveChange(): Promise<boolean> {
  if (!this.baseBirthSig) return true;

  const nowSig = this.makeBirthSigFromForm();
  const changed = nowSig !== this.baseBirthSig;
  if (!changed) return true;

  if (this.confirmBirthChangeOnce) return true;
  this.confirmBirthChangeOnce = true;

  if (this.freeEdits > 0) {
    const msg =
      `You have ${this.freeEdits} free edit(s) remaining. ` +
      `Changing birth date or birth location will regenerate your birth chart. ` +
      `Please enter accurate birth details to avoid regenerations.`;

    const ok = await this.toastx.confirm(msg, { type: 'warning', title: 'Birth details' });

    if (!ok) {
      this.confirmBirthChangeOnce = false;
      return false;
    }
    return true;
  }

  const msg =
    `Free edits are exhausted. ` +
    `Updating birth date or birth location will regenerate your birth chart and cost ${this.BIRTH_EDIT_COST_POINTS} points.`;

  const ok = await this.toastx.confirm(msg);
  if (!ok) {
    this.confirmBirthChangeOnce = false;
    return false;
  }
  return true;
}


  platform = this.device.getPlatformType(); // 'mobile-app' | 'mobile-browser' | 'pwa' | 'desktop-browser'
  /** Leaflet map state */
  map!: L.Map;
  marker!: L.Marker;
  mapQuery = '';
  mapSearchResults: any[] = [];
  heroIcon(): string {
  // In view mode, always show a generic profile icon
  if (this.viewMode()) {
    return 'person-circle-outline';
  }


  // When editing, derive the “current field” either from editFromView or step()
  const field = this.editFromView();
  const step = this.step();

  const key: EditField =
    field ??
    (step === 0
      ? 'name'
      : step === 1
      ? 'gender'
      : step === 2
      ? 'relationship'
      : step === 3
      ? 'birth'
      : step === 4
      ? 'birthtime'
      : step === 5
      ? 'address'
      : step === 6
      ? 'zodiac'
      : 'name');

  switch (key) {
    case 'name':
      return 'person-outline';
    case 'gender':
      return 'male-female';
    case 'relationship':
      return 'heart-outline';
    case 'birth':
      return 'calendar-outline';
    case 'birthtime':
      return 'time-outline';
    case 'address':
      return 'location-outline';
    case 'zodiac':
      return 'star-outline';
    default:
      return 'person-circle-outline';
  }
}

  constructor(  private device: DeviceService ,private settingsCache: SettingsCacheService) {
     addIcons({
    // navigation
    'chevron-back-outline': chevronBackOutline,
    'chevron-forward-outline': chevronForwardOutline,

    // profile / grid icons
    'person-outline': personOutline,
    'person-circle-outline': personCircleOutline,
    'mail-outline': mailOutline,
    'heart-outline': heartOutline,
    'male-female': maleFemale,
    'calendar-outline': calendarOutline,
    'location-outline': locationOutline,
    'time-outline': timeOutline,
    'star-outline': starOutline,
  });

    // landing flow detection
    const qp = this.route.snapshot.queryParamMap.get('from');
    const st = (history.state && (history.state as any).fromLanding) || false;
    this.landingFlow = qp === 'landing' || !!st;

    // prefill email from auth user
    const u = this.auth.currentUser();
    if (u) this.form.patchValue({ email: u.email || '' });

    // server profile → view mode
    const sp = this.session.profile();
   const uSess = this.session.user() as any;
  const version = Number(uSess?.version ?? 1);
    if (sp) {
      const mapped = this.mapSessionProfileToLocal(sp);
      this.profile.set(mapped);
      this.viewMode.set(true);
      this.patchFormFromProfile(mapped);
    }
   
    // DOB watchers → days + wheel angle
    const y$ = this.form.controls.year.valueChanges.pipe(startWith(this.form.controls.year.value));
    const m$ = this.form.controls.month.valueChanges.pipe(startWith(this.form.controls.month.value));
    combineLatest([y$, m$]).subscribe(([y, m]) => {
      this.updateDays(y, m);
      this.updateWheelAngleFromState();
    });
    this.form.controls.day.valueChanges
      .pipe(startWith(this.form.controls.day.value))
      .subscribe(() => this.updateWheelAngleFromState());

    this.updateDays(this.form.controls.year.value, this.form.controls.month.value);
    this.updateWheelAngleFromState();

    // toggle birth time input
    this.form.controls.birthTimeKnown.valueChanges
      .pipe(startWith(this.form.controls.birthTimeKnown.value))
      .subscribe((known) => {
        if (known) this.form.controls.birthTime.enable({ emitEvent: false });
        else this.form.controls.birthTime.disable({ emitEvent: false });
      });
  }

  async ngOnInit() {
    // Leaflet icon paths (relative to /assets)
    const defaultIcon = L.icon({
      iconUrl: 'assets/leaflet/marker-icon.png',
      iconRetinaUrl: 'assets/leaflet/marker-icon-2x.png',
      shadowUrl: 'assets/leaflet/marker-shadow.png',
      iconSize: [25, 41],
      iconAnchor: [12, 41],
      popupAnchor: [1, -34],
      tooltipAnchor: [16, -28],
      shadowSize: [41, 41]
    });
    L.Marker.prototype.options.icon = defaultIcon;
    L.Icon.Default.mergeOptions({
      iconUrl: 'assets/leaflet/marker-icon.png',
      iconRetinaUrl: 'assets/leaflet/marker-icon-2x.png',
      shadowUrl: 'assets/leaflet/marker-shadow.png'
    });

    // normalize firstName on every edit: A–Z only, max 10, Capitalize
    this.form.controls.firstName.valueChanges.subscribe((v) => {
      const normalized = this.normalizeName(v ?? '');
      if (v !== normalized) {
        this.form.controls.firstName.setValue(normalized, { emitEvent: false });
      }
    });
    //free  Edit
  // free Edit
const fe = await this.settingsCache.getNumber('profile_free_edits_per_month', 1);
this.freeEdits = Number.isFinite(fe as any) ? Math.max(0, Number(fe)) : 1;
await this.toastx.info(`Free edits this month: ${this.freeEdits}`);


  }
// Always go home from the top back button
goHome(): void {
  this.navigatePlatformBased();
}

// Cancel editing → show profile grid again
cancelEdit(): void {
  this.viewMode.set(true);
  this.editFromView.set(null);
  this.step.set(0);
}
  ionViewDidEnter() {
    // Initialize / refresh map when we land on Address step
    if (this.step() === 5) this.ensureMapReady();
  }

  /** ───────── Wizard state (0..6) ─────────
   *  0: Name, 1: Gender, 2: Relationship, 3: Birth, 4: Birth Time, 5: Address, 6: Zodiac
   */
  step = signal<number>(0);

  stepName = computed(() => {
    if (this.viewMode()) return 'Profile view';
    switch (this.step()) {
      case 0:
        return 'Name';
      case 1:
        return 'Gender';
      case 2:
        return 'Relationship';
      case 3:
        return 'Birth';
      case 4:
        return 'Birth Time';
      case 5:
        return 'Address';
      case 6:
        return 'Zodiac';
      default:
        return 'Profile';
    }
  });

  // Progress: full when viewing profile
  progressValue = computed(() => (this.viewMode() ? 1 : (this.step() + 1) / 7));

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
  viewMode = signal(false);
  profile = signal<ProfileRow | null>(null);
  editFromView = signal<EditField>(null);
  result = signal<Analyze | null>(null);

  // options
  now = new Date();
  years = signal<number[]>(Array.from({ length: 101 }, (_, i) => this.now.getFullYear() - i));
  months = signal(
    [
      'January',
      'February',
      'March',
      'April',
      'May',
      'June',
      'July',
      'August',
      'September',
      'October',
      'November',
      'December'
    ].map((label, i) => ({ value: i + 1, label }))
  );
  days = signal<number[]>([]);
  countries = signal<Country[]>(COUNTRIES);
  citySuggestions = signal<string[]>([]);

  signs: ZodiacSign[] = [
    { id: 'Aries', file: 'Aries.png' },
    { id: 'Taurus', file: 'Taurus.png' },
    { id: 'Gemini', file: 'Gemini.png' },
    { id: 'Cancer', file: 'Cancer.png' },
    { id: 'Leo', file: 'Leo.png' },
    { id: 'Virgo', file: 'Virgo.png' },
    { id: 'Libra', file: 'Libra.png' },
    { id: 'Scorpio', file: 'Scorpio.png' },
    { id: 'Sagittarius', file: 'Sagittarius.png' },
    { id: 'Capricorn', file: 'Capricorn.png' },
    { id: 'Aquarius', file: 'Aquarius.png' },
    { id: 'Pisces', file: 'Pisces.png' }
  ];
  selectedSign = signal<string | null>(null);
  iconUrl(s: ZodiacSign) {
    return `assets/icon/${s.file}`;
  }
  chooseSign(id: string) {
    this.selectedSign.set(id);
    this.updateWheelAngleFromState();
  }

  // hero helpers
  genderSymbol(): string {
    const g = (this.form.controls.gender.value || 'female') as Gender;
    return g === 'male' ? '♂' : g === 'non-binary' ? '⚧' : '♀';
  }
  currentZodiacForHero(): string | null {
    return (
      this.selectedSign() ||
      (this.form.controls.month.value && this.form.controls.day.value
        ? this.signFromDob(this.form.controls.month.value!, this.form.controls.day.value!)
        : null)
    );
  }

  // zodiac wheel
  ringSrc = 'assets/images/dob-inner2.png';
  angleDeg = 0;
  private signIndex: Record<string, number> = {
    aries: 0,
    taurus: 1,
    gemini: 2,
    cancer: 3,
    leo: 4,
    virgo: 5,
    libra: 6,
    scorpio: 7,
    sagittarius: 8,
    capricorn: 9,
    aquarius: 10,
    pisces: 11
  };
  private updateWheelAngleFromState() {
    const m = this.form.controls.month.value;
    const d = this.form.controls.day.value;
    let sign: string | null = null;
    if (m && d) sign = this.signFromDob(m, d);
    else sign = this.selectedSign();
    if (!sign) {
      this.angleDeg = 0;
      return;
    }
    const idx = this.signIndex[sign.toLowerCase()] ?? 0;
    this.angleDeg = idx * 30;
  }

  private normalizeName(raw: string): string {
    const lettersOnly = (raw || '').replace(/[^A-Za-z]/g, '');
    const limited = lettersOnly.slice(0, 10);
    if (!limited) return '';
    return limited.charAt(0).toUpperCase() + limited.slice(1).toLowerCase();
  }

  // form
  form = this.fb.group({
    firstName: [
      '',
      [Validators.required, Validators.maxLength(10), Validators.pattern(/^[A-Za-z]{1,10}$/)]
    ],
    gender: this.fb.control<Gender>('female', { nonNullable: true }),
    relationship: ['single', [Validators.required]],
    lastName: [''],
    email: [''],
    year: [null as number | null, [Validators.required]],
    month: [null as number | null, [Validators.required]],
    day: [null as number | null, [Validators.required]],
    birthTimeKnown: [false],
    birthTime: [{ value: '', disabled: true }],
    countryCode: [''],
    city: ['']
  });

  async ionViewWillEnter() {
    await this.loadProfileToView();
  }

  private async loadProfileToView() {
    const sp = this.session.profile();
    if (sp) {
      const mapped = this.mapSessionProfileToLocal(sp);
      this.profile.set(mapped);
      if (this.landingFlow) {
        this.navigatePlatformBased();
      }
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
      if (this.landingFlow) {
        this.navigatePlatformBased();
      }
      this.profile.set(saved);
      this.viewMode.set(true);
      this.patchFormFromProfile(saved);
    } else {
      this.viewMode.set(false);
      if (this.landingFlow) this.step.set(0);
    }
  }

  // filters by email before patching.
  private patchFormFromProfile(p: ProfileRow) {
    const formEmail = (this.form.controls.email.value || '').toLowerCase().trim();
    const profileEmail = (p.email || '').toLowerCase().trim();

    if (!formEmail || formEmail === profileEmail) {
      this.form.patchValue(
        {
          firstName: p.firstName,
          lastName: p.lastName ?? '',
          email: p.email ?? '',
          gender: (p.gender?.toLowerCase?.() as Gender) ?? 'female',
          relationship: p.relationship ?? 'single',
          year: p.birth?.year || null,
          month: p.birth?.month || null,
          day: p.birth?.day || null,
          birthTimeKnown: !!p.birthTimeKnown,
          birthTime: p.birthTime ?? '',
          countryCode: p.countryCode ?? '',
          city: p.city ?? ''
        },
        { emitEvent: false }
      );

      if (p.zodiac) this.selectedSign.set(p.zodiac);
      this.updateDays(this.form.controls.year.value, this.form.controls.month.value);
      this.updateWheelAngleFromState();
      // ✅ baseline signature for DOB/location change warning
      this.baseBirthSig = this.makeBirthSigFromProfile(p);
      this.confirmBirthChangeOnce = false;
    } else {
      console.warn(
        `patchFormFromProfile skipped: profile email (${profileEmail}) ≠ form email (${formEmail})`
      );
    }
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
      updatedAt
    };
  }

  formatPlace(p: ProfileRow): string {
    const city = p.city || '—';
    const found = COUNTRIES.find((c) => c.code === p.countryCode);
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
    this.viewMode.set(false);
    this.editFromView.set(field);
    this.step.set(
      field === 'name'
        ? 0
        : field === 'gender'
        ? 1
        : field === 'relationship'
        ? 2
        : field === 'birth'
        ? 3
        : field === 'birthtime'
        ? 4
        : field === 'address'
        ? 5
        : 6
    );
    if (this.step() === 5) {
      setTimeout(() => this.ensureMapReady(), 0);
    }
  }

  /** Back button in header */
  handleBack(): void {
    if (!this.viewMode() && this.step() > 0) {
      this.step.update((v) => Math.max(0, v - 1));
      if (this.step() === 5) setTimeout(() => this.invalidateMapSize(), 0);
      return;
    }
    this.goBack();
  }

  /** Name → Next */
  nextFromName(): void {
    if (this.step() === 0 && this.form.controls.firstName.invalid) {
      this.note('Enter a valid name (A–Z only, up to 10 chars).');
      return;
    }
    if (this.editFromView()) {
      this.finish();
      return;
    }
    this.step.set(this.landingFlow ? 3 : 1);
  }

  async next() {
    if (this.step() === 1 && this.form.controls.gender.invalid) {
      return this.note('Please select your gender.');
    }
    if (this.step() === 2 && this.form.controls.relationship.invalid) {
      return this.note('Please select your relationship status.');
    }
    if (
      this.step() === 3 &&
      (!this.form.controls.year.value ||
        !this.form.controls.month.value ||
        !this.form.controls.day.value)
    ) {
      return this.note('Please complete your birth date.');
    }
    if (this.step() === 3) {
      const sign = this.signFromDob(
        this.form.controls.month.value!,
        this.form.controls.day.value!
      );
      this.selectedSign.set(sign);
      this.updateWheelAngleFromState();
    }

    this.step.update((v) => Math.min(6, v + 1));
    if (this.step() === 5) setTimeout(() => this.ensureMapReady(), 0);
  }

  async finish() {
    try {
      const row = await this.saveProfile();
      this.profile.set(row);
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
    if (!year || !month) {
      this.days.set([]);
      this.form.controls.day.setValue(null);
      return;
    }
    const dim = new Date(year, month, 0).getDate();
    this.days.set(Array.from({ length: dim }, (_, i) => i + 1));
  }

  onCityInput(q: string) {
    const code = this.form.controls.countryCode.value || '';
    const cities = COUNTRIES.find((c) => c.code === code)?.cities || [];
    const query = (q || '').toLowerCase();
    this.citySuggestions.set(
      query ? cities.filter((c) => c.toLowerCase().includes(query)).slice(0, 6) : []
    );
  }
  pickCity(city: string) {
    this.form.controls.city.setValue(city);
    this.citySuggestions.set([]);
  }

  private signFromDob(month: number, day: number): string {
    const cut = [20, 19, 21, 20, 21, 21, 23, 23, 23, 23, 22, 22];
    const names = [
      'Capricorn',
      'Aquarius',
      'Pisces',
      'Aries',
      'Taurus',
      'Gemini',
      'Cancer',
      'Leo',
      'Virgo',
      'Libra',
      'Scorpio',
      'Sagittarius'
    ];
    return day < cut[month - 1] ? names[(month + 10) % 12] : names[month % 12];
  }

  onPrimaryAction() {
    if (this.editFromView()) this.finish();
    else if (this.step() < 6) this.next();
    else this.finish();
  }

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

  private async saveProfile(): Promise<ProfileRow> {
    const v = this.form.getRawValue();
    const email = (v.email || '').toLowerCase().trim();
     // ✅ warn only if DOB/location changed
  const okToContinue = await this.confirmIfBirthSensitiveChange();
  if (!okToContinue) {
    await this.note('No changes applied.');
    throw new Error('Birth update cancelled');
  }
  // device timezone offset (temporary)
  const tzOffsetHours = -new Date().getTimezoneOffset() / 60;
  this.birthTimezone = tzOffsetHours;

  const city = (v.city || '').trim() || null;
  const countryCode = (v.countryCode || '').trim().toUpperCase() || null;
    const payload = {
    email,
    first_name: v.firstName!,
    last_name: v.lastName || null,
    date_of_birth:
      v.year && v.month && v.day
        ? `${v.year}-${String(v.month).padStart(2, '0')}-${String(v.day).padStart(2, '0')}`
        : null,

    gender: v.gender || null,
    relationship: isRelationship(v.relationship) ? v.relationship : null,
    zodiac_sign: this.selectedSign() ?? null,

    // ✅ keep old keys (so nothing breaks)
    country_code: countryCode,
    city,

    // ✅ send new backend keys too (preferred)
    country: countryCode,
    birth_place: city && countryCode ? `${city}, ${countryCode}` : city,

    birth_time: v.birthTimeKnown ? (v.birthTime || '').trim() || null : null,
    latitude: this.birthLat ?? null,
    longitude: this.birthLng ?? null,
    timezone: this.birthTimezone ?? null,
    system: 'western' as const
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
      birthTime: v.birthTimeKnown ? v.birthTime || undefined : undefined,
      countryCode: v.countryCode || undefined,
      city: v.city || undefined,
      zodiac: this.selectedSign() ?? undefined
    });

    this.session.setProfile(row as any);
    this.ctx.updateFromProfile({
      firstName: row.firstName,
      lastName: row.lastName ?? null,
      email: row.email,
      zodiac_sign: row.zodiac ?? null
    });

    await this.note(apiRes.upserted === 'updated' ? 'Profile updated.' : 'Profile saved.');
    return row;
  }

 private async note(message?: string | null) {
  const msg = (message ?? '').toString().trim();
  await this.toastx.info(msg || 'Done.');
}



  goBack(): void {
    if (window.history.length > 1) history.back();
    else 
      this.navigatePlatformBased();
             
  }

  /* ─────────────── Leaflet helpers ─────────────── */

  private ensureMapReady() {
    if (!this.map) {
      this.initMap();
    } else {
      this.invalidateMapSize();
    }
  }

  private initMap() {
    this.map = L.map('map', { zoomControl: true }).setView([20, 0], 2);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(this.map);

    this.map.on('click', (e: any) => {
      const { lat, lng } = e.latlng;
       this.birthLat = lat;
  this.birthLng = lng;
      this.placeMarker(lat, lng);
      this.reverseGeocode(lat, lng);
    });

    setTimeout(() => this.invalidateMapSize(), 0);
  }

  private invalidateMapSize() {
    try {
      this.map?.invalidateSize();
    } catch {}
  }

  private placeMarker(lat: number, lng: number) {
    if (this.marker) this.map.removeLayer(this.marker);
    this.marker = L.marker([lat, lng]).addTo(this.map);
  }

  async reverseGeocode(lat: number, lng: number) {
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`;
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    const data = await res.json();

    const city = data.address?.city || data.address?.town || data.address?.village || '';
    const country = (data.address?.country_code || '').toUpperCase();

    if (city) this.form.controls.city.setValue(city);
     if (country) this.form.controls.countryCode.setValue(country);
  }

  private searchTimeout: any;

  async searchPlace(ev: any) {
    clearTimeout(this.searchTimeout);
    const q: string = ev?.target?.value ?? this.mapQuery;
    this.mapQuery = q;

    if (!q || q.trim().length < 3) {
      this.mapSearchResults = [];
      return;
    }

    this.searchTimeout = setTimeout(async () => {
      try {
        const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&q=${encodeURIComponent(
          q
        )}`;
      const res = await fetch(url, {
          headers: {
            Accept: 'application/json',
            'User-Agent': 'MyAstroApp/1.0 (contact: youremail@example.com)'
          }
        });
        this.mapSearchResults = await res.json();
      } catch (err) {
        console.error('Search failed:', err);
        this.mapSearchResults = [];
      }
    }, 500);
  }

chooseSearchResult(result: any) {
  this.mapSearchResults = [];
  this.mapQuery = result.display_name || '';

  const lat = parseFloat(result.lat);
  const lon = parseFloat(result.lon);

  this.birthLat = isNaN(lat) ? null : lat;
  this.birthLng = isNaN(lon) ? null : lon;

  this.map.setView([lat, lon], 10);
  this.placeMarker(lat, lon);

  // ✅ Always force-fill city + countryCode from reverse lookup
  this.reverseGeocode(lat, lon);

  setTimeout(() => this.invalidateMapSize(), 0);
}

    private async navigatePlatformBased(complete: boolean = true) {
    // complete = true means "profile/flow done", false means "back or partial"
    // you can ignore 'complete' if you don't need it

    if (this.platform === 'mobile-app') {
      // 📱 Native app → HOME
      await this.router.navigateByUrl('/home', { replaceUrl: true });
      return;
    }

    if (this.platform === 'mobile-browser') {
      // 🌐 Mobile browser → ASTRO CHAT (or assistant, up to you)
      await this.router.navigateByUrl('/astro-chat', { replaceUrl: true });
      return;
    }

    if (this.platform === 'pwa' || this.platform === 'desktop-browser') {
      // 💻 Desktop or PWA → prompt, then maybe go to website
      const proceed = window.confirm(
        'SohumAstro AI works best in our mobile app or mobile browser. ' +
        'Do you want to open the website version now?'
      );

      if (proceed) {
        window.location.href = 'https://sohumastroai.com/';
      }
      // Cancel → stay on current page
      return;
    }

    // Fallback if some unknown platform
    await this.router.navigateByUrl('/assistant', { replaceUrl: true });
  }
private async showToast(message: string, duration = 2200) {
  const t = await this.toast.create({
    message,
    duration,
    position: 'bottom',
  });
  await t.present();
}

/**
 * Toast-based confirm (Continue / Cancel)
 * returns true if user continues, false if cancel/dismiss
 */
private async confirmToast(message: string): Promise<boolean> {
  return new Promise<boolean>(async (resolve) => {
    let resolved = false;

    const t = await this.toast.create({
      message,
      position: 'bottom',
      duration: 8000, // auto dismiss safety
      buttons: [
        {
          text: 'Cancel',
          role: 'cancel',
          handler: () => {
            resolved = true;
            resolve(false);
          },
        },
        {
          text: 'Continue',
          handler: () => {
            resolved = true;
            resolve(true);
          },
        },
      ],
    });

    // If toast dismisses (timeout/backdrop), treat as cancel
    t.onDidDismiss().then(() => {
      if (!resolved) resolve(false);
    });

    await t.present();
  });
}

}
