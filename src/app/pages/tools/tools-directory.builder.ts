// =========================================================
// FILE: src/app/pages/tools/tools-directory.builder.ts
// (FULL REPLACE) - Fix TS2345 (Route.path can be undefined)
// =========================================================

import type { Route } from "@angular/router";

export type ToolCategory =
  | "Popular"
  | "PDF"
  | "Dev Tools"
  | "Data Formatters"
  | "QR"
  | "Image"
  | "Security"
  | "Text"
  | "Converters"
  | "Other";

export type ToolAccent = "blue" | "purple" | "green" | "pink" | "orange" | "cyan";

export type SubTool = {
  id: string;
  title: string;
  desc: string;
  path: string;
  keywords?: string[];
};

export type ToolItem = {
  id: string;
  title: string;
  desc: string;
  path: string;
  category: ToolCategory;
  keywords: string[];
  accent?: ToolAccent;
  children?: SubTool[];
};

export type DirMeta = {
  title: string;
  desc: string;
  category: ToolCategory;
  keywords?: string[];
  accent?: ToolAccent;
  kind?: "module" | "subtool";
  parent?: string;
  popular?: boolean;
  hide?: boolean;
};

type DirRow = { path: string; meta: DirMeta };

// ✅ accept unknown so Route.path (string|undefined) is OK
const clean = (s: unknown): string => String(s ?? "").trim();

const slugId = (p: unknown): string =>
  clean(p)
    .replace(/[^\w]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase() || "item";

function joinPath(base: unknown, seg: unknown): string {
  const b = clean(base).replace(/^\/+|\/+$/g, "");
  const s = clean(seg).replace(/^\/+|\/+$/g, "");
  const combined = [b, s].filter(Boolean).join("/");
  return combined ? "/" + combined : "";
}

export function collectDirRows(routes: Route[], base: string = ""): DirRow[] {
  const out: DirRow[] = [];

  for (const r of routes) {
    // ignore redirects
    if (r.redirectTo) continue;

    const seg = clean(r.path);
    // ignore wildcards
    if (seg === "**") continue;

    const full = joinPath(base, seg);

    const meta = (r.data as any)?.dir as DirMeta | undefined;

    // include only tagged routes (and not hidden)
    if (meta?.title && meta?.desc && meta?.category && !meta.hide) {
      // ignore dynamic :param routes here (they’ll be expanded via registries)
      if (!full.includes("/:")) out.push({ path: full || "/", meta });
    }

    if (r.children?.length) out.push(...collectDirRows(r.children, full));
  }

  return out;
}

export function buildDirectoryFromRows(
  rows: DirRow[],
  extraSubtools: Array<{ parent: string; items: SubTool[] }> = []
): ToolItem[] {
  const modMap = new Map<string, ToolItem>();

  // modules first
  for (const r of rows) {
    const kind = r.meta.kind ?? "module";
    if (kind !== "subtool") {
      modMap.set(r.path, {
        id: slugId(r.path),
        title: r.meta.title,
        desc: r.meta.desc,
        path: r.path,
        category: r.meta.category,
        keywords: r.meta.keywords ?? [],
        accent: r.meta.accent,
        children: [],
      });
    }
  }

  // attach subtools from route meta
  for (const r of rows) {
    const kind = r.meta.kind ?? "module";
    if (kind === "subtool" && r.meta.parent) {
      const parent = modMap.get(r.meta.parent);
      if (!parent) continue;

      parent.children!.push({
        id: slugId(r.path),
        title: r.meta.title,
        desc: r.meta.desc,
        path: r.path,
        keywords: r.meta.keywords ?? [],
      });
    }
  }

  // attach registry/dynamic items
  for (const pack of extraSubtools) {
    const parent = modMap.get(pack.parent);
    if (!parent) continue;

    for (const it of pack.items) {
      if (!it?.path) continue;
      if (!parent.children!.some((x) => x.path === it.path)) parent.children!.push(it);
    }
  }

  // finalize
  const modules = Array.from(modMap.values());

  for (const m of modules) {
    m.children = (m.children ?? []).sort((a, b) => a.title.localeCompare(b.title));
    if (!m.children.length) delete m.children;
  }

  modules.sort((a, b) => a.category.localeCompare(b.category) || a.title.localeCompare(b.title));
  return modules;
}
