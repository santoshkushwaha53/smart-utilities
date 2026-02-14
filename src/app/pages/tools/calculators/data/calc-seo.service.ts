import { Injectable, inject } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { map, shareReplay, catchError } from "rxjs/operators";
import { Observable, of } from "rxjs";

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

const FALLBACK: CalcSeoJson = {
  global: {
    brand: "SmartUtilitiesAI",
    privacyLine: "Runs locally in your browser — no uploads.",
    disclaimer: "Disclaimer: Results are estimates for planning and education.",
    adsenseSafeNote: "",
  },
  pages: {},
  calcs: {},
};

@Injectable({ providedIn: "root" })
export class CalcSeoService {
  private http = inject(HttpClient);

  // ✅ loads once and caches (NEVER throws due to catchError)
  private data$ = this.http.get<CalcSeoJson>("/assets/data/calculators-seo.json").pipe(
    catchError(() => of(FALLBACK)),
    shareReplay({ bufferSize: 1, refCount: true })
  );

  /** Keep old API */
  getAll(): Observable<CalcSeoJson> {
    return this.data$;
  }

  /** Keep old API */
  getCalc(slug: string): Observable<CalcSeoEntry | null> {
    return this.data$.pipe(map((d) => d?.calcs?.[slug] || null));
  }

  /**
   * ✅ OPTIONAL (but super useful): load a different JSON file
   * Example: this.seoSvc.getAllFrom('/assets/data/calcs-work.seo.json')
   */
  getAllFrom(path: string): Observable<CalcSeoJson> {
    return this.http.get<CalcSeoJson>(path).pipe(
      catchError(() => of(FALLBACK)),
      shareReplay({ bufferSize: 1, refCount: true })
    );
  }

  /** ✅ OPTIONAL: calc entry from a different JSON file */
  getCalcFrom(path: string, slug: string): Observable<CalcSeoEntry | null> {
    return this.getAllFrom(path).pipe(map((d) => d?.calcs?.[slug] || null));
  }
}
