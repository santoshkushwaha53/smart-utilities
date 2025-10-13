import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { Router } from '@angular/router';

import { AuthService } from '../../services/auth.service';
import { AuthSessionService } from '../../services/auth-session.service';
import { AppContextService } from '../../services/app-context.service';
import { addIcons } from 'ionicons';
import {
  chevronBackOutline,
  chevronForwardOutline,
  diamondOutline,
  cardOutline,
  refreshOutline,
  languageOutline,
  colorPaletteOutline,
  notificationsOutline,
  chatbubblesOutline,
  helpCircleOutline,
  informationCircleOutline,
  shieldCheckmarkOutline,
  documentTextOutline,
  logOutOutline,
  logInOutline,
  trashOutline,
  closeOutline,
  sendOutline,
} from 'ionicons/icons';

addIcons({
  chevronBackOutline,
  chevronForwardOutline,
  diamondOutline,
  cardOutline,
  refreshOutline,
  languageOutline,
  colorPaletteOutline,
  notificationsOutline,
  chatbubblesOutline,
  helpCircleOutline,
  informationCircleOutline,
  shieldCheckmarkOutline,
  documentTextOutline,
  logOutOutline,
  logInOutline,
  trashOutline,
  closeOutline,
  sendOutline,
});

// Keys that appear in your HTML as modal.<key>
type ModalName =
  | 'premium'
  | 'about'
  | 'privacy'
  | 'language'
  | 'theme'
  | 'notifications'
  | 'subscription'
  | 'faq'
  | 'terms';

@Component({
  standalone: true,
  selector: 'app-settings',
  templateUrl: './settings.page.html',
  styleUrls: ['./settings.page.scss'],
  imports: [CommonModule, FormsModule, IonicModule],
})
export class SettingsPage {
  // ----- Injected services -----
  private router = inject(Router);
  private auth = inject(AuthService);
  private session = inject(AuthSessionService, { optional: true });
  private ctx = inject(AppContextService, { optional: true });

  // ----------------- Header / account state used by HTML -----------------
  isLoggedIn = false;

  // ----------------- Modals (object with booleans as required by HTML) ---
  modal: Record<ModalName, boolean> = {
    premium: false,
    about: false,
    privacy: false,
    language: false,
    theme: false,
    notifications: false,
    subscription: false,
    faq: false,
    terms: false,
  };

  // Open/close helpers (names match your HTML)
  openModal(key: ModalName) {
    this.modal[key] = true;
  }
  closeModal(key: ModalName) {
    this.modal[key] = false;
  }

  // ----------------- Support drawer (bottom sheet) -----------------------
  supportOpen = false;
  openSupportDrawer() {
    this.supportOpen = true;
  }

  // ----------------- Notifications modal state ---------------------------
  toggles = {
    daily: true,
    weekly: true,
    mercury: true,
    moon: false,
    transit: false,
    compatibility: false,
  };
  notifyHour = 9;
  toggle(key: keyof typeof this.toggles) {
    this.toggles[key] = !this.toggles[key];
  }
  saveNotifications() {
    alert('Notification settings saved! 🔔');
    this.closeModal('notifications');
  }

  // ----------------- Language modal state --------------------------------
  selectedLanguage: 'en' | 'hi' | 'es' | 'fr' | 'de' = 'en';
  selectLanguage(code: 'en' | 'hi' | 'es' | 'fr' | 'de') {
    this.selectedLanguage = code;
  }
  saveLanguage() {
    const names = { en: 'English', hi: 'हिंदी', es: 'Español', fr: 'Français', de: 'Deutsch' } as const;
    alert(`Language changed to ${names[this.selectedLanguage]}! 🌍`);
    this.closeModal('language');
  }

  // ----------------- Theme modal state -----------------------------------
  selectedTheme: 'cosmic' | 'dark' | 'light' | 'auto' = 'cosmic';
  selectTheme(theme: 'cosmic' | 'dark' | 'light' | 'auto') {
    this.selectedTheme = theme;
  }
  saveTheme() {
    alert(`Theme changed to ${this.selectedTheme}! 🎨`);
    this.closeModal('theme');
  }

  // ----------------- Support chat in drawer ------------------------------
  messages: Array<{ role: 'user' | 'bot'; text: string }> = [
    {
      role: 'bot',
      text: `Hi! I'm here to help you with any questions about Cosmic Horoscope. How can I assist you today?`,
    },
  ];
  chatText = '';

  quick(topic: 'billing' | 'technical' | 'account' | 'privacy') {
    const map = {
      billing: 'I need help with billing',
      technical: "I'm having a technical issue",
      account: 'I have an account question',
      privacy: 'I have a privacy question',
    } as const;
    this.messages.push({ role: 'user', text: map[topic] });

    setTimeout(() => {
      const replies = {
        billing: 'Are you looking to upgrade, cancel, or need help with a charge?',
        technical: "Is it login, horoscope loading, or something else?",
        account: 'Do you want to update birth details or change settings?',
        privacy: 'Your privacy is important. What can I clarify?',
      } as const;
      this.messages.push({ role: 'bot', text: replies[topic] });
    }, 400);
  }

  send() {
    const txt = (this.chatText || '').trim();
    if (!txt) return;
    this.messages.push({ role: 'user', text: txt });
    this.chatText = '';
    setTimeout(() => {
      this.messages.push({
        role: 'bot',
        text: 'Thanks! A support specialist will reply shortly. Anything else?',
      });
    }, 600);
  }

  // ----------------- Account & subscription (used in HTML) ---------------
  toggleLogin() {
    this.isLoggedIn = !this.isLoggedIn;
  }

  restorePurchases() {
    alert(
      'Restoring purchases…\n\n✓ Premium Monthly subscription restored\n✓ Ad-free experience activated'
    );
  }

  cancelSubscription() {
    const ok = confirm(
      'Cancel Premium subscription?\nYou will keep access until the end of this billing period.'
    );
    if (ok) {
      alert('Subscription cancelled.');
      this.closeModal('subscription');
    }
  }

  switchPlan() {
    alert('Switching to yearly plan (demo).\nIntegrate your real billing flow here.');
  }

  openSystemBilling() {
    alert('Opening system billing settings… (App Store / Google Play)');
  }

  upgradeToPremium() {
    alert('Redirecting to store for Premium upgrade…');
    this.closeModal('premium');
  }

  // ----------------- Danger zone buttons in HTML -------------------------
  confirmLogout() {
    const ok = confirm('Are you sure you want to logout?');
    if (ok) this.logout();
  }

  openDeleteModal() {
    const txt = prompt(
      '⚠️ DELETE ACCOUNT\n\nThis will permanently delete your data.\n\nType "DELETE" to confirm:'
    );
    if (txt === 'DELETE') {
      alert('Account deletion initiated. You will receive a confirmation email.');
    } else if (txt !== null) {
      alert('Deletion cancelled. Please type "DELETE" exactly to confirm.');
    }
  }

  // ----------------- Navigation / existing helpers you already had -------
  goBack() {
    if (history.length > 1) history.back();
    else this.router.navigateByUrl('/home');
  }

  goLogin() {
    this.router.navigateByUrl('/login');
  }

  async logout() {
    await this.auth.logout('user-request');

    localStorage.removeItem('allow_guest_details');
    localStorage.removeItem('Reqform_Landing');
    localStorage.removeItem('guest_profile');
    localStorage.removeItem('STEP_KEY');
    localStorage.removeItem('IsGuestUser');
    localStorage.removeItem('zodiac.sign');
    localStorage.removeItem('tokenKey');

    try { this.session?.clearAll?.(); } catch {}
    try { (this.ctx as any)?.clear?.(); } catch {}

    this.router.navigateByUrl('/landing-start', { replaceUrl: true });
  }

  // ----------------- Legacy fields you had (kept to avoid breakage) ------
  currentLanguage = 'English';
  readonly languages = ['English', 'हिंदी', 'Español', 'Français', 'Deutsch'];

  theme: 'dark' | 'cosmic' = 'cosmic';
  setLanguage(lang: string) { this.currentLanguage = lang; }
  setTheme(next: 'dark' | 'cosmic') { this.theme = next; }

  notify = { daily: true, compat: true };

  appVersion = '2.1.0';
  year = new Date().getFullYear();

  confirmDelete = '';

  botMsgs: Array<{ me: boolean; text: string }> = [
    { me: false, text: `Hi! I'm here to help. What can I do for you?` },
  ];
  botText = '';

  // (Legacy demo handlers retained; not used by current HTML but harmless)
  fakeRestore() {
    this.botMsgs.push({ me: false, text: '🔄 Restoring purchases…' });
    setTimeout(() => {
      this.botMsgs.push({ me: false, text: '✅ Purchases restored. Premium re-activated.' });
    }, 1000);
  }
  confirmDeleteAccount() {
    if (this.confirmDelete === 'DELETE') {
      this.botMsgs.push({
        me: false,
        text: '🗑️ Account deletion requested. You will receive a confirmation email.',
      });
      this.confirmDelete = '';
    }
  }
  botQuick(topic: string) {
    this.botMsgs.push({ me: true, text: topic });
    setTimeout(() => {
      const replies: Record<string, string> = {
        Billing: 'Billing help: upgrade, cancel, or a charge question?',
        'Technical Issue': 'Is it login, loading horoscopes, or something else?',
        Account: 'Update birth details, change settings, or reset password?',
        Privacy: 'Your privacy matters. What can I help with?',
      };
      this.botMsgs.push({ me: false, text: replies[topic] ?? 'How can I help?' });
    }, 500);
  }
  botSend() {
    const txt = this.botText.trim();
    if (!txt) return;
    this.botMsgs.push({ me: true, text: txt });
    this.botText = '';
    setTimeout(() => {
      this.botMsgs.push({
        me: false,
        text: 'Thanks! A support specialist will reply shortly. Anything else?',
      });
    }, 800);
  }
}
