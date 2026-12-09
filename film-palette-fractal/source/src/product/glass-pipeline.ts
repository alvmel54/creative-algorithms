import {
  registerToolcraftRendererPipeline,
  type ToolcraftRendererPipelinePassContract,
} from "@/toolcraft/runtime";

const PALETTE_TARGETS = [
  "palette.stops",
  "palette.positions",
  "palette.brightness",
  "palette.saturation",
] as const;

const GLASS_TARGETS = [
  "glass.enabled",
  "glass.amount",
  "glass.slats",
  "glass.iridescence",
  "glass.sharpness",
  "glass.glare",
  "glass.glareBlend",
] as const;

type GlassPassContracts = {
  "glass-export": ToolcraftRendererPipelinePassContract<void>;
  "glass-shade": ToolcraftRendererPipelinePassContract<void>;
};

/**
 * One GPU pass draws the whole artwork, so every control change is a uniform
 * upload plus one redraw. Export reuses the same shader offscreen.
 */
export const glassRendererPipeline =
  registerToolcraftRendererPipeline<GlassPassContracts>()({
    interactionInvalidation: [
      {
        interaction: "initial-render",
        invalidates: ["glass-shade"],
        preparationInvalidates: [],
        retainedAccesses: [],
        targets: [...PALETTE_TARGETS, ...GLASS_TARGETS],
      },
      {
        interaction: "control-drag",
        invalidates: ["glass-shade"],
        preparationInvalidates: [],
        retainedAccesses: [],
        targets: [
          "palette.brightness",
          "palette.saturation",
          "palette.positions",
          "glass.amount",
          "glass.slats",
          "glass.iridescence",
          "glass.sharpness",
          "glass.glare",
          "canvas.renderScale",
        ],
      },
      {
        interaction: "control-change",
        invalidates: ["glass-shade"],
        preparationInvalidates: [],
        retainedAccesses: [],
        targets: ["palette.stops", "glass.enabled", "glass.glareBlend"],
      },
      {
        interaction: "viewport-drag",
        invalidates: [],
        mustNotInvalidate: ["glass-shade"],
        preparationInvalidates: [],
        retainedAccesses: [],
        targets: ["canvas.offset"],
      },
      {
        interaction: "viewport-zoom",
        invalidates: [],
        mustNotInvalidate: ["glass-shade"],
        preparationInvalidates: [],
        retainedAccesses: [],
        targets: ["canvas.zoom"],
      },
      {
        interaction: "export",
        invalidates: ["glass-export"],
        preparationInvalidates: [],
        retainedAccesses: [],
        targets: ["export.image.format", "export.image.resolution"],
      },
    ],
    passes: [
      {
        cost: {
          dimensions: ["iridescence"],
          frequency: "interaction",
          relationship: "linear",
        },
        gpu: {
          resources: "uniforms-only",
          stage: "render",
          state: "stateless",
          surfaces: ["preview"],
        },
        id: "glass-shade",
        inputs: [...PALETTE_TARGETS, ...GLASS_TARGETS, "canvas.renderScale"],
        invalidatedBy: [...PALETTE_TARGETS, ...GLASS_TARGETS, "canvas.renderScale"],
        kind: "pixel-transform",
        lifecycle: { cache: "none", resourceScope: "call" },
        output: "preview",
        quality: "full",
        runsOn: "gpu",
      },
      {
        cost: {
          dimensions: ["iridescence"],
          frequency: "batch",
          relationship: "linear",
        },
        id: "glass-export",
        inputs: [...PALETTE_TARGETS, ...GLASS_TARGETS],
        invalidatedBy: ["export.image.format", "export.image.resolution"],
        kind: "export",
        lifecycle: { cache: "none", resourceScope: "call" },
        output: "export",
        quality: "export",
        runsOn: "export-only",
      },
    ],
    runtimeId: "fractal-glass-pipeline",
  });
