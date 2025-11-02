import {
  Component,
  Input,
  Output,
  EventEmitter,
  signal,
  computed,
  effect,
  ViewChild,
  ElementRef,
  OnInit,
  inject,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';

import { SubscriptionService } from 'src/app/services/subscription';
import { AuthSessionService } from 'src/app/services/auth-session.service';

/** message type for thread */
interface ChatMsg {
  role: 'user' | 'oracle' | 'notice';
  text: string;
}

/** suggestion row */
interface Suggestion {
  icon: string;
  label: string;
  desc: string;
  value: string;
}

/** chip row */
interface Chip {
  icon: string;
  label: string;
  value: string;
}

/** minimal cached profile */
type CachedProfile = {
  first_name?: string;
  last_name?: string;
  name?: string;
  email?: string;
  date_of_birth?: string;
  time_of_birth?: string | null;
  city?: string;
  tz?: string;
  lat?: number;
  lon?: number;
};

@Component({
  selector: 'app-chat-widget',
  standalone: true,
  imports: [CommonModule, IonicModule],
  templateUrl: './chat-widget.component.html',
  styleUrls: ['./chat-widget.component.scss'],
})
export class ChatWidgetComponent implements OnInit {
  /* ===========================
     INPUTS / OUTPUT
     =========================== */

  /**
   * Where is this widget used?
   * paid: 'palm', 'tarot', 'compat'
   * free: 'home', 'settings', 'planner', 'subscription', etc.
   */
  @Input() contextId: string = 'home';

  /** optional rich HTML hint */
  @Input() contextHtml: string = '';

  /** fallback text hint */
  @Input() contextHint: string = '';

  /** page facts like hand/signal/etc. */
  @Input() liveFacts: any = null;

  /** parent can listen for final oracle text */
  @Output() insight = new EventEmitter<string>();

  /** auto-open chat panel on load? */
  @Input() startOpen = false;

  /* ===========================
     SERVICES
     =========================== */

  private subs = inject(SubscriptionService);
  private sessionSvc = inject(AuthSessionService);

  /* ===========================
     VIEW REF
     =========================== */

  @ViewChild('threadBox') threadBox?: ElementRef<HTMLDivElement>;

  /* ===========================
     CREDIT / COIN LOGIC
     =========================== */

  /** paid screens require credits per ask */
  private paidCtx = new Set(['palm', 'tarot', 'compat']);

  /** live balance shown in the coin badge */
  balance = signal<number>(0);

  /** credits per message if paid */
  currentCostPerMsg = () => (this.isPaidContext() ? 2 : 0);

  isPaidContext() {
    return this.paidCtx.has(this.contextId);
  }

  /* ===========================
     CHAT UI STATE
     =========================== */

  chatOpen = signal<boolean>(false);

  recording = signal<boolean>(false);

  draft = signal<string>('');

  /** conversation bubbles */
  thread = signal<ChatMsg[]>([
    {
      role: 'oracle',
      text:
        'I’m your Sohum Oracle for this screen. Ask clearly — I’ll answer based on what this page is about.',
    },
  ]);

  /** overlay loader (cosmic spinner) */
  loading = signal<boolean>(false);

  /** oracle typing animation state */
  typing = signal<boolean>(false);

  /** oracle typing text buffer */
  typingText = signal<string>('');

  /**
   * controls suggestion dropdown visibility.
   * IMPORTANT CHANGE:
   *  - starts false
   *  - we only set true when the user actually types text.
   */
  suggestionsOpen = signal<boolean>(false);

  /** char limit */
  maxChars = 120;

  /* ===========================
     SUGGESTIONS & CHIPS
     =========================== */

  allSuggestions: Record<string, Suggestion[]> = {
    palm: [
      {
        icon: '💖',
        label: 'Heart Line • Love',
        desc: 'What does my heart line say about love + future?',
        value: 'What does my heart line say about love and emotional future?',
      },
      {
        icon: '🧠',
        label: 'Mind & Focus',
        desc: 'Headline = thinking style & decisions.',
        value: 'What does my headline say about how I think and decide?',
      },
      {
        icon: '🔥',
        label: 'Life Energy',
        desc: 'Lifeline, health, vitality, recovery.',
        value: 'What does my lifeline reveal about my health and vitality?',
      },
      {
        icon: '💼',
        label: 'Career / Fate',
        desc: 'Fate line = purpose & direction.',
        value: 'What does my fate line say about my career path?',
      },
    ],
    tarot: [
      {
        icon: '🃏',
        label: 'Card Meaning',
        desc: 'What does this tarot spread say about my next 30 days?',
        value: 'What does this tarot spread say about my next 30 days?',
      },
      {
        icon: '🔮',
        label: 'Love outcome',
        desc: 'Does this reading show a love change soon?',
        value: 'Does this reading show a love change soon?',
      },
    ],
    compat: [
      {
        icon: '💞',
        label: 'Relationship Potential',
        desc: 'Are we long-term compatible?',
        value: 'Are we long-term compatible and what should we watch out for?',
      },
      {
        icon: '🔥',
        label: 'Emotional Match',
        desc: 'How do our emotions sync?',
        value: 'How do our emotions sync and where do we clash?',
      },
    ],
    subscription: [
      {
        icon: '💎',
        label: 'My Plan',
        desc: 'What does my current plan include?',
        value: 'What does my current plan include and how many credits I have?',
      },
      {
        icon: '⚡',
        label: 'Upgrade Benefit',
        desc: 'Why upgrade to premium?',
        value: 'What extra do I get if I upgrade to premium?',
      },
    ],
    planner: [
      {
        icon: '🗓',
        label: 'Best Timing',
        desc: 'When is a good moment to act?',
        value: 'When is a good time to take action this week?',
      },
      {
        icon: '🌙',
        label: 'Energy Flow',
        desc: 'How will my mood/energy flow next days?',
        value: 'How will my energy/mood flow over the next few days?',
      },
    ],
    settings: [
      {
        icon: '🔐',
        label: 'Security & Login',
        desc: 'Keep my account safe?',
        value: 'How do I keep my account secure and sign out on all devices?',
      },
      {
        icon: '🎨',
        label: 'Theme / Mode',
        desc: 'Dark mode / language?',
        value: 'How do I switch dark mode or change language?',
      },
      {
        icon: '📧',
        label: 'Support',
        desc: 'Still need help?',
        value: 'I still need help. Who can I contact?',
      },
    ],
    home: [
      {
        icon: '✨',
        label: 'Daily Vibe',
        desc: 'Focus for today.',
        value: 'What should I focus on today?',
      },
      {
        icon: '🌟',
        label: 'Luck & Flow',
        desc: 'Where is my best luck?',
        value: 'Where is my best luck right now?',
      },
    ],
  };

  chipSets: Record<string, Chip[]> = {
    palm: [
      { icon: '💖', label: 'Love',   value: 'What does my heart line say about love and emotional future?' },
      { icon: '🧠', label: 'Mind',   value: 'What does my headline say about how I think and decide?' },
      { icon: '💚', label: 'Health', value: 'What does my lifeline reveal about my health and vitality?' },
      { icon: '💼', label: 'Career', value: 'What does my fate line say about my career path?' },
    ],
    tarot: [
      { icon: '🔮', label: 'Love',    value: 'Does this tarot spread show a big love change soon?' },
      { icon: '🃏', label: 'Future',  value: 'What does this tarot spread say about my next 30 days?' },
      { icon: '💼', label: 'Career',  value: 'What career shift is this reading hinting at?' },
      { icon: '⚠️', label: 'Warning', value: 'Is there any danger or red flag I should know?' },
    ],
    compat: [
      { icon: '💞', label: 'Love',     value: 'Are we long-term compatible and how can we improve?' },
      { icon: '🧠', label: 'Mind',     value: 'How do our minds / communication styles match?' },
      { icon: '💚', label: 'Emotions', value: 'Where do our emotions clash the most?' },
      { icon: '🔥', label: 'Passion',  value: 'How strong is the physical/romantic chemistry?' },
    ],
    subscription: [
      { icon: '💎', label: 'Plan',    value: 'What does my current plan include and how many credits I have?' },
      { icon: '⚡', label: 'Upgrade', value: 'What extra do I get if I upgrade to premium?' },
      { icon: '💰', label: 'Cost',    value: 'How much does premium cost per month in credits?' },
      { icon: '📅', label: 'Billing', value: 'When will I be charged next?' },
    ],
    planner: [
      { icon: '🗓', label: 'Timing',  value: 'When is a good time to take action this week?' },
      { icon: '🌙', label: 'Energy',  value: 'How will my energy flow over the next few days?' },
      { icon: '💬', label: 'Talk',    value: 'When is best time to have a serious talk?' },
      { icon: '🚀', label: 'Start',   value: 'When should I start something new?' },
    ],
    settings: [
      { icon: '🔐', label: 'Security', value: 'How do I keep my account secure and sign out everywhere?' },
      { icon: '🎨', label: 'Theme',    value: 'How do I switch dark mode or change language?' },
      { icon: '📧', label: 'Support',  value: 'I still need help. Who can I contact?' },
      { icon: '⚠️', label: 'Privacy',  value: 'How is my data protected?' },
    ],
    home: [
      { icon: '✨', label: 'Focus',   value: 'What should I focus on today?' },
      { icon: '🌟', label: 'Luck',    value: 'Where is my best luck right now?' },
      { icon: '💚', label: 'Health',  value: 'How can I support my energy today?' },
      { icon: '💼', label: 'Career',  value: 'Where should I push forward in work today?' },
    ],
  };

  /* suggestions filtered by input text (live) */
  filteredSuggestions = computed(() => {
    const pool = this.allSuggestions[this.contextId] || [];
    const q = this.draft().toLowerCase().trim();
    if (!q) return pool;
    return pool.filter(
      s =>
        s.label.toLowerCase().includes(q) ||
        s.desc.toLowerCase().includes(q) ||
        s.value.toLowerCase().includes(q)
    );
  });

  /** fallback hint text when no rich contextHtml */
  defaultHint = computed(() => {
    switch (this.contextId) {
      case 'palm':
        return 'Ask about lifeline, headline, heart line, fate line, love or career from THIS palm scan.';
      case 'tarot':
        return 'Ask about your tarot draw. I’ll respond only using this reading.';
      case 'compat':
        return 'Ask about your match, communication style, emotional sync.';
      case 'subscription':
        return 'Ask about your plan, credits, billing, upgrade.';
      case 'planner':
        return 'Ask about timing, flow of energy, best window to act.';
      case 'settings':
        return 'Ask about dark mode, security, logout, or account.';
      default:
        return 'Ask anything about this screen.';
    }
  });

  constructor() {
    // auto-scroll whenever thread or typing buffer changes
    effect(() => {
      this.thread();
      this.queueScrollBottom();
    });
    effect(() => {
      this.typing();
      this.typingText();
      this.queueScrollBottom();
    });
  }

  async ngOnInit() {
    if (this.startOpen === true) {
      this.chatOpen.set(true);
      // IMPORTANT CHANGE: don't auto-open suggestions on load
      this.suggestionsOpen.set(false);
    }

    // If this is a paid context and the user is logged in,
    // pull their current credit balance immediately.
    if (this.isPaidContext() && this.hasAnyProfile()) {
      try {
        await this.subs.ensureFresh();
      } catch {}
      try {
        const bal = await this.subs.getPointsBalance();
        this.balance.set(bal || 0);
      } catch {
        this.balance.set(0);
      }
    }
  }

  /* ===========================
     DOM / SCROLL HELPERS
     =========================== */

  private queueScrollBottom() {
    setTimeout(() => this.scrollBottom(), 30);
  }

  private scrollBottom() {
    const el = this.threadBox?.nativeElement;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }

  /* ===========================
     SIMPLE UI HELPERS
     =========================== */

  draftVal() {
    return this.draft();
  }

  isRecording() {
    return this.recording();
  }

  hasText() {
    return this.draft().trim().length > 0;
  }

  /**
   * IMPORTANT CHANGE:
   * Only show dropdown if:
   *  - user has started typing (draft length > 0),
   *  - AND suggestionsOpen() is true,
   *  - AND we actually have suggestions.
   */
  showDynamicSuggestions() {
    return (
      this.hasText() &&
      this.suggestionsOpen() &&
      this.filteredSuggestions().length > 0
    );
  }

  showChips() {
    return true;
  }

  chipsForContext(): Chip[] {
    return this.chipSets[this.contextId] || this.chipSets['home'] || [];
  }

  placeholderText() {
    switch (this.contextId) {
      case 'palm':
        return 'Ask about lifeline, head line, love, career…';
      case 'tarot':
        return 'Ask about this tarot spread…';
      case 'compat':
        return 'Ask about your connection…';
      case 'settings':
        return 'Ask about security, dark mode…';
      default:
        return 'Ask about love, career, health…';
    }
  }

  /* ===========================
     OPEN/CLOSE / INPUT
     =========================== */

  openChat() {
    this.chatOpen.set(true);
    // IMPORTANT CHANGE: do NOT pop suggestions on open
    this.suggestionsOpen.set(false);
    this.queueScrollBottom();
  }

  closeChat() {
    this.chatOpen.set(false);
    this.suggestionsOpen.set(false);
  }

  toggleVoice() {
    this.recording.set(!this.recording());
    if (this.recording()) {
      this.draft.set('Listening...');
    } else if (this.draft() === 'Listening...') {
      this.draft.set('');
    }
  }

  /**
   * IMPORTANT CHANGE:
   * - we only open suggestions panel if there's actual text.
   */
  handleInputChange(ev: Event) {
    const val = (ev.target as HTMLTextAreaElement).value || '';
    const clipped = val.slice(0, this.maxChars);
    this.draft.set(clipped);

    if (clipped.trim().length > 0) {
      this.suggestionsOpen.set(true);
    } else {
      this.suggestionsOpen.set(false);
    }
  }

  pickSuggestion(s: Suggestion) {
    this.draft.set(s.value);
    // hide after pick
    this.suggestionsOpen.set(false);
    this.queueScrollBottom();
  }

  pickChip(c: Chip) {
    this.draft.set(c.value);
    // IMPORTANT CHANGE:
    // We DO NOT auto-open suggestions just from chip tap.
    this.suggestionsOpen.set(false);
    this.queueScrollBottom();
  }

  /* ===========================
     SEND MESSAGE FLOW
     =========================== */

  async sendMessage() {
    const text = this.draft().trim();
    if (!text || this.loading() || this.typing()) return;

    const cost = this.currentCostPerMsg();

    // Guard for paid contexts: credits + login
    try {
      await this.guardOrExplain(cost, text);
    } catch {
      // guardOrExplain will push notice bubble if blocked
      return;
    }

    // push user bubble
    this.thread.update(list => [
      ...list,
      { role: 'user', text },
    ]);

    // reset input + hide suggestions
    this.draft.set('');
    this.suggestionsOpen.set(false);

    // show loader first
    this.loading.set(true);
    this.typing.set(false);
    this.typingText.set('');

    const reply = this.fakeAIAnswer(text);

    // pretend API call delay
    setTimeout(() => {
      // loader off, start "typing…" animation
      this.loading.set(false);
      this.beginTyping(reply, text);
    }, 1000);
  }

  /** oracle typing animation, then finalize + debit */
  private beginTyping(fullText: string, questionText: string) {
    this.typing.set(true);
    this.typingText.set('');

    let i = 0;
    const interval = setInterval(() => {
      const current = this.typingText();
      this.typingText.set(current + fullText.charAt(i));
      i++;

      this.queueScrollBottom();

      if (i >= fullText.length) {
        clearInterval(interval);

        // finalize oracle bubble
        this.thread.update(list => [
          ...list,
          { role: 'oracle', text: fullText },
        ]);

        this.typing.set(false);
        this.typingText.set('');
        this.insight.emit(fullText);

        // after success: spend coins if needed
        this.debitAfterSuccess(questionText).catch(err => {
          console.warn('[credits] spend failed:', err);
        });

        this.queueScrollBottom();
      }
    }, 25);
  }

  /* ===========================
     LOGIN / CREDIT GUARD
     =========================== */

  /** Add a notice bubble in the chat */
  private pushNotice(msg: string) {
    this.thread.update(list => [
      ...list,
      { role: 'notice', text: msg },
    ]);
    this.queueScrollBottom();
  }

  /** is user logged in at all? (session profile exists) */
  private hasAnyProfile(): boolean {
    const raw: any = this.sessionSvc.profile?.() || null;
    return !!raw;
  }

  /**
   * We still normalize profile in case you need it later,
   * but we do NOT block just because DOB or name is missing.
   * We only care: does a profile exist at all = logged in.
   */
  private getLooseProfileFromSession(): CachedProfile | null {
    const raw: any = this.sessionSvc.profile?.() || null;
    if (!raw) return null;

    const normalized: CachedProfile = {
      first_name: raw.first_name || raw.firstName || raw.user?.first_name,
      last_name:  raw.last_name  || raw.lastName  || raw.user?.last_name,
      name:       raw.name,
      email:      raw.email || raw.user?.email,
      date_of_birth:
        (raw.date_of_birth || raw.dob || raw.birth?.dob || raw.birth?.date || '').trim() || undefined,
      time_of_birth:
        raw.time_of_birth ?? raw.tob ?? raw.birth?.time ?? null,
      city:        raw.city || raw.birthplace || raw.location,
      tz:          raw.tz || raw.timezone,
      lat:         raw.lat ?? raw.latitude,
      lon:         raw.lon ?? raw.longitude,
    };

    return normalized;
  }

  /**
   * Guard before sending a paid question.
   * - If free context → skip.
   * - If paid:
   *    1. Require profile to exist (user logged in).
   *    2. Check points balance.
   *    3. If not enough credits → ask to top up.
   */
  private async guardOrExplain(cost: number, userQuestion: string): Promise<void> {
    if (!this.isPaidContext() || cost <= 0) return;

    // 1. login check
    if (!this.hasAnyProfile()) {
      this.pushNotice(
        'To use this paid reading, please log in and add your birth details first.'
      );
      throw new Error('LOGIN_REQUIRED');
    }

    // we have some profile, grab it if you need for backend
    this.getLooseProfileFromSession(); // (not forced, but ready for future)

    // 2. balance check
    let bal = this.balance();
    if (!bal || bal < 0) {
      try {
        await this.subs.ensureFresh();
      } catch {}
      try {
        bal = await this.subs.getPointsBalance();
      } catch {
        // ignore network fail, fallback 0
      }
      this.balance.set(bal || 0);
    }

    if (bal < cost) {
      this.pushNotice(
        `You have ${bal || 0} credits, but this reading costs ${cost} credits. Please top up to continue.`
      );
      throw new Error('INSUFFICIENT_POINTS');
    }

    // otherwise OK, no deduction yet
    console.debug('[guard OK]', { bal, cost, q: userQuestion });
  }

  /**
   * After oracle replied:
   * - deduct credits locally,
   * - notify backend (spendPointsServer) so history / debit table is updated.
   */
  private async debitAfterSuccess(questionText: string): Promise<void> {
    if (!this.isPaidContext()) return;

    const cost = this.currentCostPerMsg();
    if (cost <= 0) return;

    // optimistic local deduction
    this.balance.update(b => Math.max(0, b - cost));

    // unique id for audit trail
    const requestId =
      (globalThis as any)?.crypto?.randomUUID?.() ??
      `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    try {
      await this.subs.spendPointsServer(cost, 'ai_message', undefined, {
        location: this.contextId,
        question: (questionText || '').slice(0, 500),
        clientTs: new Date().toISOString(),
        requestId,
      });
      // backend now has debit history
    } catch (err) {
      console.warn('[points] backend spend failed:', err);
      // optional rollback if you want:
      // this.balance.update(b => b + cost);
    }
  }

  /* ===========================
     FAKE AI ANSWERS (demo text)
     =========================== */

  private fakeAIAnswer(q: string): string {
    const ctx = this.contextId;

    if (ctx === 'settings') {
      if (/dark|theme|mode/i.test(q)) {
        return 'To switch dark mode or theme, go to Settings → Appearance. You can toggle Dark Mode, language, and accent colors.';
      }
      if (/logout|sign ?out|secure|security|account/i.test(q)) {
        return 'To keep your account secure: use a strong PIN, don’t share your device, and sign out from Settings → Account → Sign Out on all devices.';
      }
      return 'For detailed account or billing questions, please email support at sohum.';
    }

    if (ctx === 'subscription') {
      if (/plan|upgrade|premium|credit/i.test(q)) {
        return 'Your current plan unlocks daily insights and AI chat. Premium adds unlimited palm scans, deeper tarot breakdowns, and higher priority responses.';
      }
      return 'Billing / payment questions may require human help. Please email support at sohum.';
    }

    if (ctx === 'palm') {
      if (/heart|love/i.test(q)) {
        return 'Your heart line shows loyalty and emotional depth. You form intense bonds and expect honesty.';
      }
      if (/head|mind|focus|decision/i.test(q)) {
        return 'Your headline suggests sharp logic plus intuitive creativity. You solve problems by mixing gut and analysis.';
      }
      if (/life|lifeline|energy|health/i.test(q)) {
        return 'Your lifeline curve suggests resilience and steady recovery. You recharge best with intentional rest, not just crash recovery.';
      }
      if (/fate|career|future/i.test(q)) {
        return 'Your fate line implies structured ambition. You thrive when your work has meaning, not just pressure.';
      }
      return 'Ask about lifeline, headline, heart line, fate line, love or career. I only read what’s in THIS palm scan.';
    }

    if (ctx === 'tarot') {
      return 'This tarot spread points to transition and self-honesty. You’re being pushed to stop repeating patterns that quietly drain you.';
    }

    if (ctx === 'compat') {
      return 'Your compatibility shows strong attraction but different stress styles. Stay open when one of you shuts down or overreacts.';
    }

    if (ctx === 'planner') {
      return 'Your next 3–5 days show rising clarity. Midweek is best for serious conversations or key decisions.';
    }

    // default / home
    if (/today|focus|luck|lucky|vibe/i.test(q)) {
      return 'Your energy today is about choosing honesty over obligation. Say no if it quietly drains you.';
    }

    return 'I don’t fully have that info here. Please email support at sohum for deeper help.';
  }

  /* ===========================
     TRACK BY
     =========================== */
  trackMsg(i: number, _msg: ChatMsg) {
    return i;
  }
}
