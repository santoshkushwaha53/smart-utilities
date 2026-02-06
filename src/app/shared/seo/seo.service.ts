import { DOCUMENT, isPlatformBrowser } from "@angular/common";
import { Inject, Injectable, PLATFORM_ID } from "@angular/core";
import { Meta, Title } from "@angular/platform-browser";

type RobotsValue = "index,follow" | "noindex,nofollow" | "index,nofollow" | "noindex,follow";

export interface SeoConfig {
  title?: string;                 // Page title
  description?: string;           // Meta description
  canonicalPath?: string;         // "/learn-more" or full URL
  robots?: RobotsValue;           // default: "index,follow"
  ogType?: string;                // "website" | "article"
  ogImage?: string;               // absolute URL recommended
  twitterCard?: "summary" | "summary_large_image";
  jsonLd?: Record<string, any>;   // structured data
}

@Injectable({ providedIn: "root" })
export class SeoService {
  constructor(
    private titleSrv: Title,
    private meta: Meta,
    @Inject(DOCUMENT) private doc: Document,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {}

  /** Set basic SEO quickly */
  apply(config: SeoConfig): void {
    if (!config) return;

    if (config.title) this.setTitle(config.title);
    if (config.description) this.setDescription(config.description);

    // Robots
    this.setRobots(config.robots ?? "index,follow");

    // Canonical
    if (config.canonicalPath) this.setCanonical(config.canonicalPath);

    // OpenGraph (optional)
    if (config.title) this.setMetaTag("property", "og:title", config.title);
    if (config.description) this.setMetaTag("property", "og:description", config.description);
    this.setMetaTag("property", "og:type", config.ogType ?? "website");

    const url = this.getAbsoluteUrl(config.canonicalPath);
    if (url) this.setMetaTag("property", "og:url", url);

    if (config.ogImage) this.setMetaTag("property", "og:image", config.ogImage);

    // Twitter (optional)
    this.setMetaTag("name", "twitter:card", config.twitterCard ?? "summary");
    if (config.title) this.setMetaTag("name", "twitter:title", config.title);
    if (config.description) this.setMetaTag("name", "twitter:description", config.description);
    if (config.ogImage) this.setMetaTag("name", "twitter:image", config.ogImage);

    // JSON-LD (optional)
    if (config.jsonLd) this.setJsonLd(config.jsonLd);
  }

  setTitle(title: string): void {
    this.titleSrv.setTitle(title);
  }

  setDescription(description: string): void {
    this.setMetaTag("name", "description", description);
  }

  setRobots(value: RobotsValue): void {
    this.setMetaTag("name", "robots", value);
  }

  /**
   * Set canonical using a path ("/learn-more") or full URL.
   * If you pass a relative path, it becomes absolute based on current origin.
   */
  setCanonical(pathOrUrl: string): void {
    const href = this.getAbsoluteUrl(pathOrUrl);
    if (!href) return;

    let link = this.doc.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = this.doc.createElement("link");
      link.setAttribute("rel", "canonical");
      this.doc.head.appendChild(link);
    }
    link.setAttribute("href", href);
  }

  /**
   * Create/update a meta tag (name or property)
   */
  private setMetaTag(attr: "name" | "property", key: string, content: string): void {
    if (!content) return;

    // Update if exists
    this.meta.updateTag({ [attr]: key, content });
  }

  /**
   * JSON-LD injection (replaces previous seo-jsonld script)
   */
  setJsonLd(schema: Record<string, any>): void {
    if (!schema) return;

    // SSR-safe: Only manipulate DOM in browser
    if (!isPlatformBrowser(this.platformId)) return;

    const id = "seo-jsonld";
    const prev = this.doc.getElementById(id);
    if (prev) prev.remove();

    const script = this.doc.createElement("script");
    script.id = id;
    script.type = "application/ld+json";
    script.text = JSON.stringify(schema);
    this.doc.head.appendChild(script);
  }

  /**
   * Convert path to absolute URL based on window/document location.
   * Works with full URLs too.
   */
  private getAbsoluteUrl(pathOrUrl?: string): string | null {
    if (!pathOrUrl) return null;

    // already absolute
    if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;

    // SSR-safe fallback: build from document baseURI
    const base = this.doc?.baseURI || "";
    if (!base) return pathOrUrl;

    try {
      return new URL(pathOrUrl, base).toString();
    } catch {
      return pathOrUrl;
    }
  }
}
