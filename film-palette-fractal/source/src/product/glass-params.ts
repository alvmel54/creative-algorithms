import { readIconSettings, type IconSettings } from "./icon-mask";
import {
  autoLightKey,
  lightTones,
  readLightSettings,
  readStyle,
  type LightSettings,
  type LightTones,
} from "./light-field";
import {
  GLASS_MAX_STOPS,
  GLASS_SHAPE_IDS,
  GLASS_SHAPE_INDEX,
  type GlassShapeId,
} from "./glass-shader";

export type GlassStopPosition = Readonly<{ x: number; y: number }>;

export type GlassParams = Readonly<{
  amount: number;
  /** Depth: darks toward black, light gathered into a core, 0..1. 0 is off. */
  depth: number;
  /** Rib edge: 0 the dark seam, 1 a fine bright line, in between a mix. */
  ribEdge: number;
  /** The series icon behind the glass; drawn only when the renderer has its mask. */
  icon: IconSettings;
  /** Colour of the icon in Light mode: the most vivid palette colour, lifted. */
  iconLight: readonly [number, number, number];
  /** How dark the joint between ribs is: 1 is the original shade, 0 none, 2 double. */
  seam: number;
  /** How far the scene behind the glass is out of focus, 0..1. */
  softness: number;
  /** Film grain over the Glass style, as shader strength. 0 is off. */
  surfaceGrain: number;
  colors: readonly (readonly [number, number, number])[];
  glare: number;
  glareBlend: number;
  glassEnabled: boolean;
  iridescence: number;
  positions: readonly GlassStopPosition[];
  shape: number;
  shapeAngle: number;
  shapeFlow: number;
  shapeOrigin: GlassStopPosition;
  sharpness: number;
  slats: number;
  /** One per stop. 1 everywhere is the unweighted field. */
  weights: readonly number[];
  /** Background style: the glass field, or the light gradient. */
  style: "glass" | "light";
  light: LightSettings;
  /** The light style's colours: shadow, main colours, light tint, and their places. */
  tones: LightTones;
}>;

export const GLASS_BLEND_OPTIONS = [
  { label: "Overlay", value: "overlay" },
  { label: "Screen", value: "screen" },
  { label: "Soft Light", value: "soft-light" },
  { label: "Add", value: "add" },
] as const;

const BLEND_INDEX: Record<string, number> = {
  add: 3,
  overlay: 0,
  screen: 1,
  "soft-light": 2,
};

/** Where Radial and Concentric start: the frame's top-right corner, uv y down. */
export const GLASS_SHAPE_ORIGIN: GlassStopPosition = Object.freeze({ x: 1, y: 0 });

export const GLASS_SHAPE_OPTIONS = [
  { label: "Vertical", value: "vertical" },
  { label: "Diagonal", value: "diagonal" },
  { label: "Radial", value: "radial" },
  { label: "Concentric", value: "concentric" },
  { label: "Wavy", value: "wavy" },
] as const;

export const GLASS_DEFAULT_STOPS: readonly string[] = [
  "#05040F",
  "#3B2A8C",
  "#C9B4FF",
  "#A8D8F0",
];

export const GLASS_DEFAULT_POSITIONS: readonly GlassStopPosition[] = [
  { x: 0.5, y: 1.0 },
  { x: 0.04, y: 0.6 },
  { x: 0.5, y: 0.04 },
  { x: 0.96, y: 0.36 },
];

/**
 * Where stops five to ten land when the stored positions are shorter than the
 * stop list, for example right after Add stop. Spread out so a new stop never
 * stacks on top of an existing one.
 */
const GLASS_EXTRA_POSITIONS: readonly GlassStopPosition[] = [
  { x: 0.25, y: 0.25 },
  { x: 0.75, y: 0.75 },
  { x: 0.75, y: 0.2 },
  { x: 0.2, y: 0.8 },
  { x: 0.5, y: 0.5 },
  { x: 0.85, y: 0.6 },
];

/** Weights are relative, so this range only guards against zero and junk. */
const MIN_STOP_WEIGHT = 0.001;
const MAX_STOP_WEIGHT = 1000;

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

function parseHex(hex: unknown): readonly [number, number, number] {
  if (typeof hex !== "string") return [0, 0, 0];
  const raw = hex.trim().replace("#", "");
  const full =
    raw.length === 3
      ? raw
          .split("")
          .map((c) => `${c}${c}`)
          .join("")
      : raw;
  if (full.length < 6) return [0, 0, 0];
  const value = Number.parseInt(full.slice(0, 6), 16);
  if (!Number.isFinite(value)) return [0, 0, 0];
  return [
    ((value >> 16) & 255) / 255,
    ((value >> 8) & 255) / 255,
    (value & 255) / 255,
  ];
}

/** sRGB luma, used so Saturation pivots around perceived lightness. */
function luma(rgb: readonly [number, number, number]): number {
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

export function adjustStopColor(
  hex: unknown,
  brightness: number,
  saturation: number,
): readonly [number, number, number] {
  const base = parseHex(hex);
  const grey = luma(base);
  return [
    clamp((grey + (base[0] - grey) * saturation) * brightness, 0, 1),
    clamp((grey + (base[1] - grey) * saturation) * brightness, 0, 1),
    clamp((grey + (base[2] - grey) * saturation) * brightness, 0, 1),
  ];
}

function readNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function readStops(value: unknown): readonly string[] {
  const list = Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
  const stops = list.length > 0 ? list : GLASS_DEFAULT_STOPS;
  return stops.slice(0, GLASS_MAX_STOPS);
}

function fallbackPosition(index: number): GlassStopPosition {
  return (
    GLASS_DEFAULT_POSITIONS[index] ??
    GLASS_EXTRA_POSITIONS[index - GLASS_DEFAULT_POSITIONS.length] ??
    GLASS_DEFAULT_POSITIONS[0]!
  );
}

/** Shared by the shader params and the grid control, so both agree. */
export function readStopPositions(
  value: unknown,
  count: number,
): GlassStopPosition[] {
  const list = Array.isArray(value) ? value : [];
  const positions: GlassStopPosition[] = [];
  for (let index = 0; index < count; index += 1) {
    const entry = list[index] as { x?: unknown; y?: unknown } | undefined;
    const fallback = fallbackPosition(index);
    positions.push({
      x: clamp(readNumber(entry?.x, fallback.x), 0, 1),
      y: clamp(readNumber(entry?.y, fallback.y), 0, 1),
    });
  }
  return positions;
}

/**
 * Stop weights ride on the position entries as an optional `weight`. Anything
 * that writes positions without one (dragging, Randomize, older saves) reads
 * back as 1, which is the unweighted field.
 */
export function readStopWeights(value: unknown, count: number): number[] {
  const list = Array.isArray(value) ? value : [];
  const weights: number[] = [];
  for (let index = 0; index < count; index += 1) {
    const entry = list[index] as { weight?: unknown } | undefined;
    weights.push(
      clamp(readNumber(entry?.weight, 1), MIN_STOP_WEIGHT, MAX_STOP_WEIGHT),
    );
  }
  return weights;
}

function readShape(value: unknown): number {
  return GLASS_SHAPE_IDS.includes(value as GlassShapeId)
    ? GLASS_SHAPE_INDEX[value as GlassShapeId]
    : GLASS_SHAPE_INDEX.vertical;
}

/** Rib edge as 0..1 from the 0..100 slider; anything unreadable is the dark edge. */
export function readRibEdge(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value)) / 100;
}

/** Normalizes runtime control values into the exact uniforms the shader reads. */
export function readGlassParams(values: Record<string, unknown>): GlassParams {
  const brightness = readNumber(values["palette.brightness"], 100) / 100;
  const saturation = readNumber(values["palette.saturation"], 100) / 100;
  const stops = readStops(values["palette.stops"]);
  const blendValue = values["glass.glareBlend"];
  const positions = readStopPositions(values["palette.positions"], stops.length);

  const colors = stops.map((hex) => adjustStopColor(hex, brightness, saturation));
  const weights = readStopWeights(values["palette.positions"], stops.length);
  const light = readLightSettings(values);
  const style = readStyle(values["style.mode"]);
  return {
    amount: clamp(readNumber(values["glass.amount"], 60) / 100, 0, 1),
    depth: clamp(readNumber(values["surface.depth"], 0) / 100, 0, 1),
    ribEdge: readRibEdge(values["glass.ribEdge"]),
    icon: readIconSettings(values),
    iconLight: iconLightColor(colors),
    seam: clamp(readNumber(values["glass.seam"], 100) / 100, 0, 2),
    softness: clamp(readNumber(values["glass.softness"], 0) / 100, 0, 1),
    // The light has its own grain; this one is for the Glass style.
    surfaceGrain: style === "glass" ? (clamp(readNumber(values["surface.grain"], 0), 0, 100) / 100) * 0.12 : 0,
    colors,
    glare: clamp(readNumber(values["glass.glare"], 63) / 100, 0, 1),
    glareBlend:
      typeof blendValue === "string" ? (BLEND_INDEX[blendValue] ?? 0) : 0,
    glassEnabled: values["glass.enabled"] !== false,
    iridescence: clamp(readNumber(values["glass.iridescence"], 0) / 100, 0, 1),
    positions,
    shape: readShape(values["glass.shape"]),
    shapeAngle:
      (clamp(readNumber(values["glass.shapeAngle"], 35), 0, 180) * Math.PI) /
      180,
    shapeFlow: clamp(readNumber(values["glass.shapeFlow"], 40) / 100, 0, 1),
    // Radial rays and concentric rings come from the top-right corner
    // (uv runs y down), fixed: Mel chose the corner over following a stop.
    shapeOrigin: GLASS_SHAPE_ORIGIN,
    sharpness: clamp(readNumber(values["glass.sharpness"], 100) / 100, 0, 1),
    slats: clamp(Math.round(readNumber(values["glass.slats"], 53)), 4, 160),
    weights,
    style,
    light,
    tones: lightTones(colors, weights, light.colors, light.order, light.aim.stops),
  };
}

/** The palette's most vivid colour, two thirds of the way to white. */
function iconLightColor(
  colors: readonly (readonly [number, number, number])[],
): readonly [number, number, number] {
  const key = colors[autoLightKey(colors)] ?? [1, 1, 1];
  return [key[0] + ((1 - key[0]) * 2) / 3, key[1] + ((1 - key[1]) * 2) / 3, key[2] + ((1 - key[2]) * 2) / 3];
}

export function readGlassStopColors(
  values: Record<string, unknown>,
): readonly string[] {
  return readStops(values["palette.stops"]);
}

export function readGlassStopPositions(
  values: Record<string, unknown>,
): readonly GlassStopPosition[] {
  return readStopPositions(
    values["palette.positions"],
    readStops(values["palette.stops"]).length,
  );
}

export function readGlassStopWeights(
  values: Record<string, unknown>,
): readonly number[] {
  return readStopWeights(
    values["palette.positions"],
    readStops(values["palette.stops"]).length,
  );
}
