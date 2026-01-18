import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { CosmicLoaderService } from './cosmic-loader.service';

@Component({
  selector: 'cosmic-progress',
  standalone: true,
  imports: [CommonModule, IonicModule],
  template: `
  <div class="cosmic-overlay" *ngIf="loaderVisible$ | async">
    <!-- background stars / clouds -->
    <div class="space-atmosphere">
      <div class="star-twinkle" *ngFor="let s of stars"></div>
      <div class="space-cloud cloud-1"></div>
      <div class="space-cloud cloud-2"></div>
      <div class="space-cloud cloud-3"></div>
    </div>

    <main class="app-container">
      <div class="glass-panel">
        <div class="lunar-loader">
          <div class="lunar-glow"></div>

          <!-- SVG circular progress -->
          <svg
            class="progress-circle-svg"
            [attr.viewBox]="'0 0 280 280'"
          >
            <defs>
              <linearGradient id="lunarGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%"  style="stop-color:#64c8e6;stop-opacity:1" />
                <stop offset="50%" style="stop-color:#a78bfa;stop-opacity:1" />
                <stop offset="100%" style="stop-color:#c8b4f5;stop-opacity:1" />
              </linearGradient>
            </defs>

            <circle
              class="circle-track"
              cx="140"
              cy="140"
              r="135"
            ></circle>

            <circle
              class="circle-fill"
              cx="140"
              cy="140"
              r="135"
              [attr.stroke-dasharray]="dashArray"
              [attr.stroke-dashoffset]="dashOffset"
            ></circle>
          </svg>

          <!-- stardust particles (static positions via CSS vars) -->
          <div class="stardust-container">
            <div
              class="stardust-particle"
              *ngFor="let p of particles; let i = index"
              [style.--float-x]="p.fx"
              [style.--float-y]="p.fy"
              [style.left.px]="p.x"
              [style.top.px]="p.y"
              [style.animationDelay]="p.delay"
              [style.animationDuration]="p.duration"
            ></div>
          </div>

          <!-- center moon + percentage -->
          <div class="moon-center">
            <div class="moon-icon">
              {{ moonIcon }}
            </div>
            <div class="progress-number">
              {{ percent }}%
            </div>
          </div>
        </div>

        <div class="status-info">
          <div class="status-caption">
            <span>{{ statusMessage }}</span>
            <span class="loading-dots">
              <span class="loading-dot"></span>
              <span class="loading-dot"></span>
              <span class="loading-dot"></span>
            </span>
          </div>
          <div class="brand-label">
            SohumAstroAI
          </div>
        </div>
      </div>
    </main>
  </div>
  `,
  styleUrls: ['./cosmic-progress.component.scss']
})
export class CosmicProgressComponent {
  loaderVisible$ = this.loader.visible$;

  // progress
  percent = 1;
  private raf?: number;
  private ticking = false;

  readonly radius = 135;
  readonly circumference = 2 * Math.PI * this.radius;

  // simple star placeholders – CSS handles actual look
  stars = new Array(60).fill(null);

  // fake stardust layout
  particles = Array.from({ length: 18 }, (_, i) => {
    const angle = (i / 18) * 2 * Math.PI;
    const baseRadius = 60 + (i % 6) * 10;
    const center = 140;
    const rInner = 50;

    const startX = center + Math.cos(angle) * rInner;
    const startY = center + Math.sin(angle) * rInner;
    const floatX = Math.cos(angle) * baseRadius;
    const floatY = Math.sin(angle) * baseRadius;

    return {
      x: startX,
      y: startY,
      fx: `${floatX}px`,
      fy: `${floatY}px`,
      delay: `${(i * 0.2).toFixed(2)}s`,
      duration: `${(4 + (i % 4) * 0.5).toFixed(2)}s`
    };
  });

  statusMessage = 'Syncing with lunar cycles';

  get dashArray(): string {
    return `${this.circumference} ${this.circumference}`;
  }

  get dashOffset(): number {
    return this.circumference - (this.percent / 100) * this.circumference;
  }
get moonIcon(): string {
  const p = this.percent;
  if (p >= 87.5) return '🌘';
  if (p >= 75)   return '🌗';
  if (p >= 62.5) return '🌖';
  if (p >= 50)   return '🌕';
  if (p >= 37.5) return '🌔';
  if (p >= 25)   return '🌓';
  if (p >= 12.5) return '🌒';
  return '🌑';
}

  constructor(private loader: CosmicLoaderService) {
    this.loaderVisible$.subscribe(v => {
      if (v) this.start();
      else this.finish();
    });
  }

  // add this field if not present
private startTime = 0;

private start() {
  // stop any previous animation
  this.stop();
  this.ticking = true;

  // always start fresh
  this.percent = 1;
  this.startTime = performance.now();

  const DURATION = 1800; // ms for 1 → 90

  const loop = (now: number) => {
    if (!this.ticking) return;

    const t = Math.min(1, (now - this.startTime) / DURATION);
    // ease-out curve
    const eased = 1 - Math.pow(1 - t, 2);

    const value = 1 + eased * (90 - 1); // 1 → 90
    this.percent = Math.round(value);

    if (t < 1) {
      this.raf = requestAnimationFrame(loop);
    } else {
      // hold at 90 until finish() is called
      this.percent = 90;
    }
  };

  this.raf = requestAnimationFrame(loop);
}

private finish() {
  // animate current → 100 then reset to 1 for next time
  this.stop();

  const start = this.percent;
  const end = 100;
  const DURATION = 400; // ms for 90 → 100
  const t0 = performance.now();

  const anim = (now: number) => {
    const t = Math.min(1, (now - t0) / DURATION);
    const eased = 1 - Math.pow(1 - t, 2);

    this.percent = Math.round(start + (end - start) * eased);

    if (t < 1) {
      requestAnimationFrame(anim);
    } else {
      // reset for next visible session
      this.percent = 1;
    }
  };

  requestAnimationFrame(anim);
}

private stop() {
  this.ticking = false;
  if (this.raf != null) {
    cancelAnimationFrame(this.raf);
    this.raf = undefined;
  }
}

}
