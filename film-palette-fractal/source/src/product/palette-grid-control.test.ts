import { describe, expect, it } from "vitest";

import { dotSize, weightForDot } from "./palette-grid-control";

describe("palette grid dots", () => {
  it("sizes a dot so its area follows the colour's weight", () => {
    // Area ∝ weight: four times the weight, twice the drawn diameter above the base.
    expect(dotSize(4) - 6).toBeCloseTo(2 * (dotSize(1) - 6), 6);
    expect(dotSize(1)).toBe(22);
  });

  it("turns a resized dot back into the weight it shows", () => {
    for (const weight of [0.1, 0.5, 1, 2, 3.5]) {
      expect(weightForDot(dotSize(weight))).toBeCloseTo(weight, 6);
    }
    // Out-of-range sizes clamp to the weights the pad allows.
    expect(weightForDot(0)).toBe(0.05);
    expect(weightForDot(500)).toBe(4);
  });
});
