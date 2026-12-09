/**
 * Light in motion (blueprints `2026-12-07-film-fractal-glass-light-motion` and
 * `2026-12-08-film-fractal-glass-ui-restructure`): only the light moves behind
 * the glass, along a closed path, so the ribs seem to run while the glass, the
 * icon and the text stay put. Motion is a pure change of control values at a
 * loop progress: the shader and the glass model are untouched, refraction
 * stays horizontal.
 *
 * Every path is periodic in the loop and at rest at progress 0, so the first
 * frame is the light where it was set and the last frame stitches to the
 * first.
 */

import { getToolcraftTimelineLoopProgress } from "@/toolcraft/runtime";

import { readLightAim } from "./light-field";

export const MOTION_PATH_OPTIONS = [
  { label: "Orbit", value: "orbit" },
  { label: "Sway", value: "sway" },
  { label: "Rise", value: "rise" },
  { label: "Turn", value: "turn" },
  { label: "Drift", value: "drift" },
  { label: "Breathe", value: "breathe" },
] as const;

export type MotionPath = (typeof MOTION_PATH_OPTIONS)[number]["value"];

/**
 * Speed: how far the light travels in one loop, so with the loop length fixed
 * by the timeline it is how fast it moves. 0 is a still artwork (it replaces
 * the old Light motion switch); 40 matches the old default Travel. Steps of 5
 * keep the slider discrete (21 positions), so "Speed above 0" can gate Path.
 */
export const MOTION_SPEED = { default: 0, max: 100, min: 0, step: 5 } as const;
/**
 * Laps: how many times the light runs its path in one timeline loop. Speed
 * sets how big the path is; Laps makes it run that path faster. Whole laps
 * only, so the loop still closes with no seam.
 */
export const MOTION_LAPS_OPTIONS = [
  { label: "1×", value: "1" },
  { label: "2×", value: "2" },
  { label: "3×", value: "3" },
  { label: "4×", value: "4" },
] as const;
/** The loop length the timeline opens with (Mel: a 6 to 10 second loop). */
export const MOTION_LOOP_SECONDS = 8;

/** At full Speed: how far the light point moves, as a share of the frame. */
const ORBIT_RADIUS = { x: 0.25, y: 0.15 } as const;
const SWAY_RADIUS = 0.25;
const RISE_RADIUS = 0.2;
/** At full Speed, Turn swings the light (or the palette) this many degrees each way. */
const TURN_DEGREES = 45;
/** At full Speed, Drift wanders this far: a slow figure that comes back on itself. */
const DRIFT_RADIUS = { x: 0.16, y: 0.1 } as const;
/** In the Field style, each colour drifts on its own circle of this radius. */
const DRIFT_PLACE_RADIUS = 0.08;
/** At full Speed, Breathe widens the light's reach by this much (of 100). */
const BREATHE_SPREAD = 40;
/** At full Speed, Breathe spreads the palette's places out by this factor. */
const BREATHE_SCALE = 0.5;

/**
 * speed is 0..1: how far the light travels, as a share of the full path.
 * laps is a whole number of runs along that path per loop.
 */
export type MotionSettings = Readonly<{
  enabled: boolean;
  laps: number;
  path: MotionPath;
  speed: number;
}>;

/** Speed as a clamped 0..100 number; anything unreadable is still (0). */
export function readMotionSpeed(values: Record<string, unknown>): number {
  const speed = values["motion.speed"];
  return typeof speed === "number" && Number.isFinite(speed)
    ? Math.min(MOTION_SPEED.max, Math.max(MOTION_SPEED.min, speed))
    : MOTION_SPEED.default;
}

/** Laps as a whole number 1..4; anything unreadable is one lap. */
export function readMotionLaps(values: Record<string, unknown>): number {
  const laps = MOTION_LAPS_OPTIONS.find((option) => option.value === values["motion.laps"]);
  return laps ? Number(laps.value) : 1;
}

export function readMotion(values: Record<string, unknown>): MotionSettings {
  const speed = readMotionSpeed(values);
  return {
    enabled: speed > 0,
    laps: readMotionLaps(values),
    path: MOTION_PATH_OPTIONS.find((option) => option.value === values["motion.path"])?.value ?? "orbit",
    speed: speed / 100,
  };
}

/** A move relative to the rest: shift, rotation in degrees, and spread 0..1. */
type Offset = Readonly<{ dx: number; dy: number; grow: number; spin: number }>;

const REST: Offset = { dx: 0, dy: 0, grow: 0, spin: 0 };

/** The loop progress wrapped into one turn, so the end is exactly the start. */
function loopTurn(progress: number): number {
  return 2 * Math.PI * (progress - Math.floor(progress));
}

/** sin(k·turn + phase) − sin(phase): periodic, and 0 at rest. */
function wave(turn: number, k: number, phase: number): number {
  return Math.sin(k * turn + phase) - Math.sin(phase);
}

/** Where the light is at a loop progress, relative to where it was set. */
export function motionOffset(motion: MotionSettings, progress: number): Offset {
  const turn = loopTurn(progress);
  const t = motion.speed;
  switch (motion.path) {
    case "orbit":
      // An ellipse through the set point: (cos - 1, sin) starts at rest.
      return { ...REST, dx: ORBIT_RADIUS.x * t * (Math.cos(turn) - 1), dy: ORBIT_RADIUS.y * t * Math.sin(turn) };
    case "sway":
      return { ...REST, dx: SWAY_RADIUS * t * Math.sin(turn) };
    case "rise":
      // Up first: the frame's y grows downward.
      return { ...REST, dy: -RISE_RADIUS * t * Math.sin(turn) };
    case "turn":
      return { ...REST, spin: TURN_DEGREES * t * Math.sin(turn) };
    case "drift":
      // Two incommensurate-looking but whole-number rhythms per axis, so the
      // figure never repeats inside the loop and still closes at its end.
      return {
        ...REST,
        dx: DRIFT_RADIUS.x * t * (0.7 * wave(turn, 1, 0.4) + 0.3 * wave(turn, 3, 1.3)),
        dy: DRIFT_RADIUS.y * t * (0.6 * wave(turn, 2, 2.1) + 0.4 * wave(turn, 1, 0.9)),
      };
    case "breathe":
      // (1 - cos) / 2 rises from 0 to 1 and back over one loop.
      return { ...REST, grow: (t * (1 - Math.cos(turn))) / 2 };
  }
}

type StopPosition = { weight?: unknown; x?: unknown; y?: unknown };

/**
 * The control values at a loop progress. In the Light style the light point
 * moves, turns, or its reach breathes; in the Field style the palette's places
 * move together, turn about their centre, spread out and back, or (Drift) each
 * wander on their own circle. With motion off the values come back as they
 * are, the same object, so nothing downstream changes.
 */
export function motionValues(
  values: Record<string, unknown>,
  progress: number,
): Record<string, unknown> {
  const motion = readMotion(values);
  if (!motion.enabled || motion.speed === 0) return values;
  // Whole laps keep the seam closed: progress 1 times any whole number wraps to 0.
  const lapProgress = progress * motion.laps;
  const offset = motionOffset(motion, lapProgress);
  const atRest = offset.dx === 0 && offset.dy === 0 && offset.grow === 0 && offset.spin === 0;
  if (atRest && !(motion.path === "drift" && values["style.mode"] !== "light")) return values;

  // Orbit swings toward the middle of the frame, so a light set near an edge
  // does not run off it.
  const toward = (x: number) => (motion.path === "orbit" && x < 0.5 ? -1 : 1);

  if (values["style.mode"] === "light") {
    const aim = readLightAim(values["light.aim"], values["light.spread"]);
    return {
      ...values,
      "light.aim": {
        ...aim,
        angle: (((aim.angle + offset.spin) % 360) + 360) % 360,
        spread: Math.min(100, aim.spread + BREATHE_SPREAD * offset.grow),
        x: aim.x + toward(aim.x) * offset.dx,
        y: aim.y + offset.dy,
      },
    };
  }

  const positions = Array.isArray(values["palette.positions"])
    ? (values["palette.positions"] as StopPosition[])
    : [];
  const xs = positions.map((p) => (typeof p?.x === "number" ? p.x : 0.5));
  const ys = positions.map((p) => (typeof p?.y === "number" ? p.y : 0.5));
  const cx = xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
  const cy = ys.reduce((a, b) => a + b, 0) / Math.max(1, ys.length);

  if (motion.path === "drift") {
    // Each colour on its own circle: its own phase (golden angle apart), its
    // own whole-number rhythm (1 or 2 turns per loop) and direction.
    const turn = loopTurn(lapProgress);
    const r = DRIFT_PLACE_RADIUS * motion.speed;
    if (r === 0) return values;
    return {
      ...values,
      "palette.positions": positions.map((p, index) => {
        const phase = index * 2.39996;
        const k = (index % 2) + 1;
        const dir = index % 3 === 2 ? -1 : 1;
        const a = dir * k * turn + phase;
        return {
          ...p,
          x: xs[index]! + r * (Math.cos(a) - Math.cos(phase)),
          y: ys[index]! + r * (Math.sin(a) - Math.sin(phase)),
        };
      }),
    };
  }

  const scale = 1 + BREATHE_SCALE * offset.grow;
  const dx = toward(cx) * offset.dx;
  const theta = (offset.spin * Math.PI) / 180;
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  return {
    ...values,
    "palette.positions": positions.map((p, index) => {
      const rx = (xs[index]! - cx) * scale;
      const ry = (ys[index]! - cy) * scale;
      return {
        ...p,
        x: cx + rx * cos - ry * sin + dx,
        y: cy + rx * sin + ry * cos + offset.dy,
      };
    }),
  };
}

type TimelineClock = Readonly<{ currentTimeSeconds: number; durationSeconds: number }>;

/**
 * The control values at the timeline's playhead, the one place the preview and
 * every export read motion from. The loop is the timeline's duration, so the
 * last video frame stitches to the first.
 */
export function motionValuesAt(
  values: Record<string, unknown>,
  timeline: TimelineClock,
): Record<string, unknown> {
  if (readMotionSpeed(values) <= 0) return values;
  return motionValues(values, getToolcraftTimelineLoopProgress(timeline));
}
