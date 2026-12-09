import { describe, expect, it } from "vitest";

import { GLASS_SHAPE_ORIGIN, readGlassParams } from "./glass-params";
import { GLASS_SHAPE_RIB_FIELDS } from "./glass-shader";

describe("radial and concentric glass", () => {
  it("start in the top-right corner, whatever the palette's places", () => {
    expect(GLASS_SHAPE_ORIGIN).toEqual({ x: 1, y: 0 });
    for (const positions of [
      [{ weight: 1, x: 0.85, y: 0.85 }, { weight: 1, x: 0.2, y: 0.2 }],
      [{ weight: 2, x: 0.1, y: 0.9 }, { weight: 1, x: 0.5, y: 0.5 }],
    ]) {
      const params = readGlassParams({ "palette.positions": positions, "palette.stops": ["#000000", "#FFFFFF"] });
      expect(params.shapeOrigin).toEqual({ x: 1, y: 0 });
    }
  });

  it("give the same rib thickness as Vertical at the same Slats", () => {
    // Vertical counts Slats ribs across one frame width (t = uv.x).
    expect(GLASS_SHAPE_RIB_FIELDS.vertical).toContain("t = uv.x;");
    // Concentric measures the radius in frame widths, y in the same unit, so
    // a ring is one frame width over Slats, round in every format.
    expect(GLASS_SHAPE_RIB_FIELDS.concentric).toContain("vec2 mc = vec2(1.0, 1.0 / uAspect);");
    expect(GLASS_SHAPE_RIB_FIELDS.concentric).toContain("t = radc;");
    // Radial counts the angle in quarter turns: Slats rays across the 90
    // degrees the frame shows from its corner, evenly spaced in pixels.
    expect(GLASS_SHAPE_RIB_FIELDS.radial).toContain("vec2 mr = vec2(1.0, 1.0 / uAspect);");
    expect(GLASS_SHAPE_RIB_FIELDS.radial).toContain("float quarter = 0.25 * TAU;");
    expect(GLASS_SHAPE_RIB_FIELDS.radial).toContain("t = atan(rr.y, rr.x) / quarter;");
  });
});
