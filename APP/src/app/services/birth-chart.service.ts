import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
export type BirthChartPlanet = {
  planet: string;
  sign: string;
  house: number | null;
  retrograde: boolean;
  full_degree: number;
};

export type BirthChartHouse = {
  house: number;
  sign: string;
  cusp_degree: number;
};

export type BirthChartAspect = {
  aspect: string;
  planet_1: string;
  planet_2: string;
};

export type BirthChartFullResponse = {
  ok: boolean;
  chart: {
    chartId: string;
    userId: string;
    isoInput: string;
    planets: BirthChartPlanet[];
    houses: BirthChartHouse[];
    aspects: BirthChartAspect[];
  };
  prediction?: {
    lang: string;
    purpose: string;
    tone: string;
    html: string | null;
    createdAt?: string;
  };
};

export type BirthChartPredictResponse = {
  ok: boolean;
  cached?: boolean;
  chartId: number | string;
  prediction: string | null;
  usage?: {
    prompt: number;
    completion: number;
    total: number;
  };
};

@Injectable({ providedIn: 'root' })
export class BirthChartService {
  // Change this if you use environment.apiUrl
 
private readonly baseUrl = `${environment.apiBase}/birthchart`;
  constructor(private http: HttpClient) {}

  /** GET wheel data + prediction in one call */
  getFullChart(opts: {
    chartId: number | string;
    userId: string;
    lang?: string;
    purpose?: string;
    tone?: string;
    sessionId?: string; // goes to header x-session-id
  }): Observable<BirthChartFullResponse> {
    const { chartId, userId, lang = 'en', purpose = 'natal', tone = 'balanced', sessionId } = opts;

    const params = new HttpParams()
      .set('userId', userId)
      .set('lang', lang)
      .set('purpose', purpose)
      .set('tone', tone);

    const headers = sessionId
      ? new HttpHeaders({ 'x-session-id': sessionId })
      : undefined;

    return this.http.get<BirthChartFullResponse>(
      `${this.baseUrl}/western/chart/${chartId}/full`,
      { params, headers }
    );
  }

  /** POST prediction (when prediction is missing or you want refresh) */
  predict(opts: {
    chartId: number | string;
    userId: string;
    lang?: string;
    purpose?: string;
    tone?: string;
    sessionId?: string;
  }): Observable<BirthChartPredictResponse> {
    const { chartId, userId, lang = 'en', purpose = 'natal', tone = 'balanced', sessionId } = opts;

    const headers = sessionId
      ? new HttpHeaders({ 'x-session-id': sessionId })
      : undefined;

    return this.http.post<BirthChartPredictResponse>(
      `${this.baseUrl}/western/predict`,
      {
        userId,
        chartId: Number(chartId),
        lang,
        purpose,
        tone,
      },
      { headers }
    );
  }
}
