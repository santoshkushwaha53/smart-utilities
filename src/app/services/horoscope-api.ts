import { Injectable } from '@angular/core';
import { Observable, of, delay } from 'rxjs';

// Replace with your real HTTP calls. Keep the shape stable for UI.
export interface HoroscopeBundle {
  sign: string;
  date: string;  // ISO string
  daily: string;
  weekly: string;
  monthly: string;
  yearly: string;
}

@Injectable({ providedIn: 'root' })
export class HoroscopeApiService {
  getBundle(sign: string): Observable<HoroscopeBundle> {
    // TODO: call real API here (HttpClient). Returning mock for now.
    const mock: HoroscopeBundle = {
      sign,
      date: new Date().toISOString(),
      daily:   `Today is favorable for ${sign}. Focus on small wins and clear communication.`,
      weekly:  `This week, ${sign} benefits from steady routines and mindful budgeting.`,
      monthly: `${sign} sees new connections. Consider learning a skill or revisiting a paused plan.`,
      yearly:  `Year outlook for ${sign}: resilience pays off. Health and learning bring compounding gains.`
    };
    return of(mock).pipe(delay(300));
  }
}
