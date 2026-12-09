"use client";

import * as React from "react";

import { defineToolcraftCustomControlType } from "@/toolcraft/runtime";
import type { ToolcraftCustomControlRendererProps } from "@/toolcraft/runtime/react";
import { ControlFieldLabel } from "@/toolcraft/ui/components/control-layout";
import { Field } from "@/toolcraft/ui/components/primitives";

import { readGlassParams } from "./glass-params";
import { blendedToneAt, readLightAim, toneHex, type LightAim } from "./light-field";
import styles from "./light-aim.module.css";
import gridStyles from "./palette-grid.module.css";

export const lightAimControlType = defineToolcraftCustomControlType("lightAim");

/** Arrow length, as a fraction of the pad's shorter side. */
const ARROW = 0.26;
/** Bar length at Spread 0 and how much Spread 100 adds, same unit. */
const BAR_MIN = 0.12;
const BAR_RANGE = 0.6;
const KEY_STEP = 0.02;
const ANGLE_STEP = 5;
const SPREAD_STEP = 5;
const STOP_STEP = 0.02;
/** A colour's dot stays this far from the bar's ends. */
const STOP_MARGIN = 0.04;
/** Samples of the bar's gradient. */
const BAR_SAMPLES = 12;
/** A double-click this close to the bar (px) resets the colours. */
const BAR_HIT = 12;

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

type Drag = "angle" | "position" | "reach" | Readonly<{ slot: number }> | null;

export function barLength(spread: number): number {
  return BAR_MIN + (BAR_RANGE * clamp(spread, 0, 100)) / 100;
}

export function spreadForBar(length: number): number {
  return Math.round(clamp(((length - BAR_MIN) / BAR_RANGE) * 100, 0, 100));
}

/**
 * Everything about the light on one pad, in the artboard's proportion. The
 * dot is where the edge of light passes; the knob at the arrow's tip turns
 * which way it faces. The bar runs the other way, into the light, painted
 * with the light's own gradient from the rim to the shadow: drag its end to
 * make the light reach further, and drag a colour's dot along it to give that
 * colour more or less of the gradient. Double-click the bar to reset the
 * colours. Arrow keys move the dot; with Alt they turn it; with Shift they
 * change the reach.
 */
export function LightAimPad({
  name,
  setValue,
  state,
  value,
}: ToolcraftCustomControlRendererProps): React.JSX.Element {
  const surfaceRef = React.useRef<HTMLDivElement | null>(null);
  const gradientId = React.useId().replace(/:/g, "");
  const [drag, setDrag] = React.useState<Drag>(null);
  const aim = readLightAim(value, state.values["light.spread"]);
  const { height, width } = state.canvas.size;
  const aspect = width > 0 && height > 0 ? width / height : 1;
  const params = readGlassParams(state.values);
  const tones = params.tones;

  const commit = (next: LightAim) =>
    setValue({
      angle: Math.round(next.angle),
      spread: Math.round(next.spread),
      stops: [...next.stops],
      x: next.x,
      y: next.y,
    });

  // Lengths in pad fractions: equal on screen in x and y, so the angle shown
  // is the angle the light takes on the artboard.
  const radians = (aim.angle * Math.PI) / 180;
  const shorter = Math.min(aspect, 1);
  const along = (length: number) => ({
    x: (Math.cos(radians) * length * shorter) / aspect,
    y: Math.sin(radians) * length * shorter,
  });
  const arrow = along(ARROW);
  const tip = { x: aim.x + arrow.x, y: aim.y + arrow.y };
  const bar = along(barLength(aim.spread));
  // The bar points into the light: the rim (t = 1) at the dot, the shadow at its end.
  const barEnd = { x: aim.x - bar.x, y: aim.y - bar.y };
  const onBar = (t: number) => ({
    x: aim.x - bar.x * (1 - t),
    y: aim.y - bar.y * (1 - t),
  });

  // Each main colour's place, in gradient order, with its slot on the pad.
  const stops = tones.slots.map((slot, i) => ({
    color: toneHex(tones.points[i + 1]!),
    slot,
    t: tones.knots[i + 1]!,
  }));
  const placesBySlot = () => {
    const places: number[] = [];
    for (const stop of stops) places[stop.slot] = Math.round(stop.t * 1000) / 1000;
    return places;
  };

  const pointFromEvent = (event: React.PointerEvent) => {
    const bounds = surfaceRef.current?.getBoundingClientRect();
    if (!bounds || bounds.width <= 0 || bounds.height <= 0) return null;
    return {
      bounds,
      px: event.clientX - bounds.left,
      py: event.clientY - bounds.top,
    };
  };

  const apply = (mode: Drag, event: React.PointerEvent) => {
    const point = pointFromEvent(event);
    if (!point || !mode) return;
    const { bounds, px, py } = point;
    if (mode === "position") {
      commit({ ...aim, x: clamp01(px / bounds.width), y: clamp01(py / bounds.height) });
      return;
    }
    const cx = aim.x * bounds.width;
    const cy = aim.y * bounds.height;
    if (mode === "angle") {
      const angle = (Math.atan2(py - cy, px - cx) * 180) / Math.PI;
      commit({ ...aim, angle: (angle + 360) % 360 });
      return;
    }
    // Distance into the light, along the bar, in units of the shorter side.
    const inward = -((px - cx) * Math.cos(radians) + (py - cy) * Math.sin(radians));
    const depth = inward / Math.min(bounds.width, bounds.height);
    if (mode === "reach") {
      commit({ ...aim, spread: spreadForBar(depth) });
      return;
    }
    const t = clamp(1 - depth / barLength(aim.spread), STOP_MARGIN, 1 - STOP_MARGIN);
    const places = placesBySlot();
    places[mode.slot] = Math.round(t * 1000) / 1000;
    commit({ ...aim, stops: places });
  };

  const start = (mode: Exclude<Drag, null>) => (event: React.PointerEvent) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    surfaceRef.current?.setPointerCapture(event.pointerId);
    setDrag(mode);
    apply(mode, event);
  };

  const end = (event: React.PointerEvent) => {
    if (surfaceRef.current?.hasPointerCapture(event.pointerId)) {
      surfaceRef.current.releasePointerCapture(event.pointerId);
    }
    setDrag(null);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    const longer = event.key === "ArrowUp" || event.key === "ArrowRight";
    const isArrow = longer || event.key === "ArrowDown" || event.key === "ArrowLeft";
    if (event.shiftKey && isArrow) {
      commit({ ...aim, spread: clamp(aim.spread + (longer ? SPREAD_STEP : -SPREAD_STEP), 0, 100) });
    } else if (event.altKey && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
      const turn = event.key === "ArrowLeft" ? -ANGLE_STEP : ANGLE_STEP;
      commit({ ...aim, angle: (aim.angle + turn + 360) % 360 });
    } else if (event.key === "ArrowLeft") commit({ ...aim, x: clamp01(aim.x - KEY_STEP) });
    else if (event.key === "ArrowRight") commit({ ...aim, x: clamp01(aim.x + KEY_STEP) });
    else if (event.key === "ArrowUp") commit({ ...aim, y: clamp01(aim.y - KEY_STEP) });
    else if (event.key === "ArrowDown") commit({ ...aim, y: clamp01(aim.y + KEY_STEP) });
    else return;
    event.preventDefault();
  };

  const onStopKeyDown = (slot: number, t: number) => (event: React.KeyboardEvent) => {
    const up = event.key === "ArrowUp" || event.key === "ArrowRight";
    const down = event.key === "ArrowDown" || event.key === "ArrowLeft";
    if (!up && !down) return;
    const places = placesBySlot();
    places[slot] = clamp(t + (up ? STOP_STEP : -STOP_STEP), STOP_MARGIN, 1 - STOP_MARGIN);
    commit({ ...aim, stops: places });
    event.preventDefault();
  };

  const resetStops = () => commit({ ...aim, stops: [] });
  // Dragging captures the pointer on the pad, so a double-click on a dot
  // arrives at the pad: reset when it lands on or near the bar.
  const onPadDoubleClick = (event: React.MouseEvent) => {
    const bounds = surfaceRef.current?.getBoundingClientRect();
    if (!bounds) return;
    const px = event.clientX - bounds.left;
    const py = event.clientY - bounds.top;
    const ax = aim.x * bounds.width;
    const ay = aim.y * bounds.height;
    const bx = barEnd.x * bounds.width - ax;
    const by = barEnd.y * bounds.height - ay;
    const along = clamp01(((px - ax) * bx + (py - ay) * by) / Math.max(bx * bx + by * by, 1e-6));
    if (Math.hypot(px - (ax + bx * along), py - (ay + by * along)) <= BAR_HIT) resetStops();
  };
  const shown = (point: { x: number; y: number }) => ({
    left: `${clamp01(point.x) * 100}%`,
    top: `${clamp01(point.y) * 100}%`,
  });
  const slotDragged = typeof drag === "object" && drag !== null ? drag.slot : null;

  return (
    <Field className="h-fit min-w-0 gap-2" orientation="vertical">
      <div className={gridStyles.header} style={{ justifyContent: "space-between" }}>
        <ControlFieldLabel>{name}</ControlFieldLabel>
        <span className={gridStyles.readout}>
          {`${aim.x.toFixed(2)}, ${aim.y.toFixed(2)} · ${Math.round(aim.angle)}° · reach ${Math.round(aim.spread)}%`}
        </span>
      </div>
      <div
        className={gridStyles.surface}
        data-testid="light-aim"
        onDoubleClick={onPadDoubleClick}
        onPointerCancel={end}
        onPointerDown={start("position")}
        onPointerMove={(event) => apply(drag, event)}
        onPointerUp={end}
        ref={surfaceRef}
        style={{ aspectRatio: `${width} / ${height}`, overflow: "hidden" }}
      >
        <svg aria-hidden="true" className={gridStyles.grid} preserveAspectRatio="none" viewBox="0 0 100 100">
          <defs>
            <linearGradient
              gradientUnits="userSpaceOnUse"
              id={gradientId}
              x1={aim.x * 100}
              x2={barEnd.x * 100}
              y1={aim.y * 100}
              y2={barEnd.y * 100}
            >
              {Array.from({ length: BAR_SAMPLES + 1 }, (_, i) => {
                const t = 1 - i / BAR_SAMPLES;
                return (
                  <stop
                    key={i}
                    offset={i / BAR_SAMPLES}
                    stopColor={toneHex(blendedToneAt(tones, t, params.light.blend))}
                  />
                );
              })}
            </linearGradient>
          </defs>
          <line className={gridStyles.axis} x1={0} x2={100} y1={50} y2={50} />
          <line className={gridStyles.axis} x1={50} x2={50} y1={0} y2={100} />
          <line
            className={styles.arrow}
            vectorEffect="non-scaling-stroke"
            x1={aim.x * 100}
            x2={tip.x * 100}
            y1={aim.y * 100}
            y2={tip.y * 100}
          />
          <line
            className={styles.barOutline}
            vectorEffect="non-scaling-stroke"
            x1={aim.x * 100}
            x2={barEnd.x * 100}
            y1={aim.y * 100}
            y2={barEnd.y * 100}
          />
          <line
            className={styles.bar}
            data-testid="light-aim-bar"
            onPointerDown={(event) => event.stopPropagation()}
            stroke={`url(#${gradientId})`}
            vectorEffect="non-scaling-stroke"
            x1={aim.x * 100}
            x2={barEnd.x * 100}
            y1={aim.y * 100}
            y2={barEnd.y * 100}
          />
        </svg>
        <button
          aria-label="Light reach"
          className={styles.reach}
          data-dragging={drag === "reach" ? "true" : "false"}
          data-testid="light-aim-reach"
          onKeyDown={onKeyDown}
          onPointerDown={start("reach")}
          style={shown(barEnd)}
          type="button"
        />
        {stops.map((stop) => (
          <button
            aria-label={`Light colour ${stop.color}, ${Math.round(stop.t * 100)}% along the light`}
            className={styles.stop}
            data-dragging={slotDragged === stop.slot ? "true" : "false"}
            data-testid={`light-aim-stop-${stop.slot}`}
            key={stop.slot}
            onKeyDown={onStopKeyDown(stop.slot, stop.t)}
            onPointerDown={start({ slot: stop.slot })}
            style={{ ...shown(onBar(stop.t)), background: stop.color }}
            type="button"
          />
        ))}
        <button
          aria-label="Light position"
          className={gridStyles.handle}
          data-dragging={drag === "position" ? "true" : "false"}
          data-testid="light-aim-position"
          onKeyDown={onKeyDown}
          onPointerDown={start("position")}
          style={shown(aim)}
          type="button"
        />
        <button
          aria-label="Light angle"
          className={styles.knob}
          data-dragging={drag === "angle" ? "true" : "false"}
          data-testid="light-aim-angle"
          onKeyDown={onKeyDown}
          onPointerDown={start("angle")}
          style={shown(tip)}
          type="button"
        />
      </div>
    </Field>
  );
}
