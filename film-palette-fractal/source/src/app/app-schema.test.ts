import { describe, expect, it } from "vitest";

import { appAcceptance } from "./app-acceptance";
import { appPerformance } from "./app-performance";
import { appSchema } from "./app-schema";

function productSections() {
  return (appSchema.panels.controls?.sections ?? []).filter(
    (section) =>
      section.id !== "runtime.setup" && section.id !== "runtime.defaults",
  );
}

describe("appSchema", () => {
  it("publishes a locked 16:9 artboard for the generated artwork", () => {
    expect(appSchema.canvas.enabled).toBe(true);
    expect(appSchema.canvas.draggable).toBe(false);
    expect(appSchema.canvas.upload).toBe(false);
    expect(appSchema.canvas.sizing).toEqual({ mode: "editable-output" });
    expect(appSchema.canvas.size).toEqual({
      height: 1080,
      unit: "px",
      width: 1920,
    });
    // The view is locked, so the toolbar offers no zoom or recentre.
    expect(appSchema.toolbar).toMatchObject({ radar: false, zoom: false });
    expect(appSchema.canvas.renderScale.enabled).toBe(true);
    expect(appSchema.panels.controls?.sections[1]?.title).toBe("Settings");
    expect(appSchema.panels.layers).toBeUndefined();
    // Light motion plays on a playback timeline that opens at the 8 s loop.
    expect(appSchema.panels.timeline).toMatchObject({ defaultDurationSeconds: 8, mode: "playback" });
  });

  it("registers image and video export as the artifact capabilities", () => {
    // media-source owns the Frames uploader; it adds no artifact. The timeline
    // and video export carry Light motion as an MP4 loop.
    expect(appSchema.modulePlan.modules.map(({ id }) => id).sort()).toEqual([
      "image-export",
      "media-source",
      "timeline",
      "video-export",
    ]);
    expect(
      appSchema.modulePlan.capabilities.map(
        ({ capabilityId }) => capabilityId,
      ),
    ).toContain("artifact.image-export");
    expect(appSchema.assembly.capabilities).toContain("timeline.playback");
    expect(appSchema.assembly.capabilities).not.toContain("layers.panel");
  });

  it("orders the panel as the work flows: frames, palette, backdrop, glass, motion, icon, logo, text", () => {
    expect(productSections().map((section) => section.id)).toEqual([
      "film",
      "film-extract",
      "palette-stops",
      "backdrop",
      "glass",
      "motion",
      "icon",
      "title-logo",
      "title-phrase",
      "title-type",
      "title-details",
      "text-color",
      "runtime.image-export",
      "runtime.video-export",
      "runtime.export",
    ]);
  });

  it("gates every glass parameter on the Glass switch, in both styles", () => {
    const glass = productSections().find((section) => section.id === "glass");
    const glassParams = Object.entries(glass?.controls ?? {}).filter(
      ([, control]) => control.target?.startsWith("glass.") && control.target !== "glass.enabled",
    );

    expect(glassParams.length).toBeGreaterThan(0);
    for (const [controlId, control] of glassParams) {
      expect(
        control.applicability,
        `${controlId} must disappear when Glass is off`,
      ).toMatchObject({
        all: expect.arrayContaining([{ equals: true, target: "glass.enabled" }]),
        mode: "conditional",
      });
      // The Light style uses the same glass, so no glass control hides on style.
      const predicates = (control.applicability as { all?: { target: string }[] }).all ?? [];
      expect(predicates.map((predicate) => predicate.target)).not.toContain("style.mode");
    }
    const glassSwitch = Object.values(glass?.controls ?? {}).find(
      (control) => control.target === "glass.enabled",
    );
    expect(glassSwitch?.applicability).toMatchObject({ mode: "always" });
  });

  it("shows the light controls only in the Light style", () => {
    const glass = productSections().find((section) => section.id === "backdrop");
    const lightControls = Object.entries(glass?.controls ?? {}).filter(([, control]) =>
      control.target?.startsWith("light."),
    );

    expect(lightControls.map(([, control]) => control.target)).toEqual([
      "light.aim",
      "light.colors",
      "light.blend",
      "light.edge",
      "light.line",
      "light.variation",
    ]);
    for (const [controlId, control] of lightControls) {
      expect(control.applicability, `${controlId} belongs to the Light style`).toMatchObject({
        all: [{ equals: "light", target: "style.mode" }],
        mode: "conditional",
      });
    }
  });

  it("declares one workload dimension per explicit workload control", () => {
    expect(
      appPerformance.workloadEnvelope.dimensions.map(({ id }) => id),
    ).toEqual(["export-edge", "iridescence", "softness"]);
    expect(appPerformance.rendererStrategy).toBe("webgl");
    expect(appPerformance.usesCustomRenderer).toBe(true);
    expect(appPerformance.scenarios).toHaveLength(6);
  });

  it("declares production reload coverage for the product schema", () => {
    expect(appSchema.persistence.storage).toBe("localStorage");
    if (appSchema.persistence.storage !== "localStorage") {
      throw new Error("The product must persist user settings in localStorage.");
    }
    expect(appSchema.persistence.include).toContain("canvas");
    expect(
      appAcceptance.find((entry) => entry.id === "persistence.reload"),
    ).toMatchObject({
      automated: true,
      browser: {
        budget: "extended-io",
        file: "e2e/app-persistence.spec.ts",
      },
      evidence: "persistence-state",
      kind: "runtime",
      persistenceCoverage: "reload",
      persistenceSlices: appSchema.persistence.include,
      target: "canvas.size.width",
    });
  });
});
