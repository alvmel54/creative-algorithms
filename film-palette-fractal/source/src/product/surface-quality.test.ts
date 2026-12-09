import { describe, expect, it } from "vitest";

import { appSchema } from "@/app/app-schema";

import { readGlassParams } from "./glass-params";
import { glassFragmentShader } from "./glass-shader";
import { readLightSettings } from "./light-field";

const main = glassFragmentShader.slice(glassFragmentShader.indexOf("void main()"));

describe("surface quality pass", () => {
  it("keeps every quality control off by default", () => {
    const params = readGlassParams({});
    expect(params.ribEdge).toBe(0);
    expect(params.softness).toBe(0);
    expect(params.depth).toBe(0);
    expect(params.surfaceGrain).toBe(0);
    // Off means untouched: the finish returns the colour as it came.
    expect(glassFragmentShader).toContain("if (uDepth <= 0.0 && uSurfaceGrain <= 0.0) { return col; }");
    expect(glassFragmentShader).toContain("int taps = uSoftness > 0.0 ? (split ? 6 : 10) : 1;");
  });

  it("draws a fine bright line on the rib edge at Rib edge 100%, a mix in between", () => {
    expect(readGlassParams({ "glass.ribEdge": 100 }).ribEdge).toBe(1);
    expect(readGlassParams({ "glass.ribEdge": 0 }).ribEdge).toBe(0);
    expect(readGlassParams({ "glass.ribEdge": 35 }).ribEdge).toBeCloseTo(0.35, 10);
    expect(readGlassParams({ "glass.ribEdge": "light" }).ribEdge).toBe(0);
    // Light edge: the line sits where the lens is steepest (|u| near 1),
    // brighter on the lit side, and only shades lightly next to it.
    expect(main).toContain("if (uRibEdge >= 1.0) {");
    expect(main).toContain("} else if (uRibEdge <= 0.0) {");
    expect(main).toContain("col = mix(darkEdge, lightEdge, uRibEdge);");
    expect(main).toContain("float line = smoothstep(0.93, 1.0, u) + 0.35 * smoothstep(0.96, 1.0, -u);");
    // Dark edge is the seam as before.
    expect(main).toContain("col *= mix(1.0, seam, 0.25 + 0.75 * uAmount);");
    // The glass model is unchanged: refraction stays along the rib normal.
    expect(main).toContain("vec2 base = uv + dir * ((centerG - t) / glen + bend * reach);");
  });

  it("darkens or clears the joint between ribs with Seam darkness", () => {
    // 100% is the original shade, so saved work looks the same.
    expect(readGlassParams({}).seam).toBe(1);
    expect(readGlassParams({ "glass.seam": 0 }).seam).toBe(0);
    expect(readGlassParams({ "glass.seam": 200 }).seam).toBe(2);
    expect(readGlassParams({ "glass.seam": 500 }).seam).toBe(2);
    // It scales the shade in both rib edges, capped short of black.
    expect(main).toContain("float seam = mix(1.0, 0.46, min(edge * uSeam, 1.85));");
    expect(main).toContain("col *= mix(1.0, mix(1.0, 0.82, edge * uSeam), 0.25 + 0.75 * uAmount);");
  });

  it("softens the scene behind the glass with Softness", () => {
    expect(readGlassParams({ "glass.softness": 70 }).softness).toBeCloseTo(0.7, 6);
    expect(readGlassParams({ "glass.softness": 300 }).softness).toBe(1);
    // A centre sample plus a round disc, one backdrop call in one loop so the
    // shader compiles one copy of the scene.
    expect(glassFragmentShader).toContain("offset = vec2(cos(angle) * r / uAspect, sin(angle) * r);");
    expect(glassFragmentShader.match(/backdrop\(/g)).toHaveLength(2);
  });

  it("sinks the darks and gathers a light core with Depth", () => {
    expect(readGlassParams({ "surface.depth": 55 }).depth).toBeCloseTo(0.55, 6);
    // Depth works on lightness and keeps the colour's own proportions.
    expect(glassFragmentShader).toContain("float curved = pow(bright, 1.0 + 2.0 * uDepth) * (1.0 + 0.15 * uDepth);");
    expect(glassFragmentShader).toContain("c *= curved / bright;");
    // Every output path gets the same finish, in both styles.
    expect(main.match(/finishSurface\(/g)).toHaveLength(3);
  });

  it("drives both styles' grain from the one Grain control", () => {
    expect(readGlassParams({ "surface.grain": 50 }).surfaceGrain).toBeCloseTo(0.06, 6);
    // Light keeps its own grain on the light, read from the same value.
    expect(readGlassParams({ "style.mode": "light", "surface.grain": 50 }).surfaceGrain).toBe(0);
    expect(readLightSettings({ "surface.grain": 50 }).grain).toBeCloseTo(0.5, 6);
    expect(readLightSettings({}).grain).toBe(0);
    expect(glassFragmentShader).toContain("vec2 cell = floor(vec2(uv.x * uAspect, uv.y) / sqrt(uAspect) * 900.0);");
    // One Grain in the panel, in Finish, for both styles; the Surface looks are gone.
    const sections = appSchema.panels.controls?.sections ?? [];
    const grains = sections.flatMap((section) =>
      Object.values(section.controls).filter((control) => control.label === "Grain" || control.label === "Film grain"),
    );
    expect(grains).toHaveLength(1);
    expect(grains[0]?.target).toBe("surface.grain");
    expect(grains[0]?.applicability).toMatchObject({ mode: "always" });
    const targets = sections.flatMap((section) => Object.values(section.controls).map((control) => control.target));
    expect(targets).not.toContain("surface.look");
    expect(targets).not.toContain("light.grain");
  });
});
