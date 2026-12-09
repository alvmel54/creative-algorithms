import {
  defineToolcraftPerformance,
  type ToolcraftEnvelopePerformanceConfig,
} from "@/toolcraft/runtime";

import { glassRendererPipeline } from "@/product/glass-pipeline";

/** Path ids come from `deriveToolcraftPerformancePaths`; never hand-authored. */
const PATH = {
  controlChange:
    "performance-path:%5B%22interactive-discrete%22%2C%22control-change%22%2C%5B%22glass-shade%22%5D%2C%5B%5D%2C%5B%5D%2C%5B%22gpu%22%5D%2C%5B%22iridescence%22%5D%5D",
  controlDrag:
    "performance-path:%5B%22interactive-continuous%22%2C%22control-drag%22%2C%5B%22glass-shade%22%5D%2C%5B%5D%2C%5B%5D%2C%5B%22gpu%22%5D%2C%5B%22iridescence%22%5D%5D",
  export:
    "performance-path:%5B%22batch-responsive%22%2C%22export%22%2C%5B%22glass-export%22%5D%2C%5B%5D%2C%5B%5D%2C%5B%22export-only%22%5D%2C%5B%22iridescence%22%5D%5D",
  initialRender:
    "performance-path:%5B%22initial-render%22%2C%22initial-render%22%2C%5B%22glass-shade%22%5D%2C%5B%5D%2C%5B%5D%2C%5B%22gpu%22%5D%2C%5B%22iridescence%22%5D%5D",
  viewportDrag:
    "performance-path:%5B%22interactive-continuous%22%2C%22viewport-drag%22%2C%5B%5D%2C%5B%5D%2C%5B%5D%2C%5B%5D%2C%5B%5D%5D",
  viewportZoom:
    "performance-path:%5B%22interactive-continuous%22%2C%22viewport-zoom%22%2C%5B%5D%2C%5B%5D%2C%5B%5D%2C%5B%5D%2C%5B%5D%5D",
} as const;

const webglTechnique = {
  backend: "webgl",
  exception: {
    evidence:
      "The single fragment pass only needs uniforms and one triangle, and WebGL is the widest-supported backend for that surface.",
    kind: "browser-compatibility",
  },
  provider: "native",
} as const;

export const appPerformance: ToolcraftEnvelopePerformanceConfig =
  defineToolcraftPerformance({
    fixtureAdapters: {
      dimensions: {
        "export-edge": {
          apply: (value: number) =>
            value >= 8192 ? "8k" : value >= 4096 ? "4k" : "2k",
          dimensionId: "export-edge",
          domain: {
            kind: "schema-options",
            optionValues: ["2k", "4k", "8k"],
            target: "export.image.resolution",
          },
          entries: [
            { appliedValue: "2k", value: 2048 },
            { appliedValue: "4k", value: 4096 },
            { appliedValue: "8k", value: 8192 },
          ],
          kind: "exhaustive-discrete",
          observe: (value: string) =>
            value === "8k" ? 8192 : value === "4k" ? 4096 : 2048,
        },
        iridescence: {
          apply: (value: number) => value,
          dimensionId: "iridescence",
          observe: (value: unknown) => Number(value),
        },
        softness: {
          apply: (value: number) => value,
          dimensionId: "softness",
          observe: (value: unknown) => Number(value),
        },
      },
    },
    rendererPipeline: glassRendererPipeline,
    rendererStrategy: "webgl",
    rendererTechnique: {
      exportRenderer: "webgl",
      fidelityRisks: [
        "Inverse-distance palette blending is evaluated in sRGB, so very saturated stop pairs can band before the glass pass.",
      ],
      gpu: { export: webglTechnique, preview: webglTechnique },
      layers: [
        {
          content: ["shader"],
          exportMode: "included",
          id: "glass-output",
          kind: "product-foreground",
          primitiveCount: "low",
          renderer: "webgl",
          uiSelector: "[data-testid='glass-output']",
        },
      ],
      performanceRisks: [
        "Iridescence above zero triples the palette-field samples per pixel.",
      ],
      previewRenderer: "webgl",
      productRepresentation: "pixel",
      rendererStrategy: "webgl",
      sourceRepresentation: "procedural-data",
      whyNotAlternativeStrategies: [
        "Canvas 2D would need a per-pixel JavaScript loop for the refraction, which cannot keep a 1080 square live during a slider drag.",
        "SVG and DOM cannot express per-pixel lens refraction or chromatic dispersion.",
        "WebGPU adds a provider dependency without changing this stateless single-pass workload.",
      ],
    },
    scenarios: [
      {
        automated: true,
        automatedTestName:
          "declares the initial render path for the glass shader",
        browser: true,
        browserTestName:
          "performance: first frame paints the glass output at the declared workload",
        coversTargets: [
          "glass.amount",
          "glass.enabled",
          "glass.glare",
          "glass.glareBlend",
          "glass.iridescence",
          "glass.sharpness",
          "glass.slats",
          "palette.brightness",
          "palette.positions",
          "palette.saturation",
          "palette.stops",
        ],
        expectedObservable:
          "The 1:1 artboard shows the refracted slats on the first painted frame.",
        fixture: "default palette and glass settings",
        id: "performance.initial-render",
        interaction: "initial-render",
        pathId: PATH.initialRender,
      },
      {
        automated: true,
        automatedTestName:
          "declares the continuous control drag path for the glass shader",
        browser: true,
        browserTestName:
          "performance: dragging a glass slider keeps the artwork live",
        controlLabel: "Amount",
        coversTargets: [
          "canvas.renderScale",
          "glass.amount",
          "glass.glare",
          "glass.iridescence",
          "glass.sharpness",
          "glass.slats",
          "palette.brightness",
          "palette.positions",
          "palette.saturation",
        ],
        expectedObservable:
          "The slats bend further during the drag itself, not only after pointer release.",
        fixture: "default palette with the Amount slider dragged to maximum",
        id: "performance.control-drag",
        interaction: "control-drag",
        pathId: PATH.controlDrag,
        target: "glass.amount",
        uiSelector: "[data-testid='glass-output']",
      },
      {
        automated: true,
        automatedTestName:
          "declares the discrete control change path for the glass shader",
        browser: true,
        browserTestName:
          "performance: toggling glass and blend mode repaints the artwork",
        controlLabel: "Glare blend",
        coversTargets: [
          "glass.enabled",
          "glass.glareBlend",
          "palette.stops",
        ],
        expectedObservable:
          "Switching Glass off shows the flat palette field and switching it on restores the slats.",
        fixture: "default palette with the Glass switch toggled",
        id: "performance.control-change",
        interaction: "control-change",
        pathId: PATH.controlChange,
        target: "glass.enabled",
        uiSelector: "[data-testid='glass-output']",
      },
      {
        automated: true,
        automatedTestName:
          "declares that viewport drag does not invalidate the glass shader",
        browser: true,
        browserTestName:
          "performance: viewport drag leaves the glass shader untouched",
        coversTargets: ["canvas.offset"],
        expectedObservable:
          "Panning the workspace moves the view without repainting the shader.",
        fixture: "default artwork with a workspace drag",
        id: "performance.viewport-drag",
        interaction: "viewport-drag",
        pathId: PATH.viewportDrag,
      },
      {
        automated: true,
        automatedTestName:
          "declares that viewport zoom does not invalidate the glass shader",
        browser: true,
        browserTestName:
          "performance: viewport zoom leaves the glass shader untouched",
        coversTargets: ["canvas.zoom"],
        expectedObservable:
          "Zooming scales the existing backing without repainting the shader.",
        fixture: "default artwork with a workspace zoom",
        id: "performance.viewport-zoom",
        interaction: "viewport-zoom",
        pathId: PATH.viewportZoom,
      },
      {
        actionValue: "export.png",
        automated: true,
        automatedTestName: "declares the PNG export path for the glass shader",
        browser: true,
        browserTestName:
          "performance: Export PNG writes a decoded square artwork",
        completionEvidence: "download",
        controlLabel: "Export PNG",
        coversTargets: ["export.image.format", "export.image.resolution"],
        expectedObservable:
          "The downloaded PNG is a square image showing the same refracted slats as the preview.",
        fixture: "default artwork exported at the selected resolution",
        id: "performance.export-image",
        interaction: "export",
        pathId: PATH.export,
      },
    ],
    usesCustomRenderer: true,
    workloadEnvelope: {
      dimensions: [
        {
          batchMax: 8192,
          customMappingReason:
            "Export resolution is a fixed option set that resolves to a square edge length in pixels.",
          defaultValue: 4096,
          id: "export-edge",
          mapping: "custom",
          source: {
            kind: "schema-target",
            target: "export.image.resolution",
          },
          unit: "px",
        },
        {
          batchMax: 100,
          defaultValue: 0,
          id: "iridescence",
          interactiveMax: 100,
          mapping: "direct",
          source: {
            kind: "schema-target",
            target: "glass.iridescence",
            workloadBoundary: "maximum",
          },
          unit: "percent",
        },
        {
          batchMax: 100,
          defaultValue: 0,
          id: "softness",
          interactiveMax: 100,
          mapping: "direct",
          source: {
            kind: "schema-target",
            target: "glass.softness",
            workloadBoundary: "maximum",
          },
          unit: "percent",
        },
      ],
    },
  });
