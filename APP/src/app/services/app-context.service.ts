import { Injectable, computed, signal } from '@angular/core';
import type { ProfileRow } from '../db/db.service';

export type ToolMeta = { id: string; name: string; emoji: string; color: string };

@Injectable({ providedIn: 'root' })
export class AppContextService {
  // ---- Header signals ----
  username = signal<string>(''); // default filled by hydrate()
  sun      = signal<string>(''); // zodiac (sun)
  moon     = signal<string>(''); // optional
  rising   = signal<string>(''); // optional

  // Header links
  settingsLink = signal<string>('/settings');
  premiumLink  = signal<string>('/premium');

  // Selected AI tool
  currentTool  = signal<ToolMeta | null>(null);

  constructor() {
    this.hydrate(); // try to load header from stored session/profile
  }

  // ---------- Public API kept the same ----------
  setUserProfile(p: { username?: string; sun?: string; moon?: string; rising?: string }) {
    if (p.username != null) this.username.set(p.username);
    if (p.sun != null)      this.sun.set(p.sun);
    if (p.moon != null)     this.moon.set(p.moon);
    if (p.rising != null)   this.rising.set(p.rising);
  }

  setLinks(links: { settingsLink?: string; premiumLink?: string }) {
    if (links.settingsLink) this.settingsLink.set(links.settingsLink);
    if (links.premiumLink)  this.premiumLink.set(links.premiumLink);
  }

  setTool(tool: ToolMeta | null) { this.currentTool.set(tool); }

  headerModel = computed(() => ({
    username: this.username(),
    sun: this.sun() || '—',
    moon: this.moon() || '—',
    rising: this.rising() || '—',
    settingsLink: this.settingsLink(),
    premiumLink: this.premiumLink(),
    tool: this.currentTool(),
  }));

  // ---------- Helpers ----------

  private titleCase(s?: string | null) {
    if (!s) return '';
    return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
  }

  /**
   * Unified updater used by pages after loading/saving a profile.
   * Accepts either your ProfileRow or a light subset (non-breaking).
   */
  updateFromProfile(
  profile: Partial<ProfileRow> | {
    firstName?: string | null;
    first_name?: string | null;
    lastName?: string | null;
    last_name?: string | null;
    email?: string | null;
    zodiac?: string | null;
    zodiac_sign?: string | null;
    moon_sign?: string | null;
    rising_sign?: string | null;
    moon?: string | null;
    rising?: string | null;
    isGuest?: boolean;
  } | null | undefined
): void {
  if (!profile) {
    this.setUserProfile({ username: 'Guest', sun: '—', moon: '—', rising: '—' });
    return;
  }

  // 👇 read first name from BOTH camelCase and snake_case
  const firstName =
    (profile as any).firstName ??
    (profile as any).first_name ??
    '';

  const lastName =
    (profile as any).lastName ??
    (profile as any).last_name ??
    '';

  const email = ((profile as any).email || '').trim();
  const isGuest = !email; // if no email in session → treat as guest

  // Username: first + last → name → email prefix → Guest
  const username =
    [firstName, lastName].filter(Boolean).join(' ').trim()
    || (profile as any).name
    || (email ? email.split('@')[0] : '')
    || 'Guest';

  this.username.set(username);

  // Sun sign from either `zodiac` or `zodiac_sign`
  const sun =
    (profile as any).zodiac ??
    (profile as any).zodiac_sign ??
    '';
  this.sun.set(this.titleCase(sun) || '');

  // Optional moon / rising
  const moon =
    (profile as any).moon_sign ??
    (profile as any).moon ??
    '';
  const rising =
    (profile as any).rising_sign ??
    (profile as any).rising ??
    '';

  if (moon)   this.moon.set(this.titleCase(moon));
  if (rising) this.rising.set(this.titleCase(rising));

  // (optional) you can store isGuest in a signal if you want later
}


  /**
   * Best-effort header hydration at app start.
   * Reads from localStorage keys you already use.
   */
  hydrate(): void {
    try {
      // 1) guest profile cache (if you store one)
      const guestRaw = localStorage.getItem('guest_profile');
      if (guestRaw) {
        this.updateFromProfile(JSON.parse(guestRaw));
        return;
      }

      // 2) current user snapshot from AuthService
      const sessionRaw = localStorage.getItem('current_user_v1');
      if (sessionRaw) {
        const cu = JSON.parse(sessionRaw);
        this.updateFromProfile(cu?.profile || cu);
        return;
      }
      // else leave defaults
    } catch {
      // ignore JSON errors
    }
  }
  clearHeader() {
  this.username.set('-');
  this.sun.set('—');
  this.moon.set('—');
  this.rising.set('—');
  this.currentTool.set(null);
}
}
