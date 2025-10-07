import { Component, EventEmitter, Input, Output, ViewChild, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule, IonModal } from '@ionic/angular';
import { TarotCardComponent, TarotCard } from '../tarot-card/tarot-card.component';

type SpreadSlot = { card?: TarotCard; flipped: boolean; reversed: boolean; };
export type ReadingItem = { position: 'Past'|'Present'|'Future'; card: TarotCard; reversed: boolean; meaning: string; };

/** Shape of the deck you pass in from JSON/API (img is filename) */
export type ApiTarotCard = {
  key: string;
  title: string;
  arcana: 'Major' | 'Minor';
  suit?: 'Wands'|'Cups'|'Swords'|'Pentacles';
  img: string;        // e.g. "the-fool.webp"
  glyph?: string;
  upright: string;
  reversed: string;
};

@Component({
  selector: 'app-tarot-spread',
  standalone: true,
  imports: [CommonModule, IonicModule, TarotCardComponent],
  templateUrl: './tarot-spread.component.html',
  styleUrls: ['./tarot-spread.component.scss'],
})
export class TarotSpreadComponent implements OnChanges {
  /** Base folder for images, e.g. '/assets/images/tarro-carc/' */
  @Input() imgsrc = '/assets/images/tarro-card/';
  /** Deck from API/JSON (filenames). Component normalizes to full URLs. */
  @Input() apiDeck: ApiTarotCard[] = [];
  /** (Optional) back image; if not set we derive from imgsrc */
  @Input() backSrc?: string;

  /** Emits after all 3 cards are chosen */
  @Output() reading = new EventEmitter<ReadingItem[]>();

  @ViewChild('chooserModal', { static: false }) chooserModal?: IonModal;

  // internal normalized deck
  deck: TarotCard[] = [];

  // spread state (3 slots)
  spread: SpreadSlot[] = [
    { card: undefined, flipped: false, reversed: false },
    { card: undefined, flipped: false, reversed: false },
    { card: undefined, flipped: false, reversed: false },
  ];

  // modal / chooser state
  isChooserOpen = false;
  choosingIndex: number | null = null;
  modalPhase: 'choose' | 'preview' | 'revealed' = 'choose';
  previewCard?: TarotCard;
  previewReversed = false;
  rotateReversedArt = false;
  // fan/shuffle
  fanCount = 10;
  isShuffling = false;
  private shuffleTimer?: any;
// add field
fanArray: number[] = Array.from({ length: this.fanCount }, (_, i) => i);

// whenever you change fanCount, rebuild the array
private rebuildFanArray() {
  this.fanArray = Array.from({ length: this.fanCount }, (_, i) => i);
}
  ngOnChanges(changes: SimpleChanges): void {
    // normalize apiDeck whenever it changes
    if ('apiDeck' in changes || 'imgsrc' in changes) {
      const base = this.imgsrc.endsWith('/') ? this.imgsrc : this.imgsrc + '/';
      this.deck = (this.apiDeck || []).map(c => ({
        key: c.key,
        title: c.title,
        arcana: c.arcana,
        suit: c.suit,
        img: (c.img?.startsWith('http') || c.img?.startsWith('/')) ? c.img : (base + c.img),
        glyph: c.glyph,
        upright: c.upright,
        reversed: c.reversed
      }));
      // derive back if not provided
      if (!this.backSrc) this.backSrc = base + 'back.jpg';
      // initial shuffle once we have a deck
      if (this.deck.length) this.shuffleDeck();
    }
    if ('fanCount' in changes || 'apiDeck' in changes) {
    this.rebuildFanArray();
  }
  }

  /* ---------- public helpers (used by template buttons if any) ---------- */
  positionLabel(i:number): 'Past'|'Present'|'Future' { return (['Past','Present','Future'] as const)[i]; }
  nextEmptyIndex(): number { const i = this.spread.findIndex(s => !s.card); return i === -1 ? 0 : i; }
  hasFullReading(): boolean { return this.spread.every(s => !!s.card && s.flipped); }

  /* ---------------- deck ops ---------------- */
  shuffleDeck(): void {
    const a = [...this.deck];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    this.deck = a;
  }

  /* ---------------- chooser flow ---------------- */
  private picking = false;
private imgPreload = new Image();

openChooser(i: number): void {
  this.choosingIndex = i;
  this.isChooserOpen = true;
  this.modalPhase = 'choose';
  this.previewCard = undefined;
  this.previewReversed = false;        // reset orientation
  this.picking = false;                // reset guard
  this.startShuffle(999999);           // keep shuffling until tap
}

onFanTap(_idx: number): void {
  if (this.picking || !this.deck.length) return;
  this.picking = true;

  // pick and preload so the reveal is instant
  const next = this.deck.shift()!;
  this.previewReversed = Math.random() < 0.45;

  this.imgPreload.onload = () => {
    this.previewCard = next;
    this.modalPhase = 'preview';
    this.stopShuffle();
    this.picking = false;
  };
  this.imgPreload.src = next.img;
}

 isFlipping = false;
showPanel = false;

// replace your openPreview()
openPreview(): void {
  if (!this.previewCard) return;
  this.isFlipping = true;
  // let the flip start smoothly before switching state
  requestAnimationFrame(() => {
    this.modalPhase = 'revealed';
    setTimeout(() => (this.isFlipping = false), 300);
  });
}

  commitPreviewToSpread(): void {
  if (this.previewCard == null || this.choosingIndex == null) return;

  const slot = this.spread[this.choosingIndex];
  slot.card = this.previewCard;
  slot.reversed = this.previewReversed;
  slot.flipped = true;

  // reset modal
  this.previewCard = undefined;
  this.previewReversed = false;
  this.modalPhase = 'choose';
  this.isChooserOpen = false;
  this.choosingIndex = null;
  this.picking = false;

  this.emitIfReady();
}

  /* ---------------- emit reading ---------------- */
  private emitIfReady(): void {
    if (!this.hasFullReading()) return;
    const out: ReadingItem[] = this.spread.map((s,i)=>({
      position: this.positionLabel(i),
      card: s.card!, reversed: s.reversed,
      meaning: s.reversed ? s.card!.reversed : s.card!.upright,
    }));
    this.reading.emit(out);
  }

  /* ---------------- shuffle animation ---------------- */
  private startShuffle(ms = 4000) {
    this.stopShuffle();
    this.isShuffling = true;
    this.shuffleTimer = setTimeout(() => this.isShuffling = false, ms);
  }
  private stopShuffle() {
    if (this.shuffleTimer) { clearTimeout(this.shuffleTimer); this.shuffleTimer = undefined; }
    this.isShuffling = false;
  }
  
}
