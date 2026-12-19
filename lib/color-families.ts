import type { Rgba } from "./model";
import type { Pixels } from "./pixels";
import type { WeightedPoint } from "./harmony-detect";
import { linearToOklab, NEUTRAL_CHROMA, oklabToRgba, rgbaToWheelPoint, wheelHue } from "./wheel";
import { inZone, type Zone } from "./zone";

/**
 * Familles de couleurs d'une image, **indépendantes de leur surface** (#35) : les yeux d'une figurine
 * (0,2 % de l'image) comptent autant que sa cape. Une famille est un pic de l'histogramme des teintes,
 * jugé par rapport à ses creux voisins et non par son nombre de pixels.
 *
 * Les pixels sont rangés en trois niveaux de chroma OKLCH : neutre, rompu, vif. Les familles sont
 * cherchées dans chaque niveau coloré séparément, pour qu'un petit vert vif (des yeux) ne se perde
 * pas dans un grand vert d'eau rompu (des tentacules) de teinte voisine. Une famille vive et une
 * rompue de même teinte sont ensuite réunies : ce sont les lumières et les ombres d'une même peinture.
 */

/** Côté maximal de l'image d'analyse ; au-delà, l'image est réduite par moyenne de blocs. */
export const ANALYSIS_MAX_SIDE = 1024;
/** À partir de ce chroma OKLCH, une couleur est vive ; entre `NEUTRAL_CHROMA` et ce seuil, rompue. */
export const VIVID_CHROMA = 0.08;
/** Lissage de l'histogramme des teintes (écart type, en degrés). */
const HUE_SIGMA = 2;
/** Deux pics voisins restent distincts si le creux qui les sépare est sous 60 % du plus petit. */
const VALLEY_RATIO = 0.6;
/** Une famille vive et une rompue fusionnent si leurs teintes sont à moins de cet écart (degrés). */
const TIER_MERGE_DEG = 20;
/** Plancher anti-bruit : part minimale des pixels analysés, et nombre minimal de pixels. */
const MIN_SHARE = 2e-5;
const MIN_PIXELS = 12;
/** Nombre de tons d'une rampe, de l'ombre à la lumière. */
const RAMP_STEPS = 5;
const L_BINS = 256;
const L_BIN_WIDTH = 1 / L_BINS;
const C_BINS = 400;
const C_BIN_WIDTH = 0.001;

export type Tier = "rompu" | "vif";

/** Image préparée pour l'analyse : OKLab par pixel, à résolution réduite. Calculée une fois par image. */
export type FamilyImage = {
  width: number;
  height: number;
  /** 0 pour un pixel (presque) transparent, ignoré par l'analyse. */
  opaque: Uint8Array;
  L: Float32Array;
  a: Float32Array;
  b: Float32Array;
  chroma: Float32Array;
  /** Teinte OKLCH en degrés, dans [0, 360). */
  hue: Float32Array;
};

export type ColorFamily = {
  /** Teinte OKLCH moyenne, pondérée par la chroma (degrés). */
  hue: number;
  /** La même teinte, en angle de la roue de l'app (degrés RJB). */
  wheelHue: number;
  /** Couleur moyenne de la famille. */
  color: Rgba;
  /** Niveaux présents : rompu, vif, ou les deux (ombres rompues, lumières vives). */
  tiers: Tier[];
  /** Part des pixels analysés (image entière ou zone). */
  share: number;
  /** Chroma OKLCH médiane et haute (95e centile). */
  chroma: number;
  chromaHigh: number;
  /** Valeur médiane et valeur des lumières (95e centile), L d'OKLab entre 0 et 1. */
  value: number;
  valueHigh: number;
  /** Jusqu'à 5 tons, de l'ombre à la lumière (moyennes par quantiles de valeur). */
  ramp: Rgba[];
};

export type NeutralGroup = { share: number; value: number; valueHigh: number; chroma: number; ramp: Rgba[] };

export type FamilyAnalysis = {
  width: number;
  height: number;
  /** Familles triées par teinte. */
  families: ColorFamily[];
  neutral: NeutralGroup | null;
  /** Par pixel de l'image d'analyse : indice de famille, `NEUTRAL`, ou `NONE`. */
  labels: Int16Array;
};

/** Pixel neutre (gris, noir, blanc). */
export const NEUTRAL = -2;
/** Pixel hors analyse : hors zone, transparent, ou d'une teinte trop rare pour former une famille. */
export const NONE = -1;

const LINEAR = Float32Array.from({ length: 256 }, (_, i) => {
  const v = i / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
});

/**
 * Réduit l'image (moyenne de blocs en lumière linéaire, pondérée par l'alpha) puis calcule OKLab,
 * chroma et teinte de chaque pixel.
 */
export function prepareFamilyImage({ data, width, height }: Pixels): FamilyImage {
  const factor = Math.max(1, Math.ceil(Math.max(width, height) / ANALYSIS_MAX_SIDE));
  const w = Math.ceil(width / factor);
  const h = Math.ceil(height / factor);
  const n = w * h;
  const sums = new Float32Array(n * 4);
  const counts = new Uint16Array(n);
  for (let y = 0; y < height; y++) {
    const row = Math.floor(y / factor) * w;
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      const i = row + Math.floor(x / factor);
      const alpha = data[o + 3];
      sums[i * 4] += LINEAR[data[o]] * alpha;
      sums[i * 4 + 1] += LINEAR[data[o + 1]] * alpha;
      sums[i * 4 + 2] += LINEAR[data[o + 2]] * alpha;
      sums[i * 4 + 3] += alpha;
      counts[i]++;
    }
  }
  const image: FamilyImage = {
    width: w,
    height: h,
    opaque: new Uint8Array(n),
    L: new Float32Array(n),
    a: new Float32Array(n),
    b: new Float32Array(n),
    chroma: new Float32Array(n),
    hue: new Float32Array(n),
  };
  for (let i = 0; i < n; i++) {
    const alpha = sums[i * 4 + 3];
    if (counts[i] === 0 || alpha / counts[i] < 128) continue;
    const [L, a, b] = linearToOklab(sums[i * 4] / alpha, sums[i * 4 + 1] / alpha, sums[i * 4 + 2] / alpha);
    image.opaque[i] = 1;
    image.L[i] = L;
    image.a[i] = a;
    image.b[i] = b;
    image.chroma[i] = Math.hypot(a, b);
    image.hue[i] = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
  }
  return image;
}

const COS = Float64Array.from({ length: 360 }, (_, d) => Math.cos(((d + 0.5) * Math.PI) / 180));
const SIN = Float64Array.from({ length: 360 }, (_, d) => Math.sin(((d + 0.5) * Math.PI) / 180));

const angleDiff = (x: number, y: number) => {
  const d = Math.abs(x - y) % 360;
  return d > 180 ? 360 - d : d;
};

function smoothCircular(hist: Float64Array, sigma: number): Float64Array {
  const radius = Math.ceil(3 * sigma);
  const kernel = Array.from({ length: 2 * radius + 1 }, (_, k) => Math.exp(-0.5 * ((k - radius) / sigma) ** 2));
  const total = kernel.reduce((s, v) => s + v, 0);
  const out = new Float64Array(360);
  for (let i = 0; i < 360; i++) {
    let v = 0;
    for (let k = -radius; k <= radius; k++) v += hist[(i + k + 360) % 360] * kernel[k + radius];
    out[i] = v / total;
  }
  return out;
}

/** Creux le plus profond en allant de `from` à `to` dans le sens croissant des teintes. */
function valley(s: Float64Array, from: number, to: number): number {
  let best = from;
  const span = (to - from + 360) % 360;
  for (let d = 0; d <= span; d++) {
    const i = (from + d) % 360;
    if (s[i] < s[best]) best = i;
  }
  return best;
}

/**
 * Découpe le cercle des teintes en familles à partir de l'histogramme d'un niveau de chroma.
 * Renvoie, pour chaque degré, l'indice de famille (ou -1), et le nombre de familles.
 */
export function hueFamilies(hist: Float64Array): { owner: Int16Array; count: number } {
  const s = smoothCircular(hist, HUE_SIGMA);
  const owner = new Int16Array(360).fill(-1);
  let peaks: number[] = [];
  for (let i = 0; i < 360; i++) {
    if (s[i] > 0 && s[i] > s[(i + 359) % 360] && s[i] >= s[(i + 1) % 360]) peaks.push(i);
  }
  // Fusion : tant que deux pics voisins ne sont pas séparés par un creux assez marqué, le plus petit disparaît.
  let changed = true;
  while (changed && peaks.length > 1) {
    changed = false;
    for (let k = 0; k < peaks.length; k++) {
      const p = peaks[k];
      const q = peaks[(k + 1) % peaks.length];
      if (s[valley(s, p, q)] > VALLEY_RATIO * Math.min(s[p], s[q])) {
        const drop = s[p] < s[q] ? k : (k + 1) % peaks.length;
        peaks = peaks.filter((_, j) => j !== drop);
        changed = true;
        break;
      }
    }
  }
  if (peaks.length === 0) return { owner, count: 0 };
  if (peaks.length === 1) return { owner: owner.fill(0), count: 1 };
  const bounds = peaks.map((p, k) => valley(s, p, peaks[(k + 1) % peaks.length]));
  peaks.forEach((_, k) => {
    const from = bounds[(k - 1 + peaks.length) % peaks.length];
    const span = (bounds[k] - from + 360) % 360;
    for (let d = 0; d < span; d++) owner[(from + d) % 360] = k;
  });
  return { owner, count: peaks.length };
}

type Stats = {
  count: number;
  cos: number;
  sin: number;
  L: number;
  a: number;
  b: number;
  lHist: Uint32Array;
  cHist: Uint32Array;
};

const newStats = (): Stats => ({
  count: 0,
  cos: 0,
  sin: 0,
  L: 0,
  a: 0,
  b: 0,
  lHist: new Uint32Array(L_BINS),
  cHist: new Uint32Array(C_BINS),
});

const lBin = (L: number) => Math.min(L_BINS - 1, Math.max(0, Math.floor(L * L_BINS)));

function quantile(hist: Uint32Array, total: number, q: number, binWidth: number): number {
  const target = q * total;
  let cum = 0;
  for (let i = 0; i < hist.length; i++) {
    cum += hist[i];
    if (cum >= target) return (i + 0.5) * binWidth;
  }
  return (hist.length - 0.5) * binWidth;
}

/** Tranche de valeur (0 à 4) de chaque case de l'histogramme des valeurs, à effectifs à peu près égaux. */
function rampGroups(lHist: Uint32Array, total: number): Uint8Array {
  const groups = new Uint8Array(L_BINS);
  let cum = 0;
  for (let i = 0; i < L_BINS; i++) {
    groups[i] = Math.min(RAMP_STEPS - 1, Math.floor(((cum + lHist[i] / 2) / total) * RAMP_STEPS));
    cum += lHist[i];
  }
  return groups;
}

/**
 * Familles de couleurs de l'image préparée, limitées à la zone si elle est donnée.
 * Linéaire en nombre de pixels : assez rapide pour suivre le déplacement d'une zone.
 */
export function findFamilies(image: FamilyImage, zone: Zone | null = null): FamilyAnalysis {
  const { width, height } = image;
  const n = width * height;
  const labels = new Int16Array(n).fill(NONE);
  // Niveau de chaque pixel analysé : 0 rompu, 1 vif, 2 neutre.
  const tier = new Int8Array(n).fill(-1);
  const hists = [new Float64Array(360), new Float64Array(360)];
  let analysed = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (!image.opaque[i] || (zone && !inZone(zone, x, y, width, height))) continue;
      analysed++;
      const c = image.chroma[i];
      if (c < NEUTRAL_CHROMA) {
        tier[i] = 2;
        labels[i] = NEUTRAL;
        continue;
      }
      const t = c >= VIVID_CHROMA ? 1 : 0;
      tier[i] = t;
      hists[t][Math.floor(image.hue[i]) % 360]++;
    }
  }
  if (analysed === 0) return { width, height, families: [], neutral: null, labels };
  const minPixels = Math.max(MIN_PIXELS, Math.round(analysed * MIN_SHARE));

  // 1. Familles de chaque niveau, avec leur effectif et leur teinte moyenne.
  const perTier = hists.map((hist) => hueFamilies(hist));
  const tierStats = perTier.map(({ count }) => Array.from({ length: count }, () => ({ count: 0, cos: 0, sin: 0 })));
  for (let i = 0; i < n; i++) {
    const t = tier[i];
    if (t !== 0 && t !== 1) continue;
    const deg = Math.floor(image.hue[i]) % 360;
    const local = perTier[t].owner[deg];
    if (local < 0) continue;
    const st = tierStats[t][local];
    st.count++;
    st.cos += COS[deg] * image.chroma[i];
    st.sin += SIN[deg] * image.chroma[i];
  }

  // 2. Réunion d'une famille vive et d'une rompue de même teinte, de la plus grande à la plus petite.
  type Candidate = { tier: 0 | 1; local: number; count: number; hue: number };
  const candidates: Candidate[] = [];
  tierStats.forEach((list, t) =>
    list.forEach((st, local) => {
      if (st.count < minPixels) return;
      const hue = ((Math.atan2(st.sin, st.cos) * 180) / Math.PI + 360) % 360;
      candidates.push({ tier: t as 0 | 1, local, count: st.count, hue });
    }),
  );
  candidates.sort((x, y) => y.count - x.count);
  const merged: { hue: number; members: Candidate[] }[] = [];
  for (const cand of candidates) {
    const host = merged.find(
      (m) => m.members.length === 1 && m.members[0].tier !== cand.tier && angleDiff(m.hue, cand.hue) <= TIER_MERGE_DEG,
    );
    if (host) host.members.push(cand);
    else merged.push({ hue: cand.hue, members: [cand] });
  }

  // 3. Indice final de chaque famille de niveau, puis statistiques complètes par pixel.
  const finalOf = perTier.map(({ count }) => new Int16Array(count).fill(-1));
  merged.forEach((m, f) => m.members.forEach((c) => (finalOf[c.tier][c.local] = f)));
  const stats = merged.map(() => newStats());
  const neutral = newStats();
  for (let i = 0; i < n; i++) {
    const t = tier[i];
    let st: Stats;
    if (t === 2) {
      st = neutral;
    } else if (t === 0 || t === 1) {
      const deg = Math.floor(image.hue[i]) % 360;
      const local = perTier[t].owner[deg];
      const f = local < 0 ? -1 : finalOf[t][local];
      if (f < 0) continue;
      labels[i] = f;
      st = stats[f];
      st.cos += COS[deg] * image.chroma[i];
      st.sin += SIN[deg] * image.chroma[i];
    } else {
      continue;
    }
    st.cHist[Math.min(C_BINS - 1, Math.floor(image.chroma[i] / C_BIN_WIDTH))]++;
    st.count++;
    st.L += image.L[i];
    st.a += image.a[i];
    st.b += image.b[i];
    st.lHist[lBin(image.L[i])]++;
  }

  // 4. Rampes : moyenne OKLab de chaque tranche de valeur.
  const groupsOf = stats.map((st) => rampGroups(st.lHist, st.count));
  const neutralGroups = rampGroups(neutral.lHist, Math.max(1, neutral.count));
  const rampSums = stats.map(() => new Float64Array(RAMP_STEPS * 4));
  const neutralSums = new Float64Array(RAMP_STEPS * 4);
  for (let i = 0; i < n; i++) {
    const f = labels[i];
    if (f === NONE) continue;
    const bin = lBin(image.L[i]);
    const sums = f === NEUTRAL ? neutralSums : rampSums[f];
    const g = (f === NEUTRAL ? neutralGroups : groupsOf[f])[bin] * 4;
    sums[g] += image.L[i];
    sums[g + 1] += image.a[i];
    sums[g + 2] += image.b[i];
    sums[g + 3]++;
  }
  const toRamp = (sums: Float64Array) => {
    const ramp: Rgba[] = [];
    for (let g = 0; g < RAMP_STEPS; g++) {
      const k = sums[g * 4 + 3];
      if (k > 0) ramp.push(oklabToRgba(sums[g * 4] / k, sums[g * 4 + 1] / k, sums[g * 4 + 2] / k));
    }
    return ramp;
  };

  const families: ColorFamily[] = stats.map((st, f) => ({
    hue: ((Math.atan2(st.sin, st.cos) * 180) / Math.PI + 360) % 360,
    wheelHue: wheelHue(Math.atan2(st.sin, st.cos)),
    color: oklabToRgba(st.L / st.count, st.a / st.count, st.b / st.count),
    tiers: (["rompu", "vif"] as const).filter((_, t) => merged[f].members.some((m) => m.tier === t)),
    share: st.count / analysed,
    chroma: quantile(st.cHist, st.count, 0.5, C_BIN_WIDTH),
    chromaHigh: quantile(st.cHist, st.count, 0.95, C_BIN_WIDTH),
    value: quantile(st.lHist, st.count, 0.5, L_BIN_WIDTH),
    valueHigh: quantile(st.lHist, st.count, 0.95, L_BIN_WIDTH),
    ramp: toRamp(rampSums[f]),
  }));

  // Tri par teinte, en renumérotant les étiquettes.
  const order = families.map((_, f) => f).sort((x, y) => families[x].hue - families[y].hue);
  const rank = new Int16Array(families.length);
  order.forEach((f, r) => (rank[f] = r));
  for (let i = 0; i < n; i++) if (labels[i] >= 0) labels[i] = rank[labels[i]];

  return {
    width,
    height,
    families: order.map((f) => families[f]),
    neutral:
      neutral.count > 0
        ? {
            share: neutral.count / analysed,
            value: quantile(neutral.lHist, neutral.count, 0.5, L_BIN_WIDTH),
            valueHigh: quantile(neutral.lHist, neutral.count, 0.95, L_BIN_WIDTH),
            chroma: quantile(neutral.cHist, neutral.count, 0.5, C_BIN_WIDTH),
            ramp: toRamp(neutralSums),
          }
        : null,
    labels,
  };
}

/** Indice de la famille la plus proche d'une teinte (pour garder la sélection quand la zone bouge). */
export function matchFamily(families: ColorFamily[], hue: number, maxDeg = TIER_MERGE_DEG): number | null {
  let best: number | null = null;
  families.forEach((f, i) => {
    const d = angleDiff(f.hue, hue);
    if (d <= maxDeg && (best === null || d < angleDiff(families[best].hue, hue))) best = i;
  });
  return best;
}

/**
 * Noms de teinte, repérés sur la teinte OKLCH de couleurs de référence (rouge = #FF0000, vert = #00FF00…).
 * La roue de l'app (RJB) tasse les verts et les bleus en quelques dizaines de degrés : nommer sur elle
 * donnait trois « bleu-vert » à des yeux verts, des tentacules turquoise et un métal bleu-gris.
 */
const HUE_NAMES: ReadonlyArray<readonly [number, string]> = [
  [2.5, "rose"],
  [29, "rouge"],
  [53, "orange"],
  [84, "jaune-orangé"],
  [110, "jaune"],
  [136, "jaune-vert"],
  [147, "vert"],
  [175, "turquoise"],
  [195, "cyan"],
  [230, "azur"],
  [264, "bleu"],
  [279, "bleu-violet"],
  [294, "violet"],
  [328, "magenta"],
];

/** Nom de la teinte la plus proche d'une teinte OKLCH (degrés). */
export function familyName(hue: number): string {
  let best = HUE_NAMES[0];
  for (const entry of HUE_NAMES) if (angleDiff(entry[0], hue) < angleDiff(best[0], hue)) best = entry;
  return best[1];
}

/** Couleurs des liserés : jaune pour la première famille repérée, cyan pour la seconde. */
export const RING_COLORS = [
  [250, 204, 21],
  [34, 211, 238],
] as const;

/**
 * Calque de repérage, en RVBA à la taille de l'analyse : les pixels des familles visées restent visibles,
 * un liseré de `ring` pixels (couleur de `colors` selon le rang, jaune puis cyan par défaut) les entoure,
 * le reste est assombri.
 */
export function highlightPixels(
  labels: Int16Array,
  width: number,
  height: number,
  targets: number[],
  ring = 2,
  colors: ReadonlyArray<readonly [number, number, number]> = RING_COLORS,
): Uint8ClampedArray<ArrayBuffer> {
  const n = width * height;
  const out = new Uint8ClampedArray(n * 4);
  // Rang de la famille visée la plus proche (liseré), -1 si aucune ; 255 pour un pixel d'une famille visée.
  const near = new Uint8Array(n).fill(255);
  for (let i = 0; i < n; i++) if (targets.includes(labels[i])) near[i] = 254;
  targets.forEach((target, rank) => {
    const inside = new Uint8Array(n);
    for (let i = 0; i < n; i++) inside[i] = labels[i] === target ? 1 : 0;
    // Dilatation carrée (séparable) : max horizontal puis vertical.
    const horizontal = new Uint8Array(n);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let v = 0;
        for (let d = -ring; d <= ring && !v; d++) {
          const xx = x + d;
          if (xx >= 0 && xx < width) v = inside[y * width + xx];
        }
        horizontal[y * width + x] = v;
      }
    }
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        if (near[i] !== 255) continue;
        for (let d = -ring; d <= ring; d++) {
          const yy = y + d;
          if (yy >= 0 && yy < height && horizontal[yy * width + x]) {
            near[i] = rank;
            break;
          }
        }
      }
    }
  });
  for (let i = 0; i < n; i++) {
    if (near[i] === 254) continue;
    if (near[i] === 255) {
      out[i * 4 + 3] = 165;
      continue;
    }
    const [r, g, b] = colors[Math.min(near[i], colors.length - 1)];
    out[i * 4] = r;
    out[i * 4 + 1] = g;
    out[i * 4 + 2] = b;
    out[i * 4 + 3] = 255;
  }
  return out;
}

/** Sélection d'au plus `max` éléments : un re-clic retire, au-delà du maximum le plus ancien sort. */
export function toggleSelection<T>(selection: T[], item: T, same: (x: T, y: T) => boolean, max = 2): T[] {
  if (selection.some((s) => same(s, item))) return selection.filter((s) => !same(s, item));
  return [...selection, item].slice(-max);
}

/** Ce qu'on compare d'une famille ; les neutres n'ont pas de teinte. */
export type Comparable = { wheelHue: number | null; value: number; valueHigh: number; chroma: number };

/** Relations d'une paire de teintes sur la roue, par écart d'angle (degrés RJB). */
export const RELATIONS = [
  { angle: 0, label: "même teinte" },
  { angle: 30, label: "analogues" },
  { angle: 60, label: "tétradique rectangle" },
  { angle: 90, label: "tétradique carré" },
  { angle: 120, label: "triadiques" },
  { angle: 150, label: "complémentaires divisées" },
  { angle: 180, label: "complémentaires" },
] as const;

export type Relation = (typeof RELATIONS)[number];

export type FamilyComparison = {
  /** Écart de teinte sur la roue de l'app (0–180°) ; null si l'une des deux est neutre. */
  hueGap: number | null;
  /** Relation la plus proche de cet écart. */
  relation: Relation | null;
  /** Écarts de valeur médiane et de valeur des lumières, de A vers B (L d'OKLab). */
  valueGap: number;
  lightGap: number;
  /** Combien de fois la plus saturée l'est plus que l'autre (≥ 1), et laquelle (0 = A, 1 = B). */
  chromaRatio: number;
  moreSaturated: 0 | 1;
};

/** Compare deux familles : teinte sur la roue de l'app, valeur, saturation (#37). */
export function compareFamilies(a: Comparable, b: Comparable): FamilyComparison {
  const hueGap = a.wheelHue === null || b.wheelHue === null ? null : angleDiff(a.wheelHue, b.wheelHue);
  const relation =
    hueGap === null
      ? null
      : RELATIONS.reduce<Relation>(
          (best, r) => (Math.abs(r.angle - hueGap) < Math.abs(best.angle - hueGap) ? r : best),
          RELATIONS[0],
        );
  const moreSaturated = a.chroma >= b.chroma ? 0 : 1;
  const [high, low] = moreSaturated === 0 ? [a.chroma, b.chroma] : [b.chroma, a.chroma];
  return {
    hueGap,
    relation,
    valueGap: b.value - a.value,
    lightGap: b.valueHigh - a.valueHigh,
    chromaRatio: high / Math.max(low, 1e-3),
    moreSaturated,
  };
}

/**
 * Familles prêtes pour la détection d'harmonie (#39) : chacune pèse autant au départ, quelle que soit
 * sa surface ; la détection pondère ensuite par l'intensité, une famille vive comptant plus qu'une rompue.
 */
export function familiesForHarmony(families: ColorFamily[]): WeightedPoint[] {
  return families.map((family) => ({
    point: { ...rgbaToWheelPoint(family.color), hue: family.wheelHue },
    chroma: family.chroma,
    share: 1 / families.length,
  }));
}
