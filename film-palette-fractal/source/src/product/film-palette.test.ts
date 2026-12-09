import { describe, expect, it } from "vitest";

import { filmPaletteValues, readFilmFrames } from "./film-extract";
import { layoutError } from "./film-layout";
import {
  extractFilmPalette,
  findLetterbox,
  hexToOklab,
  oklabDistance,
  oklabToHex,
  prepareFilmFrame,
  stopWeights,
  transformFramePoint,
  type FilmExtractOptions,
  type FilmPixels,
} from "./film-palette";

type Rgb = readonly [number, number, number];

function rgb(hex: string): Rgb {
  const value = Number.parseInt(hex.replace("#", ""), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function makeImage(
  width: number,
  height: number,
  paint: (x: number, y: number) => Rgb,
): FilmPixels {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [r, g, b] = paint(x, y);
      const o = (y * width + x) * 4;
      data[o] = r;
      data[o + 1] = g;
      data[o + 2] = b;
      data[o + 3] = 255;
    }
  }
  return { data, height, width };
}

const DEFAULTS: FilmExtractOptions = {
  areaExponent: 0.6,
  minWeight: 0.1,
  mode: "single",
  stops: 6,
};

function nearestStop<T extends { lab: readonly [number, number, number] }>(
  stops: readonly T[],
  hex: string,
): T {
  const target = hexToOklab(hex);
  return stops.reduce((best, stop) =>
    oklabDistance(stop.lab, target) < oklabDistance(best.lab, target) ? stop : best,
  );
}

/** Quadrants: red left half, blue top right, green bottom right. */
const quadrants = makeImage(160, 100, (x, y) =>
  x < 80 ? rgb("#D02020") : y < 50 ? rgb("#2040D0") : rgb("#20B040"),
);

describe("film palette extraction", () => {
  it("crops near-black letterbox bars before sampling", () => {
    let seed = 7;
    const noise = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed % 5;
    };
    const boxed = makeImage(200, 120, (x, y) =>
      y < 20 || y >= 100 ? [3 + noise(), 3 + noise(), 3 + noise()] : [
        40 + (x % 50) * 3,
        90,
        150 - (y % 30),
      ],
    );
    expect(findLetterbox(boxed)).toEqual({ bottom: 100, left: 0, right: 200, top: 20 });

    // Dark but textured content at the border is picture, not a bar.
    const textured = makeImage(200, 120, (x, y) =>
      (x + y) % 2 ? [0, 0, 0] : [60, 60, 60],
    );
    expect(findLetterbox(textured)).toEqual({ bottom: 120, left: 0, right: 200, top: 0 });

    const sample = prepareFilmFrame(boxed);
    expect(sample.width).toBe(160);
    expect(sample.height).toBe(64);
  });

  // Frame set maps one stop per colour; with a single frame it is the plain
  // palette path, so it is where shares and centroids are checked exactly.
  it("reports each colour's share of the frame area", () => {
    const result = extractFilmPalette([prepareFilmFrame(quadrants)], {
      ...DEFAULTS,
      mode: "set",
      stops: 3,
    });
    expect(result.stops).toHaveLength(3);
    expect(nearestStop(result.stops, "#D02020").share).toBeCloseTo(0.5, 2);
    expect(nearestStop(result.stops, "#2040D0").share).toBeCloseTo(0.25, 2);
    expect(nearestStop(result.stops, "#20B040").share).toBeCloseTo(0.25, 2);
    expect(result.stops.reduce((sum, stop) => sum + stop.share, 0)).toBeCloseTo(1, 6);
  });

  it("places each stop at its colour's centroid in Frame set mode", () => {
    const result = extractFilmPalette([prepareFilmFrame(quadrants)], {
      ...DEFAULTS,
      mode: "set",
      stops: 3,
    });
    const red = nearestStop(result.stops, "#D02020");
    const blue = nearestStop(result.stops, "#2040D0");
    const green = nearestStop(result.stops, "#20B040");
    expect(red.x).toBeCloseTo(0.25, 2);
    expect(red.y).toBeCloseTo(0.5, 2);
    expect(blue.x).toBeCloseTo(0.75, 2);
    expect(blue.y).toBeCloseTo(0.25, 2);
    expect(green.y).toBeCloseTo(0.75, 2);
  });

  it("keeps the darkest and lightest stops across a wide tonal range", () => {
    // Knightmare-like ramp: near-black through browns and oranges to cream.
    const keys = ["#100A04", "#4A2A08", "#B05E00", "#FF8C00", "#FFB52E", "#FFFFBF"].map(rgb);
    const ramp = makeImage(240, 60, (x) => {
      const t = (x / 239) * (keys.length - 1);
      const i = Math.min(keys.length - 2, Math.floor(t));
      const f = t - i;
      const a = keys[i]!;
      const b = keys[i + 1]!;
      return [0, 1, 2].map((c) => Math.round(a[c]! + (b[c]! - a[c]!) * f)) as unknown as Rgb;
    });
    for (const mode of ["set", "single"] as const) {
      const result = extractFilmPalette([prepareFilmFrame(ramp)], { ...DEFAULTS, mode, stops: 4 });
      expect(result.kind).toBe("monochrome");
      expect(result.tonalRange).toBeGreaterThan(0.45);
      const lightness = result.stops.map((stop) => stop.lab[0]);
      expect(lightness[0]!, mode).toBeLessThan(0.25);
      expect(lightness.at(-1)!, mode).toBeGreaterThan(0.9);
      // Stops come back darkest to lightest.
      expect([...lightness].sort((a, b) => a - b)).toEqual(lightness);
    }
  });

  it("picks distinct hues for a polychrome frame", () => {
    const hues = [0, 60, 120, 180, 240, 300].map((deg) => {
      const h = (deg * Math.PI) / 180;
      return rgb(oklabToHex([0.7, 0.12 * Math.cos(h), 0.12 * Math.sin(h)]));
    });
    const blocks = makeImage(180, 60, (x) => hues[Math.floor(x / 30)]!);
    const result = extractFilmPalette([prepareFilmFrame(blocks)], {
      ...DEFAULTS,
      mode: "set",
      stops: 4,
    });
    expect(result.kind).toBe("polychrome");
    const angles = result.stops.map((stop) => Math.atan2(stop.lab[2], stop.lab[1]));
    for (let i = 0; i < angles.length; i += 1) {
      for (let j = i + 1; j < angles.length; j += 1) {
        const d = Math.abs(Math.atan2(Math.sin(angles[i]! - angles[j]!), Math.cos(angles[i]! - angles[j]!)));
        expect(d).toBeGreaterThan(Math.PI / 4);
      }
    }
  });

  it("classifies a hue that walks with lightness as a gradient", () => {
    // Medarda-like strip: violet shadows warming to orange highlights.
    const strip = makeImage(240, 40, (x) => {
      const t = x / 239;
      const h = ((300 + 120 * t) * Math.PI) / 180;
      return rgb(oklabToHex([0.35 + 0.5 * t, 0.12 * Math.cos(h), 0.12 * Math.sin(h)]));
    });
    const result = extractFilmPalette([prepareFilmFrame(strip)], DEFAULTS);
    expect(result.kind).toBe("gradient");
  });

  it("weights stops by area share to the chosen exponent with a floor", () => {
    const weights = stopWeights([0.5, 0.25, 0.01], 0.6, 0.1);
    expect(weights[0]).toBe(1);
    expect(weights[1]).toBeCloseTo(0.5 ** 0.6, 6);
    expect(weights[2]).toBe(0.1);
    expect(stopWeights([0.5, 0.25], 1, 0)).toEqual([1, 0.5]);
  });

  it("averages centroids across a frame set and rescales them to the grid", () => {
    // Red sits a little left of centre and blue a little right in both frames,
    // so a plain average would bunch them near the middle of the grid.
    const frameA = makeImage(100, 60, (x) => (x < 45 ? rgb("#D02020") : rgb("#2040D0")));
    const frameB = makeImage(100, 60, (x) => (x < 55 ? rgb("#D02020") : rgb("#2040D0")));
    const samples = [prepareFilmFrame(frameA), prepareFilmFrame(frameB)];

    const set = extractFilmPalette(samples, { ...DEFAULTS, mode: "set", stops: 2 });
    const red = nearestStop(set.stops, "#D02020");
    const blue = nearestStop(set.stops, "#2040D0");
    expect(red.x).toBeCloseTo(0.05, 6);
    expect(blue.x).toBeCloseTo(0.95, 6);
    // Both colours fill the full height, so y has no spread to restore.
    expect(red.y).toBe(0.5);
    expect(red.share).toBeCloseTo(0.5, 2);

    // Single frame reads only the first frame: red is 45% of it, not 50%.
    const single = extractFilmPalette(samples, { ...DEFAULTS, mode: "single", stops: 2 });
    expect(nearestStop(single.stops, "#D02020").share).toBeCloseTo(0.45, 2);
    expect(nearestStop(single.stops, "#D02020").x).toBeLessThan(
      nearestStop(single.stops, "#2040D0").x,
    );
  });

  it("replicates where colours sit in a single frame", () => {
    // Red on both edges, blue in the middle. One stop per colour would put red
    // at the centre; Single frame gives red a stop on each side.
    const sides = makeImage(180, 100, (x) =>
      x < 45 || x >= 135 ? rgb("#D02020") : rgb("#2040D0"),
    );
    const sample = prepareFilmFrame(sides);
    const single = extractFilmPalette([sample], { ...DEFAULTS, stops: 3 });
    const reds = single.stops.filter((stop) => stop.hex === single.stops.find((s) => s.lab[1] > 0.1)?.hex);
    expect(reds).toHaveLength(2);
    expect(Math.min(...reds.map((stop) => stop.x))).toBeLessThan(0.3);
    expect(Math.max(...reds.map((stop) => stop.x))).toBeGreaterThan(0.7);

    // And the field it draws is closer to the frame than the per-colour map.
    const perColour = extractFilmPalette([sample], { ...DEFAULTS, mode: "set", stops: 3 });
    expect(single.layoutError!).toBeLessThan(layoutError(sample, perColour.stops));
  });

  it("keeps every Single frame stop a colour that is in the frame", () => {
    const result = extractFilmPalette([prepareFilmFrame(quadrants)], { ...DEFAULTS, stops: 5 });
    for (const stop of result.stops) {
      const distance = Math.min(
        ...["#D02020", "#2040D0", "#20B040"].map((hex) => oklabDistance(stop.lab, hexToOklab(hex))),
      );
      expect(distance, stop.hex).toBeLessThan(0.01);
    }
    expect(result.stops.reduce((sum, stop) => sum + stop.share, 0)).toBeCloseTo(1, 6);
  });

  it("keeps small key colours in a frame one hue dominates", () => {
    // Vi and Caitlyn: dark green wall, skin in two tones, near-black clothing,
    // and two small hair colours that name the shot: red and navy.
    const shot = makeImage(200, 100, (x, y) => {
      if (x >= 60 && x < 80 && y < 40) return rgb("#8A2A26"); // red hair, 4%
      if (x >= 130 && x < 150 && y < 40) return rgb("#1C2650"); // navy hair, 4%
      if (x < 50) return rgb("#282B20"); // green wall
      if (y >= 70) return rgb("#151110"); // clothing
      return x < 120 ? rgb("#946B50") : rgb("#AB7B58"); // skin
    });
    const sample = prepareFilmFrame(shot);
    const near = (result: ReturnType<typeof extractFilmPalette>, hex: string) =>
      Math.min(...result.stops.map((stop) => oklabDistance(stop.lab, hexToOklab(hex))));
    const set = extractFilmPalette([sample], { ...DEFAULTS, mode: "set", stops: 6 });
    expect(near(set, "#8A2A26")).toBeLessThan(0.05);
    expect(near(set, "#1C2650")).toBeLessThan(0.05);
    // Single frame keeps the red; at six stops the navy still merges into a
    // dark patch (known limit, see worklog film-palette-005).
    const single = extractFilmPalette([sample], { ...DEFAULTS, mode: "single", stops: 6 });
    expect(near(single, "#8A2A26")).toBeLessThan(0.05);
  });

  it("gives a frame set the same palette in any thumbnail order", () => {
    const frames = [
      makeImage(120, 60, (x) => (x < 40 ? rgb("#D02020") : rgb("#202020"))),
      makeImage(120, 60, (x, y) => (y < 20 ? rgb("#2040D0") : rgb("#E0E0E0"))),
      makeImage(120, 60, (x) => (x > 80 ? rgb("#20B040") : rgb("#604020"))),
    ].map((image) => prepareFilmFrame(image));
    const options = { ...DEFAULTS, mode: "set" as const, stops: 5 };
    const forward = extractFilmPalette(frames, options);
    for (const order of [[2, 1, 0], [1, 2, 0], [0, 2, 1]]) {
      expect(extractFilmPalette(order.map((i) => frames[i]!), options)).toEqual(forward);
    }
  });

  it("ignores transparent pixels instead of reading them as black", () => {
    // A cut-out: left half fully transparent (stored as rgba 0,0,0,0), right
    // half red over blue. The transparent half must not become a black stop.
    const width = 200;
    const height = 100;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (x < 100) continue;
        const o = (y * width + x) * 4;
        const [r, g, b] = y < 50 ? rgb("#D02020") : rgb("#2040D0");
        data[o] = r;
        data[o + 1] = g;
        data[o + 2] = b;
        data[o + 3] = 255;
      }
    }
    const sample = prepareFilmFrame({ data, height, width });
    for (const mode of ["set", "single"] as const) {
      const result = extractFilmPalette([sample], { ...DEFAULTS, mode, stops: 3 });
      for (const stop of result.stops) {
        expect(stop.lab[0], `${mode} ${stop.hex}`).toBeGreaterThan(0.3);
      }
      const total = result.stops.reduce((sum, stop) => sum + stop.share, 0);
      expect(total, mode).toBeCloseTo(1, 2);
      // With only two real colours, a third stop repeats one of them.
      const real = result.stops
        .filter((stop) =>
          ["#D02020", "#2040D0"].some((hex) => oklabDistance(stop.lab, hexToOklab(hex)) < 0.02),
        )
        .reduce((sum, stop) => sum + stop.share, 0);
      expect(real, mode).toBeGreaterThan(0.99);
    }
  });

  it("crops a transparent border like a letterbox", () => {
    const framed = makeImage(200, 120, () => rgb("#808040"));
    for (let y = 0; y < 120; y += 1) {
      for (let x = 0; x < 200; x += 1) {
        if (x >= 20 && x < 180 && y >= 10 && y < 110) continue;
        framed.data instanceof Uint8ClampedArray && (framed.data[(y * 200 + x) * 4 + 3] = 0);
      }
    }
    expect(findLetterbox(framed)).toEqual({ bottom: 110, left: 20, right: 180, top: 10 });
  });

  it("maps centroids through the frame's flip and rotation", () => {
    expect(transformFramePoint(0.2, 0.3, undefined)).toEqual({ x: 0.2, y: 0.3 });
    expect(transformFramePoint(0.2, 0.3, { flipHorizontal: true }).x).toBeCloseTo(0.8, 9);
    expect(transformFramePoint(0.2, 0.3, { flipVertical: true }).y).toBeCloseTo(0.7, 9);
    // 90° clockwise: the left edge moves to the top.
    const turned = transformFramePoint(0, 0.5, { rotationDeg: 90 });
    expect(turned.x).toBeCloseTo(0.5, 9);
    expect(turned.y).toBeCloseTo(0, 9);
  });

  // Two full extractions: under a loaded full run they can pass 5 s.
  it("is deterministic for the same frames", { timeout: 30_000 }, () => {
    const a = extractFilmPalette([prepareFilmFrame(quadrants)], DEFAULTS);
    const b = extractFilmPalette([prepareFilmFrame(quadrants)], DEFAULTS);
    expect(b).toEqual(a);
  });

  it("writes stops, weighted positions, and the light start in one apply", () => {
    const result = extractFilmPalette([prepareFilmFrame(quadrants)], {
      ...DEFAULTS,
      stops: 3,
    });
    const values = filmPaletteValues(result, 1);
    // The palette and where the light starts move; tone,
    // glass, and the light's look are untouched.
    expect(Object.keys(values).sort()).toEqual([
      "light.aim",
      "palette.positions",
      "palette.stops",
    ]);
    expect(values["palette.stops"]).toEqual(result.stops.map((stop) => stop.hex));
    expect(values["palette.positions"]).toEqual(
      result.stops.map((stop) => ({ weight: stop.weight, x: stop.x, y: stop.y })),
    );
  });

  it("reads ready frames in thumbnail order", () => {
    const frame = (id: string, extra: Record<string, unknown> = {}) => ({
      assetKind: "image",
      fileName: `${id}.png`,
      id,
      layerId: "layer",
      lifecycle: "ready",
      mimeType: "image/png",
      position: { x: 0, y: 0 },
      resourceRef: `ref-${id}`,
      size: { height: 1, unit: "px", width: 1 },
      sourceSize: { height: 1, unit: "px", width: 1 },
      sourceTarget: "film.frames",
      ...extra,
    });
    const mediaAssets = [
      frame("b"),
      frame("other", { sourceTarget: "media.elsewhere" }),
      frame("a", { transform: { flipHorizontal: true } }),
      frame("lost", { lifecycle: "unavailable" }),
    ] as unknown as Parameters<typeof readFilmFrames>[0]["mediaAssets"];

    const frames = readFilmFrames({ mediaAssets });
    // Runtime media order is the thumbnail order, so Single frame reads "b".
    expect(frames.map((asset) => asset.id)).toEqual(["b", "a"]);
    expect(frames[1]?.transform).toEqual({ flipHorizontal: true });
  });
});

describe("automatic re-extraction keys", () => {
  it("re-extracts only when Colors to extract, Area weight or Min weight change", async () => {
    const { filmPaletteKey, filmSettingsKey } = await import("./film-extract");
    const base = { "film.areaWeight": 0.6, "film.minWeight": 0.1, "film.stops": 8 };
    // Missing values read as their defaults, and the colour count is clamped.
    expect(filmSettingsKey({})).toBe(filmSettingsKey(base));
    expect(filmSettingsKey({ ...base, "film.stops": 99 })).toBe(filmSettingsKey({ ...base, "film.stops": 10 }));
    // Each of the three settings changes the key; anything else does not.
    for (const [target, value] of [
      ["film.stops", 6],
      ["film.areaWeight", 0.8],
      ["film.minWeight", 0.2],
    ] as const) {
      expect(filmSettingsKey({ ...base, [target]: value })).not.toBe(filmSettingsKey(base));
    }
    expect(filmSettingsKey({ ...base, "palette.brightness": 150 })).toBe(filmSettingsKey(base));
    // The old Mode value is ignored: the frame count decides it now.
    expect(filmSettingsKey({ ...base, "film.mode": "set" })).toBe(filmSettingsKey(base));
    // The palette key follows the stops and their places.
    const palette = { "palette.positions": [{ weight: 1, x: 0.2, y: 0.3 }], "palette.stops": ["#112233"] };
    expect(filmPaletteKey(palette)).toBe(filmPaletteKey({ ...palette, "light.aim": { angle: 10 } }));
    expect(filmPaletteKey(palette)).not.toBe(filmPaletteKey({ ...palette, "palette.stops": ["#445566"] }));
  });
});

describe("frames without a Mode control", () => {
  it("extracts one frame as a Single frame and several as a Frame set", async () => {
    const { filmModeFor } = await import("./film-extract");
    expect(filmModeFor(1)).toBe("single");
    expect(filmModeFor(2)).toBe("set");
    expect(filmModeFor(30)).toBe("set");
  });
});
