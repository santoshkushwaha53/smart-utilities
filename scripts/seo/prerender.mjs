// Runs after "ng build". Writes one HTML file per sitemap address, so each page has its own title,
// description, canonical link, heading and text before any JavaScript runs.
// Sources: seo-registry.ts first, then scripts/seo/pages.json (what the running page shows),
// and the About / FAQ text of the widget files.
import { build } from "esbuild";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const OUT = "dist/smart-utilities/browser";
const SITE = "https://www.smartutilitiesai.com";

const bundle = await build({ entryPoints: ["src/app/shared/seo/seo-registry.ts"], bundle: true, format: "esm", write: false, logLevel: "error" });
const { SEO_REGISTRY } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString("base64")}`);

const snapshot = JSON.parse(readFileSync("scripts/seo/pages.json", "utf8"));
const widgets = new Map();
const WIDGETS = "src/assets/content/widgets";
for (const file of readdirSync(WIDGETS)) {
  for (const tool of JSON.parse(readFileSync(join(WIDGETS, file), "utf8")).tools ?? []) widgets.set(tool.route, tool);
}

const paths = [...readFileSync("src/sitemap.xml", "utf8").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const template = readFileSync(join(OUT, "index.html"), "utf8");

/** replaces exactly one tag, and stops the build if the page template no longer has it */
function set(html, pattern, value) {
  if (!pattern.test(html)) throw new Error(`prerender: ${pattern} not found in index.html`);
  return html.replace(pattern, () => value);
}

// the address every other route falls back to: it must not claim to be the home page
let fallback = set(template, /<link rel="canonical"[^>]*>/, "");
fallback = set(fallback, /<meta property="og:url"[^>]*>/, "");
writeFileSync(join(OUT, "app.html"), fallback);

const titleOf = (path) => SEO_REGISTRY[path]?.title ?? snapshot[path]?.title;
const link = (path) => `<li><a href="${path}">${esc(snapshot[path]?.h1 ?? titleOf(path))}</a></li>`;
const hubs = ["/tools/pdf", "/tools/image-tools", "/tools/audio-video-studio", "/tools/qr", "/tools/office-tools", "/tools/calculators", "/dev-tools", "/tools"].filter((p) => paths.includes(p));

function related(path) {
  if (path === "/") return hubs;
  const under = paths.filter((p) => p !== path && p.startsWith(`${path}/`));
  const parent = dirname(path);
  const beside = parent === "/" ? [] : paths.filter((p) => p !== path && dirname(p) === parent);
  return [...new Set([...under, ...beside])].slice(0, 30);
}

let missing = 0;
for (const path of paths) {
  const known = SEO_REGISTRY[path] ?? {};
  const seen = snapshot[path] ?? {};
  let title = known.title ?? seen.title;
  const description = known.description ?? seen.description;
  if (!title || !description) {
    console.warn(`prerender: no title or description for ${path}; add it to seo-registry.ts`);
    missing++;
    continue;
  }
  if (title.length > 60) title = title.replace(/\s+[—|-]\s+SmartUtilitiesAI$/, "");
  const url = SITE + path;

  const tool = widgets.get(path);
  const text = [`<h1>${esc(seen.h1 ?? title.replace(/\s+[—|]\s+SmartUtilitiesAI$/, ""))}</h1>`, `<p>${esc(description)}</p>`];
  if (tool?.about?.intro) text.push(`<p>${esc(tool.about.intro)}</p>`);
  if (tool?.about?.bullets?.length) text.push(`<ul>${tool.about.bullets.map((b) => `<li>${esc(b)}</li>`).join("")}</ul>`);
  for (const f of tool?.faqs ?? []) text.push(`<h2>${esc(f.q)}</h2><p>${esc(f.a)}</p>`);
  const links = related(path);
  if (links.length) text.push(`<nav><h2>More tools</h2><ul>${links.map(link).join("")}</ul></nav>`);

  let html = set(template, /<title>[\s\S]*?<\/title>/, `<title>${esc(title)}</title>`);
  html = set(html, /<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${url}">`);
  for (const [attr, name, value] of [
    ["name", "description", description],
    ["property", "og:title", title],
    ["property", "og:description", description],
    ["property", "og:url", url],
    ["name", "twitter:title", title],
    ["name", "twitter:description", description],
  ]) html = set(html, new RegExp(`<meta ${attr}="${name}"[^>]*>`), `<meta ${attr}="${name}" content="${esc(value)}">`);
  if (known.jsonLd) {
    const data = JSON.stringify(known.jsonLd).replace(/</g, "\\u003c");
    html = set(html, /<\/head>/, `<script id="seo-jsonld" type="application/ld+json">${data}</script></head>`);
  }
  // Angular replaces this as soon as it starts
  html = set(html, /<app-root><\/app-root>/, `<app-root><main style="max-width:680px;margin:0 auto;padding:16px;font-family:system-ui,sans-serif;line-height:1.5">${text.join("")}</main></app-root>`);

  const file = join(OUT, path, "index.html");
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
}
console.log(`prerender: ${paths.length - missing} of ${paths.length} pages written`);
