"use client";

import * as React from "react";

import { defineToolcraftCustomControlType } from "@/toolcraft/runtime";
import type { ToolcraftCustomControlRendererProps } from "@/toolcraft/runtime/react";
import { ControlFieldLabel } from "@/toolcraft/ui/components/control-layout";
import { createControlHistoryGroupId } from "@/toolcraft/ui/components/controls";
import { Field } from "@/toolcraft/ui/components/primitives";

import { ICON_SIZE, readIconSettings, type IconSettings } from "./icon-mask";
import styles from "./icon-pad.module.css";
import gridStyles from "./palette-grid.module.css";

export const iconPadControlType = defineToolcraftCustomControlType("iconPad");

const KEY_STEP = 0.02;
const SIZE_STEP = 5;

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

/**
 * The stored position for a centre given in pad fractions (0..1, y down):
 * -1..1 on each axis, as text, like the vector pad it replaces.
 */
export function iconPositionValue(x: number, y: number): Readonly<{ x: string; y: string }> {
  return { x: clamp(x * 2 - 1, -1, 1).toFixed(3), y: clamp(y * 2 - 1, -1, 1).toFixed(3) };
}

/** Icon size (%) after dragging the knob from `from` to `to` px from the centre. */
export function resizedIconSize(startSize: number, from: number, to: number): number {
  return Math.round(clamp((startSize * to) / Math.max(from, 1), ICON_SIZE.min, ICON_SIZE.max));
}

/**
 * The circle the pad draws, in pad fractions: centred on the icon, with the
 * icon's height (Icon size of the canvas short side) as its diameter, round
 * on screen in any format. The size knob sits on its right edge.
 */
export function iconPadCircle(settings: IconSettings, aspect: number) {
  // The diameter in frame heights; across, the same length in frame widths.
  const diameter = settings.size * Math.min(aspect, 1);
  const ry = diameter / 2;
  const rx = ry / aspect;
  return { knob: { x: settings.x + rx, y: settings.y }, rx, ry, x: settings.x, y: settings.y };
}

type Drag =
  | Readonly<{ kind: "move"; dx: number; dy: number; group: string }>
  | Readonly<{ kind: "size"; distance: number; size: number; group: string }>
  | null;

/**
 * The icon as a circle on one pad, in the artboard's proportion: the centre
 * is where the icon sits and the diameter is its height. Drag the circle to
 * move it; drag the knob on its edge to resize it (Icon size, 10 to 300%).
 * Double-click re-centres it. Arrow keys move it; with Shift they resize it.
 * A drag is one undo step.
 */
export function IconPad({
  dispatch,
  name,
  state,
}: ToolcraftCustomControlRendererProps): React.JSX.Element {
  const surfaceRef = React.useRef<HTMLDivElement | null>(null);
  const [drag, setDrag] = React.useState<Drag>(null);
  const settings = readIconSettings(state.values);
  const { height, width } = state.canvas.size;
  const aspect = width > 0 && height > 0 ? width / height : 1;
  const circle = iconPadCircle(settings, aspect);

  const apply = (values: Record<string, unknown>, label: string, group?: string) =>
    dispatch({
      ...(group ? { history: "merge" as const, historyGroup: group } : {}),
      label,
      type: "controls.apply",
      values,
    });
  const move = (x: number, y: number, group?: string) =>
    apply({ "icon.position": iconPositionValue(x, y) }, "Move icon", group);
  const resize = (size: number, group?: string) =>
    apply({ "icon.size": Math.round(clamp(size, ICON_SIZE.min, ICON_SIZE.max)) }, "Icon size", group);

  const local = (event: React.PointerEvent | React.MouseEvent) => {
    const bounds = surfaceRef.current?.getBoundingClientRect();
    if (!bounds || bounds.width <= 0 || bounds.height <= 0) return null;
    return {
      bounds,
      x: (event.clientX - bounds.left) / bounds.width,
      y: (event.clientY - bounds.top) / bounds.height,
    };
  };

  const startMove = (event: React.PointerEvent) => {
    if (event.button !== 0) return;
    const point = local(event);
    if (!point) return;
    event.preventDefault();
    surfaceRef.current?.setPointerCapture(event.pointerId);
    const nx = (point.x - circle.x) / Math.max(circle.rx, 1e-6);
    const ny = (point.y - circle.y) / Math.max(circle.ry, 1e-6);
    const inside = nx * nx + ny * ny <= 1;
    // Grabbing the circle keeps the grab point under the pointer; a click
    // elsewhere brings the icon there.
    const next = {
      dx: inside ? circle.x - point.x : 0,
      dy: inside ? circle.y - point.y : 0,
      group: createControlHistoryGroupId("icon-pad"),
      kind: "move" as const,
    };
    setDrag(next);
    if (!inside) move(point.x, point.y, next.group);
  };

  const startSize = (event: React.PointerEvent) => {
    if (event.button !== 0) return;
    const point = local(event);
    if (!point) return;
    event.preventDefault();
    event.stopPropagation();
    surfaceRef.current?.setPointerCapture(event.pointerId);
    const px = (point.x - circle.x) * point.bounds.width;
    const py = (point.y - circle.y) * point.bounds.height;
    setDrag({
      distance: Math.max(Math.hypot(px, py), 1),
      group: createControlHistoryGroupId("icon-pad"),
      kind: "size",
      size: settings.size * 100,
    });
  };

  const onPointerMove = (event: React.PointerEvent) => {
    if (!drag) return;
    const point = local(event);
    if (!point) return;
    if (drag.kind === "move") {
      move(point.x + drag.dx, point.y + drag.dy, drag.group);
      return;
    }
    const px = (point.x - circle.x) * point.bounds.width;
    const py = (point.y - circle.y) * point.bounds.height;
    resize(resizedIconSize(drag.size, drag.distance, Math.hypot(px, py)), drag.group);
  };

  const end = (event: React.PointerEvent) => {
    if (surfaceRef.current?.hasPointerCapture(event.pointerId)) {
      surfaceRef.current.releasePointerCapture(event.pointerId);
    }
    setDrag(null);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    const step = { ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1] }[
      event.key
    ];
    if (!step) return;
    event.preventDefault();
    if (event.shiftKey) {
      const grow = event.key === "ArrowUp" || event.key === "ArrowRight" ? 1 : -1;
      resize(settings.size * 100 + grow * SIZE_STEP);
      return;
    }
    move(settings.x + (step[0]! * KEY_STEP) / 2, settings.y + (step[1]! * KEY_STEP) / 2);
  };

  const shown = (point: { x: number; y: number }) => ({
    left: `${clamp(point.x, 0, 1) * 100}%`,
    top: `${clamp(point.y, 0, 1) * 100}%`,
  });

  return (
    <Field className="h-fit min-w-0 gap-2" orientation="vertical">
      <div className={gridStyles.header} style={{ justifyContent: "space-between" }}>
        <ControlFieldLabel>{name}</ControlFieldLabel>
        <span className={gridStyles.readout}>
          {`${(settings.x * 2 - 1).toFixed(2)}, ${(settings.y * 2 - 1).toFixed(2)} · ${Math.round(settings.size * 100)}%`}
        </span>
      </div>
      <div
        className={gridStyles.surface}
        data-testid="icon-pad"
        onDoubleClick={() => move(0.5, 0.5)}
        onPointerCancel={end}
        onPointerDown={startMove}
        onPointerMove={onPointerMove}
        onPointerUp={end}
        ref={surfaceRef}
        style={{ aspectRatio: `${width} / ${height}`, overflow: "hidden" }}
      >
        <svg aria-hidden="true" className={gridStyles.grid} preserveAspectRatio="none" viewBox="0 0 100 100">
          <line className={gridStyles.axis} x1={0} x2={100} y1={50} y2={50} />
          <line className={gridStyles.axis} x1={50} x2={50} y1={0} y2={100} />
        </svg>
        <div
          className={styles.circle}
          data-dragging={drag?.kind === "move" ? "true" : "false"}
          data-testid="icon-pad-circle"
          style={{
            height: `${circle.ry * 200}%`,
            left: `${(circle.x - circle.rx) * 100}%`,
            top: `${(circle.y - circle.ry) * 100}%`,
            width: `${circle.rx * 200}%`,
          }}
        />
        <button
          aria-label="Icon position"
          className={gridStyles.handle}
          data-dragging={drag?.kind === "move" ? "true" : "false"}
          data-testid="icon-pad-position"
          onKeyDown={onKeyDown}
          style={shown(circle)}
          type="button"
        />
        <button
          aria-label="Icon size"
          className={styles.knob}
          data-dragging={drag?.kind === "size" ? "true" : "false"}
          data-testid="icon-pad-size"
          onKeyDown={onKeyDown}
          onPointerDown={startSize}
          style={shown(circle.knob)}
          type="button"
        />
      </div>
    </Field>
  );
}
