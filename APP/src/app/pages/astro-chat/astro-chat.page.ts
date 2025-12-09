import { Component, computed, signal, ViewChild,inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { IonicModule, IonContent } from '@ionic/angular';
import { HeaderComponent } from '../../../shared/doc/header.component';
import { AppContextService } from '../../services/app-context.service';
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

@Component({
  standalone: true,
  selector: 'app-astro-chat',
  templateUrl: './astro-chat.page.html',
  styleUrls: ['./astro-chat.page.scss'],
  imports: [IonicModule, CommonModule, FormsModule, HeaderComponent],
})
export class AstroChatPage {
  // ────────────────────────────────────────────────────────────
  // BASIC STATE
  // ────────────────────────────────────────────────────────────
 private ctx = inject(AppContextService);
  // controls when auto-suggestions panel is visible
  showSuggestions = false;

  // small colourful chips near input (Love / Career / Health / Money)
  topicChips = [
    { id: 'love' as const,   label: 'Love',   emoji: '💖' },
    { id: 'career' as const, label: 'Career', emoji: '💼' },
    { id: 'health' as const, label: 'Health', emoji: '💚' },
    { id: 'money' as const,  label: 'Money',  emoji: '💰' },
  ];

  // currently selected topic chip (or null = none)
  selectedTopic: 'love' | 'career' | 'health' | 'money' | null = null;

  // Input text for the textarea
  inputText = '';
  m = computed(() => this.ctx.headerModel());
  // User & session info
  userName = this.m().username;
  zodiacSign = this.m().sun;
  zodiacSymbol = '♏';
  avatarUrl = 'assets/img/avatar-suddhata.png';
  points = 320;
  freeQuestionsPerDay = 2;
  freeQuestionsRemaining = 2;
  premiumQuestionCost = 20;

  // Toggles & state
  autoReadAnswers = false;
  micActive = false;
  isOffline = false;

  // “Universe loading” + typing micro-states
  isLoadingUniverse = false;  // cosmic progress bar
  aiTyping = false;           // animated typing row
  cosmicPulse = false;        // stronger comets / background when asking

  // Recent question history (cross-session)
  recentQuestions: string[] = [
    'Will I get a promotion this year?',
    'How is my love life this month?',
    'Is it a good time to start a business?',
  ];

  // ────────────────────────────────────────────────────────────
  // PLANET SNAPSHOT (mock data – to be wired to Astro API)
  // ────────────────────────────────────────────────────────────
// 🔤 Planet → CSS class for realistic colour/rings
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


// ♈ Zodiac sign glyph based on API sign text
getZodiacGlyph(sign: string | undefined | null): string {
  if (!sign) return '';
  const key = sign.trim().toLowerCase();
  switch (key) {
    case 'aries':       return '♈';
    case 'taurus':      return '♉';
    case 'gemini':      return '♊';
    case 'cancer':      return '♋';
    case 'leo':         return '♌';
    case 'virgo':       return '♍';
    case 'libra':       return '♎';
    case 'scorpio':     return '♏';
    case 'sagittarius': return '♐';
    case 'capricorn':   return '♑';
    case 'aquarius':    return '♒';
    case 'pisces':      return '♓';
    default:            return '☆';
  }
}

  planetSnapshot: PlanetChip[] = [
    {
      name: 'Sun',
      icon: 'sunny',
      sign: 'Scorpio',
      house: '10th House',
      element: 'water',
      focus: 'career, public image and long-term goals',
      mood: 'focused, intense and productive',
      bestWindow: '10:00–13:00',
      cautionWindow: '20:00–22:00',
    },
    {
      name: 'Moon',
      icon: 'moon',
      sign: 'Leo',
      house: '7th House',
      element: 'fire',
      focus: 'relationships and emotional connections',
      mood: 'warm, expressive and craving recognition',
      bestWindow: '19:00–21:00',
      cautionWindow: '03:00–04:00',
    },
    {
      name: 'Mars',
      icon: 'flame',
      sign: 'Cancer',
      house: '4th House',
      element: 'water',
      focus: 'home, family and inner drive',
      mood: 'protective, sensitive and reactive',
      bestWindow: '07:00–09:00',
      cautionWindow: '14:00–15:00',
    },
    {
      name: 'Venus',
      icon: 'heart',
      sign: 'Libra',
      house: '5th House',
      element: 'air',
      focus: 'romance, creativity and joy',
      mood: 'social, charming and harmony-seeking',
      bestWindow: '16:00–19:00',
      cautionWindow: '23:00–00:00',
    },
    {
      name: 'Mercury',
      icon: 'planet',
      sign: 'Virgo',
      house: '8th House',
      element: 'earth',
      focus: 'deep conversations, finances and shared resources',
      mood: 'analytical, precise and observant',
      bestWindow: '09:00–11:00',
      cautionWindow: '01:00–02:00',
    },
  ];

  // small emoji hint by element
  private getElementEmoji(p: PlanetChip): string {
    switch (p.element) {
      case 'fire':  return '🔥';
      case 'earth': return '🌱';
      case 'air':   return '🌬️';
      case 'water': return '🌊';
      default:      return '✨';
    }
  }

  private describePlanet(p: PlanetChip): string {
    const el = this.getElementEmoji(p);
    const focus = p.focus ? `Focus: ${p.focus}.` : '';
    const mood = p.mood ? `Tone: ${p.mood}.` : '';

    const whenGood = p.bestWindow ? `Best time: ${p.bestWindow}.` : '';
    const whenCare = p.cautionWindow ? `Go gentle around ${p.cautionWindow}.` : '';

    return (
      `${el} ${p.name} in ${p.sign} — ${p.house}\n` +
      (focus ? `   • ${focus}\n` : '') +
      (mood ? `   • ${mood}\n` : '') +
      (whenGood || whenCare
        ? `   • ${[whenGood, whenCare].filter(Boolean).join(' ')}`
        : '')
    ).trimEnd();
  }

  // very simple aggregation – you can later tune this with real scores from API
  private computeEmotionalTone(): string {
    const moods = this.planetSnapshot
      .map((p) => p.mood)
      .filter((m): m is string => !!m);

    if (!moods.length) {
      return 'balanced and receptive to guidance';
    }

    const main = moods.slice(0, 2).join(', ');
    return `${main}, with a gentle push to act on what truly matters to you`;
  }

  // combine best windows into short summary
  private computeTimeWindowsSummary(): { best: string; caution: string } {
    const best = this.planetSnapshot
      .filter((p) => p.bestWindow)
      .map((p) => `${p.name}: ${p.bestWindow}`)
      .join(' &middot; ');

    const caution = this.planetSnapshot
      .filter((p) => p.cautionWindow)
      .map((p) => `${p.name}: ${p.cautionWindow}`)
      .join(' &middot; ');

    return { best, caution };
  }

  // ────────────────────────────────────────────────────────────
  // CHAT HISTORY (previous + current session)
  // ────────────────────────────────────────────────────────────

  // keep full old chat as “previous session”
  private previousMessages: ChatMessage[] = [
    {
      id: 1,
      from: 'ai',
      text: 'Welcome back, Suddhata. Your Moon in Leo enhances emotional confidence today. You may feel more visible and expressive in how you share your feelings.',
      time: '10:05',
      isFree: true,
    },
    {
      id: 2,
      from: 'ai',
      text: 'Past question detected: “Will my finances improve this year?” I will weave that into today’s guidance as well.',
      time: '10:06',
      isFree: true,
    },
    {
      id: 3,
      from: 'user',
      text: 'Is today a good day to start something new?',
      time: '10:07',
      isFree: true,
    },
    {
      id: 4,
      from: 'ai',
      text: 'Today carries a supportive cosmic tone for new beginnings. With the Sun in Scorpio in your 10th house, steps toward career and long-term goals are especially favored.',
      time: '10:08',
      isFree: true,
      pointsUsed: 20,
    },
  ];

  // current session messages stored in a signal
  private _messages = signal<ChatMessage[]>([]);
  messages = computed(() => this._messages());

  // ────────────────────────────────────────────────────────────
  // BIG LIBRARY OF AUTO-SUGGEST QUESTIONS (by topic)
  // ────────────────────────────────────────────────────────────

  suggestedQuestions: SuggestedQuestion[] = [
    // ───────── LOVE ─────────
    { text: 'What is the energy around my love life this month?',               isFree: true,  topic: 'love' },
    { text: 'Is this a good time for me to start a new relationship?',         isFree: false, points: 20, topic: 'love' },
    { text: 'How does my current partner truly feel about me?',                isFree: false, points: 20, topic: 'love' },
    { text: 'Are there any karmic lessons I need to learn in love right now?', isFree: false, points: 20, topic: 'love' },
    { text: 'When are my most favourable months for romance this year?',       isFree: true,  topic: 'love' },
    { text: 'What blocks are affecting my ability to attract a loving partner?',isFree:false, points:20, topic:'love' },
    { text: 'Is my current relationship aligned with my long-term destiny?',    isFree:false, points:20, topic:'love' },
    { text: 'How can I improve communication with my partner?',                isFree: true,  topic: 'love' },
    { text: 'What patterns from my past relationships should I heal?',         isFree:false, points:20, topic:'love' },
    { text: 'Is my ex likely to return, and would that be healthy for me?',    isFree:false, points:20, topic:'love' },
    { text: 'What kind of partner is most compatible with my chart?',          isFree:false, points:20, topic:'love' },
    { text: 'How can I open my heart to receive more love?',                   isFree: true,  topic: 'love' },

    // ───────── CAREER ─────────
    { text: 'How will my career progress this year?',                          isFree: true,  topic: 'career' },
    { text: 'Is this a good time to ask for a promotion or raise?',            isFree:false, points:20, topic:'career' },
    { text: 'What is my strongest career direction according to my chart?',    isFree:false, points:20, topic:'career' },
    { text: 'Should I stay in my current job or prepare for a change?',        isFree:false, points:20, topic:'career' },
    { text: 'Which months are best for making bold career moves?',             isFree: true,  topic: 'career' },
    { text: 'How do my planets support leadership and management roles?',      isFree:false, points:20, topic:'career' },
    { text: 'What cosmic advice do you have for handling stress at work?',     isFree: true,  topic: 'career' },
    { text: 'Is it a favourable time to start my own business or side hustle?',isFree:false, points:20, topic:'career' },
    { text: 'How can I improve my reputation and visibility at work?',         isFree:false, points:20, topic:'career' },
    { text: 'What kind of work environment suits my energy best?',             isFree: true,  topic: 'career' },
    { text: 'Are there any sudden changes coming in my professional life?',    isFree:false, points:20, topic:'career' },
    { text: 'What skills should I focus on developing this year?',             isFree: true,  topic: 'career' },

    // ───────── HEALTH ─────────
    { text: 'What is the overall energy around my health right now?',          isFree: true,  topic: 'health' },
    { text: 'Which habits should I change to support better health?',          isFree:false, points:20, topic:'health' },
    { text: 'Are there any stress patterns I need to watch this month?',       isFree:false, points:20, topic:'health' },
    { text: 'When are my most supportive days for starting a new health routine?', isFree:true, topic:'health' },
    { text: 'How can I balance my mind, body and emotions according to my chart?', isFree:false, points:20, topic:'health' },
    { text: 'What does my chart say about handling anxiety or overthinking?',  isFree:false, points:20, topic:'health' },
    { text: 'Which areas of my life drain my energy the most?',               isFree:false, points:20, topic:'health' },
    { text: 'What daily rituals would keep my energy stable?',                 isFree: true,  topic: 'health' },
    { text: 'Is this a good time to focus on healing and recovery?',           isFree:false, points:20, topic:'health' },
    { text: 'How do the current transits affect my sleep and rest?',           isFree:false, points:20, topic:'health' },
    { text: 'What can I do to boost my vitality this week?',                   isFree: true,  topic: 'health' },
    { text: 'Are there any emotional triggers affecting my physical health?',  isFree:false, points:20, topic:'health' },

    // ───────── MONEY ─────────
    { text: 'How is the energy around my finances this month?',                isFree: true,  topic: 'money' },
    { text: 'What steps can I take to improve my money flow this year?',       isFree:false, points:20, topic:'money' },
    { text: 'Is this a good time for major financial decisions or investments?',isFree:false, points:20, topic:'money' },
    { text: 'What money blocks or fears do I need to clear?',                  isFree:false, points:20, topic:'money' },
    { text: 'Which periods are best for saving and budgeting more strictly?',  isFree:true,  topic:'money' },
    { text: 'How do my planets influence my earning potential?',               isFree:false, points:20, topic:'money' },
    { text: 'Is there any sudden gain or loss energy around my chart now?',    isFree:false, points:20, topic:'money' },
    { text: 'What is the best way for me to build long-term wealth?',          isFree:false, points:20, topic:'money' },
    { text: 'How can I align my spending with my true values?',                isFree: true,  topic:'money' },
    { text: 'Does my chart favour business income, salary, or multiple streams?', isFree:false, points:20, topic:'money' },
    { text: 'What financial habits should I focus on changing first?',         isFree:false, points:20, topic:'money' },
    { text: 'Are there any supportive windows for clearing debt?',             isFree:true,  topic:'money' },

    // ───────── GENERAL / LIFE DIRECTION ─────────
    { text: 'What is the main theme of my life this month?',                   isFree: true,  topic: 'general' },
    { text: 'Which areas of my life are most highlighted by the planets now?', isFree:false, points:20, topic:'general' },
    { text: 'What karmic lessons am I working through at this time?',          isFree:false, points:20, topic:'general' },
    { text: 'How can I make the best use of today’s cosmic energy?',           isFree: true,  topic:'general' },
    { text: 'What should I focus on to feel more aligned and peaceful?',       isFree:false, points:20, topic:'general' },
    { text: 'Are there any important turning points coming soon in my chart?',  isFree:false, points:20, topic:'general' },
    { text: 'How can I balance my personal life and responsibilities better?',  isFree:true,  topic:'general' },
    { text: 'Which area—love, career, health or money—needs my attention most now?', isFree:false, points:20, topic:'general' },
  ];

  // ────────────────────────────────────────────────────────────
  // REALISTIC AUTO-SUGGESTION LOGIC (GOOGLE-LIKE)
  // ────────────────────────────────────────────────────────────
  //
  // Rules:
  // 1. If user is typing (>= 3 chars), we ignore chip and search by text only.
  // 2. If no text but chip selected, we show only that topic’s questions.
  // 3. If no text and no chip, we show nothing.
  //
  // NOTE: this is a normal method (NOT a signal/computed) so it reacts
  // to normal class properties like `inputText` and `selectedTopic`.

  filteredSuggestions(): SuggestedQuestion[] {
    const term = (this.inputText ?? '').trim().toLowerCase();
    const topic = this.selectedTopic;

    // 1) USER IS TYPING → text search only (chips ignored)
    if (term.length >= 3) {
      return this.suggestedQuestions.filter(q =>
        q.text.toLowerCase().includes(term)
      );
    }

    // 2) NO TEXT, BUT CHIP SELECTED → show that topic only
    if (!term && topic) {
      return this.suggestedQuestions.filter(q => q.topic === topic);
    }

    // 3) NO TEXT & NO CHIP → no suggestions
    return [];
  }

  // ────────────────────────────────────────────────────────────
  // LIFECYCLE / CTOR
  // ────────────────────────────────────────────────────────────

  constructor(private router: Router) {
    this.insertPlanetCardMessage();
    // this.pushWelcomePlanetMessage();
  }

  @ViewChild(IonContent) ionContent?: IonContent;

  private scrollToBottomSoon() {
    setTimeout(() => {
      this.ionContent?.scrollToBottom(300);
    }, 50);
  }

  private insertPlanetCardMessage(withIntro: boolean = true) {
    const msgs: ChatMessage[] = [];

    if (withIntro) {
      const intro: ChatMessage = {
        id: Date.now(),
        from: 'ai',                // shows AI orb + "Sohum Astro AI"
        text:
          `<p>Namaskar ${this.userName},</p>` +
          `<p>These are your planetary positions for today. ` +
          `The stars are already hinting at today’s mood, opportunities and timing.</p>` +
          `<p>If you wish, you can ask me anything about your day &mdash; ` +
          `work, love, travel or important decisions &mdash; and I’ll read these patterns for you.</p>`,
        time: '',
        isFree: true,
      };

      msgs.push(intro);
    }

    const card: ChatMessage = {
      id: Date.now() + 1,
      from: 'system',
      text: '',
      time: '',
      isFree: true,
      isPlanetCard: true,
    };

    msgs.push(card);

    this._messages.update((list) => [...list, ...msgs]);
    this.scrollToBottomSoon();
  }

  private historyAttached = false;

  private attachLastHistoryIfNeeded() {
    if (this.historyAttached || this.previousMessages.length === 0) {
      return;
    }

    const lastTwo = this.previousMessages.slice(-2); // last 2 only

    const info: ChatMessage = {
      id: Date.now(),
      from: 'system',
      text: 'Showing the last 2 messages from your previous session so you can continue the conversation.',
      time: '',
      isFree: true,
    };

    this._messages.update((list) => [...list, info, ...lastTwo]);
    this.historyAttached = true;
    this.scrollToBottomSoon();
  }

  // ─── Navigation ──────────────────────────────────────────────

  goBack() {
    this.router.navigateByUrl('/home');
  }

  private describePlanetHtml(p: PlanetChip): string {
    const el = this.getElementEmoji(p);
    const focus = p.focus
      ? `&bull; <span class="line-label">Focus</span>: ${p.focus}.<br>`
      : '';
    const mood = p.mood
      ? `&bull; <span class="line-label">Tone</span>: ${p.mood}.<br>`
      : '';

    let timing = '';
    if (p.bestWindow || p.cautionWindow) {
      const pieces: string[] = [];
      if (p.bestWindow) {
        pieces.push(`Best time: ${p.bestWindow}`);
      }
      if (p.cautionWindow) {
        pieces.push(`Go gentle around ${p.cautionWindow}`);
      }
      timing = `&bull; <span class="line-label">Timing</span>: ${pieces.join('. ')}.<br>`;
    }

    return (
      `<div class="planet-line">` +
        `${el} <b>${p.name}</b> in ` +
        `<span class="sign">${p.sign}</span>` +
        ` &mdash; <span class="house">${p.house}</span><br>` +
        focus +
        mood +
        timing +
      `</div>`
    );
  }

  private pushWelcomePlanetMessage() {
    const headerHtml =
      `<p>Namaskar ${this.userName},</p>` +
      `<p>💫 Here is how the sky is arranging itself around you today:</p>`;

    const planetLinesHtml = this.planetSnapshot
      .map((p) => this.describePlanetHtml(p))
      .join('');

    const tone = this.computeEmotionalTone();
    const { best, caution } = this.computeTimeWindowsSummary();

    const toneHtml =
      `<p class="tone-line">🌙 <span class="tone-label">Emotional tone today:</span> ${tone}.</p>`;

    const bestHtml = best
      ? `<p class="time-line">📅 <span class="time-label">Supportive windows:</span> ${best}.</p>`
      : '';

    const cautionHtml = caution
      ? `<p class="time-line">⚠️ <span class="time-label">Moments to slow down:</span> ${caution}.</p>`
      : '';

    const closingHtml =
      `<p class="ask-line">If you like, you can ask me anything about your day &mdash; decisions, timing, love, work or travel &mdash; and I’ll read these patterns for you.</p>`;

    const msg: ChatMessage = {
      id: Date.now(),
      from: 'ai',
      text: headerHtml +
            `<div class="planet-lines">${planetLinesHtml}</div>` +
            toneHtml +
            bestHtml +
            cautionHtml +
            closingHtml,
      time: this.getTimeLabel(),
      isFree: true,
    };

    this._messages.update((list) => [msg, ...list]);
  }

  // ─── Recent Question Re-Ask ─────────────────────────────────

  tapRecentQuestion(q: string) {
    // user explicitly wants to continue from old session
    this.attachLastHistoryIfNeeded();

    this.inputText = q;
    this.sendMessage(true); // will add new user + AI messages
  }

  // ─── Chat Send Handling ─────────────────────────────────────

  sendMessage(fromHistory = false) {
    const text = this.inputText.trim();
    if (!text) return;

    const nowTime = this.getTimeLabel();

    // User message
    const newUser: ChatMessage = {
      id: Date.now(),
      from: 'user',
      text,
      time: nowTime,
      isFree: this.freeQuestionsRemaining > 0,
    };

    this._messages.update((list) => [...list, newUser]);

    // Free vs points
    let pointsUsed: number | undefined;
    if (this.freeQuestionsRemaining > 0) {
      this.freeQuestionsRemaining--;
    } else {
      pointsUsed = this.premiumQuestionCost;
      this.points = Math.max(0, this.points - this.premiumQuestionCost);
    }

    // Placeholder AI message (will be replaced)
    const loadingId = Date.now() + 1;
    const loadingMsg: ChatMessage = {
      id: loadingId,
      from: 'ai',
      text: 'Consulting your planetary chart…',
      time: '',
      isLoading: true,
      isFree: pointsUsed === undefined,
      pointsUsed,
    };

    this._messages.update((list) => [...list, loadingMsg]);

    if (!fromHistory) {
      this.inputText = '';
      const wantsPlanets = /planet|planets|planetary|position|snapshot/i.test(text);
      if (wantsPlanets) {
        this.insertPlanetCardMessage(false);  // card only, no Namaskar again
      }
      this.showSuggestions = false;
    }

    // 🔥 Cosmic reaction & staged loading:
    // 1. Universe progress bar
    this.isLoadingUniverse = true;
    this.cosmicPulse = true;
    this.aiTyping = false;

    // 2. After short delay, hide bar, show typing dots
    setTimeout(() => {
      this.isLoadingUniverse = false;
      this.aiTyping = true;
    }, 900);

    // 3. After another delay, replace placeholder with full AI answer
    setTimeout(() => {
      this._messages.update((list) =>
        list.map((m) =>
          m.id === loadingId
            ? {
                ...m,
                isLoading: false,
                time: this.getTimeLabel(),
                text: this.buildMockAnswer(text),
              }
            : m
        )
      );

      this.aiTyping = false;
      this.cosmicPulse = false;

      if (this.autoReadAnswers) {
        this.startReadingLastAi();
      }
      this.scrollToBottomSoon();
    }, 1900);
  }

  private buildMockAnswer(question: string): string {
    return (
      `You asked: “${question}”.\n\n` +
      'I’m seeing a strong conversation between your Saturn (lessons) and Mercury (clarity). ' +
      'The universe is nudging you toward steady, practical action. Move in small, confident steps today, ' +
      'and trust the insights that keep repeating in your mind.'
    );
  }

  private getTimeLabel(): string {
    const now = new Date();
    const hh = now.getHours().toString().padStart(2, '0');
    const mm = now.getMinutes().toString().padStart(2, '0');
    return `${hh}:${mm}`;
  }

  // ─── Suggestions events (focus / blur / chip / typing) ──────

// ─── Suggestions events (focus / blur / chip / typing) ──────

onInputFocus() {
  const term = (this.inputText ?? '').trim();

  // If user taps into the box with empty text,
  // hide any chip-based suggestions. They will re-appear
  // only when user actually types (>= 3 chars).
  if (!term) {
    this.showSuggestions = false;
    return;
  }

  this.updateSuggestionsVisibility();
}

onInputBlur() {
  const term = (this.inputText ?? '').trim();

  // Whenever input is empty and user clicks outside,
  // dismiss the suggestion panel even if a chip is selected.
  if (!term) {
    this.showSuggestions = false;
  }
}


  onInputChanged() {
    this.updateSuggestionsVisibility();
  }

  selectTopicChip(topicId: 'love' | 'career' | 'health' | 'money') {
    // tap again to deselect
    this.selectedTopic = this.selectedTopic === topicId ? null : topicId;

    // When chip changes, refresh visibility (uses filteredSuggestions())
    this.updateSuggestionsVisibility();
  }

  selectSuggestion(s: SuggestedQuestion) {
    // put the suggestion text in the input, let user send manually
    this.inputText = s.text;
    this.showSuggestions = false; // hide panel after selection
  }

  private updateSuggestionsVisibility() {
    const termRaw = this.inputText ?? '';
    const term = termRaw.trim();

    const hasTerm = term.length >= 3;  // show only after 3 chars typed
    const hasChip = !!this.selectedTopic;

    const list = this.filteredSuggestions();
    const hasResults = list.length > 0;

    // Show when:
    //  - user has typed at least 3 chars with matches OR
    //  - no text but a topic chip is selected with matches
    this.showSuggestions = (hasTerm || hasChip) && hasResults;
  }

  // ─── Voice / Mic UI ─────────────────────────────────────────

  toggleMic() {
    this.micActive = !this.micActive;
    // hook to real voice API later
  }

  // ─── TTS UI ─────────────────────────────────────────────────

  playTts(msg: ChatMessage) {
    if (msg.isLoading || msg.isError) return;

    this._messages.update((list) =>
      list.map((m) =>
        m.id === msg.id
          ? { ...m, isReadingAloud: !m.isReadingAloud }
          : m
      )
    );
    this.scrollToBottomSoon();
  }

  private startReadingLastAi() {
    const lastAi = [...this._messages()]
      .reverse()
      .find((m) => m.from === 'ai' && !m.isLoading);
    if (!lastAi) return;
    this.playTts(lastAi);
  }

  // ─── Error / Retry UI (dummy) ───────────────────────────────

  retryMessage(msg: ChatMessage) {
    this._messages.update((list) =>
      list.map((m) =>
        m.id === msg.id
          ? {
              ...m,
              isError: false,
              isLoading: true,
              text: 'Re-opening your chart…',
            }
          : m
      )
    );

    this.isLoadingUniverse = true;
    this.cosmicPulse = true;

    setTimeout(() => {
      this.isLoadingUniverse = false;
      this.cosmicPulse = false;

      this._messages.update((list) =>
        list.map((m) =>
          m.id === msg.id
            ? {
                ...m,
                isLoading: false,
                text: this.buildMockAnswer('Retrying your question…'),
                time: this.getTimeLabel(),
              }
            : m
        )
      );
    }, 1400);
  }
}
