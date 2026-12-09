import * as React from "react";

import {
  readGlassStopColors,
  readStopPositions,
  readStopWeights,
} from "./glass-params";
import { GLASS_MAX_STOPS } from "./glass-shader";

/** Fewest stops the palette keeps; removing is off below this. */
export const MIN_STOPS = 2;

/** A stop's weight range, shared by the pad's knob and the % field. */
export const STOP_WEIGHT = { max: 4, min: 0.05 } as const;

/**
 * The selected stop is shared by the positions pad and the color editor, so
 * picking a dot highlights its swatch and the other way round. It is view
 * state, not a control value: it never enters the undo history or a save.
 * There is always a selection: with none picked (at start, or after the
 * picked color was removed), the largest color is the selected one.
 */
let selected: number | null = null;
const listeners = new Set<() => void>();

export function setSelectedStop(next: number | null): void {
  if (next === selected) return;
  selected = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The index of the heaviest stop (the first one on a tie), or null when empty. */
export function largestStop(weights: readonly number[]): number | null {
  let best: number | null = null;
  weights.forEach((weight, index) => {
    if (best === null || weight > (weights[best] ?? 0)) best = index;
  });
  return best;
}

/** The selected stop; the largest one when none is picked or it no longer exists. */
export function useSelectedStop(weights: readonly number[]): number | null {
  const current = React.useSyncExternalStore(
    subscribe,
    () => selected,
    () => selected,
  );
  return current !== null && current < weights.length ? current : largestStop(weights);
}

/** A stop's share of all the weight, in whole percent (what the % field shows). */
export function stopShare(weights: readonly number[], index: number): number {
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  return total > 0 ? Math.round(((weights[index] ?? 0) / total) * 100) : 0;
}

/**
 * The positions with one stop's weight set so it takes `percent` of the whole.
 * The stop's weight is solved first, w = p * others / (1 - p), with the others
 * untouched. When that leaves the weight range (the knob's 0.05 to 4), the
 * stop stays at the range's end and the other stops are scaled together,
 * keeping their proportions to each other, until the share is reached; each
 * stays inside the range too. Returns null when the stop does not exist or
 * nothing would change.
 */
export function withStopShare(
  values: Record<string, unknown>,
  index: number,
  percent: number,
): Record<string, unknown> | null {
  const colors = readGlassStopColors(values);
  if (index < 0 || index >= colors.length || !Number.isFinite(percent)) return null;
  const entries = stopEntries(values, colors.length);
  const others = entries.reduce((sum, entry, i) => (i === index ? sum : sum + entry.weight), 0);
  const p = Math.min(0.99, Math.max(0.01, percent / 100));
  const clampWeight = (w: number) => Math.min(STOP_WEIGHT.max, Math.max(STOP_WEIGHT.min, w));
  const solved = (p * others) / (1 - p);
  const weight = clampWeight(solved);
  // The others' total that gives the share with the stop at `weight`.
  const scale = others > 0 && weight !== solved ? (weight * (1 - p)) / (p * others) : 1;
  const next = entries.map((entry, i) =>
    i === index ? { ...entry, weight } : scale === 1 ? entry : { ...entry, weight: clampWeight(entry.weight * scale) },
  );
  if (next.every((entry, i) => entry.weight === entries[i]!.weight)) return null;
  return { "palette.positions": next };
}

type StopEntry = { weight: number; x: number; y: number };

function stopEntries(values: Record<string, unknown>, count: number): StopEntry[] {
  const positions = readStopPositions(values["palette.positions"], count);
  const weights = readStopWeights(values["palette.positions"], count);
  return positions.map((point, index) => ({
    weight: weights[index] ?? 1,
    x: point.x,
    y: point.y,
  }));
}

/**
 * Color, place, and weight leave together, so the stop list and the
 * positions never drift out of step. Returns null when nothing can go.
 */
export function withoutStop(
  values: Record<string, unknown>,
  index: number,
): Record<string, unknown> | null {
  const colors = readGlassStopColors(values);
  if (colors.length <= MIN_STOPS || index < 0 || index >= colors.length) return null;
  return {
    "palette.positions": stopEntries(values, colors.length).filter((_, i) => i !== index),
    "palette.stops": colors.filter((_, i) => i !== index),
  };
}

/** A new white stop in the centre of the pad, with weight 1. */
export function withAddedStop(
  values: Record<string, unknown>,
): Record<string, unknown> | null {
  const colors = readGlassStopColors(values);
  if (colors.length >= GLASS_MAX_STOPS) return null;
  return {
    "palette.positions": [...stopEntries(values, colors.length), { weight: 1, x: 0.5, y: 0.5 }],
    "palette.stops": [...colors, "#FFFFFF"],
  };
}
