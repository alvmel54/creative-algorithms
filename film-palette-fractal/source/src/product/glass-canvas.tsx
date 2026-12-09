"use client";

import * as React from "react";

import {
  useToolcraftDispatch,
  useToolcraftEvaluatedValues,
  useToolcraftMediaPresentationUrls,
  useToolcraftProductSceneFrame,
  useToolcraftSelector,
} from "@/toolcraft/runtime/react";

import styles from "./glass-canvas.module.css";
import { createGlassRenderer, type GlassRenderer } from "./glass-gl";
import { readGlassParams } from "./glass-params";
import { MOTION_LOOP_SECONDS, motionValuesAt, readMotionSpeed } from "./light-motion";
import {
  drawTitleCard,
  measureWith,
  planTitleCard,
  readTitleCard,
  titleFontLoadSpecs,
  titleTextBoxes,
  transformedLogoAspect,
  textContrast,
  type TitleLogoImage,
  type TitleLogoTransform,
} from "./title-card";
import {
  loadTitleLogo,
  readTitleLogoAsset,
  setTitleLegibility,
} from "./title-logo";
import { buildIconMask, readIconAsset } from "./icon-mask";

/** Gap to the window edge when no panel sets one. */
const FIT_MARGIN = 10;
/** Runtime zoom is a percentage, 100 being 1:1, clamped to this range. */
const ZOOM_MIN = 25;
const ZOOM_MAX = 400;

type View = Readonly<{ offset: { x: number; y: number }; zoom: number }>;

/**
 * Where the artboard must sit: as large as fits in the free area beside the
 * floating Controls panel, centred in it. The panel can dock left or right.
 */
function fittedView(size: Readonly<{ height: number; width: number }>): View | null {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const panel = document
    .querySelector('[data-panel-id="controls"]')
    ?.getBoundingClientRect();
  // The artboard fills the free area edge to edge, keeping the same gap the
  // floating panel keeps from the window, so both read as one layout. The
  // toolbar floats over the artwork rather than shrinking it.
  const gap = panel && panel.width > 0 ? Math.max(0, panel.top) : FIT_MARGIN;
  let left = 0;
  let right = width;
  if (panel && panel.width > 0) {
    if (panel.left + panel.width / 2 > width / 2) right = panel.left;
    else left = panel.right;
  }
  const freeWidth = right - left - 2 * gap;
  const freeHeight = height - 2 * gap;
  if (freeWidth <= 0 || freeHeight <= 0) return null;
  const zoom = Math.min(
    ZOOM_MAX,
    Math.max(
      ZOOM_MIN,
      // Hundredths of a percent: exact enough to fill, never enough to overflow.
      Math.floor(
        100 * Math.min((100 * freeWidth) / size.width, (100 * freeHeight) / size.height),
      ) / 100,
    ),
  );
  return {
    offset: {
      x: Math.round((left + right) / 2 - width / 2),
      y: 0,
    },
    zoom,
  };
}

/**
 * Locks the view. The artboard is always framed in the free area; a wheel
 * zoom, a pinch, a window resize, or the panel collapsing or moving all lead
 * back to the fitted view. Zoom and recentre are off in the toolbar, and the
 * canvas is not draggable, so nothing else competes for the view.
 */
function useLockedArtboardView(): void {
  const dispatch = useToolcraftDispatch();
  const canvas = useToolcraftSelector((state) => state.canvas);
  const [layoutTick, setLayoutTick] = React.useState(0);

  React.useEffect(() => {
    const bump = () => setLayoutTick((tick) => tick + 1);
    window.addEventListener("resize", bump);
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(bump);
    const panel = document.querySelector('[data-panel-id="controls"]');
    if (panel && observer) observer.observe(panel);
    return () => {
      window.removeEventListener("resize", bump);
      observer?.disconnect();
    };
  }, []);

  React.useEffect(() => {
    // A timeout rather than an animation frame: frames pause while the window
    // is hidden, and the lock must still hold. Layout is all it needs.
    const timer = window.setTimeout(() => {
      const view = fittedView(canvas.size);
      if (!view) return;
      if (
        view.zoom === canvas.zoom &&
        view.offset.x === canvas.offset.x &&
        view.offset.y === canvas.offset.y
      ) {
        return;
      }
      dispatch({ offset: view.offset, type: "canvas.setViewport", zoom: view.zoom });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [
    canvas.offset.x,
    canvas.offset.y,
    canvas.size,
    canvas.zoom,
    dispatch,
    layoutTick,
  ]);
}

/**
 * Keeps the view still: a wheel, a trackpad pinch or a Safari gesture over the
 * artwork does nothing, instead of zooming and then snapping back to the
 * locked view (the glitch Mel saw). The Controls panel and other floating
 * panels still scroll. Listens on the window in the capture phase, so the
 * runtime's own canvas gesture handlers never see the event.
 */
function useStillCanvasWheel(): void {
  React.useEffect(() => {
    const options: AddEventListenerOptions = { capture: true, passive: false };
    const block = (event: Event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target?.closest('[data-slot="toolcraft-runtime-canvas"]')) return;
      if (target.closest('[data-slot="toolcraft-runtime-panel-host"]')) return;
      event.preventDefault();
      event.stopPropagation();
    };
    const types = ["wheel", "gesturestart", "gesturechange", "gestureend"];
    for (const type of types) window.addEventListener(type, block, options);
    return () => {
      for (const type of types) window.removeEventListener(type, block, options);
    };
  }, []);
}

/**
 * The runtime timeline stays, because the MP4 export runs on it, but its
 * panel is hidden (glass-canvas.module.css) and it is held still at 0 with a
 * fixed 8 s loop. So a PNG export, which renders at the playhead, is always
 * the start of the loop: the light where it was set. The preview runs its own
 * clock instead (usePreviewClock).
 */
function useHeldTimeline(): void {
  const dispatch = useToolcraftDispatch();
  const timeline = useToolcraftSelector((state) => state.timeline);
  React.useEffect(() => {
    if (timeline.isPlaying) dispatch({ isPlaying: false, type: "timeline.setPlaying" });
    if (timeline.currentTimeSeconds !== 0) {
      dispatch({ currentTimeSeconds: 0, type: "timeline.setCurrentTime" });
    }
    if (timeline.durationSeconds !== MOTION_LOOP_SECONDS) {
      dispatch({ durationSeconds: MOTION_LOOP_SECONDS, type: "timeline.setDuration" });
    }
  }, [dispatch, timeline.currentTimeSeconds, timeline.durationSeconds, timeline.isPlaying]);
}

/**
 * Seconds into the loop for the preview, counted from when motion turned on,
 * so the light always sets off from where it was set. Runs only while motion
 * is on; with Speed 0 it stays at 0 and nothing redraws.
 */
function usePreviewClock(motionOn: boolean): number {
  const [seconds, setSeconds] = React.useState(0);
  React.useEffect(() => {
    if (!motionOn) {
      setSeconds(0);
      return;
    }
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      setSeconds(((now - start) / 1000) % MOTION_LOOP_SECONDS);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [motionOn]);
  return seconds;
}

/**
 * Bumps once every face the card uses (phrase weight, highlighted words,
 * details, signature) is ready, so text is re-measured in them. A face is
 * only fetched (from the app bundle) when chosen, so the extra faces and
 * weights cost nothing until used.
 */
function useTitleFontsReady(fontKey: string): number {
  const [tick, setTick] = React.useState(0);
  React.useEffect(() => {
    if (typeof document === "undefined" || !document.fonts) return;
    let live = true;
    const fonts = fontKey.split("|");
    void Promise.all(fonts.map((font) => document.fonts.load(font))).then(() => {
      if (live) setTick((value) => value + 1);
    });
    return () => {
      live = false;
    };
  }, [fontKey]);
  return tick;
}

type TitleLogo = Readonly<{
  image: TitleLogoImage | null;
  transform: TitleLogoTransform | undefined;
}>;

/** The uploaded logo, decoded once per resource, with its rotate and flip. */
function useTitleLogo(): TitleLogo {
  const asset = useToolcraftSelector((state) => readTitleLogoAsset(state));
  const assets = React.useMemo(() => (asset ? [asset] : []), [asset]);
  const url = useToolcraftMediaPresentationUrls(assets).get(asset?.id ?? "");
  const [logo, setLogo] = React.useState<TitleLogoImage | null>(null);
  React.useEffect(() => {
    if (!asset || !url) {
      setLogo(null);
      return;
    }
    let live = true;
    void loadTitleLogo(asset.resourceRef, url).then((image) => {
      if (live) setLogo(image);
    });
    return () => {
      live = false;
    };
  }, [asset, url]);
  const transform = asset?.transform;
  return React.useMemo(() => ({ image: logo, transform }), [logo, transform]);
}

/**
 * The uploaded series icon, decoded once per resource. It shares the logo's
 * decode cache, which is keyed by resource, so the export finds it too.
 */
function useIconImage(): Readonly<{
  image: TitleLogoImage | null;
  key: string | null;
  transform: TitleLogoTransform | undefined;
}> {
  const asset = useToolcraftSelector((state) => readIconAsset(state));
  const assets = React.useMemo(() => (asset ? [asset] : []), [asset]);
  const url = useToolcraftMediaPresentationUrls(assets).get(asset?.id ?? "");
  const [image, setImage] = React.useState<TitleLogoImage | null>(null);
  React.useEffect(() => {
    if (!asset || !url) {
      setImage(null);
      return;
    }
    let live = true;
    void loadTitleLogo(asset.resourceRef, url).then((decoded) => {
      if (live) setImage(decoded);
    });
    return () => {
      live = false;
    };
  }, [asset, url]);
  const key = asset?.resourceRef ?? null;
  const transform = asset?.transform;
  return React.useMemo(() => ({ image, key, transform }), [image, key, transform]);
}

/** How long the contrast reading waits for a drag to settle. */
const CONTRAST_DELAY = 150;

/** Preview pixels per CSS pixel on top of the screen ratio (Toolcraft's max). */
const PREVIEW_RENDER_SCALE = 2;

/**
 * Product output for the finite artboard (16:9 by default). The WebGL program is created once
 * per mount; every control change uploads uniforms and redraws one triangle.
 */
export function GlassCanvas(): React.JSX.Element | null {
  const frame = useToolcraftProductSceneFrame();
  const values = useToolcraftEvaluatedValues();
  useLockedArtboardView();
  useStillCanvasWheel();
  useHeldTimeline();
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const titleRef = React.useRef<HTMLCanvasElement | null>(null);
  const fontsReady = useTitleFontsReady(titleFontLoadSpecs(readTitleCard(values)).join("|"));
  const logo = useTitleLogo();
  const icon = useIconImage();
  const rendererRef = React.useRef<GlassRenderer | null>(null);
  const [ready, setReady] = React.useState(false);

  const attach = React.useCallback((node: HTMLCanvasElement | null) => {
    canvasRef.current = node;
    if (!node) {
      rendererRef.current?.dispose();
      rendererRef.current = null;
      setReady(false);
      return;
    }
    rendererRef.current = createGlassRenderer(node);
    setReady(rendererRef.current !== null);
  }, []);

  React.useEffect(
    () => () => {
      rendererRef.current?.dispose();
      rendererRef.current = null;
    },
    [],
  );

  const rect = frame.kind === "ready" ? frame.rect : null;
  // Resolution scale is hidden (blueprint panel-v9): it only sharpened the
  // preview, so the preview always renders at the sharpest step.
  const renderScale = PREVIEW_RENDER_SCALE;
  // The preview loops on its own clock while Speed is above 0; a still
  // artwork does not redraw.
  const motionOn = readMotionSpeed(values) > 0;
  const clockTime = usePreviewClock(motionOn);
  const params = React.useMemo(
    () =>
      readGlassParams(
        motionOn
          ? motionValuesAt(values, { currentTimeSeconds: clockTime, durationSeconds: MOTION_LOOP_SECONDS })
          : values,
      ),
    [clockTime, motionOn, values],
  );
  const iconMask = React.useMemo(
    () => (icon.image && icon.key ? buildIconMask(icon.key, icon.image, params.icon.softness, icon.transform) : null),
    [icon, params.icon.softness],
  );

  React.useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer || !rect) return;
    const ratio =
      (typeof window === "undefined" ? 1 : window.devicePixelRatio || 1) *
      renderScale;
    renderer.setIcon(iconMask);
    renderer.render(params, rect.width * ratio, rect.height * ratio);
  }, [iconMask, params, ready, rect, renderScale]);

  const card = React.useMemo(() => readTitleCard(values), [values]);

  // The title is a second 2D layer over the glass, drawn by the same code the
  // export uses. Then the glass behind the text is read back for contrast.
  React.useEffect(() => {
    const canvas = titleRef.current;
    if (!canvas || !rect) return;
    const ratio =
      (typeof window === "undefined" ? 1 : window.devicePixelRatio || 1) *
      renderScale;
    const width = Math.max(1, Math.round(rect.width * ratio));
    const height = Math.max(1, Math.round(rect.height * ratio));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.clearRect(0, 0, width, height);
    const plan = planTitleCard(
      card,
      { height, width, x: 0, y: 0 },
      transformedLogoAspect(logo.image, logo.transform),
      measureWith(context),
    );
    const glass = rendererRef.current?.canvas;
    drawTitleCard(
      context,
      plan,
      logo.image,
      card.logoWhite,
      logo.transform,
      glass
        ? {
            amount: card.glassLight,
            frame: { height, width, x: 0, y: 0 },
            glass,
            includeLogo: card.lightLogo,
          }
        : undefined,
      card.textColor,
    );

    const timer = window.setTimeout(() => {
      const renderer = rendererRef.current;
      const boxes = titleTextBoxes(plan);
      if (!renderer || boxes.length === 0) {
        setTitleLegibility({ contrast: null, shrunk: plan.shrunk });
        return;
      }
      // Glass pixels may differ in size from the overlay: map between them.
      const sx = renderer.canvas.width / width;
      const sy = renderer.canvas.height / height;
      const parts = boxes.map((box) =>
        renderer.readPixels(box.x * sx, box.y * sy, box.width * sx, box.height * sy),
      );
      const pixels = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
      let offset = 0;
      for (const part of parts) {
        pixels.set(part, offset);
        offset += part.length;
      }
      const contrast = textContrast(pixels, card.textColor);
      setTitleLegibility({
        contrast: contrast === null ? null : Math.round(contrast * 10) / 10,
        shrunk: plan.shrunk,
      });
    }, CONTRAST_DELAY);
    return () => window.clearTimeout(timer);
  }, [card, fontsReady, logo, params, rect, renderScale]);

  if (!rect) return null;

  return (
    <div className={styles.stack}>
      <canvas
        className={styles.surface}
        data-toolcraft-product-output
        data-testid="glass-output"
        ref={attach}
      />
      <canvas
        className={styles.overlay}
        data-testid="title-overlay"
        ref={titleRef}
      />
    </div>
  );
}
