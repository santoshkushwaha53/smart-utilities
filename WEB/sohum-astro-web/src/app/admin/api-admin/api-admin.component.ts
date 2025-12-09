// src/app/admin/api-admin/api-admin.component.ts
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, NgForm } from '@angular/forms';
import { HttpClient, HttpClientModule } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { AdminHeaderComponent } from '../../shared/admin-header/admin-header.component';

type ApiTab = 'apis' | 'models';

/* --------- API REGISTRY (matches app_ai_api_master) --------- */
export interface ApiMaster {
  id?: number | string;      // can be "1" or 1 depending on backend
  api_code: string;
  display_name: string;
  category?: string | null;
  base_url?: string | null;
  http_method: string;
  provider_name: string;
  system_owner?: string | null;
  is_enabled: boolean;
  is_internal: boolean;
  max_rps?: number | null;
  timeout_ms?: number | null;
  notes?: string | null;
  created_at?: string;
  updated_at?: string;
}

/* --------- API MODEL CONFIG --------- */
export interface ApiModelConfig {
  id?: number;               // normalized PK for FE
  api_model_id?: number;     // optional raw PK if backend sends it
  api_id: number | null;     // 👈 strictly number or null
  api_code?: string | null;  // from DB function
  api_name?: string | null;  // from DB function
  provider_code: string;     // e.g. "openai"
  model_id: string;          // e.g. "gpt-4.1-mini"
  max_tokens?: number | null;
  temperature?: number | null;
  is_enabled: boolean;
  sort_order: number;
}

@Component({
  selector: 'app-api-admin',
  standalone: true,
  imports: [CommonModule, FormsModule, HttpClientModule, AdminHeaderComponent],
  templateUrl: './api-admin.component.html',
  styleUrls: ['./api-admin.component.scss'],
})
export class ApiAdminComponent implements OnInit {
  activeTab: ApiTab = 'apis';
  private apiBase = environment.apiBase;

  // ---------- API REGISTRY ----------
  apis: ApiMaster[] = [];
  apiDraft: ApiMaster = this.emptyApi();
  apiEditingId: number | null = null;
  apiLoading = false;
  showApiModal = false;
  apiSaving = false;

  // for API model dropdown
  apiOptions: ApiMaster[] = [];

  // ---------- API MODELS ----------
  apiModels: ApiModelConfig[] = [];
  apiModelDraft: ApiModelConfig = this.emptyApiModel();
  apiModelEditingId: number | null = null;
  apiModelLoading = false;
  showApiModelModal = false;
  apiModelSaving = false;

  // ---------- TOAST ----------
  toastVisible = false;
  toastMessage = '';
  toastIsError = false;

  constructor(private http: HttpClient) {}

  ngOnInit(): void {
    this.loadApis(true);
    this.loadApiModels();
  }

  /* =======================
     INIT / FACTORY HELPERS
     ======================= */

  private emptyApi(): ApiMaster {
    return {
      api_code: '',
      display_name: '',
      category: '',
      base_url: '',
      http_method: 'POST',
      provider_name: '',
      system_owner: '',
      is_enabled: true,
      is_internal: false,
      max_rps: undefined,
      timeout_ms: 30000,
      notes: '',
    };
  }

  private emptyApiModel(): ApiModelConfig {
    return {
      id: undefined,
      api_model_id: undefined,
      api_id: null,            // 👈 no API selected yet
      provider_code: '',
      model_id: '',
      max_tokens: null,
      temperature: 1,
      is_enabled: true,
      sort_order: 1,
    };
  }

  /* =======================
     TAB
     ======================= */

  selectTab(tab: ApiTab) {
    this.activeTab = tab;
  }

  /* =======================
     TOAST / ERROR HANDLING
     ======================= */

  private showToast(message: string, isError = false) {
    this.toastMessage = message;
    this.toastIsError = isError;
    this.toastVisible = true;
    setTimeout(() => (this.toastVisible = false), 2800);
  }

  private handleError(prefix: string, err: any) {
    console.error(prefix, err);

    let msg = `${prefix} failed`;

    if (err?.error) {
      const e = err.error;
      if (typeof e === 'string') {
        msg = e;
      } else if (typeof e === 'object') {
        if (e.error) {
          msg = e.error;
          if (e.details) {
            msg += ` – ${e.details}`;
          }
        } else if (e.message) {
          msg = e.message;
        }
      }
    }

    this.showToast(msg, true);
  }

  /* =======================
     LOOKUP HELPERS
     ======================= */

  getApiName(id: number | string | null | undefined): string {
    if (id == null) return '-';
    const api = this.apis.find((a) => String(a.id) === String(id));
    return api?.display_name ?? '-';
  }

  /** Build "CODE – Display Name" for UI */
  getApiLabel(
    id: number | string | null | undefined,
    apiCode?: string | null,
    apiName?: string | null
  ): string {
    // If DB already gave us both, prefer that
    if (apiCode && apiName) {
      return `${apiCode} – ${apiName}`;
    }

    if (id == null) return '-';

    const api = this.apis.find((a) => String(a.id) === String(id));
    if (!api) return '-';

    return api.api_code
      ? `${api.api_code} – ${api.display_name}`
      : api.display_name;
  }

  /* =======================
     API REGISTRY CRUD
     ======================= */

  loadApis(updateOptions = false): void {
    this.apiLoading = true;
    this.http
      .get<ApiMaster[]>(`${this.apiBase}/admin/master/api-master`)
      .subscribe({
        next: (rows) => {
          // 🔑 normalize id to number where possible
          const normalized = (rows || []).map((r) => ({
            ...r,
            id: r.id != null ? Number(r.id) : r.id,
          }));

          this.apis = normalized.sort((a, b) => {
            const pa = (a.provider_name || '').localeCompare(
              b.provider_name || ''
            );
            if (pa !== 0) return pa;
            return (a.api_code || '').localeCompare(b.api_code || '');
          });

          if (updateOptions) {
            this.apiOptions = this.apis.filter((a) => a.is_enabled);
          }

          this.apiLoading = false;
        },
        error: (err) => {
          this.apiLoading = false;
          this.handleError('Loading APIs', err);
        },
      });
  }

  openNewApiModal() {
    this.apiEditingId = null;
    this.apiDraft = this.emptyApi();
    this.showApiModal = true;
  }

  openEditApiModal(row: ApiMaster) {
    this.apiEditingId = row.id != null ? Number(row.id) : null;
    this.apiDraft = { ...row };
    this.showApiModal = true;
  }

  closeApiModal() {
    this.showApiModal = false;
  }

  saveApi(form?: NgForm) {
    if (form && form.invalid) {
      form.form.markAllAsTouched();
      this.focusFirstInvalid(form);
      this.showToast('Please fix the highlighted API fields.', true);
      return;
    }

    const payload: ApiMaster = { ...this.apiDraft };

    if (!payload.api_code || !payload.display_name) {
      this.showToast('API code & display name are required', true);
      return;
    }
    if (!payload.http_method) {
      this.showToast('HTTP method is required', true);
      return;
    }
    if (!payload.provider_name) {
      this.showToast('Provider name is required', true);
      return;
    }
    if (!payload.base_url) {
      this.showToast('Base URL is required', true);
      return;
    }

    this.apiSaving = true;

    if (this.apiEditingId == null) {
      // CREATE
      this.http
        .post<ApiMaster>(`${this.apiBase}/admin/master/api-master`, payload)
        .subscribe({
          next: (created) => {
            this.apis.push(created);
            this.apiOptions = this.apis.filter((a) => a.is_enabled);
            this.showToast('API created');
            this.showApiModal = false;
            this.apiDraft = this.emptyApi();
            this.apiSaving = false;
          },
          error: (err) => {
            this.apiSaving = false;
            this.handleError('Create API', err);
          },
        });
    } else {
      // UPDATE
      this.http
        .put<ApiMaster>(
          `${this.apiBase}/admin/master/api-master/${this.apiEditingId}`,
          payload
        )
        .subscribe({
          next: (updated) => {
            const idx = this.apis.findIndex(
              (a) => String(a.id) === String(updated.id)
            );
            if (idx >= 0) this.apis[idx] = updated;
            this.apiOptions = this.apis.filter((a) => a.is_enabled);
            this.showToast('API updated');
            this.showApiModal = false;
            this.apiDraft = this.emptyApi();
            this.apiEditingId = null;
            this.apiSaving = false;
          },
          error: (err) => {
            this.apiSaving = false;
            this.handleError('Update API', err);
          },
        });
    }
  }

  deleteApi(row: ApiMaster) {
    if (!row.id) return;
    if (!confirm(`Delete API "${row.display_name}"?`)) return;

    this.http
      .delete<{ ok: boolean }>(
        `${this.apiBase}/admin/master/api-master/${row.id}`
      )
      .subscribe({
        next: () => {
          this.apis = this.apis.filter((x) => String(x.id) !== String(row.id));
          this.apiOptions = this.apis.filter((a) => a.is_enabled);
          this.showToast('API deleted');
        },
        error: (err) => this.handleError('Delete API', err),
      });
  }

  toggleApiEnabled(row: ApiMaster) {
    if (!row.id) return;
    const payload: ApiMaster = { ...row, is_enabled: !row.is_enabled };

    this.http
      .put<ApiMaster>(
        `${this.apiBase}/admin/master/api-master/${row.id}`,
        payload
      )
      .subscribe({
        next: (updated) => {
          const idx = this.apis.findIndex(
            (a) => String(a.id) === String(updated.id)
          );
          if (idx >= 0) this.apis[idx] = updated;
          this.apiOptions = this.apis.filter((a) => a.is_enabled);
          this.showToast(
            `API ${updated.is_enabled ? 'enabled' : 'disabled'}`
          );
        },
        error: (err) => this.handleError('Toggle API', err),
      });
  }

  /* =======================
     API MODEL CONFIG CRUD
     ======================= */

  loadApiModels(): void {
    this.apiModelLoading = true;

    this.http
      .get<any>(`${this.apiBase}/admin/master/api-models`)
      .subscribe({
        next: (res) => {
          console.log('[API MODELS] raw response from API:', res);

          let rows: any[] = [];

          if (Array.isArray(res)) {
            rows = res;
          } else if (res && Array.isArray(res.rows)) {
            rows = res.rows;
          } else if (res && Array.isArray(res.data)) {
            rows = res.data;
          } else {
            rows = [];
          }

          this.apiModels = rows.map((r: any): ApiModelConfig => {
            const pk =
              r.id !== undefined && r.id !== null
                ? Number(r.id)
                : r.api_model_id !== undefined && r.api_model_id !== null
                ? Number(r.api_model_id)
                : undefined;

            return {
              id: pk,
              api_model_id: pk,
              api_id: r.api_id != null ? Number(r.api_id) : null,
              api_code: r.api_code ?? null,
              api_name: r.api_name ?? null,
              provider_code: r.provider_code,
              model_id: r.model_id,
              max_tokens:
                r.max_tokens !== undefined && r.max_tokens !== null
                  ? Number(r.max_tokens)
                  : null,
              temperature:
                r.temperature !== undefined && r.temperature !== null
                  ? Number(r.temperature)
                  : null,
              is_enabled: !!r.is_enabled,
              sort_order:
                r.sort_order !== undefined && r.sort_order !== null
                  ? Number(r.sort_order)
                  : 1,
            };
          });

          this.apiModelLoading = false;
        },
        error: (err) => {
          this.apiModelLoading = false;
          this.handleError('Loading API models', err);
        },
      });
  }

  openNewApiModelModal() {
    this.apiModelEditingId = null;
    this.apiModelDraft = this.emptyApiModel();
    this.showApiModelModal = true;
  }

  openEditApiModelModal(row: ApiModelConfig) {
    console.log('[EDIT MODEL] row:', row);

    const pk =
      row.id !== undefined && row.id !== null
        ? row.id
        : row.api_model_id !== undefined && row.api_model_id !== null
        ? row.api_model_id
        : null;

    this.apiModelEditingId = pk;

    this.apiModelDraft = {
      ...this.emptyApiModel(),
      ...row,
      api_id: row.api_id != null ? Number(row.api_id) : null, // 👈 normalize
      id: pk ?? undefined,
      api_model_id: pk ?? undefined,
    };

    console.log('[EDIT MODEL] draft:', this.apiModelDraft);
    this.showApiModelModal = true;
  }

  closeApiModelModal() {
    this.showApiModelModal = false;
  }

  saveApiModel(form?: NgForm) {
    if (form && form.invalid) {
      form.form.markAllAsTouched();
      this.focusFirstInvalid(form);
      this.showToast('Please fix the highlighted API model fields.', true);
      return;
    }

    const payload: ApiModelConfig = {
      ...this.apiModelDraft,
      api_id:
        this.apiModelDraft.api_id != null
          ? Number(this.apiModelDraft.api_id)
          : null,
    };

    if (!payload.api_id) {
      this.showToast('Please select API', true);
      return;
    }
    if (!payload.provider_code || !payload.model_id) {
      this.showToast('Provider & Model are required', true);
      return;
    }
    if (payload.sort_order == null || isNaN(Number(payload.sort_order))) {
      this.showToast('Sort order is required', true);
      return;
    }

    this.apiModelSaving = true;

    if (this.apiModelEditingId == null) {
      // CREATE
      this.http
        .post<ApiModelConfig>(
          `${this.apiBase}/admin/master/api-models`,
          payload
        )
        .subscribe({
          next: (created) => {
            this.apiModels.push(created);
            this.showToast('API model mapping created');
            this.showApiModelModal = false;
            this.apiModelDraft = this.emptyApiModel();
            this.apiModelSaving = false;
          },
          error: (err) => {
            this.apiModelSaving = false;
            this.handleError('Create API model', err);
          },
        });
    } else {
      // UPDATE
      this.http
        .put<ApiModelConfig>(
          `${this.apiBase}/admin/master/api-models/${this.apiModelEditingId}`,
          payload
        )
        .subscribe({
          next: (updated) => {
            const idx = this.apiModels.findIndex(
              (m) => m.id === this.apiModelEditingId
            );
            if (idx >= 0) this.apiModels[idx] = updated;
            this.showToast('API model mapping updated');
            this.showApiModelModal = false;
            this.apiModelDraft = this.emptyApiModel();
            this.apiModelEditingId = null;
            this.apiModelSaving = false;
          },
          error: (err) => {
            this.apiModelSaving = false;
            this.handleError('Update API model', err);
          },
        });
    }
  }

  deleteApiModel(row: ApiModelConfig) {
    const pk =
      row.id !== undefined && row.id !== null
        ? row.id
        : row.api_model_id !== undefined && row.api_model_id !== null
        ? row.api_model_id
        : null;

    if (pk == null) return;

    if (
      !confirm(
        `Delete model mapping for API "${this.getApiName(row.api_id)}"?`
      )
    ) {
      return;
    }

    this.http
      .delete<{ ok: boolean }>(
        `${this.apiBase}/admin/master/api-models/${pk}`
      )
      .subscribe({
        next: () => {
          this.apiModels = this.apiModels.filter((x) => x.id !== pk);
          this.showToast('API model deleted');
        },
        error: (err) => this.handleError('Delete API model', err),
      });
  }

  toggleApiModelEnabled(row: ApiModelConfig) {
    const pk =
      row.id !== undefined && row.id !== null
        ? row.id
        : row.api_model_id !== undefined && row.api_model_id !== null
        ? row.api_model_id
        : null;

    if (pk == null) return;

    const payload: ApiModelConfig = { ...row, is_enabled: !row.is_enabled };

    this.http
      .put<ApiModelConfig>(
        `${this.apiBase}/admin/master/api-models/${pk}`,
        payload
      )
      .subscribe({
        next: (updated) => {
          const idx = this.apiModels.findIndex((m) => m.id === pk);
          if (idx >= 0) this.apiModels[idx] = updated;
          this.showToast(
            `API model ${updated.is_enabled ? 'enabled' : 'disabled'}`
          );
        },
        error: (err) => this.handleError('Toggle API model', err),
      });
  }

  // Focus first invalid control in a template-driven form
  private focusFirstInvalid(form: NgForm) {
    const controls = form.controls;
    const firstKey = Object.keys(controls).find(
      (key) => controls[key].invalid
    );
    if (!firstKey) {
      return;
    }

    const el = document.querySelector(
      `[name="${firstKey}"]`
    ) as HTMLElement | null;

    if (el && typeof el.focus === 'function') {
      el.focus();
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }
}
