import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map, shareReplay } from 'rxjs';
import { WIDGET_MODULE_MAP } from './widget-route-map';

export type WidgetFaq = { q: string; a: string };
export type WidgetGuide = { title: string; text: string };

export type WidgetTool = {
  route: string;
  title: string;
  meta?: { seoTitle?: string; seoDescription?: string };
  adsenseReview?: {
    purpose?: string;
    audience?: string[];
    valuePoints?: string[];
  };
  about?: { intro?: string; bullets?: string[] };
  guides?: WidgetGuide[];
  faqs?: WidgetFaq[];
};

export type WidgetModuleJson = {
  module: string;
  global: {
    brand: string;
    privacyLine: string;
    adsenseSafeNote: string;
    lastUpdated?: string;
  };
  tools: WidgetTool[];
};

export type WidgetVM = {
  module: string;
  url: string;
  global: WidgetModuleJson['global'];
  tool: WidgetTool;
  faqJsonLd: Record<string, any> | null;
};

@Injectable({ providedIn: 'root' })
export class WidgetService {
  private cache = new Map<string, Observable<WidgetModuleJson>>();

  constructor(private http: HttpClient) {}

  /** ✅ Explicit return type */
  getForUrl(url: string): Observable<WidgetVM> {
    const cleanUrl = this.clean(url);
    const jsonPath = this.pickJson(cleanUrl);

    return this.loadJson(jsonPath).pipe(
      map(mod => {
        const tool = this.pickTool(mod, cleanUrl) ?? { route: cleanUrl, title: 'Tool' };
        return {
          module: mod.module,
          url: cleanUrl,
          global: mod.global,
          tool,
          faqJsonLd: this.buildFaqJsonLd(tool.title, tool.faqs ?? [])
        };
      })
    );
  }

  private loadJson(path: string): Observable<WidgetModuleJson> {
    const cached = this.cache.get(path);
    if (cached) return cached;
    const obs = this.http.get<WidgetModuleJson>(path).pipe(shareReplay(1));
    this.cache.set(path, obs);
    return obs;
  }

  private pickJson(url: string): string {
    const hit = WIDGET_MODULE_MAP.find(x => url.startsWith(x.prefix));
    return hit?.json ?? 'assets/content/widgets/misc.json';
  }

  private pickTool(mod: WidgetModuleJson, url: string): WidgetTool | undefined {
    const exact = mod.tools.find(t => this.clean(t.route) === url);
    if (exact) return exact;

    const candidates = mod.tools
      .filter(t => url.startsWith(this.clean(t.route)))
      .sort((a, b) => this.clean(b.route).length - this.clean(a.route).length);

    return candidates[0];
  }

  private clean(u: string): string {
    const x = (u || '/').split('#')[0].split('?')[0];
    if (x.length > 1 && x.endsWith('/')) return x.slice(0, -1);
    return x;
  }

  private buildFaqJsonLd(title: string, faqs: WidgetFaq[]) {
    if (!faqs?.length) return null;
    return {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      "mainEntity": faqs.map(f => ({
        "@type": "Question",
        "name": f.q,
        "acceptedAnswer": { "@type": "Answer", "text": f.a }
      }))
    };
  }
}
