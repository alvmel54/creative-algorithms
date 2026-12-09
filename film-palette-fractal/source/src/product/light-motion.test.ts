import { describe, expect, it } from "vitest";

import { appSchema } from "@/app/app-schema";

import { readGlassParams } from "./glass-params";
import {
  MOTION_LOOP_SECONDS,
  MOTION_PATH_OPTIONS,
  motionValues,
  motionValuesAt,
} from "./light-motion";

const LIGHT = {
  "light.aim": { spread: 50, x: 0.7, y: 0.4 },
  "motion.speed": 60,
  "style.mode": "light",
} as const;

const GLASS = {
  "motion.speed": 60,
  "palette.positions": [
    { weight: 1, x: 0.2, y: 0.3 },
    { weight: 1, x: 0.6, y: 0.5 },
    { weight: 1, x: 0.4, y: 0.8 },
  ],
  "style.mode": "glass",
} as const;

const PATHS = MOTION_PATH_OPTIONS.map((option) => option.value);

function aimAt(values: Record<string, unknown>, progress: number) {
  return motionValues(values, progress)["light.aim"] as { spread: number; x: number; y: number };
}

describe("light motion", () => {
  it("leaves the values untouched when Speed is 0", () => {
    const still = { ...LIGHT, "motion.speed": 0 };
    expect(motionValues(still, 0.3)).toBe(still);
    expect(motionValuesAt(still, { currentTimeSeconds: 3, durationSeconds: 8 })).toBe(still);
    // No Speed saved (or a state from before Speed) is still too.
    const { "motion.speed": _speed, ...unset } = LIGHT;
    expect(motionValuesAt(unset, { currentTimeSeconds: 3, durationSeconds: 8 })).toBe(unset);
    // The old switch and Travel no longer move anything on their own.
    const old = { ...unset, "motion.enabled": true, "motion.travel": 60 };
    expect(motionValuesAt(old, { currentTimeSeconds: 3, durationSeconds: 8 })).toBe(old);
  });

  it("moves the light further at a higher Speed", () => {
    for (const path of PATHS) {
      const slow = aimAt({ ...LIGHT, "motion.path": path, "motion.speed": 20 }, 0.25);
      const fast = aimAt({ ...LIGHT, "motion.path": path, "motion.speed": 60 }, 0.25);
      const rest = LIGHT["light.aim"];
      const reach = (aim: { spread: number; x: number; y: number }) =>
        Math.hypot(aim.x - rest.x, aim.y - rest.y) + Math.abs(aim.spread - rest.spread);
      expect(reach(fast)).toBeGreaterThanOrEqual(reach(slow));
    }
  });

  it("starts and ends every path where the light was set, so the loop has no seam", () => {
    for (const path of PATHS) {
      for (const base of [LIGHT, GLASS]) {
        const values = { ...base, "motion.path": path };
        const start = readGlassParams(motionValues(values, 0));
        const end = readGlassParams(motionValues(values, 1));
        expect(start).toEqual(readGlassParams(values));
        expect(end).toEqual(readGlassParams(values));
      }
    }
  });

  it("repeats with the timeline: a playhead one loop later is the same frame", () => {
    for (const path of PATHS) {
      const values = { ...LIGHT, "motion.path": path };
      const a = motionValuesAt(values, { currentTimeSeconds: 2.5, durationSeconds: MOTION_LOOP_SECONDS });
      const b = motionValuesAt(values, {
        currentTimeSeconds: 2.5 + MOTION_LOOP_SECONDS,
        durationSeconds: MOTION_LOOP_SECONDS,
      });
      expect(a).toEqual(b);
    }
  });

  it("moves the light along each path in the Light style", () => {
    const orbit = { ...LIGHT, "motion.path": "orbit" };
    // Set right of centre, the orbit swings left toward the middle.
    expect(aimAt(orbit, 0.5).x).toBeLessThan(LIGHT["light.aim"].x);
    expect(aimAt(orbit, 0.25).y).not.toBeCloseTo(LIGHT["light.aim"].y, 3);

    const sway = { ...LIGHT, "motion.path": "sway" };
    expect(aimAt(sway, 0.25).x).toBeGreaterThan(LIGHT["light.aim"].x);
    expect(aimAt(sway, 0.75).x).toBeLessThan(LIGHT["light.aim"].x);
    expect(aimAt(sway, 0.25).y).toBe(LIGHT["light.aim"].y);

    const breathe = { ...LIGHT, "motion.path": "breathe" };
    expect(aimAt(breathe, 0.5).spread).toBeGreaterThan(LIGHT["light.aim"].spread);
    expect(aimAt(breathe, 0.5).x).toBe(LIGHT["light.aim"].x);
  });

  it("moves the light along the new paths: Rise, Turn and Drift", () => {
    const rise = { ...LIGHT, "motion.path": "rise" };
    expect(aimAt(rise, 0.25).y).toBeLessThan(LIGHT["light.aim"].y);
    expect(aimAt(rise, 0.75).y).toBeGreaterThan(LIGHT["light.aim"].y);
    expect(aimAt(rise, 0.25).x).toBe(LIGHT["light.aim"].x);

    const turn = { ...LIGHT, "light.aim": { angle: 90, spread: 50, x: 0.7, y: 0.4 }, "motion.path": "turn" };
    const turned = motionValues(turn, 0.25)["light.aim"] as { angle: number; x: number; y: number };
    expect(turned.angle).toBeCloseTo(90 + 45 * 0.6, 6);
    expect(turned.x).toBe(0.7);
    expect((motionValues(turn, 0.75)["light.aim"] as { angle: number }).angle).toBeCloseTo(90 - 45 * 0.6, 6);

    const drift = { ...LIGHT, "motion.path": "drift" };
    const samples = [0.1, 0.3, 0.5, 0.7, 0.9].map((p) => aimAt(drift, p));
    // It wanders in both axes, and no two sampled moments coincide.
    expect(new Set(samples.map((a) => a.x.toFixed(4))).size).toBe(5);
    expect(new Set(samples.map((a) => a.y.toFixed(4))).size).toBe(5);
  });

  it("turns and drifts the palette's places in the Field style", () => {
    const turned = motionValues({ ...GLASS, "motion.path": "turn" }, 0.25)["palette.positions"] as { x: number; y: number }[];
    const centre = (ps: readonly { x: number; y: number }[]) => [
      ps.reduce((a, p) => a + p.x, 0) / ps.length,
      ps.reduce((a, p) => a + p.y, 0) / ps.length,
    ];
    // A turn about the centre keeps the centre and each colour's distance to it.
    const [cx, cy] = centre(GLASS["palette.positions"]);
    expect(centre(turned)[0]).toBeCloseTo(cx!, 9);
    expect(centre(turned)[1]).toBeCloseTo(cy!, 9);
    turned.forEach((p, i) => {
      const o = GLASS["palette.positions"][i]!;
      expect(Math.hypot(p.x - cx!, p.y - cy!)).toBeCloseTo(Math.hypot(o.x - cx!, o.y - cy!), 9);
    });

    const drifted = motionValues({ ...GLASS, "motion.path": "drift" }, 0.3)["palette.positions"] as { x: number; y: number }[];
    const moves = drifted.map((p, i) => [p.x - GLASS["palette.positions"][i]!.x, p.y - GLASS["palette.positions"][i]!.y]);
    // Each colour moves on its own: no two share the same move.
    expect(new Set(moves.map(([dx, dy]) => `${dx!.toFixed(4)},${dy!.toFixed(4)}`)).size).toBe(moves.length);
    moves.forEach(([dx, dy]) => expect(Math.hypot(dx!, dy!)).toBeLessThanOrEqual(2 * 0.08 * 0.6 + 1e-9));
  });

  it("orbits toward the middle when the light sits on the left", () => {
    const left = { ...LIGHT, "light.aim": { spread: 50, x: 0.15, y: 0.4 }, "motion.path": "orbit" };
    expect(aimAt(left, 0.5).x).toBeGreaterThan(0.15);
  });

  it("moves the palette's places together in the Glass style, and Breathe spreads them", () => {
    const sway = motionValues({ ...GLASS, "motion.path": "sway" }, 0.25)["palette.positions"] as {
      x: number;
      y: number;
    }[];
    const shift = sway[0]!.x - GLASS["palette.positions"][0].x;
    expect(shift).toBeGreaterThan(0);
    sway.forEach((p, i) => {
      expect(p.x - GLASS["palette.positions"][i]!.x).toBeCloseTo(shift, 9);
      expect(p.y).toBe(GLASS["palette.positions"][i]!.y);
    });

    const breathe = motionValues({ ...GLASS, "motion.path": "breathe" }, 0.5)["palette.positions"] as {
      x: number;
    }[];
    const spread = (xs: readonly { x: number }[]) =>
      Math.max(...xs.map((p) => p.x)) - Math.min(...xs.map((p) => p.x));
    expect(spread(breathe)).toBeGreaterThan(spread(GLASS["palette.positions"]));
  });

  it("changes only the light and the palette places, never the glass, title or colours", () => {
    const values = {
      ...LIGHT,
      "glass.ribs": 24,
      "motion.path": "orbit",
      "palette.stops": ["#000000", "#ffffff"],
      "title.phrase": "Hold still",
    };
    const moved = motionValues(values, 0.4);
    const changed = Object.keys(moved).filter(
      (key) => JSON.stringify(moved[key]) !== JSON.stringify((values as Record<string, unknown>)[key]),
    );
    expect(changed).toEqual(["light.aim"]);
  });

  it("runs the same path a whole number of times per loop with Laps", () => {
    for (const style of [LIGHT, GLASS]) {
      for (const { value: path } of MOTION_PATH_OPTIONS) {
        const base = { ...style, "motion.path": path, "motion.speed": 40 };
        for (const p of [0, 0.1, 0.25, 0.4]) {
          const one = { ...base, "motion.laps": "1" };
          const two = { ...base, "motion.laps": "2" };
          // 1x is the motion without Laps.
          expect(motionValues(one, p)["light.aim"]).toEqual(motionValues(base, p)["light.aim"]);
          expect(motionValues(one, p)["palette.positions"]).toEqual(motionValues(base, p)["palette.positions"]);
          // 2x at p is 1x at 2p.
          expect(motionValues(two, p)["light.aim"]).toEqual(motionValues(one, 2 * p)["light.aim"]);
          expect(motionValues(two, p)["palette.positions"]).toEqual(motionValues(one, 2 * p)["palette.positions"]);
        }
        for (const laps of ["1", "2", "3", "4"]) {
          const values = { ...base, "motion.laps": laps };
          // Whole laps: the last frame stitches to the first.
          expect(motionValues(values, 1)).toEqual(motionValues(values, 0));
        }
      }
    }
    // Speed 0 stays still at any Laps.
    const still = { ...LIGHT, "motion.laps": "4", "motion.speed": 0 };
    expect(motionValues(still, 0.3)).toBe(still);
  });

  it("declares the Motion controls and a playback timeline that opens at the loop length", () => {
    const text = JSON.stringify(appSchema);
    for (const target of ["motion.path", "motion.speed", "motion.laps"]) {
      expect(text).toContain(`"target":"${target}"`);
    }
    expect(text).not.toContain('"target":"motion.enabled"');
    expect(text).not.toContain('"target":"motion.travel"');
    expect(appSchema.panels.timeline).toMatchObject({
      defaultDurationSeconds: MOTION_LOOP_SECONDS,
      mode: "playback",
    });
    const modules = appSchema.modulePlan.modules.map(({ id }) => id);
    expect(modules).toContain("timeline");
    expect(modules).toContain("video-export");
  });
});
