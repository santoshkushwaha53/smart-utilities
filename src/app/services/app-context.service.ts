import { Injectable, computed, signal } from '@angular/core';

export type ToolMeta = { id: string; name: string; emoji: string; color: string };

@Injectable({ providedIn: 'root' })
export class AppContextService {
  // ---- User/profile bits shown in the header ----
  username = signal<string>('Santosh');
  sun      = signal<string>('Leo');
  moon     = signal<string>('Pisces');
  rising   = signal<string>('Taurus');

  // Header links (so the header handles its own navigation)
  settingsLink = signal<string>('/settings');
  premiumLink  = signal<string>('/premium');

  // Currently selected AI tool (used by AI pages, but OK to live here)
  currentTool  = signal<ToolMeta | null>(null);

  // Convenience setters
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

  // Optional: one computed you can read anywhere
  headerModel = computed(() => ({
    username: this.username(),
    sun: this.sun(),
    moon: this.moon(),
    rising: this.rising(),
    settingsLink: this.settingsLink(),
    premiumLink: this.premiumLink(),
    tool: this.currentTool(),
  }));
}
