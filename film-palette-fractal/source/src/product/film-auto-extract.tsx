import * as React from "react";

import {
  useToolcraft,
  useToolcraftMediaPresentationUrls,
} from "@/toolcraft/runtime/react";

import {
  decodeFrameUrl,
  FILM_FRAMES_TARGET,
  filmSettingsKey,
  readFilmFrames,
  runFilmExtraction,
} from "./film-extract";

/**
 * How long the frames or the extraction settings must stay still before one
 * extraction runs. A slider drag writes many values; this waits for the
 * release, and a drop of several frames for the last one.
 */
export const AUTO_EXTRACT_SETTLE_MS = 400;

/**
 * Extracts on its own, so the panel needs no Extract button:
 *
 * - New frames: the colour count, Area weight and Min weight are measured on
 *   them first and written to their sliders in the same undo step.
 * - Colors to extract, Area weight or Min weight edited by hand: once the
 *   pointer is released, the palette is extracted again with those
 *   settings, as its own undo step.
 * - A frame deleted: every loaded frame counts (one frame is a Single frame,
 *   several a Frame set), so the palette is extracted again from the rest.
 *   With no frames left the palette stays as it is.
 *
 * Only a real edit counts. Frames and settings already saved when the app
 * opens never trigger it, so reopening keeps Mel's palette; the settings an
 * extraction writes itself are ignored; and Undo or Redo never extract (an
 * edit empties the redo stack, history navigation does not), so Undo first
 * restores the previous palette, then the previous slider value. Without
 * frames, the sliders do nothing. Renders nothing.
 */
export function FilmAutoExtract(): null {
  const { dispatch, state } = useToolcraft();
  const stateRef = React.useRef(state);
  stateRef.current = state;

  const all = state.mediaAssets.filter((asset) => asset.sourceTarget === FILM_FRAMES_TARGET);
  const known = React.useRef<Set<string> | null>(null);
  if (known.current === null) known.current = new Set(all.map((asset) => asset.id));

  const ready = React.useMemo(() => readFilmFrames(state), [state.mediaAssets]);
  const urls = useToolcraftMediaPresentationUrls(ready);
  const settling = all.some(
    (asset) => !("lifecycle" in asset) || asset.lifecycle !== "ready",
  );
  const fresh = ready.some((asset) => !known.current!.has(asset.id));
  const resolved = ready.every((asset) => urls.has(asset.id));

  // Was a frame deleted since the last extraction?
  const ids = all.map((asset) => asset.id);
  const previousIds = React.useRef(ids);
  const removed = React.useRef(false);
  if (ids.join(",") !== previousIds.current.join(",")) {
    if (previousIds.current.some((id) => !ids.includes(id))) removed.current = true;
    previousIds.current = ids;
  }

  // Did Mel edit the extraction settings since the last extraction?
  const settings = filmSettingsKey(state.values);
  const previous = React.useRef(settings);
  const own = React.useRef<string | null>(null);
  const edited = React.useRef(false);
  if (settings !== previous.current) {
    previous.current = settings;
    if (settings === own.current) own.current = null;
    else edited.current = state.history.redo.length === 0;
  }
  const running = React.useRef(false);
  const [finished, setFinished] = React.useState(0);

  // A slider drag holds the pointer down: wait for the release.
  const [pressed, setPressed] = React.useState(false);
  React.useEffect(() => {
    const down = () => setPressed(true);
    const up = () => setPressed(false);
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
    return () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
    };
  }, []);

  const pending: "auto" | "settings" | null = fresh
    ? "auto"
    : (edited.current || removed.current) && ready.length > 0
      ? "settings"
      : null;

  React.useEffect(() => {
    if (pending === null || settling || !resolved || (pending === "settings" && pressed)) return;
    const timer = window.setTimeout(() => {
      if (running.current) return;
      const auto = pending === "auto";
      running.current = true;
      edited.current = false;
      removed.current = false;
      if (auto) for (const asset of stateRef.current.mediaAssets) known.current!.add(asset.id);
      void runFilmExtraction(
        {
          dispatch,
          // Only a write that moves the settings needs recognising.
          onApply: (key) => {
            own.current = key !== previous.current ? key : null;
          },
          reportFeedback: (feedback) => console.warn(feedback.message),
          readFramePixels: async (frame) => {
            const url = urls.get(frame.id);
            return url ? decodeFrameUrl(url) : null;
          },
          reportProgress: () => {},
          resolveMediaResource: async () => null,
          state: stateRef.current,
        },
        auto,
      ).finally(() => {
        running.current = false;
        setFinished((count) => count + 1);
      });
    }, AUTO_EXTRACT_SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [dispatch, finished, pending, pressed, resolved, settings, settling, urls]);

  return null;
}
