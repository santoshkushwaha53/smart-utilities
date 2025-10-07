// src/app/components/horoscope-hero-wheel/horoscope-hero-wheel.component.ts
import { Component, Input, Output, EventEmitter, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';

export interface ZodiacSign {
  key: string;   // 'leo'
  name: string;  // 'Leo'
  img: string;   // 'assets/icon/leo.png'
}

@Component({
  selector: 'horoscope-hero-wheel',
  standalone: true,
  imports: [CommonModule, IonicModule],
  templateUrl: './horoscope-hero-wheel.component.html',
  styleUrls: ['./horoscope-hero-wheel.component.scss']
})
// …keep your existing imports and component metadata…

export class HoroscopeHeroWheelComponent {
  // wheel state
  selectedSign: string = 'Aries';
  angleDeg = 0;               // whole-wheel rotation (deg)
  sunAngle: string = '40deg'; // little markers
  moonAngle: string = '230deg';

  // Center hero asset (optional). If you don't have SVGs, leave null to use glyph.
  heroImgUrl: string | null = null;

  // 12 signs with unicode glyphs (no tiny images required)
  readonly zodiacs = [
    { key: 'Aries',       glyph: '♈︎' },
    { key: 'Taurus',      glyph: '♉︎' },
    { key: 'Gemini',      glyph: '♊︎' },
    { key: 'Cancer',      glyph: '♋︎' },
    { key: 'Leo',         glyph: '♌︎' },
    { key: 'Virgo',       glyph: '♍︎' },
    { key: 'Libra',       glyph: '♎︎' },
    { key: 'Scorpio',     glyph: '♏︎' },
    { key: 'Sagittarius', glyph: '♐︎' },
    { key: 'Capricorn',   glyph: '♑︎' },
    { key: 'Aquarius',    glyph: '♒︎' },
    { key: 'Pisces',      glyph: '♓︎' },
  ];

  glyphFor(sign?: string) {
    const z = this.zodiacs.find(z => z.key === (sign || this.selectedSign));
    return z?.glyph ?? '♈︎';
  }

  /** rotate so clicked sign comes to the top (12 sectors → 30° each).
   *  also a good place to set your "chakra value" variable.
   */
  selectSign(sign: string) {
    const idx = this.zodiacs.findIndex(z => z.key === sign);
    if (idx >= 0) {
      // bring that tick to 12 o'clock: target rotation = index * 30°
      this.angleDeg = idx * 30;
      this.selectedSign = sign;

      // example: store chakra value based on sign (replace with your mapping)
      const chakraMap: Record<string, number> = {
        Aries: 1, Taurus: 2, Gemini: 3, Cancer: 4, Leo: 5, Virgo: 6,
        Libra: 7, Scorpio: 1, Sagittarius: 2, Capricorn: 3, Aquarius: 4, Pisces: 5
      };
      this.currentChakra = chakraMap[sign] ?? 0;

      // optional: swap hero image if you have assets
      const slug = sign.toLowerCase();
      const candidate = `/assets/signs/${slug}.svg`;
      // if you don't have images, just keep null and the glyph shows
      this.heroImgUrl = null; // or candidate
    }
  }

  // expose the chakra value you need
  currentChakra: number = 0;
}

