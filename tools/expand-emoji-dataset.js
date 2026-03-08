const fs = require("fs");
const path = require("path");

const dataDir = path.join(__dirname, "..", "src", "assets", "data", "emojis");
const manifestFile = path.join(dataDir, "manifest.json");
const outputFile = path.join(dataDir, "emoji-search-index.json");

if (!fs.existsSync(manifestFile)) {
  console.error("Missing manifest file:", manifestFile);
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8"));

const excludedFiles = new Set(["emoji-search-index.json"]);

function safeArray(v) {
  return Array.isArray(v) ? v : [];
}

function safeString(v) {
  return v == null ? "" : String(v);
}

function uniq(arr) {
  return [...new Set(arr.filter(Boolean))];
}

function createBaseKeywords(item) {
  return uniq([
    item.name,
    item.category,
    item.group,
    item.subgroup,
    ...safeArray(item.keywords),
    ...safeArray(item.aliases),
  ].map((x) => safeString(x).toLowerCase()));
}

function buildVariants(item) {
  const baseKeywords = createBaseKeywords(item);
  const emoji = item.emoji;
  const name = item.name;

  const variants = [];

  // 1. base
  variants.push({
    id: `${item.category}-${item.unicode || name}-base`,
    emoji,
    name,
    category: item.category,
    variantType: "base",
    searchableText: uniq([
      ...baseKeywords,
      emoji,
      name,
      `${emoji} ${name}`,
    ]).join(" "),
    output: emoji,
  });

  // 2. spaced
  variants.push({
    id: `${item.category}-${item.unicode || name}-spaced`,
    emoji,
    name,
    category: item.category,
    variantType: "spaced",
    searchableText: uniq([
      ...baseKeywords,
      "spaced",
      "style",
      "emoji pack",
      `${emoji} ${emoji}`,
    ]).join(" "),
    output: `${emoji} ${emoji}`,
  });

  // 3. compact
  variants.push({
    id: `${item.category}-${item.unicode || name}-compact`,
    emoji,
    name,
    category: item.category,
    variantType: "compact",
    searchableText: uniq([
      ...baseKeywords,
      "compact",
      "tight",
      "caption",
      `${emoji}${emoji}`,
    ]).join(" "),
    output: `${emoji}${emoji}`,
  });

  // 4. dotted
  variants.push({
    id: `${item.category}-${item.unicode || name}-dotted`,
    emoji,
    name,
    category: item.category,
    variantType: "dotted",
    searchableText: uniq([
      ...baseKeywords,
      "dotted",
      "decorative",
      "bullet",
      `${emoji} • ${emoji}`,
    ]).join(" "),
    output: `${emoji} • ${emoji}`,
  });

  // 5. decor
  variants.push({
    id: `${item.category}-${item.unicode || name}-decor`,
    emoji,
    name,
    category: item.category,
    variantType: "decor",
    searchableText: uniq([
      ...baseKeywords,
      "decor",
      "fancy",
      "sparkle",
      `✨ ${emoji} ✨`,
    ]).join(" "),
    output: `✨ ${emoji} ✨`,
  });

  // 6. repeat
  variants.push({
    id: `${item.category}-${item.unicode || name}-repeat`,
    emoji,
    name,
    category: item.category,
    variantType: "repeat",
    searchableText: uniq([
      ...baseKeywords,
      "repeat",
      "double",
      "triple",
      `${emoji}${emoji}${emoji}`,
    ]).join(" "),
    output: `${emoji}${emoji}${emoji}`,
  });

  return variants;
}

const categoryFiles = manifest
  .map((m) => m.file)
  .filter((f) => f && !excludedFiles.has(f));

const expanded = [];
let sourceCount = 0;

for (const file of categoryFiles) {
  const fullPath = path.join(dataDir, file);
  if (!fs.existsSync(fullPath)) continue;

  const items = JSON.parse(fs.readFileSync(fullPath, "utf8"));
  sourceCount += items.length;

  for (const item of items) {
    const variants = buildVariants(item);
    expanded.push(...variants);
  }
}

fs.writeFileSync(outputFile, JSON.stringify(expanded, null, 2), "utf8");

console.log("Expanded emoji dataset created successfully.");
console.log(`Source emoji records: ${sourceCount}`);
console.log(`Expanded searchable records: ${expanded.length}`);
console.log(`Output file: ${outputFile}`);