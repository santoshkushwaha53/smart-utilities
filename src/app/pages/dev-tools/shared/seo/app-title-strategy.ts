// FILE: src/app/shared/seo/app-title-strategy.ts
import { Injectable } from "@angular/core";
import { Title } from "@angular/platform-browser";
import { ActivatedRouteSnapshot, RouterStateSnapshot, TitleStrategy } from "@angular/router";
import { SeoService } from "./seo.service";

import { CODE_BEAUTIFIER_TOOLS } from "../../../dev-tools/data-formatters/code-beautifiers/tools/tool-registry";
function findDeepest(snapshot: ActivatedRouteSnapshot): ActivatedRouteSnapshot {
  let cur = snapshot;
  while (cur.firstChild) cur = cur.firstChild;
  return cur;
}

function findParam(snapshot: ActivatedRouteSnapshot, key: string): string | null {
  let cur: ActivatedRouteSnapshot | null = snapshot;
  while (cur) {
    const v = cur.paramMap.get(key);
    if (v) return v;
    cur = cur.firstChild ?? null;
  }
  return null;
}

@Injectable({ providedIn: "root" })
export class AppTitleStrategy extends TitleStrategy {
  constructor(private readonly title: Title, private readonly seo: SeoService) {
    super();
  }

  override updateTitle(routerState: RouterStateSnapshot): void {
    const deepest = findDeepest(routerState.root);
    const url = routerState.url;

    // Code Beautifiers: dynamic per toolId
    if (url.startsWith("/dev-tools/code-beautifiers")) {
      const toolId = findParam(routerState.root, "toolId");
      const tool = CODE_BEAUTIFIER_TOOLS.find((t) => t.id === toolId) ?? CODE_BEAUTIFIER_TOOLS[0];

      const pageTitle = `${tool.title} | SmartUtilities`;
      const description =
        `${tool.description} ` + "Fast, private, client-side formatting/minifying. No data leaves your browser.";

      this.seo.setPage({
        title: pageTitle,
        description,
        canonicalPath: `/dev-tools/code-beautifiers/${tool.id}`,
        keywords: tool.keywords,
        jsonLd: {
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          name: tool.title,
          applicationCategory: "DeveloperApplication",
          operatingSystem: "Web",
          description,
          offers: { "@type": "Offer", price: "0", priceCurrency: "USD" }
        }
      });

      this.title.setTitle(pageTitle);
      return;
    }

    // Default behavior for other routes using route `title`
    const built = this.buildTitle(routerState);
    if (built) this.title.setTitle(built);

    // Optional: if you want to also set generic meta for other routes,
    // do it via SeoService here based on `deepest.data`.
    void deepest;
  }
}
