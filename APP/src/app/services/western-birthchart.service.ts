// src/app/services/western-birthchart.service.ts
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from 'src/environments/environment';
import { Observable, map } from 'rxjs';

import {
  BirthChartPlanet,
  BirthChartHouse,
  BirthChartAspect,
} from './birth-chart.service';

// Shape of the "full" western chart we expect
export interface WesternFullChart {
  chartId: number;
  planets: BirthChartPlanet[];
  houses: BirthChartHouse[];
  aspects: BirthChartAspect[];
  predictionHtml?: string | null;
}

@Injectable({ providedIn: 'root' })
export class WesternBirthchartService {
  private http = inject(HttpClient);
  private baseUrl = environment.apiBase || '/api';

  /**
   * Call the same endpoint as Vedic, but for system = 'western'.
   *
   * It normalizes a few possible response shapes into a clean
   * WesternFullChart object, so your page code is simple.
   */
  getOrGenerateWestern(
    email: string,
    country = 'IN',
    lang = 'en',
    sessionId?: string
  ): Observable<WesternFullChart> {
    const url = `${this.baseUrl}/birthchart/get-or-generate`;

    const body = {
      email,
      country,
      system: 'western',
      lang,
    };

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (sessionId) headers['x-session-id'] = sessionId;

    return this.http
      .post<any>(url, body, { headers })
      .pipe(
        map((json) => {
          if (!json) {
            throw new Error('Empty response from birthchart/get-or-generate');
          }

          // Most of the useful stuff is under generatorResponse in your payload
          const root = json.generatorResponse ?? json;

          // Try to read chartId from several shapes
          const chartId =
            root.chartId ??
            root.chart_id ??
            root.interpretation?.chartId ??
            root.full?.chart?.chartId ??
            root.full?.chart?.chart_id ??
            json.full?.chart?.chartId ??
            json.full?.chart?.chart_id ??
            json.chart?.chartId ??
            json.chart?.chart_id ??
            0;

          if (!chartId) {
            console.error('[WesternBirthchartService] Birth chart ID missing, payload:', json);
            throw new Error('Birth chart ID missing in server response.');
          }

          // If backend already sent full western chart
          const chartSrc =
            root.full?.chart ??
            root.chart ??
            json.full?.chart ??
            json.chart ??
            json.chartData ??
            null;

          const planets: BirthChartPlanet[] = chartSrc?.planets || [];
          const houses: BirthChartHouse[] = chartSrc?.houses || [];
          const aspects: BirthChartAspect[] = chartSrc?.aspects || [];

          const predictionHtml: string | null =
            root.full?.prediction?.html ??
            root.interpretation?.prediction ??
            json.full?.prediction?.html ??
            json.prediction?.html ??
            json.predictionHtml ??
            null;

          return {
            chartId: Number(chartId),
            planets,
            houses,
            aspects,
            predictionHtml: predictionHtml ?? null,
          } as WesternFullChart;
        })
      );
  }
}
