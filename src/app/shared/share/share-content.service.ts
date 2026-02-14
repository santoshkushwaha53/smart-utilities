import { Injectable, Inject } from "@angular/core";
import { DOCUMENT } from "@angular/common";

type ShareJson = {
  global: {
    brand: string;
    defaultCta: string;
    defaultHashtags: string[];
    defaultEmoji: string;
    fallbackTitle: string;
    fallbackHook: string;
  };
  routes: Array<{
    match?: string;
    matchPrefix?: string;
    title?: string;
    hook?: string;
    cta?: string;
    hashtags?: string[];
  }>;
};

export type SharePayload = {
  rawText: string;   // message text (not encoded)
  encText: string;   // encoded for query strings
  rawUrl: string;
  encUrl: string;
};

@Injectable({ providedIn: "root" })
export class ShareContentService {
  private cache?: ShareJson;

  constructor(@Inject(DOCUMENT) private doc: Document) {}

  async getPayloadForUrl(url: string): Promise<SharePayload> {
    const json = await this.loadJson();

    const { title, hook, cta, hashtags, emoji } = this.pickForUrl(json, url);

    // Compose viral message
    const hashLine =
      (hashtags?.length ? hashtags : json.global.defaultHashtags).join(" ");

    const text =
      `${emoji} ${title}\n` +
      `${hook}\n\n` +
      `${cta}\n` +
      `${url}\n\n` +
      `${hashLine}`;

    return {
      rawText: text,
      encText: encodeURIComponent(text),
      rawUrl: url,
      encUrl: encodeURIComponent(url),
    };
  }

  private async loadJson(): Promise<ShareJson> {
    if (this.cache) return this.cache;

    // Works in Angular because assets are served as static files
    const res = await fetch("/assets/share/share-content.json", { cache: "force-cache" });
    const data = (await res.json()) as ShareJson;

    this.cache = data;
    return data;
  }

  private pickForUrl(json: ShareJson, url: string) {
    // Use pathname only for matching (ignore query/hash)
    let path = url;
    try {
      path = new URL(url).pathname;
    } catch {}

    // 1) Exact match first
    const exact = json.routes.find((r) => r.match && r.match === path);
    if (exact) {
      return {
        title: exact.title || json.global.fallbackTitle,
        hook: exact.hook || json.global.fallbackHook,
        cta: exact.cta || json.global.defaultCta,
        hashtags: exact.hashtags,
        emoji: json.global.defaultEmoji,
      };
    }

    // 2) Prefix match next (longest prefix wins)
    const prefixes = json.routes
      .filter((r) => r.matchPrefix && path.startsWith(r.matchPrefix))
      .sort((a, b) => (b.matchPrefix!.length - a.matchPrefix!.length));

    const best = prefixes[0];
    if (best) {
      return {
        title: best.title || json.global.fallbackTitle,
        hook: best.hook || json.global.fallbackHook,
        cta: best.cta || json.global.defaultCta,
        hashtags: best.hashtags,
        emoji: json.global.defaultEmoji,
      };
    }

    // 3) Fallback: meta/h1 if you want, else global fallback
    const metaDesc = this.doc
      .querySelector('meta[name="description"]')
      ?.getAttribute("content")
      ?.trim();

    const ogTitle = this.doc
      .querySelector('meta[property="og:title"]')
      ?.getAttribute("content")
      ?.trim();

    const h1 = this.doc.querySelector("h1")?.textContent?.trim();

    const fallbackTitle = ogTitle || h1 || json.global.fallbackTitle;
    const fallbackHook = metaDesc || json.global.fallbackHook;

    return {
      title: fallbackTitle,
      hook: fallbackHook,
      cta: json.global.defaultCta,
      hashtags: json.global.defaultHashtags,
      emoji: json.global.defaultEmoji,
    };
  }
}
