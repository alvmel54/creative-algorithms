/**
 * Light background: a deep palette gradient lit by one curved rim of light,
 * after Mel's references (a diagonal light sweep, a soft copper pool, film
 * grain). Blueprints: `2026-10-14-film-fractal-glass-light-mode-blueprint`
 * and `2026-10-22-film-fractal-glass-subtle-light-blueprint`.
 *
 * The rim is a wide circle. Its outline passes through the aim point the user
 * drags, and its outward normal there points along the aim's angle, so the
 * light faces where the user says. Inside the circle light falls off softly
 * (Spread); outside it drops off (Edge); an optional thin bright Line sits on
 * the outline.
 *
 * Colour lives inside the light: one gradient in OKLab from a near-black
 * shadow, through the frame's 1 to 3 main colours, to a lighter tint of the
 * last one (never white; only Line goes toward white). Each main colour has a
 * place along the gradient, which the user drags on the light pad; by default
 * the places follow each colour's share of the frame. The curve passes through
 * every colour without corners, and Color blend fades each colour into the
 * next over most of its stretch, so the colours read as one light changing
 * colour rather than as bands.
 *
 * Everything here is plain data for the shader; the shader evaluates it.
 */

import { oklabToHex, srgb01ToOklab } from "./film-color";

export const STYLE_OPTIONS = [
  { label: "Field", value: "glass" },
  { label: "Light", value: "light" },
] as const;

/**
 * Everything set on the light pad: where the edge of light passes (0..1 of
 * the frame, y down), which way it faces, how far it reaches, and where each
 * main colour sits along the gradient.
 */
export type LightAim = Readonly<{
  /** Degrees; 0 points right, 90 down (screen y runs down). */
  angle: number;
  /** How far the light reaches inward, 0..100 (the pad bar's length). */
  spread: number;
  /**
   * Place of each main colour along the gradient, 0 (shadow) to 1 (rim), by
   * slot (the colour's place in wheel order). Empty or missing slots use the
   * default places.
   */
  stops: readonly number[];
  x: number;
  y: number;
}>;

export type LightSettings = Readonly<{
  aim: LightAim;
  /** How long each colour fades into the next, 0..1. */
  blend: number;
  /** How many main colours the gradient carries, 1..3. */
  colors: number;
  /** Rim sharpness, 0..1. */
  edge: number;
  /** Grain strength, 0..1. */
  grain: number;
  /** Line strength, 0..1. */
  line: number;
  /** Which colour leads in wheel order; read from older saves only. */
  order: number;
  /** How far the light spills inward, 0..1. */
  spread: number;
}>;

/** Percent defaults as the sliders show them. */
export const LIGHT_DEFAULTS = {
  aim: { angle: 315, spread: 40, stops: [] as readonly number[], x: 0.6, y: 0.35 },
  blend: 60,
  colors: 2,
  edge: 15,
  grain: 20,
  line: 0,
} as const;

export const LIGHT_COLORS = { default: 2, max: 3, min: 1 } as const;

/** Rim radius, in units of the frame's mean side. */
const RIM_RADIUS = 1.15;
/** Light level at the rim before normalising, so the rim reaches the top of the gradient. */
const RIM_GAIN = 1.26;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function readNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export function readStyle(value: unknown): "glass" | "light" {
  return value === "light" ? "light" : "glass";
}

/**
 * The pad's value. Saves from before the pad carried Spread had it as its own
 * slider, `light.spread`; that value is used when the aim has none.
 */
export function readLightAim(value: unknown, legacySpread?: unknown): LightAim {
  const aim = (value ?? {}) as {
    angle?: unknown;
    spread?: unknown;
    stops?: unknown;
    x?: unknown;
    y?: unknown;
  };
  const angle = readNumber(aim.angle, LIGHT_DEFAULTS.aim.angle);
  const spread = readNumber(aim.spread, readNumber(legacySpread, LIGHT_DEFAULTS.aim.spread));
  const stops = Array.isArray(aim.stops)
    ? aim.stops.map((stop) => (typeof stop === "number" && Number.isFinite(stop) ? clamp(stop, 0, 1) : NaN))
    : [];
  return {
    angle: ((angle % 360) + 360) % 360,
    spread: clamp(spread, 0, 100),
    stops,
    x: clamp(readNumber(aim.x, LIGHT_DEFAULTS.aim.x), 0, 1),
    y: clamp(readNumber(aim.y, LIGHT_DEFAULTS.aim.y), 0, 1),
  };
}

export function readLightSettings(values: Record<string, unknown>): LightSettings {
  const percent = (key: string, fallback: number) =>
    clamp(readNumber(values[key], fallback) / 100, 0, 1);
  const aim = readLightAim(values["light.aim"], values["light.spread"]);
  return {
    aim,
    blend: percent("light.blend", LIGHT_DEFAULTS.blend),
    colors: clamp(
      Math.round(readNumber(values["light.colors"], LIGHT_COLORS.default)),
      LIGHT_COLORS.min,
      LIGHT_COLORS.max,
    ),
    edge: percent("light.edge", LIGHT_DEFAULTS.edge),
    // One Grain for both styles (change 038): Light reads the shared value.
    grain: percent("surface.grain", 0),
    line: percent("light.line", LIGHT_DEFAULTS.line),
    order: clamp(Math.round(readNumber(values["light.order"], 0)), 0, 3),
    spread: aim.spread / 100,
  };
}

type Rgb = readonly [number, number, number];

/** Relative luminance of an sRGB colour in 0..1 (linearised). */
function luminance(color: Rgb): number {
  const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(color[0]) + 0.7152 * lin(color[1]) + 0.0722 * lin(color[2]);
}

type Lab = readonly [number, number, number];

function toLab(color: Rgb): Lab {
  const out = new Float32Array(3);
  srgb01ToOklab(color[0], color[1], color[2], out, 0);
  return [out[0]!, out[1]!, out[2]!];
}

const chroma = (lab: Lab) => Math.hypot(lab[1], lab[2]);

/** The most vivid colour of the palette; ties go to the lighter one. */
export function autoLightKey(colors: readonly Rgb[]): number {
  let best = 0;
  let bestScore = -1;
  colors.forEach((color, index) => {
    const lab = toLab(color);
    const score = chroma(lab) + lab[0] * 1e-3;
    if (score > bestScore) {
      bestScore = score;
      best = index;
    }
  });
  return best;
}

/** Shadow, up to three main colours, and the light tint. */
export const LIGHT_MAX_TONES = 6;

export type LightTones = Readonly<{
  /** Index of the most vivid colour, always in the gradient. */
  key: number;
  /**
   * Places of the points along the gradient, 0 to 1, rising: 0 for the
   * shadow, each main colour's place, 1 for the light tint.
   */
  knots: readonly number[];
  /** OKLab colour of Line, a tinted near white. */
  line: Lab;
  /** Palette indices of the main colours, in gradient order (shadow to rim). */
  main: readonly number[];
  /**
   * The gradient's colours in OKLab: the shadow, the main colours, and the
   * light tint. A Catmull-Rom curve runs through all of them, so each main
   * colour appears as itself and the joins have no corners.
   */
  points: readonly Lab[];
  /** Pad slot of each main colour, in gradient order (index into `aim.stops`). */
  slots: readonly number[];
}>;

/** Too grey or too light to carry a gradient: these only muddy it. */
const MIN_MAIN_CHROMA = 0.03;
const MAX_MAIN_LIGHTNESS = 0.9;
/** Each gradient colour sits at least this much lighter (OKLab L) than the last. */
const MIN_LIGHTNESS_STEP = 0.06;
/** Deepest the shadow starts; the reference fades into near black. */
const SHADOW_LIGHTNESS = 0.13;
/** The light tint: this much lighter than the last colour, never above the cap. */
const TINT_LIFT = 0.16;
const TINT_MAX_LIGHTNESS = 0.85;
const TINT_CHROMA = 0.75;
/** Default places of the main colours share this stretch of the gradient. */
const DEFAULT_SPAN = [0.22, 0.86] as const;
/** A dragged colour stays this far from the ends. */
const STOP_MARGIN = 0.04;

/**
 * Default places: each main colour gets a stretch of the gradient in
 * proportion to its share of the frame and sits in the middle of it.
 */
export function defaultLightStops(weights: readonly number[]): number[] {
  const total = weights.reduce((sum, weight) => sum + weight, 0) || 1;
  let before = 0;
  return weights.map((weight) => {
    const middle = (before + weight / 2) / total;
    before += weight;
    return DEFAULT_SPAN[0] + (DEFAULT_SPAN[1] - DEFAULT_SPAN[0]) * middle;
  });
}

/**
 * The light's gradient: the darkest stop as near-black shadow, then the main
 * colours of the frame, then a lighter tint of the last one. Main colours are
 * the most vivid plus the heaviest others by area that are darker than it,
 * with greys and near-whites left out, in colour-wheel order unless the pad
 * has moved them past each other.
 */
export function lightTones(
  colors: readonly Rgb[],
  weights: readonly number[],
  count: number = LIGHT_COLORS.default,
  order: number = 0,
  stops: readonly number[] = [],
): LightTones {
  if (colors.length === 0) {
    const gray: Lab[] = [[0.1, 0, 0], [0.5, 0, 0], [0.8, 0, 0]];
    return { key: 0, knots: [0, 0.5, 1], line: [0.97, 0, 0], main: [], points: gray, slots: [] };
  }
  const labs = colors.map(toLab);
  const key = autoLightKey(colors);
  let darkest = 0;
  labs.forEach((lab, index) => {
    if (lab[0] < labs[darkest]![0]) darkest = index;
  });
  const others = labs
    .map((lab, index) => ({ index, lab, weight: weights[index] ?? 1 }))
    .filter(
      ({ index, lab }) =>
        index !== key &&
        index !== darkest &&
        chroma(lab) >= MIN_MAIN_CHROMA &&
        lab[0] <= MAX_MAIN_LIGHTNESS &&
        // Only colours darker than the most vivid: the gradient then climbs
        // in one direction and never swings back to another hue near the top.
        lab[0] < labs[key]![0] - 0.02,
    )
    .sort((a, b) => b.weight - a.weight)
    .slice(0, Math.max(0, Math.round(clamp(count, LIGHT_COLORS.min, LIGHT_COLORS.max)) - 1))
    .map(({ index }) => index);
  const wheel = chromaticOrder([key, ...others], labs, order);
  const defaults = defaultLightStops(wheel.map((index) => weights[index] ?? 1));
  const placed = wheel.map((index, slot) => {
    const moved = stops[slot];
    const at =
      typeof moved === "number" && Number.isFinite(moved)
        ? clamp(moved, STOP_MARGIN, 1 - STOP_MARGIN)
        : defaults[slot]!;
    return { at, index, slot };
  });
  // Dragging a colour past another swaps them: the gradient follows the places.
  placed.sort((a, b) => a.at - b.at || a.slot - b.slot);
  const main = placed.map(({ index }) => index);
  const first = labs[main[0]!]!;
  const dark = labs[darkest]!;
  const shadowL = Math.min(dark[0], SHADOW_LIGHTNESS);
  // Wheel order can put a darker colour after a lighter one (a deep violet
  // after a blue), which would show as a dark band. Each colour keeps its
  // hue and chroma but is lifted, if needed, just above the one before, so the
  // light still climbs in one direction.
  let floor = shadowL;
  const climbing = main.map((index) => {
    const lab = labs[index]!;
    const lightness = Math.max(lab[0], floor + MIN_LIGHTNESS_STEP);
    floor = lightness;
    return [Math.min(lightness, TINT_MAX_LIGHTNESS - 0.04), lab[1], lab[2]] as Lab;
  });
  const end = climbing[climbing.length - 1]!;
  return {
    key,
    knots: [0, ...placed.map(({ at }) => at), 1],
    line: [0.97, end[1] * 0.1, end[2] * 0.1],
    main,
    points: [
      // The shadow leans a little toward the first main colour, so the
      // gradient starts in its family instead of neutral black.
      [shadowL, dark[1] * 0.5 + first[1] * 0.15, dark[2] * 0.5 + first[2] * 0.15],
      ...climbing,
      // The top of the light is the last colour, lighter and a little softer:
      // a glow in its own colour, not white.
      [Math.min(end[0] + TINT_LIFT, TINT_MAX_LIGHTNESS), end[1] * TINT_CHROMA, end[2] * TINT_CHROMA],
    ],
    slots: placed.map(({ slot }) => slot),
  };
}

/**
 * Orders colours around the colour wheel, so each one hands over to its
 * neighbouring hue (blue, violet, magenta, pink) instead of jumping across.
 * Turn 0 cuts the wheel at its widest empty gap, the shortest way through all
 * the hues; each further turn moves the cut one colour along, so a different
 * colour leads while the rest stay in wheel order. The lighter end of the run
 * goes next to the rim.
 */
export function chromaticOrder(indices: readonly number[], labs: readonly Lab[], turn = 0): number[] {
  if (indices.length <= 1) return [...indices];
  const hue = (index: number) => {
    const lab = labs[index]!;
    const angle = Math.atan2(lab[2], lab[1]);
    return angle < 0 ? angle + 2 * Math.PI : angle;
  };
  const around = [...indices].sort((a, b) => hue(a) - hue(b));
  // Cut the circle after the widest gap between neighbouring hues.
  let cut = 0;
  let widest = -1;
  around.forEach((index, i) => {
    const next = around[(i + 1) % around.length]!;
    const gap = (hue(next) - hue(index) + 2 * Math.PI) % (2 * Math.PI) || 2 * Math.PI;
    if (gap > widest) {
      widest = gap;
      cut = i + 1;
    }
  });
  const start = (cut + Math.max(0, Math.round(turn))) % around.length;
  const order = [...around.slice(start), ...around.slice(0, start)];
  const lighterFirst = labs[order[0]!]![0] > labs[order[order.length - 1]!]![0];
  return lighterFirst ? order.reverse() : order;
}

/**
 * The colour at t along the gradient, in OKLab: Catmull-Rom through the
 * points, with each segment stretched between its two knots.
 */
export function toneAt(tones: LightTones, t: number): Lab {
  const points = tones.points;
  const knots = tones.knots;
  const last = points.length - 1;
  const at = clamp(t, 0, 1);
  let i = 0;
  for (let k = 1; k < last; k += 1) if (at >= knots[k]!) i = k;
  const f = clamp((at - knots[i]!) / Math.max(knots[i + 1]! - knots[i]!, 1e-4), 0, 1);
  const p0 = points[Math.max(i - 1, 0)]!;
  const p1 = points[i]!;
  const p2 = points[i + 1]!;
  const p3 = points[Math.min(i + 2, last)]!;
  return [0, 1, 2].map(
    (c) =>
      0.5 *
      (2 * p1[c]! +
        (-p0[c]! + p2[c]!) * f +
        (2 * p0[c]! - 5 * p1[c]! + 4 * p2[c]! - p3[c]!) * f * f +
        (-p0[c]! + 3 * p1[c]! - 3 * p2[c]! + p3[c]!) * f * f * f),
  ) as unknown as Lab;
}

/** Width of the Color blend window along the gradient at full blend. */
export const BLEND_REACH = 0.36;
const BLEND_TAPS = [-2, -1, 0, 1, 2] as const;
const BLEND_WEIGHTS = [1, 4, 6, 4, 1] as const;

/**
 * The colour at t with Color blend: a binomial average of the gradient around
 * t, so each colour fades into its neighbours over most of its stretch. The
 * shader takes the same five taps.
 */
export function blendedToneAt(tones: LightTones, t: number, blend: number): Lab {
  if (blend <= 0) return toneAt(tones, t);
  // Fades out toward both ends, so the shadow stays deep and the top clean.
  const ends = clamp(t / 0.3, 0, 1) * clamp((1 - t) / 0.15, 0, 1);
  const step = ((blend * BLEND_REACH) / 2) * ends;
  const sum = [0, 0, 0];
  BLEND_TAPS.forEach((tap, i) => {
    const lab = toneAt(tones, t + tap * step);
    for (let c = 0; c < 3; c += 1) sum[c]! += lab[c]! * BLEND_WEIGHTS[i]!;
  });
  return sum.map((v) => v / 16) as unknown as Lab;
}

/** A gradient colour as sRGB hex, for the pad's bar and dots. */
export function toneHex(lab: Lab): string {
  return oklabToHex(lab);
}

export type LightGeometry = Readonly<{
  /** Circle centre, in aspect space (x scaled by width / height). */
  center: Readonly<{ x: number; y: number }>;
  coreWidth: number;
  edgeWidth: number;
  grain: number;
  line: number;
  /** Outward normal at the aim point. */
  normal: Readonly<{ x: number; y: number }>;
  /** The point the rim passes through, in aspect space. */
  point: Readonly<{ x: number; y: number }>;
  radius: number;
  spreadWidth: number;
}>;

/**
 * Shader geometry for a frame of the given aspect (width / height). Sizes are
 * in units of the frame's mean side, so a story and a wallpaper show the same
 * light in proportion.
 */
export function lightGeometry(settings: LightSettings, aspect: number): LightGeometry {
  const unit = Math.sqrt(aspect);
  const radians = (settings.aim.angle * Math.PI) / 180;
  const normal = { x: Math.cos(radians), y: Math.sin(radians) };
  const point = { x: settings.aim.x * aspect, y: settings.aim.y };
  const radius = RIM_RADIUS * unit;
  const edgeWidth = (0.12 + (0.006 - 0.12) * settings.edge) * unit;
  return {
    center: { x: point.x - normal.x * radius, y: point.y - normal.y * radius },
    coreWidth: Math.max(edgeWidth * 0.25, 0.004 * unit),
    edgeWidth,
    grain: settings.grain * 0.12,
    line: settings.line * 0.6,
    normal,
    point,
    radius,
    spreadWidth: (0.04 + 0.36 * settings.spread) * unit,
  };
}

export type LightLevel = Readonly<{
  /** How much of the light shows past the rim: 1 inside, fading to 0 outside. */
  fade: number;
  /** How much Line whitens the point, 0..1. */
  line: number;
  /** Place along the gradient before grain: 1 on the rim, falling inward. */
  value: number;
}>;

/**
 * The light at one point. The shader computes the same expressions; this copy
 * exists so tests can check the shape of the light without a GPU.
 */
export function lightLevel(geometry: LightGeometry, u: number, v: number, aspect: number): LightLevel {
  const { core, facing, inside, outside } = rimAt(geometry, u, v, aspect);
  return {
    fade: outside,
    line: clamp(geometry.line * core, 0, 1),
    value: (1 - Math.exp(-RIM_GAIN * inside * facing)) / (1 - Math.exp(-RIM_GAIN)),
  };
}

/** How bright the light is at one point, 0..1: its place along the gradient, faded past the rim. */
export function lightValue(geometry: LightGeometry, u: number, v: number, aspect: number): number {
  const level = lightLevel(geometry, u, v, aspect);
  return level.value * level.fade;
}

function rimAt(geometry: LightGeometry, u: number, v: number, aspect: number) {
  const px = u * aspect;
  const dx = px - geometry.center.x;
  const dy = v - geometry.center.y;
  const d = Math.hypot(dx, dy) - geometry.radius;
  // The light faces its angle: full on that side of the circle, gone opposite.
  const length = Math.hypot(dx, dy) || 1;
  const facing = smoothstep(-0.2, 0.8, (dx * geometry.normal.x + dy * geometry.normal.y) / length);
  // Inside, light decays exponentially from the edge: smooth all the way in,
  // with no bright plateau. Past the rim it keeps its colour and fades out by
  // Edge.
  return {
    core: Math.exp(-((d / geometry.coreWidth) ** 2)) * facing,
    facing,
    inside: d < 0 ? Math.exp(d / geometry.spreadWidth) : 1,
    outside: d < 0 ? 1 : Math.exp(-((d / geometry.edgeWidth) ** 2)),
  };
}

/**
 * Where the light starts after Extract: at the frame's lightest colour, which
 * is where the light was in the scene, facing away from the frame centre. The
 * colours' places reset, since the colours are new.
 */
export function lightFromLightest(
  stops: readonly Readonly<{ hex: string; x: number; y: number }>[],
  spread: number = LIGHT_DEFAULTS.aim.spread,
): LightAim | null {
  let best: Readonly<{ hex: string; x: number; y: number }> | null = null;
  let bestLum = -1;
  for (const stop of stops) {
    const value = parseInt(stop.hex.slice(1), 16);
    if (!Number.isFinite(value)) continue;
    const rgb: Rgb = [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
    const lum = luminance(rgb);
    if (lum > bestLum) {
      bestLum = lum;
      best = stop;
    }
  }
  if (!best) return null;
  const dx = best.x - 0.5;
  const dy = best.y - 0.5;
  const angle =
    Math.hypot(dx, dy) < 0.05
      ? LIGHT_DEFAULTS.aim.angle
      : ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
  return { angle: Math.round(angle), spread, stops: [], x: round3(best.x), y: round3(best.y) };
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/** A new light for New light: position and angle; reach and colours stay. */
export function lightVariation(random: () => number, current?: unknown): Record<string, unknown> {
  const aim = readLightAim(current);
  return {
    "light.aim": {
      ...aim,
      angle: Math.round(random() * 360),
      x: round3(0.2 + random() * 0.6),
      y: round3(0.2 + random() * 0.6),
    },
  };
}
