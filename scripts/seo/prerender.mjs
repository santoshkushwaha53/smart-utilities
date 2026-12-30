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
// Articles: the whole text goes into the HTML, so search engines and link previews read it without JavaScript.
const POSTS = "src/assets/blog/posts";
const posts = readdirSync(POSTS)
  .filter((f) => f.endsWith(".json"))
  .map((f) => JSON.parse(readFileSync(join(POSTS, f), "utf8")))
  .filter((p) => p.published !== false)
  .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
const list = (tag, items) => (items?.length ? `<${tag}>${items.map((x) => `<li>${esc(x)}</li>`).join("")}</${tag}>` : "");
const section = (s) =>
  `<h2>${esc(s.h2)}</h2>` +
  (s.p ?? []).map((x) => `<p>${esc(x)}</p>`).join("") +
  list("ul", s.bullets) +
  list("ol", s.steps) +
  (s.note ? `<p><strong>${s.note.type === "warn" ? "Watch out" : "Tip"}:</strong> ${esc(s.note.text)}</p>` : "") +
  (s.links ?? []).map((l) => `<p><a href="${l.path}">${esc(l.label)}</a></p>`).join("") +
  (s.table ? `<table><tr>${s.table.head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr>${s.table.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</table>` : "") +
  (s.image ? `<figure><img src="${esc(s.image.src)}" alt="${esc(s.image.alt)}" width="${s.image.width}" height="${s.image.height}" style="max-width:100%;height:auto"><figcaption>${esc(s.image.caption)}</figcaption></figure>` : "");
const head = (html, { title, description, url, type, image, data }) => {
  let out = set(html, /<title>[\s\S]*?<\/title>/, `<title>${esc(title)}</title>`);
  out = set(out, /<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${url}">`);
  for (const [attr, name, value] of [
    ["name", "description", description],
    ["property", "og:title", title],
    ["property", "og:description", description],
    ["property", "og:url", url],
    ["name", "twitter:title", title],
    ["name", "twitter:description", description],
  ]) out = set(out, new RegExp(`<meta ${attr}="${name}"[^>]*>`), `<meta ${attr}="${name}" content="${esc(value)}">`);
  out = out.replace(/<meta (property="og:(type|image)"|name="twitter:(image|card)")[^>]*>/g, "");
  return set(out, /<\/head>/, `<meta property="og:type" content="${type}">${image ? `<meta property="og:image" content="${image}"><meta name="twitter:image" content="${image}"><meta name="twitter:card" content="summary_large_image">` : ""}<script id="seo-jsonld" type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script></head>`);
};
const body = (html, text) => set(html, /<app-root>[\s\S]*<\/app-root>|<app-root><\/app-root>/, `<app-root><main style="max-width:680px;margin:0 auto;padding:16px;font-family:system-ui,sans-serif;line-height:1.6">${text}</main></app-root>`);

for (const p of posts) {
  const url = `${SITE}/blog/${p.slug}`;
  const image = p.cover ? SITE + p.cover : undefined;
  const author = p.author === "Santosh Kushwaha" ? { "@type": "Person", name: p.author } : { "@type": "Organization", name: "SmartUtilitiesAI" };
  const data = { "@context": "https://schema.org", "@type": "BlogPosting", headline: p.title, description: p.seoDescription, datePublished: p.publishedAt, dateModified: p.updatedAt || p.publishedAt, mainEntityOfPage: url, author, publisher: { "@type": "Organization", name: "SmartUtilitiesAI" }, inLanguage: "en", ...(image && { image }) };
  const text =
    `<article><h1>${esc(p.title)}</h1><p>By ${esc(p.author || "SmartUtilitiesAI")} · ${esc(p.updatedAt || p.publishedAt)}</p>` +
    (p.takeaways?.length ? `<h2>Key takeaways</h2>${list("ul", p.takeaways)}` : p.quickSummary ? `<p>${esc(p.quickSummary)}</p>` : "") +
    p.sections.map(section).join("") +
    (p.pros ? `<h2>Pros</h2>${list("ul", p.pros)}` : "") +
    (p.cons ? `<h2>Cons and limits</h2>${list("ul", p.cons)}` : "") +
    (p.faq?.length ? `<h2>FAQ</h2>${p.faq.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join("")}` : "") +
    (p.tool ? `<p><a href="${p.tool.path}">${esc(p.tool.label)}</a></p>` : "") +
    `</article><p><a href="/blog">All articles</a></p>`;
  const file = join(OUT, "blog", p.slug, "index.html");
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, body(head(template, { title: p.seoTitle || p.title, description: p.seoDescription || p.subtitle || p.title, url, type: "article", image, data }), text));
}

const blogIndex = join(OUT, "blog", "index.html");
writeFileSync(blogIndex, set(readFileSync(blogIndex, "utf8"), /<\/main>/, `<nav><h2>Articles</h2><ul>${posts.map((p) => `<li><a href="/blog/${p.slug}">${esc(p.title)}</a></li>`).join("")}</ul></nav></main>`));

const sitemap = join(OUT, "sitemap.xml");
const entries = posts.map((p) => `  <url><loc>${SITE}/blog/${p.slug}</loc><lastmod>${p.updatedAt || p.publishedAt}</lastmod></url>\n`).join("");
writeFileSync(sitemap, set(readFileSync(sitemap, "utf8"), /<\/urlset>/, `${entries}</urlset>`));
console.log(`prerender: ${posts.length} articles written and added to the sitemap`);

console.log(`prerender: ${paths.length - missing} of ${paths.length} pages written`);
