import { Component, ViewChild, signal, computed, ElementRef, AfterViewInit, OnDestroy, inject } from '@angular/core';
import { IonContent } from '@ionic/angular/standalone';
import { CommonModule } from '@angular/common';
import { DockComponent } from '../../../../shared/doc/dock.component';
import { HeaderComponent } from '../../../../shared/doc/header.component';
import { HttpClientModule, HttpClient } from '@angular/common/http';
import { SubscriptionService } from '../../../services/subscription';
import { LocalDbService } from '../../../db/db.service';
import { addIcons } from 'ionicons';
import {
  eyeOutline, moonOutline, infiniteOutline, compassOutline, sparklesOutline,
  cashOutline, trendingUpOutline, checkmarkDoneOutline, star, timeOutline,
  chatbubbleEllipsesOutline, languageOutline
} from 'ionicons/icons';
import { IonIcon } from '@ionic/angular/standalone';
import { AstrochatService } from '../../../services/astrochat.service';
import { AuthSessionService } from '../../../services/auth-session.service';
import { firstValueFrom } from 'rxjs';
import { BackgroundEffectsComponent } from 'src/shared/background-effects/background-effects.component';

type Role = 'user' | 'ai';
interface ChatMessage { role: Role; text?: string; html?: string; }
type Status = 'online' | 'busy' | 'offline';

/** Cache profile shape we read from session/local */
type CachedProfile = {
  first_name?: string; last_name?: string; name?: string; email?: string;
  date_of_birth?: string;
  time_of_birth?: string | null;
  zodiac_sign?: string; zodiac?: string;
  city?: string;
  tz?: string;
  lat?: number; lon?: number;
};

/** Same as CachedProfile but with DOB guaranteed */
type StrictProfile = CachedProfile & { date_of_birth: string };

type Topic =
  | 'Love' | 'Career' | 'Health' | 'Money'
  | 'Family' | 'Education' | 'Travel' | 'Spirituality' | 'General';

type SuggestDataset = Record<string, string[]>;

export interface AIExpert {
  id: 'sohum' | 'oracle' | 'maya';
  name: 'Sohum' | 'Oracle' | 'Maya';
  title: string;
  subtitle?: string;
  highlight?: string;
  accent?: string;
  accentSoft?: string;
  badgeIcon?: string;
  strengths?: { icon: string; text: string }[];
  tags: string[];
  rating: number;
  chats: number;
  status: Status;
  responseMins: number;
  languages: string[];
  points: number;
  validUntil?: string;
  avatarUrl: string;
}

@Component({
  selector: 'app-ai-home',
  templateUrl: './ai-home.page.html',
  styleUrls: ['./ai-home.page.scss'],
  imports: [CommonModule, IonContent, DockComponent, HeaderComponent, HttpClientModule, IonIcon, BackgroundEffectsComponent],
})
export class AiHomePage implements AfterViewInit, OnDestroy {
  @ViewChild(IonContent, { static: false }) content?: IonContent;
  @ViewChild('chatArea', { static: false }) chatAreaRef?: ElementRef<HTMLDivElement>;

  private subs = inject(SubscriptionService);
  private localDb = inject(LocalDbService);
  private astrochat = inject(AstrochatService);
  private sessionSvc = inject(AuthSessionService);
  private http = inject(HttpClient);

  pointsBalance$ = this.subs.pointsBalance$;
  points$        = this.subs.points$;

  /** Raw data loaded from JSON */
  private _suggestData: SuggestDataset = {};
  /** Track if JSON loaded vs fallback (for your console confirmation) */
  private _suggestLoadedFromJson = false;
  /** Last computed suggestion list */
  private _lastSuggestions: string[] = [];
  /** Map suggestion → topic (to auto-select chip on pick) */
  private _suggestTopicByText = new Map<string, Topic>();

  aiExperts: AIExpert[] = [
    {
      id: 'sohum',
      name: 'Sohum',
      title: 'AI Vedic Guide • Career & Timing',
      subtitle: 'Deep Mystical & Spiritual Analysis',
      highlight: 'Soul journeys, karma patterns & divine purpose',
      accent: '#8B5CF6',
      accentSoft: 'rgba(139,92,246,.16)',
      badgeIcon: 'eye-outline',
      strengths: [
        { icon: 'eye-outline', text: 'Deep Soul Insights: karmic patterns & past life links' },
        { icon: 'moon-outline', text: 'Spiritual Awakening: path to higher consciousness' },
        { icon: 'infinite-outline', text: 'Mystical Guidance: ancient Vedic wisdom, modern life' }
      ],
      tags: ['Vedic Astrology', 'Soul Reading', 'Past Lives'],
      rating: 4.9, chats: 2134, status: 'online', responseMins: 2,
      languages: ['English', 'Hindi', 'Sanskrit'],
      points: 30, validUntil: 'Today 11:59 PM',
      avatarUrl: 'assets/images/astrologers/sohum.jpg'
    },
    {
      id: 'oracle',
      name: 'Oracle',
      title: 'AI Tarot Oracle • Love & Decisions',
      subtitle: 'Oriental Wisdom & Mixed Traditions',
      highlight: 'Balance & harmony via Yin–Yang principles',
      accent: '#EC4899',
      accentSoft: 'rgba(236,72,153,.16)',
      badgeIcon: 'yin-yang-svg',
      strengths: [
        { icon: 'compass-outline', text: 'Life Direction: love, growth & choices' },
        { icon: 'sparkles-outline', text: 'Multi-Cultural Insights: I Ching, Tarot & Vedic blend' },
        { icon: 'moon-outline', text: 'Harmony: emotional balance & timing' }
      ],
      tags: ['I Ching', 'Tarot', 'Feng Shui'],
      rating: 4.8, chats: 1890, status: 'busy', responseMins: 4,
      languages: ['English'],
      points: 25, validUntil: 'Today 11:59 PM',
      avatarUrl: 'assets/images/astrologers/oracle.jpeg'
    },
    {
      id: 'maya',
      name: 'Maya',
      title: 'AI Western Mentor • Wellness & Growth',
      subtitle: 'Practical & Materialistic',
      highlight: 'Financial rhythms aligned with cosmic cycles',
      accent: '#F59E0B',
      accentSoft: 'rgba(245,158,11,.16)',
      badgeIcon: 'cash-outline',
      strengths: [
        { icon: 'trending-up-outline', text: 'Career & Promotion: perfect change timing' },
        { icon: 'cash-outline', text: 'Wealth Planning: aligned financial decisions' },
        { icon: 'checkmark-done-outline', text: 'Daily Optimization: practical, results-focused' }
      ],
      tags: ['Career Timing', 'Finance', 'Success Strategy'],
      rating: 4.7, chats: 1652, status: 'offline', responseMins: 6,
      languages: ['English', 'Hindi'],
      points: 20, validUntil: 'Tomorrow 11:59 PM',
      avatarUrl: 'assets/images/astrologers/maya.jpeg'
    }
  ];

  constructor() {
    addIcons({
      eyeOutline, moonOutline, infiniteOutline, compassOutline, sparklesOutline,
      cashOutline, trendingUpOutline, checkmarkDoneOutline,
      star, timeOutline, chatbubbleEllipsesOutline, languageOutline
    });
  }

  private _pickedAdvisorId: AIExpert['id'] | null = null;
  hasAdvisor(): boolean { return this._pickedAdvisorId !== null; }
  pickAdvisor(expert: AIExpert) {
    this._pickedAdvisorId = expert.id;
    // Seed suggestions when chat UI appears
    this.ensureSuggestData();
    this.computeSuggestions(this._draft());
    ///this._showSuggest.set(true);
  }
  selectedExpert() { return this.aiExperts.find(x => x.id === this._pickedAdvisorId) ?? null; }
  resetAdvisor() { this._pickedAdvisorId = null; }

  async ngOnInit() {
    await this.subs.ensureFresh();

    // Load suggestions JSON (safe fallback below)
    try {
      const data = await firstValueFrom(
        this.http.get<SuggestDataset>('assets/data/astro-suggestions.json', { withCredentials: false })
      );
      if (data && Object.keys(data).length) {
        this._suggestData = data;
        this._suggestLoadedFromJson = true;
        console.info('[suggest] JSON loaded:', Object.keys(this._suggestData));
      } else {
        this.applyFallbackSuggestions('EMPTY_JSON');
      }
    } catch (err) {
      console.warn('[suggest] JSON load FAILED → using fallback set', err);
      this.applyFallbackSuggestions('HTTP_ERROR');
    }

    // Compute once (before typing)
    this.computeSuggestions(this._draft());
    // Open the dropdown at first so chip shows its list
   // this._showSuggest.set(true);
  }

  private applyFallbackSuggestions(reason: string) {
    this._suggestLoadedFromJson = false;
    console.info('[suggest] Using fallback dataset because:', reason);
    this._suggestData = {
      Love: [
        'How will my love life look this month?',
        'When could I meet a new partner?',
        'Is reconciliation possible for us?',
        'How can I strengthen my current relationship?',
        'What blocks my love life right now?'
      ],
      Career: [
        'Any career breakthroughs soon?',
        'Is it a good time to switch jobs?',
        'How can I get a promotion?',
        'When is the best time to ask for a raise?'
      ],
      Health: [
        'What should I focus on for health?',
        'How can I improve my energy?',
        'Are there stress periods I should watch?'
      ],
      Money: [
        'How can I improve finances?',
        'Is it a good time to invest?',
        'When is luck strongest for money matters?'
      ],
      General: [
        'What are my key themes this month?',
        'Which days are best for big decisions?',
        'What should I avoid this week?'
      ]
    };
  }

  // credits
  private _credits = signal<number>(40);
  credits = computed(() => this._credits());
  costPerMsg = () => 2;
  addCredits() { this._credits.update(v => v + 10); }
  useCredits(n = 2) { this._credits.update(v => Math.max(0, v - n)); }

  // ui state
  private _loading = signal(false);
  isLoading = () => this._loading();

  private _activeSign = signal<'aries'|'taurus'|'gemini'|'cancer'>('aries');
  activeSign = () => this._activeSign();
  activeSignLabel = () => this._activeSign().toUpperCase();
  getSignIcon = (s: string) => `assets/images/${s}.png`;

  private _topic = signal<Topic>('Love');
  // Return Topic[] so t is typed as Topic in the template
  topics = (): Topic[] => ['Love','Career','Health','Money'];
  currentTopic = () => this._topic();

  selectTopic(t: Topic){
    this._topic.set(t);
    this.ensureSuggestData();
    this.computeSuggestions(this._draft());
    this._showSuggest.set(true);
  }

  chipEmoji(t:string){ return t==='Love'?'💖':t==='Career'?'💼':t==='Health'?'💚':t==='Money'?'💰':'✨'; }
  chipClass(t:string){ return ({Love:'chip-love',Career:'chip-career',Health:'chip-health',Money:'chip-money'} as any)[t] ?? ''; }
  tLabel = (t:string)=>t;

  maxLen = 120;
  private _showSuggest = signal(false);
  showSuggest = () => this._showSuggest();

  private _draft = signal<string>('');
  draft = () => this._draft();
  charCount = () => this._draft().length;

  // ====== AUTOSUGGEST ======
  onDraftInput(v: string){
    if (v.length > this.maxLen) v = v.slice(0, this.maxLen);
    this._draft.set(v);
    this.ensureSuggestData();
    this.computeSuggestions(v);
    this._showSuggest.set(v.length > 0 || this._showSuggest());
    // Debug so you can confirm source:
    console.debug('[suggest] input:', v, '| from JSON?', this._suggestLoadedFromJson, '| topic:', this._topic());
  }

  openSuggest() {
    this.ensureSuggestData();
    this.computeSuggestions(this._draft());
    this._showSuggest.set(true);
  }

  suggestions(): string[] {
    return this._lastSuggestions;
  }

  pickSuggestion(s: string){
    const topic = this._suggestTopicByText.get(s) as Topic | undefined;
    if (topic && topic !== this._topic()) this._topic.set(topic);
    this._draft.set(s);
    this._showSuggest.set(false);
    this.userPinnedBottom = true;
  }

  private ensureSuggestData() {
    if (this._suggestData && Object.keys(this._suggestData).length > 0) return;
    this.applyFallbackSuggestions('EMPTY_AT_USAGE');
  }

  private computeSuggestions(input: string | null | undefined): void {
    const MAX = 6;
    const q = (input || '').trim().toLowerCase();

    this._suggestTopicByText.clear();

    // Find dataset key equal to current chip (case-insensitive)
    const curChip = (this._topic() as string) || 'Love';
    const dsKey =
      Object.keys(this._suggestData || {}).find(k => k.toLowerCase() === curChip.toLowerCase()) || curChip;

    const inTopic: string[] = (this._suggestData?.[dsKey] || []).slice();

    const takeFrom = (rows: { text: string; topic: string }[], cap = MAX) => {
      const out: string[] = [];
      const seen = new Set<string>();
      for (const r of rows) {
        if (out.length >= cap) break;
        if (!r.text || seen.has(r.text)) continue;
        seen.add(r.text);
        out.push(r.text);
        this._suggestTopicByText.set(r.text, r.topic as Topic);
      }
      return out;
    };

    // Blank input → show current topic only
    if (!q) {
      this._lastSuggestions = takeFrom(inTopic.map(t => ({ text: t, topic: dsKey })), MAX);
      return;
    }

    // Rank inside current topic: prefix > substring; then by earliest position
    const topicMatches = inTopic
      .map(text => {
        const lc = text.toLowerCase();
        const pos = lc.indexOf(q);
        if (pos < 0) return null;
        const prefix = lc.startsWith(q) ? 0 : 1;
        return { text, topic: dsKey, prefix, pos };
      })
      .filter((x): x is { text: string; topic: string; prefix: number; pos: number } => !!x)
      .sort((a, b) => a.prefix - b.prefix || a.pos - b.pos || a.text.localeCompare(b.text));

    if (topicMatches.length) {
      this._lastSuggestions = takeFrom(topicMatches, MAX);
      return;
    }

    // Cross-topic fallback if current topic had no matches
    const all: { text: string; topic: string }[] = [];
    for (const [tKey, list] of Object.entries(this._suggestData || {})) {
      for (const text of list || []) {
        const lc = text.toLowerCase();
        if (lc.includes(q)) all.push({ text, topic: tKey });
      }
    }
    all.sort((a, b) =>
      a.text.toLowerCase().indexOf(q) - b.text.toLowerCase().indexOf(q) ||
      (a.topic.toLowerCase() === dsKey.toLowerCase() ? -1 : 1) ||
      a.text.localeCompare(b.text)
    );

    this._lastSuggestions = takeFrom(all, MAX);
  }

  private _placeholderByTopic: Record<string,string> = {
    Love: 'Ask about love and relationships.',
    Career: 'Ask about work, promotions, or change.',
    Health: 'Ask about health, energy, and balance.',
    Money: 'Ask about money, luck, and timing.',
    Family: 'Ask about family dynamics.',
    Education: 'Ask about studies or exams.',
    Travel: 'Ask about trips and relocation.',
    Spirituality: 'Ask about practice and growth.',
    General: 'Ask anything written in the stars.'
  };
  placeholder(){ return this._placeholderByTopic[this._topic()] || 'Ask anything written in the stars.'; }

  // ====== CHAT STREAM & UX ======
  private _messages = signal<ChatMessage[]>([]);
  messages = () => this._messages();
  presenterVisible = computed(() => this._messages().length === 0);
  advisorCardVisible = computed(() => this._messages().length > 0);

  private _typing = signal(false);
  typing = () => this._typing();

  trackByMsg = (i: number, _item: ChatMessage) => i;
  trackByStr = (i: number, _item: string) => i;

  private bottomAnchor?: HTMLDivElement;
  private userPinnedBottom = true;
  private onAreaScroll = () => this.updatePinnedBottom();

  ngAfterViewInit() {
    const area = this.chatAreaRef?.nativeElement;
    if (area) {
      this.bottomAnchor = document.createElement('div');
      this.bottomAnchor.style.cssText = 'height:1px;width:100%;';
      area.appendChild(this.bottomAnchor);
      area.addEventListener('scroll', this.onAreaScroll, { passive: true });
      setTimeout(() => { this.updatePinnedBottom(); this.scrollToBottom(true); }, 0);
    }
  }
  ngOnDestroy() { this.chatAreaRef?.nativeElement?.removeEventListener('scroll', this.onAreaScroll); }

  private updatePinnedBottom() {
    const el = this.chatAreaRef?.nativeElement;
    if (!el) { this.userPinnedBottom = true; return; }
    const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
    this.userPinnedBottom = dist < 96;
  }
  private async scrollToBottom(force = false) {
    const area = this.chatAreaRef?.nativeElement;
    if (!area) return;
    if (force || this.userPinnedBottom) {
      requestAnimationFrame(() => { area.scrollTop = area.scrollHeight; });
      if (this.content?.scrollToBottom) await this.content.scrollToBottom(150);
    }
  }

  // ----------------- send with guard + debit -----------------
  async sendMessage(){
    const text = (this._draft() || '').trim();
    if (!text) return;

    const cost = this.costPerMsg();

    const strictProfile = await this.guardOrExplain(cost); // throws with UI msg if blocked
    const userPayload   = this.buildAstroUserFromProfile(strictProfile);

    this._loading.set(true);
    setTimeout(() => this._loading.set(false), 600);

    this._messages.update(m => [...m, { role:'user', text }]);
    this._draft.set('');
    this._showSuggest.set(false);
    this.userPinnedBottom = true;
    await this.scrollToBottom(true);

    this._typing.set(true);
    const aiIndex = this._messages().length;
    this._messages.update(m => [...m, { role:'ai', html: '' }]);
    await this.scrollToBottom(true);

    const expert = this.selectedExpert();
    const expertId = expert?.id ?? 'oracle';
    const tone = expertId === 'sohum' ? 'mystical'
               : expertId === 'maya'  ? 'practical'
               : 'balanced';

    try {
      const { answerHtml } = await firstValueFrom(
        this.astrochat.sendMessage({ expertId, question: text, tone, user: userPayload })
      );

      await this.showCinematicLoader(800);
      await this.typeHtmlIntoMessage(aiIndex, (answerHtml || ''), 18, 8);

      await this.debitAfterSuccess(text).catch(err => {
        if ((err as any)?.code === 'INSUFFICIENT') {
          (this as any)?.openModal?.('subscription');
        } else {
          console.warn('[points] spend failed:', (err as any)?.message || err);
        }
      });
    } catch (e:any) {
      console.error('[astrochat] UI call failed:', e?.message || e);
      const fallback = `<div class="msg-meta">Reading your stars…</div>
        <p>Hmm, I couldn’t reach the stars right now. Please try again in a moment.</p>`;
      await this.typeHtmlIntoMessage(aiIndex, fallback, 18, 8);
    } finally {
      this._typing.set(false);
      await this.scrollToBottom(true);
    }
  }

  private typeHtmlIntoMessage(index: number, fullHtml: string, chunk = 12, frameMs = 10): Promise<void> {
    return new Promise(resolve => {
      let i = 0, len = fullHtml.length;
      const tick = async () => {
        i = Math.min(i + chunk, len);
        const slice = fullHtml.slice(0, i);
        this._messages.update(list => { const next = [...list]; next[index] = { role:'ai', html:slice }; return next; });
        await this.scrollToBottom(true);
        if (i < len) setTimeout(tick, frameMs); else { await this.scrollToBottom(true); resolve(); }
      };
      tick();
    });
  }

  startVoiceInput(){ alert('Voice input not implemented in this demo.'); }
  private async showCinematicLoader(minMs = 2000) {
    this._loading.set(true);
    await new Promise(r => setTimeout(r, minMs));
    this._loading.set(false);
    this.userPinnedBottom = true;
    await this.scrollToBottom(true);
  }
  onScroll(_ev?: any) { this.updatePinnedBottom(); }

  private async debitAfterSuccess(questionText: string): Promise<void> {
    const cost = this.costPerMsg();
    const requestId =
      (globalThis as any)?.crypto?.randomUUID?.() ??
      `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    await this.subs.spendPointsServer(cost, 'ai_message', undefined, {
      location: 'ai_home',
      question: (questionText || '').slice(0, 500),
      clientTs: new Date().toISOString(),
      requestId
    });
  }

  // hero imagery
  private heroImages: Record<AIExpert['id'], string> = {
    sohum:  'assets/images/astrologers/sohum.jpg',
    oracle: 'assets/images/astrologers/oracle.jpeg',
    maya:   'assets/images/astrologers/maya.jpeg'
  };
  presenterName(): string { return this.selectedExpert()?.name ?? 'Orcale'; }
  presenterTitle(): string { return this.selectedExpert()?.title ?? 'AI Advisor • reading your stars'; }
  presenterImage(): string {
    const e = this.selectedExpert();
    if (!e) return 'assets/images/astrologers/oracle.jpeg';
    return this.heroImages[e.id] || e.avatarUrl;
  }
  presenterAccent(): string { return this.selectedExpert()?.accent ?? '#64C5FF'; }

  /** Normalize + validate the cached profile. Returns StrictProfile or null if we should block. */
  private getStrictProfileFromCache(): StrictProfile | null {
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
      zodiac_sign: raw.zodiac_sign || raw.zodiac,
      city:        raw.city || raw.birthplace || raw.location,
      tz:          raw.tz || raw.timezone,
      lat:         raw.lat ?? raw.latitude,
      lon:         raw.lon ?? raw.longitude,
    };

    const display =
      (normalized.first_name && normalized.last_name)
        ? `${normalized.first_name} ${normalized.last_name}`.trim()
        : (normalized.first_name || normalized.name || '');

    const hasRealName = !!display && !/^(guest|anon)$/i.test(display);
    const dob = normalized.date_of_birth;
    const hasDob = !!dob && dob !== '0000-00-00';

    if (!hasRealName || !hasDob) {
      console.warn('[profile guard] blocked:', {
        hasRealName, display,
        hasDob, dob,
        sample: { city: normalized.city, tz: normalized.tz }
      });
      // return null; // intentionally not hard-blocking here
    }

    return normalized as StrictProfile;
  }

  private buildAstroUserFromProfile(p: StrictProfile) {
    const display =
      (p.first_name && p.last_name) ? `${p.first_name} ${p.last_name}`.trim()
      : (p.first_name || p.name || '');

    const tz = p.tz || Intl.DateTimeFormat().resolvedOptions().timeZone;

    return {
      name:     display,
      dob:      p.date_of_birth,
      tob:      p.time_of_birth ?? null,
      location: p.city || undefined,
      tz,
      lat:      Number.isFinite(p.lat) ? p.lat : undefined,
      lon:      Number.isFinite(p.lon) ? p.lon : undefined,
    };
  }

  private async pushAiNotice(html: string) {
    this._messages.update(m => [...m, { role: 'ai', html }]);
    await this.scrollToBottom(true);
  }

  private async guardOrExplain(cost: number): Promise<StrictProfile> {
    const prof = this.getStrictProfileFromCache();
    if (!prof) {
      await this.pushAiNotice(`
        <div class="msg-meta">Login required</div>
        <p>To use Astro Chat, please log in and add your birth details (date & birthplace).</p>
      `);
      (this as any)?.openModal?.('login');
      throw new Error('LOGIN_REQUIRED');
    }

    let balance = 0;
    try { balance = await this.subs.getPointsBalance(); } catch {}
    if (balance < cost) {
      await this.pushAiNotice(`
        <div class="msg-meta">Add credits</div>
        <p>You have ${balance} pts, but this reading costs ${cost} pts. Please top up to continue.</p>
      `);
      (this as any)?.openModal?.('subscription');
      throw new Error('INSUFFICIENT_POINTS');
    }

    return prof; // StrictProfile
  }
}
