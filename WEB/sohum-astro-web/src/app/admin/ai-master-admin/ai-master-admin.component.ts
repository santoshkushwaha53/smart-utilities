// src/app/admin/ai-master-admin/ai-master-admin.component.ts
import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, NgForm } from '@angular/forms';

import {
  AiAdminService,
  AiProvider,
  AiServiceMaster,
  AiSchemaMaster,
  PromptPersona,
  ProviderModel,
  PersonaBinding,
  PromptTemplate,
  ServiceModelConfig,
  ServiceCostRule,
  PromptRuntimeFlags,
} from '../../services/admin/ai-admin/ai-admin.service';
import { AdminHeaderComponent } from '../../shared/admin-header/admin-header.component';

// IMPORTANT: these literals must match the strings used in the HTML
export type TabId =
  | 'providers'
  | 'services'
  | 'schemas'
  | 'personas'
  | 'models'
  | 'persona-bindings'
  | 'prompt-templates'
  | 'service-model-config'
  | 'cost-rules'
  | 'runtime-flags';

@Component({
  standalone: true,
  selector: 'app-ai-master-admin',
  imports: [CommonModule, FormsModule, AdminHeaderComponent],
  templateUrl: './ai-master-admin.component.html',
  styleUrls: ['./ai-master-admin.component.scss'],
})
export class AiMasterAdminComponent implements OnInit {
  /* -------- ui state -------- */
  activeTab = signal<TabId>('providers');
  loading = signal(false);
  errorMsg = signal<string | null>(null);

  /* -------- master lists -------- */
  providers = signal<AiProvider[]>([]);
  services = signal<AiServiceMaster[]>([]);
  schemas = signal<AiSchemaMaster[]>([]);
  personas = signal<PromptPersona[]>([]);
  providerModels = signal<ProviderModel[]>([]);

  personaBindings = signal<PersonaBinding[]>([]);
  promptTemplates = signal<PromptTemplate[]>([]);
  serviceModelConfigs = signal<ServiceModelConfig[]>([]);
  serviceCostRules = signal<ServiceCostRule[]>([]);
  runtimeFlags = signal<PromptRuntimeFlags[]>([]);

  /* -------- modal flags -------- */
  showProviderModal = signal(false);
  showServiceModal = signal(false);
  showSchemaModal = signal(false);
  showPersonaModal = signal(false);
  showModelModal = signal(false);

  showPersonaBindingModal = signal(false);
  showPromptTemplateModal = signal(false);
  showServiceModelConfigModal = signal(false);
  showServiceCostRuleModal = signal(false);
  showRuntimeFlagsModal = signal(false);

  /* -------- edit flags -------- */
  isProviderEdit = signal(false);
  isServiceEdit = signal(false);
  isSchemaEdit = signal(false);
  isPersonaEdit = signal(false);
  isModelEdit = signal(false);

  isPersonaBindingEdit = signal(false);
  isPromptTemplateEdit = signal(false);
  isServiceModelConfigEdit = signal(false);
  isServiceCostRuleEdit = signal(false);
  isRuntimeFlagsEdit = signal(false);

  /* -------- form models -------- */
  providerModel: AiProvider = this.emptyProvider();
  serviceModel: AiServiceMaster = this.emptyService();
  schemaModel: AiSchemaMaster = this.emptySchema();
  personaModel: PromptPersona = this.emptyPersona();
  providerModelModel: ProviderModel = this.emptyProviderModel();

  personaBindingModel: PersonaBinding = this.emptyPersonaBinding();
  promptTemplateModel: PromptTemplate = this.emptyPromptTemplate();
  serviceModelConfigModel: ServiceModelConfig = this.emptyServiceModelConfig();
  serviceCostRuleModel: ServiceCostRule = this.emptyServiceCostRule();
  runtimeFlagsModel: PromptRuntimeFlags = this.emptyRuntimeFlags();

  // for schema JSON textarea
  schemaJsonText = signal<string>('{}');
 // NEW: info for cache sync success
  syncInfo = signal<string | null>(null);
  constructor(private aiSvc: AiAdminService) {}

  ngOnInit(): void {
    this.refreshAll();
  }

  /* ---------------- helpers: empty models ---------------- */

  private emptyProvider(): AiProvider {
    return {
      provider_code: '',
      display_name: '',
      base_url: '',
      api_family: 'chat',
      auth_type: 'bearer',
      api_key_env_var: '',
      default_timeout_ms: 30000,
      status: 'active',
    };
  }

  private emptyService(): AiServiceMaster {
    return {
      service_code: '',
      display_name: '',
      description: '',
      tradition: 'vedic',
      scope: 'daily',
      granularity: 'sign',
      output_shape: 'paragraph',
      expected_length: 'short',
      complexity_level: 1,
      use_case: 'horoscope',
      is_chat_service: false,
      is_active: true,
    };
  }

  private emptySchema(): AiSchemaMaster {
    return {
      schema_code: '',
      service_code: '',
      schema_json: {},
      strict: true,
      version: 1,
    };
  }

  private emptyPersona(): PromptPersona {
    return {
      persona_code: '',
      display_name: '',
      description: '',
      tone_keywords: '',
      reading_style: '',
      formality_level: 'neutral',
      max_output_length_multiplier: 1.0,
    };
  }

  private emptyProviderModel(): ProviderModel {
    return {
      model_id: '',
      api_id: '',
      display_name: '',
      capability: 'chat',
      max_input_tokens: 4096,
      max_output_tokens: 4096,
      cost_input_per_1k: null,
      cost_output_per_1k: null,
      is_default: false,
      is_active: true,
      provider_api_id: '',
      model_code: '',
      max_tokens: null,
      creativity: null,
      cost_per_1k: null,
      avg_latency_ms: null,
    };
  }

  private emptyPersonaBinding(): PersonaBinding {
    return {
      service_code: '',
      tier: 'free',
      language_code: 'en',
      persona_code: '',
      is_default: true,
    };
  }

  private emptyPromptTemplate(): PromptTemplate {
    return {
      prompt_code: '',
      service_code: '',
      role: 'system',
      language_code: 'en',
      tradition: null,
      persona_code: null,
      provider_code: null,
      model_id: null,
      template_text: '',
      version: 1,
      is_active: true,
    };
  }

  private emptyServiceModelConfig(): ServiceModelConfig {
    return {
      service_code: '',
      tier: 'free',
      model_id: '',
      priority_order: 1,
      max_tokens_input: null,
      max_tokens_output: null,
      temperature: 0.7,
      top_p: null,
      frequency_penalty: null,
      presence_penalty: null,
      schema_code: null,
      response_format: null,
      cache_key_pattern: null,
      cache_ttl_sec: null,
    };
  }

  private emptyServiceCostRule(): ServiceCostRule {
    return {
      service_code: '',
      tier: 'free',
      points_cost_per_call: 0,
      max_calls_per_day: null,
      mode: 'per_user',
      max_tokens_input: null,
      max_tokens_output: null,
      allow_streaming: false,
      cache_key_pattern: null,
      cache_ttl_sec: null,
    };
  }

  private emptyRuntimeFlags(): PromptRuntimeFlags {
    return {
      service_code: '',
      tier: 'free',
      allow_followup_questions: false,
      include_disclaimer: true,
      allow_user_context: true,
      max_context_turns: null,
      truncate_strategy: 'oldest_first',
      include_birth_chart_context: 'auto',
      include_daily_context: 'auto',
      include_auspicious_context: 'auto',
    };
  }

  /* ---------------- menu / tab ---------------- */

  setTab(tab: TabId): void {
    this.activeTab.set(tab);
    this.errorMsg.set(null);
  }

  /* ---------------- load data ---------------- */

  refreshAll(): void {
    this.loading.set(true);
    this.errorMsg.set(null);

    this.aiSvc.getProviders().subscribe({
      next: (rows: AiProvider[]) => this.providers.set(rows || []),
      error: (err: any) => {
        console.error('getProviders error', err);
        this.errorMsg.set('Failed to load providers.');
      },
    });

    this.aiSvc.getServices().subscribe({
      next: (rows: AiServiceMaster[]) => this.services.set(rows || []),
      error: (err: any) => {
        console.error('getServices error', err);
        this.errorMsg.set('Failed to load services.');
      },
    });

    this.aiSvc.getSchemas().subscribe({
      next: (rows: AiSchemaMaster[]) => this.schemas.set(rows || []),
      error: (err: any) => {
        console.error('getSchemas error', err);
        this.errorMsg.set('Failed to load schemas.');
      },
    });

    this.aiSvc.getPersonas().subscribe({
      next: (rows: PromptPersona[]) => this.personas.set(rows || []),
      error: (err: any) => {
        console.error('getPersonas error', err);
        this.errorMsg.set('Failed to load personas.');
      },
    });

    this.aiSvc.getProviderModels().subscribe({
      next: (rows: ProviderModel[]) => this.providerModels.set(rows || []),
      error: (err: any) => {
        console.error('getProviderModels error', err);
        this.errorMsg.set('Failed to load provider models.');
      },
    });

    this.aiSvc.getPersonaBindings().subscribe({
      next: (rows: PersonaBinding[]) => this.personaBindings.set(rows || []),
      error: (err: any) => {
        console.error('getPersonaBindings error', err);
        this.errorMsg.set('Failed to load persona bindings.');
      },
    });

    this.aiSvc.getPromptTemplates().subscribe({
      next: (rows: PromptTemplate[]) => this.promptTemplates.set(rows || []),
      error: (err: any) => {
        console.error('getPromptTemplates error', err);
        this.errorMsg.set('Failed to load prompt templates.');
      },
    });

    // NOTE: service name from your AiAdminService = getServiceModelConfig()
    this.aiSvc.getServiceModelConfig().subscribe({
      next: (rows: ServiceModelConfig[]) =>
        this.serviceModelConfigs.set(rows || []),
      error: (err: any) => {
        console.error('getServiceModelConfig error', err);
        this.errorMsg.set('Failed to load service-model config.');
      },
    });

    // NOTE: service name from your AiAdminService = getPromptRuntimeFlags()
    this.aiSvc.getPromptRuntimeFlags().subscribe({
      next: (rows: PromptRuntimeFlags[]) => {
        this.runtimeFlags.set(rows || []);
        this.loading.set(false);
      },
      error: (err: any) => {
        console.error('getPromptRuntimeFlags error', err);
        this.errorMsg.set('Failed to load runtime flags.');
        this.loading.set(false);
      },
    });
  }
  /** Call backend to regenerate ai_prompts_cache.json */
  syncPromptCache(): void {
    this.loading.set(true);
    this.errorMsg.set(null);
    this.syncInfo.set(null);

    this.aiSvc.refreshPromptCache().subscribe({
      next: (res) => {
        if (!res.ok) {
          this.errorMsg.set(res.error || 'Failed to sync AI cache.');
        } else {
          const ts = res.generatedAtISO || new Date().toISOString();
          this.syncInfo.set(`AI prompt cache regenerated at ${ts}`);
        }
        this.loading.set(false);
      },
      error: (err: any) => {
        console.error('refreshPromptCache error', err);
        this.errorMsg.set('Failed to sync AI cache.');
        this.loading.set(false);
      },
    });
  }
  downloadPromptCache(): void {
    this.loading.set(true);
    this.errorMsg.set(null);

    this.aiSvc.downloadPromptCache().subscribe({
      next: (blob: Blob) => {
        // Create a temporary link to trigger download
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'ai_prompts_cache.json';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);

        this.loading.set(false);
      },
      error: (err: any) => {
        console.error('downloadPromptCache error', err);
        this.errorMsg.set('Failed to download AI cache JSON.');
        this.loading.set(false);
      },
    });
  }

  /* ---------------- providers modal ---------------- */

  openAddProvider(): void {
    this.providerModel = this.emptyProvider();
    this.isProviderEdit.set(false);
    this.showProviderModal.set(true);
  }

  openEditProvider(row: AiProvider): void {
    this.providerModel = { ...row };
    this.isProviderEdit.set(true);
    this.showProviderModal.set(true);
  }

  saveProvider(form: NgForm): void {
    if (form.invalid) {
      form.control.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.aiSvc.upsertProvider(this.providerModel).subscribe({
      next: () => {
        this.showProviderModal.set(false);
        this.loading.set(false);
        this.refreshAll();
      },
      error: (err: any) => {
        console.error('upsertProvider error', err);
        this.errorMsg.set('Failed to save provider.');
        this.loading.set(false);
      },
    });
  }

  /* ---------------- services modal ---------------- */

  openAddService(): void {
    this.serviceModel = this.emptyService();
    this.isServiceEdit.set(false);
    this.showServiceModal.set(true);
  }

  openEditService(row: AiServiceMaster): void {
    this.serviceModel = { ...row };
    this.isServiceEdit.set(true);
    this.showServiceModal.set(true);
  }

  saveService(form: NgForm): void {
    if (form.invalid) {
      form.control.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.aiSvc.upsertService(this.serviceModel).subscribe({
      next: () => {
        this.showServiceModal.set(false);
        this.loading.set(false);
        this.refreshAll();
      },
      error: (err: any) => {
        console.error('upsertService error', err);
        this.errorMsg.set('Failed to save service.');
        this.loading.set(false);
      },
    });
  }

  /* ---------------- schemas modal ---------------- */

  openAddSchema(): void {
    this.schemaModel = this.emptySchema();
    this.schemaJsonText.set(JSON.stringify(this.schemaModel.schema_json, null, 2));
    this.isSchemaEdit.set(false);
    this.showSchemaModal.set(true);
  }

  openEditSchema(row: AiSchemaMaster): void {
    this.schemaModel = { ...row };
    this.schemaJsonText.set(JSON.stringify(row.schema_json ?? {}, null, 2));
    this.isSchemaEdit.set(true);
    this.showSchemaModal.set(true);
  }

  saveSchema(form: NgForm): void {
    if (form.invalid) {
      form.control.markAllAsTouched();
      return;
    }

    let parsed: any = {};
    try {
      parsed = this.schemaJsonText() ? JSON.parse(this.schemaJsonText()) : {};
    } catch {
      this.errorMsg.set('Schema JSON is invalid.');
      return;
    }

    const payload: AiSchemaMaster = {
      ...this.schemaModel,
      schema_json: parsed,
    };

    this.loading.set(true);
    this.aiSvc.upsertSchema(payload).subscribe({
      next: () => {
        this.showSchemaModal.set(false);
        this.loading.set(false);
        this.refreshAll();
      },
      error: (err: any) => {
        console.error('upsertSchema error', err);
        this.errorMsg.set('Failed to save schema.');
        this.loading.set(false);
      },
    });
  }

  /* ---------------- personas modal ---------------- */

  openAddPersona(): void {
    this.personaModel = this.emptyPersona();
    this.isPersonaEdit.set(false);
    this.showPersonaModal.set(true);
  }

  openEditPersona(row: PromptPersona): void {
    this.personaModel = { ...row };
    this.isPersonaEdit.set(true);
    this.showPersonaModal.set(true);
  }

  savePersona(form: NgForm): void {
    if (form.invalid) {
      form.control.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    this.aiSvc.upsertPersona(this.personaModel).subscribe({
      next: () => {
        this.showPersonaModal.set(false);
        this.loading.set(false);
        this.refreshAll();
      },
      error: (err: any) => {
        console.error('upsertPersona error', err);
        this.errorMsg.set('Failed to save persona.');
        this.loading.set(false);
      },
    });
  }

  /* ---------------- provider models modal ---------------- */

  openAddModel(): void {
    this.providerModelModel = this.emptyProviderModel();
    this.isModelEdit.set(false);
    this.showModelModal.set(true);
  }

  openEditModel(row: ProviderModel): void {
    this.providerModelModel = { ...row };
    this.isModelEdit.set(true);
    this.showModelModal.set(true);
  }

  saveModel(form: NgForm): void {
    if (form.invalid) {
      form.control.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    this.aiSvc.upsertProviderModel(this.providerModelModel).subscribe({
      next: () => {
        this.showModelModal.set(false);
        this.loading.set(false);
        this.refreshAll();
      },
      error: (err: any) => {
        console.error('upsertProviderModel error', err);
        this.errorMsg.set('Failed to save provider model.');
        this.loading.set(false);
      },
    });
  }

  /* ---------------- persona binding modal ---------------- */

  openAddPersonaBinding(): void {
    this.personaBindingModel = this.emptyPersonaBinding();
    this.isPersonaBindingEdit.set(false);
    this.showPersonaBindingModal.set(true);
  }

  openEditPersonaBinding(row: PersonaBinding): void {
    this.personaBindingModel = { ...row };
    this.isPersonaBindingEdit.set(true);
    this.showPersonaBindingModal.set(true);
  }

  savePersonaBinding(form: NgForm): void {
    if (form.invalid) {
      form.control.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.aiSvc.upsertPersonaBinding(this.personaBindingModel).subscribe({
      next: () => {
        this.showPersonaBindingModal.set(false);
        this.loading.set(false);
        this.refreshAll();
      },
      error: (err: any) => {
        console.error('upsertPersonaBinding error', err);
        this.errorMsg.set('Failed to save persona binding.');
        this.loading.set(false);
      },
    });
  }

  /* ---------------- prompt template modal ---------------- */

  openAddPromptTemplate(): void {
    this.promptTemplateModel = this.emptyPromptTemplate();
    this.isPromptTemplateEdit.set(false);
    this.showPromptTemplateModal.set(true);
  }

  openEditPromptTemplate(row: PromptTemplate): void {
    this.promptTemplateModel = { ...row };
    this.isPromptTemplateEdit.set(true);
    this.showPromptTemplateModal.set(true);
  }

  savePromptTemplate(form: NgForm): void {
    if (form.invalid) {
      form.control.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.aiSvc.upsertPromptTemplate(this.promptTemplateModel).subscribe({
      next: () => {
        this.showPromptTemplateModal.set(false);
        this.loading.set(false);
        this.refreshAll();
      },
      error: (err: any) => {
        console.error('upsertPromptTemplate error', err);
        this.errorMsg.set('Failed to save prompt template.');
        this.loading.set(false);
      },
    });
  }

  /* ---------------- service-model-config modal ---------------- */

  openAddServiceModelConfig(): void {
    this.serviceModelConfigModel = this.emptyServiceModelConfig();
    this.isServiceModelConfigEdit.set(false);
    this.showServiceModelConfigModal.set(true);
  }

  openEditServiceModelConfig(row: ServiceModelConfig): void {
    this.serviceModelConfigModel = { ...row };
    this.isServiceModelConfigEdit.set(true);
    this.showServiceModelConfigModal.set(true);
  }

  saveServiceModelConfig(form: NgForm): void {
    if (form.invalid) {
      form.control.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.aiSvc.upsertServiceModelConfig(this.serviceModelConfigModel).subscribe({
      next: () => {
        this.showServiceModelConfigModal.set(false);
        this.loading.set(false);
        this.refreshAll();
      },
      error: (err: any) => {
        console.error('upsertServiceModelConfig error', err);
        this.errorMsg.set('Failed to save service-model config.');
        this.loading.set(false);
      },
    });
  }

  /* ---------------- cost rules modal ---------------- */

  openAddServiceCostRule(): void {
    this.serviceCostRuleModel = this.emptyServiceCostRule();
    this.isServiceCostRuleEdit.set(false);
    this.showServiceCostRuleModal.set(true);
  }

  openEditServiceCostRule(row: ServiceCostRule): void {
    this.serviceCostRuleModel = { ...row };
    this.isServiceCostRuleEdit.set(true);
    this.showServiceCostRuleModal.set(true);
  }

  saveServiceCostRule(form: NgForm): void {
    if (form.invalid) {
      form.control.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.aiSvc.upsertServiceCostRule(this.serviceCostRuleModel).subscribe({
      next: () => {
        this.showServiceCostRuleModal.set(false);
        this.loading.set(false);
        this.refreshAll();
      },
      error: (err: any) => {
        console.error('upsertServiceCostRule error', err);
        this.errorMsg.set('Failed to save cost rule.');
        this.loading.set(false);
      },
    });
  }

  /* ---------------- runtime flags modal ---------------- */

  openAddRuntimeFlags(): void {
    this.runtimeFlagsModel = this.emptyRuntimeFlags();
    this.isRuntimeFlagsEdit.set(false);
    this.showRuntimeFlagsModal.set(true);
  }

  openEditRuntimeFlags(row: PromptRuntimeFlags): void {
    this.runtimeFlagsModel = { ...row };
    this.isRuntimeFlagsEdit.set(true);
    this.showRuntimeFlagsModal.set(true);
  }

  saveRuntimeFlags(form: NgForm): void {
    if (form.invalid) {
      form.control.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    // NOTE: service name from your AiAdminService = upsertPromptRuntimeFlags()
    this.aiSvc.upsertPromptRuntimeFlags(this.runtimeFlagsModel).subscribe({
      next: () => {
        this.showRuntimeFlagsModal.set(false);
        this.loading.set(false);
        this.refreshAll();
      },
      error: (err: any) => {
        console.error('upsertPromptRuntimeFlags error', err);
        this.errorMsg.set('Failed to save runtime flags.');
        this.loading.set(false);
      },
    });
  }

  /* ---------------- generic modal close ---------------- */

  closeAllModals(): void {
    this.showProviderModal.set(false);
    this.showServiceModal.set(false);
    this.showSchemaModal.set(false);
    this.showPersonaModal.set(false);
    this.showModelModal.set(false);

    this.showPersonaBindingModal.set(false);
    this.showPromptTemplateModal.set(false);
    this.showServiceModelConfigModal.set(false);
    this.showServiceCostRuleModal.set(false);
    this.showRuntimeFlagsModal.set(false);
  }
}
