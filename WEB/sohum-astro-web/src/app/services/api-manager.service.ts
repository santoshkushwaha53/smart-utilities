import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';

export type ApiRole = 'raw-data' | 'prediction' | 'both';
export type ChatScopeId = 'love-chat' | 'career-chat' | 'general-chat';
export type FeatureScopeId =
  | 'daily-horoscope'
  | 'weekly-horoscope'
  | 'tarot'
  | 'compatibility'
  | 'numerology'
  | 'general-tools';

export interface ApiConfig {
  id: string;
  name: string;
  description: string;
  provider: string;
  enabled: boolean;
  role: ApiRole;
  allowedChats: ChatScopeId[];
  allowedFeatures: FeatureScopeId[];
  defaultForRawData: boolean;
  defaultForPredictions: boolean;
}

export interface ScopeMeta<TId> {
  id: TId;
  label: string;
  description?: string | null;
}

export interface ApiManagerConfigResponse {
  ok: boolean;
  apis: ApiConfig[];
  chatScopes: ScopeMeta<ChatScopeId>[];
  featureScopes: ScopeMeta<FeatureScopeId>[];
}

@Injectable({ providedIn: 'root' })
export class ApiManagerService {
  private http = inject(HttpClient);
  private base = `${environment.apiBase}/admin`;

  /** GET /api/admin/api-config */
  loadConfig() {
    return this.http.get<ApiManagerConfigResponse>(`${this.base}/api-config`);
  }

  /** Save ALL APIs at once (existing behaviour) */
  saveConfigAll(apis: ApiConfig[]) {
    return this.http.post<{ ok: boolean; error?: string }>(
      `${this.base}/api-config`,
      { apis }
    );
  }

  /** Save a single API card – we just send [api] to same endpoint */
  saveConfigOne(api: ApiConfig) {
    return this.http.post<{ ok: boolean; error?: string }>(
      `${this.base}/api-config`,
      { apis: [api] }
    );
  }
}
