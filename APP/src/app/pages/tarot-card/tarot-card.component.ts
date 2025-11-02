// tarot-card.component.ts

import { Component, EventEmitter, Input, Output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';

/**
 * TarotCardComponent
 *
 * DASHBOARD WIDGET:
 * - Shows "Today’s Quantum Spread"
 * - Shows cards chosen / aura / etc.
 * - Emits (draw) when user taps CTA.
 *
 * Now also includes:
 * - preview modal for personalized reading (previewOpen + reading).
 */
@Component({
  selector: 'app-tarot-card',
  standalone: true,
  imports: [CommonModule, IonicModule],
  templateUrl: './tarot-card.component.html',
  styleUrls: ['./tarot-card.component.scss'],
})
export class TarotCardComponent {
  /**
   * backSrc: tarot card back (fan / unrevealed).
   */
  @Input() backSrc: string = 'assets/images/tarro-card/back.jpg';

  /**
   * countChosen: how many cards user already locked today (0-3).
   */
  @Input() countChosen = 0;

  /**
   * ratioPct: aura bar fill %, e.g. (countChosen/3)*100.
   */
  @Input() ratioPct = 0;

  /**
   * syncedAt: "30 Oct 2025 • 12:30".
   */
  @Input() syncedAt: string = this.buildNowStamp();

  /**
   * Fired when user taps "Draw / Continue".
   * Parent page can open the full picker modal.
   */
  @Output() draw = new EventEmitter<void>();

  /**
   * Modal state for personalized reading.
   * We keep this local so tapping a slot can preview.
   */
  previewOpen = signal(false);

  /**
   * The personalized reading object shown in modal.
   * Shape matches what we render in HTML:
   *  { title, sign, vibeLine, summary, guidance, warning,
   *    love, career, wellbeing, cosmicImpactScore }
   */
  reading: any = null;

  /**
   * Opens the preview modal.
   * In real flow, you’ll pass actual reading from AI.
   * For now we inject a safe default so it compiles.
   */
  openPreview(dummyReading?: any): void {
    this.reading = dummyReading || {
      title: 'The Fool',
      sign: 'leo',
      vibeLine: 'Main character moment ☀️',
      summary:
        'Fresh beginning, clean slate, trust the path even if you can’t see the whole map yet.',
      guidance:
        'Take the bold move you already know you want. Start even if it’s not “perfect.”',
      warning:
        'Don’t wait for applause before acting. Begin first, validation later.',
      love:
        'Open-hearted energy. Say yes to connection instead of replaying old stories.',
      career:
        'Permission to try something different. You don’t have to convince everyone — just start.',
      wellbeing:
        'Your nervous system wants freedom, play, and lightness. Stop carrying expectations that aren’t yours.',
      cosmicImpactScore: 95,
    };

    this.previewOpen.set(true);
  }

  /**
   * Close personalized reading modal.
   */
  closePreview(): void {
    this.previewOpen.set(false);
  }

  /**
   * Triggered when the user taps "Draw / Continue".
   */
  onDrawTap(): void {
    this.draw.emit();
  }

  /**
   * Helper: build timestamp like "30 Oct 2025 • 12:30".
   */
  private buildNowStamp(): string {
    const d = new Date();
    const dd = d.getDate().toString().padStart(2, '0');
    const mo = d.toLocaleString('en-US', { month: 'short' });
    const yr = d.getFullYear();
    const hh = d.getHours().toString().padStart(2, '0');
    const mm = d.getMinutes().toString().padStart(2, '0');
    return `${dd} ${mo} ${yr} • ${hh}:${mm}`;
  }
}
