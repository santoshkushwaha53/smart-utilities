// src/app/pages/data-protection/data-protection.component.ts
import { Component, inject } from '@angular/core';
import { CommonModule, Location } from '@angular/common';
import { RouterModule } from '@angular/router';
import { SkyLayerComponent } from '../../shared/sky-layer/sky-layer.component';
import { SkyFxLayerComponent } from '../../shared//sky-fx/sky-fx.component';
@Component({
  selector: 'app-data-protection',
  standalone: true,
  imports: [CommonModule, RouterModule,SkyLayerComponent,SkyFxLayerComponent],
  templateUrl: './data-protection.component.html',
  styleUrls: ['./data-protection.component.scss'],
})
export class DataProtectionComponent {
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
