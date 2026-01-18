// src/app/pages/cosmic-cards-widget/cosmic-cards-widget.ts
import { Component, Input, ChangeDetectionStrategy, HostListener, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule ,IonModal,ModalController} from '@ionic/angular';
type Cat = {
  key: string;
  title: string;
  subtitle: string;
  iconClass: string; // CSS class for the animated emoji background
  hero: string;      // emoji in the modal header
  // which payload key to read (fallback chain allowed)
  payloadKeys: string[];
};

@Component({
  selector: 'app-cosmic-cards-widget',
  standalone: true,
  imports: [CommonModule,IonicModule],
  templateUrl: './cosmic-cards-widget.html',
  styleUrls: ['./cosmic-cards-widget.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CosmicCardsWidgetComponent {
  /**
   * Pass the same object you set on HomePage → this.uiCard().categories
   * i.e. `payload.signs[sign].periods[payloadPeriod].categories`
   */
  @Input() categories: any = {};

  /** Optional title/subtitle for the section header */
  @Input() headerTitle = 'Cosmic Wellbeing';
  @Input() headerSubtitle = 'AI-powered astrology insights for your life journey';

  /** Widget-local state */
  isOpen = signal(false);
  activeIndex = signal(0);

  /** Card registry (12 cards, same order/look as your HTML) */
  cards: Cat[] = [
    { key: 'love',          title: 'Love',          subtitle: 'Cosmic connections',     iconClass: 'love-icon',          hero: '💖', payloadKeys: ['love','relationships'] },
    { key: 'relationships', title: 'Relationship',  subtitle: 'Harmony & bonds',        iconClass: 'relationship-icon',  hero: '♾️', payloadKeys: ['relationships','love'] },
    { key: 'health',        title: 'Health',        subtitle: 'Vital energy flow',      iconClass: 'health-icon',        hero: '⚕️', payloadKeys: ['health'] },
    { key: 'wellness',      title: 'Wellness',      subtitle: 'Mind-body balance',      iconClass: 'wellness-icon',      hero: '🪷', payloadKeys: ['wellness','health'] },
    { key: 'family',        title: 'Family',        subtitle: 'Sacred connections',     iconClass: 'family-icon',        hero: '🏠', payloadKeys: ['family'] },
    { key: 'career',        title: 'Career',        subtitle: 'Purpose & growth',       iconClass: 'career-icon',        hero: '💼', payloadKeys: ['career','job'] },
    { key: 'business',      title: 'Business',      subtitle: 'Strategic success',      iconClass: 'business-icon',      hero: '📊', payloadKeys: ['business','money','wealth'] },
    { key: 'mindfulness',   title: 'Mindfulness',   subtitle: 'Present moment',         iconClass: 'mindfulness-icon',   hero: '🧘‍♀️', payloadKeys: ['wellness','general'] },
    { key: 'happiness',     title: 'Happiness',     subtitle: 'Inner joy',              iconClass: 'happiness-icon',     hero: '😊', payloadKeys: ['luck','general'] },
    { key: 'quote',         title: "Today's Quote", subtitle: 'Daily wisdom',           iconClass: 'quote-icon',         hero: '💭', payloadKeys: ['numerology','general'] },
    { key: 'motivation',    title: 'Motivation',    subtitle: 'Inner fire',             iconClass: 'motivation-icon',    hero: '🔥', payloadKeys: ['career','general'] },
    { key: 'world',         title: 'World Family',  subtitle: 'Global unity',           iconClass: 'world-family-icon',  hero: '🌍', payloadKeys: ['family','general'] },
  ];

  /** Pull a nice summary string from your payload for each card */
  getSummaryFor(cat: Cat): string {
    if (!this.categories) return this.fallbackSummary(cat);
    for (const k of cat.payloadKeys) {
      const block = this.categories[k];
      const text = block?.summary || block?.text;
      if (text && String(text).trim().length) return String(text);
    }
    // Try general as last resort
    const general = this.categories['general']?.summary || '';
    return general || this.fallbackSummary(cat);
  }

  private fallbackSummary(cat: Cat): string {
    // short, on-brand defaults when API field is missing
    switch (cat.key) {
      case 'love':          return 'Deep emotional currents are aligning for heartfelt connection.';
      case 'relationships': return 'Communication flows; harmony strengthens your bonds.';
      case 'health':        return 'Vitality rises—balance effort with recovery.';
      case 'wellness':      return 'Your mind-body-spirit seeks effortless equilibrium.';
      case 'family':        return 'Home becomes a nurturing sanctuary of understanding.';
      case 'career':        return 'Purpose and momentum align for visible progress.';
      case 'business':      return 'Strategy and discipline fuel sustainable growth.';
      case 'mindfulness':   return 'Anchor in the now; notice the space between thoughts.';
      case 'happiness':     return 'Joy radiates outward and returns multiplied.';
      case 'quote':         return '“Within mystery lies infinite possibility.”';
      case 'motivation':    return 'Ignite intention; channel energy into action.';
      case 'world':         return 'Your compassion ripples across our shared cosmos.';
      default:              return 'Cosmic guidance arrives in waves—stay open.';
    }
  }

  /** Open/close modal */
  open(index: number) { this.activeIndex.set(index); this.isOpen.set(true); }
  close() { this.isOpen.set(false); }

  /** Dot / nav */
  switchTo(i: number) { this.activeIndex.set(i); }
  next() { if (this.activeIndex() < this.cards.length - 1) this.activeIndex.set(this.activeIndex() + 1); }
  prev() { if (this.activeIndex() > 0) this.activeIndex.set(this.activeIndex() - 1); }

  /** Keyboard navigation while modal is open */
   /** Keyboard navigation while modal is open */
  @HostListener('document:keydown', ['$event'])
  onKey(e: KeyboardEvent | Event) {
    if (!this.isOpen()) return;

    const key = (e as KeyboardEvent).key;  // narrow here

    if (key === 'ArrowRight') this.next();
    else if (key === 'ArrowLeft') this.prev();
    else if (key === 'Escape') this.close();
  }


  /** Touch swipe for mobile */
  private startX = 0;
  private startY = 0;

  onTouchStart(ev: TouchEvent) {
    this.startX = ev.touches[0].clientX;
    this.startY = ev.touches[0].clientY;
  }
  onTouchEnd(ev: TouchEvent) {
    if (!this.isOpen()) return;
    const endX = ev.changedTouches[0].clientX;
    const endY = ev.changedTouches[0].clientY;
    const diffX = this.startX - endX;
    const diffY = this.startY - endY;
    if (Math.abs(diffX) > Math.abs(diffY) && Math.abs(diffX) > 50) {
      if (diffX > 0) this.next(); else this.prev();
    }
  }

  /** Build small tip list per card (cute defaults; you can wire API tips later) */
  tipsFor(cat: Cat): string[] {
    switch (cat.key) {
      case 'love':          return ['Open your heart to surprise', 'Practice a self-love ritual', 'Trust your intuition'];
      case 'relationships': return ['Say thanks out loud', 'Listen to understand', 'Create a shared moment'];
      case 'health':        return ['Move with the morning', 'Eat earth-element foods', 'Protect your sleep'];
      case 'wellness':      return ['Meditate at transitions', 'Ground in nature', 'Try gentle sound healing'];
      case 'family':        return ['Light a small ritual', 'Call a relative', 'Share a story'];
      case 'career':        return ['Set one bold goal', 'Showcase a strength', 'Network with intention'];
      case 'business':      return ['Capture dream ideas', 'Invest in long-term', 'Balance profit & purpose'];
      case 'mindfulness':   return ['Cosmic breathing', 'Rest between thoughts', 'Let emotions pass'];
      case 'happiness':     return ['Share a smile', 'Celebrate a tiny win', 'Spot the ordinary magic'];
      case 'quote':         return ['Reflect in quiet', 'Journal one insight', 'Share with a friend'];
      case 'motivation':    return ['One clear intention', 'Act despite doubt', 'Ship something small'];
      case 'world':         return ['Extend kindness', 'Send a peaceful thought', 'Choose a green action'];
      default:              return [];
    }
  }
}
// End of cosmic-cards-widget.ts