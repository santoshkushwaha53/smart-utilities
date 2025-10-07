import { Component, EventEmitter, Input, Output } from '@angular/core';
import { IonicModule } from '@ionic/angular';
import { CommonModule } from '@angular/common';

export type TarotCard = {
  key: string;
  title: string;
  arcana: 'Major' | 'Minor';
  suit?: 'Wands'|'Cups'|'Swords'|'Pentacles';
  img: string;            // front art
  glyph?: string;
  upright: string;
  reversed: string;
};

@Component({
  selector: 'app-tarot-card',
  standalone: true,
  imports: [CommonModule, IonicModule],
  templateUrl: './tarot-card.component.html',
  styleUrls: ['./tarot-card.component.scss'],
})
export class TarotCardComponent {
  @Input() card?: TarotCard;                 // undefined = back
  @Input() flipped = true;                   // true: show front
  @Input() reversed = false;                 // rotate front 180°
  @Input() backSrc = 'assets/images/tarro-card/back.jpg';
  @Input() showTitle = true;
  @Input() positionLabel = '';
  @Input() autoFlipOnClick = false;

  @Output() more = new EventEmitter<TarotCard>();
  @Output() flip = new EventEmitter<boolean>();
  @Output() cardClick = new EventEmitter<void>();

  private toggleFlip() {
    if (!this.autoFlipOnClick) return;
    this.flipped = !this.flipped;
    this.flip.emit(this.flipped);
  }

  onMore(ev: Event) {
    ev.stopPropagation();
    if (this.card) this.more.emit(this.card);
  }

  onWrapClick() {
    this.cardClick.emit();
    this.toggleFlip();
  }
}
