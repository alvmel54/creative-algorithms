/**
 * Single-frame layout fitting.
 *
 * In Single frame mode the field should look like the frame: each part of the
 * canvas shows the colour that part of the frame has. One stop per colour at
 * its centroid cannot do that (a colour on both sides of the frame averages to
 * the middle), so stops here are colour patches: a colour in a place.
 *
 * 1. Vivid palette colours that patches would average away are protected
 *    accents: each keeps a stop at the centroid of the pixels of that colour.
 * 2. The remaining stops are patches from k-means over colour and position
 *    together, so a colour that sits in two places can take two stops.
 * 3. Positions are refined against the frame with the shader's own field
 *    formula, minimising the mean OKLab difference on a coarse grid.
 */

import {
  oklabDistance,
  oklabToSrgb01,
  srgb01ToOklab,
} from "./film-color";

type Lab = readonly [number, number, number];

export type LayoutFrame = Readonly<{
  height: number;
  /** OKLab triples, row-major. */
  lab: Float32Array;
  /** Fraction of each sample that is opaque; below half it is ignored. */
  opacity?: Float32Array;
  width: number;
}>;

/** Whether a sample carries colour: transparent samples are skipped. */
function present(frame: LayoutFrame, i: number): boolean {
  return !frame.opacity || frame.opacity[i]! >= 0.5;
}

export type LayoutPaletteColour = Readonly<{
  /** A key colour (distinct hue family) is always eligible as an accent. */
  key?: boolean;
  lab: Lab;
  share: number;
}>;

export type LayoutStop = Readonly<{
  lab: Lab;
  share: number;
  weight: number;
  x: number;
  y: number;
}>;

export type LayoutTuning = Readonly<{
  accents: boolean;
  fitWeights: boolean;
  snap: boolean;
  spatial: number;
}>;

export const LAYOUT_TUNING: LayoutTuning = {
  accents: true,
  fitWeights: false,
  snap: true,
  spatial: 0.3,
};

/** A palette colour this saturated is an accent candidate... */
const ACCENT_CHROMA = 0.1;
/** ...when no trial patch comes within this OKLab distance of it. */
const ACCENT_GAP = 0.06;
/** Grid the fit is scored on; about the frame's own sample resolution / 2.5. */
const GRID_W = 64;
const GRID_H = 36;
const FIT_START_STEP = 0.08;
const FIT_MIN_STEP = 0.005;
const FIT_MAX_ROUNDS = 40;
const KMEANS_ITERATIONS = 25;
const KMEANS_RESTARTS = 5;
/** A colour may take at most this many stops in Single frame. */
const MAX_REPEATS = 2;
/** A patch takes its majority palette colour only within this distance. */
const SNAP_DISTANCE = 0.06;
const SEED = 0x1a70;

function chroma(lab: Lab): number {
  return Math.hypot(lab[1], lab[2]);
}

/** Chroma relative to lightness, so a dark navy still reads as colourful. */
function relativeChroma(lab: Lab): number {
  return chroma(lab) / (lab[0] + 0.15);
}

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

/**
 * k-means++ over 5-D points [L, a, b, s·x, s·y], restarted from several fixed
 * seeds; the clustering with the lowest inertia wins. One start can settle in
 * a local minimum such as two separate patches of one colour merged into one.
 */
function jointKmeans(features: Float32Array, k: number): Int32Array {
  let best: Int32Array = new Int32Array(features.length / 5);
  let bestInertia = Infinity;
  for (let restart = 0; restart < KMEANS_RESTARTS; restart += 1) {
    const { assignment, inertia } = jointKmeansOnce(features, k, SEED + restart * 7919);
    if (inertia < bestInertia) {
      bestInertia = inertia;
      best = assignment;
    }
  }
  return best;
}

function jointKmeansOnce(
  features: Float32Array,
  k: number,
  seed: number,
): Readonly<{ assignment: Int32Array; inertia: number }> {
  const dims = 5;
  const n = features.length / dims;
  const assignment = new Int32Array(n);
  if (k <= 0 || n === 0) return { assignment, inertia: 0 };
  const random = mulberry32(seed);
  const centers = new Float64Array(k * dims);
  const distance = new Float64Array(n).fill(Infinity);
  const dist = (i: number, c: number) => {
    let d = 0;
    for (let j = 0; j < dims; j += 1) {
      const delta = features[i * dims + j]! - centers[c * dims + j]!;
      d += delta * delta;
    }
    return d;
  };

  let first = Math.floor(random() * n);
  for (let j = 0; j < dims; j += 1) centers[j] = features[first * dims + j]!;
  let count = 1;
  for (; count < k; count += 1) {
    let sum = 0;
    for (let i = 0; i < n; i += 1) {
      distance[i] = Math.min(distance[i]!, dist(i, count - 1));
      sum += distance[i]!;
    }
    if (sum <= 1e-12) break;
    let target = random() * sum;
    first = 0;
    for (; first < n - 1; first += 1) {
      target -= distance[first]!;
      if (target <= 0) break;
    }
    for (let j = 0; j < dims; j += 1) centers[count * dims + j] = features[first * dims + j]!;
  }

  const sums = new Float64Array(count * (dims + 1));
  for (let iteration = 0; iteration < KMEANS_ITERATIONS; iteration += 1) {
    let changed = 0;
    sums.fill(0);
    for (let i = 0; i < n; i += 1) {
      let best = 0;
      let bestDistance = Infinity;
      for (let c = 0; c < count; c += 1) {
        const d = dist(i, c);
        if (d < bestDistance) {
          bestDistance = d;
          best = c;
        }
      }
      if (assignment[i] !== best) changed += 1;
      assignment[i] = best;
      for (let j = 0; j < dims; j += 1) sums[best * (dims + 1) + j] += features[i * dims + j]!;
      sums[best * (dims + 1) + dims] += 1;
    }
    for (let c = 0; c < count; c += 1) {
      const w = sums[c * (dims + 1) + dims]!;
      if (w <= 0) continue;
      for (let j = 0; j < dims; j += 1) centers[c * dims + j] = sums[c * (dims + 1) + j]! / w;
    }
    if (iteration > 0 && changed <= n * 0.001) break;
  }
  let inertia = 0;
  for (let i = 0; i < n; i += 1) inertia += dist(i, assignment[i]!);
  return { assignment, inertia };
}

/**
 * A patch is named by the palette colour most of its pixels are, so stops are
 * colours really in the frame and the palette's darkest and lightest survive
 * instead of averaging toward the middle. When that colour is far from what
 * the patch actually averages to, the patch is a mix (a gradient, a busy
 * area) and keeps its mean: a wrong colour there would cost more than a mix.
 */
function snapColour(mean: Lab, majority: Lab, snap: boolean): Lab {
  return snap && oklabDistance(mean, majority) <= SNAP_DISTANCE ? majority : mean;
}

/** Patch colours from colour+position k-means over every pixel. */
function patchColours(frame: LayoutFrame, count: number, spatial: number): Lab[] {
  const indices: number[] = [];
  for (let i = 0; i < frame.width * frame.height; i += 1) if (present(frame, i)) indices.push(i);
  const n = indices.length;
  const features = new Float32Array(n * 5);
  indices.forEach((i, row) => {
    features[row * 5] = frame.lab[i * 3]!;
    features[row * 5 + 1] = frame.lab[i * 3 + 1]!;
    features[row * 5 + 2] = frame.lab[i * 3 + 2]!;
    features[row * 5 + 3] = (((i % frame.width) + 0.5) / frame.width) * spatial;
    features[row * 5 + 4] = ((Math.floor(i / frame.width) + 0.5) / frame.height) * spatial;
  });
  const assignment = jointKmeans(features, Math.min(count, n));
  const sums = Array.from({ length: count }, () => [0, 0, 0, 0]);
  for (let row = 0; row < n; row += 1) {
    const i = indices[row]!;
    const sum = sums[assignment[row]!]!;
    sum[0] += frame.lab[i * 3]!;
    sum[1] += frame.lab[i * 3 + 1]!;
    sum[2] += frame.lab[i * 3 + 2]!;
    sum[3] += 1;
  }
  return sums
    .filter((sum) => sum[3]! > 0)
    .map((sum) => [sum[0]! / sum[3]!, sum[1]! / sum[3]!, sum[2]! / sum[3]!] as const);
}

/** The frame averaged onto the scoring grid, in OKLab. */
function targetGrid(frame: LayoutFrame): Float32Array {
  const grid = new Float32Array(GRID_W * GRID_H * 3);
  const counts = new Float32Array(GRID_W * GRID_H);
  for (let y = 0; y < frame.height; y += 1) {
    const gy = Math.min(GRID_H - 1, Math.floor(((y + 0.5) / frame.height) * GRID_H));
    for (let x = 0; x < frame.width; x += 1) {
      const gx = Math.min(GRID_W - 1, Math.floor(((x + 0.5) / frame.width) * GRID_W));
      if (!present(frame, y * frame.width + x)) continue;
      const cell = gy * GRID_W + gx;
      const o = (y * frame.width + x) * 3;
      grid[cell * 3] += frame.lab[o]!;
      grid[cell * 3 + 1] += frame.lab[o + 1]!;
      grid[cell * 3 + 2] += frame.lab[o + 2]!;
      counts[cell] += 1;
    }
  }
  for (let cell = 0; cell < GRID_W * GRID_H; cell += 1) {
    // A cell with no opaque sample has nothing to match: mark it unscored.
    if (counts[cell] === 0) {
      grid[cell * 3] = Number.NaN;
      continue;
    }
    const n = counts[cell]!;
    grid[cell * 3] /= n;
    grid[cell * 3 + 1] /= n;
    grid[cell * 3 + 2] /= n;
  }
  return grid;
}

/**
 * Mean OKLab distance between the frame and the field the shader would draw
 * from these stops (flat field, no glass). Same blend as `field()` in
 * glass-shader.ts: sRGB-encoded colours, weight² / (d² + 2e-4)².
 */
export function layoutError(
  frame: LayoutFrame,
  stops: readonly Readonly<{ lab: Lab; weight: number; x: number; y: number }>[],
  target: Float32Array = targetGrid(frame),
): number {
  const colours = stops.map((stop) => oklabToSrgb01(stop.lab));
  const out = new Float32Array(3);
  let total = 0;
  let scored = 0;
  for (let gy = 0; gy < GRID_H; gy += 1) {
    const v = (gy + 0.5) / GRID_H;
    for (let gx = 0; gx < GRID_W; gx += 1) {
      const u = (gx + 0.5) / GRID_W;
      if (Number.isNaN(target[(gy * GRID_W + gx) * 3]!)) continue;
      let r = 0;
      let g = 0;
      let b = 0;
      let wsum = 0;
      for (let i = 0; i < stops.length; i += 1) {
        const dx = u - stops[i]!.x;
        const dy = v - stops[i]!.y;
        const d2 = dx * dx + dy * dy + 2e-4;
        const k = stops[i]!.weight;
        const w = (k * k) / (d2 * d2);
        r += colours[i]![0] * w;
        g += colours[i]![1] * w;
        b += colours[i]![2] * w;
        wsum += w;
      }
      srgb01ToOklab(r / wsum, g / wsum, b / wsum, out, 0);
      const cell = (gy * GRID_W + gx) * 3;
      total += oklabDistance(out, target.subarray(cell, cell + 3));
      scored += 1;
    }
  }
  return scored > 0 ? total / scored : 0;
}

export function fitLayoutStops(
  frame: LayoutFrame,
  palette: readonly LayoutPaletteColour[],
  stopCount: number,
  weightOf: (shares: readonly number[]) => number[],
  keepTonalEnds: boolean,
  tuning: LayoutTuning = LAYOUT_TUNING,
): Readonly<{ error: number; stops: LayoutStop[] }> {
  const size = frame.width * frame.height;
  let n = 0;
  for (let i = 0; i < size; i += 1) if (present(frame, i)) n += 1;

  // 1. Accents: vivid palette colours the patch layout would lose keep a stop
  //    of their own. A trial layout with every stop as a patch shows which
  //    vivid colours no patch comes close to (a neon spark is a few pixels in
  //    a large patch, so its patch averages it away).
  const accentBudget = tuning.accents ? Math.max(0, Math.floor(stopCount / 3)) : 0;
  const trialColours = accentBudget > 0 ? patchColours(frame, stopCount, tuning.spatial) : [];
  const accents = palette
    .map((colour, index) => ({
      colour,
      gap: Math.min(...trialColours.map((lab) => oklabDistance(lab, colour.lab))),
      index,
    }))
    .filter(
      ({ colour, gap }) =>
        (colour.key || chroma(colour.lab) >= ACCENT_CHROMA) && gap >= ACCENT_GAP,
    )
    .sort(
      (a, b) =>
        b.gap * relativeChroma(b.colour.lab) - a.gap * relativeChroma(a.colour.lab),
    )
    .slice(0, accentBudget);
  const accentOf = new Map(accents.map(({ index }, slot) => [index, slot]));

  // Each pixel's nearest palette colour decides whether it belongs to an accent.
  const accentSum = accents.map(() => ({ n: 0, x: 0, y: 0 }));
  const rest: number[] = [];
  const nearestColour = new Int32Array(size).fill(-1);
  for (let i = 0; i < size; i += 1) {
    if (!present(frame, i)) continue;
    const lab = frame.lab.subarray(i * 3, i * 3 + 3);
    let best = 0;
    let bestDistance = Infinity;
    palette.forEach((colour, index) => {
      const d = oklabDistance(lab, colour.lab);
      if (d < bestDistance) {
        bestDistance = d;
        best = index;
      }
    });
    nearestColour[i] = best;
    const slot = accentOf.get(best);
    if (slot === undefined) {
      rest.push(i);
      continue;
    }
    const sum = accentSum[slot]!;
    sum.n += 1;
    sum.x += ((i % frame.width) + 0.5) / frame.width;
    sum.y += (Math.floor(i / frame.width) + 0.5) / frame.height;
  }

  // 2. Patches: k-means over colour and position for everything else.
  const patchCount = Math.max(1, stopCount - accents.length);
  const features = new Float32Array(rest.length * 5);
  rest.forEach((i, row) => {
    features[row * 5] = frame.lab[i * 3]!;
    features[row * 5 + 1] = frame.lab[i * 3 + 1]!;
    features[row * 5 + 2] = frame.lab[i * 3 + 2]!;
    features[row * 5 + 3] = (((i % frame.width) + 0.5) / frame.width) * tuning.spatial;
    features[row * 5 + 4] = ((Math.floor(i / frame.width) + 0.5) / frame.height) * tuning.spatial;
  });
  const assignment = jointKmeans(features, Math.min(patchCount, rest.length));
  const patchSum = Array.from({ length: patchCount }, () => ({
    a: 0,
    b: 0,
    L: 0,
    n: 0,
    votes: new Map<number, number>(),
    x: 0,
    y: 0,
  }));
  rest.forEach((i, row) => {
    const sum = patchSum[assignment[row]!]!;
    sum.votes.set(nearestColour[i]!, (sum.votes.get(nearestColour[i]!) ?? 0) + 1);
    sum.L += frame.lab[i * 3]!;
    sum.a += frame.lab[i * 3 + 1]!;
    sum.b += frame.lab[i * 3 + 2]!;
    sum.x += ((i % frame.width) + 0.5) / frame.width;
    sum.y += (Math.floor(i / frame.width) + 0.5) / frame.height;
    sum.n += 1;
  });

  const draft: { lab: Lab; share: number; x: number; y: number }[] = [
    ...accents.flatMap(({ colour }, slot) => {
      const sum = accentSum[slot]!;
      return sum.n === 0
        ? []
        : [{ lab: colour.lab, share: sum.n / n, x: sum.x / sum.n, y: sum.y / sum.n }];
    }),
    ...patchSum
      .filter((sum) => sum.n > 0)
      .map((sum) => ({
        lab: snapColour(
          [sum.L / sum.n, sum.a / sum.n, sum.b / sum.n],
          palette[[...sum.votes.entries()].reduce((a, b) => (b[1] > a[1] ? b : a))[0]]!.lab,
          tuning.snap,
        ),
        share: sum.n / n,
        x: sum.x / sum.n,
        y: sum.y / sum.n,
      })),
  ];
  // Cap repeats: a colour may take two places (both sides of the frame), not
  // four. Surplus stops go to palette colours that have no stop yet, key
  // colours first, each placed at the centroid of its pixels.
  for (;;) {
    const uses = new Map<Lab, number>();
    for (const stop of draft) uses.set(stop.lab, (uses.get(stop.lab) ?? 0) + 1);
    const crowded = [...uses.entries()].find(([, count]) => count > MAX_REPEATS);
    if (!crowded) break;
    const missing = palette
      .map((colour, index) => ({ colour, index }))
      .filter(({ colour }) => !draft.some((stop) => stop.lab === colour.lab))
      .sort(
        (a, b) =>
          Number(Boolean(b.colour.key)) - Number(Boolean(a.colour.key)) ||
          relativeChroma(b.colour.lab) * b.colour.share ** 0.3 -
            relativeChroma(a.colour.lab) * a.colour.share ** 0.3,
      )[0];
    if (!missing) break;
    const twins = draft.filter((stop) => stop.lab === crowded[0]);
    const smallest = twins.reduce((a, b) => (b.share < a.share ? b : a));
    const keep = twins.filter((stop) => stop !== smallest).reduce((a, b) => (b.share > a.share ? b : a));
    keep.share += smallest.share;
    let n2 = 0;
    let sx = 0;
    let sy = 0;
    for (let i = 0; i < size; i += 1) {
      if (nearestColour[i] !== missing.index) continue;
      n2 += 1;
      sx += ((i % frame.width) + 0.5) / frame.width;
      sy += (Math.floor(i / frame.width) + 0.5) / frame.height;
    }
    draft.splice(draft.indexOf(smallest), 1, {
      lab: missing.colour.lab,
      share: n2 / n,
      x: n2 > 0 ? sx / n2 : 0.5,
      y: n2 > 0 ? sy / n2 : 0.5,
    });
    keep.share -= n2 / n;
    if (keep.share < 0) keep.share = 0;
  }

  if (keepTonalEnds) {
    // Wide tonal range: the tonal ends must survive (blueprint rule). A patch
    // on a ramp averages toward mid-tones, so when the darkest or lightest
    // patch is such a mix it takes the palette's end colour. A patch already
    // named by a real palette colour keeps it: Knightmare's warm near-black
    // must not be swapped for a 2% speck of pure black.
    const byLightness = [...palette].sort((a, b) => a.lab[0] - b.lab[0]);
    const ends = [
      { colour: byLightness[0]!, pick: (a: number, b: number) => a < b },
      { colour: byLightness[byLightness.length - 1]!, pick: (a: number, b: number) => a > b },
    ];
    const patches = draft.slice(accents.length);
    for (const { colour, pick } of ends) {
      if (draft.some((stop) => stop.lab === colour.lab) || patches.length === 0) continue;
      const target = patches.reduce((a, b) => (pick(b.lab[0], a.lab[0]) ? b : a));
      if (palette.some((entry) => entry.lab === target.lab)) continue;
      target.lab = colour.lab;
    }
  }
  const weights = weightOf(draft.map((stop) => stop.share));
  let stops = draft.map((stop, index) => ({ ...stop, weight: weights[index]! }));

  // 3. Refine positions (and optionally weights) against the frame.
  const target = targetGrid(frame);
  let error = layoutError(frame, stops, target);
  let step = FIT_START_STEP;
  const floor = Math.min(...weights);
  for (let round = 0; round < FIT_MAX_ROUNDS && step >= FIT_MIN_STEP; round += 1) {
    let improved = false;
    for (let i = 0; i < stops.length; i += 1) {
      const base = stops[i]!;
      const trials = [
        { ...base, x: Math.min(1, base.x + step) },
        { ...base, x: Math.max(0, base.x - step) },
        { ...base, y: Math.min(1, base.y + step) },
        { ...base, y: Math.max(0, base.y - step) },
        ...(tuning.fitWeights
          ? [
              { ...base, weight: base.weight * (1 + step * 3) },
              { ...base, weight: Math.max(floor, base.weight / (1 + step * 3)) },
            ]
          : []),
      ];
      for (const trial of trials) {
        const next = stops.map((stop, index) => (index === i ? trial : stop));
        const nextError = layoutError(frame, next, target);
        if (nextError < error - 1e-6) {
          stops = next;
          error = nextError;
          improved = true;
          break;
        }
      }
    }
    if (!improved) step /= 2;
  }
  return { error, stops };
}
