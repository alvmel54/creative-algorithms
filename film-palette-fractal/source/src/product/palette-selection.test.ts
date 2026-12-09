import { describe, expect, it } from "vitest";

import {
  largestStop,
  STOP_WEIGHT,
  stopShare,
  withAddedStop,
  withoutStop,
  withStopShare,
} from "./palette-selection";

const values = {
  "palette.positions": [
    { weight: 2, x: 0.1, y: 0.1 },
    { weight: 1, x: 0.5, y: 0.5 },
    { weight: 0.5, x: 0.9, y: 0.9 },
  ],
  "palette.stops": ["#111111", "#FF0066", "#EEEEEE"],
};

describe("palette stop editing", () => {
  it("removes the chosen colour with its place and weight, not the last one", () => {
    expect(withoutStop(values, 1)).toEqual({
      "palette.positions": [
        { weight: 2, x: 0.1, y: 0.1 },
        { weight: 0.5, x: 0.9, y: 0.9 },
      ],
      "palette.stops": ["#111111", "#EEEEEE"],
    });
  });

  it("keeps at least two colours", () => {
    const two = withoutStop(values, 0)!;
    expect(withoutStop(two, 0)).toBeNull();
    expect(withoutStop(values, 7)).toBeNull();
  });

  it("adds a white stop with weight 1 in the centre and keeps the others as they are", () => {
    const added = withAddedStop(values)!;
    expect(added["palette.stops"]).toEqual(["#111111", "#FF0066", "#EEEEEE", "#FFFFFF"]);
    const positions = added["palette.positions"] as { weight: number }[];
    expect(positions).toHaveLength(4);
    expect(positions.slice(0, 3)).toEqual(values["palette.positions"]);
    expect(positions[3]!.weight).toBe(1);
    // The new colour lands in the centre of the pad.
    expect(positions[3]).toMatchObject({ x: 0.5, y: 0.5 });
  });

  it("stops adding at ten colours", () => {
    const ten = { "palette.stops": Array.from({ length: 10 }, () => "#808080") };
    expect(withAddedStop(ten)).toBeNull();
  });

  it("selects the largest color when none is picked", () => {
    expect(largestStop([2, 1, 0.5])).toBe(0);
    expect(largestStop([0.5, 3, 3])).toBe(1);
    expect(largestStop([])).toBeNull();
  });

  it("sets a color's share from the % field and leaves the others as they are", () => {
    // Weights 2 / 1 / 0.5: the first color covers 2 / 3.5 = 57%.
    expect(stopShare([2, 1, 0.5], 0)).toBe(57);
    const next = withStopShare(values, 1, 30)!;
    const entries = next["palette.positions"] as { weight: number; x: number; y: number }[];
    const weights = entries.map((entry) => entry.weight);
    expect(stopShare(weights, 1)).toBe(30);
    expect(weights[0]).toBe(2);
    expect(weights[2]).toBe(0.5);
    // Places stay; only the weight moves, and the colors are not touched.
    expect(entries[1]).toMatchObject({ x: 0.5, y: 0.5 });
    expect(next["palette.stops"]).toBeUndefined();
  });

  it("reaches a share past the knob's range by scaling the other colors together", () => {
    // Five colors at weight 1.5: a color alone at 4 tops out at 4 / 10 = 40%.
    const many = {
      "palette.positions": [1.5, 1.5, 1.5, 1.5, 1.5].map((weight, i) => ({ weight, x: i / 5, y: 0.5 })),
      "palette.stops": ["#111111", "#222222", "#333333", "#444444", "#555555"],
    };
    const next = withStopShare(many, 0, 70)!;
    const weights = (next["palette.positions"] as { weight: number }[]).map((entry) => entry.weight);
    expect(weights[0]).toBe(STOP_WEIGHT.max);
    expect(stopShare(weights, 0)).toBe(70);
    // The others keep their proportions to each other.
    expect(new Set(weights.slice(1).map((w) => w.toFixed(9))).size).toBe(1);
    // Low shares the same way: the color at the bottom of the range, the others grow.
    const low = withStopShare({ ...many, "palette.positions": [0.06, 0.06, 0.06, 0.06, 0.06].map((weight, i) => ({ weight, x: i / 5, y: 0.5 })) }, 0, 2)!;
    const lowWeights = (low["palette.positions"] as { weight: number }[]).map((entry) => entry.weight);
    expect(lowWeights[0]).toBe(STOP_WEIGHT.min);
    expect(stopShare(lowWeights, 0)).toBe(2);
  });

  it("keeps every weight inside the knob's range", () => {
    const most = withStopShare(values, 2, 99)!;
    const weights = (most["palette.positions"] as { weight: number }[]).map((entry) => entry.weight);
    expect(weights[2]).toBe(STOP_WEIGHT.max);
    for (const weight of weights) {
      expect(weight).toBeGreaterThanOrEqual(STOP_WEIGHT.min);
      expect(weight).toBeLessThanOrEqual(STOP_WEIGHT.max);
    }
    // The others cannot go below the range, so 99% lands as close as it can.
    expect(stopShare(weights, 2)).toBeGreaterThanOrEqual(97);
    expect(withStopShare(values, 5, 30)).toBeNull();
    expect(withStopShare(values, 0, Number.NaN)).toBeNull();
  });
});
