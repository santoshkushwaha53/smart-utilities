// One search index for the header and home: every individual tool, then the category hubs.
import { HEADER_TOOLS_CONFIG, type HeaderToolNode } from "../header/header-tools.config";
import { TOOLS_CATALOG } from "../tools-catalog";
import { AUDIO_VIDEO_TOOLS } from "../../pages/tools/audio-video-studio/audio-video-studio.registry";

export type SearchHit = { title: string; desc: string; path: string; words: string };

function flatten(nodes: HeaderToolNode[]): HeaderToolNode[] {
  return nodes.flatMap((n) => [n, ...flatten(n.children ?? [])]);
}

const INDEX: SearchHit[] = (() => {
  const all = [
    ...AUDIO_VIDEO_TOOLS.map((t) => ({ title: t.title, desc: t.desc, path: t.route, words: (t.badges ?? []).join(" ") })),
    ...flatten(HEADER_TOOLS_CONFIG).map((t) => ({ title: t.title, desc: t.desc, path: t.path, words: t.category ?? "" })),
    ...TOOLS_CATALOG.map((t) => ({ title: t.title, desc: t.desc, path: t.path, words: t.keywords ?? "" })),
  ];
  const seen = new Set<string>();
  return all.filter((h) => !seen.has(h.path) && !!seen.add(h.path));
})();

// PDF tools are what most people mean by "merge", "split", "compress"
const rank = (h: SearchHit) => (h.path.startsWith("/tools/pdf") ? 0 : 1);

export function searchTools(query: string, limit = 8): SearchHit[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  return INDEX.map((hit) => {
    const title = hit.title.toLowerCase();
    const all = `${title} ${hit.desc} ${hit.words}`.toLowerCase();
    if (!terms.every((t) => all.includes(t))) return { hit, score: 0 };
    return { hit, score: 1 + terms.filter((t) => title.includes(t)).length * 3 + (title.startsWith(terms[0]) ? 2 : 0) };
  })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || rank(a.hit) - rank(b.hit) || a.hit.title.length - b.hit.title.length)
    .slice(0, limit)
    .map((r) => r.hit);
}
