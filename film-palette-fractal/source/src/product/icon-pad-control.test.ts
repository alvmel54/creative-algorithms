import { describe, expect, it } from "vitest";

import { readIconSettings } from "./icon-mask";
import { iconPadCircle, iconPositionValue, resizedIconSize } from "./icon-pad-control";

describe("icon pad", () => {
  it("moves and sizes the icon from the pad", () => {
    // Moving: a pad point (0..1, y down) is stored as -1..1 text and read back.
    const stored = iconPositionValue(0.75, 0.25);
    expect(stored).toEqual({ x: "0.500", y: "-0.500" });
    expect(readIconSettings({ "icon.position": stored })).toMatchObject({ x: 0.75, y: 0.25 });
    // Off the pad clamps to the frame's edge.
    expect(iconPositionValue(1.4, -0.2)).toEqual({ x: "1.000", y: "-1.000" });
    // Double-click re-centres.
    expect(iconPositionValue(0.5, 0.5)).toEqual({ x: "0.000", y: "0.000" });

    // Sizing: the knob scales the size by how far it moved from the centre,
    // within Icon size's 10 to 300%.
    expect(resizedIconSize(55, 100, 200)).toBe(110);
    expect(resizedIconSize(55, 100, 50)).toBe(28);
    expect(resizedIconSize(200, 100, 400)).toBe(300);
    expect(resizedIconSize(55, 100, 0)).toBe(10);
  });

  it("draws the icon as a round circle as tall as the icon, in every format", () => {
    for (const aspect of [16 / 9, 1, 4 / 5, 9 / 16]) {
      const settings = readIconSettings({ "icon.position": { x: "0.2", y: "-0.4" }, "icon.size": 80 });
      const circle = iconPadCircle(settings, aspect);
      // Centred on the icon.
      expect(circle.x).toBeCloseTo(0.6, 9);
      expect(circle.y).toBeCloseTo(0.3, 9);
      // Diameter = Icon size of the short side, measured in frame heights.
      expect(circle.ry * 2).toBeCloseTo(0.8 * Math.min(aspect, 1), 9);
      // Round on screen: the same length across, in frame widths.
      expect(circle.rx * aspect).toBeCloseTo(circle.ry, 9);
      // The knob sits on the right edge.
      expect(circle.knob).toEqual({ x: circle.x + circle.rx, y: circle.y });
    }
  });
});
