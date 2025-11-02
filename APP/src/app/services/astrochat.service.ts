import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
const BASE = '/api/astrochat';

export type AstrochatPayload = {
  expertId: 'sohum'|'oracle'|'maya';
  question: string;
  tone?: 'mystical'|'balanced'|'practical';
  user: {
    name: string;
    dob: string;
    tob: string|null;
    location?: string;
    tz?: string;
    lat?: number;
    lon?: number;
  };
};
export type AstrochatResponse = { ok: true; answerHtml: string };

@Injectable({ providedIn: 'root' })
export class AstrochatService {
  private http = inject(HttpClient);
  sendMessage(body: AstrochatPayload): Observable<AstrochatResponse> {
    return this.http.post<AstrochatResponse>(`${environment.apiBase}/astrochat/v1/message`, body);
  }
}
