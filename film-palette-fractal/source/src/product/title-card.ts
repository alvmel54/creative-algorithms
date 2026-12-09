/**
 * Title card: the series logo, an iconic phrase, an optional divider, and the
 * signature or handle, drawn over the glass like a poster.
 * Blueprints: Phase 2 (2026-10-13) and
 * `2026-10-22-film-fractal-glass-text-controls-blueprint`.
 *
 * Everything is measured in fractions of the canvas short side, so the same
 * card reads in proportion on a 16:9 wallpaper, a 4:5 post, or a 9:16 story.
 * Layout is pure geometry over a text-measuring function; drawing is a thin
 * pass over that plan. Preview and PNG export call the same two functions, so
 * what is exported is what was on screen.
 */

export const TITLE_LOGO_TARGET = "title.logo";

export const TITLE_LAYOUT_OPTIONS = [
  { label: "Bottom left", value: "bottom-left" },
  { label: "Corners", value: "corners" },
  { label: "Top left", value: "top-left" },
  { label: "Center", value: "center" },
  { label: "Editorial", value: "editorial" },
] as const;

export const TITLE_ALIGN_OPTIONS = [
  { label: "Auto", value: "auto" },
  { label: "Left", value: "left" },
  { label: "Center", value: "center" },
  { label: "Right", value: "right" },
] as const;

export const TITLE_WEIGHT_OPTIONS = [
  { label: "Light", value: "light" },
  { label: "Regular", value: "regular" },
  { label: "Medium", value: "medium" },
  { label: "Bold", value: "bold" },
] as const;

/**
 * The typefaces bundled with the app, all free (OFL) and all offline. "serif"
 * and "sans" keep their first ids so saved work still opens in the same face.
 * Line height is the face's own: condensed and all-caps faces sit tighter.
 * `weight` is the face's regular weight; `weights` are the weights bundled.
 */
export const TITLE_TYPEFACES = [
  { family: `"Newsreader Variable", Georgia, serif`, label: "Newsreader", lineHeight: 1.05, value: "serif", weight: 400, weights: [300, 400, 500, 700] },
  { family: `"Manrope Variable", system-ui, sans-serif`, label: "Manrope", lineHeight: 1.08, value: "sans", weight: 400, weights: [300, 400, 500, 700] },
  { family: `"Cinzel", Georgia, serif`, label: "Cinzel", lineHeight: 1.08, value: "cinzel", weight: 400, weights: [400, 500, 700] },
  { family: `"Marcellus", Georgia, serif`, label: "Marcellus", lineHeight: 1.08, value: "marcellus", weight: 400, weights: [400] },
  { family: `"Bebas Neue", Impact, sans-serif`, label: "Bebas Neue", lineHeight: 0.95, value: "bebas-neue", weight: 400, weights: [400] },
  { family: `"Oswald", Impact, sans-serif`, label: "Oswald", lineHeight: 1.05, value: "oswald", weight: 400, weights: [300, 400, 500, 700] },
  { family: `"Playfair Display", Georgia, serif`, label: "Playfair Display", lineHeight: 1.05, value: "playfair-display", weight: 400, weights: [400, 500, 700] },
  { family: `"Cormorant", Georgia, serif`, label: "Cormorant", lineHeight: 1.0, value: "cormorant", weight: 500, weights: [300, 400, 500, 700] },
  { family: `"Italiana", Georgia, serif`, label: "Italiana", lineHeight: 1.05, value: "italiana", weight: 400, weights: [400] },
  { family: `"Syne", system-ui, sans-serif`, label: "Syne", lineHeight: 1.08, value: "syne", weight: 500, weights: [400, 500, 700] },
  { family: `"Unbounded", system-ui, sans-serif`, label: "Unbounded", lineHeight: 1.1, value: "unbounded", weight: 400, weights: [300, 400, 500, 700] },
  { family: `"Space Grotesk", system-ui, sans-serif`, label: "Space Grotesk", lineHeight: 1.08, value: "space-grotesk", weight: 400, weights: [300, 400, 500, 700] },
  { family: `"Josefin Sans", system-ui, sans-serif`, label: "Josefin Sans", lineHeight: 1.08, value: "josefin-sans", weight: 400, weights: [300, 400, 500, 700] },
  { family: `"Montserrat", system-ui, sans-serif`, label: "Montserrat", lineHeight: 1.08, value: "montserrat", weight: 400, weights: [300, 400, 500, 700] },
  { family: `"IBM Plex Mono", ui-monospace, monospace`, label: "IBM Plex Mono", lineHeight: 1.15, value: "plex-mono", weight: 400, weights: [300, 400, 500, 700] },
] as const;

/**
 * Faces for highlighted words: the bundled italics first (Newsreader Italic
 * by default, as in Mel's reference), then every face upright.
 */
export const TITLE_EMPHASIS_FACES = [
  { base: "serif", italic: true, label: "Newsreader Italic", value: "serif-italic", weights: [300, 400, 500, 700] },
  { base: "cormorant", italic: true, label: "Cormorant Italic", value: "cormorant-italic", weights: [500] },
  { base: "playfair-display", italic: true, label: "Playfair Display Italic", value: "playfair-display-italic", weights: [400] },
  { base: "josefin-sans", italic: true, label: "Josefin Sans Italic", value: "josefin-sans-italic", weights: [400] },
  { base: "montserrat", italic: true, label: "Montserrat Italic", value: "montserrat-italic", weights: [400] },
  ...TITLE_TYPEFACES.map((face) => ({
    base: face.value,
    italic: false,
    label: face.label,
    value: face.value,
    weights: face.weights,
  })),
] as const;

export const TITLE_LOGO_COLOR_OPTIONS = [
  { label: "White", value: "white" },
  { label: "Original", value: "original" },
] as const;

export type TitleLayout = (typeof TITLE_LAYOUT_OPTIONS)[number]["value"];
export type TitleAlign = (typeof TITLE_ALIGN_OPTIONS)[number]["value"];
export type TitleWeight = (typeof TITLE_WEIGHT_OPTIONS)[number]["value"];
export type TitleTypeface = (typeof TITLE_TYPEFACES)[number]["value"];
export type TitleEmphasisFace = (typeof TITLE_EMPHASIS_FACES)[number]["value"];
type TitleTypefaceSpec = (typeof TITLE_TYPEFACES)[number];
type TitleEmphasisSpec = (typeof TITLE_EMPHASIS_FACES)[number];

const TYPEFACE_BY_VALUE = new Map<string, TitleTypefaceSpec>(
  TITLE_TYPEFACES.map((face) => [face.value, face]),
);
const EMPHASIS_BY_VALUE = new Map<string, TitleEmphasisSpec>(
  TITLE_EMPHASIS_FACES.map((face) => [face.value, face]),
);

function typefaceSpec(value: string): TitleTypefaceSpec {
  return TYPEFACE_BY_VALUE.get(value) ?? TITLE_TYPEFACES[0];
}

function emphasisSpec(value: string): TitleEmphasisSpec {
  return EMPHASIS_BY_VALUE.get(value) ?? TITLE_EMPHASIS_FACES[0];
}

/** The bundled weight closest to the one asked for (ties go to the lighter). */
export function nearestWeight(weights: readonly number[], wanted: number): number {
  let best = weights[0] ?? 400;
  for (const weight of weights) {
    if (Math.abs(weight - wanted) < Math.abs(best - wanted)) best = weight;
  }
  return best;
}

/** The weight a choice asks for in one face: Regular is the face's own. */
function wantedWeight(face: TitleTypefaceSpec, choice: TitleWeight): number {
  return choice === "light" ? 300 : choice === "medium" ? 500 : choice === "bold" ? 700 : face.weight;
}

/** The phrase's weight in its face, and whether the face had it. */
export function phraseWeight(card: Pick<TitleCard, "typeface" | "weight">): Readonly<{
  exact: boolean;
  weight: number;
}> {
  const face = typefaceSpec(card.typeface);
  const wanted = wantedWeight(face, card.weight);
  const weight = nearestWeight(face.weights, wanted);
  return { exact: weight === wanted, weight };
}

/** A note for the panel when the chosen weight is not in the face. */
export function titleWeightNote(card: Pick<TitleCard, "typeface" | "weight">): string | null {
  const { exact, weight } = phraseWeight(card);
  if (exact) return null;
  const face = typefaceSpec(card.typeface);
  const label = TITLE_WEIGHT_OPTIONS.find((o) => o.value === card.weight)?.label ?? card.weight;
  return `${face.label} has no ${label}; using ${weight}.`;
}

/** A face's CSS font shorthand. */
function fontOf(family: string, weight: number, size: number, italic = false): string {
  return `${italic ? "italic " : ""}${weight} ${size}px ${family}`;
}

/** The signature is set at Medium where its face has it. */
const DETAIL_WEIGHT = 500;

function detailFont(faceValue: string, size: number): string {
  const face = typefaceSpec(faceValue);
  return fontOf(face.family, nearestWeight(face.weights, DETAIL_WEIGHT), size);
}

function emphasisFont(card: TitleCard, size: number): string {
  const spec = emphasisSpec(card.emphasisFace);
  const face = typefaceSpec(spec.base);
  const weight = nearestWeight(spec.weights, phraseWeight(card).weight);
  return fontOf(face.family, weight, size, spec.italic);
}

/** Every face, weight and style the card draws with, for awaiting before drawing. */
export function titleFontLoadSpecs(card: TitleCard): string[] {
  const face = typefaceSpec(card.typeface);
  return [
    ...new Set([
      fontOf(face.family, phraseWeight(card).weight, 32),
      emphasisFont(card, 32),
      detailFont(card.signatureFace, 32),
    ]),
  ];
}

export type TitleCard = Readonly<{
  /** Line alignment; Auto centres in the Center layout and is left otherwise. */
  align: TitleAlign;
  /** A thin line above the signature. */
  divider: boolean;
  /** Face for words written between asterisks. */
  emphasisFace: TitleEmphasisFace;
  layout: TitleLayout;
  /** Line spacing of the phrase, as a factor of the face's own. */
  lineSpacing: number;
  /** Logo height as a fraction of the canvas short side. */
  logoSize: number;
  logoWhite: boolean;
  phrase: string;
  signature: string;
  signatureFace: TitleTypeface;
  /** Signature size as a fraction of the phrase size. */
  signatureSize: number;
  /** Phrase size as a fraction of the canvas short side. */
  textSize: number;
  /** Widest the text block may run, as a fraction of the canvas width. */
  textWidth: number;
  /** Letter spacing of the phrase, in ems (0 is the face's own). */
  tracking: number;
  /** Colour of all the text: white, or a palette colour lifted toward white. */
  textColor: string;
  /** How much the glass lights the title, 0..1. 0 is plain coloured type. */
  glassLight: number;
  /** Whether the logo takes the glass light too, or stays plain. */
  lightLogo: boolean;
  typeface: TitleTypeface;
  weight: TitleWeight;
}>;

/** Percent defaults and ranges, as the sliders show them. */
export const TITLE_TEXT_SIZE = { default: 8, max: 16, min: 3 } as const;
export const TITLE_LOGO_SIZE = { default: 6, max: 20, min: 2 } as const;
export const TITLE_GLASS_LIGHT = { default: 50, max: 100, min: 0 } as const;
/** 86% is the whole width between the 7% margins. */
export const TITLE_TEXT_WIDTH = { default: 50, max: 86, min: 25 } as const;
export const TITLE_LINE_SPACING = { default: 100, max: 160, min: 80 } as const;
export const TITLE_SIGNATURE_SIZE = { default: 55, max: 100, min: 30 } as const;
/** Letter spacing in hundredths of an em: -5 tightens, 20 opens wide. */
export const TITLE_TRACKING = { default: 0, max: 20, min: -5 } as const;
export const TITLE_TINT_AMOUNT = { default: 40, max: 100, min: 0 } as const;

/** Margin to every canvas edge. */
const MARGIN = 0.07;
/** The phrase never shrinks below this, even when it does not fit. */
const MIN_TEXT = 0.03;
const MIN_SIGNATURE = 0.016;
/** Divider thickness, as a fraction of the short side. */
const RULE = 0.0012;

export type TitleFrame = Readonly<{ height: number; width: number; x: number; y: number }>;

/** Measures a line of text set in `font` (a CSS font shorthand). */
export type MeasureText = (text: string, font: string) => number;

export type TitleTextRole = "phrase" | "signature";

/** A stretch of one line set in one font. */
export type TitleTextRun = Readonly<{
  /** Offset from the line's left edge. */
  dx: number;
  emphasis: boolean;
  font: string;
  text: string;
  /** Letter spacing in px. */
  tracking: number;
  width: number;
}>;

export type TitleTextLine = Readonly<{
  height: number;
  role: TitleTextRole;
  runs: readonly TitleTextRun[];
  /** The whole line as plain text. */
  text: string;
  width: number;
  /** Left edge of the line, whatever its alignment. */
  x: number;
  /** Top of the line box (textBaseline "top"). */
  y: number;
}>;

export type TitleRect = Readonly<{ height: number; width: number; x: number; y: number }>;

export type TitlePlan = Readonly<{
  lines: readonly TitleTextLine[];
  logo: TitleRect | null;
  /** The divider, when on. */
  rules: readonly TitleRect[];
  /** True when the text was set smaller than asked so it would fit. */
  shrunk: boolean;
}>;

const EMPTY_PLAN: TitlePlan = { lines: [], logo: null, rules: [], shrunk: false };

function readString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function readPercent(
  value: unknown,
  range: Readonly<{ default: number; max: number; min: number }>,
): number {
  const n = typeof value === "number" && Number.isFinite(value) ? value : range.default;
  return Math.min(range.max, Math.max(range.min, n)) / 100;
}

function readOption<T extends string>(
  options: readonly Readonly<{ value: T }>[],
  value: unknown,
  fallback: T,
): T {
  return options.find((option) => option.value === value)?.value ?? fallback;
}

function hexChannels(hex: string): [number, number, number] | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return null;
  const value = parseInt(match[1]!, 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/**
 * The text colour: white, or palette colour `tint` (an index into the stops)
 * lifted toward white, so 0 is white and 1 is the colour itself.
 */
export function titleTextColor(stops: unknown, tint: unknown, amount: number): string {
  const index = typeof tint === "string" && /^\d+$/.test(tint) ? Number(tint) : -1;
  const list = Array.isArray(stops) ? stops : [];
  const rgb = index >= 0 ? hexChannels(readString(list[index])) : null;
  if (!rgb) return "#FFFFFF";
  const mix = (c: number) => Math.round(255 - (255 - c) * Math.min(1, Math.max(0, amount)));
  return `#${rgb.map((c) => mix(c).toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

export function readTitleCard(values: Record<string, unknown>): TitleCard {
  const face = (value: unknown, fallback: TitleTypeface) =>
    TYPEFACE_BY_VALUE.get(String(value))?.value ?? fallback;
  return {
    align: readOption(TITLE_ALIGN_OPTIONS, values["title.align"], "auto"),
    divider: values["title.divider"] === true,
    emphasisFace: EMPHASIS_BY_VALUE.get(String(values["title.emphasisFace"]))?.value ?? "serif-italic",
    layout: readOption(TITLE_LAYOUT_OPTIONS, values["title.layout"], "bottom-left"),
    lineSpacing: readPercent(values["title.lineSpacing"], TITLE_LINE_SPACING),
    logoSize: readPercent(values["title.logoSize"], TITLE_LOGO_SIZE),
    logoWhite: values["title.logoColor"] !== "original",
    phrase: readString(values["title.phrase"]).trim(),
    signature: readString(values["title.signature"]).trim(),
    signatureFace: face(values["title.signatureFace"], "sans"),
    signatureSize: readPercent(values["title.signatureSize"], TITLE_SIGNATURE_SIZE),
    textSize: readPercent(values["title.textSize"], TITLE_TEXT_SIZE),
    textWidth: readPercent(values["title.textWidth"], TITLE_TEXT_WIDTH),
    tracking: readPercent(values["title.tracking"], TITLE_TRACKING),
    textColor: titleTextColor(
      values["palette.stops"],
      values["title.tint"],
      readPercent(values["title.tintAmount"], TITLE_TINT_AMOUNT),
    ),
    glassLight: readPercent(values["title.glassLight"], TITLE_GLASS_LIGHT),
    lightLogo: values["title.lightLogo"] !== false,
    typeface: face(values["title.typeface"], "serif"),
    weight: readOption(TITLE_WEIGHT_OPTIONS, values["title.weight"], "regular"),
  };
}

/** A word and whether it was written between asterisks. */
type Word = Readonly<{ emphasis: boolean; text: string }>;

/**
 * Splits a paragraph into words, marking those between a pair of asterisks.
 * The asterisks are not drawn; a lone asterisk is kept as written.
 */
export function emphasisWords(paragraph: string): Word[] {
  const words: Word[] = [];
  const pushWords = (text: string, emphasis: boolean) => {
    for (const word of text.split(/\s+/).filter(Boolean)) words.push({ emphasis, text: word });
  };
  const pattern = /\*([^*]+)\*/g;
  let last = 0;
  for (const match of paragraph.matchAll(pattern)) {
    pushWords(paragraph.slice(last, match.index), false);
    pushWords(match[1]!, true);
    last = match.index! + match[0].length;
  }
  pushWords(paragraph.slice(last), false);
  return words;
}

type LineStyle = Readonly<{
  emphasisFont: string;
  font: string;
  tracking: number;
}>;

type MeasuredLine = Readonly<{ runs: TitleTextRun[]; text: string; width: number }>;

/**
 * Sets a list of words as one line: words in the same font share a run, so
 * an ordinary line is one run, as plain text. Spaces between runs take the
 * line's own font.
 */
function setLine(words: readonly Word[], style: LineStyle, measure: MeasureText): MeasuredLine {
  const width = (text: string, font: string) =>
    measure(text, font) + style.tracking * Math.max(0, [...text].length - 1);
  const runs: TitleTextRun[] = [];
  let dx = 0;
  let current: Word[] = [];
  const flush = () => {
    if (current.length === 0) return;
    const emphasis = current[0]!.emphasis;
    const font = emphasis ? style.emphasisFont : style.font;
    const text = current.map((word) => word.text).join(" ");
    if (runs.length > 0) dx += width(" ", style.font) + style.tracking;
    const w = width(text, font);
    runs.push({ dx, emphasis, font, text, tracking: style.tracking, width: w });
    dx += w;
    current = [];
  };
  for (const word of words) {
    if (current.length > 0 && current[0]!.emphasis !== word.emphasis) flush();
    current.push(word);
  }
  flush();
  return { runs, text: words.map((word) => word.text).join(" "), width: dx };
}

/** Word-wraps each paragraph; line breaks Mel types are kept. */
function wrapText(
  text: string,
  style: LineStyle,
  maxWidth: number,
  measure: MeasureText,
  emphasis: boolean,
): MeasuredLine[] {
  const lines: MeasuredLine[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    const words = emphasis
      ? emphasisWords(paragraph)
      : paragraph.split(/\s+/).filter(Boolean).map((word) => ({ emphasis: false, text: word }));
    if (words.length === 0) continue;
    let line: Word[] = [words[0]!];
    for (const word of words.slice(1)) {
      const candidate = [...line, word];
      if (setLine(candidate, style, measure).width <= maxWidth) line = candidate;
      else {
        lines.push(setLine(line, style, measure));
        line = [word];
      }
    }
    lines.push(setLine(line, style, measure));
  }
  return lines;
}

type ItemKind = "logo" | "phrase" | "rule" | "signature";

/** One element of a stack, laid out from y = 0. */
type StackItem = Readonly<{
  height: number;
  kind: ItemKind;
  lines: readonly Readonly<{ line: MeasuredLine; size: number; top: number }>[];
  /** Logo and rule width; text lines carry their own. */
  width: number;
}>;

type Stack = Readonly<{ height: number; items: readonly (StackItem & { top: number })[] }>;

type Sizes = Readonly<{ phrase: number; signature: number }>;

/** The space between two neighbouring elements. */
function gapBetween(prev: ItemKind, next: ItemKind, sizes: Sizes): number {
  switch (prev) {
    case "logo":
      return 0.6 * sizes.phrase;
    case "phrase":
      return 0.55 * sizes.phrase;
    case "rule":
      return 0.6 * sizes.signature;
    default:
      return 0.55 * sizes.phrase;
  }
}

function stack(items: readonly StackItem[], sizes: Sizes): Stack {
  let y = 0;
  const placed = items.map((item, index) => {
    if (index > 0) y += gapBetween(items[index - 1]!.kind, item.kind, sizes);
    const top = y;
    y += item.height;
    return { ...item, top };
  });
  return { height: y, items: placed };
}

function textItem(
  kind: ItemKind,
  lines: readonly MeasuredLine[],
  size: number,
  lineHeight: number,
): StackItem | null {
  if (lines.length === 0) return null;
  return {
    // The last line counts its font size, not its leading.
    height: (lines.length - 1) * lineHeight + size,
    kind,
    lines: lines.map((line, index) => ({ line, size, top: index * lineHeight })),
    width: Math.max(...lines.map((line) => line.width)),
  };
}

type Built = Readonly<{
  bottom: Stack | null;
  middle: Stack | null;
  sizes: Sizes;
  top: Stack | null;
}>;

/**
 * Builds every element at one phrase size, grouped for the layout: one group
 * for the stacked layouts, three for Editorial (logo at the top, phrase in the
 * middle, divider and signature at the bottom).
 */
function buildStacks(
  card: TitleCard,
  short: number,
  phraseSize: number,
  maxWidth: number,
  logoAspect: number | null,
  logoInStack: boolean,
  measure: MeasureText,
): Built {
  const face = typefaceSpec(card.typeface);
  const sigFace = typefaceSpec(card.signatureFace);
  const sizes: Sizes = {
    phrase: phraseSize,
    signature: Math.max(MIN_SIGNATURE * short, phraseSize * card.signatureSize),
  };
  const phraseFont = fontOf(face.family, phraseWeight(card).weight, phraseSize);

  let logo: StackItem | null = null;
  if (logoInStack && logoAspect !== null) {
    const height = card.logoSize * short;
    const width = Math.min(maxWidth, height * logoAspect);
    logo = { height: width / logoAspect, kind: "logo", lines: [], width };
  }
  const phrase = textItem(
    "phrase",
    wrapText(
      card.phrase,
      {
        emphasisFont: emphasisFont(card, phraseSize),
        font: phraseFont,
        tracking: card.tracking * phraseSize,
      },
      maxWidth,
      measure,
      true,
    ),
    phraseSize,
    face.lineHeight * phraseSize * card.lineSpacing,
  );
  const sigFont = detailFont(card.signatureFace, sizes.signature);
  const signature = textItem(
    "signature",
    card.signature
      ? [setLine([{ emphasis: false, text: card.signature }], { emphasisFont: sigFont, font: sigFont, tracking: 0 }, measure)]
      : [],
    sizes.signature,
    sigFace.lineHeight * sizes.signature,
  );
  const rule: StackItem | null =
    card.divider && (phrase || signature)
      ? { height: Math.max(1, RULE * short), kind: "rule", lines: [], width: maxWidth }
      : null;

  const keep = (items: (StackItem | null)[]) => items.filter((item): item is StackItem => item !== null);
  const group = (items: (StackItem | null)[]) => {
    const kept = keep(items);
    return kept.length > 0 ? stack(kept, sizes) : null;
  };
  if (card.layout === "editorial") {
    return {
      bottom: group([rule, signature]),
      middle: group([phrase]),
      sizes,
      top: group([logo]),
    };
  }
  return {
    bottom: null,
    middle: group([logo, phrase, rule, signature]),
    sizes,
    top: null,
  };
}

/** Total height of a build and whether it fits. */
function heightOf(built: Built, minGap: number): number {
  const parts = [built.top, built.middle, built.bottom].filter((part): part is Stack => part !== null);
  return parts.reduce((sum, part) => sum + part.height, 0) + Math.max(0, parts.length - 1) * minGap;
}

function widestOf(built: Built): number {
  let widest = 0;
  for (const part of [built.top, built.middle, built.bottom]) {
    for (const item of part?.items ?? []) {
      for (const { line } of item.lines) widest = Math.max(widest, line.width);
    }
  }
  return widest;
}

/**
 * Plans where every element goes. When the text is taller or wider than the
 * space left, every text size is set smaller in the same proportion (never
 * below 3% of the short side for the phrase) and the plan says so, so the
 * panel can warn rather than letting text run off.
 */
export function planTitleCard(
  card: TitleCard,
  frame: TitleFrame,
  logoAspect: number | null,
  measure: MeasureText,
): TitlePlan {
  const hasLogo = logoAspect !== null && Number.isFinite(logoAspect) && logoAspect > 0;
  const hasText = Boolean(card.phrase || card.signature);
  if (!hasText && !hasLogo) return EMPTY_PLAN;

  const short = Math.min(frame.width, frame.height);
  const margin = MARGIN * short;
  const maxWidth = Math.min(card.textWidth * frame.width, frame.width - 2 * margin);
  const corners = card.layout === "corners";
  const aspect = hasLogo ? logoAspect : null;
  const align = card.align === "auto" ? (card.layout === "center" ? "center" : "left") : card.align;
  const left = frame.x + margin;
  const right = frame.x + frame.width - margin;
  const centreX = frame.x + frame.width / 2;
  const xFor = (width: number) =>
    align === "center" ? centreX - width / 2 : align === "right" ? right - width : left;

  // The Corners logo sits alone at the top, so the text has less room.
  let cornerLogo: TitleRect | null = null;
  let available = frame.height - 2 * margin;
  if (corners && aspect !== null) {
    const height = card.logoSize * short;
    const width = Math.min(maxWidth, height * aspect);
    cornerLogo = { height: width / aspect, width, x: xFor(width), y: frame.y + margin };
    available -= cornerLogo.height + margin;
  }

  let size = card.textSize * short;
  const build = () => buildStacks(card, short, size, maxWidth, aspect, !corners, measure);
  let built = build();
  const minGap = () => built.sizes.phrase;
  let shrunk = false;
  while (
    (heightOf(built, minGap()) > available || widestOf(built) > maxWidth + 0.5) &&
    size > MIN_TEXT * short
  ) {
    size = Math.max(MIN_TEXT * short, size * 0.92);
    built = build();
    shrunk = true;
  }

  // Where each group's top lands.
  const placements: { stack: Stack; top: number }[] = [];
  if (card.layout === "editorial") {
    const top = frame.y + margin;
    const bottomEdge = frame.y + frame.height - margin;
    if (built.top) placements.push({ stack: built.top, top });
    if (built.bottom) placements.push({ stack: built.bottom, top: bottomEdge - built.bottom.height });
    if (built.middle) {
      // The phrase sits in the middle of the frame, nudged off the other
      // groups when they would touch it.
      const lowest = built.top ? top + built.top.height + minGap() : top;
      const highest = (built.bottom ? bottomEdge - built.bottom.height - minGap() : bottomEdge) - built.middle.height;
      const centred = frame.y + (frame.height - built.middle.height) / 2;
      placements.push({ stack: built.middle, top: Math.min(Math.max(centred, lowest), Math.max(lowest, highest)) });
    }
  } else if (built.middle) {
    const height = built.middle.height;
    const top =
      card.layout === "top-left"
        ? frame.y + margin
        : card.layout === "center"
          ? frame.y + (frame.height - height) / 2
          : frame.y + frame.height - margin - height;
    placements.push({ stack: built.middle, top });
  }

  const lines: TitleTextLine[] = [];
  const rules: TitleRect[] = [];
  let logo: TitleRect | null = cornerLogo;
  for (const { stack: group, top } of placements) {
    for (const item of group.items) {
      const y = top + item.top;
      if (item.kind === "logo") {
        logo = { height: item.height, width: item.width, x: xFor(item.width), y };
      } else if (item.kind === "rule") {
        // The divider runs margin to margin, whatever the text width.
        rules.push({ height: item.height, width: right - left, x: left, y });
      } else {
        for (const { line, size: lineSize, top: lineTop } of item.lines) {
          lines.push({
            height: lineSize,
            role: item.kind as TitleTextRole,
            runs: line.runs,
            text: line.text,
            width: line.width,
            x: xFor(line.width),
            y: y + lineTop,
          });
        }
      }
    }
  }
  return { lines, logo, rules, shrunk };
}

/** The boxes text covers, for the contrast check. */
export function titleTextBoxes(plan: TitlePlan): TitleRect[] {
  return plan.lines.map((line) => ({ height: line.height, width: line.width, x: line.x, y: line.y }));
}

/** Whatever `drawImage` accepts and knows its own size. */
export type TitleLogoImage = CanvasImageSource & Readonly<{ height: number; width: number }>;

/** The runtime's rotate and flip of the logo thumbnail. */
export type TitleLogoTransform = Readonly<{
  flipHorizontal?: boolean;
  flipVertical?: boolean;
  rotationDeg?: number;
}>;

function quarterTurns(transform: TitleLogoTransform | undefined): number {
  return (((Math.round((transform?.rotationDeg ?? 0) / 90) % 4) + 4) % 4);
}

/** Width over height of the logo as drawn, after a quarter turn if any. */
export function transformedLogoAspect(
  image: TitleLogoImage | null,
  transform: TitleLogoTransform | undefined,
): number | null {
  if (!image || image.width <= 0 || image.height <= 0) return null;
  const aspect = image.width / image.height;
  return quarterTurns(transform) % 2 === 1 ? 1 / aspect : aspect;
}

function canvasFor(width: number, height: number): OffscreenCanvas | HTMLCanvasElement {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(width, height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/**
 * Paints a logo, flattened to white when asked, keeping its own alpha. The
 * white pass happens on a scratch canvas so it never touches the glass.
 */
function drawLogo(
  context: CanvasRenderingContext2D,
  image: TitleLogoImage,
  rect: TitleRect,
  white: boolean,
  transform: TitleLogoTransform | undefined,
): void {
  const turns = quarterTurns(transform);
  if (turns !== 0 || transform?.flipHorizontal || transform?.flipVertical) {
    // Draw the untransformed logo into its own box, turned and mirrored
    // about the centre of the planned rect.
    const sideways = turns % 2 === 1;
    const box: TitleRect = {
      height: sideways ? rect.width : rect.height,
      width: sideways ? rect.height : rect.width,
      x: -(sideways ? rect.height : rect.width) / 2,
      y: -(sideways ? rect.width : rect.height) / 2,
    };
    context.save();
    context.translate(rect.x + rect.width / 2, rect.y + rect.height / 2);
    context.rotate((turns * Math.PI) / 2);
    context.scale(transform?.flipHorizontal ? -1 : 1, transform?.flipVertical ? -1 : 1);
    drawLogo(context, image, box, white, undefined);
    context.restore();
    return;
  }
  if (!white) {
    context.drawImage(image, rect.x, rect.y, rect.width, rect.height);
    return;
  }
  // Device size of the logo: the context may already be scaled for export.
  const matrix = context.getTransform();
  const scale = Math.max(1, Math.hypot(matrix.a, matrix.b));
  const w = Math.max(1, Math.ceil(rect.width * scale));
  const h = Math.max(1, Math.ceil(rect.height * scale));
  const scratch = canvasFor(w, h);
  const scratchContext = scratch.getContext("2d") as
    | CanvasRenderingContext2D
    | OffscreenCanvasRenderingContext2D
    | null;
  if (!scratchContext) return;
  scratchContext.drawImage(image, 0, 0, w, h);
  scratchContext.globalCompositeOperation = "source-in";
  scratchContext.fillStyle = "#FFFFFF";
  scratchContext.fillRect(0, 0, w, h);
  context.drawImage(scratch, rect.x, rect.y, rect.width, rect.height);
}

export function measureWith(context: CanvasRenderingContext2D): MeasureText {
  return (text, font) => {
    context.font = font;
    return context.measureText(text).width;
  };
}

/** Logo, text and divider, exactly as planned, in the text colour. */
function paintTitle(
  context: CanvasRenderingContext2D,
  plan: TitlePlan,
  logo: TitleLogoImage | null,
  logoWhite: boolean,
  logoTransform: TitleLogoTransform | undefined,
  color: string,
): void {
  context.save();
  try {
    if (plan.logo && logo) drawLogo(context, logo, plan.logo, logoWhite, logoTransform);
    context.fillStyle = color;
    context.textBaseline = "top";
    context.textAlign = "left";
    for (const line of plan.lines) {
      for (const run of line.runs) {
        context.font = run.font;
        if ("letterSpacing" in context) context.letterSpacing = `${run.tracking}px`;
        context.fillText(run.text, line.x + run.dx, line.y);
      }
    }
    for (const rule of plan.rules) context.fillRect(rule.x, rule.y, rule.width, rule.height);
  } finally {
    context.restore();
  }
}

/**
 * The glass the title sits on, so the title can take its light: the rendered
 * glass canvas, the frame it fills, the amount, and whether the logo is lit.
 */
export type TitleGlassLight = Readonly<{
  amount: number;
  frame: TitleFrame;
  glass: CanvasImageSource & Readonly<{ height: number; width: number }>;
  includeLogo: boolean;
}>;

/**
 * Softening of the glass colour, as a fraction of the canvas short side:
 * wide enough that the letters take a smooth colour, never the ribs.
 */
const GLASS_BLUR = 0.03;
/**
 * The glass colour is pushed brighter and a little more saturated before it
 * fills the letters, so the type stays luminous against the same colour.
 */
const LIGHT_TONE = "saturate(1.6) brightness(1.2)";
/**
 * The text is lit from above as one block: the text colour at the top, the
 * glass colour at the bottom. These are the colour's share at each end, at
 * full amount. The logo gets the same ramp of its own.
 */
const RAMP_TOP = 0;
const RAMP_BOTTOM = 1;
const LIGHT_ALPHA = 0.92;

type Scratch = Readonly<{
  canvas: OffscreenCanvas | HTMLCanvasElement;
  context: CanvasRenderingContext2D;
}>;

function scratchCanvas(width: number, height: number): Scratch | null {
  const canvas = canvasFor(width, height);
  const context = canvas.getContext("2d") as CanvasRenderingContext2D | null;
  return context ? { canvas, context } : null;
}

/** The union of everything the plan draws, in context units. */
function planBounds(plan: TitlePlan): TitleRect | null {
  return unionRect([...titleTextBoxes(plan), ...plan.rules, ...(plan.logo ? [plan.logo] : [])]);
}

function unionRect(boxes: readonly TitleRect[]): TitleRect | null {
  if (boxes.length === 0) return null;
  const x0 = Math.min(...boxes.map((b) => b.x));
  const y0 = Math.min(...boxes.map((b) => b.y));
  const x1 = Math.max(...boxes.map((b) => b.x + b.width));
  const y1 = Math.max(...boxes.map((b) => b.y + b.height));
  return { height: y1 - y0, width: x1 - x0, x: x0, y: y0 };
}

/**
 * Draws the title lit by the glass behind it, inside the letters only. The
 * text runs from its own colour at the top to the glass colour behind it at
 * the bottom, as if lit from above and tinted by the scene, so the type sits
 * in the image while its upper half stays bright enough to read. Nothing is
 * drawn outside the letter shapes. Work happens in scratch canvases over the
 * title's own bounds, so cost follows the title size.
 */
function drawLitTitle(
  context: CanvasRenderingContext2D,
  plan: TitlePlan,
  logo: TitleLogoImage | null,
  logoWhite: boolean,
  logoTransform: TitleLogoTransform | undefined,
  light: TitleGlassLight,
  color: string,
): boolean {
  const content = planBounds(plan);
  if (!content) return false;
  const { amount, frame } = light;
  const short = Math.min(frame.width, frame.height);
  // Room for the glass blur, so letters near the edge sample real glass.
  const pad = GLASS_BLUR * short * 2;
  const left = Math.max(frame.x, content.x - pad);
  const top = Math.max(frame.y, content.y - pad);
  const right = Math.min(frame.x + frame.width, content.x + content.width + pad);
  const bottom = Math.min(frame.y + frame.height, content.y + content.height + pad);
  const bounds: TitleRect = { height: bottom - top, width: right - left, x: left, y: top };

  // Device pixels per context unit, so the effect is as sharp as the type.
  const matrix = context.getTransform();
  const scale = Math.max(1e-3, Math.hypot(matrix.a, matrix.b));
  const w = Math.max(1, Math.ceil(bounds.width * scale));
  const h = Math.max(1, Math.ceil(bounds.height * scale));
  const toLocal = (c: CanvasRenderingContext2D) =>
    c.setTransform(scale, 0, 0, scale, -bounds.x * scale, -bounds.y * scale);

  const layer = scratchCanvas(w, h);
  const ramp = scratchCanvas(w, h);
  if (!layer || !ramp) return false;
  const litLogo = light.includeLogo && plan.logo && logo ? plan.logo : null;

  // The ramp: per lit element, colour share from top to bottom.
  toLocal(ramp.context);
  // All the text is one block, so the details continue the phrase's light
  // instead of squeezing a whole ramp into each small line.
  const textBlock = unionRect([...titleTextBoxes(plan), ...plan.rules]);
  const lit = [...(textBlock ? [textBlock] : []), ...(litLogo ? [litLogo] : [])];
  for (const box of lit) {
    const gradient = ramp.context.createLinearGradient(0, box.y, 0, box.y + box.height);
    gradient.addColorStop(0, `rgba(255, 255, 255, ${RAMP_TOP})`);
    gradient.addColorStop(1, `rgba(255, 255, 255, ${RAMP_BOTTOM})`);
    ramp.context.fillStyle = gradient;
    ramp.context.fillRect(box.x, box.y, box.width, box.height);
  }

  // The lit shapes, filled with the softened, brightened glass behind them,
  // then faded by the ramp.
  const c = layer.context;
  toLocal(c);
  paintTitle(c, litLogo ? plan : { ...plan, logo: null }, logo, logoWhite, logoTransform, color);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = "source-in";
  c.filter = `blur(${GLASS_BLUR * short * scale}px) ${LIGHT_TONE}`;
  const sx = light.glass.width / frame.width;
  const sy = light.glass.height / frame.height;
  c.drawImage(
    light.glass,
    (bounds.x - frame.x) * sx,
    (bounds.y - frame.y) * sy,
    bounds.width * sx,
    bounds.height * sy,
    0,
    0,
    w,
    h,
  );
  c.filter = "none";
  c.globalCompositeOperation = "destination-in";
  c.drawImage(ramp.canvas, 0, 0);

  context.save();
  try {
    paintTitle(context, plan, logo, logoWhite, logoTransform, color);
    context.globalAlpha = LIGHT_ALPHA * amount;
    context.drawImage(layer.canvas, bounds.x, bounds.y, bounds.width, bounds.height);
  } finally {
    context.restore();
  }
  return true;
}

/**
 * Draws a planned card. With an empty plan it draws nothing at all. With
 * glass light, the glass behind the title shows inside the letters.
 */
export function drawTitleCard(
  context: CanvasRenderingContext2D,
  plan: TitlePlan,
  logo: TitleLogoImage | null,
  logoWhite: boolean,
  logoTransform?: TitleLogoTransform,
  light?: TitleGlassLight,
  color = "#FFFFFF",
): void {
  if (plan.lines.length === 0 && plan.rules.length === 0 && !(plan.logo && logo)) return;
  if (
    light &&
    light.amount > 0 &&
    drawLitTitle(context, plan, logo, logoWhite, logoTransform, light, color)
  ) {
    return;
  }
  paintTitle(context, plan, logo, logoWhite, logoTransform, color);
}

/** WCAG relative luminance of an 8-bit sRGB colour. */
function channel(value: number): number {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Contrast below this is hard to read (WCAG AA for body text). */
export const TITLE_MIN_CONTRAST = 4.5;

/**
 * Contrast of text in `color` against the pixels behind it. RGBA bytes in,
 * ratio out. Judged on the brighter end of the backdrop (90th percentile),
 * since one bright band behind a word is what makes it hard to read.
 */
export function textContrast(
  pixels: Uint8Array | Uint8ClampedArray,
  color = "#FFFFFF",
): number | null {
  const count = Math.floor(pixels.length / 4);
  if (count === 0) return null;
  const luminance = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    const o = i * 4;
    luminance[i] =
      0.2126 * channel(pixels[o]!) + 0.7152 * channel(pixels[o + 1]!) + 0.0722 * channel(pixels[o + 2]!);
  }
  luminance.sort();
  const bright = luminance[Math.min(count - 1, Math.floor(count * 0.9))]!;
  const rgb = hexChannels(color) ?? [255, 255, 255];
  const text = 0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2]);
  const [high, low] = text >= bright ? [text, bright] : [bright, text];
  return (high + 0.05) / (low + 0.05);
}

/** Contrast of white text; kept for callers that only draw white. */
export function whiteTextContrast(pixels: Uint8Array | Uint8ClampedArray): number | null {
  return textContrast(pixels, "#FFFFFF");
}
