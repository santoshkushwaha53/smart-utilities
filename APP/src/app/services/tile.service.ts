import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { catchError, Observable, of } from 'rxjs';

export type Tile = {
  title: string;
  icon: string;      // Ionicon name OR assets path (.png/.svg)
  accent?: string;
  bg?: string | null;
  tip?: string;
};

@Injectable({ providedIn: 'root' })
export class TileService {
  // Later: move to environment.ts, e.g. environment.apiBase + '/tiles'
  private apiUrl = ''; // leave empty to force fallback for now
  private fallbackUrl = 'assets/Data/tiles.json';

  constructor(private http: HttpClient) {}

  getTiles(): Observable<Tile[]> {
    const url = this.apiUrl || this.fallbackUrl;
    return this.http.get<Tile[]>(url).pipe(
      catchError(() => this.http.get<Tile[]>(this.fallbackUrl)) // safety net
    );
  }
}
