"use client";

import * as React from "react";

import { defineToolcraftCustomControlType } from "@/toolcraft/runtime";
import type { ToolcraftCustomControlRendererProps } from "@/toolcraft/runtime/react";
import { ControlFieldLabel } from "@/toolcraft/ui/components/control-layout";
import {
  Field,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/toolcraft/ui/components/primitives";

import { TITLE_EMPHASIS_FACES, TITLE_TYPEFACES } from "./title-card";

export const typefacePickerControlType =
  defineToolcraftCustomControlType("typefacePicker");

type PickerFace = Readonly<{
  family: string;
  italic: boolean;
  label: string;
  value: string;
  weight: number;
}>;

const UPRIGHT: readonly PickerFace[] = TITLE_TYPEFACES.map((face) => ({
  family: face.family,
  italic: false,
  label: face.label,
  value: face.value,
  weight: face.weight,
}));

/** Highlight faces: the bundled italics, then every face upright. */
const HIGHLIGHT: readonly PickerFace[] = TITLE_EMPHASIS_FACES.map((face) => {
  const base = TITLE_TYPEFACES.find((typeface) => typeface.value === face.base) ?? TITLE_TYPEFACES[0];
  return {
    family: base.family,
    italic: face.italic,
    label: face.label,
    value: face.value,
    weight: (face.weights as readonly number[]).includes(base.weight) ? base.weight : face.weights[0]!,
  };
});

/**
 * A typeface dropdown, with each name set in its own face, so the choice is
 * made by eye. It is the built-in Select's trigger, list, and items; only the
 * per-item font differs. All faces are bundled, so previews need no network.
 * The Highlight control lists the italics first; every other typeface control
 * lists the bundled faces.
 */
export function TypefacePicker({
  control,
  name,
  setValue,
  value,
}: ToolcraftCustomControlRendererProps): React.JSX.Element {
  const faces = control.target === "title.emphasisFace" ? HIGHLIGHT : UPRIGHT;
  // Faces load lazily, and list items in a closed popup are never laid out,
  // so ask for every face up front. They are bundled: nothing is downloaded.
  React.useEffect(() => {
    if (typeof document === "undefined" || !document.fonts) return;
    for (const face of faces) {
      const spec = `${face.italic ? "italic " : ""}${face.weight} 32px ${face.family}`;
      void document.fonts.load(spec, face.label).catch(() => undefined);
    }
  }, [faces]);
  const selected = faces.find((face) => face.value === value) ?? faces[0]!;

  return (
    <Field className="h-fit min-w-0 gap-2" orientation="vertical">
      <ControlFieldLabel>{name}</ControlFieldLabel>
      <Select
        items={faces.map((face) => ({ label: face.label, value: face.value }))}
        onValueChange={(next) => setValue(String(next))}
        value={selected.value}
      >
        <SelectTrigger
          className="w-full justify-between"
          data-testid={control.target === "title.typeface" ? "typeface-picker" : `typeface-picker-${control.target}`}
          title={selected.label}
        >
          <SelectValue>
            {() => (
              <span
                className="block min-w-0 flex-1 truncate pr-2"
                style={{
                  fontFamily: selected.family,
                  fontStyle: selected.italic ? "italic" : "normal",
                  fontWeight: selected.weight,
                }}
              >
                {selected.label}
              </span>
            )}
          </SelectValue>
        </SelectTrigger>
        <SelectContent align="end" alignItemWithTrigger={false}>
          <SelectGroup>
            {faces.map((face) => (
              <SelectItem key={face.value} title={face.label} value={face.value}>
                <span
                  className="text-base leading-none"
                  style={{
                    fontFamily: face.family,
                    fontStyle: face.italic ? "italic" : "normal",
                    fontWeight: face.weight,
                  }}
                >
                  {face.label}
                </span>
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </Field>
  );
}
