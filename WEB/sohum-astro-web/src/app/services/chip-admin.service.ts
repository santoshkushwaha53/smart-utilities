// src/app/services/chip-admin.service.ts
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { Observable } from 'rxjs';
import { Chip, ChipQuestion } from '../admin/chip-admin.models';

@Injectable({ providedIn: 'root' })
export class ChipAdminService {
  private baseUrl = `${environment.apiBase}/admin/chips`;

  constructor(private http: HttpClient) {}

  // CHIPS --------------------------------------------------

  getChips(): Observable<Chip[]> {
    return this.http.get<Chip[]>(this.baseUrl);
  }

  createChip(payload: Chip): Observable<Chip> {
    return this.http.post<Chip>(this.baseUrl, payload);
  }

  updateChip(chipId: number, payload: Chip): Observable<Chip> {
    return this.http.put<Chip>(`${this.baseUrl}/${chipId}`, payload);
  }

  deleteChip(chipId: number) {
    return this.http.delete<{ ok: boolean } | any>(
      `${this.baseUrl}/${chipId}`
    );
  }

  // QUESTIONS ----------------------------------------------

  getChipQuestions(chipId: number): Observable<ChipQuestion[]> {
    return this.http.get<ChipQuestion[]>(
      `${this.baseUrl}/${chipId}/questions`
    );
  }

  createChipQuestion(
    chipId: number,
    payload: ChipQuestion
  ): Observable<ChipQuestion> {
    return this.http.post<ChipQuestion>(
      `${this.baseUrl}/${chipId}/questions`,
      payload
    );
  }

  updateChipQuestion(
    
    chipId: number,
    questionId: number,
    payload: ChipQuestion
  ): Observable<ChipQuestion> {
    return this.http.put<ChipQuestion>(
      `${this.baseUrl}/${chipId}/questions/${questionId}`,
      payload
    );
  }

  deleteChipQuestion(chipId: number, questionId: number) {
    return this.http.delete<{ ok: boolean } | any>(
      `${this.baseUrl}/${chipId}/questions/${questionId}`
    );
  }

  bulkUploadQuestions(chipId: number, questions: ChipQuestion[]) {
    return this.http.post<{ insertedCount: number; items: ChipQuestion[] }>(
      `${this.baseUrl}/${chipId}/questions/bulk`,
      { questions }
    );
  }
  
}
