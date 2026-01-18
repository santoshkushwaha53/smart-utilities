import { Injectable } from '@angular/core';
import { environment } from '../../environments/environment';
export type UserSettingsServer = {
  userId: string;
  language?: string | null;
  theme?: string | null;
  birthChart?: string | null;
  notifications?: any | null;
  version?: number | null;
  updatedAt?: string | null;
};

@Injectable({ providedIn: 'root' })
export class UserSettingsService {
  private base = environment.apiBase; 

  private getToken(): string {
    return (localStorage.getItem('auth_token') || '').trim();
  }

  async getMeSettings(): Promise<UserSettingsServer> {
    const token = this.getToken();
    if (!token) throw new Error('Missing auth token');

    const resp = await fetch(`${this.base}/me/settings`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });

    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.ok) throw new Error(data?.error || 'settings_get_failed');
    return data.settings as UserSettingsServer;
  }

  async patchMeSettings(clientVersion: number | null, patch: any): Promise<UserSettingsServer> {
    const token = this.getToken();
    if (!token) throw new Error('Missing auth token');

    const resp = await fetch(`${this.base}/me/settings`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ clientVersion: clientVersion ?? 0, patch }),
    });

    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.ok) throw new Error(data?.error || 'settings_patch_failed');
    return data.settings as UserSettingsServer;
  }
}
