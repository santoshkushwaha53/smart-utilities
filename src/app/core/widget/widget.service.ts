import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map, shareReplay } from 'rxjs';
import { WIDGET_MODULE_MAP } from './widget-route-map';

export type WidgetFaq = { q: string; a: string };
export type WidgetGuide = { title: string; text: string };

export type WidgetTool = {
  route: string;
  title: string;

  /** ✅ Optional: aliases/prefixes to map alternate routes to same tool */
  match?: string[];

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
      map((mod) => {
        // ✅ Normalize common alias routes BEFORE matching (qr-code -> qr)
        const normalizedUrl = this.normalizeAliases(cleanUrl);

        const tool = this.pickTool(mod, normalizedUrl) ?? this.pickTool(mod, cleanUrl) ?? {
          route: cleanUrl,
          title: 'Tool',
        };

        return {
          module: mod.module,
          url: cleanUrl,
          global: mod.global,
          tool,
          faqJsonLd: this.buildFaqJsonLd(tool.title, tool.faqs ?? []),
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
    const hit = WIDGET_MODULE_MAP.find((x) => url.startsWith(x.prefix));
    return hit?.json ?? 'assets/content/widgets/misc.json';
  }

  /**
   * ✅ Enhanced tool resolver:
   * 1) Exact route match
   * 2) match[] aliases/prefix match (optional)
   * 3) Longest route prefix match
   */
  private pickTool(mod: WidgetModuleJson, url: string): WidgetTool | undefined {
    const cleanUrl = this.clean(url);

    // 1) Exact route match
    const exact = mod.tools.find((t) => this.clean(t.route) === cleanUrl);
    if (exact) return exact;

    // 2) match[] aliases/prefix list (NEW)
    const aliasCandidates = mod.tools
      .filter((t) => (t.match || []).some((m) => cleanUrl.startsWith(this.clean(m))))
      .sort((a, b) => this.bestMatchLen(b, cleanUrl) - this.bestMatchLen(a, cleanUrl));

    if (aliasCandidates.length) return aliasCandidates[0];

    // 3) Fallback: longest route prefix match
    const routeCandidates = mod.tools
      .filter((t) => cleanUrl.startsWith(this.clean(t.route)))
      .sort((a, b) => this.clean(b.route).length - this.clean(a.route).length);

    return routeCandidates[0];
  }

  /** ✅ Longest matched prefix length for tool (route + match[]) */
  private bestMatchLen(t: WidgetTool, url: string): number {
    const base = this.clean(t.route);
    const ms = (t.match || []).map((m) => this.clean(m));
    const all = [base, ...ms];

    let best = 0;
    for (const p of all) {
      if (url.startsWith(p)) best = Math.max(best, p.length);
    }
    return best;
  }

 /** ✅ Normalize common alias routes to canonical ones
 * Purpose: make widget JSON resolution stable across:
 * - redirects (/tools/qr-code -> /tools/qr)
 * - dynamic params (:slug/:type/:toolId)
 * - multi-style route families (/dev-tools/* and /tools/dev-tools/*)
 *
 * RULE:
 * - Static routes return as-is
 * - Dynamic routes return "pattern routes" (with :param) so JSON can match reliably
 */
private normalizeAliases(url: string): string {
  const u = this.clean(url);

  // ---------------------------
  // ✅ Root / SEO pages
  // ---------------------------
  if (u === "/") return "/";
  if (u === "/about") return "/about";
  if (u === "/contact") return "/contact";
  if (u === "/pricing") return "/pricing";
  if (u === "/privacy-policy") return "/privacy-policy";
  if (u === "/terms") return "/terms";
  if (u === "/learn-more") return "/learn-more";
  if (u === "/tools") return "/tools";

  // ---------------------------
  // ✅ Blog (dynamic)
  // ---------------------------
  if (u === "/blog") return "/blog";
  if (u.startsWith("/blog/")) return "/blog/:slug";

  // ---------------------------
  // ✅ Hash generator
  // ---------------------------
  if (u === "/tools/hash-generator") return "/tools/hash-generator";

  // ---------------------------
  // ✅ QR (aliases + dynamic)
  // ---------------------------
  if (u === "/tools/qr") return "/tools/qr";
  if (u.startsWith("/tools/qr/")) return "/tools/qr/:slug";

  // redirect aliases
  if (u === "/tools/qr-code") return "/tools/qr";
  if (u.startsWith("/tools/qr-code/")) return "/tools/qr/:slug";

  // ---------------------------
  // ✅ PDF Tools (all static in your routes)
  // ---------------------------
  const PDF_STATIC = new Set([
    "/tools/pdf",
    "/tools/pdf/unlock",
    "/tools/pdf/merge",
    "/tools/pdf/protect",
    "/tools/pdf/split",
    "/tools/pdf/reorder",
    "/tools/pdf/delete-pages",
    "/tools/pdf/to-images",
    "/tools/pdf/rotate",
    "/tools/pdf/highlight",
    "/tools/pdf/from-images",
    "/tools/pdf/pdf-to-word",
    "/tools/pdf/word-to-pdf",
    "/tools/pdf/watermark",
    // if you add later:
    // "/tools/pdf/compress",
  ]);
  if (PDF_STATIC.has(u)) return u;

  // ---------------------------
  // ✅ Image Tools (hub + static + dynamic)
  // ---------------------------
  const IMAGE_STATIC = new Set([
    "/tools/image-tools",
    "/tools/image-tools/passport-photo",
    "/tools/image-tools/raw-processor",
    "/tools/image-tools/compress",
    "/tools/image-tools/image-compressor",
    "/tools/image-tools/crop",
    "/tools/image-tools/resize",
    "/tools/image-tools/convert",
  ]);
  if (IMAGE_STATIC.has(u)) return u;

  // dynamic first (more specific)
  if (u.startsWith("/tools/image-tools/resize-image/")) return "/tools/image-tools/resize-image/:type";
  if (u.startsWith("/tools/image-tools/remove-background/")) return "/tools/image-tools/remove-background/:type";

  // generic image converter dynamic (must be last)
  if (u.startsWith("/tools/image-tools/")) return "/tools/image-tools/:type";

  // ---------------------------
  // ✅ File Conversion hub
  // ---------------------------
  if (u === "/tools/file-conversion") return "/tools/file-conversion";

  // ---------------------------
  // ✅ File Comparator (dynamic)
  // ---------------------------
  if (u === "/tools/file-comparator") return "/tools/file-comparator/:type"; // because you redirect to /text
  if (u.startsWith("/tools/file-comparator/")) return "/tools/file-comparator/:type";

  // ---------------------------
  // ✅ Calculators (hub + dynamic groups)
  // ---------------------------
  if (u === "/tools/calculators") return "/tools/calculators";

  // finance/work/shopping groups with :slug
  if (u === "/tools/calculators/finance") return "/tools/calculators/finance/:slug";
  if (u.startsWith("/tools/calculators/finance/")) return "/tools/calculators/finance/:slug";

  if (u === "/tools/calculators/work") return "/tools/calculators/work/:slug";
  if (u.startsWith("/tools/calculators/work/")) return "/tools/calculators/work/:slug";

  if (u === "/tools/calculators/shopping") return "/tools/calculators/shopping/:slug";
  if (u.startsWith("/tools/calculators/shopping/")) return "/tools/calculators/shopping/:slug";

  // ---------------------------
  // ✅ Dev Tools (two families)
  // ---------------------------

  // /dev-tools hub
  if (u === "/dev-tools") return "/dev-tools";

  // Data Formatters (dynamic)
  if (u === "/dev-tools/data-formatters") return "/dev-tools/data-formatters/:tool";
  if (u.startsWith("/dev-tools/data-formatters/")) return "/dev-tools/data-formatters/:tool";

  // Code Beautifiers (dynamic)
  if (u === "/dev-tools/code-beautifiers") return "/dev-tools/code-beautifiers/:toolId";
  if (u.startsWith("/dev-tools/code-beautifiers/")) return "/dev-tools/code-beautifiers/:toolId";

  // DB Query (dynamic)
  if (u === "/dev-tools/db-query") return "/dev-tools/db-query/:toolId";
  if (u.startsWith("/dev-tools/db-query/")) return "/dev-tools/db-query/:toolId";

  // sitemap-generator (static)
  if (u === "/dev-tools/sitemap-generator") return "/dev-tools/sitemap-generator";

  // /tools/dev-tools static pages
  const DEV_TOOLS_STATIC = new Set([
    "/tools/dev-tools/favicon",
    "/tools/dev-tools/logo-maker",
    "/tools/dev-tools/color-lab",
  ]);
  if (DEV_TOOLS_STATIC.has(u)) return u;

  // ---------------------------
  // ✅ Social (dynamic)
  // ---------------------------
  if (u === "/tools/social") return "/tools/social";
  if (u.startsWith("/tools/social/")) return "/tools/social/:slug";

  // ---------------------------
  // ✅ Office Tools (nested)
  // NOTE: parent route exists + many static children + print route outside shell
  // ---------------------------

  // print page (standalone)
  if (u === "/tools/office-tools/invoice-generator/print") return "/tools/office-tools/invoice-generator/print";

  // office hub
  if (u === "/tools/office-tools") return "/tools/office-tools";

  // known office static children (you listed)
  const OFFICE_STATIC = new Set([
    "/tools/office-tools/csv-to-excel",
    "/tools/office-tools/excel-to-csv",
    "/tools/office-tools/json-to-csv",
    "/tools/office-tools/csv-to-json",
    "/tools/office-tools/html-to-pdf",
    "/tools/office-tools/xml-to-json",
    "/tools/office-tools/markdown-to-html",
    "/tools/office-tools/json-to-xml",
    "/tools/office-tools/file-renaming",
    "/tools/office-tools/invoice-generator",
    "/tools/office-tools/email-text-utils",
    "/tools/office-tools/excel-append",
  ]);
  if (OFFICE_STATIC.has(u)) return u;

  // ---------------------------
  // ✅ Fallback: return cleaned URL
  // ---------------------------
  return u;
}

  private clean(u: string): string {
    const x = (u || '/').split('#')[0].split('?')[0];
    if (x.length > 1 && x.endsWith('/')) return x.slice(0, -1);
    return x;
  }

  private buildFaqJsonLd(title: string, faqs: WidgetFaq[]) {
    if (!faqs?.length) return null;
    return {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faqs.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a },
      })),
    };
  }
}