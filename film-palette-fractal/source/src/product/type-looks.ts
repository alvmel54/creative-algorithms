/**
 * Type looks: one click sets the title's typography to the hierarchy of one of
 * Mel's references (blueprint `2026-12-07-film-fractal-glass-type-looks`). A
 * look sets face, weight, spacing, sizes, divider and layout in one step; it
 * never touches what was written (phrase, signature, logo), the tint, or the
 * surface, and every control stays editable afterwards.
 *
 * Proportions were measured on the reference images: phrase size over the
 * short side, line pitch over size, signature over phrase.
 */

import {
  TITLE_LINE_SPACING,
  TITLE_SIGNATURE_SIZE,
  TITLE_TEXT_SIZE,
  TITLE_TEXT_WIDTH,
  TITLE_TRACKING,
} from "./title-card";

type TypeLookId = "editorial" | "display" | "gradient" | "vitrium" | "classic";

type TypeLook = Readonly<{ label: string; values: Readonly<Record<string, unknown>> }>;

/** Every target a look writes, so each look sets all of them. */
export const TYPE_LOOK_TARGETS = [
  "title.align",
  "title.divider",
  "title.emphasisFace",
  "title.layout",
  "title.lineSpacing",
  "title.signatureFace",
  "title.signatureSize",
  "title.textSize",
  "title.textWidth",
  "title.tracking",
  "title.typeface",
  "title.weight",
] as const;

export const TYPE_LOOKS: Readonly<Record<TypeLookId, TypeLook>> = {
  // "MOTIVATION": a geometric sans at Medium, words in Newsreader Italic, a
  // margin-to-margin rule and a small mono handle; label up top, phrase in the
  // middle, handle at the foot.
  editorial: {
    label: "Editorial",
    values: {
      "title.align": "left",
      "title.divider": true,
      "title.emphasisFace": "serif-italic",
      "title.layout": "editorial",
      "title.lineSpacing": 100,
      "title.signatureFace": "plex-mono",
      "title.signatureSize": 35,
      "title.textSize": 5,
      "title.textWidth": 72,
      "title.tracking": 0,
      "title.typeface": "montserrat",
      "title.weight": "medium",
    },
  },
  // "Neon Drift": a very large, thin high-contrast serif stacked tight at the
  // bottom left, a small sans line under it, the small mark alone at the top.
  display: {
    label: "Display",
    values: {
      "title.align": "left",
      "title.divider": false,
      "title.emphasisFace": "cormorant-italic",
      "title.layout": "corners",
      "title.lineSpacing": 90,
      "title.signatureFace": "sans",
      "title.signatureSize": 30,
      "title.textSize": 13,
      "title.textWidth": 75,
      "title.tracking": -2,
      "title.typeface": "italiana",
      "title.weight": "regular",
    },
  },
  // "Fractal Glass Gradient": a large grotesk set tight, a rule, and a small
  // line in the same face at the bottom.
  gradient: {
    label: "Gradient",
    values: {
      "title.align": "left",
      "title.divider": true,
      "title.emphasisFace": "sans",
      "title.layout": "bottom-left",
      "title.lineSpacing": 90,
      "title.signatureFace": "sans",
      "title.signatureSize": 30,
      "title.textSize": 8,
      "title.textWidth": 72,
      "title.tracking": -3,
      "title.typeface": "sans",
      "title.weight": "regular",
    },
  },
  // "Vitrium Opus": a small, wide, bold block at mid height on the left, lines
  // packed tight, a bold detail line under it.
  vitrium: {
    label: "Vitrium",
    values: {
      "title.align": "left",
      "title.divider": false,
      "title.emphasisFace": "syne",
      "title.layout": "center",
      "title.lineSpacing": 80,
      "title.signatureFace": "unbounded",
      "title.signatureSize": 45,
      "title.textSize": 4,
      "title.textWidth": 30,
      "title.tracking": -2,
      "title.typeface": "unbounded",
      "title.weight": "bold",
    },
  },
  // Back to the app's own defaults.
  classic: {
    label: "Classic",
    values: {
      "title.align": "auto",
      "title.divider": false,
      "title.emphasisFace": "serif-italic",
      "title.layout": "bottom-left",
      "title.lineSpacing": TITLE_LINE_SPACING.default,
      "title.signatureFace": "sans",
      "title.signatureSize": TITLE_SIGNATURE_SIZE.default,
      "title.textSize": TITLE_TEXT_SIZE.default,
      "title.textWidth": TITLE_TEXT_WIDTH.default,
      "title.tracking": TITLE_TRACKING.default,
      "title.typeface": "serif",
      "title.weight": "regular",
    },
  },
};

/** In panel order. */
export const TYPE_LOOK_IDS = Object.keys(TYPE_LOOKS) as TypeLookId[];

/**
 * The look whose every value the title still has, or null ("Custom") once
 * any of them was changed. Checked in panel order, so the first match wins.
 */
export function typeLookMatching(values: Record<string, unknown>): TypeLookId | null {
  for (const id of TYPE_LOOK_IDS) {
    const look = TYPE_LOOKS[id].values;
    if (TYPE_LOOK_TARGETS.every((target) => values[target] === look[target])) return id;
  }
  return null;
}

/** One apply for a look: its typography, plus the picked id for the record. */
export function typeLookApply(id: TypeLookId) {
  return {
    label: `Type look: ${TYPE_LOOKS[id].label}`,
    values: { ...TYPE_LOOKS[id].values, "title.look": id },
  };
}
