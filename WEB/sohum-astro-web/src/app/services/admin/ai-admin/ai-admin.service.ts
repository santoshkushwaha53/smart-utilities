// src/app/admin/ai-admin/ai-admin.service.ts
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../environments/environment';
import { Observable } from 'rxjs';

const BASE = `${environment.apiBase}/admin/ai`;

/* ---------- Types ---------- */

export interface AiProvider {
  provider_code: string;
  display_name: string;
  base_url?: string | null;
  api_family?: string | null;
  auth_type?: string | null;
  api_key_env_var: string;
  default_timeout_ms?: number | null;
  status?: string | null;
}

export interface AiServiceMaster {
  service_code: string;
  display_name: string;
  description?: string | null;
  tradition: string;
  scope: string;
  granularity: string;
  output_shape: string;
  expected_length: string;
  complexity_level?: number | null;
  use_case: string;
  is_chat_service?: boolean | null;
  is_active?: boolean | null;
}

export interface AiSchemaMaster {
  schema_code: string;
  service_code: string;
  schema_json: any; // object in UI, backend will cast to jsonb
  strict?: boolean | null;
  version?: number | null;
}

export interface PromptPersona {
  persona_code: string;
  display_name: string;
  description?: string | null;
  tone_keywords?: string | null;
  reading_style?: string | null;
  formality_level?: string | null;
  max_output_length_multiplier?: number | null;
}

export interface ProviderModel {
  model_id: string;
  api_id: string;
  display_name: string;
  capability?: string | null;
  max_input_tokens?: number | null;
  max_output_tokens?: number | null;
  cost_input_per_1k?: number | null;
  cost_output_per_1k?: number | null;
  is_default?: boolean | null;
  is_active?: boolean | null;
  provider_api_id?: string | null;
  model_code?: string | null;
  max_tokens?: number | null;
  creativity?: number | null;
  cost_per_1k?: number | null;
  avg_latency_ms?: number | null;
}
export interface PersonaBinding {
  id?: number;
  service_code: string;
  tier: string;
  language_code?: string;
  persona_code: string;
  is_default?: boolean;
}

export interface PromptTemplate {
  id?: number;
  prompt_code: string;
  service_code: string;
  role: string;
  language_code?: string;
  tradition?: string | null;
  persona_code?: string | null;
  provider_code?: string | null;
  model_id?: string | null;
  template_text: string;
  version?: number;
  is_active?: boolean;
}

export interface ServiceModelConfig {
  id?: number;
  service_code: string;
  tier: string;
  model_id: string;
  priority_order?: number;
  max_tokens_input?: number | null;
  max_tokens_output?: number | null;
  temperature?: number | null;
  top_p?: number | null;
  frequency_penalty?: number | null;
  presence_penalty?: number | null;
  schema_code?: string | null;
  response_format?: string | null;
  cache_key_pattern?: string | null;
  cache_ttl_sec?: number | null;
}

export interface ServiceCostRule {
  id?: number;
  service_code: string;
  tier: string;
  points_cost_per_call?: number;
  max_calls_per_day?: number | null;
  mode?: string;
  max_tokens_input?: number | null;
  max_tokens_output?: number | null;
  allow_streaming?: boolean;
  cache_key_pattern?: string | null;
  cache_ttl_sec?: number | null;
}

export interface PromptRuntimeFlags {
  id?: number;
  service_code: string;
  tier?: string | null;
  allow_followup_questions?: boolean;
  include_disclaimer?: boolean;
  allow_user_context?: boolean;
  max_context_turns?: number | null;
  truncate_strategy?: string | null;
  include_birth_chart_context?: string | null;
  include_daily_context?: string | null;
  include_auspicious_context?: string | null;
}
// add an interface for the response (optional but nice)
export interface AiCacheRefreshResponse {
  ok: boolean;
  generatedAtISO?: string;
  error?: string;
}

@Injectable({
  providedIn: 'root',
})
export class AiAdminService {
  constructor(private http: HttpClient) {}

  /* -------- Providers -------- */
  getProviders(): Observable<AiProvider[]> {
    return this.http.get<AiProvider[]>(`${BASE}/providers`);
  }

  upsertProvider(payload: AiProvider): Observable<AiProvider> {
    return this.http.post<AiProvider>(`${BASE}/providers`, payload);
  }

  /* -------- Services -------- */
  getServices(): Observable<AiServiceMaster[]> {
    return this.http.get<AiServiceMaster[]>(`${BASE}/services`);
  }

  upsertService(payload: AiServiceMaster): Observable<AiServiceMaster> {
    return this.http.post<AiServiceMaster>(`${BASE}/services`, payload);
  }

  /* -------- Schemas -------- */
  getSchemas(): Observable<AiSchemaMaster[]> {
    return this.http.get<AiSchemaMaster[]>(`${BASE}/schemas`);
  }

  upsertSchema(payload: AiSchemaMaster): Observable<AiSchemaMaster> {
    return this.http.post<AiSchemaMaster>(`${BASE}/schemas`, payload);
  }

  /* -------- Personas -------- */
  getPersonas(): Observable<PromptPersona[]> {
    return this.http.get<PromptPersona[]>(`${BASE}/personas`);
  }

  upsertPersona(payload: PromptPersona): Observable<PromptPersona> {
    return this.http.post<PromptPersona>(`${BASE}/personas`, payload);
  }

  /* -------- Provider Models -------- */
  getProviderModels(): Observable<ProviderModel[]> {
    return this.http.get<ProviderModel[]>(`${BASE}/provider-models`);
  }

  upsertProviderModel(payload: ProviderModel): Observable<ProviderModel> {
    return this.http.post<ProviderModel>(`${BASE}/provider-models`, payload);
  }

  /* ---- Persona Bindings ---- */
  getPersonaBindings(): Observable<PersonaBinding[]> {
    return this.http.get<PersonaBinding[]>(`${BASE}/persona-bindings`);
  }

  upsertPersonaBinding(payload: PersonaBinding): Observable<PersonaBinding> {
    return this.http.post<PersonaBinding>(`${BASE}/persona-bindings`, payload);
  }

  /* ---- Prompt Templates ---- */
  getPromptTemplates(): Observable<PromptTemplate[]> {
    return this.http.get<PromptTemplate[]>(`${BASE}/prompt-templates`);
  }

  upsertPromptTemplate(payload: PromptTemplate): Observable<PromptTemplate> {
    return this.http.post<PromptTemplate>(`${BASE}/prompt-templates`, payload);
  }

  /* ---- Service Model Config ---- */
  getServiceModelConfig(): Observable<ServiceModelConfig[]> {
    return this.http.get<ServiceModelConfig[]>(`${BASE}/service-model-config`);
  }

  upsertServiceModelConfig(payload: ServiceModelConfig): Observable<ServiceModelConfig> {
    return this.http.post<ServiceModelConfig>(
      `${BASE}/service-model-config`,
      payload
    );
  }

  /* ---- Service Cost Rules ---- */
  getServiceCostRules(): Observable<ServiceCostRule[]> {
    return this.http.get<ServiceCostRule[]>(`${BASE}/service-cost-rules`);
  }

  upsertServiceCostRule(payload: ServiceCostRule): Observable<ServiceCostRule> {
    return this.http.post<ServiceCostRule>(
      `${BASE}/service-cost-rules`,
      payload
    );
  }

  /* ---- Prompt Runtime Flags ---- */
  getPromptRuntimeFlags(): Observable<PromptRuntimeFlags[]> {
    return this.http.get<PromptRuntimeFlags[]>(`${BASE}/prompt-runtime-flags`);
  }

  upsertPromptRuntimeFlags(payload: PromptRuntimeFlags): Observable<PromptRuntimeFlags> {
    return this.http.post<PromptRuntimeFlags>(
      `${BASE}/prompt-runtime-flags`,
      payload
    );
  }
  /** Force refresh of ai_prompts_cache.json on the backend */
  refreshPromptCache() {
    return this.http.post<AiCacheRefreshResponse>(
      `${BASE}/ai-cache/refresh`,
      {}
    );
  }
  /** Download ai_prompts_cache.json from backend */
  downloadPromptCache(): Observable<Blob> {
    return this.http.get<Blob>(`${BASE}/ai-cache/download`, {
      responseType: 'blob' as 'json',
    });
  }


}
