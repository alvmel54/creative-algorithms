"use client";

import * as React from "react";

import { defineToolcraftCustomControlType } from "@/toolcraft/runtime";
import type { ToolcraftCustomControlRendererProps } from "@/toolcraft/runtime/react";

import {
  readGlassStopColors,
  readStopPositions,
  readStopWeights,
  type GlassStopPosition,
} from "./glass-params";
import styles from "./palette-grid.module.css";
import {
  setSelectedStop,
  STOP_WEIGHT,
  useSelectedStop,
  withoutStop,
} from "./palette-selection";

export const paletteGridControlType =
  defineToolcraftCustomControlType("paletteStopGrid");

const KEYBOARD_STEP = 0.02;
const GRID_DIVISIONS = 8;

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

/**
 * Dot size and color amount are one thing: the dot's area follows the stop's
 * weight, which is the area that color covers in the artwork (the shader's
 * region grows linearly with weight). So diameter grows with sqrt(weight),
 * and resizing a dot writes the weight back through the same relation.
 */
const DOT_BASE = 6;
const DOT_SCALE = 16;
const WEIGHT_MIN = STOP_WEIGHT.min;
const WEIGHT_MAX = STOP_WEIGHT.max;
/** Weight change per keyboard press (+ / -), as a factor. */
const WEIGHT_STEP = 1.15;

export function dotSize(weight: number): number {
  return DOT_BASE + DOT_SCALE * Math.sqrt(clamp(weight, WEIGHT_MIN, WEIGHT_MAX));
}

export function weightForDot(size: number): number {
  // Never below zero: squaring a negative would turn a tiny dot into a big one.
  const root = Math.max(0, (size - DOT_BASE) / DOT_SCALE);
  return clamp(root * root, WEIGHT_MIN, WEIGHT_MAX);
}

const gridDots: readonly { key: string; x: number; y: number }[] = (() => {
  const dots: { key: string; x: number; y: number }[] = [];
  for (let row = 1; row < GRID_DIVISIONS; row += 1) {
    for (let column = 1; column < GRID_DIVISIONS; column += 1) {
      dots.push({
        key: `${row}-${column}`,
        x: (column / GRID_DIVISIONS) * 100,
        y: (row / GRID_DIVISIONS) * 100,
      });
    }
  }
  return dots;
})();

type Drag = Readonly<{ index: number; mode: "move" | "size" }> | null;

/**
 * One shared pad holding every palette stop, so the stops are positioned
 * relative to each other instead of on separate per-stop pads. Click a dot to
 * select it; drag it to move it; drag the knob on a selected dot's edge to
 * resize it, which changes how much of the artwork that color covers; the
 * minus button under the pad (or Delete) takes the selected color out.
 */
export function PaletteStopGrid({
  dispatch,
  setValue,
  state,
  value,
}: ToolcraftCustomControlRendererProps): React.JSX.Element {
  const surfaceRef = React.useRef<HTMLDivElement | null>(null);
  const [drag, setDrag] = React.useState<Drag>(null);

  const colors = readGlassStopColors(state.values);
  const positions = readStopPositions(value, colors.length);
  const weights = readStopWeights(value, colors.length);
  // Shared with the Palette list, so a dot and its swatch select together.
  const active = useSelectedStop(weights);

  const entries = (
    index: number,
    change: Partial<{ weight: number; x: number; y: number }>,
  ) =>
    positions.map((point, pointIndex) => ({
      weight: weights[pointIndex] ?? 1,
      x: point.x,
      y: point.y,
      ...(pointIndex === index ? change : {}),
    }));

  const commit = (index: number, change: Partial<{ weight: number; x: number; y: number }>) =>
    setValue(entries(index, change));

  const removeStop = (index: number) => {
    const values = withoutStop(state.values, index);
    if (!values) return;
    // Color and place leave together: one apply, one undo step.
    dispatch({ label: "Remove color", type: "controls.apply", values });
    setSelectedStop(null);
  };

  const pointFromEvent = (event: React.PointerEvent) => {
    const bounds = surfaceRef.current?.getBoundingClientRect();
    if (!bounds || bounds.width <= 0 || bounds.height <= 0) return null;
    return { bounds, x: event.clientX - bounds.left, y: event.clientY - bounds.top };
  };

  const apply = (current: Drag, event: React.PointerEvent) => {
    const point = pointFromEvent(event);
    if (!current || !point) return;
    if (current.mode === "move") {
      commit(current.index, {
        x: clamp01(point.x / point.bounds.width),
        y: clamp01(point.y / point.bounds.height),
      });
      return;
    }
    // Resize: the pointer's distance from the dot's centre is its new radius.
    const centre = positions[current.index]!;
    const radius = Math.hypot(
      point.x - centre.x * point.bounds.width,
      point.y - centre.y * point.bounds.height,
    );
    commit(current.index, { weight: weightForDot(radius * 2) });
  };

  const start = (index: number, mode: "move" | "size") => (event: React.PointerEvent) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    surfaceRef.current?.setPointerCapture(event.pointerId);
    setSelectedStop(index);
    const next = { index, mode } as const;
    setDrag(next);
    if (mode === "move") apply(next, event);
  };

  const end = (event: React.PointerEvent) => {
    if (surfaceRef.current?.hasPointerCapture(event.pointerId)) {
      surfaceRef.current.releasePointerCapture(event.pointerId);
    }
    setDrag(null);
  };

  const handleKeyDown = (index: number) => (event: React.KeyboardEvent) => {
    const point = positions[index];
    if (!point) return;
    const step = event.shiftKey ? KEYBOARD_STEP * 5 : KEYBOARD_STEP;
    const weight = weights[index] ?? 1;
    if (event.key === "ArrowLeft") commit(index, { x: clamp01(point.x - step) });
    else if (event.key === "ArrowRight") commit(index, { x: clamp01(point.x + step) });
    else if (event.key === "ArrowUp") commit(index, { y: clamp01(point.y - step) });
    else if (event.key === "ArrowDown") commit(index, { y: clamp01(point.y + step) });
    else if (event.key === "+" || event.key === "=")
      commit(index, { weight: clamp(weight * WEIGHT_STEP, WEIGHT_MIN, WEIGHT_MAX) });
    else if (event.key === "-" || event.key === "_")
      commit(index, { weight: clamp(weight / WEIGHT_STEP, WEIGHT_MIN, WEIGHT_MAX) });
    else if (event.key === "Delete" || event.key === "Backspace") removeStop(index);
    else return;
    event.preventDefault();
  };

  return (
    <div className={styles.root}>
      <div
        className={styles.surface}
        data-testid="palette-stop-grid"
        onPointerCancel={end}
        onPointerMove={(event) => apply(drag, event)}
        onPointerUp={end}
        ref={surfaceRef}
        // Same proportion as the artboard, so a dot sits where its color
        // lands in the artwork.
        style={{
          aspectRatio: `${state.canvas.size.width} / ${state.canvas.size.height}`,
        }}
      >
        <svg
          aria-hidden="true"
          className={styles.grid}
          preserveAspectRatio="none"
          viewBox="0 0 100 100"
        >
          {gridDots.map((dot) => (
            <circle
              className={styles.gridDot}
              cx={dot.x}
              cy={dot.y}
              key={dot.key}
              r={0.6}
            />
          ))}
          <line className={styles.axis} x1={0} x2={100} y1={50} y2={50} />
          <line className={styles.axis} x1={50} x2={50} y1={0} y2={100} />
        </svg>
        {positions.map((point, index) => {
          const size = dotSize(weights[index] ?? 1);
          return (
            <button
              aria-label={`Palette color ${colors[index] ?? index + 1}`}
              aria-pressed={active === index}
              className={styles.handle}
              data-dragging={drag?.index === index && drag.mode === "move" ? "true" : "false"}
              data-selected={active === index ? "true" : "false"}
              data-testid={`palette-stop-handle-${index}`}
              key={index}
              onKeyDown={handleKeyDown(index)}
              onPointerDown={start(index, "move")}
              style={{
                height: size,
                left: `${point.x * 100}%`,
                top: `${point.y * 100}%`,
                width: size,
              }}
              type="button"
            >
              <span
                className={styles.swatch}
                style={{ background: colors[index] ?? "#FFFFFF" }}
              />
            </button>
          );
        })}
        {active !== null && positions[active] ? (
          <button
            aria-label="Resize the selected color"
            className={styles.sizeKnob}
            data-testid="palette-stop-size"
            onKeyDown={handleKeyDown(active)}
            onPointerDown={start(active, "size")}
            style={{
              left: `calc(${positions[active].x * 100}% + ${dotSize(weights[active] ?? 1) / 2}px)`,
              top: `${positions[active].y * 100}%`,
            }}
            type="button"
          />
        ) : null}
      </div>
    </div>
  );
}

export type { GlassStopPosition };
