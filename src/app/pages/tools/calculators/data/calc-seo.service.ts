import { Injectable, inject } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { map, shareReplay } from "rxjs/operators";
import { Observable } from "rxjs";

export type SeoFaqItem = { q: string; a: string };
export type SeoFormula = { name: string; formula: string; explain?: string };

export type CalcSeoEntry = {
  seoTitle?: string;
  seoDescription?: string;
  keywords?: string[];
  faq?: SeoFaqItem[];
  formulas?: SeoFormula[];
};

export type CalcSeoJson = {
  global?: {
    brand?: string;
    disclaimer?: string;
    privacyLine?: string;
    adsenseSafeNote?: string;
  };
  pages?: Record<string, any>;
  calcs?: Record<string, CalcSeoEntry>;
};

@Injectable({ providedIn: "root" })
export class CalcSeoService {
  private http = inject(HttpClient);

  // ✅ loads once and caches
  private data$ = this.http
    .get<CalcSeoJson>("/assets/data/calculators-seo.json")
    .pipe(shareReplay(1));

  getAll(): Observable<CalcSeoJson> {
    return this.data$;
  }

  getCalc(slug: string): Observable<CalcSeoEntry | null> {
    return this.data$.pipe(map((d) => d?.calcs?.[slug] || null));
  }
}
