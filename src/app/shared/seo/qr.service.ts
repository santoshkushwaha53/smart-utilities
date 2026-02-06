import { Injectable } from "@angular/core";
import { Meta, Title } from "@angular/platform-browser";

@Injectable({ providedIn: "root" })
export class QrService {
  private jsonLdId = "su-jsonld";

  constructor(private title: Title, private meta: Meta) {}

  setTitle(t: string) {
    if (!t) return;
    this.title.setTitle(t);
    this.meta.updateTag({ property: "og:title", content: t });
    this.meta.updateTag({ name: "twitter:title", content: t });
  }

  setDescription(d: string) {
    if (!d) return;
    this.meta.updateTag({ name: "description", content: d });
    this.meta.updateTag({ property: "og:description", content: d });
    this.meta.updateTag({ name: "twitter:description", content: d });
  }

  setCanonical(url: string) {
    if (!url) return;
    let link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = document.createElement("link");
      link.setAttribute("rel", "canonical");
      document.head.appendChild(link);
    }
    link.setAttribute("href", url);
    this.meta.updateTag({ property: "og:url", content: url });
  }

  setRobots(content: string) {
    if (!content) return;
    this.meta.updateTag({ name: "robots", content });
  }

  setOgImage(url: string) {
    if (!url) return;
    this.meta.updateTag({ property: "og:image", content: url });
    this.meta.updateTag({ name: "twitter:image", content: url });
    this.meta.updateTag({ name: "twitter:card", content: "summary_large_image" });
  }

  setJsonLd(data: Record<string, any> | null) {
    const prev = document.getElementById(this.jsonLdId);
    if (prev) prev.remove();

    if (!data) return;

    const s = document.createElement("script");
    s.type = "application/ld+json";
    s.id = this.jsonLdId;
    s.text = JSON.stringify(data);
    document.head.appendChild(s);
  }
}
