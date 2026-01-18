import { Component } from '@angular/core';
import {
  IonContent, IonGrid, IonRow, IonCol,
  IonCard, IonIcon, IonButton, IonModal, IonToast
} from '@ionic/angular/standalone';
import { Router } from '@angular/router';
import { NgFor, NgIf, NgClass } from '@angular/common';

import { DockComponent } from '../../../shared/doc/dock.component';
import { HeaderComponent } from '../../../shared/doc/header.component';
import { BackgroundEffectsComponent } from 'src/shared/background-effects/background-effects.component';

/* 👇 Ionicons: import addIcons + every icon you reference */
import { addIcons } from 'ionicons';
import {
  bulbOutline,
  leafOutline,
  checkmarkDoneOutline,
  starOutline,
  calendarOutline,
  peopleOutline,
  chatbubblesOutline,
  planetOutline,
  compassOutline,
  layersOutline,
  calculatorOutline,
  moonOutline,
  timeOutline,
  sparklesOutline,
  bookOutline,
  bookmarkOutline,
  settingsOutline,
  informationCircleOutline,
  chevronForwardOutline,
  chevronBackOutline,
  lockClosedOutline,
  shieldCheckmarkOutline,
  flashOutline,
  trailSignOutline,
  sunnyOutline,
  trendingUpOutline
} from 'ionicons/icons';

type MenuItem = {
  label: string;
  icon: string;
  route?: string;
  badge?: string;
  desc?: string;
  theme?:
    | 'teal' | 'azure' | 'violet' | 'rose' | 'gold'
    | 'emerald' | 'plum' | 'fire' | 'moon' | 'indigo';
  points?: number;
  requiresAuth?: boolean;
};

@Component({
  selector: 'app-quick-menu',
  standalone: true,
  imports: [
    IonContent, IonGrid, IonRow, IonCol, IonCard, IonIcon, IonButton, IonModal, IonToast,
    NgFor, NgIf, NgClass,
    DockComponent, HeaderComponent, BackgroundEffectsComponent
  ],
  templateUrl: './quick-menu.page.html',
  styleUrls: ['./quick-menu.page.scss']
})
export class QuickMenuPage {
  /* … your items, state, and methods stay unchanged … */

  constructor(private router: Router) {
    /* 🔧 Register all icons used on this page (and header) */
    addIcons({
      'bulb-outline': bulbOutline,
      'leaf-outline': leafOutline,
      'checkmark-done-outline': checkmarkDoneOutline,
      'star-outline': starOutline,
      'calendar-outline': calendarOutline,
      'people-outline': peopleOutline,
      'chatbubbles-outline': chatbubblesOutline,
      'planet-outline': planetOutline,
      'compass-outline': compassOutline,
      'layers-outline': layersOutline,
      'calculator-outline': calculatorOutline,
      'moon-outline': moonOutline,
      'time-outline': timeOutline,
      'sparkles-outline': sparklesOutline,
      'book-outline': bookOutline,
      'bookmark-outline': bookmarkOutline,
      'settings-outline': settingsOutline,
      'information-circle-outline': informationCircleOutline,
      'chevron-forward-outline': chevronForwardOutline,
      'chevron-back-outline': chevronBackOutline,
      'lock-closed-outline': lockClosedOutline,
      'shield-checkmark-outline': shieldCheckmarkOutline,
      'flash-outline': flashOutline,
      'trail-sign-outline': trailSignOutline,
      'sunny-outline': sunnyOutline,
      'trending-up-outline': trendingUpOutline
    });
  }
  // ===== Menu: common + futuristic for AI horoscope =====
  items: MenuItem[] = [
    { label: 'Daily Tips',        icon: 'bulb-outline',           route: '/tips',        desc: 'Personalized guidance powered by your stars.', theme: 'azure' },
    { label: 'Mindfulness',       icon: 'leaf-outline',           route: '/mind',        desc: 'Breath, calm, and mantras aligned to your sign.', theme: 'emerald' },
    { label: 'Do / Don’t',        icon: 'checkmark-done-outline', route: '/dos',         desc: 'What to embrace and avoid today.', theme: 'teal' },
    { label: 'Lucky Today',       icon: 'star-outline',           route: '/lucky',       desc: 'Lucky time, color, number and charm.', theme: 'plum' },
    { label: 'Planner',           icon: 'calendar-outline',       route: '/planner',     desc: 'Plan your day with cosmic timing.', theme: 'moon' },

    { label: 'Compatibility 360', icon: 'people-outline',         route: '/compat',      desc: 'Match by zodiac, birth & AI chemistry.', theme: 'rose' },
    { label: 'AI Cosmic Chat',    icon: 'chatbubbles-outline',    route: '/ask',         desc: 'Ask the cosmos anything.', theme: 'violet', badge: 'AI' },
    { label: 'Birth Chart',       icon: 'planet-outline',         route: '/birth-chart-viewer',       desc: 'Natal blueprint with planet strengths.', theme: 'indigo' },
    { label: 'Transits Radar',    icon: 'compass-outline',        route: '/transits',    desc: 'Live planetary effects & alerts.', theme: 'azure' },
    { label: 'Tarot (AI)',        icon: 'layers-outline',         route: '/tarot',       desc: 'Cards + AI interpretations.', theme: 'plum', badge: 'AI' },
    { label: 'Numerology Pro',    icon: 'calculator-outline',     route: '/numbers',     desc: 'Name & date vibrations decoded.', theme: 'gold' },
    { label: 'Panchang',          icon: 'moon-outline',           route: '/panchang',    desc: 'Tithi, Nakshatra, Yoga, and more.', theme: 'moon' },
    { label: 'Muhurat Finder',    icon: 'time-outline',           route: '/muhurat',     desc: 'Find auspicious start times.', theme: 'emerald' },
    { label: 'Remedy Advisor',    icon: 'sparkles-outline',       route: '/remedies',    desc: 'Gems, mantras & actions that help.', theme: 'teal' },
    { label: 'Karmic Patterns',   icon: 'trail-sign-outline',     route: '/karmic',      desc: 'Past-life & karmic themes (beta).', theme: 'violet', badge: 'Beta' },

    // Auth-heavy features (prompt instead of hard redirect)
    { label: 'Journal',           icon: 'book-outline',           route: '/journal',     desc: 'Reflect with celestial prompts.', theme: 'indigo', requiresAuth: true },
    { label: 'Favorites',         icon: 'bookmark-outline',       route: '/fav',         desc: 'Quick access to saved insights.', theme: 'gold', requiresAuth: true },
    { label: 'Settings',          icon: 'settings-outline',       route: '/settings',    desc: 'Themes, privacy, notifications.', theme: 'fire', requiresAuth: true }
  ];

  // Modal/toast state
  infoOpen = false;
  selected: MenuItem | null = null;

  loginPromptOpen = false;
  pendingRoute: string | null = null;

  toastOpen = false;
  toastMsg = '';



  // ===== Navigation with soft auth handling =====
  async go(i: MenuItem) {
    // If feature needs auth and user isn't signed in, show a friendly prompt.
    if (i.requiresAuth && !this.isAuthed()) {
      this.pendingRoute = i.route || null;
      this.loginPromptOpen = true;
      return;
    }

    // Navigate as usual; if route missing, show a toast (don’t bounce to Login).
    if (i.route) {
      try {
        const ok = await this.router.navigateByUrl(i.route);
        if (!ok) this.safeToast('Coming soon ✨');
      } catch {
        this.safeToast('Coming soon ✨');
      }
    }
  }

  openInfo(i: MenuItem, ev: Event) {
    ev.stopPropagation();
    this.selected = i;
    this.infoOpen = true;
  }
  closeInfo() { this.infoOpen = false; this.selected = null; }

  goToSubs() { this.router.navigateByUrl('/subscriptions'); this.closeInfo(); }

  proceedGuest() {
    // Preview path = same route if it exists, otherwise just close.
    this.loginPromptOpen = false;
    if (this.pendingRoute) this.router.navigateByUrl(this.pendingRoute);
    this.pendingRoute = null;
  }
  goLogin() {
    const next = encodeURIComponent(this.pendingRoute || '/home');
    this.loginPromptOpen = false;
    this.router.navigateByUrl(`/login?next=${next}`);
    this.pendingRoute = null;
  }

  trackByLabel = (_: number, i: MenuItem) => i.label;

  // ===== Helpers =====
  private isAuthed(): boolean {
    try {
      const t = localStorage.getItem('token') || localStorage.getItem('auth_token');
      if (t && t.length > 12) return true;
      const v = localStorage.getItem('current_user_v1');
      if (v) { const obj = JSON.parse(v); if (obj?.token) return true; }
    } catch { /* ignore */ }
    return false;
  }
  private safeToast(msg: string) { this.toastMsg = msg; this.toastOpen = true; }
}
