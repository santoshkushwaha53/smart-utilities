// src/app/horoscope-hero-wheel/zodiac-wheel.component.ts
import { Component, Input, Output, EventEmitter, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { AssetCacheService } from '../services/asset-cache.service'; // 👈 adjust path if needed

export interface PlanetItem {
  key: string;
  label: string;
  icon: string;
  hero?: string; // optional
}

export interface ZodiacSign {
  key:
    | 'aries'|'taurus'|'gemini'|'cancer'|'leo'|'virgo'
    | 'libra'|'scorpio'|'sagittarius'|'capricorn'|'aquarius'|'pisces';
  label: string;
  icon: string;
  hero: string;
}

@Component({
  selector: 'zodiac-wheel',
  standalone: true,
  imports: [CommonModule, IonicModule],
  template: `
  <div class="zodiac-stage">
    <div class="screen-glow" aria-hidden="true"></div>

    <div class="wheel" [style.--wheel-d.px]="wheelSize">
      <!-- fixed glowing ring -->
      <div class="orbits" aria-hidden="true"></div>

      <!-- rotating outer ring (signs) -->
      <div class="sign-ring">
        <button
          class="sign-btn"
          *ngFor="let s of signsVm; let i = index"
          [style.--i]="i"
          (click)="select(s)"
          [title]="s.label"
          [attr.aria-label]="s.label">
          <img [src]="s.iconUrl" [alt]="s.label" loading="lazy"/>
        </button>
      </div>

      <!-- fixed center with aura -->
      <div class="center-planet">
        <img [src]="centerSrc()" alt="Center"/>
      </div>
    </div>
  </div>
  `,
  styles: [`
  :host { display:block; }

  /* compact stage; transparent to blend with page */
  .zodiac-stage{
    position: relative;
    min-height: 0;
    padding: 0;
    display: grid;
    place-items: center;
    overflow: visible;
    background: transparent;
  }

  /* soft screen glow behind the wheel (no masks; iOS-safe) */
  .screen-glow{
    position:absolute; inset:-8% -6% auto -6%;
    height: calc(var(--wheel-d, 320px) * 0.9);
    pointer-events:none; z-index: 0;
    background:
      radial-gradient(60% 60% at 50% 30%, rgba(20,120,200,.18), transparent 70%),
      radial-gradient(50% 50% at 20% 60%, rgba(24,193,196,.14), transparent 75%),
      radial-gradient(40% 40% at 80% 40%, rgba(56,189,248,.16), transparent 80%);
    filter: blur(10px);
  }

  /* wheel fully driven by --wheel-d (set via [wheelSize]) */
  .wheel{
    width: var(--wheel-d, 320px);
    aspect-ratio: 1 / 1;
    position: relative;
    border-radius: 50%;
    background: transparent;
    overflow: visible;
    z-index: 1;
  }

  /* solid radiating blue ring (fixed) */
  .orbits{
    position:absolute; inset:10%;
    border-radius:50%;
    z-index: 5; pointer-events:none;
  }
  .orbits::before{
    content:''; position:absolute; inset:0; border-radius:50%;
    border:2px solid rgba(127,211,255,.95);
    box-shadow: 0 0 10px rgba(127,211,255,.6),
                0 0 20px rgba(56,189,248,.45),
                0 0 40px rgba(24,193,196,.35);
    animation: ringPulse 2.6s ease-in-out infinite alternate;
  }
  @keyframes ringPulse{ from{ opacity:.9 } to{ opacity:1 } }

  /* center image + aura (smaller inner) */
  .center-planet{
    position:absolute; inset:0;
    display:grid; place-items:center;
    z-index: 8;
  }
  .center-planet img{
    width: 38%;                          /* smaller inner size */
    aspect-ratio: 1/1;
    border-radius: 50%;
    object-fit: cover;
    position: relative; z-index: 2;
  }
  .center-planet::after{
    content:''; position:absolute;
    width: 36%;
    aspect-ratio: 1/1; border-radius:50%;
    background:
      radial-gradient(60% 60% at 50% 45%, rgba(127,211,255,.45), transparent 70%),
      radial-gradient(70% 70% at 50% 60%, rgba(24,193,196,.32), transparent 85%);
    filter: blur(16px);
    z-index:1;
    animation: aura 3.2s ease-in-out infinite alternate;
  }
  @keyframes aura{ from{ opacity:.75; transform:scale(.94);} to{opacity:1; transform:scale(1.06);} }

  /* only the sign ring rotates */
  .sign-ring{
    position:absolute; inset:0; z-index:11;
    animation: spin 60s linear infinite;
  }
  @keyframes spin{ to{ transform: rotate(360deg);} }
  @media (prefers-reduced-motion: reduce){ .sign-ring{ animation:none; } }

  /* sign buttons on the perimeter (just outside ring) */
  .sign-btn{
    --count: 12;
    --angle: calc((360deg / var(--count)) * var(--i));
    --radius: calc(var(--wheel-d, 320px) * 0.41);  /* outside the ring */
    position:absolute; top:50%; left:50%;
    translate:-50% -50%;
    transform:
      rotate(var(--angle))
      translateY(calc(-1 * var(--radius)))
      rotate(calc(-1 * var(--angle)));
    width: 56px; height: 56px;
    border: none; background: transparent; padding: 0;
    cursor: pointer;
  }
  .sign-btn img{
    width: 88%; height: 88%;
    object-fit: contain;
    filter: drop-shadow(0 3px 10px rgba(56,189,248,.6)) brightness(1.08);
    transition: transform .18s ease, filter .18s ease;
  }
  .sign-btn:hover img{
    transform: scale(1.08);
    filter: drop-shadow(0 5px 14px rgba(127,211,255,.85)) brightness(1.14);
  }
  `]
})
export class ZodiacWheelComponent {
  /** Default center image (logical key, will be resolved via AssetCacheService) */
  @Input() centerImage = 'images/planets-hero/earth.png';

  /** Control overall wheel diameter from parent (in px) */
  @Input() wheelSize = 260; // compact by default

  /** Emit chosen sign to parent */
  @Output() signSelected = new EventEmitter<ZodiacSign>();

  /** Icons for the outer ring (logical keys – resolved in ngOnInit) */
  @Input() signs: ZodiacSign[] = [
    { key:'aries',       label:'Aries',       icon:'zodiac/sign/aries.png',       hero:'zodiac/sign/aries.png' },
    { key:'taurus',      label:'Taurus',      icon:'zodiac/sign/taurus.png',      hero:'zodiac/sign/taurus.png' },
    { key:'gemini',      label:'Gemini',      icon:'zodiac/sign/gemini.png',      hero:'zodiac/sign/gemini.png' },
    { key:'cancer',      label:'Cancer',      icon:'zodiac/sign/cancer.png',      hero:'zodiac/sign/cancer.png' },
    { key:'leo',         label:'Leo',         icon:'zodiac/sign/leo.png',         hero:'zodiac/sign/leo.png' },
    { key:'virgo',       label:'Virgo',       icon:'zodiac/sign/virgo.png',       hero:'zodiac/sign/virgo.png' },
    { key:'libra',       label:'Libra',       icon:'zodiac/sign/libra.png',       hero:'zodiac/sign/libra.png' },
    { key:'scorpio',     label:'Scorpio',     icon:'zodiac/sign/scorpio.png',     hero:'zodiac/sign/scorpio.png' },
    { key:'sagittarius', label:'Sagittarius', icon:'zodiac/sign/sagittarius.png', hero:'zodiac/sign/sagittarius.png' },
    { key:'capricorn',   label:'Capricorn',   icon:'zodiac/sign/capricorn.png',   hero:'zodiac/sign/capricorn.png' },
    { key:'aquarius',    label:'Aquarius',    icon:'zodiac/sign/aquarius.png',    hero:'zodiac/sign/aquarius.png' },
    { key:'pisces',      label:'Pisces',      icon:'zodiac/sign/pisces.png',      hero:'zodiac/sign/pisces.png' },
  ];

  /** reactive center image source */
  private _centerSrc = signal<string>('');
  centerSrc = this._centerSrc.asReadonly();

  /** selected (kept in case you need it later) */
  private _selected = signal<ZodiacSign | null>(null);
  selected = this._selected.asReadonly();

  /** View-model signs with pre-normalized URLs (Option B) */
  signsVm: Array<ZodiacSign & { iconUrl: string }> = [];

  constructor(private assets: AssetCacheService) {}

  async ngOnInit() {
    // Resolve center image (strip any leading "assets/" if present)
    const centerKey = this.centerImage.replace(/^assets\//, '').replace(/^images\//, 'images/');
    const centerUrl = await this.assets.resolveUrl(centerKey);
    this._centerSrc.set(centerUrl);

    // Resolve each sign icon via AssetCacheService, then build signsVm with iconUrl
    const vm: Array<ZodiacSign & { iconUrl: string }> = [];

    for (const s of this.signs) {
      // if icon already looks like a full URL or DATA path, leave it
      let iconUrl = s.icon;
      if (!/^https?:\/\//i.test(s.icon) && !s.icon.includes('cached-assets')) {
        const key = s.icon.replace(/^assets\//, ''); // support old 'assets/...'
        iconUrl = await this.assets.resolveUrl(key);
      }

      const heroPath = s.hero || iconUrl;

      vm.push({
        ...s,
        icon: heroPath,     // keep logical hero/icon if you want
        hero: heroPath,
        iconUrl: this.normalizeIcon(iconUrl),
      });
    }

    this.signsVm = vm;
  }

  // Used only internally (Option B – not called from template)
  private normalizeIcon(path: string): string {
    if (!path) return 'assets/images/planets-hero/earth.png';

    // If already starts with "assets/", leave it
    if (path.startsWith('assets/')) return path;

    // If accidentally starts with "/assets/", strip the leading slash
    if (path.startsWith('/assets/')) return path.slice(1);

    // If it's like "zodiac/sign/virgo.png" → prefix with "assets/"
    if (!path.startsWith('http') && !path.startsWith('capacitor://')) {
      return `assets/${path.replace(/^\/+/, '')}`;
    }

    return path;
  }

  /** Clicking a sign swaps the center image (no popup) and notifies parent */
  select(s: ZodiacSign & { iconUrl?: string }) {
    this._selected.set(s);
    // prefer hero (already normalized) for center
    this._centerSrc.set(s.hero || s.icon);
    this.signSelected.emit(s);
  }

  closeHero() { this._selected.set(null); }
}
