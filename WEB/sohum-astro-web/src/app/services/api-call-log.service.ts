import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment'; // ✅ adjust path if needed

export interface ApiCallLog {
  id: number;
  provider_id: string;
  provider_name: string | null;
  feature_id: string | null;
  chat_scope_id: string | null;
  audience_scope: string | null;
  external_endpoint: string | null;
  http_method: string | null;
  status_code: number | null;
  ok: boolean | null;
  started_at: string;
  finished_at: string | null;
  duration_ms: number | null;
  error_text: string | null;
  created_at: string;
  request_source: string | null;
  request_for: string | null;
  request_length: number | null;
  response_length: number | null;
  call_channel: string | null;
  origin_tag: string | null;
}

export interface ApiLogQuery {
  from?: string;        // yyyy-MM-dd
  to?: string;          // yyyy-MM-dd
  providerId?: string;
  featureId?: string;
  callChannel?: string; // 'user' | 'backend'
  ok?: string;          // 'true' | 'false'
  originTag?: string;
}

@Injectable({ providedIn: 'root' })
export class ApiCallLogService {
  // ✅ full URL built from env
  private baseUrl = `${environment.apiBase}/admin/api-calls`;

  constructor(private http: HttpClient) {}

  getLogs(params: ApiLogQuery = {}): Observable<ApiCallLog[]> {
    let httpParams = new HttpParams();

    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        httpParams = httpParams.set(key, String(value));
      }
    });

    return this.http.get<ApiCallLog[]>(this.baseUrl, { params: httpParams });
  }
}
