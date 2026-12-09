/**
 * Colour-space helpers shared by palette extraction and layout fitting:
 * sRGB bytes, linear light, OKLab, and hex.
 */

export const SRGB_TO_LINEAR = (() => {
  const table = new Float32Array(256);
  for (let index = 0; index < 256; index += 1) {
    const c = index / 255;
    table[index] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }
  return table;
})();

export function linearToOklab(
  r: number,
  g: number,
  b: number,
  out: Float32Array,
  offset: number,
): void {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  out[offset] = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  out[offset + 1] = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  out[offset + 2] = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
}

/** sRGB 0..255 to OKLab. */
export function rgbToOklab(
  r: number,
  g: number,
  b: number,
): [number, number, number] {
  const out = new Float32Array(3);
  linearToOklab(
    SRGB_TO_LINEAR[Math.round(r)]!,
    SRGB_TO_LINEAR[Math.round(g)]!,
    SRGB_TO_LINEAR[Math.round(b)]!,
    out,
    0,
  );
  return [out[0]!, out[1]!, out[2]!];
}

export function hexToOklab(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.replace("#", "").slice(0, 6), 16);
  return rgbToOklab((value >> 16) & 255, (value >> 8) & 255, value & 255);
}

function linearToSrgbByte(c: number): number {
  const clamped = c <= 0 ? 0 : c >= 1 ? 1 : c;
  const v =
    clamped <= 0.0031308
      ? clamped * 12.92
      : 1.055 * clamped ** (1 / 2.4) - 0.055;
  return Math.round(v * 255);
}

export function oklabToHex(lab: readonly [number, number, number]): string {
  const [L, a, b] = lab;
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const bl = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
  return `#${[r, g, bl]
    .map((c) => linearToSrgbByte(c).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()}`;
}

export function oklabDistance(
  p: ArrayLike<number>,
  q: ArrayLike<number>,
): number {
  const dL = p[0]! - q[0]!;
  const da = p[1]! - q[1]!;
  const db = p[2]! - q[2]!;
  return Math.sqrt(dL * dL + da * da + db * db);
}


/** OKLab to sRGB-encoded 0..1, clamped. The shader blends in this space. */
export function oklabToSrgb01(
  lab: readonly [number, number, number],
): [number, number, number] {
  const [L, a, b] = lab;
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return linear.map((c) => linearToSrgbByte(c) / 255) as [number, number, number];
}

/** sRGB-encoded 0..1 to OKLab. */
export function srgb01ToOklab(
  r: number,
  g: number,
  b: number,
  out: Float32Array,
  offset: number,
): void {
  const lin = (c: number) =>
    c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  linearToOklab(lin(r), lin(g), lin(b), out, offset);
}
