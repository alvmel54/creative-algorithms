import { describe, expect, it } from "vitest";

import { srgb01ToOklab } from "./film-color";
import { readGlassParams } from "./glass-params";
import { glassFragmentShader } from "./glass-shader";
import { barLength, spreadForBar } from "./light-aim-control";
import {
  autoLightKey,
  blendedToneAt,
  chromaticOrder,
  defaultLightStops,
  LIGHT_DEFAULTS,
  lightFromLightest,
  lightGeometry,
  lightLevel,
  lightTones,
  lightValue,
  lightVariation,
  readLightAim,
  readLightSettings,
  readStyle,
  toneAt,
} from "./light-field";

const settings = (overrides: Record<string, unknown> = {}) => readLightSettings(overrides);
const aim = (x: number, y: number, angle: number, spread = 55) => ({
  "light.aim": { angle, spread, stops: [], x, y },
});

/** Jinx-like: near black, hot pink, blue, purple, grey, near white. */
const JINX: [number, number, number][] = [
  [0.1, 0.06, 0.09],
  [0.91, 0.22, 0.6],
  [0.14, 0.28, 0.78],
  [0.42, 0.31, 0.63],
  [0.55, 0.55, 0.55],
  [0.95, 0.94, 0.96],
];
const JINX_WEIGHTS = [3, 1, 2.5, 0.5, 4, 2];

const lab = (rgb: readonly number[]) => {
  const out = new Float32Array(3);
  srgb01ToOklab(rgb[0]!, rgb[1]!, rgb[2]!, out, 0);
  return [out[0]!, out[1]!, out[2]!];
};
const distance = (a: readonly number[], b: readonly number[]) =>
  Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);

describe("light backdrop", () => {
  it("renders the light gradient when Style is Light", () => {
    // Glass stays the default, so saved work opens exactly as before.
    expect(readStyle(undefined)).toBe("glass");
    expect(readStyle("light")).toBe("light");
    expect(readGlassParams({}).style).toBe("glass");
    expect(readGlassParams({ "style.mode": "light" }).style).toBe("light");
  });

  it("lays the same glass over the light when Glass is on", () => {
    // The Glass switch is honoured in both styles.
    expect(readGlassParams({ "glass.enabled": true, "style.mode": "light" }).glassEnabled).toBe(true);
    expect(readGlassParams({ "glass.enabled": false, "style.mode": "light" }).glassEnabled).toBe(false);
    const main = glassFragmentShader.slice(glassFragmentShader.indexOf("void main()"));
    // The glass samples one backdrop: the light in the Light style, the field
    // otherwise; it never reads the field directly at a refracted point.
    expect(main).toContain("vec3 col = sampleGlass(base, chroma, grain);");
    expect(glassFragmentShader).toContain("vec3 c = backdrop(base + offset + chroma * shift, grain);");
    expect(main).not.toMatch(/field\(base/);
    // Grain is read at the shaded point, so refraction cannot stretch it.
    expect(main).toContain("float grain = uStyle == 1 ? lightGrain(uv) : 0.0;");
    expect(glassFragmentShader).toContain("if (uStyle == 1) { return withIcon(lightAt(uv, grain), uv); }");
  });

  it("lights with the palette's most vivid colour", () => {
    expect(autoLightKey(JINX)).toBe(1);
    expect(lightTones(JINX, JINX_WEIGHTS).key).toBe(1);
  });

  it("runs 1 to 3 main colours through the light, 2 by default", () => {
    expect(readLightSettings({}).colors).toBe(2);
    expect(readLightSettings({ "light.colors": 4 }).colors).toBe(3);
    const one = lightTones(JINX, JINX_WEIGHTS, 1);
    expect(one.main).toEqual([1]);
    expect(one.points).toHaveLength(3);
    // The most vivid plus the two heaviest chromatic others darker than it;
    // grey and near white stay out.
    const three = lightTones(JINX, JINX_WEIGHTS, 3);
    expect([...three.main].sort()).toEqual([1, 2, 3]);
    expect(three.points).toHaveLength(5);
    // A heavy pale blue, lighter than the pink, would sit near the top and
    // band; it stays out.
    const withPale = lightTones([...JINX, [0.56, 0.71, 0.91]], [...JINX_WEIGHTS, 9], 3);
    expect(withPale.main).not.toContain(JINX.length);
    // Wheel order: blue, purple, pink; lightness climbs from shadow to the top.
    expect(three.main).toEqual([2, 3, 1]);
    const ls = three.points.map((point) => point[0]);
    for (let i = 1; i < ls.length; i += 1) expect(ls[i]!).toBeGreaterThan(ls[i - 1]!);
  });

  it("never turns white: the top is a lighter tint of the last colour", () => {
    for (const count of [1, 2, 3]) {
      const tones = lightTones(JINX, JINX_WEIGHTS, count);
      for (let i = 0; i <= 100; i += 1) {
        expect(blendedToneAt(tones, i / 100, 0.6)[0]).toBeLessThanOrEqual(0.85);
      }
      // The top keeps the last colour's hue.
      const top = tones.points[tones.points.length - 1]!;
      const last = tones.points[tones.points.length - 2]!;
      expect(Math.atan2(top[2], top[1])).toBeCloseTo(Math.atan2(last[2], last[1]), 5);
    }
    // The shadow is near black.
    expect(toneAt(lightTones(JINX, JINX_WEIGHTS), 0)[0]).toBeLessThanOrEqual(0.13);
  });

  it("orders colours around the wheel without jumping across it", () => {
    const wheel = (hueDeg: number, lightness = 0.6): [number, number, number] => [
      lightness,
      0.15 * Math.cos((hueDeg * Math.PI) / 180),
      0.15 * Math.sin((hueDeg * Math.PI) / 180),
    ];
    // Hues 350 (pink), 10 (red), 280 (violet), 250 (blue): the wide empty gap
    // is between 10 and 250, so the run is blue, violet, pink, red. With all
    // equally light, it is kept in that direction.
    const labs = [wheel(350), wheel(10), wheel(280), wheel(250)];
    expect(chromaticOrder([0, 1, 2, 3], labs)).toEqual([3, 2, 0, 1]);
    // The lighter end goes next to the rim.
    const blueLighter = [wheel(350), wheel(10, 0.3), wheel(280), wheel(250, 0.8)];
    expect(chromaticOrder([0, 1, 2, 3], blueLighter)).toEqual([1, 0, 2, 3]);
  });

  it("places each colour by its share of the frame until the pad moves it", () => {
    // Default places: the middle of each colour's stretch, by weight.
    const places = defaultLightStops([3, 1]);
    expect(places[0]).toBeCloseTo(0.22 + 0.64 * (1.5 / 4), 6);
    expect(places[1]).toBeCloseTo(0.22 + 0.64 * (3.5 / 4), 6);
    const tones = lightTones(JINX, JINX_WEIGHTS, 2);
    expect(tones.knots[0]).toBe(0);
    expect(tones.knots[tones.knots.length - 1]).toBe(1);
    // The curve passes through each colour at its place.
    tones.points.forEach((point, index) => {
      const at = toneAt(tones, tones.knots[index]!);
      expect(distance(at, point)).toBeLessThan(1e-6);
    });
    // Moving a colour on the pad moves it in the gradient.
    const moved = lightTones(JINX, JINX_WEIGHTS, 2, 0, [0.3, 0.9]);
    expect(moved.knots).toEqual([0, 0.3, 0.9, 1]);
  });

  it("swaps two colours when one is dragged past the other", () => {
    const tones = lightTones(JINX, JINX_WEIGHTS, 2);
    const [first, second] = tones.main;
    const swapped = lightTones(JINX, JINX_WEIGHTS, 2, 0, [0.8, 0.3]);
    expect(swapped.main).toEqual([second, first]);
    // Each colour keeps its own pad slot, so it can be dragged back.
    expect(swapped.slots).toEqual([1, 0]);
  });

  it("gives a dragged colour more of the light", () => {
    // Share of the gradient closer to the blue than to the pink.
    const share = (stops: number[]) => {
      const tones = lightTones(JINX, JINX_WEIGHTS, 2, 0, stops);
      const blue = tones.points[1]!;
      const pink = tones.points[2]!;
      let count = 0;
      for (let i = 0; i <= 200; i += 1) {
        const at = blendedToneAt(tones, i / 200, 0.6);
        if (distance(at, blue) < distance(at, pink)) count += 1;
      }
      return count;
    };
    // Pushing the pink toward the rim leaves more of the light to the blue.
    expect(share([0.3, 0.92])).toBeGreaterThan(share([0.3, 0.6]));
  });

  it("has no bands and no flat stretch: every colour fades into the next", () => {
    for (const count of [2, 3]) {
      const tones = lightTones(JINX, JINX_WEIGHTS, count);
      const step = 1 / 400;
      let flatRun = 0;
      let longestFlat = 0;
      let biggestJump = 0;
      for (let i = 1; i <= 400; i += 1) {
        const a = blendedToneAt(tones, (i - 1) * step, 0.6);
        const b = blendedToneAt(tones, i * step, 0.6);
        const change = distance(a, b);
        biggestJump = Math.max(biggestJump, change);
        flatRun = change < 2e-4 ? flatRun + step : 0;
        longestFlat = Math.max(longestFlat, flatRun);
      }
      // Calibrated with the first render: the steepest change between
      // neighbouring samples stays small.
      expect(biggestJump).toBeLessThan(0.006);
      // No stretch of one flat colour over 10% of the light.
      expect(longestFlat).toBeLessThan(0.1);
    }
  });

  it("keeps every main colour recognisable", () => {
    const tones = lightTones(JINX, JINX_WEIGHTS, 3);
    for (const index of tones.main) {
      const target = lab(JINX[index]!);
      let nearest = Infinity;
      for (let i = 0; i <= 200; i += 1) {
        nearest = Math.min(nearest, distance(blendedToneAt(tones, i / 200, 0.6), target));
      }
      // Calibrated with the first render; the lift for a climbing light and
      // the fade toward the neighbours keep it this close.
      expect(nearest).toBeLessThan(0.12);
    }
  });

  it("widens the hand-over between neighbouring colours with Color blend", () => {
    const tones = lightTones(JINX, JINX_WEIGHTS, 3);
    // Between the ends, where blend works, the steepest colour change gets
    // gentler as blend rises.
    const steepest = (blend: number) => {
      let max = 0;
      for (let i = 1; i <= 100; i += 1) {
        const a = blendedToneAt(tones, 0.3 + (0.55 * (i - 1)) / 100, blend);
        const b = blendedToneAt(tones, 0.3 + (0.55 * i) / 100, blend);
        max = Math.max(max, Math.hypot(b[1] - a[1], b[2] - a[2]));
      }
      return max;
    };
    expect(steepest(1)).toBeLessThan(steepest(0) * 0.8);
    // The shadow and the top are never mixed: the outside stays deep.
    expect(blendedToneAt(tones, 0, 1)).toEqual(toneAt(tones, 0));
    expect(blendedToneAt(tones, 1, 1)).toEqual(toneAt(tones, 1));
    expect(blendedToneAt(tones, 0.4, 0)).toEqual(toneAt(tones, 0.4));
    expect(readLightSettings({}).blend).toBeCloseTo(0.6, 6);
  });

  it("leaves most of the frame in shadow by default", () => {
    // Jinx defaults on a 4:5 frame: at least half of it sits in the dark
    // third of the gradient.
    const aspect = 4 / 5;
    const geometry = lightGeometry(settings(), aspect);
    let dark = 0;
    let total = 0;
    for (let y = 0; y < 50; y += 1) {
      for (let x = 0; x < 40; x += 1) {
        total += 1;
        if (lightValue(geometry, (x + 0.5) / 40, (y + 0.5) / 50, aspect) < 1 / 3) dark += 1;
      }
    }
    expect(dark / total).toBeGreaterThanOrEqual(0.5);
  });

  it("passes the rim of light through the chosen position", () => {
    for (const aspect of [16 / 9, 1, 9 / 16]) {
      const geometry = lightGeometry(settings(aim(0.7, 0.4, 300)), aspect);
      const { x, y } = geometry.point;
      // The point sits on the circle, and the light is brightest there.
      expect(Math.hypot(x - geometry.center.x, y - geometry.center.y)).toBeCloseTo(geometry.radius, 6);
      expect(lightValue(geometry, 0.7, 0.4, aspect)).toBeCloseTo(1, 6);
      expect(lightValue(geometry, 0.7, 0.4, aspect)).toBeGreaterThan(
        lightValue(geometry, 0.7 + (0.2 * geometry.normal.x) / aspect, 0.4 + 0.2 * geometry.normal.y, aspect),
      );
    }
  });

  it("fades past the rim in the light's own colour instead of running back through the gradient", () => {
    const g = lightGeometry(settings(aim(0.5, 0.5, 0)), 1);
    const past = lightLevel(g, 0.5 + 0.05, 0.5, 1);
    // Past the rim the place along the gradient stays at the top; only the
    // fade drops, so no inner colour reappears outside as a band.
    expect(past.value).toBeCloseTo(1, 6);
    expect(past.fade).toBeLessThan(1);
    expect(glassFragmentShader).toContain("vec3 col = mix(toneColor(grain), blendedTone(value), outside);");
  });

  it("faces the light along the chosen angle", () => {
    expect(lightGeometry(settings(aim(0.5, 0.5, 0)), 1).normal.x).toBeCloseTo(1, 6);
    expect(lightGeometry(settings(aim(0.5, 0.5, 90)), 1).normal.y).toBeCloseTo(1, 6);
    // Angles wrap, and a missing aim falls back to the default.
    expect(readLightAim({ angle: 370, x: 0.5, y: 0.5 }).angle).toBe(10);
    expect(readLightAim(undefined)).toEqual({ ...LIGHT_DEFAULTS.aim, stops: [] });
  });

  it("lights only the side of the circle the light faces", () => {
    const g = lightGeometry(settings(aim(0.5, 0.8, 90)), 1);
    const far = lightValue(g, g.center.x - g.normal.x * g.radius, g.center.y - g.normal.y * g.radius, 1);
    expect(lightValue(g, g.point.x, g.point.y, 1)).toBeGreaterThan(0.8);
    expect(far).toBeLessThan(0.2);
  });

  it("reaches further inward as the pad bar grows", () => {
    const tight = lightGeometry(settings(aim(0.6, 0.35, 315, 0)), 1);
    const wide = lightGeometry(settings(aim(0.6, 0.35, 315, 100)), 1);
    const inside = (g: typeof tight) =>
      lightValue(g, g.point.x - g.normal.x * 0.15, g.point.y - g.normal.y * 0.15, 1);
    expect(inside(wide)).toBeGreaterThan(inside(tight));
    // The bar's length and the reach map both ways.
    for (const spread of [0, 25, 55, 100]) expect(spreadForBar(barLength(spread))).toBe(spread);
    // Saves from before the pad carried the reach keep their Spread.
    expect(readLightSettings({ "light.aim": { angle: 0, x: 0.5, y: 0.5 }, "light.spread": 80 }).spread).toBeCloseTo(0.8, 6);
  });

  it("softens the fade past the rim as Edge falls", () => {
    const soft = lightGeometry(settings({ "light.edge": 0 }), 1);
    const sharp = lightGeometry(settings({ "light.edge": 100 }), 1);
    const past = (g: typeof soft) =>
      lightValue(g, g.point.x + g.normal.x * 0.05, g.point.y + g.normal.y * 0.05, 1);
    expect(past(sharp)).toBeLessThan(past(soft));
  });

  it("adds the thin line only when Line is up, toward a tinted white", () => {
    expect(readLightSettings({}).line).toBe(0);
    const none = lightGeometry(settings({ "light.line": 0 }), 1);
    const full = lightGeometry(settings({ "light.line": 100 }), 1);
    expect(lightLevel(none, none.point.x, none.point.y, 1).line).toBe(0);
    expect(lightLevel(full, full.point.x, full.point.y, 1).line).toBeGreaterThan(0.5);
    expect(lightTones(JINX, JINX_WEIGHTS).line[0]).toBeGreaterThan(0.9);
  });

  it("adds film grain that is the same in preview and export", () => {
    expect(lightGeometry(settings({ "surface.grain": 0 }), 1).grain).toBe(0);
    expect(lightGeometry(settings({ "surface.grain": 100 }), 1).grain).toBeGreaterThan(0);
  });

  it("measures light in mean-side units, so every format shows it in proportion", () => {
    expect(lightGeometry(settings(), 16 / 9).radius).toBeCloseTo(1.15 * Math.sqrt(16 / 9), 6);
    expect(lightGeometry(settings(), 9 / 16).radius).toBeCloseTo(1.15 * Math.sqrt(9 / 16), 6);
  });

  it("starts the light at the frame's lightest colour, facing outward", () => {
    const light = lightFromLightest([
      { hex: "#101010", x: 0.5, y: 0.5 },
      { hex: "#F0F0F0", x: 0.9, y: 0.5 },
      { hex: "#808080", x: 0.1, y: 0.9 },
    ]);
    // New colours: their places reset.
    expect(light).toEqual({ angle: 0, spread: LIGHT_DEFAULTS.aim.spread, stops: [], x: 0.9, y: 0.5 });
    expect(lightFromLightest([])).toBeNull();
  });

  it("draws a new light without touching the reach or the colours", () => {
    let seed = 1;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const values = lightVariation(random, { angle: 10, spread: 80, stops: [0.4, 0.7], x: 0.5, y: 0.5 });
    expect(Object.keys(values)).toEqual(["light.aim"]);
    const next = readLightAim(values["light.aim"]);
    expect(next.spread).toBe(80);
    expect(next.stops).toEqual([0.4, 0.7]);
    expect(next.x).toBeGreaterThanOrEqual(0.2);
    expect(next.x).toBeLessThanOrEqual(0.8);
    expect(next.angle).toBeGreaterThanOrEqual(0);
    expect(next.angle).toBeLessThan(360);
  });
});
