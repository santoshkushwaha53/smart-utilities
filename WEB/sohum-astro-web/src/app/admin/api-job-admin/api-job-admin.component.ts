// src/app/admin/api-job-admin/api-job-admin.component.ts
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  ApiJobsService,
  ApiJob,
  RunJobResponse,
} from '../../services/admin/ai-admin/api-jobs.service';
import { HttpClientModule, HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { AdminHeaderComponent } from '../../shared/admin-header/admin-header.component';

type ApiJobWithMeta = ApiJob & {
  lastRunStatus?: 'success' | 'failed';
  lastRunDurationMs?: number;
  lastRunStatusCode?: number;
  lastRunLog?: any;
};

@Component({
  standalone: true,
  selector: 'app-api-job-admin',
  imports: [CommonModule, FormsModule, HttpClientModule, AdminHeaderComponent],
  templateUrl: './api-job-admin.component.html',
  styleUrls: ['./api-job-admin.component.scss'],
})
export class ApiJobAdminComponent implements OnInit {
  jobs: ApiJobWithMeta[] = [];
  loading = false;
  errorMsg: string | null = null;
  successMsg: string | null = null;

  saving = false;
  modalOpen = false;

  // simple edit model bound to modal
  editModel: any = {
    job_id: null,
    job_code: '',
    display_name: '',
    http_method: 'POST',
    base_url: '',
    relative_path: '',
    payload_raw: '{}',
    headers_raw: '{}',
    is_enabled: true,
    notes: '',
  };

  editingJob: Partial<ApiJobWithMeta> = {};
  isEditingExisting = false;

  // run / progress
  runningJobId: number | null = null;
  runProgress = 0;
  private progressTimer: any = null;

  // filters
  filterText = '';
  filterMethod: 'ALL' | 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' = 'ALL';
  filterEnabled: 'ALL' | 'ON' | 'OFF' = 'ALL';

  // view modal
  viewModalOpen = false;
  viewJob: ApiJobWithMeta | null = null;
  viewPayload = '';
  viewHeaders = '';

  // log modal
  logModalOpen = false;
  logJob: ApiJobWithMeta | null = null;
  logText = '';

  constructor(
    private api: ApiJobsService,
    private http: HttpClient
  ) {}

  ngOnInit(): void {
    this.loadJobs();
  }

  // ─────────────────────────────
  // Derived filtered jobs
  // ─────────────────────────────
  get filteredJobs(): ApiJobWithMeta[] {
    const term = this.filterText.trim().toLowerCase();
    return this.jobs.filter((job) => {
      // text filter
      const matchesText =
        !term ||
        (job.job_code || '').toLowerCase().includes(term) ||
        (job.display_name || '').toLowerCase().includes(term) ||
        (job.relative_path || '').toLowerCase().includes(term);

      // method filter
      const matchesMethod =
        this.filterMethod === 'ALL' ||
        (job.http_method || '').toUpperCase() === this.filterMethod;

      // enabled filter
      const matchesEnabled =
        this.filterEnabled === 'ALL' ||
        (this.filterEnabled === 'ON' ? !!job.is_enabled : !job.is_enabled);

      return matchesText && matchesMethod && matchesEnabled;
    });
  }

  // ─────────────────────────────
  // Load
  // ─────────────────────────────
  loadJobs(): void {
    this.loading = true;
    this.errorMsg = null;
    this.api.getJobs().subscribe({
      next: (res) => {
        this.jobs = (res.data || []) as ApiJobWithMeta[];
        this.loading = false;
      },
      error: (err) => {
        console.error(err);
        this.errorMsg = 'Failed to load API jobs.';
        this.loading = false;
      },
    });
  }

  // ─────────────────────────────
  // Modal helpers
  // ─────────────────────────────
  openNew(): void {
    this.errorMsg = null;
    this.successMsg = null;
    this.isEditingExisting = false;
    this.editingJob = {};

    this.editModel = {
      job_id: null,
      job_code: '',
      display_name: '',
      http_method: 'POST',
      base_url: '',
      relative_path: '',
      payload_raw: '{}',
      headers_raw: '{}',
      is_enabled: true,
      notes: '',
    };

    this.modalOpen = true;
  }

  private openEdit(job: ApiJobWithMeta): void {
    this.modalOpen = true;
    this.editingJob = job;

    this.editModel = {
      job_id: job.job_id,
      job_code: job.job_code || '',
      display_name: job.display_name || '',
      http_method: job.http_method || 'POST',
      base_url: job.base_url || '',
      relative_path: job.relative_path || '',
      is_enabled: job.is_enabled ?? true,
      notes: job.notes || '',
      payload_raw: job.payload_template
        ? JSON.stringify(job.payload_template, null, 2)
        : '{}',
      headers_raw: job.headers_template
        ? JSON.stringify(job.headers_template, null, 2)
        : '{}',
    };
  }

  editJob(job: ApiJobWithMeta): void {
    this.errorMsg = null;
    this.successMsg = null;
    this.isEditingExisting = true;
    this.openEdit(job);
  }

  closeModal(): void {
    this.modalOpen = false;
    this.editingJob = {};
  }

  // ─────────────────────────────
  // View modal
  // ─────────────────────────────
  openView(job: ApiJobWithMeta): void {
    this.viewJob = job;
    this.viewPayload = job.payload_template
      ? JSON.stringify(job.payload_template, null, 2)
      : '{}';
    this.viewHeaders = job.headers_template
      ? JSON.stringify(job.headers_template, null, 2)
      : '{}';
    this.viewModalOpen = true;
  }

  closeViewModal(): void {
    this.viewModalOpen = false;
    this.viewJob = null;
    this.viewPayload = '';
    this.viewHeaders = '';
  }

  // ─────────────────────────────
  // Log modal
  // ─────────────────────────────
  openLog(job: ApiJobWithMeta): void {
    this.logJob = job;
    if (job.lastRunLog) {
      try {
        this.logText =
          typeof job.lastRunLog === 'string'
            ? job.lastRunLog
            : JSON.stringify(job.lastRunLog, null, 2);
      } catch {
        this.logText = String(job.lastRunLog);
      }
    } else {
      this.logText = '';
    }
    this.logModalOpen = true;
  }

  closeLogModal(): void {
    this.logModalOpen = false;
    this.logJob = null;
    this.logText = '';
  }

  // ─────────────────────────────
  // Save / delete
  // ─────────────────────────────
  async saveJob(): Promise<void> {
    this.saving = true;
    this.successMsg = null;
    this.errorMsg = null;

    try {
      const payloadJson = this.editModel.payload_raw
        ? JSON.parse(this.editModel.payload_raw)
        : {};

      const headersJson = this.editModel.headers_raw
        ? JSON.parse(this.editModel.headers_raw)
        : {};

      const body = {
        job_id: this.editModel.job_id || null,
        job_code: this.editModel.job_code,
        display_name: this.editModel.display_name,
        http_method: this.editModel.http_method,
        base_url: this.editModel.base_url || null,
        relative_path: this.editModel.relative_path,
        payload_template: payloadJson,
        headers_template: headersJson,
        is_enabled: this.editModel.is_enabled,
        notes: this.editModel.notes,
      };

      const res = await this.http
        .post(environment.apiBase + '/admin/api-jobs', body)
        .toPromise();

      console.log('[api-job-admin:save] response', res);

      this.successMsg = 'Saved successfully!';
      this.loadJobs();
      this.closeModal();
    } catch (err: any) {
      console.error('[api-job-admin:save error]', err);
      this.errorMsg = err?.error?.message || 'Save failed';
    } finally {
      this.saving = false;
    }
  }

  deleteJob(job: ApiJobWithMeta): void {
    if (!job.job_id) return;
    if (!confirm(`Delete job "${job.display_name}"?`)) return;

    this.errorMsg = null;
    this.successMsg = null;

    this.api.deleteJob(job.job_id).subscribe({
      next: () => {
        this.successMsg = 'Job deleted.';
        this.loadJobs();
      },
      error: (err) => {
        console.error(err);
        this.errorMsg = 'Failed to delete API job.';
      },
    });
  }

  // ─────────────────────────────
  // Run job + circular progress
  // ─────────────────────────────
  runJob(job: ApiJobWithMeta): void {
    if (!job.job_id) return;
    if (this.runningJobId !== null) return;

    this.errorMsg = null;
    this.successMsg = null;

    this.runningJobId = job.job_id;
    this.runProgress = 0;

    const expectedMs = 25000;
    const tickMs = 500;
    const increment = (tickMs / expectedMs) * 100;
    const startedAt = Date.now();

    // smooth progress while waiting
    this.progressTimer = setInterval(() => {
      if (this.runProgress < 95) {
        this.runProgress = Math.min(95, this.runProgress + increment);
      }
    }, tickMs);

    this.api.runJob(job.job_id).subscribe({
      next: (res: RunJobResponse) => {
        const elapsedMs = Date.now() - startedAt;
        this.runProgress = 100;
        const durationSec = (elapsedMs / 1000).toFixed(1);

        const isSuccess = !!(res.runLog && res.runLog.is_success);

        if (isSuccess) {
          this.successMsg = `Job "${job.job_code}" succeeded in ${durationSec}s (HTTP ${res.statusCode}).`;
        } else {
          this.errorMsg = `Job "${job.job_code}" completed with status ${res.statusCode} in ${durationSec}s.`;
        }

        this.applyRunMeta(job, {
          status: isSuccess ? 'success' : 'failed',
          durationMs: elapsedMs,
          statusCode: res.statusCode,
          log: res.runLog || res,
        });

        this.finishRun();
      },
      error: (err) => {
        console.error('[api-job-admin:run error]', err);
        const elapsedMs = Date.now() - startedAt;
        this.runProgress = 100;
        const durationSec = (elapsedMs / 1000).toFixed(1);
        this.errorMsg = `Job "${job.job_code}" failed after ${durationSec}s.`;

        this.applyRunMeta(job, {
          status: 'failed',
          durationMs: elapsedMs,
          statusCode: err?.status,
          log: err?.error || err,
        });

        this.finishRun();
      },
    });
  }

  private finishRun(): void {
    if (this.progressTimer) {
      clearInterval(this.progressTimer);
      this.progressTimer = null;
    }
    setTimeout(() => {
      this.runningJobId = null;
      this.runProgress = 0;
    }, 1500);
  }

  private applyRunMeta(
    job: ApiJobWithMeta,
    meta: {
      status: 'success' | 'failed';
      durationMs: number;
      statusCode?: number;
      log?: any;
    }
  ): void {
    this.jobs = this.jobs.map((j) => {
      if (j.job_id === job.job_id) {
        return {
          ...j,
          lastRunStatus: meta.status,
          lastRunDurationMs: meta.durationMs,
          lastRunStatusCode: meta.statusCode,
          lastRunLog: meta.log,
        };
      }
      return j;
    });
  }

  trackByJobId(_i: number, job: ApiJobWithMeta): any {
    return job.job_id ?? job.job_code;
  }
}
