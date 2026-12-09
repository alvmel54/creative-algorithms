"use client";

import { MinusIcon, PlusIcon } from "@phosphor-icons/react";
import * as React from "react";

import { defineToolcraftCustomControlType } from "@/toolcraft/runtime";
import type { ToolcraftCustomControlRendererProps } from "@/toolcraft/runtime/react";
import { ControlFieldLabel } from "@/toolcraft/ui/components/control-layout";
import { ColorValueControl } from "@/toolcraft/ui/components/controls";
import {
  Button,
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/toolcraft/ui/components/primitives";

import { readGlassStopColors, readStopWeights } from "./glass-params";
import {
  setSelectedStop,
  stopShare,
  useSelectedStop,
  withAddedStop,
  withoutStop,
  withStopShare,
} from "./palette-selection";
import styles from "./palette-stops.module.css";

export const paletteStopListControlType =
  defineToolcraftCustomControlType("paletteStopList");

/**
 * The share field: how much of the artwork the selected color covers, in
 * whole percent. Typing a number (Enter or leaving the field) or Arrow Up /
 * Down sets it; the stop's weight is solved so the others stay as they are.
 * The pad's knob writes the same weight, so the two always agree.
 */
function ShareInput({
  label,
  onShareChange,
  share,
}: {
  label: string;
  onShareChange: (percent: number) => void;
  share: number;
}): React.JSX.Element {
  const committed = String(share);
  const [draft, setDraft] = React.useState(committed);
  React.useEffect(() => setDraft(committed), [committed]);
  // Escape leaves the field without committing; Enter just leaves it, and
  // leaving the field commits once, so a typed value is one undo step.
  const cancelled = React.useRef(false);

  const commit = (next: string) => {
    const parsed = Number.parseFloat(next.trim());
    if (!Number.isFinite(parsed)) {
      setDraft(committed);
      return;
    }
    const percent = Math.min(99, Math.max(1, Math.round(parsed)));
    if (percent !== share) onShareChange(percent);
    else setDraft(committed);
  };

  return (
    <InputGroup className="w-16 flex-none" data-testid="palette-list-share">
      <InputGroupInput
        aria-label={`${label} share of the artwork`}
        autoComplete="off"
        className="pl-2 pr-1 text-right font-mono"
        inputMode="numeric"
        onBlur={(event) => {
          if (cancelled.current) {
            cancelled.current = false;
            setDraft(committed);
            return;
          }
          commit(event.currentTarget.value);
        }}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.blur();
          } else if (event.key === "Escape") {
            event.preventDefault();
            cancelled.current = true;
            event.currentTarget.blur();
          } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            event.preventDefault();
            const step = (event.shiftKey ? 5 : 1) * (event.key === "ArrowUp" ? 1 : -1);
            onShareChange(Math.min(99, Math.max(1, share + step)));
          }
        }}
        type="text"
        value={draft}
      />
      <InputGroupAddon align="inline-end" className="pr-1.5 pl-0">
        <InputGroupText>%</InputGroupText>
      </InputGroupAddon>
    </InputGroup>
  );
}

/**
 * The palette's color editor, above the positions pad. Minus removes the
 * selected color with its place and weight; plus adds a white color in the
 * centre of the pad, already selected. The picker edits the selected color and
 * the % field how much of the artwork it covers. There is always a selected
 * color (the largest until one is picked). In the Light style the pad is hidden
 * (the light does not read places), so a row of small dots stands in for it.
 */
export function PaletteStopList({
  dispatch,
  setValue,
  state,
}: ToolcraftCustomControlRendererProps): React.JSX.Element {
  const colors = readGlassStopColors(state.values);
  const weights = readStopWeights(state.values["palette.positions"], colors.length);
  const selected = useSelectedStop(weights);
  const removal = selected !== null ? withoutStop(state.values, selected) : null;
  const addition = withAddedStop(state.values);
  const padHidden = state.values["style.mode"] === "light";

  return (
    <div className={styles.root}>
      <div className={styles.header}>
        <ControlFieldLabel>{selected !== null ? `Color ${selected + 1}` : "Colors"}</ControlFieldLabel>
        <div className={styles.actions}>
          <Button
            aria-label="Remove the selected color"
            data-testid="palette-list-remove"
            disabled={removal === null}
            onClick={() => {
              if (!removal) return;
              dispatch({ label: "Remove color", type: "controls.apply", values: removal });
              setSelectedStop(null);
            }}
            size="icon-sm"
            type="button"
            variant="outline"
          >
            <MinusIcon />
          </Button>
          <Button
            aria-label="Add a color"
            data-testid="palette-list-add"
            disabled={addition === null}
            onClick={() => {
              if (!addition) return;
              dispatch({ label: "Add color", type: "controls.apply", values: addition });
              setSelectedStop(colors.length);
            }}
            size="icon-sm"
            type="button"
            variant="outline"
          >
            <PlusIcon />
          </Button>
        </div>
      </div>
      {selected !== null ? (
        <div className={styles.editRow}>
          <div className={styles.picker} data-testid="palette-list-picker">
            <ColorValueControl
              color={colors[selected] ?? "#FFFFFF"}
              label={`Color ${selected + 1}`}
              onColorChange={(next, meta) =>
                setValue(
                  colors.map((current, i) => (i === selected ? next : current)),
                  meta,
                )
              }
            />
          </div>
          <ShareInput
            label={`Color ${selected + 1}`}
            onShareChange={(percent) => {
              const values = withStopShare(state.values, selected, percent);
              if (values) dispatch({ label: "Set color share", type: "controls.apply", values });
            }}
            share={stopShare(weights, selected)}
          />
        </div>
      ) : null}
      {padHidden ? (
        <div className={styles.chips}>
          {colors.map((color, index) => (
            <button
              aria-label={`Color ${index + 1}, ${color}`}
              aria-pressed={selected === index}
              className={styles.chip}
              data-selected={selected === index ? "true" : "false"}
              data-testid={`palette-list-item-${index}`}
              key={index}
              onClick={() => setSelectedStop(index)}
              style={{ background: color }}
              type="button"
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
