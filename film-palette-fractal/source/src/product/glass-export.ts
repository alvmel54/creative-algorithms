import {
  getToolcraftFiniteArtboardRect,
  type ToolcraftProductSceneBoundsProvider,
} from "@/toolcraft/runtime";
import type { ToolcraftProductExportRenderer } from "@/toolcraft/runtime";

import { createGlassRenderer } from "./glass-gl";
import { readGlassParams } from "./glass-params";
import { motionValuesAt } from "./light-motion";
import {
  drawTitleCard,
  measureWith,
  planTitleCard,
  readTitleCard,
  titleFontLoadSpecs,
  transformedLogoAspect,
} from "./title-card";
import { decodedTitleLogo, readTitleLogoAsset } from "./title-logo";
import { buildIconMask, readIconAsset } from "./icon-mask";

const MAX_EDGE = 8192;

/**
 * One square product frame in both finite and infinite modes, so live output
 * and runtime-owned export always share the same rect.
 */
export const glassSceneBoundsProvider: ToolcraftProductSceneBoundsProvider = ({
  state,
}) => [getToolcraftFiniteArtboardRect(state.canvas.size)];

/** Renders the same shader offscreen and paints it into the export frame. */
export const glassRasterFrameRenderer: ToolcraftProductExportRenderer = {
  baseFileName: "film-fractal-glass",
  renderFrame: async ({ context, frame, pixelRatio, state }) => {
    const scale = Math.max(1, pixelRatio || 1);
    const width = Math.min(MAX_EDGE, Math.max(1, Math.round(frame.width * scale)));
    const height = Math.min(
      MAX_EDGE,
      Math.max(1, Math.round(frame.height * scale)),
    );

    // The title is resolved first: it needs the logo and the fonts, and once
    // drawn it reads the offscreen glass, which must still be alive.
    const card = readTitleCard(state.values);
    const asset = readTitleLogoAsset(state);
    const logo = asset ? await decodedTitleLogo(asset.resourceRef) : null;
    const hasTitle = Boolean(card.phrase || card.signature || logo);
    if (hasTitle && typeof document !== "undefined" && document.fonts) {
      // Ask for every face the card uses explicitly: fonts.ready alone does
      // not load a face nothing on the page has used yet.
      await Promise.all(titleFontLoadSpecs(card).map((font) => document.fonts.load(font)));
      await document.fonts.ready;
    }

    const offscreen = document.createElement("canvas");
    offscreen.width = width;
    offscreen.height = height;
    const renderer = createGlassRenderer(offscreen);
    if (!renderer) {
      throw new Error("WebGL is unavailable, so the artwork cannot be exported.");
    }

    try {
      // Light motion: the light where the playhead puts it. Each video frame
      // follows the loop; the playhead is held at 0 otherwise, so a PNG is the
      // start of the loop (the light where it was set).
      const params = readGlassParams(motionValuesAt(state.values, state.timeline));
      // The icon the preview decoded, softened the same way.
      const iconAsset = readIconAsset(state);
      const iconImage = iconAsset ? await decodedTitleLogo(iconAsset.resourceRef) : null;
      renderer.setIcon(
        iconAsset && iconImage ? buildIconMask(iconAsset.resourceRef, iconImage, params.icon.softness, iconAsset.transform) : null,
      );
      renderer.render(params, width, height);
      context.drawImage(
        offscreen,
        frame.x,
        frame.y,
        frame.width,
        frame.height,
      );
      if (!hasTitle) return;
      // The same title card the preview draws, planned in frame units so it
      // lands where it sat on screen.
      const plan = planTitleCard(
        card,
        frame,
        transformedLogoAspect(logo, asset?.transform),
        measureWith(context),
      );
      drawTitleCard(
        context,
        plan,
        logo,
        card.logoWhite,
        asset?.transform,
        { amount: card.glassLight, frame, glass: offscreen, includeLogo: card.lightLogo },
        card.textColor,
      );
    } finally {
      renderer.dispose(true);
    }
  },
};
