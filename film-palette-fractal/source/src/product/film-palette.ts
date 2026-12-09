/**
 * Film palette extraction.
 *
 * Turns one or more film frames into palette stops for the glass field: a
 * colour per stop, how much of the frame that colour covers, and where it sits.
 * Everything here is pure arithmetic over RGBA pixels, so it runs in the
 * browser on decoded frames and in tests on decoded PNGs alike. Nothing is
 * fetched or uploaded.
 *
 * Pipeline, per the approved blueprint:
 * 1. crop letterbox bars,
 * 2. downscale to about 160 px wide and convert to OKLab,
 * 3. k-means into 32 clusters (over-segmented on purpose, see below),
 * 4. merge near-duplicate clusters,
 * 5. classify the palette and choose N stops by weighted perceptual distance,
 * 6. assign every pixel to its nearest stop for area share and centroid.
 */

import {
  linearToOklab,
  oklabDistance,
  oklabToHex,
  SRGB_TO_LINEAR,
} from "./film-color";
import { fitLayoutStops, LAYOUT_TUNING, type LayoutTuning } from "./film-layout";

export {
  hexToOklab,
  oklabDistance,
  oklabToHex,
  rgbToOklab,
} from "./film-color";

export type FilmPixels = Readonly<{
  /** RGBA, row-major, 4 bytes per pixel. */
  data: ArrayLike<number>;
  height: number;
  width: number;
}>;

export type FilmCrop = Readonly<{
  bottom: number;
  left: number;
  right: number;
  top: number;
}>;

export type FilmFrameTransform = Readonly<{
  flipHorizontal?: boolean;
  flipVertical?: boolean;
  rotationDeg?: number;
}>;

/** One frame after crop and downscale, ready for clustering. */
export type FilmFrameSample = Readonly<{
  crop: FilmCrop;
  height: number;
  /** OKLab triples, row-major. */
  lab: Float32Array;
  /**
   * Per sample: the fraction of its source pixels that are opaque (alpha at
   * least 50%). Transparent pixels carry no colour, so they never count.
   */
  opacity: Float32Array;
  sourceHeight: number;
  sourceWidth: number;
  transform?: FilmFrameTransform;
  width: number;
}>;

export type FilmPaletteMode = "single" | "set";

export type FilmPaletteKind = "gradient" | "monochrome" | "polychrome";

export type FilmExtractOptions = Readonly<{
  /** weight = share ^ areaExponent before normalising. */
  areaExponent: number;
  /** Floor relative to the heaviest stop, so small accents stay visible. */
  minWeight: number;
  mode: FilmPaletteMode;
  stops: number;
}>;

export type FilmStop = Readonly<{
  hex: string;
  lab: readonly [number, number, number];
  /** Fraction of frame area whose nearest stop is this one, 0..1. */
  share: number;
  weight: number;
  /** Position on the shared grid, 0..1, y down. */
  x: number;
  y: number;
}>;

export type FilmPaletteResult = Readonly<{
  /** Weighted hue concentration of the chromatic clusters, 0..1. */
  hueConcentration: number;
  /**
   * Single frame only: mean OKLab difference between the frame and the flat
   * field these stops draw. Lower means the layout is closer to the frame.
   */
  layoutError?: number;
  kind: FilmPaletteKind;
  /** Darkest to lightest. */
  stops: readonly FilmStop[];
  /** Lightness span of the candidate clusters, 0..1. */
  tonalRange: number;
}>;

export const FILM_SAMPLE_WIDTH = 160;
/**
 * Over-segment, then let merge and selection pick. At 12 clusters a small
 * pure accent (Arcane's neon magenta and turquoise, under 2% of the frame
 * each) is averaged into a neighbouring cluster and comes out greyed; at 32
 * it keeps a cluster of its own.
 */
export const FILM_CLUSTER_COUNT = 32;
export const FILM_MIN_STOPS = 2;
export const FILM_MAX_STOPS = 10;

/** OKLab distance below which two clusters read as one colour. */
const MERGE_DISTANCE = 0.04;
/** Clusters smaller than this are noise, not palette. */
const MIN_CANDIDATE_SHARE = 0.002;
/** Clusters this large count toward the tonal range. */
const TONAL_SHARE = 0.005;
/** A lightness span this wide forces the darkest and lightest stops in. */
const WIDE_TONAL_RANGE = 0.45;
const CHROMATIC = 0.04;
/** A pixel this colourful for its lightness counts toward a key family... */
const KEY_RELATIVE_CHROMA = 0.07;
/** ...a family needs this much of the frame to be a key colour... */
const KEY_FAMILY_SHARE = 0.03;
/** ...hue is binned this finely before bins join into families... */
const KEY_HUE_BINS = 24;
/** A key colour this close to an earlier pick is already represented. */
const KEY_DUPLICATE = 0.05;
/** ...and the dominant family counts as key unless it covers this much. */
const KEY_DOMINANT_SHARE = 0.25;
/** ...and hue families are split this far apart (radians, 20°). */
const KEY_HUE_SPREAD = (20 * Math.PI) / 180;
const KMEANS_ITERATIONS = 30;
const KMEANS_SAMPLE_LIMIT = 60_000;
const KMEANS_SEED = 0x5eed_f11;
/** Letterbox rows/columns: mean below this (0..255) and nearly constant. */
const LETTERBOX_MEAN = 24;
const LETTERBOX_SPREAD = 10;
/** Pixels below this alpha (0..255) are transparent and carry no colour. */
const OPAQUE_ALPHA = 128;
/** Never crop more than this fraction from one side. */
const LETTERBOX_MAX_SIDE = 0.35;
/** Frame set positions are rescaled into this band so handles stay grabbable. */
const SET_POSITION_MARGIN = 0.05;

// ---------------------------------------------------------------------------
// 1. Letterbox crop

function lineIsLetterbox(
  pixels: FilmPixels,
  fixed: number,
  horizontal: boolean,
  from: number,
  to: number,
): boolean {
  let sum = 0;
  let sumSq = 0;
  let count = 0;
  let total = 0;
  for (let i = from; i < to; i += 1) {
    const x = horizontal ? i : fixed;
    const y = horizontal ? fixed : i;
    const o = (y * pixels.width + x) * 4;
    total += 1;
    if (pixels.data[o + 3]! < OPAQUE_ALPHA) continue;
    const v =
      0.299 * pixels.data[o]! +
      0.587 * pixels.data[o + 1]! +
      0.114 * pixels.data[o + 2]!;
    sum += v;
    sumSq += v * v;
    count += 1;
  }
  if (total === 0) return false;
  // A fully transparent border line is as empty as a black bar.
  if (count === 0) return true;
  const mean = sum / count;
  const spread = Math.sqrt(Math.max(0, sumSq / count - mean * mean));
  return mean < LETTERBOX_MEAN && spread < LETTERBOX_SPREAD;
}

/** Drops near-black, near-constant rows and columns at the borders. */
export function findLetterbox(pixels: FilmPixels): FilmCrop {
  const { width, height } = pixels;
  const maxRows = Math.floor(height * LETTERBOX_MAX_SIDE);
  const maxColumns = Math.floor(width * LETTERBOX_MAX_SIDE);

  let top = 0;
  while (top < maxRows && lineIsLetterbox(pixels, top, true, 0, width)) top += 1;
  let bottom = height;
  while (
    height - bottom < maxRows &&
    lineIsLetterbox(pixels, bottom - 1, true, 0, width)
  ) {
    bottom -= 1;
  }
  let left = 0;
  while (
    left < maxColumns &&
    lineIsLetterbox(pixels, left, false, top, bottom)
  ) {
    left += 1;
  }
  let right = width;
  while (
    width - right < maxColumns &&
    lineIsLetterbox(pixels, right - 1, false, top, bottom)
  ) {
    right -= 1;
  }

  // A frame that is black all the way in is a black frame, not a letterbox.
  if (bottom - top < 2 || right - left < 2) {
    return { bottom: height, left: 0, right: width, top: 0 };
  }
  return { bottom, left, right, top };
}

// ---------------------------------------------------------------------------
// 2. Downscale + OKLab

/**
 * Crops the letterbox and box-filters the frame to about 160 px wide,
 * averaging in linear light so thin bright details keep their energy.
 */
export function prepareFilmFrame(
  pixels: FilmPixels,
  transform?: FilmFrameTransform,
  targetWidth = FILM_SAMPLE_WIDTH,
): FilmFrameSample {
  const crop = findLetterbox(pixels);
  const cropWidth = crop.right - crop.left;
  const cropHeight = crop.bottom - crop.top;
  const width = Math.max(1, Math.min(targetWidth, cropWidth));
  const height = Math.max(1, Math.round((cropHeight * width) / cropWidth));
  const lab = new Float32Array(width * height * 3);
  const opacity = new Float32Array(width * height);

  for (let oy = 0; oy < height; oy += 1) {
    const y0 = crop.top + Math.floor((oy * cropHeight) / height);
    const y1 = Math.max(y0 + 1, crop.top + Math.floor(((oy + 1) * cropHeight) / height));
    for (let ox = 0; ox < width; ox += 1) {
      const x0 = crop.left + Math.floor((ox * cropWidth) / width);
      const x1 = Math.max(x0 + 1, crop.left + Math.floor(((ox + 1) * cropWidth) / width));
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      let all = 0;
      for (let y = y0; y < y1; y += 1) {
        let o = (y * pixels.width + x0) * 4;
        for (let x = x0; x < x1; x += 1) {
          all += 1;
          if (pixels.data[o + 3]! >= OPAQUE_ALPHA) {
            r += SRGB_TO_LINEAR[pixels.data[o]!]!;
            g += SRGB_TO_LINEAR[pixels.data[o + 1]!]!;
            b += SRGB_TO_LINEAR[pixels.data[o + 2]!]!;
            n += 1;
          }
          o += 4;
        }
      }
      const cell = oy * width + ox;
      opacity[cell] = n / all;
      if (n > 0) linearToOklab(r / n, g / n, b / n, lab, cell * 3);
    }
  }

  return {
    crop,
    height,
    lab,
    opacity,
    sourceHeight: pixels.height,
    sourceWidth: pixels.width,
    width,
    ...(transform ? { transform } : {}),
  };
}

// ---------------------------------------------------------------------------
// 3. k-means

/** Small deterministic PRNG so the same frames always give the same palette. */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function nearest(
  points: Float32Array,
  index: number,
  centers: Float32Array,
  count: number,
): number {
  let best = 0;
  let bestDistance = Infinity;
  const L = points[index * 3]!;
  const a = points[index * 3 + 1]!;
  const b = points[index * 3 + 2]!;
  for (let c = 0; c < count; c += 1) {
    const dL = L - centers[c * 3]!;
    const da = a - centers[c * 3 + 1]!;
    const db = b - centers[c * 3 + 2]!;
    const d = dL * dL + da * da + db * db;
    if (d < bestDistance) {
      bestDistance = d;
      best = c;
    }
  }
  return best;
}

/** Weighted k-means++ then Lloyd iterations. Returns cluster centres. */
function kmeans(
  points: Float32Array,
  weights: Float32Array,
  k: number,
): Float32Array {
  const n = weights.length;
  const random = mulberry32(KMEANS_SEED);
  const centers = new Float32Array(k * 3);
  const distance = new Float64Array(n).fill(Infinity);

  let total = 0;
  for (let i = 0; i < n; i += 1) total += weights[i]!;
  let pick = random() * total;
  let first = 0;
  for (; first < n - 1; first += 1) {
    pick -= weights[first]!;
    if (pick <= 0) break;
  }
  centers.set(points.subarray(first * 3, first * 3 + 3), 0);

  let count = 1;
  for (; count < k; count += 1) {
    let sum = 0;
    for (let i = 0; i < n; i += 1) {
      const dL = points[i * 3]! - centers[(count - 1) * 3]!;
      const da = points[i * 3 + 1]! - centers[(count - 1) * 3 + 1]!;
      const db = points[i * 3 + 2]! - centers[(count - 1) * 3 + 2]!;
      const d = dL * dL + da * da + db * db;
      if (d < distance[i]!) distance[i] = d;
      sum += distance[i]! * weights[i]!;
    }
    if (sum <= 1e-12) break; // fewer distinct colours than k
    let target = random() * sum;
    let chosen = 0;
    for (; chosen < n - 1; chosen += 1) {
      target -= distance[chosen]! * weights[chosen]!;
      if (target <= 0) break;
    }
    centers.set(points.subarray(chosen * 3, chosen * 3 + 3), count * 3);
  }

  const assignment = new Int32Array(n).fill(-1);
  const sums = new Float64Array(count * 4);
  for (let iteration = 0; iteration < KMEANS_ITERATIONS; iteration += 1) {
    let changed = 0;
    sums.fill(0);
    for (let i = 0; i < n; i += 1) {
      const c = nearest(points, i, centers, count);
      if (assignment[i] !== c) {
        assignment[i] = c;
        changed += 1;
      }
      const w = weights[i]!;
      sums[c * 4] += points[i * 3]! * w;
      sums[c * 4 + 1] += points[i * 3 + 1]! * w;
      sums[c * 4 + 2] += points[i * 3 + 2]! * w;
      sums[c * 4 + 3] += w;
    }
    for (let c = 0; c < count; c += 1) {
      const w = sums[c * 4 + 3]!;
      if (w <= 0) continue;
      centers[c * 3] = sums[c * 4]! / w;
      centers[c * 3 + 1] = sums[c * 4 + 1]! / w;
      centers[c * 3 + 2] = sums[c * 4 + 2]! / w;
    }
    if (changed <= n * 0.001) break;
  }
  return centers.slice(0, count * 3);
}


// ---------------------------------------------------------------------------
// 4–5. Clusters, merge, classify, select

type Cluster = {
  /** Set on picks chosen as key colours (a distinct hue family). */
  key?: boolean;
  lab: [number, number, number];
  share: number;
};

function chroma(lab: ArrayLike<number>): number {
  return Math.hypot(lab[1]!, lab[2]!);
}

function mergeClusters(clusters: Cluster[]): Cluster[] {
  const list = clusters.map((cluster) => ({
    lab: [...cluster.lab] as [number, number, number],
    share: cluster.share,
  }));
  for (;;) {
    let bestI = -1;
    let bestJ = -1;
    let bestDistance = MERGE_DISTANCE;
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        const d = oklabDistance(list[i]!.lab, list[j]!.lab);
        if (d < bestDistance) {
          bestDistance = d;
          bestI = i;
          bestJ = j;
        }
      }
    }
    if (bestI < 0) return list;
    const a = list[bestI]!;
    const b = list[bestJ]!;
    const share = a.share + b.share;
    a.lab = [
      (a.lab[0] * a.share + b.lab[0] * b.share) / share,
      (a.lab[1] * a.share + b.lab[1] * b.share) / share,
      (a.lab[2] * a.share + b.lab[2] * b.share) / share,
    ];
    a.share = share;
    list.splice(bestJ, 1);
  }
}

/** Weighted Pearson correlation. */
function correlation(
  xs: readonly number[],
  ys: readonly number[],
  ws: readonly number[],
): number {
  let w = 0;
  let mx = 0;
  let my = 0;
  for (let i = 0; i < xs.length; i += 1) {
    w += ws[i]!;
    mx += xs[i]! * ws[i]!;
    my += ys[i]! * ws[i]!;
  }
  if (w <= 0) return 0;
  mx /= w;
  my /= w;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < xs.length; i += 1) {
    const dx = xs[i]! - mx;
    const dy = ys[i]! - my;
    sxy += ws[i]! * dx * dy;
    sxx += ws[i]! * dx * dx;
    syy += ws[i]! * dy * dy;
  }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : 0;
}

/**
 * Hue dispersion decides the palette type. Mostly grey, or one tight hue
 * family, is monochrome by value (Knightmare). A moderate spread whose hue
 * walks steadily with lightness is a gradient (Medarda). Anything else is
 * polychrome (Arcane).
 */
export function classifyPalette(
  clusters: readonly Readonly<Cluster>[],
): Readonly<{ hueConcentration: number; kind: FilmPaletteKind }> {
  const chromatic = clusters.filter((cluster) => chroma(cluster.lab) >= CHROMATIC);
  const chromaticShare = chromatic.reduce((sum, cluster) => sum + cluster.share, 0);
  if (chromatic.length === 0) return { hueConcentration: 1, kind: "monochrome" };

  let sx = 0;
  let sy = 0;
  let sw = 0;
  const hues: number[] = [];
  const weights: number[] = [];
  for (const cluster of chromatic) {
    const hue = Math.atan2(cluster.lab[2], cluster.lab[1]);
    const w = cluster.share * chroma(cluster.lab);
    sx += Math.cos(hue) * w;
    sy += Math.sin(hue) * w;
    sw += w;
    hues.push(hue);
    weights.push(w);
  }
  const concentration = sw > 0 ? Math.hypot(sx, sy) / sw : 1;
  if (chromaticShare < 0.1 || concentration >= 0.85) {
    return { hueConcentration: concentration, kind: "monochrome" };
  }

  // Unwrap hue around the mean so a family straddling ±180° stays continuous.
  const mean = Math.atan2(sy, sx);
  const unwrapped = hues.map((hue) => {
    let d = hue - mean;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    return d;
  });
  const lightness = chromatic.map((cluster) => cluster.lab[0]);
  if (
    concentration >= 0.55 &&
    Math.abs(correlation(lightness, unwrapped, weights)) >= 0.8
  ) {
    return { hueConcentration: concentration, kind: "gradient" };
  }
  return { hueConcentration: concentration, kind: "polychrome" };
}

/** Monochrome separates by value, polychrome by hue, gradient evenly. */
function kindDistance(
  kind: FilmPaletteKind,
  p: readonly number[],
  q: readonly number[],
): number {
  const [wL, wAB] =
    kind === "monochrome" ? [1.5, 0.5] : kind === "polychrome" ? [0.5, 1.5] : [1, 1];
  const dL = (p[0]! - q[0]!) * wL;
  const da = (p[1]! - q[1]!) * wAB;
  const db = (p[2]! - q[2]!) * wAB;
  return Math.sqrt(dL * dL + da * da + db * db);
}

/** Bigger and more saturated clusters matter more; share is compressed. */
function importance(cluster: Readonly<Cluster>): number {
  return cluster.share ** 0.4 * (1 + 2.5 * chroma(cluster.lab));
}

/** Chroma relative to lightness, so a dark navy still reads as blue. */
function relativeChroma(lab: ArrayLike<number>): number {
  return chroma(lab) / (lab[0]! + 0.15);
}

function hueGap(p: ArrayLike<number>, q: ArrayLike<number>): number {
  const d = Math.atan2(p[2]!, p[1]!) - Math.atan2(q[2]!, q[1]!);
  return Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
}

/**
 * Key colours: the hue families a viewer names a frame by (Vi's red hair,
 * Jinx's purple stripes), even when they are small and one hue dominates.
 * Measured on pixels, not clusters: k-means averages a striped or textured
 * colour with its neighbours until it looks grey, but its pixels still say
 * purple. Colourful pixels are binned by hue; bins with enough area form
 * families (adjacent bins with close mean hues join). The family with the
 * most coloured area is dominant and left to the normal selection. Each other
 * family, most salient first, offers the mean of its colourful pixels.
 */
function pixelKeyColours(
  points: Float32Array,
  weights: Float32Array,
  slots: number,
): Cluster[] {
  if (slots <= 0) return [];
  const bins = Array.from({ length: KEY_HUE_BINS }, () => ({
    a: 0,
    b: 0,
    chroma: 0,
    L: 0,
    share: 0,
  }));
  for (let i = 0; i < weights.length; i += 1) {
    const lab = points.subarray(i * 3, i * 3 + 3);
    if (relativeChroma(lab) < KEY_RELATIVE_CHROMA) continue;
    const hue = (Math.atan2(lab[2]!, lab[1]!) + 2 * Math.PI) % (2 * Math.PI);
    const bin = bins[Math.floor((hue / (2 * Math.PI)) * KEY_HUE_BINS) % KEY_HUE_BINS]!;
    const w = weights[i]!;
    bin.L += lab[0]! * w;
    bin.a += lab[1]! * w;
    bin.b += lab[2]! * w;
    bin.chroma += chroma(lab) * w;
    bin.share += w;
  }

  type Family = { a: number; b: number; chroma: number; L: number; share: number };
  const families: Family[] = [];
  const meanOf = (f: Family): number[] => [f.L / f.share, f.a / f.share, f.b / f.share];
  const order = bins.map((_, index) => index);
  // Start the walk at an empty bin so a family is never split across 0°.
  const start = Math.max(0, order.findIndex((index) => bins[index]!.share < KEY_FAMILY_SHARE / 4));
  let current: Family | null = null;
  for (let step = 0; step < KEY_HUE_BINS; step += 1) {
    const bin = bins[(start + step) % KEY_HUE_BINS]!;
    if (bin.share < KEY_FAMILY_SHARE / 4) {
      current = null;
      continue;
    }
    if (current && hueGap(meanOf(current), meanOf(bin)) < KEY_HUE_SPREAD + Math.PI / KEY_HUE_BINS) {
      current.L += bin.L;
      current.a += bin.a;
      current.b += bin.b;
      current.chroma += bin.chroma;
      current.share += bin.share;
    } else {
      current = { ...bin };
      families.push(current);
    }
  }

  const real = families.filter((f) => f.share >= KEY_FAMILY_SHARE);
  if (real.length === 0) return [];
  // The dominant family is left to the normal selection only when it really
  // dominates the frame; in a mostly grey frame (Jinx's 3D render) the one
  // coloured family is exactly the colour that must not be lost.
  const dominant = real.reduce((x, y) => (y.chroma > x.chroma ? y : x));
  return real
    .filter((f) => f !== dominant || f.share < KEY_DOMINANT_SHARE)
    .map((f) => {
      const lab = meanOf(f) as [number, number, number];
      return { key: true, lab, score: Math.sqrt(f.share) * relativeChroma(lab), share: f.share };
    })
    .sort((x, y) => y.score - x.score)
    .slice(0, slots)
    .map(({ key, lab, share }) => ({ key, lab, share }));
}

function selectStops(
  candidates: readonly Readonly<Cluster>[],
  count: number,
  kind: FilmPaletteKind,
  tonalRange: number,
  keyColours: readonly Cluster[] = [],
): Readonly<Cluster>[] {
  const chosen: Readonly<Cluster>[] = [];
  const tonal = candidates.filter((cluster) => cluster.share >= TONAL_SHARE);
  if (tonalRange >= WIDE_TONAL_RANGE && count >= 2 && tonal.length >= 2) {
    const byLightness = [...tonal].sort((a, b) => a.lab[0] - b.lab[0]);
    chosen.push(byLightness[0]!, byLightness[byLightness.length - 1]!);
  } else {
    chosen.push(
      candidates.reduce((best, cluster) =>
        importance(cluster) > importance(best) ? cluster : best,
      ),
    );
  }

  // Key colours next, so a small distinct hue is never crowded out by tonal
  // steps of the dominant one.
  for (const key of keyColours) {
    if (chosen.length >= count) break;
    // A key colour the first picks already carry needs no second stop.
    if (chosen.some((picked) => oklabDistance(picked.lab, key.lab) < KEY_DUPLICATE)) continue;
    chosen.push(key);
  }

  while (chosen.length < count) {
    let best: Readonly<Cluster> | null = null;
    let bestScore = -1;
    for (const cluster of candidates) {
      if (chosen.includes(cluster)) continue;
      let minDistance = Infinity;
      for (const picked of chosen) {
        minDistance = Math.min(minDistance, kindDistance(kind, cluster.lab, picked.lab));
      }
      const score = importance(cluster) * minDistance;
      if (score > bestScore) {
        bestScore = score;
        best = cluster;
      }
    }
    if (!best) break;
    chosen.push(best);
  }

  return chosen;
}

// ---------------------------------------------------------------------------
// 6. Assignment, position, weight

/** Maps a centroid through the frame's rotate/flip so it matches what Mel sees. */
export function transformFramePoint(
  x: number,
  y: number,
  transform: FilmFrameTransform | undefined,
): Readonly<{ x: number; y: number }> {
  if (!transform) return { x, y };
  // Same order as the runtime's CSS: flip in place, then rotate clockwise.
  let px = (x - 0.5) * (transform.flipHorizontal ? -1 : 1);
  let py = (y - 0.5) * (transform.flipVertical ? -1 : 1);
  const turns = ((Math.round((transform.rotationDeg ?? 0) / 90) % 4) + 4) % 4;
  for (let turn = 0; turn < turns; turn += 1) {
    const nx = -py;
    py = px;
    px = nx;
  }
  return { x: px + 0.5, y: py + 0.5 };
}

function rescaleAxis(values: number[]): number[] {
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (max - min < 0.02) return values.map(() => 0.5);
  const span = 1 - 2 * SET_POSITION_MARGIN;
  return values.map((v) => SET_POSITION_MARGIN + ((v - min) / (max - min)) * span);
}

export function stopWeights(
  shares: readonly number[],
  areaExponent: number,
  minWeight: number,
): number[] {
  const raw = shares.map((share) => Math.max(share, 0) ** areaExponent);
  const heaviest = Math.max(...raw, 0);
  if (heaviest <= 0) return shares.map(() => 1);
  return raw.map((w) => Math.max(w / heaviest, minWeight));
}

/** Total opaque area of a sampled frame, in samples. */
function frameOpacity(frame: FilmFrameSample): number {
  let total = 0;
  for (let i = 0; i < frame.opacity.length; i += 1) total += frame.opacity[i]!;
  return total;
}

/** A content hash of a sampled frame (FNV-1a over quantised OKLab). */
function frameFingerprint(frame: FilmFrameSample): number {
  let hash = 0x811c9dc5 ^ frame.width ^ (frame.height << 16);
  for (let i = 0; i < frame.lab.length; i += 1) {
    hash ^= Math.round(frame.lab[i]! * 1000) & 0xffff;
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** The pooled pixels and clusters every extraction starts from. */
type FrameAnalysis = Readonly<{
  candidates: readonly Cluster[];
  hueConcentration: number;
  kind: FilmPaletteKind;
  pointWeights: Float32Array;
  points: Float32Array;
  tonalRange: number;
  used: readonly FilmFrameSample[];
}>;

function analyseFrames(
  frames: readonly FilmFrameSample[],
  mode: FilmPaletteMode,
): FrameAnalysis {
  // Single frame reads the first thumbnail. A frame set is a bag of frames:
  // pooling them in a content order (not thumbnail order) makes the result
  // the same however the thumbnails are arranged, since sampling and the
  // k-means seeds otherwise depend on where each frame lands in the pool.
  const used =
    mode === "single"
      ? frames.slice(0, 1)
      : [...frames].sort((a, b) => frameFingerprint(a) - frameFingerprint(b));
  if (used.length === 0) throw new Error("Load at least one frame to extract a palette.");

  // Every frame counts equally in a set, whatever its size.
  let total = 0;
  for (const frame of used) total += frame.width * frame.height;
  const points = new Float32Array(total * 3);
  const pointWeights = new Float32Array(total);
  let offset = 0;
  // Each frame counts equally over its opaque area; transparent samples
  // weigh nothing, so a cut-out character is read without its empty backdrop.
  let opaqueFrames = 0;
  for (const frame of used) if (frameOpacity(frame) > 0) opaqueFrames += 1;
  if (opaqueFrames === 0) throw new Error("These frames are fully transparent.");
  for (const frame of used) {
    const n = frame.width * frame.height;
    points.set(frame.lab, offset * 3);
    const area = frameOpacity(frame);
    for (let i = 0; i < n; i += 1) {
      pointWeights[offset + i] = area > 0 ? frame.opacity[i]! / (opaqueFrames * area) : 0;
    }
    offset += n;
  }

  // Cluster a strided subsample; assignment below still visits every pixel.
  const stride = Math.max(1, Math.ceil(total / KMEANS_SAMPLE_LIMIT));
  const sampleCount = Math.ceil(total / stride);
  const samplePoints = new Float32Array(sampleCount * 3);
  const sampleWeights = new Float32Array(sampleCount);
  for (let i = 0, s = 0; i < total; i += stride, s += 1) {
    samplePoints.set(points.subarray(i * 3, i * 3 + 3), s * 3);
    sampleWeights[s] = pointWeights[i]!;
  }
  const centers = kmeans(samplePoints, sampleWeights, FILM_CLUSTER_COUNT);
  const centerCount = centers.length / 3;

  const clusterShares = new Float64Array(centerCount);
  for (let i = 0; i < total; i += 1) {
    clusterShares[nearest(points, i, centers, centerCount)] += pointWeights[i]!;
  }
  const clusters: Cluster[] = [];
  for (let c = 0; c < centerCount; c += 1) {
    if (clusterShares[c]! <= 0) continue;
    clusters.push({
      lab: [centers[c * 3]!, centers[c * 3 + 1]!, centers[c * 3 + 2]!],
      share: clusterShares[c]!,
    });
  }

  const merged = mergeClusters(clusters);
  const candidates = merged.filter((cluster) => cluster.share >= MIN_CANDIDATE_SHARE);
  if (candidates.length < FILM_MIN_STOPS) {
    throw new Error("These frames hold fewer than two distinct colours.");
  }
  const tonal = candidates.filter((cluster) => cluster.share >= TONAL_SHARE);
  const tonalRange =
    tonal.length > 0
      ? Math.max(...tonal.map((c) => c.lab[0])) - Math.min(...tonal.map((c) => c.lab[0]))
      : 0;
  const { hueConcentration, kind } = classifyPalette(candidates);
  return { candidates, hueConcentration, kind, pointWeights, points, tonalRange, used };
}

/** The colours Extract would pick at this count, darkest first. */
function pickStops(analysis: FrameAnalysis, stopCount: number): Readonly<Cluster>[] {
  const { candidates, kind, pointWeights, points, tonalRange } = analysis;
  const keys = pixelKeyColours(points, pointWeights, Math.ceil(stopCount / 3));
  return selectStops(candidates, stopCount, kind, tonalRange, keys).sort(
    (a, b) => a.lab[0] - b.lab[0],
  );
}

export function extractFilmPalette(
  frames: readonly FilmFrameSample[],
  options: FilmExtractOptions,
  layoutTuning: LayoutTuning = LAYOUT_TUNING,
): FilmPaletteResult {
  return extractFromAnalysis(analyseFrames(frames, options.mode), options, layoutTuning);
}

function extractFromAnalysis(
  analysis: FrameAnalysis,
  options: FilmExtractOptions,
  layoutTuning: LayoutTuning,
): FilmPaletteResult {
  const { hueConcentration, kind, pointWeights, points, tonalRange, used } = analysis;
  const stopCount = Math.round(
    Math.min(FILM_MAX_STOPS, Math.max(FILM_MIN_STOPS, options.stops)),
  );
  const picked = pickStops(analysis, stopCount);

  if (options.mode === "single") {
    // Single frame replicates the shot: stops become colour patches placed
    // where they sit, fitted against the frame (see film-layout.ts).
    const frame = used[0]!;
    const fit = fitLayoutStops(
      frame,
      picked,
      stopCount,
      (shares) => stopWeights(shares, options.areaExponent, options.minWeight),
      tonalRange >= WIDE_TONAL_RANGE,
      layoutTuning,
    );
    return {
      hueConcentration,
      kind,
      layoutError: fit.error,
      stops: [...fit.stops]
        .sort((a, b) => a.lab[0] - b.lab[0])
        .map((stop) => {
          const point = transformFramePoint(stop.x, stop.y, frame.transform);
          return {
            hex: oklabToHex(stop.lab),
            lab: [stop.lab[0], stop.lab[1], stop.lab[2]] as const,
            share: stop.share,
            weight: stop.weight,
            x: point.x,
            y: point.y,
          };
        }),
      tonalRange,
    };
  }

  // Frame set: every pixel goes to its nearest picked colour, so shares sum to
  // 1 and each stop's centroid is where its colour sits across the frames.
  const stopCenters = new Float32Array(picked.length * 3);
  picked.forEach((cluster, index) => stopCenters.set(cluster.lab, index * 3));
  const shares = new Float64Array(picked.length);
  const centroidSum = picked.map(() => ({ w: 0, x: 0, y: 0 }));
  let offset = 0;
  for (const frame of used) {
    const frameSum = picked.map(() => ({ n: 0, x: 0, y: 0 }));
    for (let py = 0; py < frame.height; py += 1) {
      for (let px = 0; px < frame.width; px += 1) {
        const i = offset + py * frame.width + px;
        const o = frame.opacity[py * frame.width + px]!;
        if (o === 0) continue;
        const s = nearest(points, i, stopCenters, picked.length);
        shares[s] += pointWeights[i]!;
        frameSum[s]!.n += o;
        frameSum[s]!.x += ((px + 0.5) / frame.width) * o;
        frameSum[s]!.y += ((py + 0.5) / frame.height) * o;
      }
    }
    // Average per-frame centroids, weighted by how much of the colour that
    // frame holds, so a frame with a speck of it barely pulls the position.
    frameSum.forEach((sum, s) => {
      if (sum.n === 0) return;
      const point = transformFramePoint(sum.x / sum.n, sum.y / sum.n, frame.transform);
      const w = sum.n / frameOpacity(frame);
      centroidSum[s]!.w += w;
      centroidSum[s]!.x += point.x * w;
      centroidSum[s]!.y += point.y * w;
    });
    offset += frame.width * frame.height;
  }

  let xs = centroidSum.map((sum) => (sum.w > 0 ? sum.x / sum.w : 0.5));
  let ys = centroidSum.map((sum) => (sum.w > 0 ? sum.y / sum.w : 0.5));
  if (options.mode === "set" && used.length > 1) {
    // Averaging many frames pulls every colour toward the centre; stretching
    // each axis back to the grid restores the spatial contrast between them.
    xs = rescaleAxis(xs);
    ys = rescaleAxis(ys);
  }

  const shareList = [...shares];
  const weights = stopWeights(shareList, options.areaExponent, options.minWeight);
  return {
    hueConcentration,
    kind,
    stops: picked.map((cluster, index) => ({
      hex: oklabToHex(cluster.lab),
      lab: cluster.lab,
      share: shareList[index]!,
      weight: weights[index]!,
      x: xs[index]!,
      y: ys[index]!,
    })),
    tonalRange,
  };
}

// ---------------------------------------------------------------------------
// 7. Automatic extraction settings

/** A pixel within this OKLab distance of a stop counts as covered by it. */
export const AUTO_COVER_DISTANCE = 0.1;
/** The share of the frame the automatic count must cover. */
export const AUTO_COVERAGE = 0.9;
/** Fewer than three stops reads thin, even on a one-colour frame. */
export const AUTO_MIN_STOPS = 3;
export const AUTO_AREA_WEIGHT = { even: 0.9, uneven: 0.45 } as const;
export const AUTO_MIN_WEIGHT = { accents: 0.2, none: 0.05 } as const;
/** Heaviest colour's share: at `low` the frame is even, at `high` one colour dominates. */
const AUTO_DOMINANT = { high: 0.6, low: 0.2 } as const;
/** A key colour whose weight would fall under this needs the floor raised. */
const AUTO_VISIBLE_WEIGHT = 0.2;

export type FilmAutoSettings = Readonly<{
  areaWeight: number;
  /** Share of the frame within AUTO_COVER_DISTANCE of a stop at this count. */
  coverage: number;
  minWeight: number;
  stops: number;
}>;

/** Distance from a point to the segment between two colours, in OKLab. */
function segmentDistance(p: ArrayLike<number>, a: ArrayLike<number>, b: ArrayLike<number>): number {
  let ab = 0;
  let ap = 0;
  for (let k = 0; k < 3; k += 1) {
    ab += (b[k]! - a[k]!) ** 2;
    ap += (p[k]! - a[k]!) * (b[k]! - a[k]!);
  }
  const t = ab > 0 ? Math.min(1, Math.max(0, ap / ab)) : 0;
  let d = 0;
  for (let k = 0; k < 3; k += 1) d += (p[k]! - (a[k]! + (b[k]! - a[k]!) * t)) ** 2;
  return Math.sqrt(d);
}

/**
 * Every pixel to its nearest colour: shares, and how much lies close enough.
 * A one-hue frame is a ramp the glass blends along, so there a pixel between
 * two neighbouring stops (by lightness) is covered by the blend.
 */
function coverageOf(
  analysis: FrameAnalysis,
  colours: readonly Readonly<{ lab: readonly [number, number, number] }>[],
): Readonly<{ coverage: number; shares: number[] }> {
  const { kind, pointWeights, points } = analysis;
  const ramp = kind !== "polychrome";
  const centers = new Float32Array(colours.length * 3);
  colours.forEach((colour, index) => centers.set(colour.lab, index * 3));
  const shares = colours.map(() => 0);
  let covered = 0;
  for (let i = 0; i < pointWeights.length; i += 1) {
    const w = pointWeights[i]!;
    if (w === 0) continue;
    const lab = points.subarray(i * 3, i * 3 + 3);
    const s = nearest(points, i, centers, colours.length);
    shares[s]! += w;
    let distance = oklabDistance(lab, colours[s]!.lab);
    if (ramp) {
      // Colours are darkest first, so neighbours are the ramp's segments.
      for (let c = 1; c < colours.length; c += 1) {
        distance = Math.min(distance, segmentDistance(lab, colours[c - 1]!.lab, colours[c]!.lab));
      }
    }
    if (distance <= AUTO_COVER_DISTANCE) covered += w;
  }
  return { coverage: covered, shares };
}

/** Hue families for the automatic count: 30° bins with enough colourful area. */
const AUTO_FAMILY_BINS = 12;
const AUTO_FAMILY_SHARE = 0.03;
/** A stop within this hue angle, and colourful enough, covers a family. */
const AUTO_FAMILY_HUE = (25 * Math.PI) / 180;
const AUTO_FAMILY_CHROMA = 0.05;

/** Mean hue of every family with at least AUTO_FAMILY_SHARE of the frame. */
function hueFamilies(analysis: FrameAnalysis): number[] {
  const { pointWeights, points } = analysis;
  const bins = Array.from({ length: AUTO_FAMILY_BINS }, () => ({ share: 0, x: 0, y: 0 }));
  for (let i = 0; i < pointWeights.length; i += 1) {
    const lab = points.subarray(i * 3, i * 3 + 3);
    if (relativeChroma(lab) < KEY_RELATIVE_CHROMA) continue;
    const hue = (Math.atan2(lab[2]!, lab[1]!) + 2 * Math.PI) % (2 * Math.PI);
    const bin = bins[Math.floor((hue / (2 * Math.PI)) * AUTO_FAMILY_BINS) % AUTO_FAMILY_BINS]!;
    bin.share += pointWeights[i]!;
    bin.x += Math.cos(hue) * pointWeights[i]!;
    bin.y += Math.sin(hue) * pointWeights[i]!;
  }
  return bins.filter((bin) => bin.share >= AUTO_FAMILY_SHARE).map((bin) => Math.atan2(bin.y, bin.x));
}

function familiesCovered(
  families: readonly number[],
  colours: readonly Readonly<{ lab: readonly [number, number, number] }>[],
): boolean {
  return families.every((hue) =>
    colours.some((colour) => {
      if (relativeChroma(colour.lab) < AUTO_FAMILY_CHROMA) return false;
      const d = Math.atan2(colour.lab[2], colour.lab[1]) - hue;
      return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) <= AUTO_FAMILY_HUE;
    }),
  );
}

/**
 * The settings Extract runs with when frames first arrive, measured on the
 * same pixels the extraction reads:
 * - stops: the fewest colours that cover AUTO_COVERAGE of the frame and leave
 *   no key colour, and no hue family with 3% of the frame, without a close stop;
 * - area weight: from the heaviest colour's share, low when one colour
 *   dominates so the others get room, near true area when the frame is even;
 * - min weight: raised only when a key colour would otherwise be too small to
 *   see.
 */
export function autoExtractSettings(
  frames: readonly FilmFrameSample[],
  mode: FilmPaletteMode,
): FilmAutoSettings {
  const analysis = analyseFrames(frames, mode);
  const keys = pixelKeyColours(analysis.points, analysis.pointWeights, FILM_MAX_STOPS);
  const families = hueFamilies(analysis);

  const passes = (colours: readonly Readonly<{ lab: readonly [number, number, number] }>[]) => {
    const result = coverageOf(analysis, colours);
    const keysCovered = keys.every((key) =>
      colours.some((colour) => oklabDistance(colour.lab, key.lab) <= AUTO_COVER_DISTANCE),
    );
    return { ok: result.coverage >= AUTO_COVERAGE && keysCovered && familiesCovered(families, colours), result };
  };
  // The quick picks find where to start; each count from there is checked on
  // the stops Extract would really write, since Single frame's layout fit can
  // trade a colour for a patch.
  let start = FILM_MAX_STOPS;
  for (let count = AUTO_MIN_STOPS; count < FILM_MAX_STOPS; count += 1) {
    if (passes(pickStops(analysis, count)).ok) {
      start = count;
      break;
    }
  }
  const extractAt = (stops: number) =>
    extractFromAnalysis(analysis, { areaExponent: 0.6, minWeight: 0.1, mode, stops }, LAYOUT_TUNING).stops;
  let stops = FILM_MAX_STOPS;
  let picked: readonly Readonly<{ lab: readonly [number, number, number] }>[] = [];
  let measured = { coverage: 0, shares: [] as number[] };
  for (let count = start; count <= FILM_MAX_STOPS; count += 1) {
    const colours = extractAt(count);
    const check = passes(colours);
    if (check.ok || count === FILM_MAX_STOPS) {
      stops = count;
      picked = colours;
      measured = check.result;
      break;
    }
  }

  // How much the heaviest colour dominates: a frame that is mostly one colour
  // gets a low exponent so the others keep room; an even frame keeps true area.
  const heaviest = Math.max(...measured.shares);
  const evenness = Math.min(
    1,
    Math.max(0, (AUTO_DOMINANT.high - heaviest) / (AUTO_DOMINANT.high - AUTO_DOMINANT.low)),
  );
  const areaWeight =
    AUTO_AREA_WEIGHT.uneven + (AUTO_AREA_WEIGHT.even - AUTO_AREA_WEIGHT.uneven) * evenness;

  // The weight each key colour's stop would get with no floor at all.
  const keyWeights = keys
    .map((key) => {
      let best = 0;
      picked.forEach((colour, index) => {
        if (oklabDistance(colour.lab, key.lab) < oklabDistance(picked[best]!.lab, key.lab)) best = index;
      });
      return heaviest > 0 ? (measured.shares[best]! / heaviest) ** areaWeight : 1;
    });
  const smallest = keyWeights.length > 0 ? Math.min(...keyWeights) : 1;
  const need = Math.min(1, Math.max(0, 1 - smallest / AUTO_VISIBLE_WEIGHT));
  const minWeight = AUTO_MIN_WEIGHT.none + (AUTO_MIN_WEIGHT.accents - AUTO_MIN_WEIGHT.none) * need;

  return {
    areaWeight: Math.round(areaWeight * 20) / 20,
    coverage: measured.coverage,
    minWeight: Math.round(minWeight * 100) / 100,
    stops,
  };
}
