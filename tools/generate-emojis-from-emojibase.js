const fs = require("fs");
const path = require("path");

const inputFile = path.join(
  __dirname,
  "..",
  "node_modules",
  "emojibase-data",
  "en",
  "data.json"
);

const outputDir = path.join(
  __dirname,
  "..",
  "src",
  "assets",
  "data",
  "emojis"
);

if (!fs.existsSync(inputFile)) {
  console.error("Input file not found:");
  console.error(inputFile);
  process.exit(1);
}

if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir, { recursive: true });
}

const raw = JSON.parse(fs.readFileSync(inputFile, "utf8"));

const buckets = {
  smileys: [],
  people: [],
  animals: [],
  food: [],
  travel: [],
  objects: [],
  symbols: [],
  flags: [],
  "extras-1": [],
  "extras-2": [],
};

function safeString(value) {
  return value == null ? "" : String(value);
}

function uniq(arr) {
  return [...new Set(arr.filter(Boolean))];
}

function buildKeywords(label = "") {
  return uniq(
    label
      .toLowerCase()
      .replace(/[^\w\s-]/g, " ")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 20)
  );
}

function countryCodeToFlag(code) {
  return code
    .toUpperCase()
    .replace(/./g, (char) => String.fromCodePoint(127397 + char.charCodeAt(0)));
}

function mapCategory(label = "", hexcode = "") {
  const l = label.toLowerCase();
  const h = hexcode.toUpperCase();

  if (l.includes("flag")) return "flags";

  if (
    l.includes("face") ||
    l.includes("smile") ||
    l.includes("grin") ||
    l.includes("laugh") ||
    l.includes("cry") ||
    l.includes("kiss") ||
    l.includes("emotion") ||
    l.includes("heart eyes") ||
    l.includes("tears of joy")
  ) {
    return "smileys";
  }

  if (
    l.includes("hand") ||
    l.includes("person") ||
    l.includes("people") ||
    l.includes("man") ||
    l.includes("woman") ||
    l.includes("boy") ||
    l.includes("girl") ||
    l.includes("baby") ||
    l.includes("thumb") ||
    l.includes("clap") ||
    l.includes("raising hands") ||
    l.includes("folded hands") ||
    l.includes("body") ||
    l.includes("leg") ||
    l.includes("foot") ||
    l.includes("eye") ||
    l.includes("mouth") ||
    l.includes("brain")
  ) {
    return "people";
  }

  if (
    l.includes("animal") ||
    l.includes("dog") ||
    l.includes("cat") ||
    l.includes("panda") ||
    l.includes("bear") ||
    l.includes("bird") ||
    l.includes("butterfly") ||
    l.includes("flower") ||
    l.includes("tree") ||
    l.includes("leaf") ||
    l.includes("sun") ||
    l.includes("moon") ||
    l.includes("rain") ||
    l.includes("cloud") ||
    l.includes("fire") ||
    l.includes("water wave") ||
    l.includes("nature")
  ) {
    return "animals";
  }

  if (
    l.includes("food") ||
    l.includes("drink") ||
    l.includes("pizza") ||
    l.includes("burger") ||
    l.includes("fries") ||
    l.includes("apple") ||
    l.includes("fruit") ||
    l.includes("cake") ||
    l.includes("coffee") ||
    l.includes("tea") ||
    l.includes("beer") ||
    l.includes("wine") ||
    l.includes("bowl") ||
    l.includes("bread")
  ) {
    return "food";
  }

  if (
    l.includes("car") ||
    l.includes("bus") ||
    l.includes("train") ||
    l.includes("airplane") ||
    l.includes("rocket") ||
    l.includes("ship") ||
    l.includes("map") ||
    l.includes("mountain") ||
    l.includes("beach") ||
    l.includes("house") ||
    l.includes("building") ||
    l.includes("city") ||
    l.includes("bridge") ||
    l.includes("travel") ||
    l.includes("place")
  ) {
    return "travel";
  }

  if (
    l.includes("phone") ||
    l.includes("computer") ||
    l.includes("laptop") ||
    l.includes("keyboard") ||
    l.includes("book") ||
    l.includes("light bulb") ||
    l.includes("tool") ||
    l.includes("hammer") ||
    l.includes("key") ||
    l.includes("gift") ||
    l.includes("camera") ||
    l.includes("watch") ||
    l.includes("clock") ||
    l.includes("object") ||
    l.includes("battery") ||
    l.includes("money")
  ) {
    return "objects";
  }

  if (
    l.includes("heart") ||
    l.includes("arrow") ||
    l.includes("check") ||
    l.includes("cross") ||
    l.includes("warning") ||
    l.includes("symbol") ||
    l.includes("star") ||
    l.includes("recycle") ||
    l.includes("copyright") ||
    l.includes("tm") ||
    l.includes("registered") ||
    l.includes("plus") ||
    l.includes("minus") ||
    l.includes("divide") ||
    l.includes("multiply")
  ) {
    return "symbols";
  }

  if (h.startsWith("1F600") || h.startsWith("1F601") || h.startsWith("1F602")) return "smileys";
  if (h.startsWith("1F44") || h.startsWith("1F45") || h.startsWith("1F46") || h.startsWith("1F47") || h.startsWith("1F48") || h.startsWith("1F49")) return "people";
  if (h.startsWith("1F98") || h.startsWith("1F42") || h.startsWith("1F43") || h.startsWith("1F33")) return "animals";
  if (h.startsWith("1F34") || h.startsWith("1F35") || h.startsWith("1F36") || h.startsWith("1F37")) return "food";
  if (h.startsWith("1F68") || h.startsWith("1F69") || h.startsWith("1F6A") || h.startsWith("1F3")) return "travel";
  if (h.startsWith("1F4")) return "objects";

  return "extras-1";
}

// Real country flags
const countryFlags = [
  { code: "AF", name: "Afghanistan" },
  { code: "AL", name: "Albania" },
  { code: "DZ", name: "Algeria" },
  { code: "AD", name: "Andorra" },
  { code: "AO", name: "Angola" },
  { code: "AR", name: "Argentina" },
  { code: "AM", name: "Armenia" },
  { code: "AU", name: "Australia" },
  { code: "AT", name: "Austria" },
  { code: "AZ", name: "Azerbaijan" },
  { code: "BH", name: "Bahrain" },
  { code: "BD", name: "Bangladesh" },
  { code: "BY", name: "Belarus" },
  { code: "BE", name: "Belgium" },
  { code: "BZ", name: "Belize" },
  { code: "BJ", name: "Benin" },
  { code: "BT", name: "Bhutan" },
  { code: "BO", name: "Bolivia" },
  { code: "BA", name: "Bosnia and Herzegovina" },
  { code: "BW", name: "Botswana" },
  { code: "BR", name: "Brazil" },
  { code: "BN", name: "Brunei" },
  { code: "BG", name: "Bulgaria" },
  { code: "BF", name: "Burkina Faso" },
  { code: "BI", name: "Burundi" },
  { code: "KH", name: "Cambodia" },
  { code: "CM", name: "Cameroon" },
  { code: "CA", name: "Canada" },
  { code: "CV", name: "Cape Verde" },
  { code: "CF", name: "Central African Republic" },
  { code: "TD", name: "Chad" },
  { code: "CL", name: "Chile" },
  { code: "CN", name: "China" },
  { code: "CO", name: "Colombia" },
  { code: "KM", name: "Comoros" },
  { code: "CG", name: "Congo" },
  { code: "CR", name: "Costa Rica" },
  { code: "HR", name: "Croatia" },
  { code: "CU", name: "Cuba" },
  { code: "CY", name: "Cyprus" },
  { code: "CZ", name: "Czechia" },
  { code: "DK", name: "Denmark" },
  { code: "DJ", name: "Djibouti" },
  { code: "DO", name: "Dominican Republic" },
  { code: "EC", name: "Ecuador" },
  { code: "EG", name: "Egypt" },
  { code: "SV", name: "El Salvador" },
  { code: "EE", name: "Estonia" },
  { code: "ET", name: "Ethiopia" },
  { code: "FJ", name: "Fiji" },
  { code: "FI", name: "Finland" },
  { code: "FR", name: "France" },
  { code: "GA", name: "Gabon" },
  { code: "GM", name: "Gambia" },
  { code: "GE", name: "Georgia" },
  { code: "DE", name: "Germany" },
  { code: "GH", name: "Ghana" },
  { code: "GR", name: "Greece" },
  { code: "GT", name: "Guatemala" },
  { code: "GN", name: "Guinea" },
  { code: "GY", name: "Guyana" },
  { code: "HT", name: "Haiti" },
  { code: "HN", name: "Honduras" },
  { code: "HK", name: "Hong Kong" },
  { code: "HU", name: "Hungary" },
  { code: "IS", name: "Iceland" },
  { code: "IN", name: "India" },
  { code: "ID", name: "Indonesia" },
  { code: "IR", name: "Iran" },
  { code: "IQ", name: "Iraq" },
  { code: "IE", name: "Ireland" },
  { code: "IL", name: "Israel" },
  { code: "IT", name: "Italy" },
  { code: "JM", name: "Jamaica" },
  { code: "JP", name: "Japan" },
  { code: "JO", name: "Jordan" },
  { code: "KZ", name: "Kazakhstan" },
  { code: "KE", name: "Kenya" },
  { code: "KW", name: "Kuwait" },
  { code: "KG", name: "Kyrgyzstan" },
  { code: "LA", name: "Laos" },
  { code: "LV", name: "Latvia" },
  { code: "LB", name: "Lebanon" },
  { code: "LS", name: "Lesotho" },
  { code: "LR", name: "Liberia" },
  { code: "LY", name: "Libya" },
  { code: "LT", name: "Lithuania" },
  { code: "LU", name: "Luxembourg" },
  { code: "MO", name: "Macao" },
  { code: "MG", name: "Madagascar" },
  { code: "MW", name: "Malawi" },
  { code: "MY", name: "Malaysia" },
  { code: "MV", name: "Maldives" },
  { code: "ML", name: "Mali" },
  { code: "MT", name: "Malta" },
  { code: "MR", name: "Mauritania" },
  { code: "MU", name: "Mauritius" },
  { code: "MX", name: "Mexico" },
  { code: "MD", name: "Moldova" },
  { code: "MN", name: "Mongolia" },
  { code: "ME", name: "Montenegro" },
  { code: "MA", name: "Morocco" },
  { code: "MZ", name: "Mozambique" },
  { code: "MM", name: "Myanmar" },
  { code: "NA", name: "Namibia" },
  { code: "NP", name: "Nepal" },
  { code: "NL", name: "Netherlands" },
  { code: "NZ", name: "New Zealand" },
  { code: "NI", name: "Nicaragua" },
  { code: "NE", name: "Niger" },
  { code: "NG", name: "Nigeria" },
  { code: "KP", name: "North Korea" },
  { code: "MK", name: "North Macedonia" },
  { code: "NO", name: "Norway" },
  { code: "OM", name: "Oman" },
  { code: "PK", name: "Pakistan" },
  { code: "PA", name: "Panama" },
  { code: "PG", name: "Papua New Guinea" },
  { code: "PY", name: "Paraguay" },
  { code: "PE", name: "Peru" },
  { code: "PH", name: "Philippines" },
  { code: "PL", name: "Poland" },
  { code: "PT", name: "Portugal" },
  { code: "QA", name: "Qatar" },
  { code: "RO", name: "Romania" },
  { code: "RU", name: "Russia" },
  { code: "RW", name: "Rwanda" },
  { code: "SA", name: "Saudi Arabia" },
  { code: "SN", name: "Senegal" },
  { code: "RS", name: "Serbia" },
  { code: "SG", name: "Singapore" },
  { code: "SK", name: "Slovakia" },
  { code: "SI", name: "Slovenia" },
  { code: "SO", name: "Somalia" },
  { code: "ZA", name: "South Africa" },
  { code: "KR", name: "South Korea" },
  { code: "ES", name: "Spain" },
  { code: "LK", name: "Sri Lanka" },
  { code: "SD", name: "Sudan" },
  { code: "SE", name: "Sweden" },
  { code: "CH", name: "Switzerland" },
  { code: "SY", name: "Syria" },
  { code: "TW", name: "Taiwan" },
  { code: "TJ", name: "Tajikistan" },
  { code: "TZ", name: "Tanzania" },
  { code: "TH", name: "Thailand" },
  { code: "TL", name: "Timor-Leste" },
  { code: "TG", name: "Togo" },
  { code: "TN", name: "Tunisia" },
  { code: "TR", name: "Turkey" },
  { code: "TM", name: "Turkmenistan" },
  { code: "UG", name: "Uganda" },
  { code: "UA", name: "Ukraine" },
  { code: "AE", name: "United Arab Emirates" },
  { code: "GB", name: "United Kingdom" },
  { code: "US", name: "United States" },
  { code: "UY", name: "Uruguay" },
  { code: "UZ", name: "Uzbekistan" },
  { code: "VE", name: "Venezuela" },
  { code: "VN", name: "Vietnam" },
  { code: "YE", name: "Yemen" },
  { code: "ZM", name: "Zambia" },
  { code: "ZW", name: "Zimbabwe" }
];

// Build non-flag categories from source
for (const e of raw) {
  const emoji = safeString(e.emoji);
  const name = safeString(e.label);
  const hexcode = safeString(e.hexcode);
  const version = safeString(e.version);

  if (!emoji || !name) continue;

  // Skip broken single-letter regional indicators
  if (name.toLowerCase().startsWith("regional indicator")) {
    continue;
  }

  const category = mapCategory(name, hexcode);

  if (category === "flags") {
    continue;
  }

  buckets[category].push({
    emoji,
    name,
    keywords: buildKeywords(name),
    category,
    group: "",
    subgroup: "",
    aliases: [],
    unicode: hexcode,
    version,
  });
}

// Overwrite flags bucket with real flags
buckets.flags = countryFlags.map((item) => ({
  emoji: countryCodeToFlag(item.code),
  name: `${item.name} Flag`,
  keywords: uniq([
    item.name.toLowerCase(),
    item.code.toLowerCase(),
    "flag",
    "country",
  ]),
  category: "flags",
  group: "Flags",
  subgroup: "country-flag",
  aliases: uniq([
    item.code.toLowerCase(),
    item.name.toLowerCase(),
    `${item.name.toLowerCase()} flag`,
  ]),
  unicode: item.code,
  version: "1.0",
}));

if (buckets["extras-1"].length > 1500) {
  buckets["extras-2"] = buckets["extras-1"].slice(1500);
  buckets["extras-1"] = buckets["extras-1"].slice(0, 1500);
}

const labelMap = {
  smileys: "Smileys",
  people: "People",
  animals: "Animals",
  food: "Food",
  travel: "Travel",
  objects: "Objects",
  symbols: "Symbols",
  flags: "Flags",
  "extras-1": "Extras 1",
  "extras-2": "Extras 2",
};

const manifest = [];

for (const [key, items] of Object.entries(buckets)) {
  const file = `${key}.json`;

  fs.writeFileSync(
    path.join(outputDir, file),
    JSON.stringify(items, null, 2),
    "utf8"
  );

  manifest.push({
    key,
    label: labelMap[key] || key,
    file,
    count: items.length,
  });
}

fs.writeFileSync(
  path.join(outputDir, "manifest.json"),
  JSON.stringify(manifest, null, 2),
  "utf8"
);

const total = manifest.reduce((sum, x) => sum + x.count, 0);

console.log("Emoji files generated successfully.\n");
for (const item of manifest) {
  console.log(`${item.label}: ${item.count}`);
}
console.log(`\nTOTAL: ${total}`);