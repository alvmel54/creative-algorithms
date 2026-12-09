"use client";

import * as React from "react";

import { defineToolcraftCustomControlType } from "@/toolcraft/runtime";
import type { ToolcraftCustomControlRendererProps } from "@/toolcraft/runtime/react";
import { ControlFieldLabel } from "@/toolcraft/ui/components/control-layout";
import { Field } from "@/toolcraft/ui/components/primitives";

import { readGlassStopColors } from "./glass-params";
import styles from "./text-tint.module.css";

export const textTintControlType = defineToolcraftCustomControlType("textTint");

/**
 * The text colour: White, or one of the palette's colours, picked from a row
 * of swatches. The value is "white" or the colour's place in the palette, so
 * the text follows the palette when a colour is edited. Tint strength sets
 * how far the colour is lifted toward white.
 */
export function TextTintPicker({
  name,
  setValue,
  state,
  value,
}: ToolcraftCustomControlRendererProps): React.JSX.Element {
  const colors = readGlassStopColors(state.values);
  const current = typeof value === "string" && /^\d+$/.test(value) && Number(value) < colors.length ? value : "white";
  const options = [
    { color: "#FFFFFF", label: "White", value: "white" },
    ...colors.map((color, index) => ({ color, label: `Palette colour ${color}`, value: String(index) })),
  ];

  return (
    <Field className="h-fit min-w-0 gap-2" orientation="vertical">
      <ControlFieldLabel>{name}</ControlFieldLabel>
      <div aria-label={name} className={styles.row} data-testid="text-tint" role="radiogroup">
        {options.map((option) => (
          <button
            aria-checked={current === option.value}
            aria-label={option.label}
            className={styles.swatch}
            data-selected={current === option.value ? "true" : "false"}
            data-testid={`text-tint-${option.value}`}
            key={option.value}
            onClick={() => setValue(option.value)}
            role="radio"
            style={{ background: option.color }}
            title={option.label}
            type="button"
          />
        ))}
      </div>
    </Field>
  );
}
