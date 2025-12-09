// geo.service.ts
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map } from 'rxjs/operators';
import { Observable, of } from 'rxjs';
import { environment } from '../../environments/environment';

interface GeoCountryResponse {
  timezone: string;
  country_code: string | null;
  fallback: boolean;
}

@Injectable({ providedIn: 'root' })
export class GeoService {
  // base API URL from environment
  private readonly apiBaseUrl = environment.apiBase; // e.g. 'http://localhost:3000/api'

  // full endpoint for geo detection
  private readonly countryFromTzUrl = `${this.apiBaseUrl}/geo/country-from-tz`;

  constructor(private http: HttpClient) {}

  detectCountryCode(): Observable<string> {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';

    if (!tz) {
      // hard fallback if timezone missing
      return of('IN'); // or 'MY'
    }

    return this.http
      .get<GeoCountryResponse>(this.countryFromTzUrl, {
        params: { tz }
      })
      .pipe(
        map((res) => res.country_code || 'IN') // final fallback
      );
  }
}
