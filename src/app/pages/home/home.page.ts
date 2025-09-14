import { Component, signal, computed, inject } from '@angular/core';
import { IonicModule } from '@ionic/angular';
import { CommonModule } from '@angular/common';
import { HttpClientModule, HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { addIcons } from 'ionicons';
import {
  sunnyOutline, moonOutline, trendingUpOutline, settingsOutline, diamondOutline,
  leafOutline, alertCircleOutline, starOutline, planetOutline, sparklesOutline,
  peopleOutline, bookOutline, heartOutline, briefcaseOutline
} from 'ionicons/icons';
import { Router ,RouterModule, ActivatedRoute } from '@angular/router';
import { TileService, Tile } from '../../services/tile.service';
import { AuthSessionService } from '../../services/auth-session.service';
import { DockComponent } from '../../../shared/doc/dock.component';
import { HeaderComponent } from '../../../shared/doc/header.component';

type Period = 'today' | 'tomorrow' | 'week' | 'month' | 'year';
type Day = 'yesterday' | 'today' | 'tomorrow';
type Provider = 'aztro' | 'horoscope-app' | 'ohmanda';

interface DailyResponse {
  provider: Provider;
  sign: string;
  day: Day;
  text: string;
  mood: string | null;
  color: string | null;
  compatibility: string | null;
  lucky_number: string | null;
  lucky_time: string | null;
  date_range: string | null;
  current_date: string | null;
  cache?: 'miss'|'fresh'|'refreshed'|'stale';
  note?: string;
}

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [IonicModule, CommonModule, HttpClientModule,RouterModule,DockComponent,HeaderComponent],
  templateUrl: './home.page.html',
  styleUrls: ['./home.page.scss']
})
export class HomePage {
  username: string = '';
  currentSign: string = '';   // Title Case for images (e.g. "Leo")
  dob: string = '';
  city: string = '';

  constructor(private tilesApi: TileService, private router: Router) {
    addIcons({
      sunnyOutline, moonOutline, trendingUpOutline, settingsOutline, diamondOutline,
      leafOutline, alertCircleOutline, starOutline, planetOutline, sparklesOutline,
      peopleOutline, bookOutline, heartOutline, briefcaseOutline
    });

    const session = inject(AuthSessionService);
    const profile   = session.profile(); // sync read
    if (profile) {
      this.username   = profile.first_name || '';
      this.currentSign = this.titleCaseSign(profile.zodiac_sign || 'Leo'); // Title Case for assets
      this.dob        = profile.date_of_birth || '';
      this.city       = profile.city || '';
    }

    // override with ?sign= or last saved
    const qpSign = this.route.snapshot.queryParamMap.get('sign');
    const lsSign = !qpSign ? (localStorage.getItem('zodiac.sign') || '') : '';
    const chosen = qpSign || lsSign || this.currentSign || 'Leo';
    this.currentSign = this.titleCaseSign(chosen);
    try { localStorage.setItem('zodiac.sign', this.currentSign); } catch {}

    // watch for later ?sign= changes (Ionic keeps the page alive)
    this.route.queryParamMap.subscribe(pm => {
      const s = pm.get('sign');
      if (s) {
        this.currentSign = this.titleCaseSign(s);
        try { localStorage.setItem('zodiac.sign', this.currentSign); } catch {}
        this.refreshDaily(); // reload for new sign
      }
    });

    // initial API fetch
    this.refreshDaily();
  }

  private http = inject(HttpClient);
  private route = inject(ActivatedRoute);
  private apiBase = 'http://localhost:4000/api'; // move to environments when ready

  period = signal<Period>('today');

  // API state for daily tabs
  private todayData = signal<DailyResponse | null>(null);
  private tomorrowData = signal<DailyResponse | null>(null);

  // Data from API (or fallback) as an observable (kept)
  tiles$ = this.tilesApi.getTiles();

  // Popover state (kept)
  isPopoverOpen = false;
  popoverEvent: any;
  tipTitle = '';
  tipBody  = '';

  openTip(t: Tile, ev: Event) {
    this.tipTitle = t.title;
    this.tipBody  = t.tip || 'You are doing good ✨';
    this.popoverEvent = ev;
    this.isPopoverOpen = true;
  }

  // FIX: safe css string (kept behavior)
  bgStyle(src?: string | null) { return src ? { 'background-image': 'url("' + src + '")' } : {}; }

  // ----- existing logic below (kept) -----
  private copy: Record<Period, string> = {
    today:    'Today is a good day—conversations flow and small wins stack up.',
    tomorrow: 'Patience pays off tomorrow. Tie up loose ends and prep for a push.',
    week:     'A balanced week ahead. Mid-week clarity helps you choose wisely.',
    month:    'This month favors growth and new habits. Start small, stay steady.',
    year:     'A defining year—consistency turns potential into momentum.'
  };

  goToAdvice() { this.router.navigateByUrl('/ai-advice'); }

  // OVERLAY: prefer API text for today/tomorrow when present, else your copy
  prediction = computed(() => {
    const p = this.period();
    if (p === 'today')    return this.todayData()?.text    || this.copy.today;
    if (p === 'tomorrow') return this.tomorrowData()?.text || this.copy.tomorrow;
    return this.copy[p];
  });

  rangeLabel = computed(() => {
    const now = new Date();
    switch (this.period()) {
      case 'today': {
        const d = this.todayData();
        if (d?.current_date) return d.date_range ? `${d.current_date} (${d.date_range})` : d.current_date;
        return new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' }).format(now);
      }
      case 'tomorrow': {
        const d = this.tomorrowData();
        if (d?.current_date) return d.date_range ? `${d.current_date} (${d.date_range})` : d.current_date;
        const dt = new Date(now); dt.setDate(dt.getDate() + 1);
        return new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' }).format(dt);
      }
      case 'week': {
        const start = new Date(now); start.setDate(start.getDate() - start.getDay());
        const end = new Date(start); end.setDate(start.getDate() + 6);
        const fmt = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
        return `${fmt.format(start)} – ${fmt.format(end)}`;
      }
      case 'month':
        return new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(now);
      case 'year':
        return new Intl.DateTimeFormat(undefined, { year: 'numeric' }).format(now);
    }
  });

  setPeriod(v: Period) {
    this.period.set(v);
    // lazy fetch when switching tabs
    if (v === 'today' && !this.todayData()) this.loadDaily('today');
    if (v === 'tomorrow' && !this.tomorrowData()) this.loadDaily('tomorrow');
  }

  titleFor(p: Period) {
    switch (p) {
      case 'today': return 'Your Horoscope Today';
      case 'tomorrow': return 'Your Horoscope Tomorrow';
      case 'week': return 'This Week’s Horoscope';
      case 'month': return 'This Month’s Horoscope';
      case 'year': return 'Your Year Ahead';
    }
  }

  // ====== NEW: tiny helpers (don’t affect your other logic) ======
  private titleCaseSign(s: string) {
    s = String(s || '');
    return s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : '';
  }
  private apiSignLower(): string {
    // use Title Case for UI/images, lower for API calls
    return (this.currentSign || 'Leo').toLowerCase();
  }

  // Exposed to template for optional extras & chip
  activeDaily = () => (this.period() === 'today' ? this.todayData() : this.period() === 'tomorrow' ? this.tomorrowData() : null);

  private async refreshDaily() {
    const sign = this.apiSignLower();
    await Promise.all([this.loadDaily('today', sign), this.loadDaily('tomorrow', sign)]);
  }

  private async loadDaily(day: Day, signArg?: string) {
    const sign = (signArg || this.apiSignLower());

    // 1) main call (server handles caching + fallbacks)
    let main = await this.fetchDaily(sign, day);

    // 2) light enrichment on the client:
    // if extras missing, try Aztro; if text missing, try Ohmanda
    const missingExtras = !main.mood && !main.color && !main.lucky_number && !main.lucky_time && !main.compatibility;
    const textMissing = !main.text || !main.text.trim();

    if (missingExtras) {
      const az = await this.fetchDaily(sign, day, 'aztro', true).catch(() => null);
      if (az) main = this.mergeBest(main, az);
    }
    if (textMissing) {
      const oh = await this.fetchDaily(sign, day, 'ohmanda,horoscope-app', true).catch(() => null);
      if (oh) main = this.mergeBest(main, oh);
    }

    if (day === 'today') this.todayData.set(main);
    else this.tomorrowData.set(main);
  }

  private async fetchDaily(sign: string, day: Day, prefer?: string, quiet = false): Promise<DailyResponse> {
    let params = new HttpParams().set('sign', sign).set('day', day);
    if (prefer) params = params.set('prefer', prefer);
    const url = `${this.apiBase}/horoscope/daily`;
    try {
      return await firstValueFrom(this.http.get<DailyResponse>(url, { params }));
    } catch (e) {
      if (!quiet) throw e;
      throw e;
    }
  }

  private mergeBest(a: DailyResponse, b?: DailyResponse | null): DailyResponse {
    if (!b) return a;
    return {
      ...a,
      text: (a.text && a.text.trim()) ? a.text : (b.text || a.text),
      mood: a.mood ?? b.mood ?? null,
      color: a.color ?? b.color ?? null,
      compatibility: a.compatibility ?? b.compatibility ?? null,
      lucky_number: a.lucky_number ?? b.lucky_number ?? null,
      lucky_time: a.lucky_time ?? b.lucky_time ?? null,
      date_range: a.date_range ?? b.date_range ?? null,
      current_date: a.current_date ?? b.current_date ?? null,
    };
  }
  
}
