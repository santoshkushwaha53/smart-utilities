// ============================================================================
// File: src/app/pages/tarot-spread/tarot-spread.component.ts
// Standalone Angular + Ionic component
// Matches the HTML bindings you provided (no new controls).
// ============================================================================
import {
  Component,
  Input,
  Output,
  EventEmitter,
  OnInit,
  inject,
  signal,
  computed,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { firstValueFrom } from 'rxjs';
import { ChatWidgetComponent } from '../../chat-widget/chat-widget.component';
// Optional icon registration (safe even if you don’t use all of them)
import { addIcons } from 'ionicons';
import { AssetCacheService } from '../../services/asset-cache.service';
import {
  refreshOutline,
  handRightOutline,
  sparklesOutline,
  checkmarkDoneOutline,
  closeOutline,
  heartOutline,
  briefcaseOutline,
  pulseOutline,
} from 'ionicons/icons';

// Your service contract (adjust path if different)
import { TarotService, TarotCardApiResponse } from '../../services/tarot.service';

// ---------------- Types used by this component only ----------------
type TarotMeaning = {
  short?: string;
  summary?: string;
  guidance?: string;
  warning?: string;
  love?: string;
  career?: string;
  wellbeing?: string;
};

export type TarotCardData = {
  id: string;
  name: string;
  arcana: 'major' | 'minor';
  imgFront: string;
  imgBack: string;
  upright: Required<TarotMeaning>;
  // keyed by lowercased zodiac, e.g. "leo"
  signFocus?: Record<string, string>;
};


// Exported so other files (home.page.ts, tarot-api.service.ts) can import it.
// Keeps their existing import path working without touching HTML/templates.
export interface ApiTarotCard {
  
  id: string;
  name: string;
  imgFront: string;
  imgBack?: string;
  arcana?: 'major' | 'minor' | string; // service sometimes returns string
  upright?: {
    short?: string;
    summary?: string;
    guidance?: string;
    warning?: string;
    love?: string;
    career?: string;
    wellbeing?: string;
  };
  signFocus?: Record<string, string>;
}

// ---------------- Component ----------------
@Component({
  selector: 'app-tarot-spread',
  standalone: true,
  imports: [CommonModule, IonicModule,ChatWidgetComponent],
  templateUrl: './tarot-spread.component.html',
  styleUrls: ['./tarot-spread.component.scss'],
})
export class TarotSpreadComponent implements OnInit {
  // -------- Inputs / Outputs (match your HTML) --------
  @Input() backSrc: string = 'assets/tarot-card/back.jpg';
  @Input() syncedAt: string = '';
  @Input() apiDeckIds: string[] = []; // optional: pass explicit deck ids
  @Output() draw = new EventEmitter<void>();
  private tarotSvc = inject(TarotService);
  // -------- Public state used in template --------
  slotLabels: string[] = ['Past', 'Present', 'Future'];
  picks = signal<(TarotCardData | null)[]>([null, null, null]);
  ratioPct = computed(() => (this.picks().filter(Boolean).length / 3) * 100);
// how many cards are filled (no arrow funcs in template)
filledCount = computed(() => this.picks().filter(Boolean).length);

  pickerOpen = signal(false);
  pickerStage = signal<'shuffling' | 'locked' | 'revealed'>('shuffling');
  selectedCard = signal<TarotCardData | null>(null);

  previewOpen = signal(false);
  previewCard = signal<TarotCardData | null>(null);
  reading = signal<{
    title: string;
    vibeLine: string;
    summary: string;
    guidance: string;
    warning: string;
    love: string;
    career: string;
    wellbeing: string;
  } | null>(null);

  // -------- App/user context (safe defaults) --------
  username = 'Guest';
  currentSign = 'Leo';

  // -------- Internal deck/cache --------
  private activeSlotIndex = signal<number | null>(null);
  private deckRemainingIds: string[] = [];
  private cache = new Map<string, TarotCardData>();

  // -------- Services --------
 

  constructor(private assets: AssetCacheService) {
    // Safe to call even if some icons aren’t referenced in template
    addIcons({
      refreshOutline,
      handRightOutline,
      sparklesOutline,
      checkmarkDoneOutline,
      closeOutline,
      heartOutline,
      briefcaseOutline,
      pulseOutline,
    });
  }

  // ============================= Lifecycle =============================
async ngOnInit(): Promise<void> {
    this.hydrateUser();
    this.syncedAt ||= this.nowStamp();
 this.backSrc = await this.resolveAssetPath(this.backSrc);
    // bootstrap deck
    const seed = this.apiDeckIds.length ? [...this.apiDeckIds] : this.defaultMajorArcana();
    this.deckRemainingIds = this.shuffle(seed);
  }
// turn API path -> cached URL (or original if something fails)
private async resolveAssetPath(raw: string | undefined | null): Promise<string> {
  if (!raw) return this.backSrc;

  // absolute URL or already cached → return as-is
  if (/^https?:\/\//i.test(raw) || raw.includes('cached-assets')) {
    return raw;
  }

  // Remove /assets prefix
  let key = raw
    .replace(/^\/assets\//, '')
    .replace(/^assets\//, '')
    .replace(/^\/+/, '');

  // 🩹 special case: API sends "tarot/back.jpg" but manifest has "tarot-card/back.jpg"
  if (key.startsWith('tarot/')) {
    key = key.replace(/^tarot\//, 'tarot-card/');
  }

  try {
    const url = await this.assets.resolveUrl(key);
    return url || raw;
  } catch {
    // if cache lookup fails, just use the original path
    return raw;
  }
}

  // ============================ UI Handlers ============================
  openSlot(i: number): void {
    this.activeSlotIndex.set(i);
    this.openPicker();
  }

  async openPicker(): Promise<void> {
    this.draw.emit();
    this.pickerOpen.set(true);
    this.pickerStage.set('shuffling');

    try {
      await this.drawCandidate();
    } catch {
      this.selectedCard.set(this.placeholderCard());
    }
  }

  reshuffle(): void {
    // Return current candidate to deck if not used
    const c = this.selectedCard();
    if (c && !this.picks().includes(c) && c.id !== 'placeholder') {
      if (!this.deckRemainingIds.includes(c.id)) this.deckRemainingIds.push(c.id);
    }
    this.selectedCard.set(null);
    this.pickerStage.set('shuffling');
    this.drawCandidate().catch(() => this.selectedCard.set(this.placeholderCard()));
  }

  lockCard(): void {
    if (!this.selectedCard()) return;
    this.pickerStage.set('locked');
  }

  revealCard(): void {
    const c = this.selectedCard();
    if (!c) return;

    const signKey = this.currentSign.toLowerCase();
    const vibe =
      (c.signFocus?.[signKey] ?? c.signFocus?.['leo']) ||
      c.upright.short ||
      'Energy is aligning now.';

    this.reading.set({
      title: c.name,
      vibeLine: vibe,
      summary: c.upright.summary,
      guidance: c.upright.guidance,
      warning: c.upright.warning,
      love: c.upright.love,
      career: c.upright.career,
      wellbeing: c.upright.wellbeing,
    });

    this.pickerStage.set('revealed');
  }
onInsightFromChat(msg: string) {
  console.log('AI said:', msg);
  // optional: update UI, log, etc.
}
  addToSpread(): void {
    const c = this.selectedCard();
    if (!c) return;

    const idx = this.activeSlotIndex();
    const next = [...this.picks()];

    if (idx === null) {
      const first = next.findIndex(x => !x);
      if (first !== -1) next[first] = c;
    } else {
      next[idx] = c;
    }

    this.picks.set(next);
    this.closePicker();
  }

  closePicker(): void {
    this.pickerOpen.set(false);
  }

  // Preview existing locked card
  openPreview(i: number): void {
    const c = this.picks()[i];
    if (!c) return;

    this.previewCard.set(c);

    const signKey = this.currentSign.toLowerCase();
    const vibe =
      (c.signFocus?.[signKey] ?? c.signFocus?.['leo']) ||
      c.upright.short ||
      'Energy around you.';

    this.reading.set({
      title: c.name,
      vibeLine: vibe,
      summary: c.upright.summary,
      guidance: c.upright.guidance,
      warning: c.upright.warning,
      love: c.upright.love,
      career: c.upright.career,
      wellbeing: c.upright.wellbeing,
    });

    this.previewOpen.set(true);
  }

  closePreview(): void {
    this.previewOpen.set(false);
  }

  // ============================ Private helpers ============================
  private async drawCandidate(): Promise<void> {
    if (!this.deckRemainingIds.length) {
      const seed = this.apiDeckIds.length ? [...this.apiDeckIds] : this.defaultMajorArcana();
      this.deckRemainingIds = this.shuffle(seed);
    }

    const r = Math.floor(Math.random() * this.deckRemainingIds.length);
    const id = this.deckRemainingIds[r];

    let full: TarotCardData;
    try {
      full = await this.getCardFromService(id, this.currentSign.toLowerCase());
    } catch {
      full = this.mockCard(id); // non-blocking fallback
    }

    // consume from deck now that we have it
    this.deckRemainingIds.splice(r, 1);
    this.selectedCard.set(full);
  }

  private async getCardFromService(id: string, sign: string): Promise<TarotCardData> {
  if (this.cache.has(id)) return this.cache.get(id)!;

  const res: TarotCardApiResponse =
    await firstValueFrom(this.tarotSvc.getCardById(id, sign));

  const normalized = this.normalizeApi(res);

  // 🔵 resolve images via cache & folder mapping
  normalized.imgFront = await this.resolveAssetPath(normalized.imgFront);
  normalized.imgBack  = await this.resolveAssetPath(normalized.imgBack);

  this.cache.set(id, normalized);
  return normalized;
}

private normalizeApi(res: TarotCardApiResponse): TarotCardData {
  const arcana: 'major' | 'minor' =
    (res as any).arcana === 'minor' ? 'minor' : 'major';

  return {
    id: (res as any).id ?? '',
    name: (res as any).name ?? 'Unknown',
    arcana,
    imgFront: (res as any).imgFront || this.backSrc,
    imgBack: (res as any).imgBack || this.backSrc,
    upright: {
      short: res.upright?.short || 'Message inbound.',
      summary: res.upright?.summary || 'This card is reaching for you now.',
      guidance: res.upright?.guidance || 'Lean toward alignment even if scary.',
      warning: res.upright?.warning || 'Protect your time and attention.',
      love: res.upright?.love || 'Soft loyalty beats loud drama.',
      career: res.upright?.career || 'One small aligned move is enough.',
      wellbeing: res.upright?.wellbeing || 'Rest, light, and water.',
    },
    signFocus: (res as any).signFocus || {},
  };
}

  private mockCard(id: string): TarotCardData {
    return {
      id,
      name: 'The Star',
      arcana: 'major',
      imgFront: this.backSrc,
      imgBack: this.backSrc,
      upright: {
        short: 'Even quiet glow is royal.',
        summary: 'Gentle realignment. After stress, your spirit remembers its shine.',
        guidance: 'Move 1% toward what feels honest.',
        warning: 'Don’t over-give to people who drain you.',
        love: 'Soft loyalty wins over loud drama.',
        career: 'Meaning matters. One small aligned step.',
        wellbeing: 'Calm, silence, kind light.',
      },
      signFocus: { leo: 'Your card wants to speak.' },
    };
  }

  private hydrateUser(): void {
    try {
      const raw = localStorage.getItem('guest_profile');
      if (!raw) return;
      const gp = JSON.parse(raw);
      const first = gp.firstName || gp.name || 'Guest';
      const last = gp.lastName ? ` ${gp.lastName}` : '';
      this.username = `${first}${last}`.trim();

      const z = (gp.zodiac || gp.zodiac_sign || 'Leo') as string;
      this.currentSign = z.charAt(0).toUpperCase() + z.slice(1).toLowerCase();
    } catch {
      // ignore parse errors
    }
  }

  private shuffle<T>(a: T[]): T[] {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  private nowStamp(): string {
    const d = new Date();
    return d.toLocaleString(undefined, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    // Example: "01 Nov 2025, 17:18"
  }

  private defaultMajorArcana(): string[] {
    return [
      'the-fool','the-magician','the-high-priestess','the-empress','the-emperor',
      'the-hierophant','the-lovers','the-chariot','strength','the-hermit',
      'wheel-of-fortune','justice','the-hanged-one','death','temperance',
      'the-devil','the-tower','the-star','the-moon','the-sun','judgement','the-world'
    ];
  }

  private placeholderCard(): TarotCardData {
    return {
      id: 'placeholder',
      name: 'Awaiting Energy',
      arcana: 'major',
      imgFront: this.backSrc,
      imgBack: this.backSrc,
      upright: {
        short: 'Signal is faint. Try again.',
        summary: 'Network hiccup or cosmic static.',
        guidance: 'Tap Reshuffle or check connection.',
        warning: 'Avoid decisions based on this attempt.',
        love: 'Clarity returns after a pause.',
        career: 'Retry once stable.',
        wellbeing: 'Deep breath—ground yourself.',
      },
      signFocus: {},
    };
  }
}
