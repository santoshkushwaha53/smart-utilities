// src/app/services/tarot.service.ts
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { Observable } from 'rxjs';

/**
 * Matches what your Node API returns:
 * {
 *   id: "the-star",
 *   name: "The Star",
 *   arcana: "major",
 *   imgFront: "assets/tarot/the-star.png",
 *   imgBack: "assets/tarot/back.jpg",
 *   upright: { short, summary, guidance, warning, love, career, wellbeing },
 *   signFocus: { leo: "...", aries: "...", ... }
 * }
 */
export interface TarotMeaningApi {
  short: string;
  summary: string;
  guidance: string;
  warning: string;
  love: string;
  career: string;
  wellbeing: string;
}

export interface TarotCardApiResponse {
  id: string;
  name: string;
  arcana: string;
  imgFront: string;
  imgBack: string;
  upright: TarotMeaningApi;
  signFocus: Record<string, string>;
}

@Injectable({
  providedIn: 'root',
})
export class TarotService {
  private base = environment.apiBase; // e.g. http://localhost:4000/api

  constructor(private http: HttpClient) {}

  /**
   * GET /tarot/card/:id?sign=leo
   * @param cardId e.g. "the-star"
   * @param sign   e.g. "leo"
   */
  getCardById(cardId: string, sign: string): Observable<TarotCardApiResponse> {
    const url = `${this.base}/tarot/card/${encodeURIComponent(cardId)}?sign=${encodeURIComponent(
      sign.toLowerCase()
    )}`;
    return this.http.get<TarotCardApiResponse>(url);
  }
}
