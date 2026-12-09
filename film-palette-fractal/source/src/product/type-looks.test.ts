import { describe, expect, it } from "vitest";

import { appSchema } from "@/app/app-schema";

import {
  planTitleCard,
  readTitleCard,
  titleTextBoxes,
  type MeasureText,
  type TitleFrame,
} from "./title-card";
import {
  TYPE_LOOK_IDS,
  TYPE_LOOK_TARGETS,
  TYPE_LOOKS,
  typeLookApply,
  typeLookMatching,
} from "./type-looks";

/** Every glyph is half an em wide: enough to test wrapping and fitting. */
const measure: MeasureText = (text, font) => {
  const px = Number(/([\d.]+)px/.exec(font)?.[1] ?? 0);
  return [...text].length * px * 0.5;
};

const FRAMES: readonly TitleFrame[] = [
  { height: 1350, width: 1080, x: 0, y: 0 },
  { height: 1080, width: 1080, x: 0, y: 0 },
  { height: 1920, width: 1080, x: 0, y: 0 },
  { height: 1080, width: 1920, x: 0, y: 0 },
];

const WRITTEN = {
  "palette.stops": ["#101010", "#FF0066"],
  "title.phrase": "Every city burns *brighter* right before it falls.",
  "title.signature": "Film Fractal Glass · Test",
  "title.tint": "1",
  "title.tintAmount": 40,
};

type ControlSchema = Readonly<{
  max?: number;
  min?: number;
  options?: readonly Readonly<{ value: string }>[];
  target?: string;
  type?: string;
}>;

/** Every control in the schema, by target. */
function controlsByTarget(): Map<string, ControlSchema> {
  const map = new Map<string, ControlSchema>();
  const sections = (appSchema as unknown as { panels: { controls: { sections: { controls: Record<string, ControlSchema> }[] } } })
    .panels.controls.sections;
  for (const section of sections) {
    for (const control of Object.values(section.controls)) {
      if (control.target) map.set(control.target, control);
    }
  }
  return map;
}

describe("type looks", () => {
  it("sets the whole typography in one step and touches nothing else", () => {
    for (const [id, look] of Object.entries(TYPE_LOOKS)) {
      // Every look writes every typography target, and only those.
      expect(Object.keys(look.values).sort(), id).toEqual([...TYPE_LOOK_TARGETS].sort());
      for (const target of Object.keys(look.values)) {
        expect(target, id).not.toMatch(/phrase|signature$|logo|tint|palette|glass|light|surface|style/);
      }
    }
  });

  it("picks a look from the dropdown in one apply and shows Custom once it is edited", () => {
    for (const id of TYPE_LOOK_IDS) {
      const apply = typeLookApply(id);
      // The same typography the old button wrote, plus the picked id.
      expect(apply.values).toEqual({ ...TYPE_LOOKS[id].values, "title.look": id });
      expect(apply.label).toBe(`Type look: ${TYPE_LOOKS[id].label}`);
      const after = { "title.phrase": "Words", ...apply.values };
      expect(typeLookMatching(after)).toBe(id);
      expect(typeLookMatching({ ...after, "title.textSize": 99 })).toBeNull();
    }
    expect(TYPE_LOOK_IDS).toEqual(["editorial", "display", "gradient", "vitrium", "classic"]);
  });

  it("writes only values its controls accept", () => {
    const controls = controlsByTarget();
    for (const [id, look] of Object.entries(TYPE_LOOKS)) {
      for (const [target, value] of Object.entries(look.values)) {
        const control = controls.get(target);
        expect(control, `${id} ${target}`).toBeDefined();
        if (typeof value === "number") {
          expect(value, `${id} ${target}`).toBeGreaterThanOrEqual(control!.min ?? -Infinity);
          expect(value, `${id} ${target}`).toBeLessThanOrEqual(control!.max ?? Infinity);
        }
        if (control!.options) {
          expect(control!.options.map((o) => o.value), `${id} ${target}`).toContain(value);
        }
      }
      // Faces resolve to themselves, not to the fallback.
      const card = readTitleCard({ ...WRITTEN, ...look.values });
      expect(card.typeface, id).toBe(look.values["title.typeface"]);
      expect(card.signatureFace, id).toBe(look.values["title.signatureFace"]);
      expect(card.emphasisFace, id).toBe(look.values["title.emphasisFace"]);
    }
  });

  it("keeps what was written, the tint, and the default card under Classic", () => {
    const before = readTitleCard(WRITTEN);
    for (const look of Object.values(TYPE_LOOKS)) {
      const after = readTitleCard({ ...WRITTEN, ...look.values });
      expect(after.phrase).toBe(before.phrase);
      expect(after.signature).toBe(before.signature);
      expect(after.textColor).toBe(before.textColor);
      expect(after.logoSize).toBe(before.logoSize);
    }
    expect(readTitleCard({ ...WRITTEN, ...TYPE_LOOKS.classic.values })).toEqual(readTitleCard(WRITTEN));
  });

  it("keeps every look inside the safe area in every format", () => {
    for (const [id, look] of Object.entries(TYPE_LOOKS)) {
      for (const frame of FRAMES) {
        const margin = 0.07 * Math.min(frame.width, frame.height);
        const plan = planTitleCard(readTitleCard({ ...WRITTEN, ...look.values }), frame, 3, measure);
        const label = `${id} ${frame.width}x${frame.height}`;
        expect(plan.lines.length, label).toBeGreaterThan(0);
        for (const box of [...titleTextBoxes(plan), ...(plan.logo ? [plan.logo] : []), ...plan.rules]) {
          expect(box.x, label).toBeGreaterThanOrEqual(margin - 1);
          expect(box.y, label).toBeGreaterThanOrEqual(margin - 1);
          expect(box.x + box.width, label).toBeLessThanOrEqual(frame.width - margin + 1);
          expect(box.y + box.height, label).toBeLessThanOrEqual(frame.height - margin + 1);
        }
      }
    }
  });

  it("gives each reference its hierarchy", () => {
    const square: TitleFrame = { height: 1080, width: 1080, x: 0, y: 0 };
    const plan = (id: keyof typeof TYPE_LOOKS) =>
      planTitleCard(readTitleCard({ ...WRITTEN, ...TYPE_LOOKS[id].values }), square, 3, measure);
    const phraseSize = (id: keyof typeof TYPE_LOOKS) =>
      plan(id).lines.find((line) => line.role === "phrase")!.height;
    // Display is the largest phrase, Vitrium the smallest.
    const sizes = (Object.keys(TYPE_LOOKS) as (keyof typeof TYPE_LOOKS)[]).map(phraseSize);
    expect(phraseSize("display")).toBe(Math.max(...sizes));
    expect(phraseSize("vitrium")).toBe(Math.min(...sizes));
    // Editorial and Gradient draw the rule; Vitrium sits at mid height.
    expect(plan("editorial").rules).toHaveLength(1);
    expect(plan("gradient").rules).toHaveLength(1);
    const vitrium = plan("vitrium").lines;
    const middle = (vitrium[0]!.y + vitrium.at(-1)!.y + vitrium.at(-1)!.height) / 2;
    expect(Math.abs(middle - 540)).toBeLessThan(60);
  });
});
