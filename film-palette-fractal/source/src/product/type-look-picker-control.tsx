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

import { TYPE_LOOK_IDS, TYPE_LOOKS, typeLookApply, typeLookMatching } from "./type-looks";

export const typeLookPickerControlType = defineToolcraftCustomControlType("typeLookPicker");

const CUSTOM = "custom";

/**
 * Type looks as a dropdown (blueprint panel v4). Picking a look applies its
 * typography in one apply, so it is one undo step, as the old buttons were.
 * The trigger shows the look the title still matches, or Custom once any value
 * the look set was changed by hand.
 */
export function TypeLookPicker({
  dispatch,
  name,
  state,
}: ToolcraftCustomControlRendererProps): React.JSX.Element {
  const current = typeLookMatching(state.values) ?? CUSTOM;
  const items = [
    ...TYPE_LOOK_IDS.map((id) => ({ label: TYPE_LOOKS[id].label, value: id as string })),
    ...(current === CUSTOM ? [{ label: "Custom", value: CUSTOM }] : []),
  ];
  const label = items.find((item) => item.value === current)?.label ?? "Custom";

  return (
    <Field className="h-fit min-w-0 gap-2" orientation="vertical">
      <ControlFieldLabel>{name}</ControlFieldLabel>
      <Select
        items={items}
        onValueChange={(next) => {
          const id = TYPE_LOOK_IDS.find((look) => look === next);
          if (!id) return;
          dispatch({ type: "controls.apply", ...typeLookApply(id) });
        }}
        value={current}
      >
        <SelectTrigger className="w-full justify-between" data-testid="type-look-picker" title={label}>
          <SelectValue>
            {() => <span className="block min-w-0 flex-1 truncate pr-2">{label}</span>}
          </SelectValue>
        </SelectTrigger>
        <SelectContent align="end" alignItemWithTrigger={false}>
          <SelectGroup>
            {items.map((item) => (
              <SelectItem disabled={item.value === CUSTOM} key={item.value} title={item.label} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </Field>
  );
}
