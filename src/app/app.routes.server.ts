// =========================================================
// FILE: src/app/app.routes.server.ts
// (FULL REPLACE)
// =========================================================

import { RenderMode, PrerenderFallback, type ServerRoute } from "@angular/ssr";

/**
 * Only prerender what helps Facebook sharing (static + known QR slugs).
 * Anything with lots of dynamic params -> SSR (RenderMode.Server).
 */
const QR_SLUGS = [
  "upi",
  "wifi",
  "whatsapp",
  "contact",
  "location",
  "url",
  "text",
  "email",
  "phone",
  "event",
];

export const serverRoutes: ServerRoute[] = [
  // ✅ Static pages -> prerender
  { path: "", renderMode: RenderMode.Prerender },
  { path: "tools", renderMode: RenderMode.Prerender },
  { path: "about", renderMode: RenderMode.Prerender },
  { path: "privacy-policy", renderMode: RenderMode.Prerender },
  { path: "learn-more", renderMode: RenderMode.Prerender },

  // ✅ QR Hub
  { path: "tools/qr", renderMode: RenderMode.Prerender },

  // ✅ QR detail (param route) -> prerender only known slugs for social previews
  {
    path: "tools/qr/:slug",
    renderMode: RenderMode.Prerender,
    fallback: PrerenderFallback.Server, // if someone visits unknown slug, SSR it
    async getPrerenderParams() {
      return QR_SLUGS.map((slug) => ({ slug }));
    },
  },

  // If you also have this alternate route
  {
    path: "tools/qr-code/:slug",
    renderMode: RenderMode.Prerender,
    fallback: PrerenderFallback.Server,
    async getPrerenderParams() {
      return QR_SLUGS.map((slug) => ({ slug }));
    },
  },

  // ✅ These are dynamic dev-tools routes -> SSR only (avoid build errors)
  { path: "dev-tools/code-beautifiers/:toolId", renderMode: RenderMode.Server },
  { path: "dev-tools/db-query/:toolId", renderMode: RenderMode.Server },

  // ✅ Dynamic tool route -> SSR (or you can prerender a few values if limited)
  { path: "tools/file-comparator/:type", renderMode: RenderMode.Server },

  // ✅ Everything else
  { path: "**", renderMode: RenderMode.Server },
];
