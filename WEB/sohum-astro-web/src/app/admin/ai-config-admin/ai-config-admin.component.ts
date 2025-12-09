import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpClientModule } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { AdminHeaderComponent } from '../../shared/admin-header/admin-header.component';
type TabId = 'services' | 'prompts' | 'providers' | 'data' | 'experiments';

interface JsonField {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'array' | 'object' | string;
  description: string;
  example: string;
}

interface JsonSchema {
  rootObject: string;
  fields: JsonField[];
}

interface TierConfig {
  model: string;
  points: number;
}

interface ServiceConfig {
  id: string;
  name: string;
  tiers: {
    free: TierConfig;
    lite: TierConfig;
    pro: TierConfig;
  };
  freeQuestions: number;
  dataLevel: 'sun-sign' | 'summary' | 'full' | string;
  responseFormat: 'text' | 'json' | 'markdown' | 'html' | 'structured' | string;
}

interface PromptTemplate {
  id: string;
  service: string;
  persona: string;
  language: string;
  systemPrompt: string;
  userTemplate: string;
  version: string;
  status: 'active' | 'testing' | 'archived' | string;
}

interface ProviderConfig {
  id: string;
  name: string;
  models: string[];
  creativity: number;
  maxTokens: number;
  costPer1k: number;
  avgLatency: number;
  role?: string;
  provider?: string;
  allowedChats?: string[];
  allowedFeatures?: string[];
}

interface DataConfig {
  id?: string | number;
  service: string;
  level: 'sun-sign' | 'summary' | 'full' | string;
  description: string;
}

interface ExperimentConfig {
  id: string;
  name: string;
  service: string;
  variantA: { model: string; prompt: string };
  variantB: { model: string; prompt: string };
  split: number;
  metric: string;
  status: string;
  results: {
    variantA: number;
    variantB: number;
  };
}

@Component({
  selector: 'app-ai-config-admin',
  standalone: true,
  imports: [CommonModule, FormsModule, HttpClientModule,AdminHeaderComponent],
  templateUrl: './ai-config-admin.component.html',
  styleUrls: ['./ai-config-admin.component.scss'],
})
export class AiConfigAdminComponent implements OnInit {
  activeTab: TabId = 'services';
  selectTab(tab: TabId) {
    this.activeTab = tab;
  }

  private apiBase = environment.apiBase;

  jsonSchema: JsonSchema = {
    rootObject: 'horoscope_response',
    fields: [],
  };

  services: ServiceConfig[] = [];
  prompts: PromptTemplate[] = [];
  providers: ProviderConfig[] = [];
  dataConfigs: DataConfig[] = [];
  experiments: ExperimentConfig[] = [];

  loading = true;
  errorMessage = '';

  showServiceModal = false;
  showPromptModal = false;
  showExperimentModal = false;

  editingServiceIndex: number | null = null;
  serviceDraft: ServiceConfig | null = null;

  editingPromptIndex: number | null = null;
  promptDraft: PromptTemplate | null = null;

  experimentDraft: ExperimentConfig | null = null;

  toastVisible = false;
  toastMessage = '';
  toastIsError = false;

  constructor(private http: HttpClient) {}

  ngOnInit(): void {
    this.loadAllConfigs();
  }

  private loadAllConfigs(): void {
    this.loading = true;
    this.errorMessage = '';

    this.loadServices();
    this.loadPrompts();
    this.loadProviders();
    this.loadDataConfigs();
    this.loadJsonSchema();
    this.loadExperiments();
  }

  private handleError(context: string, err: any) {
    console.error(`[AI Config Admin] ${context}`, err);
    this.showToast(`⚠️ ${context} failed`, true);
    this.errorMessage = context;
    this.loading = false;
  }

  /* ------------ LOADERS (GET) ------------ */

  private loadServices(): void {
    this.http
      .get<ServiceConfig[]>(`${this.apiBase}/admin/ai-config/services`)
      .subscribe({
        next: (services) => {
          this.services = services || [];
          this.loading = false;
        },
        error: (err) => this.handleError('Loading services', err),
      });
  }

  private loadPrompts(): void {
    this.http
      .get<PromptTemplate[]>(`${this.apiBase}/admin/ai-config/prompts`)
      .subscribe({
        next: (prompts) => {
          this.prompts = prompts || [];
        },
        error: (err) => this.handleError('Loading prompts', err),
      });
  }

  private loadProviders(): void {
    this.http
      .get<ProviderConfig[]>(`${this.apiBase}/admin/ai-config/providers`)
      .subscribe({
        next: (providers) => {
          this.providers = providers || [];
        },
        error: (err) => this.handleError('Loading providers', err),
      });
  }

  private loadDataConfigs(): void {
    this.http
      .get<DataConfig[]>(`${this.apiBase}/admin/ai-config/data-configs`)
      .subscribe({
        next: (cfgs) => {
          this.dataConfigs = cfgs || [];
        },
        error: (err) => this.handleError('Loading data configs', err),
      });
  }

  private loadJsonSchema(): void {
    this.http
      .get<JsonSchema>(`${this.apiBase}/admin/ai-config/json-schema`)
      .subscribe({
        next: (schema) => {
          if (schema) this.jsonSchema = schema;
        },
        error: (err) => this.handleError('Loading JSON schema', err),
      });
  }

  private loadExperiments(): void {
    this.http
      .get<ExperimentConfig[]>(`${this.apiBase}/admin/ai-config/experiments`)
      .subscribe({
        next: (exps) => {
          this.experiments = exps || [];
        },
        error: (err) => this.handleError('Loading experiments', err),
      });
  }

  /* ------------ SERVICES MODAL (still UI-only) ------------ */

  openServiceModal(service?: ServiceConfig, index?: number) {
    this.showServiceModal = true;
    if (service != null && index != null) {
      this.editingServiceIndex = index;
      this.serviceDraft = JSON.parse(JSON.stringify(service));
    } else {
      this.editingServiceIndex = null;
      this.serviceDraft = {
        id: 'new-' + Date.now(),
        name: '',
        tiers: {
          free: { model: '', points: 0 },
          lite: { model: '', points: 0 },
          pro: { model: '', points: 0 },
        },
        freeQuestions: 0,
        dataLevel: 'sun-sign',
        responseFormat: 'text',
      };
    }
  }

  closeServiceModal() {
    this.showServiceModal = false;
    this.editingServiceIndex = null;
    this.serviceDraft = null;
  }

  // NOTE: for now this only updates UI; we are not writing services to DB yet.
saveService() {
  if (!this.serviceDraft) return;

  const idStr = String(this.serviceDraft.id ?? '');
  const isNew = idStr.startsWith('new-') || !idStr;

  const payload: any = { ...this.serviceDraft };

  // For new we usually let backend generate id
  if (isNew) {
    delete payload.id;

    this.http
      .post<ServiceConfig>(
        `${this.apiBase}/admin/ai-config/services`,
        payload
      )
      .subscribe({
        next: (created) => {
          // update local list
          this.services.push(created);
          this.showToast('✅ Service created');
          this.closeServiceModal();
        },
        error: (err) => this.handleError('Creating service', err),
      });
  } else {
    const id = idStr;
    delete payload.id;

    this.http
      .put<ServiceConfig>(
        `${this.apiBase}/admin/ai-config/services/${id}`,
        payload
      )
      .subscribe({
        next: (updated) => {
          if (this.editingServiceIndex != null) {
            this.services[this.editingServiceIndex] = updated;
          } else {
            // fallback: replace by id
            const idx = this.services.findIndex(
              (s) => String(s.id) === id
            );
            if (idx >= 0) this.services[idx] = updated;
          }
          this.showToast('✅ Service updated');
          this.closeServiceModal();
        },
        error: (err) => this.handleError('Updating service', err),
      });
  }
}


  /* ------------ PROMPTS CRUD ------------ */

  openPromptModal(prompt?: PromptTemplate, index?: number) {
    this.showPromptModal = true;
    if (prompt != null && index != null) {
      this.editingPromptIndex = index;
      this.promptDraft = JSON.parse(JSON.stringify(prompt));
    } else {
      this.editingPromptIndex = null;
      this.promptDraft = {
        id: 'new-' + Date.now(),
        service: this.services[0]?.id || 'daily',
        persona: 'mystical',
        language: 'en',
        systemPrompt: '',
        userTemplate: '',
        version: '1.0',
        status: 'active',
      };
    }
  }

  closePromptModal() {
    this.showPromptModal = false;
    this.editingPromptIndex = null;
    this.promptDraft = null;
  }

savePrompt() {
  if (!this.promptDraft) return;

  const idStr = String(this.promptDraft.id ?? '');
  const isNew =
    idStr.startsWith('new-') && !idStr.startsWith('db-');

  if (this.editingPromptIndex == null || isNew) {
    // CREATE
    const payload: any = { ...this.promptDraft };
    delete payload.id;

    this.http
      .post<PromptTemplate>(
        `${this.apiBase}/admin/ai-config/prompts`,
        payload
      )
      .subscribe({
        next: (created) => {
          this.prompts.push(created);
          this.showToast('✅ Prompt created');
          this.closePromptModal();
        },
        error: (err) => this.handleError('Creating prompt', err),
      });
  } else {
    // UPDATE
    const id = idStr;
    const payload: any = { ...this.promptDraft };
    delete payload.id;

    this.http
      .put<PromptTemplate>(
        `${this.apiBase}/admin/ai-config/prompts/${id}`,
        payload
      )
      .subscribe({
        next: (updated) => {
          this.prompts[this.editingPromptIndex!] = updated;
          this.showToast('✅ Prompt updated');
          this.closePromptModal();
        },
        error: (err) => this.handleError('Updating prompt', err),
      });
  }
}


  deletePrompt(prompt: PromptTemplate, index: number) {
    if (!prompt.id) return;

    this.http
      .delete<{ ok: boolean }>(
        `${this.apiBase}/admin/ai-config/prompts/${prompt.id}`
      )
      .subscribe({
        next: () => {
          this.prompts.splice(index, 1);
          this.showToast('🗑️ Prompt deleted');
        },
        error: (err) => this.handleError('Deleting prompt', err),
      });
  }

  /* ------------ PROVIDER SETTINGS UPDATE ------------ */

  saveProvider(provider: ProviderConfig) {
    this.http
      .put<ProviderConfig[]>(
        `${this.apiBase}/admin/ai-config/providers/${provider.id}`,
        {
          creativity: provider.creativity,
          maxTokens: provider.maxTokens,
          costPer1k: provider.costPer1k,
          avgLatency: provider.avgLatency,
        }
      )
      .subscribe({
        next: (list) => {
          this.providers = list;
          this.showToast(`✅ Provider ${provider.name} updated`);
        },
        error: (err) => this.handleError('Updating provider', err),
      });
  }

  /* ------------ DATA CONFIGS UPDATE ------------ */

  saveDataConfigs() {
    this.http
      .put<DataConfig[]>(
        `${this.apiBase}/admin/ai-config/data-configs`,
        this.dataConfigs
      )
      .subscribe({
        next: (cfgs) => {
          this.dataConfigs = cfgs || [];
          this.showToast('✅ Data configs saved');
        },
        error: (err) => this.handleError('Saving data configs', err),
      });
  }

  /* ------------ JSON SCHEMA UPDATE ------------ */

  saveJsonSchema() {
    this.http
      .put<JsonSchema>(
        `${this.apiBase}/admin/ai-config/json-schema`,
        this.jsonSchema
      )
      .subscribe({
        next: (schema) => {
          this.jsonSchema = schema;
          this.showToast('✅ JSON schema saved');
        },
        error: (err) => this.handleError('Saving JSON schema', err),
      });
  }

  /* ------------ EXPERIMENTS CRUD ------------ */

  openExperimentModal(exp?: ExperimentConfig) {
    this.showExperimentModal = true;
    this.experimentDraft =
      exp != null
        ? JSON.parse(JSON.stringify(exp))
        : {
            id: 'new-' + Date.now(),
            name: '',
            service: this.services[0]?.id || 'daily',
            variantA: { model: 'gpt-4.1', prompt: 'v1.0' },
            variantB: { model: 'gpt-4.1-mini', prompt: 'v1.0' },
            split: 50,
            metric: 'satisfaction',
            status: 'draft',
            results: { variantA: 0, variantB: 0 },
          };
  }

  closeExperimentModal() {
    this.showExperimentModal = false;
    this.experimentDraft = null;
  }

  saveExperiment() {
  if (!this.experimentDraft) return;

  const idStr = String(this.experimentDraft.id ?? '');
  const isNew = idStr.startsWith('new-');

  if (isNew) {
    const payload: any = { ...this.experimentDraft };
    delete payload.id;

    this.http
      .post<ExperimentConfig>(
        `${this.apiBase}/admin/ai-config/experiments`,
        payload
      )
      .subscribe({
        next: (created) => {
          this.experiments.push(created);
          this.showToast('✅ Experiment created');
          this.closeExperimentModal();
        },
        error: (err) => this.handleError('Creating experiment', err),
      });
  } else {
    const id = idStr;
    const payload: any = { ...this.experimentDraft };
    delete payload.id;

    this.http
      .put<ExperimentConfig>(
        `${this.apiBase}/admin/ai-config/experiments/${id}`,
        payload
      )
      .subscribe({
        next: (updated) => {
          const idx = this.experiments.findIndex(
            (e) => String(e.id) === String(updated.id)
          );
          if (idx >= 0) this.experiments[idx] = updated;
          this.showToast('✅ Experiment updated');
          this.closeExperimentModal();
        },
        error: (err) => this.handleError('Updating experiment', err),
      });
  }
}

  deleteExperiment(exp: ExperimentConfig, index: number) {
    if (!exp.id) return;

    this.http
      .delete<{ ok: boolean }>(
        `${this.apiBase}/admin/ai-config/experiments/${exp.id}`
      )
      .subscribe({
        next: () => {
          this.experiments.splice(index, 1);
          this.showToast('🗑️ Experiment deleted');
        },
        error: (err) => this.handleError('Deleting experiment', err),
      });
  }

  /* ------------ JSON PREVIEW + helpers ------------ */

  get jsonPreview(): string {
    const exampleResponse: any = {};
    this.jsonSchema.fields.forEach((f) => {
      let v: any = f.example;
      if (f.type === 'number') v = parseFloat(f.example) || 0;
      else if (f.type === 'boolean') v = f.example === 'true';
      else if (f.type === 'array') v = [f.example];
      else if (f.type === 'object') v = { value: f.example };
      exampleResponse[f.name] = v;
    });
    const fullResponse = { [this.jsonSchema.rootObject]: exampleResponse };
    return JSON.stringify(fullResponse, null, 2);
  }

  addJsonField() {
    this.jsonSchema.fields.push({
      name: 'new_field',
      type: 'string',
      description: 'Field description',
      example: 'example_value',
    });
  }

  removeJsonField(index: number) {
    this.jsonSchema.fields.splice(index, 1);
  }

  onResponseFormatChange(service: ServiceConfig, newFormat: string) {
    service.responseFormat = newFormat;
  }

  /* ------------ Toast + import/export ------------ */

  showToast(message: string, isError = false) {
    this.toastMessage = message;
    this.toastIsError = isError;
    this.toastVisible = true;

    setTimeout(() => {
      this.toastVisible = false;
    }, 3000);
  }

  exportPrompts() {
    const dataStr = JSON.stringify(this.prompts, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `prompt-templates-${new Date()
      .toISOString()
      .split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    this.showToast('✅ Prompts exported successfully!');
  }

  importPrompts(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const file = fileList[0];
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(ev.target?.result as string);
        if (Array.isArray(parsed)) {
          this.prompts = parsed;
          this.showToast('✅ Prompts imported successfully!');
        } else {
          this.showToast(
            '❌ Invalid JSON format. Expected an array of prompts.',
            true
          );
        }
      } catch {
        this.showToast('❌ Error parsing JSON file.', true);
      }
    };
    reader.readAsText(file);
  }

  syncPrompts() {
    this.showToast('🔄 Syncing with backend (UI only for now)...');
  }
}
