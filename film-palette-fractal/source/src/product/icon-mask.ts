/**
 * The series icon behind the glass (blueprint
 * `2026-10-23-film-fractal-glass-series-icon-blueprint`). The icon is not
 * drawn over the artwork: its silhouette becomes a shadow (or a light) inside
 * the scene the glass already refracts, so each rib breaks its edge the way
 * the "Vitrium Opus" reference does. This module turns the uploaded image into
 * that silhouette and says where it sits.
 */

import type { ToolcraftImageAsset, ToolcraftMediaAsset } from "@/toolcraft/runtime";

import type { TitleLogoImage, TitleLogoTransform } from "./title-card";

export const ICON_TARGET = "icon.image";

export const ICON_MODE_OPTIONS = [
  { label: "Shadow", value: "shadow" },
  { label: "Light", value: "light" },
] as const;

/** Percent defaults and ranges, as the sliders show them. */
export const ICON_OPACITY = { default: 70, max: 100, min: 0 } as const;
/** Above 100% the icon runs off the canvas, so it can bleed. */
export const ICON_SIZE = { default: 55, max: 300, min: 10 } as const;
export const ICON_SOFTNESS = { default: 30, max: 100, min: 0 } as const;

export type IconSettings = Readonly<{
  /** 0 the icon blocks the light (Shadow), 1 it glows (Light). */
  mode: 0 | 1;
  /** How strongly the icon shows, 0..1. */
  opacity: number;
  /** Icon height as a fraction of the canvas short side. */
  size: number;
  /** Edge blur, 0..1. */
  softness: number;
  /** Centre of the icon, 0..1 of the frame, y down. */
  x: number;
  y: number;
}>;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function readPercent(value: unknown, range: Readonly<{ default: number; max: number; min: number }>): number {
  const n = typeof value === "number" && Number.isFinite(value) ? value : range.default;
  return clamp(n, range.min, range.max) / 100;
}

export function readIconSettings(values: Record<string, unknown>): IconSettings {
  const position = (values["icon.position"] ?? {}) as { x?: unknown; y?: unknown };
  // The pad runs -1..1 with y down, centre at 0, and stores text ("0.25").
  const axis = (v: unknown) => {
    const n = typeof v === "number" ? v : typeof v === "string" ? Number.parseFloat(v) : NaN;
    return Number.isFinite(n) ? clamp(n, -1, 1) : 0;
  };
  return {
    mode: values["icon.mode"] === "light" ? 1 : 0,
    // Saved under icon.presence, its name before the panel said Opacity.
    opacity: readPercent(values["icon.presence"], ICON_OPACITY),
    size: readPercent(values["icon.size"], ICON_SIZE),
    softness: readPercent(values["icon.softness"], ICON_SOFTNESS),
    x: (axis(position.x) + 1) / 2,
    y: (axis(position.y) + 1) / 2,
  };
}

/** The uploaded icon, if one is ready. A new upload replaces the old one. */
export function readIconAsset(
  state: Readonly<{ mediaAssets: readonly ToolcraftMediaAsset[] }>,
): ToolcraftImageAsset | null {
  const icons = (state.mediaAssets as readonly ToolcraftMediaAsset[]).filter(
    (asset): asset is ToolcraftImageAsset =>
      asset.assetKind === "image" && asset.sourceTarget === ICON_TARGET && asset.lifecycle === "ready",
  );
  return icons[icons.length - 1] ?? null;
}

/**
 * Longest side of the silhouette texture, before the blur margin: large
 * enough that an icon bled to three times the short side stays crisp in a
 * 4K export.
 */
const MASK_SIZE = 2048;
/** Edge blur at full softness, as a fraction of the icon height. */
const MAX_BLUR = 0.08;
/** An image with less than this share of see-through pixels has no usable alpha. */
const MIN_TRANSPARENT = 0.01;

export type IconMask = Readonly<{
  /** Width over height of the mask, blur margin included. */
  aspect: number;
  canvas: HTMLCanvasElement | OffscreenCanvas;
  /** Mask height over the icon's own height (the blur margin adds to it). */
  scale: number;
}>;

function canvasFor(width: number, height: number): HTMLCanvasElement | OffscreenCanvas {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(width, height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/**
 * How much of the icon covers one pixel, 0..1. Its own transparency when it
 * has some; otherwise its distance from the corner colour, so an icon on a
 * plain background still gives a clean silhouette.
 */
export function silhouetteFromPixels(pixels: Uint8ClampedArray): Uint8ClampedArray {
  const count = pixels.length / 4;
  let clear = 0;
  for (let i = 3; i < pixels.length; i += 4) if (pixels[i]! < 16) clear += 1;
  const out = new Uint8ClampedArray(count);
  if (clear / count >= MIN_TRANSPARENT) {
    for (let i = 0; i < count; i += 1) out[i] = pixels[i * 4 + 3]!;
    return out;
  }
  const [r, g, b] = [pixels[0]!, pixels[1]!, pixels[2]!];
  for (let i = 0; i < count; i += 1) {
    const o = i * 4;
    const distance = Math.hypot(pixels[o]! - r, pixels[o + 1]! - g, pixels[o + 2]! - b);
    out[i] = clamp(Math.round(((distance - 20) / 60) * 255), 0, 255);
  }
  return out;
}

const masks = new Map<string, IconMask | null>();

function quarterTurns(transform: TitleLogoTransform | undefined): number {
  return ((Math.round((transform?.rotationDeg ?? 0) / 90) % 4) + 4) % 4;
}

/** Width and height of the icon once turned by the thumbnail's rotation. */
export function turnedSize(
  width: number,
  height: number,
  transform: TitleLogoTransform | undefined,
): Readonly<{ height: number; width: number }> {
  return quarterTurns(transform) % 2 === 1 ? { height: width, width: height } : { height, width };
}

/**
 * The icon's silhouette as a grey texture (white = icon), softened once here
 * rather than in the shader. Cached per image and softness.
 */
export function buildIconMask(
  key: string,
  image: TitleLogoImage,
  softness: number,
  transform?: TitleLogoTransform,
): IconMask | null {
  const turns = quarterTurns(transform);
  const flipX = Boolean(transform?.flipHorizontal);
  const flipY = Boolean(transform?.flipVertical);
  const cacheKey = `${key}|${softness.toFixed(3)}|${turns}|${flipX}|${flipY}`;
  const cached = masks.get(cacheKey);
  if (cached !== undefined) return cached;
  // The icon as the thumbnail shows it: turned and mirrored.
  const { height, width } = turnedSize(image.width || 512, image.height || 512, transform);
  const fit = MASK_SIZE / Math.max(width, height);
  const w = Math.max(1, Math.round(width * fit));
  const h = Math.max(1, Math.round(height * fit));
  const blur = softness * MAX_BLUR * h;
  const pad = Math.ceil(blur * 2) + 2;

  const source = canvasFor(w, h);
  const sourceContext = source.getContext("2d") as CanvasRenderingContext2D | null;
  const mask = canvasFor(w + pad * 2, h + pad * 2);
  const maskContext = mask.getContext("2d") as CanvasRenderingContext2D | null;
  if (!sourceContext || !maskContext) {
    masks.set(cacheKey, null);
    return null;
  }
  sourceContext.save();
  sourceContext.translate(w / 2, h / 2);
  sourceContext.rotate((turns * Math.PI) / 2);
  sourceContext.scale(flipX ? -1 : 1, flipY ? -1 : 1);
  const [drawW, drawH] = turns % 2 === 1 ? [h, w] : [w, h];
  sourceContext.drawImage(image, -drawW / 2, -drawH / 2, drawW, drawH);
  sourceContext.restore();
  const pixels = sourceContext.getImageData(0, 0, w, h);
  const coverage = silhouetteFromPixels(pixels.data);
  for (let i = 0; i < coverage.length; i += 1) {
    const o = i * 4;
    pixels.data[o] = pixels.data[o + 1] = pixels.data[o + 2] = 255;
    pixels.data[o + 3] = coverage[i]!;
  }
  sourceContext.putImageData(pixels, 0, 0);
  maskContext.fillStyle = "#000000";
  maskContext.fillRect(0, 0, w + pad * 2, h + pad * 2);
  maskContext.filter = blur > 0.25 ? `blur(${blur}px)` : "none";
  maskContext.drawImage(source, pad, pad);
  const result: IconMask = { aspect: (w + pad * 2) / (h + pad * 2), canvas: mask, scale: (h + pad * 2) / h };
  masks.set(cacheKey, result);
  return result;
}

/**
 * Where the mask lands in the frame: centre and half size in uv (0..1 of the
 * frame), for a frame of the given width over height.
 */
export function iconRect(
  settings: IconSettings,
  mask: Pick<IconMask, "aspect" | "scale">,
  frameAspect: number,
): Readonly<{ halfHeight: number; halfWidth: number; x: number; y: number }> {
  // The short side in units of the frame height.
  const short = Math.min(frameAspect, 1);
  const halfHeight = (settings.size * short * mask.scale) / 2;
  const halfWidth = (halfHeight * mask.aspect) / frameAspect;
  return { halfHeight, halfWidth, x: settings.x, y: settings.y };
}
