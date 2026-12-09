import {
  defineToolcraft,
  imageExportModule,
  mediaSourceModule,
  timelineModule,
  videoExportModule,
} from "@/toolcraft/runtime";

import {
  FILM_FRAMES_TARGET,
  FILM_MAX_FRAMES,
} from "@/product/film-extract";
import { FILM_MAX_STOPS, FILM_MIN_STOPS } from "@/product/film-palette";
import {
  GLASS_BLEND_OPTIONS,
  GLASS_DEFAULT_POSITIONS,
  GLASS_DEFAULT_STOPS,
  GLASS_SHAPE_OPTIONS,
} from "@/product/glass-params";
import {
  LIGHT_COLORS,
  LIGHT_DEFAULTS,
  STYLE_OPTIONS,
} from "@/product/light-field";
import {
  MOTION_LAPS_OPTIONS,
  MOTION_LOOP_SECONDS,
  MOTION_PATH_OPTIONS,
  MOTION_SPEED,
} from "@/product/light-motion";
import { paletteGridControlType } from "@/product/palette-grid-control";
import { paletteStopListControlType } from "@/product/palette-stops-control";
import {
  TITLE_ALIGN_OPTIONS,
  TITLE_GLASS_LIGHT,
  TITLE_LAYOUT_OPTIONS,
  TITLE_LINE_SPACING,
  TITLE_LOGO_COLOR_OPTIONS,
  TITLE_LOGO_SIZE,
  TITLE_LOGO_TARGET,
  TITLE_TEXT_SIZE,
  TITLE_SIGNATURE_SIZE,
  TITLE_TEXT_WIDTH,
  TITLE_TINT_AMOUNT,
  TITLE_TRACKING,
  TITLE_WEIGHT_OPTIONS,
} from "@/product/title-card";
import { titleLegibilityControlType } from "@/product/title-legibility-control";
import {
  ICON_MODE_OPTIONS,
  ICON_OPACITY,
  ICON_SOFTNESS,
  ICON_TARGET,
} from "@/product/icon-mask";
import { typeLookPickerControlType } from "@/product/type-look-picker-control";
import { textTintControlType } from "@/product/text-tint-control";
import { typefacePickerControlType } from "@/product/typeface-picker-control";
import { lightAimControlType } from "@/product/light-aim-control";
import { iconPadControlType } from "@/product/icon-pad-control";

import appDefaults from "./app-defaults.json" with { type: "json" };
import { appIdentity } from "./app-identity";

export const PALETTE_SHUFFLE_ACTION = "palette-shuffle";
export const LIGHT_VARIATION_ACTION = "light-variation";

export const appSchema = defineToolcraft({
  defaults: appDefaults,
  base: {
    canvas: {
      draggable: false,
      enabled: true,
      renderScale: true,
      size: { height: 1080, unit: "px", width: 1920 },
      sizing: { mode: "editable-output" },
      upload: false,
    },
    identity: appIdentity,
    panels: {
      controls: {
        sections: [
          {
            controls: {
              frames: {
                accept: "image/png,image/jpeg,.png,.jpg,.jpeg",
                applicability: { mode: "always" },
                assetKind: "image",
                defaultValue: [],
                description:
                  "Film frames to read colors from, 1 to 30. New frames are extracted at once, with the color count and weights below chosen from the frames. They stay in this browser and are never uploaded.",
                hardMaxItems: FILM_MAX_FRAMES,
                label: "Frames",
                multiple: true,
                performanceReason:
                  "Frames are read only when the palette is extracted; the shader never samples them.",
                performanceRole: "responsiveness",
                target: FILM_FRAMES_TARGET,
                type: "fileDrop",
              },
            },
            id: "film",
            title: "Film frames",
          },
          {
            controls: {
              stops: {
                applicability: { mode: "always" },
                defaultValue: 8,
                description:
                  "How many palette stops are extracted. Chosen from the frames when they load: the fewest colors that cover 90% of the frame and keep every hue family. Release the slider to extract again.",
                label: "Colors to extract",
                max: FILM_MAX_STOPS,
                min: FILM_MIN_STOPS,
                orderRole: "primary",
                performanceReason:
                  "The stop count is read once per extraction; it uploads nothing.",
                performanceRole: "responsiveness",
                sliderValueKind: "discrete",
                step: 1,
                target: "film.stops",
                type: "slider",
                variant: "discrete",
              },
              areaWeight: {
                applicability: { mode: "always" },
                defaultValue: 0.6,
                description:
                  "Weight = area share to this power. 1 makes a color's region track its share of the frame; lower values even the stops out. Chosen from the frames when they load: lower when one color dominates.",
                label: "Area weight",
                max: 1,
                min: 0.3,
                orderRole: "strength",
                performanceReason:
                  "The exponent is read once per extraction; it uploads nothing.",
                performanceRole: "responsiveness",
                sliderValueKind: "continuous",
                step: 0.05,
                target: "film.areaWeight",
                type: "slider",
              },
              minWeight: {
                applicability: { mode: "always" },
                defaultValue: 0.1,
                description:
                  "Floor relative to the heaviest stop, so small accents stay visible. Chosen from the frames when they load: raised only when a key color would be too small to see.",
                label: "Min weight",
                max: 0.3,
                min: 0,
                orderRole: "strength",
                performanceReason:
                  "The floor is read once per extraction; it uploads nothing.",
                performanceRole: "responsiveness",
                sliderValueKind: "continuous",
                step: 0.01,
                target: "film.minWeight",
                type: "slider",
              },
            },
            id: "film-extract",
            title: "Extraction",
          },
          {
            controls: {
              stops: {
                applicability: { mode: "always" },
                defaultValue: [...GLASS_DEFAULT_STOPS],
                description:
                  "The selected color: edit it with the picker, and type how much of the artwork it covers in the % field (the other colors keep their size). Minus removes it with its place and weight; plus adds a white color in the centre of the pad. 2 to 10 colors. The largest color is selected until you pick one on the pad; in the Light style, small dots stand in for the hidden pad.",
                label: false,
                orderRole: "color",
                performanceReason:
                  "Stop colors upload shader uniforms without changing pass cost.",
                performanceRole: "responsiveness",
                target: "palette.stops",
                type: paletteStopListControlType,
              },
              positions: {
                applicability: {
                  all: [{ equals: "glass", target: "style.mode" }],
                  mode: "conditional",
                },
                defaultValue: GLASS_DEFAULT_POSITIONS.map((point) => ({
                  ...point,
                })),
                description:
                  "Every color on one pad in the artboard's proportion: click a dot to select it, drag it to move its color region, drag the knob on its edge to change how much of the artwork it covers (the % field above follows it).",
                label: "Positions",
                orderRole: "spatial",
                performanceReason:
                  "Stop positions upload shader uniforms without changing pass cost.",
                performanceRole: "responsiveness",
                target: "palette.positions",
                type: paletteGridControlType,
              },
              randomize: {
                actions: [
                  {
                    icon: "shuffle" as const,
                    label: "Randomize",
                    value: PALETTE_SHUFFLE_ACTION,
                    variant: "default" as const,
                  },
                ],
                applicability: {
                  all: [{ equals: "glass", target: "style.mode" }],
                  mode: "conditional",
                },
                defaultValue: null,
                description:
                  "Moves the colors to other places on the grid. Each color keeps its measured share of area.",
                label: false,
                orderRole: "primary",
                performanceReason:
                  "Randomize writes the positions once; it does not change pass cost.",
                performanceRole: "responsiveness",
                target: "palette.randomize",
                type: "actions",
              },
              brightness: {
                applicability: { mode: "always" },
                defaultValue: 100,
                label: "Brightness",
                max: 200,
                min: 0,
                orderRole: "strength",
                performanceReason:
                  "Brightness scales resolved stop colors before upload.",
                performanceRole: "responsiveness",
                sliderValueKind: "continuous",
                step: 1,
                target: "palette.brightness",
                type: "slider",
                unit: "%",
              },
              saturation: {
                applicability: { mode: "always" },
                defaultValue: 100,
                label: "Saturation",
                max: 200,
                min: 0,
                orderRole: "strength",
                performanceReason:
                  "Saturation scales resolved stop colors before upload.",
                performanceRole: "responsiveness",
                sliderValueKind: "continuous",
                step: 1,
                target: "palette.saturation",
                type: "slider",
                unit: "%",
              },
            },
            id: "palette-stops",
            title: "Palette",
          },
          {
            controls: {
              style: {
                applicability: { mode: "always" },
                defaultValue: "glass",
                description:
                  "Field shows the palette field. Light is a deep palette gradient lit by one curved rim of light. The Glass section lays the fractal glass over either.",
                label: "Style",
                options: [...STYLE_OPTIONS],
                orderRole: "mode",
                performanceReason:
                  "Style selects one branch inside the same shader pass.",
                performanceRole: "responsiveness",
                target: "style.mode",
                type: "segmented",
              },
              aim: {
                applicability: {
                  all: [{ equals: "light", target: "style.mode" }],
                  mode: "conditional",
                },
                defaultValue: { ...LIGHT_DEFAULTS.aim, stops: [] },
                description:
                  "Drag the dot to move where the edge of light passes and the knob at the arrow's tip to turn it. The bar shows the light's colors: drag its end to make the light reach further, and drag a color's dot to give it more or less of the gradient. Double-click the bar to reset the colors.",
                label: "Light position",
                orderRole: "spatial",
                performanceReason: "Position and angle change uniforms only; pass cost does not change.",
                performanceRole: "responsiveness",
                target: "light.aim",
                type: lightAimControlType,
              },
              colors: {
                applicability: {
                  all: [{ equals: "light", target: "style.mode" }],
                  mode: "conditional",
                },
                defaultValue: LIGHT_COLORS.default,
                description:
                  "How many of the frame's main colors run through the light, dark to light. 1 is the light color alone.",
                label: "Light colors",
                max: LIGHT_COLORS.max,
                min: LIGHT_COLORS.min,
                orderRole: "primary",
                performanceReason: "The color count changes uniforms only; pass cost does not change.",
                performanceRole: "responsiveness",
                sliderValueKind: "discrete",
                step: 1,
                target: "light.colors",
                type: "slider",
                variant: "discrete",
              },
              blend: {
                applicability: {
                  all: [{ equals: "light", target: "style.mode" }],
                  mode: "conditional",
                },
                defaultValue: LIGHT_DEFAULTS.blend,
                description:
                  "How long each color fades into the next. Higher reads as one light changing color; lower keeps each color clearer.",
                label: "Color blend",
                max: 100,
                min: 0,
                orderRole: "strength",
                performanceReason: "Color blend is a uniform; the gradient is sampled five times per pixel either way.",
                performanceRole: "responsiveness",
                sliderValueKind: "continuous",
                step: 1,
                target: "light.blend",
                type: "slider",
                unit: "%",
              },
              edge: {
                applicability: {
                  all: [{ equals: "light", target: "style.mode" }],
                  mode: "conditional",
                },
                defaultValue: LIGHT_DEFAULTS.edge,
                description: "How sharply the light ends on its outer side.",
                label: "Light edge",
                max: 100,
                min: 0,
                orderRole: "detail",
                performanceReason: "Edge is a uniform; pass cost does not change.",
                performanceRole: "responsiveness",
                sliderValueKind: "continuous",
                step: 1,
                target: "light.edge",
                type: "slider",
                unit: "%",
              },
              line: {
                applicability: {
                  all: [{ equals: "light", target: "style.mode" }],
                  mode: "conditional",
                },
                defaultValue: LIGHT_DEFAULTS.line,
                description: "The thin bright line on the edge of light.",
                label: "Light line",
                max: 100,
                min: 0,
                orderRole: "detail",
                performanceReason: "Line is a uniform; pass cost does not change.",
                performanceRole: "responsiveness",
                sliderValueKind: "continuous",
                step: 1,
                target: "light.line",
                type: "slider",
                unit: "%",
              },
              depth: {
                applicability: { mode: "always" },
                defaultValue: 0,
                description:
                  "Sinks the darks toward black and gathers the brightest light into a near-white core, without changing the colors' hues. 0 is off.",
                label: "Surface depth",
                max: 100,
                min: 0,
                orderRole: "detail",
                performanceReason:
                  "Depth is a few operations per pixel at the end of the same pass.",
                performanceRole: "responsiveness",
                sliderValueKind: "continuous",
                step: 1,
                target: "surface.depth",
                type: "slider",
                unit: "%",
              },
              grain: {
                applicability: { mode: "always" },
                defaultValue: 0,
                description:
                  "Fine grain over the whole surface, the same size in the preview and in a 4K export. Field gets film grain, Light keeps its own grain on the light. 0 is clean.",
                label: "Grain",
                max: 100,
                min: 0,
                orderRole: "detail",
                performanceReason:
                  "Grain is one hash per pixel at the end of the same pass.",
                performanceRole: "responsiveness",
                sliderValueKind: "continuous",
                step: 1,
                target: "surface.grain",
                type: "slider",
                unit: "%",
              },
              variation: {
                actions: [
                  {
                    icon: "shuffle" as const,
                    label: "New light",
                    value: LIGHT_VARIATION_ACTION,
                    variant: "default" as const,
                  },
                ],
                applicability: {
                  all: [{ equals: "light", target: "style.mode" }],
                  mode: "conditional",
                },
                defaultValue: null,
                description:
                  "Draws a new position and angle for the light. The colors stay as they are.",
                label: false,
                orderRole: "action",
                performanceReason:
                  "New light writes one value once; it does not change pass cost.",
                performanceRole: "responsiveness",
                target: "light.variation",
                type: "actions",
              },
            },
            id: "backdrop",
            title: "Backdrop",
          },
          {
            controls: {
              enabled: {
                applicability: { mode: "always" },
                defaultValue: true,
                description:
                  "The fractal glass. In Field style it refracts the palette field; in Light style it refracts the light, with the same glass controls.",
                label: "Fractal glass",
                orderRole: "mode",
                performanceReason:
                  "The toggle selects between the flat field and the refracted branch.",
                performanceRole: "responsiveness",
                target: "glass.enabled",
                type: "switch",
              },
              shape: {
                applicability: {
                  all: [
                    { equals: true, target: "glass.enabled" },
                  ],
                  mode: "conditional",
                },
                defaultValue: "vertical",
                description:
                  "Rib layout. Radial and Concentric start from the top-right corner. Slats and the other glass settings carry over when you switch.",
                label: "Shape",
                options: [...GLASS_SHAPE_OPTIONS],
                orderRole: "mode",
                performanceReason:
                  "Shape selects one rib-field branch inside the same shader pass.",
                performanceRole: "responsiveness",
                target: "glass.shape",
                type: "select",
              },
              glareBlend: {
                applicability: {
                  all: [
                    { equals: true, target: "glass.enabled" },
                  ],
                  mode: "conditional",
                },
                defaultValue: "overlay",
                description:
                  "How the glare highlight mixes into the glass: Overlay, Screen, Soft Light or Add.",
                label: "Glare blend",
                options: [...GLASS_BLEND_OPTIONS],
                orderRole: "mode",
                performanceReason:
                  "Blend mode selects one branch inside the same shader pass.",
                performanceRole: "responsiveness",
                target: "glass.glareBlend",
                type: "select",
              },
              glare: {
                applicability: {
                  all: [
                    { equals: true, target: "glass.enabled" },
                  ],
                  mode: "conditional",
                },
                defaultValue: 63,
                label: "Glare",
                max: 100,
                min: 0,
                orderRole: "primary",
                performanceReason:
                  "Glare intensity is a uniform; pass cost does not change.",
                performanceRole: "responsiveness",
                sliderValueKind: "continuous",
                step: 1,
                target: "glass.glare",
                type: "slider",
                unit: "%",
              },
              shapeAngle: {
                applicability: {
                  all: [
                    { equals: true, target: "glass.enabled" },
                    { equals: "diagonal", target: "glass.shape" },
                  ],
                  mode: "conditional",
                },
                defaultValue: 35,
                label: "Shape angle",
                max: 180,
                min: 0,
                orderRole: "spatial",
                performanceReason:
                  "The rib angle is a uniform; pass cost does not change.",
                performanceRole: "responsiveness",
                sliderValueKind: "continuous",
                step: 1,
                target: "glass.shapeAngle",
                type: "slider",
                unit: "°",
              },
              shapeFlow: {
                applicability: {
                  all: [
                    { equals: true, target: "glass.enabled" },
                    { equals: "wavy", target: "glass.shape" },
                  ],
                  mode: "conditional",
                },
                defaultValue: 40,
                description:
                  "How far the wavy ribs swing. Capped so the ribs stay readable.",
                label: "Flow",
                max: 100,
                min: 0,
                orderRole: "spatial",
                performanceReason:
                  "Wave amplitude is a uniform; pass cost does not change.",
                performanceRole: "responsiveness",
                sliderValueKind: "continuous",
                step: 1,
                target: "glass.shapeFlow",
                type: "slider",
                unit: "%",
              },
              amount: {
                applicability: {
                  all: [
                    { equals: true, target: "glass.enabled" },
                  ],
                  mode: "conditional",
                },
                defaultValue: 60,
                description:
                  "How much surrounding artwork each slat refracts into itself.",
                label: "Glass amount",
                max: 100,
                min: 0,
                orderRole: "primary",
                performanceReason:
                  "Refraction strength is a uniform; pass cost does not change.",
                performanceRole: "responsiveness",
                sliderValueKind: "continuous",
                step: 1,
                target: "glass.amount",
                type: "slider",
                unit: "%",
              },
              slats: {
                applicability: {
                  all: [
                    { equals: true, target: "glass.enabled" },
                  ],
                  mode: "conditional",
                },
                defaultValue: 53,
                label: "Slats",
                max: 160,
                min: 4,
                orderRole: "primary",
                performanceReason:
                  "Slat count is a uniform divisor; per-pixel cost is constant.",
                performanceRole: "responsiveness",
                sliderValueKind: "discrete",
                step: 1,
                target: "glass.slats",
                type: "slider",
              },
              iridescence: {
                applicability: {
                  all: [
                    { equals: true, target: "glass.enabled" },
                  ],
                  mode: "conditional",
                },
                defaultValue: 0,
                description:
                  "Chromatic dispersion: red, green, and blue refract by different amounts.",
                label: "Iridescence",
                max: 100,
                min: 0,
                orderRole: "detail",
                performanceReason:
                  "Above zero the shader samples the palette field three times instead of once.",
                performanceRole: "workload",
                sliderValueKind: "continuous",
                step: 1,
                target: "glass.iridescence",
                type: "slider",
                unit: "%",
              },
              sharpness: {
                applicability: {
                  all: [
                    { equals: true, target: "glass.enabled" },
                  ],
                  mode: "conditional",
                },
                defaultValue: 100,
                description:
                  "Lens profile: a soft bulge at low values, a crisp prismatic edge at high.",
                label: "Sharpness",
                max: 100,
                min: 0,
                orderRole: "detail",
                performanceReason:
                  "Sharpness is a uniform exponent; pass cost does not change.",
                performanceRole: "responsiveness",
                sliderValueKind: "continuous",
                step: 1,
                target: "glass.sharpness",
                type: "slider",
                unit: "%",
              },
              ribEdge: {
                applicability: {
                  all: [{ equals: true, target: "glass.enabled" }],
                  mode: "conditional",
                },
                defaultValue: 0,
                description:
                  "0% shades each rib toward its edge (Dark, as before). 100% draws a fine bright line on the edge, tinted by the color behind (Light). In between mixes the two.",
                label: "Rib edge",
                max: 100,
                min: 0,
                orderRole: "detail",
                performanceReason:
                  "Rib edge mixes two shadings inside the same shader pass.",
                performanceRole: "responsiveness",
                sliderValueKind: "continuous",
                step: 1,
                target: "glass.ribEdge",
                type: "slider",
                unit: "%",
              },
              seam: {
                applicability: {
                  all: [{ equals: true, target: "glass.enabled" }],
                  mode: "conditional",
                },
                defaultValue: 100,
                description:
                  "How dark the joint between ribs is. 100% is the original shade, 0% removes it, 200% doubles it. Works with both rib edges.",
                label: "Seam darkness",
                max: 200,
                min: 0,
                orderRole: "detail",
                performanceReason:
                  "Seam darkness is a uniform; pass cost does not change.",
                performanceRole: "responsiveness",
                sliderValueKind: "continuous",
                step: 1,
                target: "glass.seam",
                type: "slider",
                unit: "%",
              },
              softness: {
                applicability: {
                  all: [{ equals: true, target: "glass.enabled" }],
                  mode: "conditional",
                },
                defaultValue: 0,
                description:
                  "How far out of focus the backdrop behind the glass is, before the ribs refract it. 0 is sharp, as before.",
                label: "Backdrop blur",
                max: 100,
                min: 0,
                orderRole: "detail",
                performanceReason:
                  "Above zero the shader samples the scene behind the glass seven times instead of once.",
                performanceRole: "workload",
                sliderValueKind: "continuous",
                step: 1,
                target: "glass.softness",
                type: "slider",
                unit: "%",
              },
            },
            id: "glass",
            title: "Glass",
          },
          {
            controls: {
              speed: {
                applicability: { mode: "always" },
                defaultValue: MOTION_SPEED.default,
                description:
                  "How fast the light moves behind the glass, in a seamless loop, while the glass, icon and text stay put. 0% keeps the artwork still; higher sweeps further in each loop. It plays on the canvas and exports as an 8-second MP4; PNG export is the start of the loop.",
                label: "Speed",
                max: MOTION_SPEED.max,
                min: MOTION_SPEED.min,
                orderRole: "mode",
                performanceReason:
                  "Speed scales the light's offset each frame; the pass itself costs the same as a still frame.",
                performanceRole: "responsiveness",
                sliderValueKind: "discrete",
                step: MOTION_SPEED.step,
                target: "motion.speed",
                type: "slider",
                unit: "%",
                // Discrete so "Speed above 0" is a finite selector that can gate Path.
                variant: "discrete",
              },
              path: {
                applicability: {
                  all: [{ greaterThan: 0, target: "motion.speed" }],
                  mode: "conditional",
                },
                defaultValue: "orbit",
                description:
                  "Orbit circles through where you set the light. Sway slides it left and right, Rise up and down. Turn swings its angle (in Field, the colors turn about their centre). Drift wanders on a slow figure (in Field, each color on its own circle). Breathe widens and settles its reach. Every path starts and ends where you set it, so the loop has no seam.",
                label: "Path",
                options: [...MOTION_PATH_OPTIONS],
                orderRole: "mode",
                performanceReason:
                  "The path only changes where the light sits each frame.",
                performanceRole: "responsiveness",
                target: "motion.path",
                type: "select",
              },
              laps: {
                applicability: {
                  all: [{ greaterThan: 0, target: "motion.speed" }],
                  mode: "conditional",
                },
                defaultValue: "1",
                description:
                  "How many times the light runs its path in one loop. Speed sets how far it goes; more laps make it run that path faster. Whole laps keep the loop seamless.",
                label: "Laps",
                options: [...MOTION_LAPS_OPTIONS],
                orderRole: "mode",
                performanceReason:
                  "Laps only changes where the light sits each frame.",
                performanceRole: "responsiveness",
                target: "motion.laps",
                type: "segmented",
              },
            },
            id: "motion",
            title: "Motion",
          },
          {
            controls: {
              icon: {
                accept: "image/png,image/svg+xml,image/webp,image/jpeg,.png,.svg,.webp,.jpg,.jpeg",
                applicability: { mode: "always" },
                assetKind: "image",
                defaultValue: [],
                description:
                  "The series icon: a symbol reads better through the glass than a word. PNG, SVG or WebP with transparency; a plain background is keyed out. It stays in this browser and is never uploaded.",
                hardMaxItems: 1,
                label: false,
                multiple: false,
                performanceReason:
                  "The icon becomes a small texture once; the shader pass is unchanged.",
                performanceRole: "responsiveness",
                target: ICON_TARGET,
                type: "fileDrop",
              },
              position: {
                applicability: { mode: "always" },
                defaultValue: { x: "0.00", y: "0.00" },
                description:
                  "A circle where the icon sits, as tall as the icon. Drag it to move the icon, drag the knob on its edge to resize it (Icon size, 10 to 300%), double-click to re-centre.",
                label: "Placement",
                orderRole: "spatial",
                performanceReason:
                  "Position and size are uniforms; pass cost does not change.",
                performanceRole: "responsiveness",
                target: "icon.position",
                type: iconPadControlType,
              },
              mode: {
                applicability: { mode: "always" },
                defaultValue: "shadow",
                description:
                  "Shadow: the icon blocks the light behind the glass, like the Vitrium reference. Light: it glows in the palette's most vivid color.",
                label: "Mode",
                options: [...ICON_MODE_OPTIONS],
                orderRole: "mode",
                performanceReason:
                  "Mode selects one branch inside the same shader pass.",
                performanceRole: "responsiveness",
                target: "icon.mode",
                type: "segmented",
              },
              opacity: {
                applicability: { mode: "always" },
                defaultValue: ICON_OPACITY.default,
                description:
                  "How strongly the icon shows: from subtle, guessed between the ribs, to a clear centrepiece.",
                label: "Opacity",
                max: ICON_OPACITY.max,
                min: ICON_OPACITY.min,
                orderRole: "strength",
                performanceReason:
                  "The icon is a uniform and a small texture; pass cost does not change.",
                performanceRole: "responsiveness",
                sliderValueKind: "continuous",
                step: 1,
                target: "icon.presence",
                type: "slider",
                unit: "%",
              },
              softness: {
                applicability: { mode: "always" },
                defaultValue: ICON_SOFTNESS.default,
                description:
                  "How soft the icon's edge is: crisp at 0, a diffuse shadow like the reference at higher values.",
                label: "Edge softness",
                max: ICON_SOFTNESS.max,
                min: ICON_SOFTNESS.min,
                orderRole: "detail",
                performanceReason:
                  "The icon is a uniform and a small texture; pass cost does not change.",
                performanceRole: "responsiveness",
                sliderValueKind: "continuous",
                step: 1,
                target: "icon.softness",
                type: "slider",
                unit: "%",
              },
            },
            id: "icon",
            // One block: the file and its settings stay under one heading.
            layout: "standalone",
            title: "Icon",
          },
          {
            controls: {
              logo: {
                accept: "image/png,image/svg+xml,.png,.svg",
                applicability: { mode: "always" },
                assetKind: "image",
                defaultValue: [],
                description:
                  "The series logo, PNG or SVG with transparency. It stays in this browser and is never uploaded.",
                hardMaxItems: 1,
                label: false,
                multiple: false,
                performanceReason:
                  "The logo is drawn on the 2D title layer; the shader pass is unchanged.",
                performanceRole: "responsiveness",
                target: TITLE_LOGO_TARGET,
                type: "fileDrop",
              },
              logoColor: {
                applicability: { mode: "always" },
                defaultValue: "white",
                description:
                  "White flattens the logo to white, keeping its shape. Original keeps its own colors.",
                label: "Logo color",
                options: [...TITLE_LOGO_COLOR_OPTIONS],
                orderRole: "mode",
                performanceReason:
                  "Logo color redraws the 2D title layer only.",
                performanceRole: "responsiveness",
                target: "title.logoColor",
                type: "segmented",
              },
              lightLogo: {
                applicability: { mode: "always" },
                defaultValue: true,
                description:
                  "On, the logo takes the same glass light as the text (Glass light in Text color). Off, the logo stays plain while the text is lit.",
                label: "Glass light",
                orderRole: "mode",
                performanceReason:
                  "The switch only changes which shapes the 2D title layer tints.",
                performanceRole: "responsiveness",
                target: "title.lightLogo",
                type: "switch",
              },
              logoSize: {
                applicability: { mode: "always" },
                defaultValue: TITLE_LOGO_SIZE.default,
                description: "Logo height, as a share of the canvas short side.",
                label: "Logo size",
                max: TITLE_LOGO_SIZE.max,
                min: TITLE_LOGO_SIZE.min,
                orderRole: "primary",
                performanceReason:
                  "Logo size redraws the 2D title layer only.",
                performanceRole: "responsiveness",
                sliderValueKind: "continuous",
                step: 0.5,
                target: "title.logoSize",
                type: "slider",
                unit: "%",
              },
              layout: {
                applicability: { mode: "always" },
                defaultValue: "bottom-left",
                description:
                  "Where the title sits. Editorial puts the logo at the top, the phrase in the middle, and the divider and signature at the bottom. Margins are 7% of the short side at every canvas size.",
                label: "Layout",
                options: [...TITLE_LAYOUT_OPTIONS],
                orderRole: "spatial",
                performanceReason:
                  "Layout redraws the 2D title layer only.",
                performanceRole: "responsiveness",
                target: "title.layout",
                type: "select",
              },
            },
            id: "title-logo",
            // One block: the file and its settings stay under one heading.
            layout: "standalone",
            title: "Logo",
          },
          {
            controls: {
              phrase: {
                applicability: { mode: "always" },
                defaultValue: "",
                description:
                  "The iconic phrase. Multiline: the line breaks you type are kept, and long lines also wrap on their own. Put words between asterisks, like *forty minutes*, to set them in the Highlight face.",
                label: false,
                orderRole: "primary",
                performanceReason:
                  "The phrase is drawn on the 2D title layer; the shader pass is unchanged.",
                performanceRole: "responsiveness",
                target: "title.phrase",
                textValueKind: "multiline",
                type: "code",
              },
            },
            id: "title-phrase",
            title: "Phrase",
          },
          {
            controls: {
              look: {
                applicability: { mode: "always" },
                defaultValue: "classic",
                description:
                  "Sets the title's typography to the hierarchy of a reference in one step: Editorial (MOTIVATION), Display (Neon Drift), Gradient (Fractal Glass Gradient), Vitrium, or Classic for the defaults. What you wrote, the tint and the surface stay; everything stays editable, and the list shows Custom once you change what the look set.",
                label: "Type looks",
                orderRole: "mode",
                performanceReason:
                  "A look writes control values once; it redraws the 2D title layer only.",
                performanceRole: "responsiveness",
                target: "title.look",
                type: typeLookPickerControlType,
              },
              typeface: {
                applicability: { mode: "always" },
                defaultValue: "serif",
                description:
                  "The phrase's typeface: fifteen free faces bundled with the app, so nothing is downloaded.",
                label: "Typeface",
                orderRole: "mode",
                performanceReason:
                  "The typeface redraws the 2D title layer only.",
                performanceRole: "responsiveness",
                target: "title.typeface",
                type: typefacePickerControlType,
              },
              weight: {
                applicability: { mode: "always" },
                defaultValue: "regular",
                description:
                  "The phrase's weight. Regular is the face's own; a face without the weight uses its nearest, and the Legibility note says so.",
                label: "Weight",
                options: [...TITLE_WEIGHT_OPTIONS],
                orderRole: "mode",
                performanceReason:
                  "It redraws the 2D title layer only; the shader pass is unchanged.",
                performanceRole: "responsiveness",
                target: "title.weight",
                type: "select",
              },
              emphasisFace: {
                applicability: { mode: "always" },
                defaultValue: "serif-italic",
                description:
                  "Face for words written between asterisks in the phrase: the bundled italics first, then every face upright.",
                label: "Highlight",
                orderRole: "mode",
                performanceReason:
                  "It redraws the 2D title layer only; the shader pass is unchanged.",
                performanceRole: "responsiveness",
                target: "title.emphasisFace",
                type: typefacePickerControlType,
              },
              align: {
                applicability: { mode: "always" },
                defaultValue: "auto",
                description:
                  "Lines and logo to the left, centre or right. Auto centres in the Center layout and is left otherwise.",
                label: "Alignment",
                options: [...TITLE_ALIGN_OPTIONS],
                orderRole: "spatial",
                performanceReason:
                  "It redraws the 2D title layer only; the shader pass is unchanged.",
                performanceRole: "responsiveness",
                target: "title.align",
                type: "segmented",
              },
              lineSpacing: {
                applicability: { mode: "always" },
                defaultValue: TITLE_LINE_SPACING.default,
                description:
                  "Space between the lines of the phrase, as a share of the face's own.",
                label: "Line spacing",
                max: TITLE_LINE_SPACING.max,
                min: TITLE_LINE_SPACING.min,
                orderRole: "spatial",
                performanceReason:
                  "It redraws the 2D title layer only; the shader pass is unchanged.",
                performanceRole: "responsiveness",
                sliderValueKind: "continuous",
                step: 1,
                target: "title.lineSpacing",
                type: "slider",
                unit: "%",
              },
              tracking: {
                applicability: { mode: "always" },
                defaultValue: TITLE_TRACKING.default,
                description:
                  "Space between the letters of the phrase, in hundredths of an em: 0 is the face's own, negative tightens, positive opens.",
                label: "Letter spacing",
                max: TITLE_TRACKING.max,
                min: TITLE_TRACKING.min,
                orderRole: "spatial",
                performanceReason:
                  "It redraws the 2D title layer only; the shader pass is unchanged.",
                performanceRole: "responsiveness",
                sliderValueKind: "continuous",
                step: 0.5,
                target: "title.tracking",
                type: "slider",
                unit: "%",
              },
              textSize: {
                applicability: { mode: "always" },
                defaultValue: TITLE_TEXT_SIZE.default,
                description:
                  "Phrase size, as a share of the canvas short side. A phrase that does not fit is set smaller.",
                label: "Text size",
                max: TITLE_TEXT_SIZE.max,
                min: TITLE_TEXT_SIZE.min,
                orderRole: "primary",
                performanceReason:
                  "Text size redraws the 2D title layer only.",
                performanceRole: "responsiveness",
                sliderValueKind: "continuous",
                step: 0.5,
                target: "title.textSize",
                type: "slider",
                unit: "%",
              },
              textWidth: {
                applicability: { mode: "always" },
                defaultValue: TITLE_TEXT_WIDTH.default,
                description:
                  "How wide the text block may run, as a share of the canvas width. Wider means fewer, longer lines.",
                label: "Text width",
                max: TITLE_TEXT_WIDTH.max,
                min: TITLE_TEXT_WIDTH.min,
                orderRole: "spatial",
                performanceReason:
                  "Text width redraws the 2D title layer only.",
                performanceRole: "responsiveness",
                sliderValueKind: "continuous",
                step: 1,
                target: "title.textWidth",
                type: "slider",
                unit: "%",
              },
            },
            id: "title-type",
            title: "Type",
          },
          {
            controls: {
              divider: {
                applicability: { mode: "always" },
                defaultValue: false,
                description: "A thin line above the signature, from margin to margin.",
                label: "Divider",
                orderRole: "mode",
                performanceReason:
                  "It redraws the 2D title layer only; the shader pass is unchanged.",
                performanceRole: "responsiveness",
                target: "title.divider",
                type: "switch",
              },
              signatureFace: {
                applicability: { mode: "always" },
                defaultValue: "sans",
                description:
                  "The signature's own face; Manrope by default, as before.",
                label: "Signature typeface",
                orderRole: "mode",
                performanceReason:
                  "It redraws the 2D title layer only; the shader pass is unchanged.",
                performanceRole: "responsiveness",
                target: "title.signatureFace",
                type: typefacePickerControlType,
              },
              signature: {
                applicability: { mode: "always" },
                defaultValue: "",
                description:
                  "The last line: a handle, the series, an episode, a character. Its face and size are set below.",
                label: "Signature",
                orderRole: "primary",
                performanceReason:
                  "The signature is drawn on the 2D title layer; the shader pass is unchanged.",
                performanceRole: "responsiveness",
                target: "title.signature",
                textValueKind: "single-line",
                type: "text",
              },
              signatureSize: {
                applicability: { mode: "always" },
                defaultValue: TITLE_SIGNATURE_SIZE.default,
                description:
                  "Signature size, as a share of the phrase size.",
                label: "Signature size",
                max: TITLE_SIGNATURE_SIZE.max,
                min: TITLE_SIGNATURE_SIZE.min,
                orderRole: "primary",
                performanceReason:
                  "It redraws the 2D title layer only; the shader pass is unchanged.",
                performanceRole: "responsiveness",
                sliderValueKind: "continuous",
                step: 1,
                target: "title.signatureSize",
                type: "slider",
                unit: "%",
              },
            },
            id: "title-details",
            title: "Details",
          },
          {
            controls: {
              tint: {
                applicability: { mode: "always" },
                defaultValue: "white",
                description:
                  "The color of all the text: White, or one of the palette's colors lifted toward white by Tint strength.",
                label: "Color",
                orderRole: "color",
                performanceReason:
                  "It redraws the 2D title layer only; the shader pass is unchanged.",
                performanceRole: "responsiveness",
                target: "title.tint",
                type: textTintControlType,
              },
              tintAmount: {
                applicability: { mode: "always" },
                defaultValue: TITLE_TINT_AMOUNT.default,
                description:
                  "How much of the palette color the text takes: low is nearly white, 100 is the color itself. It has no effect while Text color is White.",
                label: "Tint strength",
                max: TITLE_TINT_AMOUNT.max,
                min: TITLE_TINT_AMOUNT.min,
                orderRole: "strength",
                performanceReason:
                  "It redraws the 2D title layer only; the shader pass is unchanged.",
                performanceRole: "responsiveness",
                sliderValueKind: "continuous",
                step: 1,
                target: "title.tintAmount",
                type: "slider",
                unit: "%",
              },
              glassLight: {
                applicability: { mode: "always" },
                defaultValue: TITLE_GLASS_LIGHT.default,
                description:
                  "How much the glass colors the text: all the text runs together from its own color at the top to the glass color behind it at the bottom. Nothing is drawn outside the letters. 0 is plain type.",
                label: "Glass light",
                max: TITLE_GLASS_LIGHT.max,
                min: TITLE_GLASS_LIGHT.min,
                orderRole: "strength",
                performanceReason:
                  "Glass light blurs only the title's own bounds on the 2D title layer; the shader pass is unchanged.",
                performanceRole: "responsiveness",
                sliderValueKind: "continuous",
                step: 1,
                target: "title.glassLight",
                type: "slider",
                unit: "%",
              },
              legibility: {
                applicability: { mode: "always" },
                defaultValue: null,
                description:
                  "Contrast of the text, in its own color, against the glass behind it, and a note when a weight is not in the face. It only warns; nothing is moved.",
                label: "Legibility",
                orderRole: "action",
                performanceReason:
                  "The reading is a read-only record; the shader never reads it.",
                performanceRole: "responsiveness",
                target: "title.legibility",
                type: titleLegibilityControlType,
              },
            },
            id: "text-color",
            title: "Text color",
          },
        ],
        title: "Controls",
      },
    },
    // Icon size has no slider: the knob on the icon pad writes it. Declared
    // here so it is saved, reloaded and carried in settings files.
    persistence: { additionalValueTargets: ["icon.size"] },
    settingsTransfer: { additionalValueTargets: ["icon.size"] },
    // The view is locked: the artboard is always framed in the free area, so
    // zoom and recentre controls would only fight it.
    toolbar: {
      history: true,
      radar: false,
      theme: true,
      zoom: false,
    },
  },
  modules: [
    mediaSourceModule(),
    imageExportModule(),
    timelineModule({ defaultDurationSeconds: MOTION_LOOP_SECONDS, mode: "playback" }),
    videoExportModule(),
  ],
});
