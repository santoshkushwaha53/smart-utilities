import rawDirectory from "./tools-directory.data.json";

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
  | "Other"
  | "Page";

export type ToolAccent = "blue" | "purple" | "green" | "pink" | "orange" | "cyan";

export type DirectoryNode = {
  id: string;
  title: string;
  desc: string;
  path: string;
  icon: string;
  category: ToolCategory;
  accent: ToolAccent;
  popular?: boolean;
  children?: DirectoryNode[];
};

export type FlatDirectoryItem = {
  id: string;
  title: string;
  desc: string;
  path: string;
  icon: string;
  category: ToolCategory;
  accent: ToolAccent;
  popular?: boolean;
  level: 0 | 1 | 2 | 3;
  trail: string[];
};

const clean = (v: unknown): string => String(v ?? "").trim();

const toAccent = (v: unknown): ToolAccent => {
  const x = clean(v) as ToolAccent;
  return ["blue", "purple", "green", "pink", "orange", "cyan"].includes(x) ? x : "purple";
};

const toCategory = (v: unknown): ToolCategory => {
  const x = clean(v) as ToolCategory;
  return [
    "Popular",
    "PDF",
    "Dev Tools",
    "Data Formatters",
    "QR",
    "Image",
    "Security",
    "Text",
    "Converters",
    "Other",
    "Page",
  ].includes(x)
    ? x
    : "Other";
};

const slugId = (value: unknown): string =>
  clean(value)
    .replace(/[^\w]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase() || "item";

function normalizeNode(node: any, parent?: DirectoryNode): DirectoryNode {
  const base: DirectoryNode = {
    id: clean(node?.id) || slugId(node?.path || node?.title),
    title: clean(node?.title) || "Untitled",
    desc: clean(node?.desc) || "Runs locally in your browser.",
    path: clean(node?.path),
    icon: clean(node?.icon) || parent?.icon || "🧰",
    category: toCategory(node?.category ?? parent?.category ?? "Other"),
    accent: toAccent(node?.accent ?? parent?.accent ?? "purple"),
    popular: !!node?.popular,
  };

  if (Array.isArray(node?.children) && node.children.length) {
    base.children = node.children
      .map((x: unknown) => normalizeNode(x, base))
      .filter((x: DirectoryNode) => !!x.path);
  }

  return base;
}

export function getDirectoryTree(): DirectoryNode[] {
  const rows = Array.isArray(rawDirectory) ? rawDirectory : [];
  return rows
    .map((x: unknown) => normalizeNode(x))
    .filter((x: DirectoryNode) => !!x.path);
}

export function flattenDirectory(items: DirectoryNode[]): FlatDirectoryItem[] {
  const out: FlatDirectoryItem[] = [];

  const walk = (
    nodes: DirectoryNode[],
    level: 0 | 1 | 2 | 3 = 0,
    trail: string[] = []
  ) => {
    for (const node of nodes) {
      out.push({
        id: node.id,
        title: node.title,
        desc: node.desc,
        path: node.path,
        icon: node.icon,
        category: node.category,
        accent: node.accent,
        popular: node.popular,
        level,
        trail,
      });

      if (node.children?.length) {
        const nextLevel: 0 | 1 | 2 | 3 =
          level === 0 ? 1 :
          level === 1 ? 2 :
          level === 2 ? 3 : 3;

        walk(node.children, nextLevel, [...trail, node.title]);
      }
    }
  };

  walk(items);
  return out;
}