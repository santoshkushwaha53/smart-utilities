import { Component, signal, computed } from '@angular/core';
import { HoroscopeService, Period, System } from '../../services/horoscope.service';

@Component({
  selector: 'app-horoscope',
  templateUrl: './horoscope.page.html',
  styleUrls: ['./horoscope.page.scss']
})
export class HoroscopePage {
  // controls
  sign = signal('leo');
  system = signal<System>('vedic');
  period = signal<Period>('daily');
  lang = signal('en');
  date = signal<string | null>(null); // set to '2025-09-15' if you want a specific day, else null (fallback)

  // state
  loading = signal(false);
  error = signal<string | null>(null);
  row = signal<any | null>(null);        // table response (columns)
  availableDates = signal<string[]>([]); // valid_from list for daily/today/tomorrow

  periodIsDaily = computed(() => ['daily', 'today', 'tomorrow'].includes(this.period()));

  topics = ['general','love','career','money','health','relationships','numerology','lucky_number','lucky_color'];

  constructor(private api: HoroscopeService) {}

  ionViewDidEnter() {
    this.load();
    this.loadAvailable();
  }

  async load() {
    this.loading.set(true);
    this.error.set(null);
    this.row.set(null);

    this.api.getTable({
      sign: this.sign(),
      system: this.system(),
      period: this.period(),
      lang: this.lang(),
      date: this.date() || undefined
    }).subscribe({
      next: (res) => {
        this.row.set(res);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err?.error?.error || 'Failed to load');
        this.loading.set(false);
      }
    });
  }

  async loadAvailable() {
    if (!this.periodIsDaily()) {
      this.availableDates.set([]);
      return;
    }
    this.api.getAvailable({
      sign: this.sign(),
      system: this.system(),
      period: this.period(),
      lang: this.lang()
    }).subscribe({
      next: (res: any) => {
        const dates = (res.entries || []).map((e: any) => e.date).sort().reverse();
        this.availableDates.set(dates);
      },
      error: () => this.availableDates.set([])
    });
  }

  onChange() {
    // whenever filters change, fetch again
    this.load();
    this.loadAvailable();
  }

  useDate(d: string) {
    this.date.set(d);
    this.load();
  }
}
