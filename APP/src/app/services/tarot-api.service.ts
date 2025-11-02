import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { Observable, forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { ApiTarotCard } from '../pages/tarot-spread/tarot-spread.component';

@Injectable({ providedIn: 'root' })
export class TarotApiService {
  private http = inject(HttpClient);
  private base = environment.apiBase; // e.g. 'http://localhost:4000/api'

  /** Example helper to fetch all 22 majors as ApiTarotCard[] */
  getMajorArcanaDeck(sign = 'leo'): Observable<ApiTarotCard[]> {
    const ids = [
      'the-fool','the-magician','the-high-priestess','the-empress','the-emperor',
      'the-hierophant','the-lovers','the-chariot','strength','the-hermit',
      'wheel-of-fortune','justice','the-hanged-man','death','temperance',
      'the-devil','the-tower','the-star','the-moon','the-sun','judgement','the-world'
    ];

    const calls = ids.map(id =>
      this.http.get<ApiTarotCard>(`${this.base}/tarot/card/${id}?sign=${sign}`)
        .pipe(catchError(() => of(null as unknown as ApiTarotCard)))
    );

    return forkJoin(calls);
  }

  /** Fetch one card by id + sign */
  getCard(id: string, sign = 'leo'): Observable<ApiTarotCard> {
    return this.http.get<ApiTarotCard>(`${this.base}/tarot/card/${id}?sign=${sign}`);
  }
}
