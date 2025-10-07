import { Component, effect, signal, inject,CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import {
  IonContent, IonHeader, IonToolbar, IonTitle, IonButtons, IonBackButton,
  IonSegment, IonSegmentButton, IonLabel, IonSpinner
} from '@ionic/angular/standalone';
import { ActivatedRoute } from '@angular/router';
import { CommonModule } from '@angular/common';
import { HoroscopeApiService, HoroscopeBundle } from '../../../services/horoscope-api';
import { ZODIAC } from '../../../data/zodiac';
import { DockComponent } from '../../../../shared/doc/dock.component';
type Period = 'today' | 'tomorrow' | 'weekly' | 'monthly' | 'yearly';

@Component({
  standalone: true,
  selector: 'app-zodiac-detail',
  imports: [
    CommonModule,
    IonContent, IonHeader, IonToolbar, IonTitle, IonButtons, IonBackButton,
    IonSegment, IonSegmentButton, IonLabel, IonSpinner,DockComponent
  ],
  templateUrl: './zodiac-detail.page.html',
  styleUrls: ['./zodiac-detail.page.scss'],
  schemas: [CUSTOM_ELEMENTS_SCHEMA], // optional when IonicModule is present; helpful for custom elements
})
export class ZodiacDetailPage {
  private route = inject(ActivatedRoute);
  private api = inject(HoroscopeApiService);

  // state
  signKey = signal<string>('aries');   // route param (lowercase)
  signName = signal<string>('Aries');  // pretty name
  period   = signal<Period>('today');  // default tab
  bundle   = signal<HoroscopeBundle | null>(null);

  constructor() {
    effect(() => {
      const key = (this.route.snapshot.paramMap.get('sign') || 'aries').toLowerCase();
      this.signKey.set(key);
      const found = ZODIAC.find(z => z.key === key);
      this.signName.set(found?.name ?? key);
      this.fetch();
    });
  }

  onPeriod(ev: CustomEvent) {
    const val = (ev?.detail as any)?.value as Period;
    this.period.set(val ?? 'today');
  }

  periodLabel() {
    const p = this.period();
    switch (p) {
      case 'today':    return 'Today';
      case 'tomorrow': return 'Tomorrow';
      case 'weekly':   return 'Week';
      case 'monthly':  return 'Month';
      case 'yearly':   return 'Year';
    }
  }

  // If your API doesn’t return "tomorrow", we’ll fall back to "daily".
  textForPeriod() {
    const b = this.bundle();
    if (!b) return '';
    switch (this.period()) {
      case 'today':    return b.daily;
      case 'tomorrow': return (b as any).tomorrow ?? b.daily;
      case 'weekly':   return b.weekly;
      case 'monthly':  return b.monthly;
      case 'yearly':   return b.yearly;
    }
  }

  private fetch() {
    this.bundle.set(null);
    this.api.getBundle(this.signKey()).subscribe(res => this.bundle.set(res));
  }

  // icon path for hero
  iconUrl() { return `assets/icon/${this.signName()}.png`; }
}
