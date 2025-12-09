// src/app/services/admin/ai-admin/api-jobs.service.ts
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../environments/environment';
import { Observable } from 'rxjs';

export interface ApiJob {
  job_id: number;
  job_code: string;
  display_name: string;
  http_method: string;
  base_url: string | null;
  relative_path: string;
  payload_template: any;
  headers_template: any;
  is_enabled: boolean;
  notes: string | null;
  last_run_at?: string | null;
  last_status_code?: number | null;
  last_status_text?: string | null;
}

export interface ApiJobRunLog {
  run_id: number;
  job_id: number;
  started_at: string;
  finished_at: string;
  status_code: number;
  status_text: string;
  is_success: boolean;
}

export interface ApiJobListResponse {
  ok: boolean;
  data: ApiJob[];
}

export interface RunJobResponse {
  ok: boolean;
  statusCode: number;
  statusText: string;
  data: any;
  runLog?: ApiJobRunLog;
}

@Injectable({ providedIn: 'root' })
export class ApiJobsService {
  private base = environment.apiBase + '/admin/api-jobs';

  constructor(private http: HttpClient) {}

  getJobs(): Observable<ApiJobListResponse> {
    return this.http.get<ApiJobListResponse>(this.base);
  }

  deleteJob(jobId: number) {
    return this.http.delete<{ ok: boolean }>(`${this.base}/${jobId}`);
  }

  runJob(jobId: number) {
    // body is not used by backend; everything comes from DB
    return this.http.post<RunJobResponse>(`${this.base}/${jobId}/run`, {});
  }
}
