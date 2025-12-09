// src/app/admin/master-admin/master-admin.component.ts
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpClientModule } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { AdminHeaderComponent } from '../../shared/admin-header/admin-header.component';

type MasterTab = 'modules' | 'subModules' | 'topics';

interface ModuleMaster {
  id?: number;
  module_code: string;
  module_name: string;
  description?: string;
  is_enabled: boolean;
  sort_order: number;
}

interface SubModuleMaster {
  id?: number;
  module_id: number;
  sub_module_code: string;
  sub_module_name: string;
  description?: string;
  is_enabled: boolean;
  sort_order: number;
}

interface TopicMaster {
  id?: number;
  topic_code: string;
  topic_name: string;
  description?: string;
  is_enabled: boolean;
  sort_order: number;
}

@Component({
  selector: 'app-master-admin',
  standalone: true,
  imports: [CommonModule, FormsModule, HttpClientModule, AdminHeaderComponent],
  templateUrl: './master-admin.component.html',
  styleUrls: ['./master-admin.component.scss'],
})
export class MasterAdminComponent implements OnInit {
  activeTab: MasterTab = 'modules';
  private apiBase = environment.apiBase;

  // ------------ MODULES ------------
  modules: ModuleMaster[] = [];
  moduleDraft: ModuleMaster = this.emptyModule();
  moduleEditingId: number | null = null;
  moduleLoading = false;

  // ------------ SUB-MODULES ------------
  subModules: SubModuleMaster[] = [];
  subModuleDraft: SubModuleMaster = this.emptySubModule();
  subModuleEditingId: number | null = null;
  subModuleLoading = false;

  // for dropdown in sub-module form
  moduleOptions: ModuleMaster[] = [];

  // ------------ TOPICS ------------
  topics: TopicMaster[] = [];
  topicDraft: TopicMaster = this.emptyTopic();
  topicEditingId: number | null = null;
  topicLoading = false;

  // ------------ MODALS ------------
  showModuleModal = false;
  showSubModuleModal = false;
  showTopicModal = false;

  // ------------ UI helpers ------------
  toastVisible = false;
  toastMessage = '';
  toastIsError = false;

  constructor(private http: HttpClient) {}

  ngOnInit(): void {
    this.loadAllMasters();
  }

  // ========= INIT HELPERS =========

  private loadAllMasters(): void {
    this.loadModules(true);
    this.loadSubModules();
    this.loadTopics();
  }

  private emptyModule(): ModuleMaster {
    return {
      module_code: '',
      module_name: '',
      description: '',
      is_enabled: true,
      sort_order: 0,
    };
  }

  private emptySubModule(): SubModuleMaster {
    return {
      module_id: 0,
      sub_module_code: '',
      sub_module_name: '',
      description: '',
      is_enabled: true,
      sort_order: 0,
    };
  }

  private emptyTopic(): TopicMaster {
    return {
      topic_code: '',
      topic_name: '',
      description: '',
      is_enabled: true,
      sort_order: 0,
    };
  }

  // ========= TAB =========
  selectTab(tab: MasterTab) {
    this.activeTab = tab;
  }

  // ========= TOAST =========
  private showToast(message: string, isError = false) {
    this.toastMessage = message;
    this.toastIsError = isError;
    this.toastVisible = true;
    setTimeout(() => (this.toastVisible = false), 2500);
  }

  private handleError(prefix: string, err: any) {
    console.error(prefix, err);
    this.showToast(`${prefix} failed`, true);
  }

  // ========= HELPER =========
  getModuleName(moduleId: number | null | undefined): string {
    if (!moduleId) {
      return '-';
    }
    const mod = this.modules.find((m) => m.id === moduleId);
    return mod?.module_name ?? '-';
  }

  // ========= MODULE MODAL HELPERS =========
  openNewModuleModal() {
    this.resetModuleForm();
    this.showModuleModal = true;
  }

  openEditModuleModal(m: ModuleMaster) {
    this.editModule(m);
    this.showModuleModal = true;
  }

  closeModuleModal() {
    this.showModuleModal = false;
  }

  // ========= SUB-MODULE MODAL HELPERS =========
  openNewSubModuleModal() {
    this.resetSubModuleForm();
    this.showSubModuleModal = true;
  }

  openEditSubModuleModal(row: SubModuleMaster) {
    this.editSubModule(row);
    this.showSubModuleModal = true;
  }

  closeSubModuleModal() {
    this.showSubModuleModal = false;
  }

  // ========= TOPIC MODAL HELPERS =========
  openNewTopicModal() {
    this.resetTopicForm();
    this.showTopicModal = true;
  }

  openEditTopicModal(row: TopicMaster) {
    this.editTopic(row);
    this.showTopicModal = true;
  }

  closeTopicModal() {
    this.showTopicModal = false;
  }

  // =========================
  // MODULES CRUD
  // =========================

  loadModules(updateOptions = false): void {
    this.moduleLoading = true;
    this.http
      .get<ModuleMaster[]>(`${this.apiBase}/admin/master/modules`)
      .subscribe({
        next: (rows) => {
          this.modules = rows || [];
          if (updateOptions) {
            this.moduleOptions = this.modules.filter((m) => m.is_enabled);
          }
          this.moduleLoading = false;
        },
        error: (err) => {
          this.moduleLoading = false;
          this.handleError('Loading modules', err);
        },
      });
  }

  editModule(m: ModuleMaster) {
    this.moduleEditingId = m.id ?? null;
    this.moduleDraft = { ...m };
  }

  resetModuleForm() {
    this.moduleEditingId = null;
    this.moduleDraft = this.emptyModule();
  }

  saveModule() {
    const payload: ModuleMaster = { ...this.moduleDraft };

    if (!payload.module_code || !payload.module_name) {
      this.showToast('Module code & name are required', true);
      return;
    }

    if (this.moduleEditingId == null) {
      // CREATE
      this.http
        .post<ModuleMaster>(`${this.apiBase}/admin/master/modules`, payload)
        .subscribe({
          next: (created) => {
            this.modules.push(created);
            this.moduleOptions = this.modules.filter((m) => m.is_enabled);
            this.showToast('Module created');
            this.resetModuleForm();
            this.showModuleModal = false;
          },
          error: (err) => this.handleError('Create module', err),
        });
    } else {
      // UPDATE
      this.http
        .put<ModuleMaster>(
          `${this.apiBase}/admin/master/modules/${this.moduleEditingId}`,
          payload
        )
        .subscribe({
          next: (updated) => {
            const idx = this.modules.findIndex(
              (m) => m.id === this.moduleEditingId
            );
            if (idx >= 0) this.modules[idx] = updated;
            this.moduleOptions = this.modules.filter((m) => m.is_enabled);
            this.showToast('Module updated');
            this.resetModuleForm();
            this.showModuleModal = false;
          },
          error: (err) => this.handleError('Update module', err),
        });
    }
  }

  deleteModule(m: ModuleMaster) {
    if (!m.id) return;
    if (!confirm(`Delete module "${m.module_name}"?`)) return;

    this.http
      .delete<{ ok: boolean }>(
        `${this.apiBase}/admin/master/modules/${m.id}`
      )
      .subscribe({
        next: () => {
          this.modules = this.modules.filter((x) => x.id !== m.id);
          this.moduleOptions = this.modules.filter((x) => x.is_enabled);
          this.showToast('Module deleted');
        },
      error: (err) => {
          const msg = this.getApiErrorMessage('Delete module failed', err);
          this.showToast(msg, true);
        },
        
      });
  }
  // ========= API ERROR HELPER =========
  private getApiErrorMessage(defaultMsg: string, err: any): string {
    // Log full error for debugging
    console.error('API error:', err);

    const payload = err?.error;

    // If backend sent plain string
    if (typeof payload === 'string') {
      return payload;
    }

    // If backend sent { error, details } or { message }
    if (payload && typeof payload === 'object') {
      const main =
        (payload.error && String(payload.error)) ||
        (payload.message && String(payload.message)) ||
        defaultMsg;

      if (payload.details) {
        return `${main} – ${payload.details}`;
      }
      return main;
    }

    return defaultMsg;
  }

  toggleModuleEnabled(m: ModuleMaster) {
    if (!m.id) return;
    const payload = { ...m, is_enabled: !m.is_enabled };

    this.http
      .put<ModuleMaster>(
        `${this.apiBase}/admin/master/modules/${m.id}`,
        payload
      )
      .subscribe({
        next: (updated) => {
          const idx = this.modules.findIndex((x) => x.id === updated.id);
          if (idx >= 0) this.modules[idx] = updated;
          this.moduleOptions = this.modules.filter((x) => x.is_enabled);
          this.showToast(
            `Module ${updated.is_enabled ? 'enabled' : 'disabled'}`
          );
        },
        error: (err) => this.handleError('Toggle module', err),
      });
  }

  // =========================
  // SUB-MODULES CRUD
  // =========================

  loadSubModules(): void {
    this.subModuleLoading = true;
    this.http
      .get<SubModuleMaster[]>(`${this.apiBase}/admin/master/sub-modules`)
      .subscribe({
        next: (rows) => {
          this.subModules = rows || [];
          this.subModuleLoading = false;
        },
        error: (err) => {
          this.subModuleLoading = false;
          this.handleError('Loading sub-modules', err);
        },
      });
  }

  editSubModule(row: SubModuleMaster) {
    this.subModuleEditingId = row.id ?? null;
    this.subModuleDraft = { ...row };
  }

  resetSubModuleForm() {
    this.subModuleEditingId = null;
    this.subModuleDraft = this.emptySubModule();
  }

  saveSubModule() {
    const payload: SubModuleMaster = { ...this.subModuleDraft };

    if (!payload.module_id) {
      this.showToast('Please select parent module', true);
      return;
    }
    if (!payload.sub_module_code || !payload.sub_module_name) {
      this.showToast('Sub-module code & name are required', true);
      return;
    }

    if (this.subModuleEditingId == null) {
      // CREATE
      this.http
        .post<SubModuleMaster>(
          `${this.apiBase}/admin/master/sub-modules`,
          payload
        )
        .subscribe({
          next: (created) => {
            this.subModules.push(created);
            this.showToast('Sub-module created');
            this.resetSubModuleForm();
            this.showSubModuleModal = false;
          },
          error: (err) => this.handleError('Create sub-module', err),
        });
    } else {
      // UPDATE
      this.http
        .put<SubModuleMaster>(
          `${this.apiBase}/admin/master/sub-modules/${this.subModuleEditingId}`,
          payload
        )
        .subscribe({
          next: (updated) => {
            const idx = this.subModules.findIndex(
              (s) => s.id === this.subModuleEditingId
            );
            if (idx >= 0) this.subModules[idx] = updated;
            this.showToast('Sub-module updated');
            this.resetSubModuleForm();
            this.showSubModuleModal = false;
          },
          error: (err) => this.handleError('Update sub-module', err),
        });
    }
  }

  deleteSubModule(row: SubModuleMaster) {
    if (!row.id) return;
    if (!confirm(`Delete sub-module "${row.sub_module_name}"?`)) return;

    this.http
      .delete<{ ok: boolean }>(
        `${this.apiBase}/admin/master/sub-modules/${row.id}`
      )
      .subscribe({
        next: () => {
          this.subModules = this.subModules.filter((x) => x.id !== row.id);
          this.showToast('Sub-module deleted');
        },
        error: (err) => this.handleError('Delete sub-module', err),
      });
  }

  toggleSubModuleEnabled(row: SubModuleMaster) {
    if (!row.id) return;
    const payload = { ...row, is_enabled: !row.is_enabled };

    this.http
      .put<SubModuleMaster>(
        `${this.apiBase}/admin/master/sub-modules/${row.id}`,
        payload
      )
      .subscribe({
        next: (updated) => {
          const idx = this.subModules.findIndex((x) => x.id === updated.id);
          if (idx >= 0) this.subModules[idx] = updated;
          this.showToast(
            `Sub-module ${updated.is_enabled ? 'enabled' : 'disabled'}`
          );
        },
        error: (err) => this.handleError('Toggle sub-module', err),
      });
  }

  // =========================
  // TOPICS CRUD
  // =========================

  loadTopics(): void {
    this.topicLoading = true;
    this.http
      .get<TopicMaster[]>(`${this.apiBase}/admin/master/topics`)
      .subscribe({
        next: (rows) => {
          this.topics = rows || [];
          this.topicLoading = false;
        },
        error: (err) => {
          this.topicLoading = false;
          this.handleError('Loading topics', err);
        },
      });
  }

  editTopic(row: TopicMaster) {
    this.topicEditingId = row.id ?? null;
    this.topicDraft = { ...row };
  }

  resetTopicForm() {
    this.topicEditingId = null;
    this.topicDraft = this.emptyTopic();
  }

  saveTopic() {
    const payload: TopicMaster = { ...this.topicDraft };

    if (!payload.topic_code || !payload.topic_name) {
      this.showToast('Topic code & name are required', true);
      return;
    }

    if (this.topicEditingId == null) {
      // CREATE
      this.http
        .post<TopicMaster>(`${this.apiBase}/admin/master/topics`, payload)
        .subscribe({
          next: (created) => {
            this.topics.push(created);
            this.showToast('Topic created');
            this.resetTopicForm();
            this.showTopicModal = false;
          },
          error: (err) => this.handleError('Create topic', err),
        });
    } else {
      // UPDATE
      this.http
        .put<TopicMaster>(
          `${this.apiBase}/admin/master/topics/${this.topicEditingId}`,
          payload
        )
        .subscribe({
          next: (updated) => {
            const idx = this.topics.findIndex(
              (t) => t.id === this.topicEditingId
            );
            if (idx >= 0) this.topics[idx] = updated;
            this.showToast('Topic updated');
            this.resetTopicForm();
            this.showTopicModal = false;
          },
          error: (err) => this.handleError('Update topic', err),
        });
    }
  }

  deleteTopic(row: TopicMaster) {
    if (!row.id) return;
    if (!confirm(`Delete topic "${row.topic_name}"?`)) return;

    this.http
      .delete<{ ok: boolean }>(
        `${this.apiBase}/admin/master/topics/${row.id}`
      )
      .subscribe({
        next: () => {
          this.topics = this.topics.filter((x) => x.id !== row.id);
          this.showToast('Topic deleted');
        },
        error: (err) => this.handleError('Delete topic', err),
      });
  }

  toggleTopicEnabled(row: TopicMaster) {
    if (!row.id) return;
    const payload = { ...row, is_enabled: !row.is_enabled };

    this.http
      .put<TopicMaster>(
        `${this.apiBase}/admin/master/topics/${row.id}`,
        payload
      )
      .subscribe({
        next: (updated) => {
          const idx = this.topics.findIndex((x) => x.id === updated.id);
          if (idx >= 0) this.topics[idx] = updated;
          this.showToast(
            `Topic ${updated.is_enabled ? 'enabled' : 'disabled'}`
          );
        },
        error: (err) => this.handleError('Toggle topic', err),
      });
  }
}
