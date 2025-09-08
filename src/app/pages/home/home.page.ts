import { Component, signal, computed,inject } from '@angular/core';
import { IonicModule } from '@ionic/angular';
import { CommonModule } from '@angular/common';
import { HttpClientModule } from '@angular/common/http';
import { addIcons } from 'ionicons';
import {
  sunnyOutline, moonOutline, trendingUpOutline, settingsOutline, diamondOutline,
  leafOutline, alertCircleOutline, starOutline, planetOutline, sparklesOutline,
  peopleOutline, bookOutline, heartOutline, briefcaseOutline
} from 'ionicons/icons';
import { Router ,RouterModule} from '@angular/router';
import { TileService, Tile } from '../../services/tile.service';
import { AuthSessionService } from '../../services/auth-session.service';
import { DockComponent } from '../../../shared/doc/dock.component';
import { HeaderComponent } from '../../../shared/doc/header.component';
type Period = 'today' | 'tomorrow' | 'week' | 'month' | 'year';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [IonicModule, CommonModule, HttpClientModule,RouterModule,DockComponent,HeaderComponent],
  templateUrl: './home.page.html',
  styleUrls: ['./home.page.scss']
})

export class HomePage {
  username: string = '';
  currentSign: string = '';
  dob: string = '';
  city: string = '';


  constructor(private tilesApi: TileService,private router: Router) {
    addIcons({
      sunnyOutline, moonOutline, trendingUpOutline, settingsOutline, diamondOutline,
      leafOutline, alertCircleOutline, starOutline, planetOutline, sparklesOutline,
      peopleOutline, bookOutline, heartOutline, briefcaseOutline
    });
  const session = inject(AuthSessionService);
  const profile   = session.profile(); // sync read
  
    if (profile) {
      this.username = profile.first_name || '';
      this.currentSign    = profile.zodiac_sign || '';
      this.dob       = profile.date_of_birth || '';
      this.city      = profile.city || '';
    }
  }


  period = signal<Period>('today');

  // Data from API (or fallback) as an observable
  tiles$ = this.tilesApi.getTiles();

  // Popover state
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

  bgStyle(src?: string | null) { return src ? { 'background-image': `url("${src}")` } : {}; }

  // ----- existing logic below (unchanged) -----
  private copy: Record<Period, string> = {
    today:    'Today is a good day—conversations flow and small wins stack up.',
    tomorrow: 'Patience pays off tomorrow. Tie up loose ends and prep for a push.',
    week:     'A balanced week ahead. Mid-week clarity helps you choose wisely.',
    month:    'This month favors growth and new habits. Start small, stay steady.',
    year:     'A defining year—consistency turns potential into momentum.'
  };
goToAdvice() 
{ this.router.navigateByUrl('/ai-advice'); }
  prediction = computed(() => this.copy[this.period()]);

  rangeLabel = computed(() => {
    const now = new Date();
    switch (this.period()) {
      case 'today':
        return new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' }).format(now);
      case 'tomorrow': {
        const d = new Date(now); d.setDate(d.getDate() + 1);
        return new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' }).format(d);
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

  setPeriod(v: Period) { this.period.set(v); }

  titleFor(p: Period) {
    switch (p) {
      case 'today': return 'Your Horoscope Today';
      case 'tomorrow': return 'Your Horoscope Tomorrow';
      case 'week': return 'This Week’s Horoscope';
      case 'month': return 'This Month’s Horoscope';
      case 'year': return 'Your Year Ahead';
    }
  }
}
