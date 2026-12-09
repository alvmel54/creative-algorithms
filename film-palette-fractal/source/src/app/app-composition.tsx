import { composeToolcraftApp } from "@/toolcraft/runtime/react";

import { GlassCanvas } from "@/product/glass-canvas";
import {
  glassRasterFrameRenderer,
  glassSceneBoundsProvider,
} from "@/product/glass-export";
import { shufflePaletteValues } from "@/product/palette-shuffle";
import {
  TypeLookPicker,
  typeLookPickerControlType,
} from "@/product/type-look-picker-control";
import { lightVariation } from "@/product/light-field";
import { FilmAutoExtract } from "@/product/film-auto-extract";
import { glassRendererPipeline } from "@/product/glass-pipeline";
import {
  PaletteStopGrid,
  paletteGridControlType,
} from "@/product/palette-grid-control";
import {
  PaletteStopList,
  paletteStopListControlType,
} from "@/product/palette-stops-control";
import {
  TitleLegibility,
  titleLegibilityControlType,
} from "@/product/title-legibility-control";
import { TextTintPicker, textTintControlType } from "@/product/text-tint-control";
import {
  TypefacePicker,
  typefacePickerControlType,
} from "@/product/typeface-picker-control";
import { LightAimPad, lightAimControlType } from "@/product/light-aim-control";
import { IconPad, iconPadControlType } from "@/product/icon-pad-control";

import {
  appSchema,
  LIGHT_VARIATION_ACTION,
  PALETTE_SHUFFLE_ACTION,
} from "./app-schema";

export const appComposition = composeToolcraftApp(appSchema, {
  actions: {
    onPanelAction: (context) => {
      const { action, dispatch, state } = context;
      if (action.value === LIGHT_VARIATION_ACTION) {
        // Angle and position in one apply: one undo step, one redraw. The
        // light's reach and the colours' places stay as they are.
        dispatch({
          label: "New light",
          type: "controls.apply",
          values: lightVariation(Math.random, state.values["light.aim"]),
        });
        return;
      }

      if (action.value === PALETTE_SHUFFLE_ACTION) {
        // One apply, so a shuffle is a single undo step and one redraw.
        dispatch({
          label: "Randomize palette",
          type: "controls.apply",
          values: shufflePaletteValues(state.values),
        });
      }
    },
  },
  controls: {
    renderers: {
      [paletteGridControlType]: PaletteStopGrid,
      [paletteStopListControlType]: PaletteStopList,
      [titleLegibilityControlType]: TitleLegibility,
      [textTintControlType]: TextTintPicker,
      [typeLookPickerControlType]: TypeLookPicker,
      [typefacePickerControlType]: TypefacePicker,
      [lightAimControlType]: LightAimPad,
      [iconPadControlType]: IconPad,
    },
  },
  renderer: { pipelineRegistration: glassRendererPipeline },
  scene: {
    // FilmAutoExtract renders nothing; it extracts when new frames arrive and
    // when the extraction settings change, so there is no Extract button.
    canvasContent: (
      <>
        <GlassCanvas />
        <FilmAutoExtract />
      </>
    ),
    rasterFrameRenderer: glassRasterFrameRenderer,
    // Frames are source material for Extract, not artwork: keep them off the
    // canvas and out of the export.
    renderDefaultCanvasMedia: false,
    sceneBoundsProvider: glassSceneBoundsProvider,
  },
});
