// sohum-astro-assistant.page.ts
import {
  Component,
  ViewChild,
  ElementRef,
  AfterViewInit,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  IonContent,
  IonHeader,
  IonToolbar,
  IonButtons,
  IonButton,
  IonTitle,
  IonIcon,
  IonDatetime,
} from '@ionic/angular/standalone';
import { Router, ActivatedRoute } from '@angular/router';
import { ToastController } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { chevronBackOutline, send, closeOutline } from 'ionicons/icons';
import * as L from 'leaflet';

import { AppContextService } from '../../services/app-context.service';
import {
  UserApiService,
  type UpsertUserRequest,
} from '../../services/user-store.service';
import { AuthSessionService } from '../../services/auth-session.service';
import { DeviceService } from '../../services/device.service';
import { AuthService } from '../../services/auth.service';

type Msg = { from: 'bot' | 'user'; text: string; cta?: boolean };
type Gender = 'male' | 'female' | 'non-binary';
type Relationship =
  | 'single'
  | 'married'
  | 'engaged'
  | 'soulmate'
  | 'difficult';

type AstroSystem = 'western' | 'vedic';

/** Step type for the guided flow */
type SohumStep =
  | 'name'
  | 'gender'
  | 'relationship'
  | 'dob'
  | 'time'
  | 'place'
  | 'system'
  | 'email'
  | 'summary';

@Component({
  standalone: true,
  selector: 'app-sohum-assistant',
  templateUrl: './sohum-astro-assistant.page.html',
  styleUrls: ['./sohum-astro-assistant.page.scss'],
  imports: [
    CommonModule,
    FormsModule,
    IonContent,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonButton,
    IonTitle,
    IonIcon,
    IonDatetime,
  ],
})
export class SohumAstroAssistantPage implements AfterViewInit {
  @ViewChild('chatScroll') chatScroll!: ElementRef<HTMLDivElement>;

  wheelAngle = 0; // degrees
  showZodiacHero = false;
  astroSystem: AstroSystem = 'western';

  // guest email capture
  guestEmail = '';
  emailInput = '';

  platform = this.device.getPlatformType(); // 'mobile-app' | 'mobile-browser' | 'pwa' | 'desktop-browser'

  private readonly SIGN_ORDER = [
    'Aries',
    'Taurus',
    'Gemini',
    'Cancer',
    'Leo',
    'Virgo',
    'Libra',
    'Scorpio',
    'Sagittarius',
    'Capricorn',
    'Aquarius',
    'Pisces',
  ];

  /** Order of steps used for chakra progress bar */
  private readonly STEP_SEQUENCE: SohumStep[] = [
    'name',
    'gender',
    'relationship',
    'dob',
    'time',
    'place',
    'system',
    'email',
    'summary',
  ];

  /** Labels shown under each chakra orb */
  chakraLabels: string[] = [
    'Name',
    'Energy',
    'Heart & Bonds',
    'Date of Birth',
    'Birth Time',
    'Birth Place',
    'Astrology System',
    'Email',
    'Summary',
  ];

  /** When true, chat + profile steps are unlocked */
  authReady = false;

  // geo values to send to API
  birthLat: number | null = null;
  birthLng: number | null = null;
  birthTimezone: number | null = null; // numeric offset hours (ex: 5.5)
  birthCountry: string | null = null;

  minDobISO = '';
  maxDobISO = '';

  // conversation state
  messages: Msg[] = [];
  step: SohumStep = 'name';
  isTyping = false;

  // values
  name = '';
  gender: Gender | null = null;
  relationship: Relationship | null = null;
  dobISO = '';
  timeISO = '';
  placeDisplay = '';
  zodiacSign = 'Aries';

  // composer
  chatInput = '';
  showComposer = true;
  composerPlaceholder = 'Type the name you want to use…';

  // map + search
  map!: L.Map;
  marker!: L.Marker;
  placeSuggestions: any[] = [];
  private searchTimer: any;

  constructor(
    private router: Router,
    private toast: ToastController,
    private userApi: UserApiService,
    private session: AuthSessionService,
    private device: DeviceService,
    private ctx: AppContextService,
    private route: ActivatedRoute,
    private auth: AuthService
  ) {
    addIcons({
      'chevron-back-outline': chevronBackOutline,
      send,
      'close-outline': closeOutline,
    });

    // ensure session is hydrated (will reuse cache if already loaded)
    const sAny: any = this.session as any;
    if (typeof sAny.load === 'function') {
      try {
        sAny.load(false);
      } catch (e) {
        console.warn('[Assistant] session.load() error (safe to ignore):', e);
      }
    }

    this.computeDobBounds();
    this.seedIntro();

    this.hydrateFromLocalOrSessionProfile();
    this.applyMissingFieldsFromQuery();
  }

  // ─────────────────────────────────────────────────────────
  // SMALL SESSION HELPERS
  // ─────────────────────────────────────────────────────────

  /** Safely get the "current profile-like object" from AuthSessionService */
  private getSessionProfileObject(): any | null {
    const svcAny: any = this.session as any;

    const fromProfile =
      (typeof svcAny.profile === 'function' ? svcAny.profile() : svcAny.profile) ||
      null;

    if (fromProfile) return fromProfile;

    const fromUser =
      (typeof svcAny.user === 'function' ? svcAny.user() : svcAny.user) || null;
    if (fromUser) return fromUser;

    const fromSession =
      (typeof svcAny.session === 'function' ? svcAny.session() : svcAny.session) ||
      null;
    if (fromSession) return fromSession;

    return null;
  }

  // 🔑 Robust email resolver – tries multiple locations
  private getExistingEmail(): string | null {
    const svcAny: any = this.session as any;

    // 1) Prefer profileEmail() helper if present
    if (typeof svcAny.profileEmail === 'function') {
      const fromSvc = svcAny.profileEmail() as string;
      if (fromSvc && fromSvc.trim()) {
        return fromSvc.trim().toLowerCase();
      }
    }

    // 2) Try top-level fields that might hold login result
    if (typeof svcAny.email === 'string' && svcAny.email.trim()) {
      return svcAny.email.trim().toLowerCase();
    }
    if (svcAny.user && typeof svcAny.user.email === 'string') {
      const e = svcAny.user.email.trim();
      if (e) return e.toLowerCase();
    }
    if (svcAny.session && typeof svcAny.session.email === 'string') {
      const e = svcAny.session.email.trim();
      if (e) return e.toLowerCase();
    }

    // 3) Fallback: inspect profile / user / session objects
    const rawProfile = this.getSessionProfileObject();
    if (rawProfile) {
      const e =
        rawProfile.email ||
        rawProfile.o_email ||
        rawProfile.login_email ||
        rawProfile.primary_email ||
        null;
      if (e && typeof e === 'string' && e.trim()) {
        return e.trim().toLowerCase();
      }
    }

    // 4) FINAL fallback – localStorage
    const stored = localStorage.getItem('user_email');
    if (stored && stored.trim()) {
      return stored.trim().toLowerCase();
    }

    return null;
  }

  // ─────────────────────────────────────────────────────────
  // STEP / PROGRESS HELPERS
  // ─────────────────────────────────────────────────────────

  get stepIndex(): number {
    return this.STEP_SEQUENCE.indexOf(this.step);
  }

  get stepProgress(): number {
    const idx = this.stepIndex;
    if (idx === -1) return 0;
    return ((idx + 1) / this.STEP_SEQUENCE.length) * 100;
  }

  private updateWheelAngle() {
    const idx = this.SIGN_ORDER.indexOf(this.zodiacSign);
    if (idx === -1) {
      this.wheelAngle = 0;
      return;
    }

    const slice = 360 / this.SIGN_ORDER.length;
    const baseOffset = -90;
    this.wheelAngle = baseOffset - idx * slice;
  }

  // ─────────────────────────────────────────────────────────
  // MISSING FIELDS / QUERY PARAMS
  // ─────────────────────────────────────────────────────────

  private applyMissingFieldsFromQuery() {
    const missingStr =
      this.route.snapshot.queryParamMap.get('missing') || '';
    const missing = missingStr
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!missing.length) return;

    const first = missing[0];

    const mapToStep: Record<string, SohumStep> = {
      name: 'name',
      birth: 'dob',
      zodiac_sign: 'dob',
      country: 'place',
      city: 'place',
      system: 'system',
      astrology_system: 'system',
      email: 'email',
    };

    const step = mapToStep[first] || 'name';
    this.jumpToStep(step, missing);
  }

  private jumpToStep(step: SohumStep, _missing: string[]) {
    this.step = step;

    if (step === 'name') {
      this.showComposer = true;
      this.composerPlaceholder = 'Type the name you want to use…';
      this.messages.push({
        from: 'bot',
        text: `Let’s complete your profile ✨ First, what should I call you?`,
        cta: true,
      });
    }

    if (step === 'dob') {
      this.showComposer = false;
      this.messages.push({
        from: 'bot',
        text: `I need your <strong>date of birth</strong> to unlock zodiac & predictions 🌙`,
        cta: true,
      });
    }

    if (step === 'place') {
      this.showComposer = true;
      this.composerPlaceholder = 'e.g. Mumbai, India';
      this.messages.push({
        from: 'bot',
        text: `Tell me your <strong>birth place</strong> (City, Country) 🌍✨`,
        cta: true,
      });
      setTimeout(() => this.ensureMap(), 0);
    }

    if (step === 'system') {
      this.showComposer = false;
      this.messages.push({
        from: 'bot',
        text:
          `We’re almost done. Which <strong>astrology system</strong> ` +
          `would you like for your readings – Western or Vedic?`,
        cta: true,
      });
    }

    if (step === 'email') {
      const existingEmail = this.getExistingEmail();

      if (existingEmail) {
        // email already known – skip asking
        this.step = 'summary';
        this.showComposer = false;
        this.messages.push({
          from: 'bot',
          text:
            `✨ Congratulations, you’ve completed your profile.<br/><br/>` +
            `Based on your details, your zodiac sign is ` +
            `<strong>${this.zodiacSign}</strong>.<br/><br/>` +
            `Please confirm to proceed and I’ll generate your birth chart.`,
        });
        this.scrollToBottom();
        return;
      }

      // guest flow – capture email via composer
      this.showComposer = true;
      this.composerPlaceholder = 'Enter your email address…';
      this.messages.push({
        from: 'bot',
        text:
          `Add an <strong>email address</strong> so I can save your chart ` +
          `and let you log in from any device ✨`,
        cta: true,
      });
    }
  }

  // ─────────────────────────────────────────────────────────
  // DOB BOUNDS + LIFECYCLE
  // ─────────────────────────────────────────────────────────

  private computeDobBounds() {
    const today = new Date();

    const max = today;
    const min = new Date(today);
    min.setFullYear(today.getFullYear() - 100);

    this.maxDobISO = max.toISOString().slice(0, 10);
    this.minDobISO = min.toISOString().slice(0, 10);
  }

  ngAfterViewInit() {
    if (this.step === 'place') {
      setTimeout(() => this.ensureMap(), 0);
    }
    this.scrollToBottom();
  }

  // ─────────────────────────────────────────────────────────
  // INTRO
  // ─────────────────────────────────────────────────────────

  private seedIntro() {
    this.messages = [
      {
        from: 'bot',
        text: `Hi, I’m <strong>SohumAstro Assistant</strong> 🧿✨.`,
      },
      {
        from: 'bot',
        text:
          `I’ll collect a few details like <strong>name</strong>, ` +
          `<strong>birth date</strong>, <strong>time</strong> &amp; ` +
          `<strong>place</strong> so your readings feel truly personal.`,
      },
      {
        from: 'bot',
        text: `We’ll go one step at a time. You can skip the exact time if you’re not sure. 🔁`,
      },
      {
        from: 'bot',
        text:
          `First, <strong>what should I call you</strong> in your SohumAstro readings?`,
        cta: true,
      },
    ];
  }

  // ─────────────────────────────────────────────────────────
  // HEADER
  // ─────────────────────────────────────────────────────────

  goBack() {
    if (history.length > 1) history.back();
    else this.navigatePlatformBased();
  }

  // ─────────────────────────────────────────────────────────
  // COMPOSER
  // ─────────────────────────────────────────────────────────

  onComposerChange(value: string) {
    this.chatInput = value;
    if (this.step === 'place') {
      this.searchPlaceDebounced(value);
    }
  }

  sendFromComposer() {
    const text = this.chatInput.trim();
    if (!text) return;

    console.log('[Assistant] sendFromComposer step =', this.step, 'text =', text);

    // NAME STEP
    if (this.step === 'name') {
      this.messages.push({ from: 'user', text });
      this.chatInput = '';
      this.scrollToBottom();

      this.isTyping = true;
      setTimeout(() => {
        this.messages.push({
          from: 'bot',
          text: `Nice to meet you, <strong>${text}</strong> ✨`,
        });

        this.handleName(text);

        this.isTyping = false;
        this.scrollToBottom();
        this.persistProfilePartial('name');
      }, 700);

      return;
    }

    // PLACE STEP
    if (this.step === 'place') {
      this.messages.push({ from: 'user', text });
      this.chatInput = '';
      this.placeSuggestions = [];
      this.scrollToBottom();

      this.handlePlaceText(text);
      return;
    }

    // EMAIL STEP – user types email directly
    if (this.step === 'email') {
      this.emailInput = text;
      this.chatInput = '';
      this.confirmEmail();
      return;
    }

    // Generic chat fallback
    this.messages.push({ from: 'user', text });
    this.chatInput = '';
    this.scrollToBottom();

    this.isTyping = true;
    setTimeout(() => {
      this.messages.push({
        from: 'bot',
        text: `Got it ✨`,
      });
      this.isTyping = false;
      this.scrollToBottom();
    }, 700);
  }

  // ─────────────────────────────────────────────────────────
  // STEPS
  // ─────────────────────────────────────────────────────────

  private handleName(raw: string) {
    const clean = raw.slice(0, 24);
    this.name = clean;

    this.messages.push({
      from: 'bot',
      text: `Lovely. I’ll call you <strong>${clean}</strong> ✨`,
    });
    this.messages.push({
      from: 'bot',
      text: `Next, <strong>how do you identify your gender?</strong>`,
    });

    this.step = 'gender';
    this.showComposer = false;
    this.scrollToBottom();

    console.log('[Assistant] handleName → persistProfilePartial(name)');
    this.persistProfilePartial('name');
  }

  selectGender(g: Gender) {
    this.gender = g;

    this.messages.push({
      from: 'user',
      text: g === 'female' ? 'Female' : g === 'male' ? 'Male' : 'Non-binary',
    });

    this.messages.push({ from: 'bot', text: `Thank you 💜` });
    this.messages.push({
      from: 'bot',
      text:
        `How would you describe your <strong>relationship status</strong> ` +
        `right now? It helps for love & compatibility readings.`,
      cta: true,
    });

    this.step = 'relationship';
    this.scrollToBottom();
    this.persistProfilePartial('gender');
  }

  selectRelationship(r: Relationship) {
    this.relationship = r;

    const labelMap: Record<Relationship, string> = {
      single: 'Single',
      married: 'Married',
      engaged: 'Engaged',
      soulmate: 'Soulmate',
      difficult: 'In a difficult phase',
    };

    this.messages.push({ from: 'user', text: labelMap[r] });
    this.messages.push({ from: 'bot', text: `Got it 🌙` });
    this.messages.push({
      from: 'bot',
      text:
        `Now, let’s capture your <strong>date of birth</strong> ` +
        `so I can lock in your zodiac & transits.`,
      cta: true,
    });

    this.step = 'dob';
    this.scrollToBottom();
    this.persistProfilePartial('relationship');
  }

  onDobChange(ev: any) {
    this.dobISO = ev.detail?.value || this.dobISO;
  }

  confirmDob() {
    if (!this.dobISO) {
      this.note('Please select your date of birth.');
      return;
    }

    const d = new Date(this.dobISO);
    const pretty = d.toLocaleDateString('en-US', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });

    this.messages.push({ from: 'user', text: pretty });
    this.messages.push({
      from: 'bot',
      text: `Beautiful. Your chart date is set to <strong>${pretty}</strong>.`,
    });
    this.messages.push({
      from: 'bot',
      text:
        `Do you know your <strong>birth time</strong>? If yes, I can refine houses & ascendant.`,
      cta: true,
    });

    this.step = 'time';
    this.scrollToBottom();
    this.persistProfilePartial('dob');
  }

  onTimeChange(ev: any) {
    this.timeISO = ev.detail?.value || this.timeISO;
  }

  skipTime() {
    this.timeISO = '';
    this.messages.push({ from: 'user', text: `No, I’m not sure.` });
    this.afterTimeCaptured(false);
  }

  confirmTime() {
    if (!this.timeISO) {
      this.note('Please select a time or tap “I’m not sure”.');
      return;
    }

    const d = new Date(this.timeISO);
    const pretty = d.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });

    this.messages.push({ from: 'user', text: pretty });
    this.afterTimeCaptured(true, pretty);
  }

  private afterTimeCaptured(hasTime: boolean, _pretty?: string) {
    if (hasTime) {
      this.messages.push({
        from: 'bot',
        text: `Thanks. Your chart just got a lot sharper 🧭`,
      });
    } else {
      this.messages.push({
        from: 'bot',
        text: `No problem – we can still read plenty from your chart. 📜`,
      });
    }

    this.messages.push({
      from: 'bot',
      text:
        `Finally, share your <strong>birth place</strong> as ` +
        `<strong>City, Country</strong> (e.g. <em>Allahabad, India</em>).`,
      cta: true,
    });

    this.step = 'place';
    this.showComposer = true;
    this.composerPlaceholder = 'e.g. Mumbai, India';
    setTimeout(() => this.ensureMap(), 0);
    this.scrollToBottom();
    this.persistProfilePartial('dob');
    this.persistProfilePartial('time');
  }

  selectSystem(system: AstroSystem) {
    this.astroSystem = system;

    this.messages.push({
      from: 'user',
      text: system === 'western' ? 'Western astrology' : 'Vedic astrology',
    });

    const systemLabel = system === 'western' ? 'Western' : 'Vedic';

    this.zodiacSign =
      system === 'western'
        ? this.computeSignFromDob(this.dobISO || '')
        : this.computeVedicSignFromDob(this.dobISO || '');

    this.updateWheelAngle();
    this.showZodiacHero = true;

    this.messages.push({
      from: 'bot',
      text: `Wonderful. I’ll use <strong>${systemLabel} astrology</strong> for your readings.`,
    });

    const existingEmail = this.getExistingEmail();

    if (existingEmail) {
      this.step = 'summary';
      this.showComposer = false;

      this.messages.push({
        from: 'bot',
        text:
          `✨ Congratulations, you’ve completed your profile.<br/><br/>` +
          `Based on your details, your zodiac sign is ` +
          `<strong>${this.zodiacSign}</strong>.<br/><br/>` +
          `Please confirm to proceed and I’ll generate your birth chart.`,
      });

      this.scrollToBottom();
      this.persistProfilePartial('system');
      return;
    }

    this.messages.push({
      from: 'bot',
      text:
        `Before I create your chart, add an <strong>email address</strong> ` +
        `so you can access your SohumAstro AI account anytime ✨`,
      cta: true,
    });

    this.step = 'email';
    this.showComposer = true;
    this.composerPlaceholder = 'Enter your email address…';
    this.emailInput = this.guestEmail || '';

    this.scrollToBottom();
    this.persistProfilePartial('system');
  }

  async confirmEmail() {
    const email = this.emailInput.trim();
    if (!email) {
      this.note('Please enter an email address.');
      return;
    }

    const basicEmailRegex = /\S+@\S+\.\S+/;
    if (!basicEmailRegex.test(email)) {
      this.note('That email looks a bit off. Please double-check it.');
      return;
    }

    this.guestEmail = email;

    this.messages.push({ from: 'user', text: email });

    const okToProceed = await this.registerOrCheckExisting(email);
    if (!okToProceed) {
      this.step = 'email';
      this.showComposer = true;
      this.scrollToBottom();
      return;
    }

    this.messages.push({
      from: 'bot',
      text: `Perfect. I’ll link your chart to <strong>${email}</strong>.`,
    });

    this.messages.push({
      from: 'bot',
      text:
        `All set. I’ll now create your <strong>${
          this.astroSystem === 'western' ? 'Western' : 'Vedic'
        }</strong> birth chart ` + `based on your <strong>${this.zodiacSign}</strong> energy 🌟`,
    });

    this.step = 'summary';
    this.showComposer = false;
    this.scrollToBottom();
  }

  // ─────────────────────────────────────────────────────────
  // MAP + SEARCH
  // ─────────────────────────────────────────────────────────

  private ensureMap() {
    if (this.map) {
      setTimeout(() => this.map.invalidateSize(), 0);
      return;
    }

    this.map = L.map('assistant-map', { zoomControl: true }).setView(
      [20, 0],
      2
    );

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(this.map);

    this.map.on('click', (e: any) => {
      const { lat, lng } = e.latlng;
      this.birthLat = lat;
      this.birthLng = lng;
      this.placeMarker(lat, lng);
      this.reverseGeocode(lat, lng);
    });
  }

  private placeMarker(lat: number, lng: number) {
    if (this.marker) this.map.removeLayer(this.marker);
    this.marker = L.marker([lat, lng]).addTo(this.map);
  }

  private async reverseGeocode(lat: number, lng: number) {
    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`;
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      const data = await res.json();

      const city =
        data.address?.city ||
        data.address?.town ||
        data.address?.village ||
        '';

      const countryName = (data.address?.country || '').toString();
      const countryCode = (data.address?.country_code || '')
        .toString()
        .toUpperCase();

      const display = [city, countryName].filter(Boolean).join(', ');

      this.birthCountry = countryCode || null;
      this.placeDisplay = display;
      this.chatInput = display;
    } catch (err) {
      console.error(err);
    }
  }

  private searchPlaceDebounced(q: string) {
    if (!q || q.trim().length < 3) {
      this.placeSuggestions = [];
      return;
    }

    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(async () => {
      try {
        const url =
          'https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&q=' +
          encodeURIComponent(q);
        const res = await fetch(url, { headers: { Accept: 'application/json' } });
        this.placeSuggestions = await res.json();
      } catch (err) {
        console.error(err);
        this.placeSuggestions = [];
      }
    }, 500);
  }

  pickSuggestion(result: any) {
    this.placeSuggestions = [];

    const lat = parseFloat(result.lat);
    const lon = parseFloat(result.lon);

    this.birthLat = isNaN(lat) ? null : lat;
    this.birthLng = isNaN(lon) ? null : lon;

    if (this.birthLat != null && this.birthLng != null) {
      this.map.setView([this.birthLat, this.birthLng], 10);
      this.placeMarker(this.birthLat, this.birthLng);
    }

    const city =
      result.address?.city ||
      result.address?.town ||
      result.address?.village ||
      '';

    const countryName = (result.address?.country || '').toString();
    const countryCode = (result.address?.country_code || '')
      .toString()
      .toUpperCase();

    this.birthCountry = countryCode || null;

    const display = [city, countryName].filter(Boolean).join(', ');
    this.placeDisplay = display;
    this.chatInput = display;
  }

  private handlePlaceText(text: string) {
    this.placeDisplay = text;

    this.messages.push({
      from: 'bot',
      text: `Perfect. I’ll use <strong>${text}</strong> as your birth place.`,
    });

    this.messages.push({
      from: 'bot',
      text: `One last choice: which <strong>astrology style</strong> would you like me to use?`,
    });

    this.messages.push({
      from: 'bot',
      text: `You can change this later. For now, pick <strong>Western</strong> or <strong>Vedic</strong>.`,
      cta: true,
    });

    this.step = 'system';
    this.showComposer = false;
    this.scrollToBottom();
    this.persistProfilePartial('place');
  }

  // ─────────────────────────────────────────────────────────
  // ZODIAC HELPERS
  // ─────────────────────────────────────────────────────────

  private computeSignFromDob(iso: string): string {
    if (!iso) return 'Aries';
    const d = new Date(iso);
    const m = d.getUTCMonth() + 1;
    const day = d.getUTCDate();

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
      'Sagittarius',
    ];

    return day < cut[m - 1] ? names[(m + 10) % 12] : names[m % 12];
  }

  private computeVedicSignFromDob(iso: string): string {
    return this.computeSignFromDob(iso);
  }

  // ─────────────────────────────────────────────────────────
  // PARTIAL PROFILE SAVE
  // ─────────────────────────────────────────────────────────

  private async persistProfilePartial(source: string): Promise<void> {
    const svcAny: any = this.session as any;
    const profile = this.getSessionProfileObject() || {};

    let email =
      this.getExistingEmail() ||
      profile.email ||
      profile.o_email ||
      profile.login_email ||
      profile.primary_email ||
      svcAny.user?.email ||
      svcAny.session?.email ||
      svcAny.email ||
      null;

    if (typeof email === 'string') {
      email = email.trim().toLowerCase();
    }

    if (!email) {
      console.log(
        '[PARTIAL PROFILE] Skip, no email yet. Source =',
        source,
        'session =',
        svcAny
      );
      return;
    }

    console.log('[PARTIAL PROFILE] Saving from', source, 'email =', email);

    // timezone
    if (this.birthTimezone == null) {
      this.birthTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone
        ? -new Date().getTimezoneOffset() / 60
        : null;
    }

    const firstName =
      this.name?.trim() ||
      (profile.first_name && String(profile.first_name).trim()) ||
      (email as string).split('@')[0];

    const dob = this.dobISO
      ? this.dobISO.slice(0, 10)
      : profile.date_of_birth ?? profile.birth ?? null;

    const birthTime = this.timeISO
      ? this.timeISO.slice(11, 19)
      : profile.birth_time ?? profile.time_of_birth ?? null;

    const payload: UpsertUserRequest = {
      email,
      first_name: firstName,
      last_name: profile.last_name ?? null,
      date_of_birth: dob,
      gender: (this.gender ?? profile.gender ?? null) as any,
      relationship: (this.relationship ?? profile.relationship ?? null) as any,
      zodiac_sign: this.zodiacSign || profile.zodiac_sign || null,
      country: this.birthCountry ?? profile.country ?? null,
      birth_place:
        this.placeDisplay || profile.birth_place || profile.city || null,
      birth_time: birthTime,
      latitude: this.birthLat ?? profile.latitude ?? profile.lat ?? null,
      longitude: this.birthLng ?? profile.longitude ?? profile.lon ?? null,
      timezone: this.birthTimezone ?? profile.timezone ?? profile.tz ?? null,
      system: this.astroSystem as AstroSystem,
    };

    console.log('[PARTIAL PROFILE PAYLOAD]', source, payload);

    try {
      const res = await this.userApi.saveOrUpdate(payload);
      if (!res.ok) {
        console.warn('[PARTIAL PROFILE SAVE FAILED]', source, res.error);
        return;
      }

      const merged = {
        ...(profile || {}),
        email,
        first_name: payload.first_name,
        last_name: payload.last_name,
        gender: payload.gender,
        relationship: payload.relationship,
        birth: payload.date_of_birth,
        date_of_birth: payload.date_of_birth,
        zodiac_sign: payload.zodiac_sign,
        city: payload.birth_place || profile.city,
        birth_place: payload.birth_place,
        country: payload.country,
        birth_time: payload.birth_time,
        latitude: payload.latitude,
        longitude: payload.longitude,
        timezone: payload.timezone,
        system: payload.system,
      } as any;

      if (typeof this.session.setProfile === 'function') {
        this.session.setProfile(merged);
      }
      this.ctx.updateFromProfile(merged);
    } catch (err) {
      console.warn('[PARTIAL PROFILE SAVE ERROR]', source, err);
    }
  }

  // ─────────────────────────────────────────────────────────
  // FINAL SAVE PROFILE + OPEN CHART
  // ─────────────────────────────────────────────────────────

  async saveProfile() {
    const profileObj = this.getSessionProfileObject();
    const svcAny: any = this.session as any;
    const email =
      this.getExistingEmail() ||
      profileObj?.email ||
      svcAny.user?.email ||
      svcAny.session?.email ||
      this.guestEmail ||
      '';

    this.birthTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone
      ? -new Date().getTimezoneOffset() / 60
      : null;

    const hasGeo = await this.ensureLatLngFromPlace();
    if (!hasGeo) {
      await this.note('Please select your birth place on the map.');
      return;
    }

    if (this.birthLat != null && this.birthLng != null) {
      await this.reverseGeocode(this.birthLat, this.birthLng);
    }

    // guest backup if still no email
    if (!email) {
      localStorage.setItem('IsGuestUser', 'Y');

      const guestProfile = {
        ...(profileObj || {}),
        id: this.name,
        isGuest: true,
        first_name: this.name,
        gender: this.gender,
        relationship: this.relationship,
        birth: this.dobISO,
        zodiac_sign: this.zodiacSign,
        city: this.placeDisplay,
        birth_time: this.timeISO ? this.timeISO.slice(11, 16) : null,
        latitude: this.birthLat ?? null,
        longitude: this.birthLng ?? null,
        timezone: this.birthTimezone ?? null,
        system: this.astroSystem as AstroSystem,
        email: this.guestEmail || null,
      } as any;

      try {
        localStorage.setItem('GuestProfile', JSON.stringify(guestProfile));
      } catch (e) {
        console.warn('Could not persist GuestProfile to localStorage', e);
      }

      if (typeof this.session.setProfile === 'function') {
        this.session.setProfile(guestProfile);
      }
      this.ctx.updateFromProfile(guestProfile);

      await this.note('Guest profile saved. Opening your birth chart ✨');
      await this.openBirthChart();
      return;
    }

    await this.ensureLatLngFromPlace();

    const payload = {
      email,
      first_name: this.name || profileObj?.first_name || null,
      last_name: null,
      date_of_birth: this.dobISO ? this.dobISO.slice(0, 10) : null,
      gender: this.gender,
      relationship: this.relationship,
      zodiac_sign: this.zodiacSign,
      country: this.birthCountry ?? null,
      birth_place: this.placeDisplay ?? null,
      birth_time: this.timeISO ? this.timeISO.slice(11, 16) : null,
      latitude: this.birthLat ?? null,
      longitude: this.birthLng ?? null,
      timezone: this.birthTimezone ?? null,
      system: this.astroSystem as AstroSystem,
    };

    console.log('[SAVE PROFILE PAYLOAD]', JSON.stringify(payload, null, 2));

    const res = await this.userApi.saveOrUpdate(payload);
    if (!res.ok) {
      this.note(res.error || 'Could not save your profile.');
      return;
    }

    const merged = {
      ...(profileObj || {}),
      email,
      first_name: payload.first_name,
      gender: this.gender,
      relationship: this.relationship,
      birth: this.dobISO,
      date_of_birth: this.dobISO,
      zodiac_sign: this.zodiacSign,
      city: this.placeDisplay,
      birth_time: this.timeISO ? this.timeISO.slice(11, 16) : null,
      latitude: this.birthLat ?? null,
      longitude: this.birthLng ?? null,
      timezone: this.birthTimezone ?? null,
      system: this.astroSystem as AstroSystem,
    } as any;

    if (typeof this.session.setProfile === 'function') {
      this.session.setProfile(merged);
    }
    this.ctx.updateFromProfile(merged);

    await this.note('Birth chart created. Opening your chart ✨');
    await this.openBirthChart();
  }

  private async ensureLatLngFromPlace(): Promise<boolean> {
    if (this.birthLat != null && this.birthLng != null) return true;
    if (!this.placeDisplay) return false;

    try {
      const url =
        'https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' +
        encodeURIComponent(this.placeDisplay);

      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      const results = await res.json();

      if (results?.length) {
        this.birthLat = parseFloat(results[0].lat);
        this.birthLng = parseFloat(results[0].lon);
        return true;
      }
    } catch {}

    return false;
  }

  // ─────────────────────────────────────────────────────────
  // HYDRATE PROFILE FROM SESSION / LOCAL
  // ─────────────────────────────────────────────────────────

  private hydrateFromLocalOrSessionProfile() {
    const svcAny: any = this.session as any;

    let profile = this.getSessionProfileObject();

    const isGuestFlag = localStorage.getItem('IsGuestUser') === 'Y';

    if (!profile && isGuestFlag) {
      const stored = localStorage.getItem('GuestProfile');
      if (stored) {
        try {
          profile = JSON.parse(stored);
        } catch {
          profile = null;
        }
      }
    }

    if (!profile) return;

    this.name = profile.first_name || this.name;
    this.gender = (profile.gender as Gender) || this.gender;
    this.relationship =
      (profile.relationship as Relationship) || this.relationship;
    this.dobISO = profile.birth || profile.date_of_birth || this.dobISO;
    this.placeDisplay = profile.city || this.placeDisplay;

    this.astroSystem =
      profile.system === 'vedic' || profile.system === 'western'
        ? profile.system
        : 'western';

    this.zodiacSign =
      profile.zodiac_sign ||
      (this.dobISO
        ? this.astroSystem === 'vedic'
          ? this.computeVedicSignFromDob(this.dobISO)
          : this.computeSignFromDob(this.dobISO)
        : this.zodiacSign);

    if (this.dobISO) {
      this.updateWheelAngle();
      this.showZodiacHero = true;
    }

    this.birthLat = profile.latitude ?? profile.lat ?? null;
    this.birthLng = profile.longitude ?? profile.lon ?? null;
    this.birthTimezone = profile.timezone ?? profile.tz ?? null;

    if (this.name && this.dobISO) {
      this.step = 'summary';
      this.showComposer = false;
      this.messages.push({
        from: 'bot',
        text: `I’ve loaded your saved profile details from this device. You can continue from here or update anything anytime ✨`,
      });
    }
  }

  // ─────────────────────────────────────────────────────────
  // UTILS / NAV
  // ─────────────────────────────────────────────────────────

  private async note(message: string) {
    (await this.toast.create({ message, duration: 1800 })).present();
  }

  private scrollToBottom() {
    setTimeout(() => {
      if (!this.chatScroll?.nativeElement) return;
      const el = this.chatScroll.nativeElement;
      el.scrollTop = el.scrollHeight + 200;
    }, 50);
  }

  private async navigatePlatformBased(_complete: boolean = true) {
    if (this.platform === 'mobile-app') {
      await this.router.navigateByUrl('/home', { replaceUrl: true });
      return;
    }

    if (this.platform === 'mobile-browser') {
      await this.router.navigateByUrl('/astro-chat', { replaceUrl: true });
      return;
    }

    if (this.platform === 'pwa' || this.platform === 'desktop-browser') {
      const proceed = window.confirm(
        'SohumAstro AI works best in our mobile app or mobile browser. ' +
          'Do you want to open the website version now?'
      );

      if (proceed) {
        window.location.href = 'https://sohumastroai.com/';
      }
      return;
    }

    await this.router.navigateByUrl('/assistant', { replaceUrl: true });
  }

  private getBirthChartFromSession(): AstroSystem {
    const profileObj = this.getSessionProfileObject();

    if (
      profileObj?.system === 'western' ||
      profileObj?.system === 'vedic'
    ) {
      return profileObj.system as AstroSystem;
    }

    if (this.astroSystem === 'western' || this.astroSystem === 'vedic') {
      return this.astroSystem;
    }

    return 'western';
  }

  async openBirthChart(ev?: Event) {
    ev?.preventDefault();

    const system = this.getBirthChartFromSession();
    const isWestern = system === 'western';

    await this.router.navigateByUrl(
      isWestern ? '/birth-chart-viewer' : '/vedic',
      { replaceUrl: true }
    );
  }

  loginWithEmail(): void {
    this.authReady = true;
  }

  loginWithGoogle(): void {
    this.authReady = true;
  }

  loginWithFacebook(): void {
    this.authReady = true;
  }

  private async registerOrCheckExisting(email: string): Promise<boolean> {
    const name = this.name || 'Star Traveller';

    const tempPassword =
      'Sohum' + Math.random().toString(36).slice(-8) + '9!';

    try {
      const cu = await this.auth.register(
        name,
        email.toLowerCase().trim(),
        tempPassword
      );

      this.messages.push({
        from: 'bot',
        text:
          `I’ve created a new <strong>SohumAstro AI</strong> account for ` +
          `<strong>${email}</strong> so your chart can be saved securely ✨`,
      });

      this.scrollToBottom();
      return true;
    } catch (e: any) {
      const status = e?.status;
      const rawMsg =
        e?.error?.error || e?.error?.message || e?.message || '';

      const looksLikeExists =
        status === 409 || /exist|registered|already/i.test(rawMsg || '');

      if (looksLikeExists) {
        // treat existing account as OK to proceed
        return true;
      }

      this.messages.push({
        from: 'bot',
        text:
          `Ah, a small glitch in the cosmic network ☄️<br/>` +
          `<strong>${
            rawMsg || 'Something went wrong while creating your account.'
          }</strong><br/>` +
          `Please try entering your email again in a moment.`,
      });

      this.scrollToBottom();
      return false;
    }
  }
}
