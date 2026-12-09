import { describe, expect, it } from "vitest";

import {
  GLASS_BLEND_OPTIONS,
  GLASS_DEFAULT_POSITIONS,
  GLASS_DEFAULT_STOPS,
  adjustStopColor,
  readGlassParams,
  readGlassStopPositions,
  readGlassStopWeights,
} from "@/product/glass-params";
import { glassRendererPipeline } from "@/product/glass-pipeline";
import {
  GLASS_MAX_STOPS,
  GLASS_SHAPE_IDS,
  GLASS_SHAPE_INDEX,
  GLASS_SHAPE_RIB_FIELDS,
  glassFragmentShader,
} from "@/product/glass-shader";
import { glassSceneBoundsProvider } from "@/product/glass-export";

import { appAcceptance } from "./app-acceptance";
import { appPerformance } from "./app-performance";
import { appSchema } from "./app-schema";

function sectionControls(sectionId: string) {
  const section = (appSchema.panels.controls?.sections ?? []).find(
    (candidate) => candidate.id === sectionId,
  );
  if (!section) throw new Error(`Missing section ${sectionId}.`);
  return section.controls;
}

function controlByTarget(target: string) {
  for (const section of appSchema.panels.controls?.sections ?? []) {
    for (const control of Object.values(section.controls)) {
      if (control.target === target) return control;
    }
  }
  throw new Error(`Missing control for ${target}.`);
}

const defaultValues: Record<string, unknown> = {
  "glass.amount": 60,
  "glass.enabled": true,
  "glass.glare": 63,
  "glass.glareBlend": "overlay",
  "glass.iridescence": 0,
  "glass.sharpness": 100,
  "glass.shape": "vertical",
  "glass.shapeAngle": 35,
  "glass.shapeFlow": 40,
  "glass.slats": 53,
  "palette.brightness": 100,
  "palette.positions": GLASS_DEFAULT_POSITIONS.map((point) => ({ ...point })),
  "palette.saturation": 100,
  "palette.stops": [...GLASS_DEFAULT_STOPS],
};

describe("fractal glass palette", () => {
  it("keeps one shared position per palette stop", () => {
    const positions = readGlassStopPositions(defaultValues);
    expect(positions).toHaveLength(4);
    expect(new Set(positions.map((point) => `${point.x},${point.y}`)).size).toBe(4);

    const moved = readGlassStopPositions({
      ...defaultValues,
      "palette.positions": [
        { x: 0.1, y: 0.2 },
        ...GLASS_DEFAULT_POSITIONS.slice(1),
      ],
    });
    expect(moved[0]).toEqual({ x: 0.1, y: 0.2 });
    expect(moved[1]).toEqual(GLASS_DEFAULT_POSITIONS[1]);
  });

  it("grows and shrinks the palette stop collection", () => {
    const stops = controlByTarget("palette.stops");
    expect(stops.type).toBe("paletteStopList");

    const three = readGlassParams({
      ...defaultValues,
      "palette.stops": GLASS_DEFAULT_STOPS.slice(0, 3),
    });
    expect(three.colors).toHaveLength(3);
    expect(three.positions).toHaveLength(3);
  });

  it("scales resolved stop colours by brightness", () => {
    const dim = adjustStopColor("#808080", 0.5, 1);
    const bright = adjustStopColor("#808080", 1.5, 1);
    expect(bright[0]).toBeGreaterThan(dim[0]);
    expect(readGlassParams({ ...defaultValues, "palette.brightness": 0 }).colors[2]).toEqual([
      0, 0, 0,
    ]);
  });

  it("scales resolved stop colours by saturation", () => {
    const grey = adjustStopColor("#FF0000", 1, 0);
    expect(grey[0]).toBeCloseTo(grey[1], 5);
    expect(grey[1]).toBeCloseTo(grey[2], 5);

    const saturated = adjustStopColor("#FF0000", 1, 1);
    expect(saturated[0]).toBeGreaterThan(saturated[2]);
  });
});

describe("fractal glass stop weights", () => {
  /**
   * CPU model of the shader's field() dominance: which stop has the largest
   * weight^2 / d^4 term at each cell. Mirrors the GLSL line asserted below.
   */
  function dominantArea(
    stops: readonly { weight: number; x: number; y: number }[],
  ): number[] {
    const n = 160;
    const counts = stops.map(() => 0);
    for (let j = 0; j < n; j += 1) {
      for (let i = 0; i < n; i += 1) {
        const px = (i + 0.5) / n;
        const py = (j + 0.5) / n;
        let best = 0;
        let bestW = -1;
        stops.forEach((stop, index) => {
          const d2 = (px - stop.x) ** 2 + (py - stop.y) ** 2 + 2e-4;
          const w = (stop.weight * stop.weight) / (d2 * d2);
          if (w > bestW) {
            bestW = w;
            best = index;
          }
        });
        counts[best]! += 1;
      }
    }
    return counts.map((count) => count / (n * n));
  }

  it("raises the stop cap to ten with one weight per stop", () => {
    expect(GLASS_MAX_STOPS).toBe(10);
    expect(glassFragmentShader).toContain("uniform float uStopWeight[10];");
    expect(glassFragmentShader).toContain("uniform vec3 uStopColor[10];");

    const ten = Array.from({ length: 10 }, (_, index) =>
      `#${(index * 25).toString(16).padStart(2, "0")}8040`.toUpperCase(),
    );
    const params = readGlassParams({ ...defaultValues, "palette.stops": ten });
    expect(params.colors).toHaveLength(10);
    expect(params.weights).toEqual(Array(10).fill(1));
    // Stops added past the stored positions never stack on one another.
    expect(new Set(params.positions.map((p) => `${p.x},${p.y}`)).size).toBe(10);
  });

  it("keeps unweighted palettes on equal unit weights", () => {
    // Weight 1 multiplies the inverse-distance term by exactly 1.0, so a
    // palette written without weights renders as the unweighted field did.
    // The pixel-level proof is the before/after render hash comparison
    // recorded in the worklog (film-palette-001).
    expect(glassFragmentShader).toContain("float w = (k * k) / (dist2 * dist2);");
    const params = readGlassParams(defaultValues);
    expect(params.weights).toEqual([1, 1, 1, 1]);
    expect(params.positions).toEqual(GLASS_DEFAULT_POSITIONS);
    expect(readGlassStopWeights(defaultValues)).toEqual([1, 1, 1, 1]);
  });

  it("gives a heavier stop more of the field", () => {
    const stops = [
      { weight: 1, x: 0.3, y: 0.5 },
      { weight: 1, x: 0.7, y: 0.5 },
    ];
    const even = dominantArea(stops);
    expect(even[0]).toBeCloseTo(0.5, 2);

    // Squared weight makes area grow linearly with weight between two stops:
    // the boundary circle has radius proportional to sqrt(weight).
    const heavy = dominantArea([{ ...stops[0]!, weight: 2 }, stops[1]!]);
    expect(heavy[0]).toBeGreaterThan(0.6);

    const read = readGlassParams({
      ...defaultValues,
      "palette.positions": [
        { weight: 2, x: 0.1, y: 0.2 },
        ...GLASS_DEFAULT_POSITIONS.slice(1),
      ],
    });
    expect(read.weights).toEqual([2, 1, 1, 1]);
    expect(read.positions[0]).toEqual({ x: 0.1, y: 0.2 });
  });
});

describe("fractal glass surface", () => {
  it("selects the flat field when glass is off", () => {
    expect(readGlassParams({ ...defaultValues, "glass.enabled": false }).glassEnabled).toBe(
      false,
    );
    expect(glassFragmentShader).toContain("if (uGlass < 0.5)");

    for (const [controlId, control] of Object.entries(sectionControls("glass"))) {
      // Style picks the backdrop and the Glass switch lays glass over it;
      // Looks and Depth work on any surface. Everything else in the section
      // follows one of them.
      if (["style", "enabled", "look", "depth"].includes(controlId)) continue;
      expect(control.applicability).toMatchObject({ mode: "conditional" });
    }
  });

  it("increases refraction and rib bend with glass amount", () => {
    expect(readGlassParams({ ...defaultValues, "glass.amount": 100 }).amount).toBe(1);
    expect(readGlassParams({ ...defaultValues, "glass.amount": 0 }).amount).toBe(0);
    // Amount widens the swath each rib refracts, from a true zero.
    expect(glassFragmentShader).toContain("float bend = mix(u, lens, uAmount);");
    // One rib expressed in uv length plus a constant uv reach, so Amount 0 is
    // an exact no-op and the same Amount means the same distance in any shape.
    expect(glassFragmentShader).toContain(
      "float reach = halfW / glen + uAmount * 0.28;",
    );
  });

  it("keeps rib centre lines straight so Amount cannot make them wavy", () => {
    // The vertical rib coordinate must depend on x alone. Any y term bends the
    // ribs themselves, which is the undulation bug rather than refraction.
    expect(GLASS_SHAPE_RIB_FIELDS.vertical).toContain("t = uv.x;");
    expect(GLASS_SHAPE_RIB_FIELDS.vertical).toContain("gt = vec2(1.0, 0.0);");
    expect(GLASS_SHAPE_RIB_FIELDS.vertical).not.toContain("uv.y");
    expect(glassFragmentShader).not.toContain("meander");
    // Refraction runs along the rib normal and along nothing else, so a
    // cylindrical lens cannot displace a sample along its own axis.
    expect(glassFragmentShader).toContain(
      "vec2 base = uv + dir * ((centerG - t) / glen + bend * reach);",
    );
  });

  it("divides the artwork into the requested slat count", () => {
    expect(readGlassParams({ ...defaultValues, "glass.slats": 12 }).slats).toBe(12);
    expect(readGlassParams({ ...defaultValues, "glass.slats": 999 }).slats).toBe(160);
    expect(glassFragmentShader).toContain("float sx = g * uSlats;");
    expect(glassFragmentShader).toContain("float g = warpX(t);");
  });

  it("separates channels when iridescence rises", () => {
    expect(readGlassParams({ ...defaultValues, "glass.iridescence": 100 }).iridescence).toBe(1);
    expect(glassFragmentShader).toContain("vec2 chroma = dir * (bend * disp);");
    expect(glassFragmentShader).toContain("vec3 spectrum = 0.5 + 0.5 * cos(");
    // The fringe tint is normalised to mean 1 so iridescence shifts hue
    // without dimming the artwork.
    expect(glassFragmentShader).toContain("tint /= max((tint.r + tint.g + tint.b) / 3.0");
  });

  it("steepens the lens profile with sharpness", () => {
    expect(readGlassParams({ ...defaultValues, "glass.sharpness": 0 }).sharpness).toBe(0);
    // Sharpness runs sub-linear -> super-linear: low spreads the refraction
    // across the rib (soft), high concentrates it at the edge (crisp).
    expect(glassFragmentShader).toContain("float power = mix(0.85, 2.6, uSharpness);");
    // The seam narrows as sharpness rises, so its exponent rises with it.
    expect(glassFragmentShader).toContain("mix(1.1, 3.4, uSharpness)");
  });

  it("scales the specular highlight with glare", () => {
    expect(readGlassParams({ ...defaultValues, "glass.glare": 100 }).glare).toBe(1);
    // A tight core plus a broad sheen, so the highlight is a visible band.
    expect(glassFragmentShader).toContain("float glare = (core + sheen) * vgrad * uGlare;");
  });

  it("composites the glare with the selected blend mode", () => {
    const indices = GLASS_BLEND_OPTIONS.map(
      (option) =>
        readGlassParams({ ...defaultValues, "glass.glareBlend": option.value })
          .glareBlend,
    );
    expect(new Set(indices).size).toBe(GLASS_BLEND_OPTIONS.length);
    expect(controlByTarget("glass.glareBlend")).toMatchObject({
      options: [...GLASS_BLEND_OPTIONS],
      type: "select",
    });
  });

  it("lays the ribs out with the selected shape", () => {
    const control = controlByTarget("glass.shape");
    expect(control.type).toBe("select");
    expect(control.options?.map((option) => option.value)).toEqual([
      ...GLASS_SHAPE_IDS,
    ]);

    for (const shape of GLASS_SHAPE_IDS) {
      expect(
        readGlassParams({ ...defaultValues, "glass.shape": shape }).shape,
      ).toBe(GLASS_SHAPE_INDEX[shape]);
      // Every shape supplies its own rib coordinate and gradient; the lens,
      // seam, dispersion, and glare math below them is shared.
      expect(GLASS_SHAPE_RIB_FIELDS[shape]).toContain("t =");
      expect(GLASS_SHAPE_RIB_FIELDS[shape]).toContain("gt =");
      expect(glassFragmentShader).toContain(GLASS_SHAPE_RIB_FIELDS[shape]);
    }

    // An unknown value falls back to the straight vertical layout.
    expect(
      readGlassParams({ ...defaultValues, "glass.shape": "spiral" }).shape,
    ).toBe(GLASS_SHAPE_INDEX.vertical);
    // Radial and concentric originate from the top-right corner (uv y down).
    expect(glassFragmentShader).toContain("uv - uShapeOrigin");
    expect(readGlassParams(defaultValues).shapeOrigin).toEqual({ x: 1, y: 0 });
  });

  it("tilts the diagonal ribs by the chosen angle", () => {
    const control = controlByTarget("glass.shapeAngle");
    expect(control).toMatchObject({ max: 180, min: 0, type: "slider" });
    expect(control.applicability).toMatchObject({
      all: expect.arrayContaining([
        { equals: "diagonal", target: "glass.shape" },
      ]),
      mode: "conditional",
    });

    const flat = readGlassParams({ ...defaultValues, "glass.shapeAngle": 0 });
    const tilted = readGlassParams({ ...defaultValues, "glass.shapeAngle": 90 });
    expect(flat.shapeAngle).toBeCloseTo(0, 6);
    expect(tilted.shapeAngle).toBeCloseTo(Math.PI / 2, 6);
    expect(GLASS_SHAPE_RIB_FIELDS.diagonal).toContain(
      "vec2 axis = vec2(cos(uShapeAngle), sin(uShapeAngle));",
    );
  });

  it("swings the wavy ribs by the chosen flow", () => {
    const control = controlByTarget("glass.shapeFlow");
    expect(control).toMatchObject({ max: 100, min: 0, type: "slider" });
    expect(control.applicability).toMatchObject({
      all: expect.arrayContaining([{ equals: "wavy", target: "glass.shape" }]),
      mode: "conditional",
    });

    expect(
      readGlassParams({ ...defaultValues, "glass.shapeFlow": 0 }).shapeFlow,
    ).toBe(0);
    expect(
      readGlassParams({ ...defaultValues, "glass.shapeFlow": 100 }).shapeFlow,
    ).toBe(1);
    // Wavy is the one shape whose centre lines curve, so the amplitude is
    // capped low enough that the ribs stay readable.
    expect(GLASS_SHAPE_RIB_FIELDS.wavy).toContain(
      "float amp = uShapeFlow * 0.035;",
    );
    // At full flow the steepest rib slope stays under a third.
    const amp = 0.035;
    const freq = 0.9 + 0.6;
    expect(amp * 2 * Math.PI * freq).toBeLessThan(0.35);
  });
});

describe("fractal glass output", () => {
  it("paints the whole frame itself, with no background or infinity toggle", () => {
    // The artwork is opaque edge to edge, so the runtime Background pair and
    // the Infinity canvas it enables are not offered.
    for (const target of ["export.includeBackground", "appearance.background"]) {
      expect(() => controlByTarget(target)).toThrow();
    }
    expect(glassFragmentShader).not.toContain("uBackground");
  });

  it("selects the requested still export format", () => {
    const row = appAcceptance.find((entry) => entry.id === "export.image.format");
    expect(row?.optionCoverage).toEqual(["png", "jpg"]);
  });

  it("selects the requested still export resolution", () => {
    const row = appAcceptance.find((entry) => entry.id === "export.image.resolution");
    expect(row?.optionCoverage).toEqual(["2k", "4k", "8k"]);
    expect(
      appPerformance.workloadEnvelope.dimensions.find(
        (dimension) => dimension.id === "export-edge",
      )?.batchMax,
    ).toBe(8192);
  });

  it("frames the artboard as one 16:9 product rect", () => {
    expect(appSchema.canvas.size).toEqual({ height: 1080, unit: "px", width: 1920 });
    const rects = glassSceneBoundsProvider({
      state: { canvas: { size: { height: 1080, unit: "px", width: 1920 } } },
    } as never);
    expect(rects).toEqual([{ height: 1080, width: 1920, x: -960, y: -540 }]);
  });

  it("keeps the selected render scale backing", () => {
    expect(appSchema.canvas.renderScale).toMatchObject({
      defaultValue: 2,
      enabled: true,
      max: 2,
      min: 1,
    });
    const row = appAcceptance.find((entry) => entry.id === "canvas.renderScale");
    expect(row?.renderScaleCoverage).toEqual({
      kind: "selected-backing-pixels",
      states: ["interaction", "playback", "steady"],
    });
  });

  it("exports the artwork as a PNG", () => {
    const row = appAcceptance.find((entry) => entry.id === "export.image");
    // The one footer row covers both artifacts: the still and the motion loop.
    expect(row?.exportArtifactCoverage).toEqual([
      "all-required-image-export-behavior",
      "all-required-video-export-behavior",
    ]);
    expect(row?.actionCoverage).toEqual(["export.png", "export.video"]);
  });

  it("selects the requested video export format", () => {
    const row = appAcceptance.find((entry) => entry.id === "export.video.format");
    const control = controlByTarget("export.video.format") as { options?: readonly { value: string }[] };
    expect(row?.optionCoverage).toEqual(control.options?.map((option) => option.value));
    expect(row?.optionCoverage).toEqual(["mp4", "webm"]);
  });

  it("selects the requested video export resolution", () => {
    const row = appAcceptance.find((entry) => entry.id === "export.video.resolution");
    const control = controlByTarget("export.video.resolution") as { options?: readonly { value: string }[] };
    expect(row?.optionCoverage).toEqual(control.options?.map((option) => option.value));
    expect(row?.optionCoverage).toEqual(["current", "4k"]);
  });

  it("declares production reload coverage for the glass schema", () => {
    const row = appAcceptance.find((entry) => entry.id === "persistence.reload");
    expect(row?.persistenceCoverage).toBe("reload");
  });
});

describe("fractal glass performance declarations", () => {
  const byId = (id: string) =>
    appPerformance.scenarios.find((scenario) => scenario.id === id);

  it("declares the initial render path for the glass shader", () => {
    expect(byId("performance.initial-render")?.interaction).toBe("initial-render");
  });

  it("declares the continuous control drag path for the glass shader", () => {
    expect(byId("performance.control-drag")?.interaction).toBe("control-drag");
  });

  it("declares the discrete control change path for the glass shader", () => {
    expect(byId("performance.control-change")?.interaction).toBe("control-change");
  });

  it("declares that viewport drag does not invalidate the glass shader", () => {
    const invalidation = glassRendererPipeline.interactionInvalidation.find(
      (entry) => entry.interaction === "viewport-drag",
    );
    expect(invalidation?.invalidates).toEqual([]);
    expect(invalidation?.mustNotInvalidate).toEqual(["glass-shade"]);
  });

  it("declares that viewport zoom does not invalidate the glass shader", () => {
    const invalidation = glassRendererPipeline.interactionInvalidation.find(
      (entry) => entry.interaction === "viewport-zoom",
    );
    expect(invalidation?.invalidates).toEqual([]);
    expect(invalidation?.mustNotInvalidate).toEqual(["glass-shade"]);
  });

  it("declares the PNG export path for the glass shader", () => {
    expect(byId("performance.export-image")?.actionValue).toBe("export.png");
  });
});

describe("fractal glass client bundle", () => {
  it("keeps provider keys and outbound requests out of the client bundle", async () => {
    const { readdir, readFile } = await import("node:fs/promises");
    const { join } = await import("node:path");

    async function walk(dir: string): Promise<string[]> {
      const entries = await readdir(dir, { withFileTypes: true });
      const files: string[] = [];
      for (const entry of entries) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) files.push(...(await walk(full)));
        else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.includes(".test."))
          files.push(full);
      }
      return files;
    }

    // The phrase server is gone, so no product code may name a provider key or
    // host. The two former providers stay listed so neither can creep back in.
    const secrets = [
      "GEMINI_API_KEY",
      "generativelanguage.googleapis.com",
      "x-goog-api-key",
      "ANTHROPIC_API_KEY",
      "api.anthropic.com",
      "x-api-key",
    ];
    // Film frames are read in the browser only: product code must not open a
    // network request of any kind.
    const network = [/\bfetch\(/, /XMLHttpRequest/, /sendBeacon/, /new WebSocket/];

    const productDir = join(process.cwd(), "src", "product");
    const appDir = join(process.cwd(), "src", "app");
    const sources = [
      ...(await walk(productDir)),
      join(appDir, "app-composition.tsx"),
      join(appDir, "app-schema.ts"),
    ];
    const keyOffenders: string[] = [];
    const networkOffenders: string[] = [];
    for (const file of await walk(join(process.cwd(), "src"))) {
      const source = await readFile(file, "utf8");
      if (secrets.some((secret) => source.includes(secret))) keyOffenders.push(file);
    }
    for (const file of sources) {
      const source = await readFile(file, "utf8");
      if (network.some((pattern) => pattern.test(source))) networkOffenders.push(file);
    }

    expect(keyOffenders).toEqual([]);
    expect(networkOffenders).toEqual([]);
    expect(sources.some((file) => file.endsWith("film-extract.ts"))).toBe(true);
    // Reads every source file under src, toolcraft included; give slow disks room.
  }, 30_000);
});
