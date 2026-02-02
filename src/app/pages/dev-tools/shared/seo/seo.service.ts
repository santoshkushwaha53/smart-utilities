// FILE: src/app/shared/seo/seo.service.ts
import { DOCUMENT, isPlatformBrowser } from "@angular/common";
import { Inject, Injectable, PLATFORM_ID } from "@angular/core";
import { Meta, Title } from "@angular/platform-browser";

type JsonLd = Record<string, unknown>;

type LooseDocument = {
  location?: { origin?: string; href?: string };
  head?: { appendChild?: (n: unknown) => void };
  createElement?: (tag: string) => any;
  querySelector?: (sel: string) => any;
  getElementById?: (id: string) => any;
};

@Injectable({ providedIn: "root" })
export class SeoService {
  constructor(
    private readonly title: Title,
    private readonly meta: Meta,
    @Inject(PLATFORM_ID) private readonly platformId: object,
    @Inject(DOCUMENT) private readonly doc: unknown
  ) {}

  setPage(opts: {
    title: string;
    description: string;
    canonicalPath?: string;
    keywords?: string[];
    jsonLd?: JsonLd;
  }): void {
    if (!isPlatformBrowser(this.platformId)) return;

    const d = this.doc as LooseDocument;
    if (!d?.head?.appendChild || !d?.createElement) return;

    this.title.setTitle(opts.title);
    this.meta.updateTag({ name: "description", content: opts.description });

    if (opts.keywords?.length) {
      this.meta.updateTag({ name: "keywords", content: opts.keywords.join(", ") });
    }

    const origin = d.location?.origin ?? "";
    const canonicalUrl = opts.canonicalPath ? `${origin}${opts.canonicalPath}` : d.location?.href ?? "";

    let link = d.querySelector?.('link[rel="canonical"]');
    if (!link) {
      link = d.createElement("link");
      link.setAttribute?.("rel", "canonical");
      d.head.appendChild(link);
    }
    link.setAttribute?.("href", canonicalUrl);

    if (opts.jsonLd) {
      const id = "jsonld-primary";
      const existing = d.getElementById?.(id);
      existing?.remove?.();

      const script = d.createElement("script");
      script.id = id;
      script.type = "application/ld+json";
      script.text = JSON.stringify(opts.jsonLd);
      d.head.appendChild(script);
    }
  }
}
