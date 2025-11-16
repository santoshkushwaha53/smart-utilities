// src/app/pages/cookie-policy/cookie-policy.component.ts
import { Component, inject } from '@angular/core';
import { CommonModule, Location } from '@angular/common';
import { RouterModule } from '@angular/router';
import { SkyLayerComponent } from '../../shared/sky-layer/sky-layer.component';
import { SkyFxLayerComponent } from '../../shared//sky-fx/sky-fx.component';
@Component({
  selector: 'app-cookie-policy',
  standalone: true,
  imports: [CommonModule, RouterModule,SkyLayerComponent,SkyFxLayerComponent],
  templateUrl: './cookie-policy.component.html',
  styleUrls: ['./cookie-policy.component.scss'],
})
export class CookiePolicyComponent {
  readonly appName = 'SohumAstroAI';
  readonly lastUpdated = '13 November 2025';

  private location = inject(Location);

  scrollTo(id: string) {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  goBack() {
    this.location.back();
  }
}
