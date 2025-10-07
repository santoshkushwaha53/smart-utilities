import { Component } from '@angular/core';
import {
  IonContent, IonGrid, IonRow, IonCol,
  IonCard, IonIcon, IonButton
} from '@ionic/angular/standalone';
import { Router } from '@angular/router';
import { NgFor, NgIf } from '@angular/common';
import { DockComponent } from '../../../shared/doc/dock.component';
import { HeaderComponent } from '../../../shared/doc/header.component';
import { BackgroundEffectsComponent } from 'src/shared/background-effects/background-effects.component';
type MenuItem = {
  label: string;
  icon: string;
  route?: string;
  badge?: string;
  desc?: string;     // optional short description for right side
};

@Component({
  selector: 'app-quick-menu',
  standalone: true,
  imports: [
    IonContent, IonGrid, IonRow, IonCol, IonCard, IonIcon, IonButton,
    NgFor, NgIf, DockComponent, HeaderComponent, BackgroundEffectsComponent
  ],
  templateUrl: './quick-menu.page.html',
  styleUrls: ['./quick-menu.page.scss']
})
export class QuickMenuPage {
  showAll = false;

  items: MenuItem[] = [
    { label: 'Daily Tips',     icon: 'bulb-outline',           route: '/tips',       desc: 'Personalized guidance powered by your stars.' },
    { label: 'Mindfulness',    icon: 'leaf-outline',           route: '/mind',       desc: 'Breath, calm, and mantras aligned to your sign.' },
    { label: 'Do / Don’t',     icon: 'checkmark-done-outline', route: '/dos',        desc: 'What to embrace and avoid today.' },
    { label: 'Lucky Today',    icon: 'star-outline',           route: '/lucky',      desc: 'Lucky time, color, number and charm.' },
    { label: 'Planner',        icon: 'calendar-outline',       route: '/planner',    desc: 'Plan your day with cosmic timing.' },
    { label: 'Compatibility',  icon: 'people-outline',         route: '/compat',     desc: 'Match by zodiac, birth, or Astro ID.' },

    { label: 'Love',           icon: 'heart-outline',          route: '/love',       desc: 'Attraction, chemistry, and bonding insights.' },
    { label: 'Career',         icon: 'briefcase-outline',      route: '/career',     desc: 'Opportunities and growth windows.' },
    { label: 'Finance',        icon: 'cash-outline',           route: '/finance',    desc: 'Money flow and risk signals.' },
    { label: 'Health',         icon: 'medkit-outline',         route: '/health',     desc: 'Vitality, rest, and recovery cues.' },
    { label: 'Birth Chart',    icon: 'planet-outline',         route: '/chart',      desc: 'Your natal blueprint with planet strengths.' },
    { label: 'Transits',       icon: 'compass-outline',        route: '/transits',   desc: 'Current planetary effects on you.' },
    { label: 'Tarot',          icon: 'layers-outline',         route: '/tarot',      desc: 'Draw cards and reveal messages.' },
    { label: 'Numerology',     icon: 'calculator-outline',     route: '/numbers',    desc: 'Name and date vibrations decoded.' },
    { label: 'Panchang',       icon: 'moon-outline',           route: '/panchang',   desc: 'Tithi, Nakshatra, Yoga, and more.' },
    { label: 'Festivals',      icon: 'sparkles-outline',       route: '/festivals',  desc: 'Auspicious days and rituals.' },
    { label: 'AI Chat',        icon: 'chatbubbles-outline',    route: '/ask',        desc: 'Ask the cosmos anything.', badge: 'AI' },
    { label: 'Journal',        icon: 'book-outline',           route: '/journal',    desc: 'Reflect with celestial prompts.' },
    { label: 'Favorites',      icon: 'bookmark-outline',       route: '/fav',        desc: 'Quick access to saved insights.' },
    { label: 'Settings',       icon: 'settings-outline',       route: '/settings',   desc: 'Themes, privacy, notifications.' }
  ];

  constructor(private router: Router) {}

  get itemsToShow(): MenuItem[] { return this.showAll ? this.items : this.items.slice(0, 6); }
  toggleAll() { this.showAll = !this.showAll; }
  go(i: MenuItem) { if (i.route) this.router.navigateByUrl(i.route); }
  trackByLabel = (_: number, i: MenuItem) => i.label;
}
