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
  IonDatetime
} from '@ionic/angular/standalone';
import { Router } from '@angular/router';
import { ToastController } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { chevronBackOutline, send, closeOutline } from 'ionicons/icons';
import { AppContextService } from '../../services/app-context.service';
import * as L from 'leaflet';
import { UserApiService } from '../../services/user-store.service';
import { AuthSessionService } from '../../services/auth-session.service';
import { DeviceService } from '../../services/device.service';
import { ActivatedRoute } from '@angular/router';

type Msg = { from: 'bot' | 'user'; text: string; cta?: boolean };
type Gender = 'male' | 'female' | 'non-binary';
type Relationship =
  | 'single'
  | 'married'
  | 'engaged'
  | 'soulmate'
  | 'difficult';

/** Step type for the guided flow */
type SohumStep =
  | 'name'
  | 'gender'
  | 'relationship'
  | 'dob'
  | 'time'
  | 'place'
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
    IonDatetime
  ]
})
export class SohumAstroAssistantPage implements AfterViewInit {
  @ViewChild('chatScroll') chatScroll!: ElementRef<HTMLDivElement>;

  wheelAngle = 0;  // degrees
  showZodiacHero = false;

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
    'Pisces'
  ];

  /** Order of steps used for chakra progress bar */
  private readonly STEP_SEQUENCE: SohumStep[] = [
    'name',
    'gender',
    'relationship',
    'dob',
    'time',
    'place',
    'summary'
  ];

  /** Labels shown under each chakra orb */
  chakraLabels: string[] = [
    'Name',
    'Energy',
    'Heart & Bonds',
    'Date of Birth',
    'Birth Time',
    'Birth Place',
    'Summary'
  ];

  private updateWheelAngle() {
    const idx = this.SIGN_ORDER.indexOf(this.zodiacSign);
    if (idx === -1) {
      this.wheelAngle = 0;
      return;
    }

    const slice = 360 / this.SIGN_ORDER.length; // 30° per sign
    const baseOffset = -90; // assuming Aries is at 3 o'clock on your image
    this.wheelAngle = baseOffset - idx * slice;
  }
        // ✅ geo values to send to API
        birthLat: number | null = null;
        birthLng: number | null = null;
        birthTimezone: number | null = null;   // numeric offset hours (ex: 5.5)
        birthCountry: string | null = null;

  /** Chakra bar index of current step (0-based, -1 if not found) */
  get stepIndex(): number {
    return this.STEP_SEQUENCE.indexOf(this.step);
  }

  /** Chakra bar percentage (0–100) of completed flow */
  get stepProgress(): number {
    const idx = this.stepIndex;
    if (idx === -1) return 0;
    return ((idx + 1) / this.STEP_SEQUENCE.length) * 100;
  }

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
  ) {
    addIcons({ 'chevron-back-outline': chevronBackOutline, send, 'close-outline': closeOutline });

    this.computeDobBounds();
    this.seedIntro();

    // GUEST / EXISTING PROFILE HYDRATION
    this.hydrateFromLocalOrSessionProfile();
    //Read query param missing and jump to the first missing step
     this.applyMissingFieldsFromQuery();
  }
private applyMissingFieldsFromQuery() {
  const missingStr = this.route.snapshot.queryParamMap.get('missing') || '';
  const missing = missingStr.split(',').map(s => s.trim()).filter(Boolean);
  if (!missing.length) return;

  // pick first missing and map to your steps
  const first = missing[0];

  const mapToStep: Record<string, SohumStep> = {
    name: 'name',
    birth: 'dob',
    zodiac_sign: 'dob',   // zodiac derived from dob; keep dob first
    country: 'place',
    city: 'place',
  };

  const step = mapToStep[first] || 'name';
  this.jumpToStep(step, missing);
}

/** Force UI to a particular step and ask the correct question */
private jumpToStep(step: SohumStep, missing: string[]) {
  this.step = step;

  // reset composer visibility + placeholder to match step
  if (step === 'name') {
    this.showComposer = true;
    this.composerPlaceholder = 'Type the name you want to use…';
    this.messages.push({
      from: 'bot',
      text: `Let’s complete your profile ✨ First, what should I call you?`,
      cta: true
    });
  }

  if (step === 'dob') {
    this.showComposer = false;
    this.messages.push({
      from: 'bot',
      text: `I need your <strong>date of birth</strong> to unlock zodiac & predictions 🌙`,
      cta: true
    });
  }

  if (step === 'place') {
    this.showComposer = true;
    this.composerPlaceholder = 'e.g. Mumbai, India';
    this.messages.push({
      from: 'bot',
      text: `Tell me your <strong>birth place</strong> (City, Country) 🌍✨`,
      cta: true
    });
    setTimeout(() => this.ensureMap(), 0);
  }

  this.scrollToBottom();
}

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

  /* ─── intro ─── */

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
        text:
          `We’ll go one step at a time. You can skip the exact time if you’re not sure. 🔁`,
      },
      {
        from: 'bot',
        text:
          `First, <strong>what should I call you</strong> in your SohumAstro readings?`,
        cta: true
      }
    ];
  }

  /* ─── header ─── */

  goBack() {
    if (history.length > 1) history.back();
    else this.navigatePlatformBased();
  }

  /* ─── composer ─── */

  onComposerChange(value: string) {
    this.chatInput = value;
    // During place step, composer doubles as map search
    if (this.step === 'place') {
      this.searchPlaceDebounced(value);
    }
  }

  sendFromComposer() {
    const text = this.chatInput.trim();
    if (!text) return;

    // NAME STEP
    if (this.step === 'name') {
      this.messages.push({ from: 'user', text });
      this.chatInput = '';
      this.scrollToBottom();

      this.isTyping = true;
      setTimeout(() => {
        this.messages.push({
          from: 'bot',
          text: `Nice to meet you, <strong>${text}</strong> ✨`
        });

        this.handleName(text);

        this.isTyping = false;
        this.scrollToBottom();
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

    // Generic chat fallback
    this.messages.push({ from: 'user', text });
    this.chatInput = '';
    this.scrollToBottom();

    this.isTyping = true;
    setTimeout(() => {
      this.messages.push({
        from: 'bot',
        text: `Got it ✨`
      });
      this.isTyping = false;
      this.scrollToBottom();
    }, 700);
  }

  /* ─── steps ─── */

  private handleName(raw: string) {
    const clean = raw.slice(0, 24);
    this.name = clean;

    this.messages.push({
      from: 'bot',
      text: `Lovely. I’ll call you <strong>${clean}</strong> ✨`
    });
    this.messages.push({
      from: 'bot',
      text: `Next, <strong>how do you identify your gender?</strong>`
    });

    this.step = 'gender';
    this.showComposer = false;
    this.scrollToBottom();
  }

  selectGender(g: Gender) {
    this.gender = g;

    this.messages.push({
      from: 'user',
      text: g === 'female' ? 'Female' : g === 'male' ? 'Male' : 'Non-binary'
    });

    this.messages.push({ from: 'bot', text: `Thank you 💜` });
    this.messages.push({
      from: 'bot',
      text:
        `How would you describe your <strong>relationship status</strong> ` +
        `right now? It helps for love & compatibility readings.`,
      cta: true
    });

    this.step = 'relationship';
    this.scrollToBottom();
  }

  selectRelationship(r: Relationship) {
    this.relationship = r;

    const labelMap: Record<Relationship, string> = {
      single: 'Single',
      married: 'Married',
      engaged: 'Engaged',
      soulmate: 'Soulmate',
      difficult: 'In a difficult phase'
    };

    this.messages.push({ from: 'user', text: labelMap[r] });
    this.messages.push({ from: 'bot', text: `Got it 🌙` });
    this.messages.push({
      from: 'bot',
      text:
        `Now, let’s capture your <strong>date of birth</strong> ` +
        `so I can lock in your zodiac & transits.`,
      cta: true
    });

    this.step = 'dob';
    this.scrollToBottom();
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
      year: 'numeric'
    });

    this.messages.push({ from: 'user', text: pretty });
    this.messages.push({
      from: 'bot',
      text: `Beautiful. Your chart date is set to <strong>${pretty}</strong>.`
    });
    this.messages.push({
      from: 'bot',
      text:
        `Do you know your <strong>birth time</strong>? If yes, I can refine houses & ascendant.`,
      cta: true
    });

    this.step = 'time';
    this.scrollToBottom();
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
      minute: '2-digit'
    });

    this.messages.push({ from: 'user', text: pretty });
    this.afterTimeCaptured(true, pretty);
  }

  private afterTimeCaptured(hasTime: boolean, pretty?: string) {
    if (hasTime) {
      this.messages.push({
        from: 'bot',
        text: `Thanks. Your chart just got a lot sharper 🧭`
      });
    } else {
      this.messages.push({
        from: 'bot',
        text: `No problem – we can still read plenty from your chart. 📜`
      });
    }

    this.messages.push({
      from: 'bot',
      text:
        `Finally, share your <strong>birth place</strong> as ` +
        `<strong>City, Country</strong> (e.g. <em>Allahabad, India</em>).`,
      cta: true
    });

    this.step = 'place';
    this.showComposer = true;
    this.composerPlaceholder = 'e.g. Mumbai, India';
    setTimeout(() => this.ensureMap(), 0);
    this.scrollToBottom();
  }

  /* ─── map + search ─── */

  private ensureMap() {
    if (this.map) {
      setTimeout(() => this.map.invalidateSize(), 0);
      return;
    }

    this.map = L.map('assistant-map', { zoomControl: true }).setView([20, 0], 2);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(this.map);

    this.map.on('click', (e: any) => {
      const { lat, lng } = e.latlng;
        // ✅ store coords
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
    const countryCode = (data.address?.country_code || '').toString().toUpperCase(); // ✅ ISO2

    const display = [city, countryName].filter(Boolean).join(', ');

    // ✅ store ISO2 in birthCountry (what backend should save)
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
  const countryCode = (result.address?.country_code || '').toString().toUpperCase(); // ✅ ISO2

  this.birthCountry = countryCode || null; // ✅ important

  const display = [city, countryName].filter(Boolean).join(', ');
  this.placeDisplay = display;
  this.chatInput = display;
}


  private handlePlaceText(text: string) {
    this.placeDisplay = text;

    this.messages.push({
      from: 'bot',
      text: `Perfect. I’ll use <strong>${text}</strong> as your birth place.`
    });

    this.zodiacSign = this.computeSignFromDob(this.dobISO || '');

    // spin wheel to the detected sign
    this.updateWheelAngle();

    // show the zodiac wheel as we reveal final sign
    this.showZodiacHero = true;
    this.messages.push({
      from: 'bot',
      text:
        `Based on your birth details, your Sun sign is ` +
        `<strong>${this.zodiacSign}</strong> 🌟`
    });

    this.step = 'summary';
    this.showComposer = false;
    this.scrollToBottom();
  }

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
      'Sagittarius'
    ];

    return day < cut[m - 1] ? names[(m + 10) % 12] : names[m % 12];
  }

  /* ─── save ─── */

  async saveProfile() {
    const profile = this.session.profile();
    const email = profile?.email ?? '';
 
    const tzOffsetHours = -new Date().getTimezoneOffset() / 60; // ex: +5.5, +8, -4
   // Only compute once, after lat/lng confirmed
  this.birthTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone
  ? -new Date().getTimezoneOffset() / 60
  : null;

    const hasGeo = await this.ensureLatLngFromPlace();
      if (!hasGeo) {
        await this.note('Please select your birth place on the map.');
        return;
      }
if (this.birthLat != null && this.birthLng != null) {
  await this.reverseGeocode(this.birthLat, this.birthLng); // ✅ fills birthCountry from lat/lng
}

    // 1. GUEST USER FLOW
    if (!email) {
      localStorage.setItem('IsGuestUser', 'Y');

      const guestProfile = {
        ...(profile || {}),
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
          system: 'western' as const    
  } as any;

      try {
        localStorage.setItem('GuestProfile', JSON.stringify(guestProfile));
      } catch (e) {
        console.warn('Could not persist GuestProfile to localStorage', e);
      }

      this.session.setProfile(guestProfile);
      this.ctx.updateFromProfile(guestProfile);

      await this.note('Guest profile saved locally. You can use limited features ✨');
      this.router.navigateByUrl('/astro-chat', { replaceUrl: true });
      return;
    }

    // 2. NORMAL REGISTERED USER FLOW
  await this.ensureLatLngFromPlace();

const payload = {
  email,
  first_name: this.name,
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
  system: 'western' as const
};

console.log('[SAVE PROFILE PAYLOAD]', JSON.stringify(payload, null, 2));



    const res = await this.userApi.saveOrUpdate(payload);
    if (!res.ok) {
      this.note(res.error || 'Could not save your profile.');
      return;
    }

    this.session.setProfile({
      ...(profile || {}),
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
      system: 'western' as const
    } as any);

    await this.note('Details saved. Welcome to SohumAstro AI ✨');
    this.router.navigateByUrl('/home', { replaceUrl: true });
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

  // GUEST / LOCAL PROFILE HYDRATION
  private hydrateFromLocalOrSessionProfile() {
    let profile: any = this.session.profile?.() ?? null;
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

    if (!profile) {
      return;
    }

    this.name = profile.first_name || this.name;
    this.gender = (profile.gender as Gender) || this.gender;
    this.relationship = (profile.relationship as Relationship) || this.relationship;
    this.dobISO = profile.birth || profile.date_of_birth || this.dobISO;
    this.placeDisplay = profile.city || this.placeDisplay;
    this.zodiacSign =
      profile.zodiac_sign ||
      (this.dobISO ? this.computeSignFromDob(this.dobISO) : this.zodiacSign);

    if (this.dobISO) {
      this.zodiacSign = this.computeSignFromDob(this.dobISO);
      this.updateWheelAngle();
      this.showZodiacHero = true;
    }
     this.birthLat = profile.latitude ?? null;
     this.birthLng = profile.longitude ?? null;
     this.birthTimezone = profile.timezone ?? null; 
    if (this.name && this.dobISO) {
      this.step = 'summary';
      this.showComposer = false;
      this.messages.push({
        from: 'bot',
        text: `I’ve loaded your saved profile details from this device. You can continue from here or update anything anytime ✨`
      });
    }
  }

  /* ─── utils ─── */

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

  private async navigatePlatformBased(complete: boolean = true) {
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
}
