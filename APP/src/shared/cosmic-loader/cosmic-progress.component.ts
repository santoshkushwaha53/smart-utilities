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
    <div class="cosmic-panel">
      <div class="chakra-wrap">
        <div class="ring ring-outer"></div>
        <div class="ring ring-mid"></div>
        <div class="ring ring-inner"></div>

        <!-- simple steady rotation with percent text -->
        <div class="progress" [style.--deg]="(percent*3.6)+'deg'">
          <div class="center">
            <div class="value">{{ percent }}%</div>
            <div class="label">Aligning chakras…</div>
          </div>
        </div>
      </div>
    </div>
  </div>
  `,
  styleUrls: ['./cosmic-progress.component.scss']
})
export class CosmicProgressComponent {
  loaderVisible$ = this.loader.visible$;

  // very simple “fake” progress to 90%; completes to 100% when service hides
  percent = 1;
  private raf?: number;
  private ticking = false;

  constructor(private loader: CosmicLoaderService) {
    this.loaderVisible$.subscribe(v => {
      if (v) this.start();
      else this.finish();
    });
  }

  private start() {
    this.stop();
    this.ticking = true;
    const loop = () => {
      if (!this.ticking) return;
      if (this.percent < 90) this.percent = Math.min(90, this.percent + 1); // ~60fps → ~1.5s to 90
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  private finish() {
    this.stop();
    const start = this.percent;
    const end = 100;
    const dur = 220;
    const t0 = performance.now();
    const anim = (now: number) => {
      const t = Math.min(1, (now - t0) / dur);
      this.percent = Math.round(start + (end - start) * (1 - Math.pow(1 - t, 2)));
      if (t < 1) requestAnimationFrame(anim);
      else this.percent = 1; // reset for next time
    };
    requestAnimationFrame(anim);
  }

  private stop() {
    this.ticking = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = undefined;
  }
}
