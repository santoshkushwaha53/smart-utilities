import { Component, ViewChild, signal, computed, ElementRef, AfterViewInit, OnDestroy } from '@angular/core';
import { IonContent } from '@ionic/angular/standalone';
import { CommonModule } from '@angular/common';
import { DockComponent } from '../../../../shared/doc/dock.component';
import { HeaderComponent } from '../../../../shared/doc/header.component';
import { HttpClientModule } from '@angular/common/http';

type Role = 'user' | 'ai';
interface ChatMessage { role: Role; text?: string; html?: string; }

@Component({
  selector: 'app-ai-home',
  templateUrl: './ai-home.page.html',
  styleUrls: ['./ai-home.page.scss'],
  imports: [CommonModule, IonContent, DockComponent, HeaderComponent, HttpClientModule],
})
export class AiHomePage implements AfterViewInit, OnDestroy {
  @ViewChild(IonContent, { static: false }) content?: IonContent;
  @ViewChild('chatArea', { static: false }) chatAreaRef?: ElementRef<HTMLDivElement>;

  // ── basics ─────────────────────────────────────────────────────────────────
  advisor = { name: 'Oracle', title: 'AI Advisor' };
  private _credits = signal<number>(40);
  credits = computed(() => this._credits());
  costPerMsg = () => 2;
  addCredits() { this._credits.update(v => v + 10); }
  useCredits(n = 2) { this._credits.update(v => Math.max(0, v - n)); }

  // loader flag (Universe)
  private _loading = signal(false);
  isLoading = () => this._loading();

  // ── zodiac / topics ────────────────────────────────────────────────────────
  private _activeSign = signal<'aries'|'taurus'|'gemini'|'cancer'>('aries');
  activeSign = () => this._activeSign();
  activeSignLabel = () => this._activeSign().toUpperCase();
  getSignIcon = (s: string) => `assets/images/${s}.png`;

  private _topic = signal<string>('Love');
  topics = () => ['Love','Career','Health','Money'];
  currentTopic = () => this._topic();
  selectTopic(t: string){ this._topic.set(t); }
  chipEmoji(t:string){ return t==='Love'?'💖':t==='Career'?'💼':t==='Health'?'💚':t==='Money'?'💰':'✨'; }
  chipClass(t:string){
    return ({Love:'chip-love',Career:'chip-career',Health:'chip-health',Money:'chip-money'} as any)[t] ?? '';
  }
  tLabel = (t:string)=>t;

  // ── suggestions / draft / counter ──────────────────────────────────────────
  maxLen = 120;
  private _showSuggest = signal(false);
  showSuggest = () => this._showSuggest();

  private _draft = signal<string>('');
  draft = () => this._draft();
  charCount = () => this._draft().length;
  placeholder = () => 'Ask about love and relationships.';

  onDraftInput(v: string){
    if (v.length > this.maxLen) v = v.slice(0, this.maxLen);
    this._draft.set(v);
    this._showSuggest.set(!!v && v.length > 2);
  }
  suggestions = () => [
    'How will my love life look this month?',
    'Any career breakthroughs soon?',
    'What should I focus on for health?',
    'How can I improve finances?',
  ];
  pickSuggestion(s: string){
    this._draft.set(s);
    this._showSuggest.set(false);
    // re-pin to bottom when user engages the composer
    this.userPinnedBottom = true;
  }

  // ── chat state ─────────────────────────────────────────────────────────────
  private _messages = signal<ChatMessage[]>([]);
  messages = () => this._messages();

  presenterVisible = computed(() => this._messages().length === 0);
  advisorCardVisible = computed(() => this._messages().length > 0);

  private _typing = signal(false);
  typing = () => this._typing();

  trackByMsg = (i: number, _item: ChatMessage) => i;
  trackByStr = (i: number, _item: string) => i;

  // ── sticky-bottom logic (pin unless user scrolls up) ───────────────────────
  private bottomAnchor?: HTMLDivElement;       // sentinel at the end of chat
  private userPinnedBottom = true;             // true => auto-scroll on updates

  private onAreaScroll = () => this.updatePinnedBottom();

  ngAfterViewInit() {
    const area = this.chatAreaRef?.nativeElement;
    if (area) {
      // create a sentinel at the very end of the scroll area
      this.bottomAnchor = document.createElement('div');
      this.bottomAnchor.style.cssText = 'height:1px;width:100%;';
      area.appendChild(this.bottomAnchor);

      area.addEventListener('scroll', this.onAreaScroll, { passive: true });

      // initial settle
      setTimeout(() => {
        this.updatePinnedBottom();
        this.scrollToBottom(true);
      }, 0);
    }
  }

  ngOnDestroy() {
    this.chatAreaRef?.nativeElement?.removeEventListener('scroll', this.onAreaScroll);
  }

  private updatePinnedBottom() {
    const el = this.chatAreaRef?.nativeElement;
    if (!el) { this.userPinnedBottom = true; return; }
    const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
    this.userPinnedBottom = dist < 96; // generous tolerance so it stays pinned
  }

  /** Scroll to bottom. If force=false, only when user is near the bottom. */
/** Scroll to bottom safely and always visible */
private async scrollToBottom(force = false) {
  // Use requestAnimationFrame for smoother behaviour
  const area = this.chatAreaRef?.nativeElement;
  if (!area) return;

  // Always scroll if forced OR if user is near bottom
  if (force || this.userPinnedBottom) {
    requestAnimationFrame(() => {
      area.scrollTop = area.scrollHeight;
    });

    // IonContent fallback (for mobile keyboard)
    if (this.content?.scrollToBottom) {
      await this.content.scrollToBottom(150);
    }
  }
}


  // ── send + typewriter for AI reply (fast) ──────────────────────────────────
  async sendMessage(){
    const text = (this._draft() || '').trim();
    if (!text) return;

    // brief cinematic pulse while we "prepare"
    this._loading.set(true);
    setTimeout(() => this._loading.set(false), 600);

    // push user message
    this._messages.update(m => [...m, { role:'user', text }]);
    this._draft.set('');
    this._showSuggest.set(false);

    // sending implies we want to be at bottom
    this.userPinnedBottom = true;
    await this.scrollToBottom(true);

    // show Universe for cinematic effect (≥ 2s), and typing flag
    this._typing.set(true);
    const replyHtml = this.buildReplyHtml(text);
    const aiIndex = this._messages().length;

    // empty AI bubble to stream into
    this._messages.update(m => [...m, { role:'ai', html: '' }]);
    await this.scrollToBottom(true);

    await this.showCinematicLoader(2000);

    // Faster streaming: bigger chunks, smaller frame interval
    await this.typeHtmlIntoMessage(aiIndex, replyHtml, 18, 8);

    this._typing.set(false);
    await this.scrollToBottom(true);
  }

  private buildReplyHtml(q: string){
    const esc = (s:string)=> s.replace(/[&<>"]/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m]!));
    return `
      <div class="msg-meta">Reading your ${this.currentTopic().toLowerCase()} stars…</div>
      <p>I see momentum building. Your question "<em>${esc(q)}</em>" aligns with a favorable transit.</p>
      <ul class="ai-insights" style="margin:10px 0 0;padding:0;list-style:none">
        <li class="insight-item"><span class="insight-glyph">♀️</span><span>Relationships warm under Venus aspects.</span></li>
        <li class="insight-item"><span class="insight-glyph">♃</span><span>Growth from Jupiter — step forward boldly.</span></li>
        <li class="insight-item"><span class="insight-glyph">🌙</span><span>Use the new-moon window to set intentions.</span></li>
      </ul>`;
  }

  /**
   * Streams HTML into message[index] quickly while keeping view pinned.
   * @param chunk   number of characters per tick
   * @param frameMs delay between ticks
   */
  /** Super-fast streaming: keeps chat auto-scrolled at all times */
private typeHtmlIntoMessage(index: number, fullHtml: string, chunk = 12, frameMs = 10): Promise<void> {
  return new Promise(resolve => {
    let i = 0;
    const len = fullHtml.length;

    const tick = async () => {
      i = Math.min(i + chunk, len);
      const slice = fullHtml.slice(0, i);

      this._messages.update(list => {
        const next = [...list];
        next[index] = { role: 'ai', html: slice };
        return next;
      });

      // Always keep bottom in view while typing
      await this.scrollToBottom(true);

      if (i < len) {
        setTimeout(tick, frameMs);
      } else {
        // One last settle scroll when finished
        await this.scrollToBottom(true);
        resolve();
      }
    };

    tick();
  });
}


  // mic stub
  startVoiceInput(){ alert('Voice input not implemented in this demo.'); }

  /** Shows the Universe loader for at least `minMs` milliseconds. */
  private async showCinematicLoader(minMs = 2000) {
    this._loading.set(true);
    await new Promise(r => setTimeout(r, minMs));
    this._loading.set(false);
    // after overlay closes, re-pin so stream stays visible
    this.userPinnedBottom = true;
    await this.scrollToBottom(true);
  }
  onScroll(_ev?: any) {
  // keep the sticky-bottom state updated when ion-content scrolls
  this.updatePinnedBottom();
}
}
