// Importe les peintures Citadel, Vallejo et AK depuis la base communautaire
// https://github.com/Arcturus5404/miniature-paints (licence MIT, © 2022 Rick Fleuren).
//
// Usage : git clone --depth 1 https://github.com/Arcturus5404/miniature-paints /tmp/mp
//         node scripts/import-paints.mjs /tmp/mp
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const source = process.argv[2];
if (!source) {
  console.error("Usage : node scripts/import-paints.mjs <chemin du dépôt miniature-paints>");
  process.exit(1);
}

const BRANDS = [
  { file: "Citadel_Colour.md", brand: "Citadel", hasCode: false },
  { file: "Vallejo.md", brand: "Vallejo", hasCode: true },
  { file: "AK.md", brand: "AK Interactive", hasCode: true },
];

// Gammes abandonnées, et peintures de loisirs créatifs qui ne sont pas des peintures pour figurines.
const EXCLUDED = /discontinued|arte deco/i;

// Versions aérographe et bombe d'une même couleur : classées après le pot au pinceau,
// pour qu'à écart égal ce soit le pot au pinceau qui ressorte.
const SECONDARY = /\bair\b|spray/i;

// Gammes dont la couleur dépend de ce qu'il y a dessous (ou qui ne sont pas des couleurs).
const SPECIAL =
  /contrast|shade|glaze|wash|ink|technical|texture|weathering|fx|pigment|varnish|medium|primer|spray|metal|metallic|liquid gold|fluor|xpress/i;

const paints = [];
for (const { file, brand, hasCode } of BRANDS) {
  const rows = readFileSync(join(source, "paints", file), "utf8")
    .split("\n")
    .filter((line) => line.startsWith("|") && !line.startsWith("|---") && !line.startsWith("|Name|"));
  for (const row of rows) {
    const cells = row
      .split("|")
      .slice(1, -1)
      .map((c) => c.trim());
    const [name, code, range] = hasCode ? cells : [cells[0], "", cells[1]];
    const hex = row.match(/`(#[0-9A-Fa-f]{6})`/)?.[1]?.toUpperCase();
    if (!name || !hex || !range || EXCLUDED.test(range)) continue;
    paints.push({
      brand,
      name,
      ...(code ? { code } : {}),
      range,
      hex,
      ...(SPECIAL.test(range) ? { special: true } : {}),
    });
  }
}

paints.sort((a, b) => Number(SECONDARY.test(a.range)) - Number(SECONDARY.test(b.range)));

writeFileSync(new URL("../data/paints.json", import.meta.url), JSON.stringify(paints) + "\n");
const count = (b) => paints.filter((p) => p.brand === b).length;
console.log(`${paints.length} peintures : ${BRANDS.map((b) => `${b.brand} ${count(b.brand)}`).join(", ")}`);
