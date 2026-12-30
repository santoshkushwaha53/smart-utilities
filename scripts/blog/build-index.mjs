// Writes src/assets/blog/index.json (what the article list needs) from the one-file-per-article folder.
// A new article = a new file in posts/. Set "published": false to keep a draft out of the site.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const DIR = "src/assets/blog";
const index = readdirSync(`${DIR}/posts`)
  .filter((f) => f.endsWith(".json"))
  .map((f) => JSON.parse(readFileSync(`${DIR}/posts/${f}`, "utf8")))
  .filter((p) => p.published !== false)
  .map(({ sections, faq, pros, cons, tool, ...card }) => card)
  .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt) || a.slug.localeCompare(b.slug));
writeFileSync(`${DIR}/index.json`, JSON.stringify(index));
console.log(`blog: ${index.length} articles in index`);
