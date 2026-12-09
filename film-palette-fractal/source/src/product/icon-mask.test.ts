import { describe, expect, it } from "vitest";

import type { ToolcraftMediaAsset } from "@/toolcraft/runtime";

import { readGlassParams } from "./glass-params";
import { glassFragmentShader } from "./glass-shader";
import {
  ICON_TARGET,
  iconRect,
  readIconAsset,
  readIconSettings,
  silhouetteFromPixels,
  turnedSize,
} from "./icon-mask";

const main = glassFragmentShader.slice(glassFragmentShader.indexOf("void main()"));

describe("series icon behind the glass", () => {
  it("reads the newest ready icon upload", () => {
    const asset = (id: string, lifecycle: string, sourceTarget = ICON_TARGET) =>
      ({ assetKind: "image", id, lifecycle, resourceRef: `ref-${id}`, sourceTarget }) as unknown as ToolcraftMediaAsset;
    expect(readIconAsset({ mediaAssets: [] })).toBeNull();
    expect(
      readIconAsset({
        mediaAssets: [asset("a", "ready"), asset("b", "ready"), asset("c", "pending"), asset("d", "ready", "title.logo")],
      })?.id,
    ).toBe("b");
  });

  it("draws the icon inside the scene the glass refracts", () => {
    // The glass samples the backdrop at the refracted point, and the icon is
    // part of the backdrop, so the ribs break it like any other part of the
    // scene; the glass model itself is untouched.
    expect(glassFragmentShader).toContain("if (uStyle == 1) { return withIcon(lightAt(uv, grain), uv); }");
    expect(glassFragmentShader).toContain("return withIcon(field(uv), uv);");
    expect(main).toContain("vec2 base = uv + dir * ((centerG - t) / glen + bend * reach);");
    // Without glass it is still there, unbroken.
    expect(main).toContain("finishSurface(withIcon(lightField(uv), uv), uv)");
    expect(main).toContain("finishSurface(withIcon(field(uv), uv), uv)");
    // Off when there is no icon.
    expect(glassFragmentShader).toContain("if (uIconOn == 0) { return col; }");
  });

  it("blocks the light in Shadow mode and glows in Light mode", () => {
    expect(readIconSettings({}).mode).toBe(0);
    expect(readIconSettings({ "icon.mode": "light" }).mode).toBe(1);
    expect(glassFragmentShader).toContain("return col * (1.0 - cover);");
    expect(glassFragmentShader).toContain("if (uIconMode == 1) { return 1.0 - (1.0 - col) * (1.0 - uIconLight * cover); }");
    // Light mode glows in the palette's most vivid colour, lifted.
    const params = readGlassParams({ "palette.stops": ["#101010", "#FF0066", "#808080"] });
    expect(params.iconLight[0]).toBeCloseTo(1, 5);
    expect(params.iconLight[1]).toBeCloseTo(2 / 3, 5);
  });

  it("sets opacity and edge softness from the panel", () => {
    expect(readIconSettings({}).opacity).toBeCloseTo(0.7, 6);
    expect(readIconSettings({ "icon.presence": 0 }).opacity).toBe(0);
    expect(readIconSettings({ "icon.softness": 100 }).softness).toBe(1);
    // Size runs past the canvas, up to three times the short side, to bleed.
    expect(readIconSettings({ "icon.size": 300 }).size).toBe(3);
    expect(readIconSettings({ "icon.size": 900 }).size).toBe(3);
    expect(readIconSettings({ "icon.softness": -5 }).softness).toBe(0);
    expect(glassFragmentShader).toContain("float cover = texture2D(uIcon, q).r * uIconOpacity;");
  });

  it("sizes the icon from the short side and keeps its proportions in every format", () => {
    const mask = { aspect: 0.8, scale: 1 };
    for (const frameAspect of [9 / 16, 4 / 5, 1, 16 / 9]) {
      const rect = iconRect(readIconSettings({ "icon.size": 50 }), mask, frameAspect);
      // Height in pixels over the short side in pixels, for a frame 1000 tall.
      const short = Math.min(frameAspect, 1) * 1000;
      expect((rect.halfHeight * 2 * 1000) / short).toBeCloseTo(0.5, 6);
      // Width over height in pixels is the icon's own.
      expect((rect.halfWidth * frameAspect) / rect.halfHeight).toBeCloseTo(0.8, 6);
    }
  });

  it("moves the icon with the position pad", () => {
    expect(readIconSettings({})).toMatchObject({ x: 0.5, y: 0.5 });
    // The pad stores text from -1 to 1, y down.
    expect(readIconSettings({ "icon.position": { x: "0.50", y: "-1.00" } })).toMatchObject({ x: 0.75, y: 0 });
    expect(readIconSettings({ "icon.position": { x: "9", y: "nope" } })).toMatchObject({ x: 1, y: 0.5 });
  });

  it("uses the icon's transparency, or keys out a plain background", () => {
    // Two pixels with transparency: the alpha is the silhouette.
    const clear = new Uint8ClampedArray([0, 0, 0, 0, 200, 150, 90, 255]);
    expect([...silhouetteFromPixels(clear)]).toEqual([0, 255]);
    // An opaque icon on white: the corner colour becomes empty.
    const opaque = new Uint8ClampedArray([255, 255, 255, 255, 255, 255, 255, 255, 120, 70, 30, 255]);
    expect([...silhouetteFromPixels(opaque)]).toEqual([0, 0, 255]);
  });

  it("turns with the thumbnail's rotation", () => {
    expect(turnedSize(300, 100, undefined)).toEqual({ height: 100, width: 300 });
    expect(turnedSize(300, 100, { rotationDeg: 90 })).toEqual({ height: 300, width: 100 });
    expect(turnedSize(300, 100, { rotationDeg: 180, flipHorizontal: true })).toEqual({ height: 100, width: 300 });
  });
});
