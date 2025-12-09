import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  ApiManagerService,
  ApiConfig,
  ApiRole,
  ChatScopeId,
  FeatureScopeId,
  ScopeMeta,
} from '../../services/api-manager.service';

/** Local UI type (adds flags only for frontend use) */
type UiApiConfig = ApiConfig & {
  isNew?: boolean;
  dirty?: boolean;
};

@Component({
  standalone: true,
  selector: 'app-api-manager',
  templateUrl: './api-manager.page.html',
  styleUrls: ['./api-manager.page.scss'],
  imports: [CommonModule, FormsModule],
})
export class ApiManagerPage implements OnInit {
  constructor(
    private router: Router,
    private apiManager: ApiManagerService
  ) {}

  loading = false;
  error: string | null = null;
  saving = false;
  savingId: string | null = null;

  chatScopes: ScopeMeta<ChatScopeId>[] = [];
  featureScopes: ScopeMeta<FeatureScopeId>[] = [];
  apis: UiApiConfig[] = [];

  ngOnInit(): void {
    this.fetchConfig();
  }

  private fetchConfig() {
    this.loading = true;
    this.error = null;

    this.apiManager.loadConfig().subscribe({
      next: (res) => {
        console.log('[API-MANAGER] loadConfig response', res);

        if (!res || res.ok === false) {
          this.error =
            (res as any)?.error || 'Failed to load configuration.';
          this.loading = false;
          return;
        }

        this.apis = (res.apis ?? []).map((a) => ({
          ...a,
          allowedChats: Array.isArray(a.allowedChats) ? a.allowedChats : [],
          allowedFeatures: Array.isArray(a.allowedFeatures) ? a.allowedFeatures : [],
          isNew: false,
          dirty: false,
        }));

        this.chatScopes = res.chatScopes ?? [];
        this.featureScopes = res.featureScopes ?? [];
        this.loading = false;
      },
      error: (err) => {
        console.error('[API-MANAGER] loadConfig error', err);
        this.error = 'Could not load API configuration.';
        this.loading = false;
      },
    });
  }

  /* ---------- create / edit helpers ---------- */

  addApi() {
    const newApi: UiApiConfig = {
      id: '',
      name: '',
      description: '',
      provider: '',
      enabled: true,
      role: 'raw-data',
      allowedChats: [],
      allowedFeatures: [],
      defaultForRawData: false,
      defaultForPredictions: false,
      isNew: true,
      dirty: true,
    };
    this.apis = [...this.apis, newApi];
  }

  markDirty(api: UiApiConfig) {
    api.dirty = true;
  }

  /* ---------- UI handlers ---------- */

  toggleEnabled(api: UiApiConfig) {
    api.enabled = !api.enabled;
    this.markDirty(api);
  }

  changeRole(api: UiApiConfig, newRole: ApiRole) {
    api.role = newRole;
    this.markDirty(api);
  }

  toggleChatScope(api: UiApiConfig, scope: ChatScopeId) {
    const current = Array.isArray(api.allowedChats) ? api.allowedChats : [];
    const idx = current.indexOf(scope);
    api.allowedChats =
      idx >= 0 ? current.filter((s) => s !== scope) : [...current, scope];
    this.markDirty(api);
  }

  toggleFeatureScope(api: UiApiConfig, scope: FeatureScopeId) {
    const current = Array.isArray(api.allowedFeatures) ? api.allowedFeatures : [];
    const idx = current.indexOf(scope);
    api.allowedFeatures =
      idx >= 0 ? current.filter((s) => s !== scope) : [...current, scope];
    this.markDirty(api);
  }

  setDefaultRaw(api: UiApiConfig) {
    this.apis.forEach((a) => {
      a.defaultForRawData = a.id === api.id;
      if (a.id === api.id) a.dirty = true;
    });
  }

  setDefaultPrediction(api: UiApiConfig) {
    this.apis.forEach((a) => {
      a.defaultForPredictions = a.id === api.id;
      if (a.id === api.id) a.dirty = true;
    });
  }

  isChatAllowed(api: UiApiConfig, scope: ChatScopeId): boolean {
    return Array.isArray(api.allowedChats) && api.allowedChats.includes(scope);
  }

  isFeatureAllowed(api: UiApiConfig, scope: FeatureScopeId): boolean {
    return (
      Array.isArray(api.allowedFeatures) && api.allowedFeatures.includes(scope)
    );
  }

  /* ---------- Save single card ---------- */

  saveCard(api: UiApiConfig) {
    if (!api.dirty) {
      return;
    }

    if (!api.id?.trim() || !api.name?.trim() || !api.provider?.trim()) {
      alert('Please fill Id, Name and Provider before saving.');
      return;
    }

    const clean: ApiConfig = {
      id: api.id.trim(),
      name: api.name.trim(),
      provider: api.provider.trim(),
      description: api.description ?? '',
      enabled: !!api.enabled,
      role: api.role,
      allowedChats: api.allowedChats ?? [],
      allowedFeatures: api.allowedFeatures ?? [],
      defaultForRawData: !!api.defaultForRawData,
      defaultForPredictions: !!api.defaultForPredictions,
    };

    this.saving = true;
    this.savingId = api.id;

    this.apiManager.saveConfigOne(clean).subscribe({
      next: (res) => {
        console.log('[API-MANAGER] saveConfigOne response', res);
        this.saving = false;
        this.savingId = null;

        if (!res.ok) {
          alert(res.error || 'Failed to save API configuration.');
          return;
        }

        api.isNew = false;
        api.dirty = false;
        alert(`Saved "${api.name}" successfully.`);
      },
      error: (err) => {
        console.error('[API-MANAGER] saveConfigOne error', err);
        this.saving = false;
        this.savingId = null;
        alert(err.error?.error || 'Failed to save API configuration.');
      },
    });
  }

  /* ---------- Save ALL (optional, keep old behaviour) ---------- */

  saveAll() {
    const cleanApis: ApiConfig[] = this.apis.map((api) => ({
      id: api.id.trim(),
      name: api.name.trim(),
      provider: api.provider.trim(),
      description: api.description ?? '',
      enabled: !!api.enabled,
      role: api.role,
      allowedChats: api.allowedChats ?? [],
      allowedFeatures: api.allowedFeatures ?? [],
      defaultForRawData: !!api.defaultForRawData,
      defaultForPredictions: !!api.defaultForPredictions,
    }));

    this.saving = true;
    this.savingId = null;

    this.apiManager.saveConfigAll(cleanApis).subscribe({
      next: (res) => {
        console.log('[API-MANAGER] saveConfigAll response', res);
        this.saving = false;
        if (!res.ok) {
          alert(res.error || 'Failed to save API configuration.');
          return;
        }
        this.apis.forEach((a) => (a.dirty = false));
        alert('All API configuration saved successfully.');
      },
      error: (err) => {
        console.error('[API-MANAGER] saveConfigAll error', err);
        this.saving = false;
        alert(err.error?.error || 'Failed to save API configuration.');
      },
    });
  }

  goBack() {
    this.router.navigateByUrl('/dashboard', { replaceUrl: true });
  }
}
