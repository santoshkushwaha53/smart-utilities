import { Component, computed, signal, ViewChild, inject ,NgZone, OnDestroy} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { IonicModule, IonContent } from '@ionic/angular';
import { HeaderComponent } from '../../../shared/doc/header.component';
import { AppContextService } from '../../services/app-context.service';
import { addIcons } from 'ionicons';
import { firstValueFrom } from 'rxjs';
import { AstrochatService } from '../../services/astrochat.service';
import { SubscriptionService } from '../../services/subscription';
import { AuthSessionService } from '../../services/auth-session.service';
import { PlanPickerPlugin } from '../../../shared/plan-picker/plan-picker.plugin';
import { OnInit } from '@angular/core';
import { HttpClient, HttpClientModule } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { ModalController } from '@ionic/angular';
import { openPointsUpgradeModal } from '../../../shared/points-upgrade/points-upgrade.helper';
import { Capacitor } from '@capacitor/core';
import { TextToSpeech, TTSOptions } from '@capacitor-community/text-to-speech';
import { SpeechRecognition } from '@capacitor-community/speech-recognition';

import {
  // NEW for toolbar + settings
  settingsOutline,
  playCircle,
  refreshCircle,
  playBackCircle,
  musicalNotes,
  musicalNoteOutline,
  removeCircleOutline,
  addCircleOutline,

  // If you’re not already importing these:
  volumeMute,
  volumeLow,
  volumeMedium,
  volumeHigh,
  closeOutline,
  refreshCircleOutline,
  volumeMediumOutline,
} from 'ionicons/icons';

/* =========================================================
   TYPES (MUST BE OUTSIDE THE CLASS)
   ========================================================= */

interface PlanetChip {
  name: string;
  icon: string;
  sign: string;
  house: string;

  element?: 'fire' | 'earth' | 'air' | 'water';
  focus?: string;
  mood?: string;
  bestWindow?: string;
  cautionWindow?: string;
}

interface ChatMessage {
  id: number;
  from: 'user' | 'ai' | 'system';
  text: string;
  time: string;
  isFree?: boolean;
  pointsUsed?: number;
  isLoading?: boolean;
  isError?: boolean;
  isReadingAloud?: boolean;

  // special system card
  isPlanetCard?: boolean;
}

interface SuggestedQuestion {
  text: string;
  isFree: boolean;
  points?: number;
  topic?: 'love' | 'career' | 'health' | 'money' | 'general';
}

type StrictProfile = {
  first_name?: string;
  last_name?: string;
  name?: string;
  email?: string;

  date_of_birth: string; // required
  time_of_birth?: string | null;

  city?: string;
  tz?: string;
  lat?: number;
  lon?: number;
};
type TransitApiResponse = {
  meta?: {
    dayUtc?: string;
    dayUserLocal?: string;
    tzUser?: string;
    tzAnchor?: string;
    referenceMode?: string;
    calculatedAtUtc?: string;
  };
  placements?: Array<{
    planet: string;
    sign: string;
    degree?: number;
    isRetro?: boolean;
    houseFromUserSign?: number;
    impactArea?: string;
  }>;
};
type TransitPlacement = {
  planet: string;
  sign: string;
  degree: number;
  isRetro?: boolean;
  impactArea?: string;
  houseFromUserSign?: number; // ✅ important
};

type TransitDailyResponse = {
  meta?: { userSignNumber?: number; dayUtc?: string; dayUserLocal?: string; tzUser?: string };
  placements?: TransitPlacement[];
};
type NormalizedTransitPlacement = {
  planet: string;
  sign: string;
  isRetro?: boolean;
  impactArea?: string;
  houseFromUserSign: number;
};
type PlanetQChip = {
  id: string;
  label: string;
  question: string;
  planet: string;
  houseFromText?: string; // optional
  emoji?: string;
};
type PlanetAskChip = { emoji: string; label: string; question: string };
declare var webkitSpeechRecognition: any;

function ordinal(n?: number | null): string {
  const x = Number(n);
  if (!Number.isFinite(x) || x <= 0) return '';
  const mod10 = x % 10;
  const mod100 = x % 100;
  if (mod10 === 1 && mod100 !== 11) return `${x}st House`;
  if (mod10 === 2 && mod100 !== 12) return `${x}nd House`;
  if (mod10 === 3 && mod100 !== 13) return `${x}rd House`;
  return `${x}th House`;
}

function signToNumber(signName: string | undefined | null): number | null {
  const s = (signName || '').trim().toLowerCase();
  const map: Record<string, number> = {
    aries: 1, taurus: 2, gemini: 3, cancer: 4, leo: 5, virgo: 6,
    libra: 7, scorpio: 8, sagittarius: 9, capricorn: 10, aquarius: 11, pisces: 12,
  };
  return map[s] ?? null;
}

function elementFromSign(signName: string | undefined | null): PlanetChip['element'] {
  const s = (signName || '').trim().toLowerCase();
  if (['aries', 'leo', 'sagittarius'].includes(s)) return 'fire';
  if (['taurus', 'virgo', 'capricorn'].includes(s)) return 'earth';
  if (['gemini', 'libra', 'aquarius'].includes(s)) return 'air';
  if (['cancer', 'scorpio', 'pisces'].includes(s)) return 'water';
  return undefined;
}

@Component({
  standalone: true,
  selector: 'app-astro-chat',
  templateUrl: './astro-chat.page.html',
  styleUrls: ['./astro-chat.page.scss'],
  imports: [IonicModule, CommonModule, FormsModule, HeaderComponent,IonicModule, CommonModule, FormsModule, HeaderComponent, HttpClientModule],
})

export class AstroChatPage implements OnInit , OnDestroy {
    // 🔮 Upgrade modal state
private readonly isNative = Capacitor.isNativePlatform();
  private astrochat = inject(AstrochatService);
  private subs = inject(SubscriptionService);
  private sessionSvc = inject(AuthSessionService);
  private ctx = inject(AppContextService);
  private http = inject(HttpClient);
 private base = environment.apiBase; 
 private nativeListening = false;

 mouthOpen = 0; 
 private mouthAnimId: number | null = null;
  // ────────────────────────────────────────────────────────────
  // BASIC STATE
  // ────────────────────────────────────────────────────────────
showAdvancedTts = false;
  showSuggestions = false;
private recognition: any = null;
private recognitionAvailable = false;
private isListening = false;  // internal flag

private speechSynth: any = null;
private ttsVoice: any = null;
 ttsReady = false;
private currentUtterance: any = null;
aiFaceMode = false;            // 👈 NEW: AI face-to-face / voice mode
// NEW: user-controls
ttsRate = 0.95;                  // 1 = normal speed
ttsPitch = 1.05;                 // keep for future if you want
availableVoices: any[] = [];
selectedVoiceId: string | null = null;   // for ion-select
lastAiSpeaking = false;         // already using in avatar
// TTS extras
ttsVolume = 1;
isMuted = false;
volumeIcon = 'volume-high';

isSpeaking = false;
currentSpokenMessageId: number | null = null;
eqBars = [0, 1, 2, 3, 4];   // for visual equalizer
private settingsIdleTimer: any = null;

// background cosmic music
cosmicMusicEnabled = false;
private cosmicAudio: HTMLAudioElement | null = null;

  topicChips = [
    { id: 'love' as const, label: 'Love', emoji: '💖' },
    { id: 'career' as const, label: 'Career', emoji: '💼' },
    { id: 'health' as const, label: 'Health', emoji: '💚' },
    { id: 'money' as const, label: 'Money', emoji: '💰' },
  ];

  selectedTopic: 'love' | 'career' | 'health' | 'money' | null = null;

  inputText = '';
  m = computed(() => this.ctx.headerModel());

  userName = this.m().username;
  zodiacSign = this.m().sun;
  zodiacSymbol = '♏';
  avatarUrl = 'assets/img/avatar-suddhata.png';

  points = 0;
  freeQuestionsPerDay = 2;
  freeQuestionsRemaining = 2;
  premiumQuestionCost = 20;

  autoReadAnswers = false;
  micActive = false;
  isOffline = false;

  isLoadingUniverse = false;
  aiTyping = false;
  cosmicPulse = false;
// background cosmic music
isPaused = false;          // global pause flag
wasSpeakingBeforePause = false;



// 🔔 idle timer for auto-stop
private cosmicIdleTimer: any = null;
private readonly COSMIC_IDLE_MS = 2 * 60 * 1000; // 2 minutes

  recentQuestions: string[] = [
    'Will I get a promotion this year?',
    'How is my love life this month?',
    'Is it a good time to start a business?',
  ];

  // ────────────────────────────────────────────────────────────
  // PLANET SNAPSHOT (mock)
  // ────────────────────────────────────────────────────────────

  planetCssClass(planetName: string | undefined | null): string {
    if (!planetName) return '';
    const name = planetName.trim().toLowerCase();

    switch (name) {
      case 'sun':
      case 'surya':
        return 'planet-sun';
      case 'moon':
      case 'chandra':
        return 'planet-moon';
      case 'mars':
      case 'mangal':
        return 'planet-mars';
      case 'mercury':
      case 'budh':
        return 'planet-mercury';
      case 'jupiter':
      case 'guru':
      case 'brihaspati':
        return 'planet-jupiter';
      case 'venus':
      case 'shukra':
        return 'planet-venus';
      case 'saturn':
      case 'shani':
        return 'planet-saturn';
      case 'rahu':
        return 'planet-rahu';
      case 'ketu':
        return 'planet-ketu';
      default:
        return 'planet-generic';
    }
  }

  getZodiacGlyph(sign: string | undefined | null): string {
    if (!sign) return '';
    const key = sign.trim().toLowerCase();
    switch (key) {
      case 'aries':
        return '♈';
      case 'taurus':
        return '♉';
      case 'gemini':
        return '♊';
      case 'cancer':
        return '♋';
      case 'leo':
        return '♌';
      case 'virgo':
        return '♍';
      case 'libra':
        return '♎';
      case 'scorpio':
        return '♏';
      case 'sagittarius':
        return '♐';
      case 'capricorn':
        return '♑';
      case 'aquarius':
        return '♒';
      case 'pisces':
        return '♓';
      default:
        return '☆';
    }
  }

  planetSnapshot: PlanetChip[] = [];
transitMeta = signal<TransitApiResponse['meta'] | null>(null);


  private getElementEmoji(p: PlanetChip): string {
    switch (p.element) {
      case 'fire':
        return '🔥';
      case 'earth':
        return '🌱';
      case 'air':
        return '🌬️';
      case 'water':
        return '🌊';
      default:
        return '✨';
    }
  }

  // ────────────────────────────────────────────────────────────
  // CHAT MESSAGES
  // ────────────────────────────────────────────────────────────

  private previousMessages: ChatMessage[] = [
    {
      id: 1,
      from: 'ai',
      text:
        'Welcome back, Suddhata. Your Moon in Leo enhances emotional confidence today. You may feel more visible and expressive in how you share your feelings.',
      time: '10:05',
      isFree: true,
    },
    {
      id: 2,
      from: 'ai',
      text:
        'Past question detected: “Will my finances improve this year?” I will weave that into today’s guidance as well.',
      time: '10:06',
      isFree: true,
    },
  ];

  private _messages = signal<ChatMessage[]>([]);
  messages = computed(() => this._messages());
// true whenever any AI message is currently in "reading aloud" mode
anyAiSpeaking(): boolean {
  return this.isSpeaking || this.messages().some(m => m.isReadingAloud);
}

  // ────────────────────────────────────────────────────────────
  // SUGGESTIONS
  // ────────────────────────────────────────────────────────────

  suggestedQuestions: SuggestedQuestion[] = [
    { text: 'What is the energy around my love life this month?', isFree: true, topic: 'love' },
    { text: 'Is this a good time for me to start a new relationship?', isFree: false, points: 20, topic: 'love' },

    { text: 'How will my career progress this year?', isFree: true, topic: 'career' },
    { text: 'Is this a good time to ask for a promotion or raise?', isFree: false, points: 20, topic: 'career' },

    { text: 'What is the overall energy around my health right now?', isFree: true, topic: 'health' },

    { text: 'How is the energy around my finances this month?', isFree: true, topic: 'money' },

    { text: 'What is the main theme of my life this month?', isFree: true, topic: 'general' },
  ];

  filteredSuggestions(): SuggestedQuestion[] {
    const term = (this.inputText ?? '').trim().toLowerCase();
    const topic = this.selectedTopic;

    if (term.length >= 3) {
      return this.suggestedQuestions.filter((q) => q.text.toLowerCase().includes(term));
    }

    if (!term && topic) {
      return this.suggestedQuestions.filter((q) => q.topic === topic);
    }

    return [];
  }

  // ────────────────────────────────────────────────────────────
  // LIFECYCLE
  // ────────────────────────────────────────────────────────────

  constructor(private router: Router,private planPicker: PlanPickerPlugin,private zone: NgZone,
    private modalCtrl: ModalController,  ) {
    this.insertPlanetCardMessage(true);
    this.refreshPointsUI();
    
addIcons({
    // existing icons you already had...
    // micOutline, mic, sendOutline, sparklesOutline, diamondOutline, leafOutline, etc.
refreshCircleOutline,
  volumeMediumOutline,
    // 👉 NEW ones:
    settingsOutline,
    playCircle,
    refreshCircle,
    playBackCircle,
    musicalNotes,
    musicalNoteOutline,
    removeCircleOutline,
    addCircleOutline,
    volumeMute,
    volumeLow,
    volumeMedium,
    volumeHigh,
    closeOutline,
  });
  }
async speakNative(text: string) {
  const clean = (text || '').trim();
  if (!clean) return;

  // build as any so we can add volume without TS errors
  const options: any = {
    text: clean,
    rate: this.ttsRate,
    pitch: this.ttsPitch,
    volume: this.isMuted ? 0 : this.ttsVolume,
  };

  // use selected voice lang if available, else default
  if (this.ttsVoice?.lang) {
    options.lang = this.ttsVoice.lang;
  } else {
    options.lang = 'en-IN';
  }

  await TextToSpeech.speak(options as TTSOptions);
}

async openPlans() {
    const chosen = await this.planPicker.open();
    if (!chosen) return;

    console.log('Chosen plan:', chosen.plan_code);
    // trigger purchase flow
  }
  @ViewChild(IonContent) ionContent?: IonContent;

private async refreshPointsUI() {
  try {
    const bal = await this.subs.getPointsBalance();
    this.points = typeof bal === 'number' ? bal : 0;
  } catch (err) {
    console.warn('[points] failed to fetch balance', err);
    // keep old value, but never let it go NaN
    this.points = this.points ?? 0;
  }
}
private startMouthAnimation() {
  // avoid multiple loops
  if (this.mouthAnimId != null) return;

  const step = () => {
    // stop condition: not speaking or face mode off
    if (!this.isSpeaking || !this.aiFaceMode) {
      this.mouthOpen = 0;
      this.mouthAnimId = null;
      return;
    }

    const t = performance.now() / 240; // time base
    // base wave + random jitter so it feels organic
    const base = (Math.sin(t * 2.2) + 1) / 2;   // 0..1
    const wobble = (Math.sin(t * 3.7 + 1.3) + 1) / 2;
    const noise = Math.random() * 0.18;

    let open = base * 0.55 + wobble * 0.35 + noise; // 0..~1
    if (open > 1) open = 1;
    if (open < 0) open = 0;

    this.mouthOpen = open;

    this.mouthAnimId = requestAnimationFrame(step);
  };

  this.mouthAnimId = requestAnimationFrame(step);
}

private stopMouthAnimation() {
  if (this.mouthAnimId != null) {
    cancelAnimationFrame(this.mouthAnimId);
    this.mouthAnimId = null;
  }
  this.mouthOpen = 0;
}


  private scrollToBottomSoon() {
    setTimeout(() => {
      this.ionContent?.scrollToBottom(300);
    }, 50);
  }

  private insertPlanetCardMessage(withIntro: boolean = true) {
    const msgs: ChatMessage[] = [];

    if (withIntro) {
      msgs.push({
        id: Date.now(),
        from: 'ai',
        text:
          `<p>Namaskar ${this.userName},</p>` +
          `<p>These are your planetary positions for today.</p>` +
          `<p>Ask me anything — love, career, money, health — and I’ll guide you.</p>`,
        time: '',
        isFree: true,
      });
    }

    msgs.push({
      id: Date.now() + 1,
      from: 'system',
      text: '',
      time: '',
      isFree: true,
      isPlanetCard: true,
    });

    this._messages.update((list: ChatMessage[]) => [...list, ...msgs]);
    this.scrollToBottomSoon();
  }

  private historyAttached = false;

  private attachLastHistoryIfNeeded() {
    if (this.historyAttached || this.previousMessages.length === 0) return;

    const lastTwo = this.previousMessages.slice(-2);
    const info: ChatMessage = {
      id: Date.now(),
      from: 'system',
      text: 'Showing the last 2 messages from your previous session so you can continue.',
      time: '',
      isFree: true,
    };

    this._messages.update((list: ChatMessage[]) => [...list, info, ...lastTwo]);
    this.historyAttached = true;
    this.scrollToBottomSoon();
  }

  // ────────────────────────────────────────────────────────────
  // NAV
  // ────────────────────────────────────────────────────────────

  goBack() {
    this.router.navigateByUrl('/home');
  }

  tapRecentQuestion(q: string) {
    this.attachLastHistoryIfNeeded();
    this.inputText = q;
    this.sendMessage(true);
  }

  // ────────────────────────────────────────────────────────────
  // SEND (ONLY ONE)
  // ────────────────────────────────────────────────────────────

  async sendMessage(fromHistory = false) {
    const text = this.inputText.trim();
    if (!text) return;

    const nowTime = this.getTimeLabel();

    const isFreeQuestion = this.freeQuestionsRemaining > 0;
    const cost = isFreeQuestion ? 0 : this.premiumQuestionCost;

    // guard
    let strictProfile: StrictProfile;
    try {
      strictProfile = await this.guardOrExplain(cost);
    } catch {
      return;
    }

    const userPayload = this.buildAstroUserFromProfile(strictProfile);

    // user bubble
    const newUser: ChatMessage = {
      id: Date.now(),
      from: 'user',
      text,
      time: nowTime,
      isFree: isFreeQuestion,
    };
    this._messages.update((list: ChatMessage[]) => [...list, newUser]);

    // counters/badges
    let pointsUsed: number | undefined;
    if (isFreeQuestion) {
      this.freeQuestionsRemaining = Math.max(0, this.freeQuestionsRemaining - 1);
    } else {
      pointsUsed = cost;
    }

    // placeholder ai
    const loadingId = Date.now() + 1;
    const loadingMsg: ChatMessage = {
      id: loadingId,
      from: 'ai',
      text: 'Consulting your planetary chart…',
      time: '',
      isLoading: true,
      isFree: isFreeQuestion,
      pointsUsed,
    };
    this._messages.update((list: ChatMessage[]) => [...list, loadingMsg]);

    if (!fromHistory) {
      this.inputText = '';
      this.showSuggestions = false;
    }

    // loader UX
    this.isLoadingUniverse = true;
    this.cosmicPulse = true;
    this.aiTyping = false;

    setTimeout(() => {
      this.isLoadingUniverse = false;
      this.aiTyping = true;
    }, 650);

    try {
      const tone =
        this.selectedTopic === 'career'
          ? 'practical'
          : this.selectedTopic === 'love'
          ? 'mystical'
          : 'balanced';

      const expertId = 'oracle';

      const resp = await firstValueFrom(
        this.astrochat.sendMessage({
          expertId,
          question: text,
          tone,
          user: userPayload,
        } as any)
      );

      const answerHtml = this.toSafeHtmlAnswer(
        (resp as any)?.answerHtml,
        (resp as any)?.answerText || ''
      );

      this._messages.update((list: ChatMessage[]) =>
        list.map((m) =>
          m.id === loadingId
            ? {
                ...m,
                isLoading: false,
                isError: false,
                time: this.getTimeLabel(),
                text: answerHtml,
              }
            : m
        )
      );
// Update points UI after success happned in backend
     // await this.debitAfterSuccess(text, cost);
    } catch (e: any) {
      console.error('[astro-chat] send failed:', e?.message || e);

      this._messages.update((list: ChatMessage[]) =>
        list.map((m) =>
          m.id === loadingId
            ? {
                ...m,
                isLoading: false,
                isError: true,
                time: this.getTimeLabel(),
                text:
                  `<div class="msg-meta">Reading your stars…</div>` +
                  `<p>I couldn’t reach the stars right now. Please try again.</p>`,
              }
            : m
        )
      );
    } finally {
      this.aiTyping = false;
      this.cosmicPulse = false;

      if (this.autoReadAnswers) this.startReadingLastAi();
      this.scrollToBottomSoon();
    }
  }

  private getTimeLabel(): string {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  // ────────────────────────────────────────────────────────────
  // INPUT / SUGGESTIONS
  // ────────────────────────────────────────────────────────────

  onInputFocus() {
    const term = (this.inputText ?? '').trim();
    if (!term) {
      this.showSuggestions = false;
      return;
    }
    this.updateSuggestionsVisibility();
  }

  onInputBlur() {
    const term = (this.inputText ?? '').trim();
    if (!term) this.showSuggestions = false;
  }

  onInputChanged() {
    this.updateSuggestionsVisibility();
  }

  selectTopicChip(topicId: 'love' | 'career' | 'health' | 'money') {
    this.selectedTopic = this.selectedTopic === topicId ? null : topicId;
    this.updateSuggestionsVisibility();
  }

  selectSuggestion(s: SuggestedQuestion) {
    this.inputText = s.text;
    this.showSuggestions = false;
  }

  private updateSuggestionsVisibility() {
    const term = (this.inputText ?? '').trim();
    const hasTerm = term.length >= 3;
    const hasChip = !!this.selectedTopic;

    const list = this.filteredSuggestions();
    const hasResults = list.length > 0;

    this.showSuggestions = (hasTerm || hasChip) && hasResults;
  }

  // ────────────────────────────────────────────────────────────
  // TTS / MIC
  // ────────────────────────────────────────────────────────────

  async toggleMic() {
  // Native app
  if (this.isNative) {
    await this.toggleMicNative();
    return;
  }

  // Browser path (Web Speech)
  if (!this.recognitionAvailable || !this.recognition) {
    this.pushSystemNotice(
      `<p>Voice input is not supported in this browser. Please type your question instead.</p>`
    );
    return;
  }

  if (this.isListening) {
    try {
      this.recognition.stop();
    } catch (e) {
      console.error('[mic] stop failed', e);
    }
    return;
  }

  try {
    this.recognition.start();
  } catch (e) {
    console.error('[mic] start failed', e);
    this.pushSystemNotice(
      `<p>I couldn’t start the microphone. Please check if another app is using it or refresh the page.</p>`
    );
  }
}


private hasUserAskedAnything(): boolean {
  return this._messages().some(m => m.from === 'user');
}
private buildPlanetGreetingNarration(): string {
  const name = this.userName || 'friend';

  let text = `Namaskar ${name}. I am your Sohum Astro A I guide. `;

  // Basic intro
  if (!this.planetSnapshot || this.planetSnapshot.length === 0) {
    text += `I am ready to read today’s horoscope for you. Ask me about love, career, money, or health.`;
    return text;
  }

  text += `Here is your planetary snapshot for today. `;

  this.planetSnapshot.forEach((p) => {
    const planetName = p.name || 'A planet';
    const sign = p.sign || 'a sign';
    const house = p.house || 'a life area';
    const focus = p.focus || '';

    text += `${planetName} is in ${sign}, activating your ${house}. `;

    if (focus) {
      text += `${focus} `;
    }
  });

  text += `Whenever you are ready, ask me your question and I will read your answer aloud.`;
  return text;
}

  // playTts(msg: ChatMessage) {
  //   if (msg.isLoading || msg.isError) return;

  //   this._messages.update((list: ChatMessage[]) =>
  //     list.map((m) => (m.id === msg.id ? { ...m, isReadingAloud: !m.isReadingAloud } : m))
  //   );
  //   this.scrollToBottomSoon();
  // }
playTts(msg: ChatMessage) {
  if (!msg || msg.isLoading || msg.isError) return;

  const plain = this.stripHtml(msg.text);
  if (!plain) return;

  // if same msg is already speaking → stop
  if (this.currentSpokenMessageId === msg.id && this.isSpeaking) {
    try {
      this.speechSynth?.cancel();
    } catch {}
    this.isSpeaking = false;
    this.currentSpokenMessageId = null;
    this._messages.update(list => list.map(m => ({ ...m, isReadingAloud: false })));
    return;
  }

  this.speakText(plain, msg);
}



  private startReadingLastAi() {
    const lastAi = [...this._messages()]
      .reverse()
      .find((m) => m.from === 'ai' && !m.isLoading);

    if (!lastAi) return;
    this.playTts(lastAi);
  }
onVolumeChange(ev: any) {
  const val = Number(ev.detail.value ?? 1);

  this.ttsVolume = val;
  this.isMuted = val <= 0.01;

  if (this.isMuted) {
    this.volumeIcon = 'volume-mute';
  } else if (val < 0.3) {
    this.volumeIcon = 'volume-low';
  } else if (val < 0.7) {
    this.volumeIcon = 'volume-medium';
  } else {
    this.volumeIcon = 'volume-high';
  }
   this.resetSettingsIdleTimer();

}

toggleMute() {
  if (!this.isMuted) {
    this.isMuted = true;
    this.volumeIcon = 'volume-mute';
    this.ttsVolume = 0;
  } else {
    this.isMuted = false;
    this.ttsVolume = 1;
    this.volumeIcon = 'volume-high';
  }
}
testVoiceSample() {
  const sample =
    'Hi, I am your Sohum Astro A I guide. I will read your horoscope answers aloud in this voice.';
  this.speakText(sample);
  this.resetSettingsIdleTimer();
}

replayLastAnswer() {
  const msgs = [...this._messages()];
  const lastAi = msgs.slice().reverse()
    .find(m => m.from === 'ai' && !m.isLoading && !m.isError);
  if (!lastAi) return;

  const plain = this.stripHtml(lastAi.text);
  this.speakText(plain, lastAi);
    this.resetSettingsIdleTimer();
}

replayPreviousAnswer() {
  const msgs = [...this._messages()];
  const aiMessages = msgs.filter(m => m.from === 'ai' && !m.isLoading && !m.isError);
  if (aiMessages.length === 0) return;
  const prev = aiMessages.length >= 2
    ? aiMessages[aiMessages.length - 2]
    : aiMessages[aiMessages.length - 1];

  const plain = this.stripHtml(prev.text);
  this.speakText(plain, prev);
    this.resetSettingsIdleTimer();
}
toggleCosmicMusic() {
  if (!this.cosmicAudio) {
    this.initCosmicMusic();
  }

  if (!this.cosmicAudio) {
    this.pushSystemNotice(
      `<p>Cosmic ambience is not available right now. Please check the audio file in <code>assets/audio/cosmic-bg.mp3</code>.</p>`
    );
    return;
  }

  if (this.cosmicMusicEnabled) {
    this.cosmicAudio.pause();
    this.cosmicMusicEnabled = false;
    if (this.cosmicIdleTimer) {
      clearTimeout(this.cosmicIdleTimer);
      this.cosmicIdleTimer = null;
    }
  } else {
    this.startCosmicMusicForAvatar();  // will also start idle timer
  }
}


  // ────────────────────────────────────────────────────────────
  // RETRY
  // ────────────────────────────────────────────────────────────

  async retryMessage(_msg: ChatMessage) {
    const lastUser = [...this._messages()].reverse().find((m) => m.from === 'user');
    const q = (lastUser?.text || '').trim();
    if (!q) return;

    this.inputText = q;
    await this.sendMessage(true);
  }

  // ────────────────────────────────────────────────────────────
  // HELPERS REQUIRED BY BUILD (THE ONES YOU ARE MISSING)
  // ────────────────────────────────────────────────────────────

  private getStrictProfileFromCache(): StrictProfile | null {
    // Your session service might store profile in different ways.
    // This handles:
    //  - sessionSvc.profile() function
    //  - sessionSvc.profile object

     const svcAny = this.sessionSvc.profile() as any;
    //const svcAny = this.sessionSvc as any;

    let raw: any = null;
    const pf = svcAny;

    if (typeof pf === 'function') {
      raw = pf.call(this.sessionSvc);
    } else if (pf && typeof pf === 'object') {
      raw = pf;
    } else if (svcAny?.profile && typeof svcAny.profile === 'object') {
      raw = svcAny;
    }

    if (!raw) return null;

    const dob = (raw.birth || '').toString().trim();
    if (!dob) return null;

    const prof: StrictProfile = {
      first_name: raw.first_name || raw.firstName,
      last_name: raw.last_name || raw.lastName,
      name: raw.name,
      email: raw.email,
      date_of_birth: dob,
      time_of_birth: raw.time_of_birth ?? raw.tob ?? raw?.birth?.time ?? null,
      city: raw.city || raw.birthplace || raw.location,
      tz: raw.tz || raw.timezone,
      lat: raw.lat ?? raw.latitude,
      lon: raw.lon ?? raw.longitude,
    };

    return prof;
  }
// 👇 ADD THIS inside AstroChatPage (not outside the class)
private async toggleMicNative() {
  // If we haven’t set up native speech at all, just show a gentle message
  if (!this.recognitionAvailable) {
    this.pushSystemNotice(
      `<p>Voice input is not available on this device yet. Please check microphone permissions or update the app.</p>`
    );
    return;
  }

  // Already listening → stop
  if (this.nativeListening) {
    try {
      await SpeechRecognition.stop();
    } catch (e) {
      console.warn('[mic native] stop failed', e);
    }
    this.nativeListening = false;
    this.micActive = false;
    this.cosmicPulse = false;
    return;
  }

  // Not listening → start
  try {
    this.nativeListening = true;
    this.micActive = true;
    this.cosmicPulse = true;

    const result = await SpeechRecognition.start({
      language: 'en-US',
      maxResults: 1,
      partialResults: false,
      popup: true, // show OS UI if needed
    } as any);

    const spoken = (result.matches?.[0] || '').trim();

    this.zone.run(() => {
      this.nativeListening = false;
      this.micActive = false;
      this.cosmicPulse = false;

      if (spoken) {
        this.inputText = spoken;
        this.sendMessage();
      }
    });
  } catch (e) {
    console.error('[mic native] start failed', e);
    this.zone.run(() => {
      this.nativeListening = false;
      this.micActive = false;
      this.cosmicPulse = false;
      this.pushSystemNotice(
        `<p>I couldn’t start the microphone. Please check app microphone permission and try again.</p>`
      );
    });
  }
}

  private buildAstroUserFromProfile(p: StrictProfile) {
    const display =
      p.first_name && p.last_name
        ? `${p.first_name} ${p.last_name}`.trim()
        : p.first_name || p.name || '';

    const tz = p.tz || Intl.DateTimeFormat().resolvedOptions().timeZone;

    return {
      name: display || this.userName || 'Guest',
      dob: p.date_of_birth,
      tob: p.time_of_birth ?? null,
      location: p.city || undefined,
      tz,
      lat: Number.isFinite(p.lat as number) ? (p.lat as number) : undefined,
      lon: Number.isFinite(p.lon as number) ? (p.lon as number) : undefined,
    };
  }

  private pushSystemNotice(html: string) {
    const msg: ChatMessage = {
      id: Date.now(),
      from: 'ai',
      text: html,
      time: this.getTimeLabel(),
      isFree: true,
    };

    this._messages.update((list: ChatMessage[]) => [...list, msg]);
    this.scrollToBottomSoon();
  }

  private async guardOrExplain(cost: number): Promise<StrictProfile> {
  const prof = this.getStrictProfileFromCache();

  if (!prof) {
    this.pushSystemNotice(
      `<div class="msg-meta">Profile required</div>
       <p>Please add your birth details (date/time/location) in your profile to use Astro Chat.</p>`
    );
    throw new Error('PROFILE_REQUIRED');
  }

  // Always sync latest points
  await this.refreshPointsUI();
  const balance = this.points ?? 0;

  console.log('[guard] cost =', cost, 'balance =', balance);

  // Rule 1: 0 coins → always show upgrade popup
  if (balance <= 0) {
    await this.runUpgradeFlow(this.premiumQuestionCost, balance);
    throw new Error('INSUFFICIENT_POINTS');
  }

  // Rule 2: free question (user still has some coins)
  if (cost <= 0) {
    return prof;
  }

  // Rule 3: paid question but not enough balance
  if (balance < cost) {
    await this.runUpgradeFlow(cost, balance);
    throw new Error('INSUFFICIENT_POINTS');
  }

  return prof;
}

private async runUpgradeFlow(cost: number, balance: number): Promise<void> {
  const action = await openPointsUpgradeModal(this.modalCtrl, cost, balance);

  if (action === 'upgrade') {
    try {
      const chosen = await this.planPicker.open();
      if (chosen) {
        await this.refreshPointsUI();
      }
    } catch (err) {
      console.error('[upgrade] plan picker error or closed:', err);
    }
  }
}


  private async debitAfterSuccess(questionText: string, cost: number): Promise<void> {
    if (cost <= 0) return;

    const requestId =
      (globalThis as any)?.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    await this.subs.spendPointsServer(cost, 'astro_chat_message', undefined, {
      location: 'astro_chat',
      question: (questionText || '').slice(0, 500),
      clientTs: new Date().toISOString(),
      requestId,
    });

    // refresh UI balance
    try {
      const bal = await this.subs.getPointsBalance();
      this.points = bal;
    } catch {
      this.points = Math.max(0, this.points - cost);
    }
  }

  private toSafeHtmlAnswer(answerHtml?: string | null, answerText?: string | null): string {
    const html = (answerHtml || '').trim();
    if (html) return html;

    const txt = (answerText || '').trim();
    if (txt) return `<p>${txt.replace(/\n/g, '<br>')}</p>`;

    return `<p>I’m here. Please ask again in a moment.</p>`;
  }
  async ngOnInit() {
    this.setupSpeechRecognition(); 
      this.initTtsVoice();                 // 👈 one-time AI voice

  // Keep your current behavior
  // (planet card is already inserted in constructor)
  await this.loadTransitSnapshotForUser();
}

private normKey(v: unknown): string {
  return String(v ?? '').trim().toLowerCase();
}
private initTtsVoice() {
  if (typeof window === 'undefined') return;

  const w: any = window as any;
  if (!w.speechSynthesis) {
    console.warn('[tts] speechSynthesis not supported');
    return;
  }

  this.speechSynth = w.speechSynthesis;

  const pickVoice = () => {
    const voices = this.speechSynth.getVoices() || [];
    if (!voices.length) return;

    // Keep list for dropdown (only English voices for now)
    this.availableVoices = voices.filter((v: any) => /en/i.test(v.lang));

    // Helper: pick a "soft female" voice by name
    const preferFemale = (list: SpeechSynthesisVoice[]) => {
      const femaleNameRegex =
        /female|woman|girl|sara|samantha|neerja|zira|aria|eva|jenny|sonia|heera|zira/i;

      // 1) English + "female-ish" name
      let v =
        list.find(
          (x: any) =>
            /en/i.test(x.lang) && femaleNameRegex.test(x.name)
        ) ||
        // 2) Any "female-ish" name, any lang
        voices.find((x: any) => femaleNameRegex.test(x.name));

      return v || null;
    };

    // Prefer Indian English female voice if present
    const indianEnVoices = voices.filter(
      (v: any) =>
        /en-IN/i.test(v.lang) ||
        /India/i.test(v.name)
    );

    let chosen: any = null;

    // 1) Try female-ish among Indian English
    chosen = preferFemale(indianEnVoices as any);

    // 2) Try female-ish among all English voices
    if (!chosen) {
      chosen = preferFemale(this.availableVoices as any);
    }

    // 3) Fallback: any Indian English
    if (!chosen && indianEnVoices.length) {
      chosen = indianEnVoices[0];
    }

    // 4) Fallback: any English voice
    if (!chosen && this.availableVoices.length) {
      chosen = this.availableVoices[0];
    }

    // 5) Final fallback: first voice
    if (!chosen && voices.length) {
      chosen = voices[0];
    }

    this.ttsVoice = chosen;
    this.selectedVoiceId =
      this.ttsVoice?.voiceURI || this.ttsVoice?.name || null;
    this.ttsReady = true;

    console.log(
      '[tts] voice selected:',
      this.ttsVoice?.name,
      this.ttsVoice?.lang
    );
  };

  pickVoice();
  if (this.speechSynth.onvoiceschanged !== undefined) {
    this.speechSynth.onvoiceschanged = pickVoice;
  }
}


onVoiceChange(voiceId: string) {
  this.selectedVoiceId = voiceId;
  const v = this.availableVoices.find(
    (x: any) => x.voiceURI === voiceId || x.name === voiceId
  );
  if (v) {
    this.ttsVoice = v;
  }
  this.resetSettingsIdleTimer();
}


onRateChange(ev: CustomEvent) {
  const val = Number(ev.detail.value);
  if (Number.isFinite(val)) {
    this.ttsRate = val;
  }
  this.resetSettingsIdleTimer();
}

private displayPlanetName(raw: string): string {
  const key = this.normKey(raw);
  if (!key) return '';
  return key.charAt(0).toUpperCase() + key.slice(1);
}

private mapTransitToPlanetSnapshot(resp: TransitDailyResponse | TransitApiResponse | any): PlanetChip[] {
  const placementsRaw: unknown[] = Array.isArray(resp?.placements) ? resp.placements : [];

  const placements: NormalizedTransitPlacement[] = placementsRaw.map((u: unknown) => {
    const p = u as Record<string, unknown>;

    const house =
      (p['houseFromUserSign'] as number | undefined) ??
      (p['house_from_user_sign'] as number | undefined) ??
      (p['house_from_sign'] as number | undefined) ??
      (p['house'] as number | undefined) ??
      0;

    return {
      planet: String(p['planet'] ?? ''),
      sign: String(p['sign'] ?? ''),
      isRetro: Boolean(p['isRetro'] ?? p['is_retro'] ?? false),
      impactArea: String(p['impactArea'] ?? p['impact_area'] ?? ''),
      houseFromUserSign: Number(house || 0),
    };
  });

  if (!placements.length) return [];

  // score + sort (highest impact first)
  const scored = placements
    .map(p => ({ p, score: this.directImpactScore(p) }))
    .sort((a, b) => b.score - a.score);

  // pick top 4-6 (tweak as you like)
  let picked = scored.slice(0, 5).map(x => x.p);

  // always include Moon (daily mood feels direct)
  const moon = placements.find(x => this.normKey(x.planet) === 'moon');
  if (moon && !picked.some(x => this.normKey(x.planet) === 'moon')) {
    picked = [moon, ...picked].slice(0, 6);
  }

  return picked.map((p) => {
    const houseNum = Number(p.houseFromUserSign || 0);
    const houseLabel = ordinal(houseNum) || (p.impactArea ? p.impactArea : '—');

    return {
      name: this.displayPlanetName(p.planet),
      icon: 'planet',
      sign: p.sign,
      house: houseLabel,
      element: elementFromSign(p.sign),
      mood: p.isRetro ? 'retrograde' : undefined,

      // ✅ show the “what will be impact”
      focus: this.impactLine(p.planet, p.sign, houseNum, p.isRetro),
    };
  });
}


private signToNumber(sign: string | null | undefined): number {
  const s = (sign || '').trim().toLowerCase();
  const map: Record<string, number> = {
    aries: 1, taurus: 2, gemini: 3, cancer: 4, leo: 5, virgo: 6,
    libra: 7, scorpio: 8, sagittarius: 9, capricorn: 10, aquarius: 11, pisces: 12,
  };
  return map[s] || 0;
}
private async fetchDailyTransit(params: {
  system: 'western' | 'vedic';
  sign: number;
  tz: string;
  purpose?: string;
  location?: string;
}): Promise<TransitDailyResponse> {

  const qs = new URLSearchParams();
  qs.set('system', params.system);
  qs.set('sign', String(params.sign));
  qs.set('tz', params.tz || 'UTC');
  qs.set('purpose', params.purpose || 'transit');
  if (params.location) qs.set('location', params.location);

  // ✅ use backend base (important for device)
  const base = (this.base || '').replace(/\/$/, '');
  const url = `${base}/transit/daily?${qs.toString()}`;

  const r = await fetch(url, { method: 'GET' });
  if (!r.ok) throw new Error(`Transit API failed: ${r.status}`);
  return (await r.json()) as TransitDailyResponse;
}

private async loadTransitSnapshotForUser(): Promise<void> {
  try {
    const model = this.m();
    const prof = this.getStrictProfileFromCache();

    const tz =
      (prof?.tz && String(prof.tz).trim()) ||
      Intl.DateTimeFormat().resolvedOptions().timeZone ||
      'UTC';

    const signNumber = this.signToNumber(model?.sun);
    if (!signNumber) {
      console.warn('[transit] No sign number from model.sun:', model?.sun);
      return;
    }

    // If you want to respect session system (vedic/western), plug it here.
    const system: 'western' | 'vedic' = 'western';

    const resp = await this.fetchDailyTransit({
      system,
      sign: signNumber,
      tz,
      purpose: 'transit',
      location: prof?.city || undefined,
    });

    // optional meta store
    this.transitMeta.set(resp?.meta ?? null);

    const chips = this.mapTransitToPlanetSnapshot(resp);

    console.log('[transit] placements:', resp?.placements?.length, 'chips:', chips.length, resp);

    this.planetSnapshot = chips;
  } catch (e) {
    console.error('[transit] loadTransitSnapshotForUser failed', e);
    // keep UI alive
    this.planetSnapshot = [];
  }
}

private getHouseNumFromText(houseText: string | undefined | null): number | null {
  if (!houseText) return null;
  const m = String(houseText).match(/(\d+)\s*(st|nd|rd|th)\s*house/i);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) ? n : null;
}

 planetEmoji(name: string): string {
  const k = (name || '').trim().toLowerCase();
  if (k === 'sun') return '☀️';
  if (k === 'moon') return '🌙';
  if (k === 'mercury') return '☿️';
  if (k === 'venus') return '♀️';
  if (k === 'mars') return '♂️';
  if (k === 'jupiter') return '♃';
  if (k === 'saturn') return '♄';
  if (k === 'uranus') return '♅';
  if (k === 'neptune') return '♆';
  if (k === 'pluto') return '♇';
  return '✨';
}

private houseTopic(houseNum: number | null): 'career'|'love'|'health'|'money'|'general' {
  // simple, practical mapping (tweak anytime)
  if (houseNum === 10) return 'career';
  if (houseNum === 6) return 'health';
  if (houseNum === 7 || houseNum === 5) return 'love';
  if (houseNum === 2 || houseNum === 8) return 'money';
  return 'general';
}

planetQuestionChips = computed<PlanetQChip[]>(() => {
  const sign = this.zodiacSign || this.m()?.sun || 'your sign';
  const list = this.planetSnapshot || [];

  // build 1 chip per planet card row
  return list.slice(0, 6).map((p, idx) => {
    const houseNum = this.getHouseNumFromText(p.house);
    const topic = this.houseTopic(houseNum);

    const label = `${this.planetEmoji(p.name)} ${p.name} • ${p.house || ''}`.trim();

    // short, clear, easy-to-ask questions
    const q =
      topic === 'career'
        ? `How will ${p.name} in ${p.sign} impact my career today as a ${sign} (${p.house})?`
      : topic === 'love'
        ? `What should I focus on in love/relationships today with ${p.name} in ${p.sign} for ${sign} (${p.house})?`
      : topic === 'health'
        ? `Any health or routine advice today for ${sign} given ${p.name} in ${p.sign} (${p.house})?`
      : topic === 'money'
        ? `How should I handle money/expenses today as a ${sign} with ${p.name} in ${p.sign} (${p.house})?`
      : `What’s the key message for me today as a ${sign} with ${p.name} in ${p.sign} (${p.house})?`;

    return {
      id: `${idx}-${p.name}-${p.sign}-${p.house}`,
      label,
      question: q,
      planet: p.name,
      houseFromText: p.house,
      emoji: this.planetEmoji(p.name),
    };
  });
});
selectPlanetQuestion(chip: PlanetQChip) {
  this.inputText = chip.question;

  // optional: set topic automatically (so suggestions match)
  const houseNum = this.getHouseNumFromText(chip.houseFromText);
  const topic = this.houseTopic(houseNum);
  this.selectedTopic = topic === 'general' ? null : topic;

  // optional: show suggestions too
  this.showSuggestions = true;

  this.scrollToBottomSoon();
}
private planetWeight(planet: string): number {
  const k = (planet || '').trim().toLowerCase();
  // personal planets get higher weight (more "direct")
  if (k === 'moon') return 10;
  if (k === 'sun') return 9;
  if (k === 'mercury' || k === 'venus' || k === 'mars') return 8;
  if (k === 'jupiter' || k === 'saturn') return 6;
  return 4; // uranus/neptune/pluto etc
}

private directImpactScore(p: NormalizedTransitPlacement): number {
  const house = Number(p.houseFromUserSign || 0);
  const w = this.planetWeight(p.planet);

  // houses that usually feel "personal" fast
  const houseBoost =
    house === 1 ? 10 :
    house === 4 ? 8 :
    house === 5 ? 8 :
    house === 6 ? 7 :
    house === 7 ? 9 :
    house === 10 ? 8 :
    house === 12 ? 6 :
    2; // others are less immediate for daily

  const retroPenalty = p.isRetro ? -1 : 0;

  return (w + houseBoost + retroPenalty);
}

// VERY short meaning (keep it punchy for UI)
private planetMeaningShort(planetName: string): string {
  const k = (planetName || '').trim().toLowerCase();
  switch (k) {
    case 'moon': return 'emotions, mood, instincts';
    case 'sun': return 'confidence, purpose, vitality';
    case 'mercury': return 'thinking, messages, decisions';
    case 'venus': return 'love, harmony, pleasure';
    case 'mars': return 'drive, action, courage';
    case 'jupiter': return 'growth, luck, learning';
    case 'saturn': return 'discipline, delays, responsibility';
    case 'uranus': return 'surprises, change, freedom';
    case 'neptune': return 'dreams, intuition, confusion';
    case 'pluto': return 'deep change, power, transformation';
    default: return 'cosmic influence';
  }
}

private houseMeaningShort(houseNum: number): string {
  switch (houseNum) {
    case 1: return 'self & confidence';
    case 2: return 'money & values';
    case 3: return 'communication';
    case 4: return 'home & family';
    case 5: return 'romance & creativity';
    case 6: return 'health & routine';
    case 7: return 'relationships';
    case 8: return 'shared money & intensity';
    case 9: return 'beliefs & travel';
    case 10: return 'career & reputation';
    case 11: return 'friends & goals';
    case 12: return 'rest, healing & subconscious';
    default: return 'life area';
  }
}

// One-line impact sentence shown under the transit row
private impactLine(planet: string, sign: string, houseNum: number, isRetro?: boolean): string {
  const p = this.displayPlanetName(planet);
  const pm = this.planetMeaningShort(planet);
  const hm = this.houseMeaningShort(houseNum);
  const retro = isRetro ? ' (retrograde: slow & reflective)' : '';
  return `${p} highlights ${pm} in your ${hm} today${retro}.`;
}
private async setupSpeechRecognition() {
  if (typeof window === 'undefined') return;

  // ✅ Native app path (Capacitor)
  if (this.isNative) {
    try {
      // check / request permission
      const perm = await SpeechRecognition.checkPermissions();
      if (perm.speechRecognition !== 'granted') {
        await SpeechRecognition.requestPermissions();
      }

      this.recognitionAvailable = true;
    } catch (e) {
      console.warn('[mic] native speech recognition not available', e);
      this.recognitionAvailable = false;
    }
    return; // native handled separately
  }

  // ✅ Browser path (your existing logic)
  const w: any = window as any;
  const SpeechRecognitionImpl = w.SpeechRecognition || w.webkitSpeechRecognition;

  if (!SpeechRecognitionImpl) {
    console.warn('[mic] SpeechRecognition not supported in this browser');
    this.recognitionAvailable = false;
    return;
  }

  this.recognitionAvailable = true;
  this.recognition = new SpeechRecognitionImpl();

  this.recognition.lang = 'en-US';
  this.recognition.interimResults = true;
  this.recognition.continuous = false;

  let finalTranscript = '';

  this.recognition.onstart = () => {
    console.log('[mic] listening...');
    this.isListening = true;
    this.micActive = true;
    this.cosmicPulse = true;
  };

  this.recognition.onresult = (event: any) => {
    let interimTranscript = '';

    for (let i = 0; i < event.results.length; i++) {
      const res = event.results[i];
      const text = res[0].transcript || '';

      if (res.isFinal) {
        finalTranscript += text;
      } else {
        interimTranscript += text;
      }
    }

    const combined = (finalTranscript + ' ' + interimTranscript).trim();

    this.zone.run(() => {
      this.inputText = combined;
      this.onInputChanged();
    });
  };

  this.recognition.onerror = (event: any) => {
    console.error('[mic] error:', event);
    this.isListening = false;
    this.micActive = false;
    this.cosmicPulse = false;

    this.zone.run(() => {
      this.pushSystemNotice(
        `<p>Sorry, I couldn’t access the microphone. Please check your browser permission and try again.</p>`
      );
    });
  };

  this.recognition.onend = () => {
    console.log('[mic] stopped');
    this.isListening = false;
    this.micActive = false;
    this.cosmicPulse = false;

    const text = (this.inputText || '').trim();
    if (text) {
      this.zone.run(() => this.sendMessage());
    }

    finalTranscript = '';
  };
}

// 👇 NEW: add this INSIDE the class, after setupSpeechRecognition()
  ngOnDestroy(): void {
  // Stop TTS
  if (this.speechSynth) {
    try {
      this.speechSynth.cancel();
    } catch {
      // ignore
    }
  }

  // Stop mic
  if (this.recognition && this.isListening) {
    try {
      this.recognition.stop();
    } catch {
      // ignore
    }
  }

  // Stop cosmic music + clear timer
  if (this.cosmicAudio) {
    try {
      this.cosmicAudio.pause();
    } catch {
      // ignore
    }
  }
  if (this.cosmicIdleTimer) {
    clearTimeout(this.cosmicIdleTimer);
    this.cosmicIdleTimer = null;
  }
}

toggleAiFaceMode() {
  const next = !this.aiFaceMode;
  this.aiFaceMode = next;

  // When face mode is on, also auto-read answers
  this.autoReadAnswers = next;

  if (next) {
    // Avatar opened → start soft cosmic ambience
    this.startCosmicMusicForAvatar();

    // 👉 NEW: if user has NOT asked anything yet,
    // read greeting + planet positions once.
    if (!this.hasUserAskedAnything()) {
      const narration = this.buildPlanetGreetingNarration();
      this.speakText(narration);
    }
  } else {
    // Avatar closed → stop TTS + music and clear timer
    this.fullStopAllAudio();
  }
}

pauseAllAudio() {
  this.isPaused = true;

  // pause TTS
  if (this.speechSynth && this.isSpeaking) {
    this.wasSpeakingBeforePause = true;
    try {
      this.speechSynth.pause();
    } catch {}
  }

  // pause music
  if (this.cosmicAudio && !this.cosmicAudio.paused) {
    this.cosmicAudio.pause();
  }
}

resumeAllAudio() {
  this.isPaused = false;

  // resume TTS
  if (this.speechSynth && this.wasSpeakingBeforePause) {
    try {
      this.speechSynth.resume();
    } catch {}
  }

  // resume music
  if (this.cosmicAudio && this.cosmicAudio.paused) {
    this.cosmicAudio.play().catch(()=>{});
  }
}
fullStopAllAudio() {
  this.isPaused = false;
  this.wasSpeakingBeforePause = false;

  if (this.speechSynth) {
    try { this.speechSynth.cancel(); } catch {}
  }

  if (this.cosmicAudio) {
    try { this.cosmicAudio.pause(); } catch {}
  }

  this.cosmicMusicEnabled = false;

  if (this.cosmicIdleTimer) {
    clearTimeout(this.cosmicIdleTimer);
    this.cosmicIdleTimer = null;
  }
  this.stopMouthAnimation();   // 👈 make sure mouth closes
}


private stripHtml(html: string | null | undefined): string {
  const raw = (html || '').toString();
  if (!raw) return '';
  // Remove HTML tags and collapse whitespace
  return raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}
private initCosmicMusic() {
  try {
    const audio = new Audio();
    audio.src = 'assets/audio/cosmic-bg.mp3';  // your file here
    audio.loop = true;
    audio.volume = 0.25;

    audio.addEventListener('error', () => {
      console.warn('[cosmic-music] audio source not supported or missing', audio.error);
      this.cosmicAudio = null;
    });

    this.cosmicAudio = audio;
  } catch (e) {
    console.warn('[cosmic-music] failed to init', e);
    this.cosmicAudio = null;
  }
}
private scheduleCosmicIdleStop() {
  // clear any existing timer
  if (this.cosmicIdleTimer) {
    clearTimeout(this.cosmicIdleTimer);
  }

  // start a fresh 2-minute timer
  this.cosmicIdleTimer = setTimeout(() => {
    if (!this.aiFaceMode || !this.cosmicAudio) return;

    this.cosmicAudio.pause();
    this.cosmicMusicEnabled = false;
    console.log('[cosmic-music] stopped after idle timeout');
  }, this.COSMIC_IDLE_MS);
}
private startCosmicMusicForAvatar() {
  if (!this.cosmicAudio) {
    this.initCosmicMusic();
  }
  if (!this.cosmicAudio) return;

  this.cosmicAudio
    .play()
    .then(() => {
      this.cosmicMusicEnabled = true;
      this.scheduleCosmicIdleStop();   // start idle timer
    })
    .catch(err => {
      console.warn('[cosmic-music] play blocked', err);
    });
}

private async speakText(text: string, msg?: ChatMessage) {
  const clean = (text || '').trim();
  if (!clean) return;

  // 🔹 Native (Capacitor) → plugin TTS
  if (this.isNative) {
    if (msg) {
      this.currentSpokenMessageId = msg.id;
      this._messages.update(list =>
        list.map(m => ({ ...m, isReadingAloud: m.id === msg.id }))
      );
    }

    this.isSpeaking = true;
    this.startMouthAnimation();   // 👈 start lip movement

    try {
      // use `any` so we can include volume without fighting TTSOptions
      const options: any = {
        text: clean,
        rate: this.ttsRate,
        pitch: this.ttsPitch,
        volume: this.isMuted ? 0 : this.ttsVolume,
      };

      if (this.ttsVoice?.lang) {
        options.lang = this.ttsVoice.lang;   // ✅ correct key
      } else {
        options.lang = 'en-US';
      }

      await TextToSpeech.speak(options as TTSOptions);
    } catch (err) {
      console.warn('[tts native] error', err);
    } finally {
      this.zone.run(() => {
        this.isSpeaking = false;
        this.currentSpokenMessageId = null;
        this._messages.update(list =>
          list.map(m => ({ ...m, isReadingAloud: false }))
        );
      });
    }
this.stopMouthAnimation();  // 👈 stop lip movement
    if (this.aiFaceMode && this.cosmicMusicEnabled) {
      this.scheduleCosmicIdleStop();
    }
    return;
  }

  // 🔹 Browser path → Web Speech API (unchanged logic, just TTS)
  if (!this.speechSynth) return;

  try {
    this.speechSynth.cancel();
  } catch {}

  const utter = new SpeechSynthesisUtterance(clean);
  utter.voice  = this.ttsVoice || null;
  utter.rate   = this.ttsRate || 1;
  utter.pitch  = this.ttsPitch || 1;
  utter.volume = this.isMuted ? 0 : this.ttsVolume;

  this.currentUtterance = utter;
  this.isSpeaking = true;
  this.startMouthAnimation();   // 👈 start lip movement

  if (msg) {
    this.currentSpokenMessageId = msg.id;
    this._messages.update(list =>
      list.map(m => ({ ...m, isReadingAloud: m.id === msg.id }))
    );
  } else {
    this.currentSpokenMessageId = null;
    this._messages.update(list =>
      list.map(m => ({ ...m, isReadingAloud: false }))
    );
  }

  utter.onend = () => {
    this.zone.run(() => {
      this.isSpeaking = false;
      this.currentSpokenMessageId = null;
      this._messages.update(list =>
        list.map(m => ({ ...m, isReadingAloud: false }))
      );
    });
  };
this.stopMouthAnimation();  // 👈 stop on end
  utter.onerror = () => {
    this.zone.run(() => {
      this.isSpeaking = false;
      this.currentSpokenMessageId = null;
      this._messages.update(list =>
        list.map(m => ({ ...m, isReadingAloud: false }))
      );
    });
    this.stopMouthAnimation();  // 👈 stop on error too
  };

  this.speechSynth.speak(utter);

  if (this.aiFaceMode && this.cosmicMusicEnabled) {
    this.scheduleCosmicIdleStop();
  }
}


toggleAdvancedTts() {
  this.showAdvancedTts = !this.showAdvancedTts;

  if (this.showAdvancedTts) {
    this.resetSettingsIdleTimer();
  } else {
    this.clearSettingsIdleTimer();
  }
}
private clearSettingsIdleTimer() {
  if (this.settingsIdleTimer) {
    clearTimeout(this.settingsIdleTimer);
    this.settingsIdleTimer = null;
  }
}

resetSettingsIdleTimer() {
  if (!this.showAdvancedTts) return;

  this.clearSettingsIdleTimer();

  this.settingsIdleTimer = setTimeout(() => {
    this.zone.run(() => {
      this.showAdvancedTts = false; // auto close settings panel
    });
  }, 5000); // 5 seconds
}
onOverlayBackgroundClick(_event: MouseEvent) {
  if (this.showAdvancedTts) {
    this.showAdvancedTts = false; // tap outside closes settings panel
  }
}
changeVolume(step: number) {
  let next = (this.ttsVolume ?? 1) + step;
  if (next > 1) next = 1;
  if (next < 0) next = 0;
  this.ttsVolume = next;

  // If currently muted, keep volume at 0 even if slider moves
  if (this.isMuted && this.currentUtterance) {
    this.currentUtterance.volume = 0;
  } else if (this.currentUtterance) {
    this.currentUtterance.volume = this.ttsVolume;
  }
}



}
