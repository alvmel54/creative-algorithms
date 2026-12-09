import { describe, expect, it } from "vitest";

import { GLASS_DEFAULT_POSITIONS, readGlassParams } from "./glass-params";
import { shufflePaletteValues } from "./palette-shuffle";

function makeRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const extracted = {
  "palette.positions": [
    { weight: 1, x: 0.5, y: 0.5 },
    { weight: 0.8, x: 0.4, y: 0.6 },
    { weight: 0.6, x: 0.7, y: 0.5 },
    { weight: 0.4, x: 0.3, y: 0.4 },
    { weight: 0.3, x: 0.3, y: 0.2 },
    { weight: 0.25, x: 0.7, y: 0.6 },
  ],
  "palette.stops": ["#05161B", "#442F66", "#2E877C", "#7C75CA", "#EC7EF9", "#7AF2E5"],
};

describe("palette randomize", () => {
  it("moves colours to other places on the grid", () => {
    const values = shufflePaletteValues(extracted, makeRng(3));
    // Only positions move; the colours and their order are Extract's.
    expect(Object.keys(values)).toEqual(["palette.positions"]);
    const moved = values["palette.positions"] as { x: number; y: number }[];
    const place = ({ x, y }: { x: number; y: number }) => `${x},${y}`;
    expect(moved.map(place).sort()).toEqual(extracted["palette.positions"].map(place).sort());
    expect(moved.map(place)).not.toEqual(extracted["palette.positions"].map(place));
  });

  it("keeps each colour's measured share of area", () => {
    for (const seed of [1, 7, 42]) {
      const values = shufflePaletteValues(extracted, makeRng(seed));
      const params = readGlassParams({ ...extracted, ...values });
      expect(params.weights).toEqual(extracted["palette.positions"].map((p) => p.weight));
    }
  });

  it("works on an unweighted palette", () => {
    const plain = { "palette.stops": ["#01040E", "#0B2A6B", "#2E6FE0", "#A8D0FF"] };
    const values = shufflePaletteValues(plain, makeRng(5));
    const moved = values["palette.positions"] as { weight: number; x: number; y: number }[];
    expect(moved.map((p) => p.weight)).toEqual([1, 1, 1, 1]);
    const place = ({ x, y }: { x: number; y: number }) => `${x},${y}`;
    expect(moved.map(place).sort()).toEqual(GLASS_DEFAULT_POSITIONS.map(place).sort());
  });
});
