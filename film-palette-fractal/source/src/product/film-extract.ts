import type {
  ToolcraftCommand,
  ToolcraftImageAsset,
  ToolcraftState,
} from "@/toolcraft/runtime";

import {
  autoExtractSettings,
  extractFilmPalette,
  FILM_MAX_STOPS,
  FILM_MIN_STOPS,
  prepareFilmFrame,
  type FilmFrameSample,
  type FilmPaletteKind,
  type FilmPaletteMode,
  type FilmPaletteResult,
  type FilmPixels,
} from "./film-palette";
import { lightFromLightest } from "./light-field";

export const FILM_FRAMES_TARGET = "film.frames";
export const FILM_MAX_FRAMES = 30;

type ExtractContext = Readonly<{
  dispatch: (command: ToolcraftCommand) => void;
  reportFeedback: (feedback: Readonly<{ code: string; message: string }>) => void;
  reportProgress: (progress: number) => void;
  /**
   * Reads one frame's pixels. The Extract action leaves it out and reads the
   * bytes through resolveMediaResource; automatic extraction passes it to
   * decode from the thumbnail's local object URL.
   */
  readFramePixels?: (frame: ToolcraftImageAsset) => Promise<FilmPixels | null>;
  /**
   * Called with the settings key the extraction is about to write, just
   * before its apply, so automatic extraction can tell its own writes from
   * Mel's edits.
   */
  onApply?: (settingsKey: string) => void;
  resolveMediaResource: (
    resourceRef: string,
    options: Readonly<{ signal: AbortSignal }>,
  ) => Promise<Uint8Array | null>;
  state: ToolcraftState;
}>;

function readNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

/**
 * There is no Mode control: one frame is extracted as a Single frame (its
 * layout replicated), two or more as a Frame set (one colour per family for
 * the look of them all).
 */
export function filmModeFor(frameCount: number): FilmPaletteMode {
  return frameCount > 1 ? "set" : "single";
}

/** The extraction settings as read from the controls, clamped like the extractor reads them. */
export function readFilmSettings(values: Readonly<Record<string, unknown>>) {
  return {
    areaExponent: readNumber(values["film.areaWeight"], 0.6),
    minWeight: readNumber(values["film.minWeight"], 0.1),
    stops: Math.min(
      FILM_MAX_STOPS,
      Math.max(FILM_MIN_STOPS, readNumber(values["film.stops"], 8)),
    ),
  };
}

/** One string per combination of Colors to extract, Area weight and Min weight. */
export function filmSettingsKey(values: Readonly<Record<string, unknown>>): string {
  const { areaExponent, minWeight, stops } = readFilmSettings(values);
  return `${stops}|${areaExponent}|${minWeight}`;
}

/** The palette an extraction wrote, as one comparable string. */
export function filmPaletteKey(values: Readonly<Record<string, unknown>>): string {
  return JSON.stringify([values["palette.stops"], values["palette.positions"]]);
}

/** Frames in runtime media order, which is the order of the thumbnails. */
export function readFilmFrames(
  state: Pick<ToolcraftState, "mediaAssets">,
): ToolcraftImageAsset[] {
  return state.mediaAssets.filter(
    (asset): asset is ToolcraftImageAsset =>
      asset.assetKind === "image" &&
      asset.sourceTarget === FILM_FRAMES_TARGET &&
      asset.lifecycle === "ready",
  );
}

/**
 * The control values one Extract writes. Stops, positions with weights, and
 * the summary land together so the whole extraction is one undo step and one
 * redraw. Brightness, Saturation, and Glass are left alone on purpose: the
 * stops already carry the frame's real colour.
 */
export function filmPaletteValues(
  result: FilmPaletteResult,
  frames: number,
): Record<string, unknown> {
  // The light starts where the frame's lightest colour sat, facing outward.
  const light = lightFromLightest(result.stops);
  return {
    ...(light ? { "light.aim": light } : {}),
    "palette.positions": result.stops.map((stop) => ({
      weight: stop.weight,
      x: stop.x,
      y: stop.y,
    })),
    "palette.stops": result.stops.map((stop) => stop.hex),
  };
}

/** Reads an image's pixels through a 2D canvas. */
function pixelsOf(source: CanvasImageSource, width: number, height: number): FilmPixels {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Canvas 2D is unavailable for reading frames.");
  context.drawImage(source, 0, 0);
  const image = context.getImageData(0, 0, width, height);
  return { data: image.data, height: image.height, width: image.width };
}

/** Decodes one frame from a local object URL (a thumbnail's presentation URL). */
export async function decodeFrameUrl(url: string): Promise<FilmPixels | null> {
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
  } catch {
    return null;
  }
  return pixelsOf(image, image.naturalWidth, image.naturalHeight);
}

/** Decodes one frame in the browser. The bytes come from local IndexedDB. */
async function decodeFrame(
  bytes: Uint8Array,
  mimeType: string,
): Promise<FilmPixels> {
  const bitmap = await createImageBitmap(
    new Blob([bytes as BlobPart], { type: mimeType }),
  );
  try {
    return pixelsOf(bitmap, bitmap.width, bitmap.height);
  } finally {
    bitmap.close();
  }
}

/**
 * Extract action. Reads the loaded frames from the runtime media store,
 * decodes them in the browser, and writes the palette back in one apply.
 * Each frame is cropped and downscaled straight after decode, so a 30-frame
 * set never holds more than one full-size frame in memory.
 *
 * With `auto`, used when new frames arrive, the colour count, Area weight and
 * Min weight are measured on the frames first (see autoExtractSettings) and
 * written to their sliders in the same apply, so it stays one undo step.
 */
export async function runFilmExtraction(
  context: ExtractContext,
  auto = false,
): Promise<Readonly<{ palette: string; settings: string }> | null> {
  const { dispatch, reportFeedback, reportProgress, resolveMediaResource, state } =
    context;
  const loaded = readFilmFrames(state);
  const mode = filmModeFor(loaded.length);
  if (loaded.length === 0) {
    reportFeedback({
      code: "film.no-frames",
      message: "Load at least one frame before extracting.",
    });
    return null;
  }
  const frames = mode === "single" ? loaded.slice(0, 1) : loaded;

  const controller = new AbortController();
  const samples: FilmFrameSample[] = [];
  for (const [index, frame] of frames.entries()) {
    let pixels: FilmPixels | null;
    if (context.readFramePixels) {
      pixels = await context.readFramePixels(frame);
    } else {
      const bytes = await resolveMediaResource(frame.resourceRef, {
        signal: controller.signal,
      });
      pixels = bytes ? await decodeFrame(bytes, frame.mimeType) : null;
    }
    if (!pixels) continue;
    samples.push(prepareFilmFrame(pixels, frame.transform));
    reportProgress((index + 1) / (frames.length + 1));
  }
  if (samples.length === 0) {
    reportFeedback({
      code: "film.frames-unavailable",
      message: "The loaded frames could not be read. Load them again.",
    });
    return null;
  }

  let result: FilmPaletteResult;
  let chosen: Record<string, number> = {};
  try {
    let options = { ...readFilmSettings(state.values), mode };
    if (auto) {
      const settings = autoExtractSettings(samples, mode);
      options = { ...options, areaExponent: settings.areaWeight, minWeight: settings.minWeight, stops: settings.stops };
      chosen = {
        "film.areaWeight": settings.areaWeight,
        "film.minWeight": settings.minWeight,
        "film.stops": settings.stops,
      };
    }
    result = extractFilmPalette(samples, options);
  } catch (error) {
    reportFeedback({
      code: "film.extract-failed",
      message: error instanceof Error ? error.message : "Extraction failed.",
    });
    return null;
  }
  reportProgress(1);

  const values = { ...chosen, ...filmPaletteValues(result, samples.length) };
  const written = { ...state.values, ...values };
  context.onApply?.(filmSettingsKey(written));
  dispatch({
    label: auto ? "Extract film palette (auto)" : "Extract film palette",
    type: "controls.apply",
    values,
  });
  return { palette: filmPaletteKey(written), settings: filmSettingsKey(written) };
}
