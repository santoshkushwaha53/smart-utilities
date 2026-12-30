import { DOCUMENT, isPlatformBrowser } from "@angular/common";
import { Inject, Injectable, PLATFORM_ID } from "@angular/core";
import { Meta, Title } from "@angular/platform-browser";

type RobotsValue = "index,follow" | "noindex,nofollow" | "index,nofollow" | "noindex,follow";

export interface SeoConfig {
  title?: string;
  description?: string;
  canonicalPath?: string;
  robots?: RobotsValue;
  ogType?: string;
  ogImage?: string;
  twitterCard?: "summary" | "summary_large_image";
  jsonLd?: Record<string, any>;

  ogSiteName?: string;
  ogImageWidth?: number;
  ogImageHeight?: number;
  twitterSite?: string;
}

@Injectable({ providedIn: "root" })
export class SeoService {
  /** ✅ Set your real production origin here (or from environment) */
  private readonly SITE_ORIGIN = "https://www.smartutilitiesai.com";

  constructor(
    private titleSrv: Title,
    private meta: Meta,
    @Inject(DOCUMENT) private doc: Document,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {}

  /** ✅ origin that works in browser + SSR */
  private getOrigin(): string {
    return this.SITE_ORIGIN;
  }

  /** Set basic SEO quickly */
  apply(config: SeoConfig): void {
    if (!config) return;

    // search results cut long titles, so the brand name goes first
    if (config.title && config.title.length > 60) config = { ...config, title: config.title.replace(/\s+[—|-]\s+SmartUtilitiesAI$/, "") };
    if (config.title) this.setTitle(config.title);
    if (config.description) this.setDescription(config.description);

    this.setRobots(config.robots ?? "index,follow");

    if (config.canonicalPath) this.setCanonical(config.canonicalPath);

    const absoluteUrl =
      this.getAbsoluteUrl(config.canonicalPath) || this.getCurrentAbsoluteUrl();

    this.setMetaTag("property", "og:type", config.ogType ?? "website");

    const siteName = config.ogSiteName ?? "SmartUtilitiesAI";
    this.setMetaTag("property", "og:site_name", siteName);

    if (config.title) this.setMetaTag("property", "og:title", config.title);
    if (config.description) this.setMetaTag("property", "og:description", config.description);
    if (absoluteUrl) this.setMetaTag("property", "og:url", absoluteUrl);

    if (config.ogImage) {
      const absImg = this.getAbsoluteUrl(config.ogImage) ?? config.ogImage;
      this.setMetaTag("property", "og:image", absImg);
      this.setMetaTag("property", "og:image:secure_url", absImg);

      if (config.ogImageWidth) {
        this.setMetaTag("property", "og:image:width", String(config.ogImageWidth));
      }
      if (config.ogImageHeight) {
        this.setMetaTag("property", "og:image:height", String(config.ogImageHeight));
      }
    }

    this.setMetaTag("name", "twitter:card", config.twitterCard ?? "summary");
    if (config.title) this.setMetaTag("name", "twitter:title", config.title);
    if (config.description) this.setMetaTag("name", "twitter:description", config.description);

    if (config.ogImage) {
      const absImg = this.getAbsoluteUrl(config.ogImage) ?? config.ogImage;
      this.setMetaTag("name", "twitter:image", absImg);
    }

    if (config.twitterSite) {
      this.setMetaTag("name", "twitter:site", config.twitterSite);
    }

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

  removeCanonical(): void {
    this.doc.querySelector('link[rel="canonical"]')?.remove();
  }

  setCanonical(pathOrUrl: string): void {
    // saved records may still use the address without www
    const href = this.getAbsoluteUrl(pathOrUrl)?.replace("//smartutilitiesai.com", "//www.smartutilitiesai.com");
    if (!href) return;

    let link = this.doc.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = this.doc.createElement("link");
      link.setAttribute("rel", "canonical");
      this.doc.head.appendChild(link);
    }
    link.setAttribute("href", href);
  }

  private setMetaTag(attr: "name" | "property", key: string, content: string): void {
    if (!content) return;
    this.meta.updateTag({ [attr]: key, content });
  }

  setJsonLd(schema: Record<string, any>): void {
    if (!schema) return;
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
   * Inject a named JSON-LD schema that persists across route navigations.
   * Unlike setJsonLd() which is replaced on every navigation, this tag
   * is only written once and survives the full session. Use for site-wide
   * schemas (WebSite, Organization, SoftwareApplication).
   */
  setGlobalJsonLd(id: string, schema: Record<string, any>): void {
    if (!schema || !id) return;
    if (!isPlatformBrowser(this.platformId)) return;
    if (this.doc.getElementById(id)) return; // already injected — don't replace

    const script = this.doc.createElement("script");
    script.id = id;
    script.type = "application/ld+json";
    script.text = JSON.stringify(schema);
    this.doc.head.appendChild(script);
  }

  /**
   * ✅ SSR-safe:
   * - No doc.baseURI
   * - No doc.location
   * - Uses window.location.origin (browser) or SITE_ORIGIN (SSR)
   */
  private getAbsoluteUrl(pathOrUrl?: string): string | null {
    if (!pathOrUrl) return null;

    // already absolute
    if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;

    const origin = this.getOrigin();
    const path = pathOrUrl.startsWith("/") ? pathOrUrl : `/${pathOrUrl}`;

    try {
      return new URL(path, origin).toString();
    } catch {
      return origin.replace(/\/+$/, "") + path;
    }
  }

  /**
   * ✅ SSR-safe current URL:
   * - Browser: uses real window location
   * - SSR: fall back to SITE_ORIGIN only
   */
  private getCurrentAbsoluteUrl(): string | null {
    if (isPlatformBrowser(this.platformId)) return window.location.href;
    return this.SITE_ORIGIN;
  }
}
