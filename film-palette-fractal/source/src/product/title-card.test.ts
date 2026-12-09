import { afterEach, describe, expect, it, vi } from "vitest";

import type { ToolcraftMediaAsset } from "@/toolcraft/runtime";

import {
  drawTitleCard,
  planTitleCard,
  readTitleCard,
  textContrast,
  TITLE_TYPEFACES,
  titleFontLoadSpecs,
  titleTextBoxes,
  titleTextColor,
  titleWeightNote,
  transformedLogoAspect,
  whiteTextContrast,
  type MeasureText,
  type TitleCard,
  type TitleFrame,
  type TitleLogoImage,
  type TitlePlan,
} from "./title-card";
import { readTitleLogoAsset } from "./title-logo";

/** Every glyph is half an em wide: enough to test wrapping and fitting. */
const measure: MeasureText = (text, font) => {
  const px = Number(/([\d.]+)px/.exec(font)?.[1] ?? 0);
  return [...text].length * px * 0.5;
};

const SIZES: readonly TitleFrame[] = [
  { height: 1080, width: 1920, x: 0, y: 0 },
  { height: 1350, width: 1080, x: 0, y: 0 },
  { height: 1080, width: 1080, x: 0, y: 0 },
  { height: 1920, width: 1080, x: 0, y: 0 },
];

function card(overrides: Partial<TitleCard> = {}): TitleCard {
  return {
    ...readTitleCard({}),
    phrase: "Every city burns brighter right before it falls.",
    signature: "Film Fractal Glass · Test",
    ...overrides,
  };
}

/** Every element's box, logo included. */
function boxes(plan: TitlePlan) {
  return [...titleTextBoxes(plan), ...(plan.logo ? [plan.logo] : [])];
}

type Call = readonly [string, ...unknown[]];

/** A 2D context that records what it was asked to draw. */
function recordingContext(): { calls: Call[]; context: CanvasRenderingContext2D } {
  const calls: Call[] = [];
  const context = {
    drawImage: (...args: unknown[]) => calls.push(["drawImage", ...args]),
    fillRect: (...args: unknown[]) => calls.push(["fillRect", ...args]),
    fillText: (...args: unknown[]) => calls.push(["fillText", ...args]),
    getTransform: () => ({ a: 1, b: 0 }),
    restore: () => calls.push(["restore"]),
    rotate: (...args: unknown[]) => calls.push(["rotate", ...args]),
    save: () => calls.push(["save"]),
    scale: (...args: unknown[]) => calls.push(["scale", ...args]),
    translate: (...args: unknown[]) => calls.push(["translate", ...args]),
  } as unknown as CanvasRenderingContext2D;
  return { calls, context };
}

const logo = { height: 100, width: 300 } as unknown as TitleLogoImage;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("title card", () => {
  it("draws nothing without phrase, signature or logo", () => {
    const plan = planTitleCard(card({ phrase: "", signature: "" }), SIZES[0]!, null, measure);
    expect(plan.lines).toEqual([]);
    expect(plan.logo).toBeNull();
    const { calls, context } = recordingContext();
    drawTitleCard(context, plan, null, true);
    // Not even a save: the export stays byte-identical to the glass alone.
    expect(calls).toEqual([]);
  });

  it("keeps every layout inside the margins at every canvas size", () => {
    for (const frame of SIZES) {
      const margin = 0.07 * Math.min(frame.width, frame.height);
      for (const layout of ["bottom-left", "corners", "top-left", "center"] as const) {
        const plan = planTitleCard(card({ layout }), frame, 3, measure);
        for (const box of boxes(plan)) {
          expect(box.x).toBeGreaterThanOrEqual(margin - 1);
          expect(box.y).toBeGreaterThanOrEqual(margin - 1);
          expect(box.x + box.width).toBeLessThanOrEqual(frame.width - margin + 1);
          expect(box.y + box.height).toBeLessThanOrEqual(frame.height - margin + 1);
        }
        if (layout === "bottom-left" || layout === "corners") {
          const bottom = Math.max(...boxes(plan).map((box) => box.y + box.height));
          expect(bottom).toBeCloseTo(frame.height - margin, 5);
          expect(Math.min(...boxes(plan).map((box) => box.x))).toBeCloseTo(margin, 5);
        }
        if (layout === "top-left") {
          expect(Math.min(...boxes(plan).map((box) => box.y))).toBeCloseTo(margin, 5);
        }
        if (layout === "corners") {
          expect(plan.logo?.y).toBeCloseTo(margin, 5);
        }
        if (layout === "center") {
          const left = Math.min(...boxes(plan).map((box) => box.x));
          const right = Math.max(...boxes(plan).map((box) => box.x + box.width));
          expect(left + right).toBeCloseTo(frame.width, 0);
        }
      }
    }
  });

  it("sizes the logo from the canvas short side", () => {
    for (const frame of SIZES) {
      const short = Math.min(frame.width, frame.height);
      const plan = planTitleCard(card({ logoSize: 0.06 }), frame, 3, measure);
      expect(plan.logo?.height).toBeCloseTo(0.06 * short, 5);
      // Its own proportions are kept.
      expect(plan.logo!.width / plan.logo!.height).toBeCloseTo(3, 5);
    }
  });

  it("scales the phrase with the short side, so every size reads in proportion", () => {
    for (const frame of SIZES) {
      const short = Math.min(frame.width, frame.height);
      const plan = planTitleCard(card({ phrase: "Short.", signature: "" }), frame, null, measure);
      expect(plan.lines[0]!.height).toBeCloseTo(0.08 * short, 5);
    }
  });

  it("keeps typed line breaks and wraps long lines", () => {
    const frame = SIZES[0]!;
    const typed = planTitleCard(card({ phrase: "One\nTwo", signature: "" }), frame, null, measure);
    expect(typed.lines.map((line) => line.text)).toEqual(["One", "Two"]);

    const long = planTitleCard(card({ signature: "" }), frame, null, measure);
    expect(long.lines.length).toBeGreaterThan(1);
    expect(long.lines.map((line) => line.text).join(" ")).toBe(
      "Every city burns brighter right before it falls.",
    );
    // The block keeps to Text width: 50% of the canvas by default.
    for (const line of long.lines) expect(line.width).toBeLessThanOrEqual(0.5 * frame.width + 0.5);
  });

  it("places the signature under the phrase", () => {
    const plan = planTitleCard(card(), SIZES[0]!, null, measure);
    const signature = plan.lines[plan.lines.length - 1]!;
    const phrase = plan.lines[plan.lines.length - 2]!;
    expect(signature.text).toBe("Film Fractal Glass · Test");
    expect(signature.y).toBeGreaterThan(phrase.y + phrase.height);
    expect(signature.height).toBeCloseTo(phrase.height * 0.55, 5);
    expect(signature.runs[0]!.font).toContain("Manrope");
  });

  it("sets the phrase in the selected typeface", () => {
    const serif = planTitleCard(card(), SIZES[0]!, null, measure);
    const sans = planTitleCard(card({ typeface: "sans" }), SIZES[0]!, null, measure);
    expect(serif.lines[0]!.runs[0]!.font).toContain("Newsreader");
    expect(sans.lines[0]!.runs[0]!.font).toContain("Manrope");
    for (const face of TITLE_TYPEFACES) {
      const plan = planTitleCard(card({ typeface: face.value }), SIZES[0]!, null, measure);
      expect(plan.lines[0]!.runs[0]!.font).toBe(`${face.weight} ${0.08 * 1080}px ${face.family}`);
      // No letter spacing is added to the phrase in any face.
      expect(plan.lines[0]!.runs[0]!.tracking).toBe(0);
    }
    // The signature keeps its own face (Manrope by default) whatever the phrase face.
    const cinzel = planTitleCard(card({ typeface: "cinzel" }), SIZES[0]!, null, measure);
    expect(cinzel.lines[cinzel.lines.length - 1]!.runs[0]!.font).toContain("Manrope");
  });

  it("reads saved and unknown typefaces safely", () => {
    expect(readTitleCard({ "title.typeface": "sans" }).typeface).toBe("sans");
    expect(readTitleCard({ "title.typeface": "bebas-neue" }).typeface).toBe("bebas-neue");
    expect(readTitleCard({ "title.typeface": "comic-sans" }).typeface).toBe("serif");
    expect(readTitleCard({}).typeface).toBe("serif");
  });

  it("widens the text block with Text width", () => {
    const frame = SIZES[0]!;
    const narrow = planTitleCard(card({ signature: "", textWidth: 0.3 }), frame, null, measure);
    const wide = planTitleCard(card({ signature: "", textWidth: 0.86 }), frame, null, measure);
    expect(wide.lines.length).toBeLessThan(narrow.lines.length);
    for (const line of narrow.lines) expect(line.width).toBeLessThanOrEqual(0.3 * frame.width + 0.5);
    // Never past the right margin, whatever the setting.
    const margin = 0.07 * 1080;
    const all = planTitleCard(card({ signature: "", textWidth: 0.95 }), frame, null, measure);
    for (const line of all.lines) expect(line.x + line.width).toBeLessThanOrEqual(frame.width - margin + 0.5);
  });

  it("sets the phrase smaller when it does not fit", () => {
    const frame = SIZES[0]!;
    const fits = planTitleCard(card(), frame, null, measure);
    expect(fits.shrunk).toBe(false);

    const long = Array.from({ length: 40 }, () => "brighter").join(" ");
    const shrunk = planTitleCard(card({ phrase: long, textSize: 0.16 }), frame, null, measure);
    expect(shrunk.shrunk).toBe(true);
    expect(shrunk.lines[0]!.height).toBeLessThan(0.16 * 1080);
    expect(shrunk.lines[0]!.height).toBeGreaterThanOrEqual(0.03 * 1080 - 1e-6);
  });

  it("reads the newest ready logo upload", () => {
    const asset = (id: string, extra: Partial<ToolcraftMediaAsset> = {}) =>
      ({
        assetKind: "image",
        id,
        lifecycle: "ready",
        resourceRef: `ref-${id}`,
        sourceTarget: "title.logo",
        ...extra,
      }) as unknown as ToolcraftMediaAsset;
    expect(readTitleLogoAsset({ mediaAssets: [] })).toBeNull();
    expect(
      readTitleLogoAsset({
        mediaAssets: [
          asset("old"),
          asset("frame", { sourceTarget: "film.frames" } as Partial<ToolcraftMediaAsset>),
          asset("new"),
          asset("loading", { lifecycle: "restoring" } as Partial<ToolcraftMediaAsset>),
        ],
      })?.id,
    ).toBe("new");
  });

  it("turns the logo's proportions with a quarter rotation", () => {
    expect(transformedLogoAspect(logo, undefined)).toBe(3);
    expect(transformedLogoAspect(logo, { rotationDeg: 90 })).toBeCloseTo(1 / 3);
    expect(transformedLogoAspect(logo, { flipHorizontal: true, rotationDeg: 180 })).toBe(3);
    expect(transformedLogoAspect(null, undefined)).toBeNull();
  });

  it("rotates and mirrors the drawn logo about its own centre", () => {
    const plan = planTitleCard(card({ phrase: "", signature: "" }), SIZES[0]!, 1 / 3, measure);
    const { calls, context } = recordingContext();
    drawTitleCard(context, plan, logo, false, { flipHorizontal: true, rotationDeg: 90 });
    const rect = plan.logo!;
    expect(calls).toContainEqual(["translate", rect.x + rect.width / 2, rect.y + rect.height / 2]);
    expect(calls).toContainEqual(["rotate", Math.PI / 2]);
    expect(calls).toContainEqual(["scale", -1, 1]);
    const draw = calls.find((call) => call[0] === "drawImage")!;
    // Drawn untransformed, sideways box: the rect's height becomes its width.
    expect(draw[1]).toBe(logo);
    expect(draw[4]).toBeCloseTo(rect.height, 5);
    expect(draw[5]).toBeCloseTo(rect.width, 5);
  });

  it("flattens the logo to white only when asked", () => {
    const scratch: Call[] = [];
    class FakeOffscreen {
      constructor(
        readonly width: number,
        readonly height: number,
      ) {}
      getContext() {
        return {
          drawImage: (...args: unknown[]) => scratch.push(["drawImage", ...args]),
          fillRect: (...args: unknown[]) => scratch.push(["fillRect", ...args]),
          set fillStyle(value: string) {
            scratch.push(["fillStyle", value]);
          },
          set globalCompositeOperation(value: string) {
            scratch.push(["composite", value]);
          },
        };
      }
    }
    vi.stubGlobal("OffscreenCanvas", FakeOffscreen);
    const plan = planTitleCard(card({ phrase: "", signature: "" }), SIZES[0]!, 3, measure);

    const original = recordingContext();
    drawTitleCard(original.context, plan, logo, false);
    expect(original.calls.find((call) => call[0] === "drawImage")?.[1]).toBe(logo);
    expect(scratch).toEqual([]);

    const white = recordingContext();
    drawTitleCard(white.context, plan, logo, true);
    expect(white.calls.find((call) => call[0] === "drawImage")?.[1]).toBeInstanceOf(FakeOffscreen);
    expect(scratch).toContainEqual(["composite", "source-in"]);
    expect(scratch).toContainEqual(["fillStyle", "#FFFFFF"]);
  });

  it("lights the title from the glass behind it", () => {
    const made: Call[][] = [];
    class FakeOffscreen {
      readonly calls: Call[] = [];
      constructor(
        readonly width: number,
        readonly height: number,
      ) {
        made.push(this.calls);
      }
      getContext() {
        const calls = this.calls;
        return {
          drawImage: (...args: unknown[]) => calls.push(["drawImage", ...args]),
          fillRect: (...args: unknown[]) => calls.push(["fillRect", ...args]),
          fillText: (...args: unknown[]) => calls.push(["fillText", ...args]),
          createLinearGradient: () => ({
            addColorStop: (offset: number, color: string) =>
              calls.push(["colorStop", offset, color]),
          }),
          getTransform: () => ({ a: 1, b: 0 }),
          restore: () => undefined,
          save: () => undefined,
          set fillStyle(value: string) {
            calls.push(["fillStyle", value]);
          },
          set filter(value: string) {
            calls.push(["filter", value]);
          },
          set globalCompositeOperation(value: string) {
            calls.push(["composite", value]);
          },
          setTransform: (...args: unknown[]) => calls.push(["setTransform", ...args]),
        };
      }
    }
    vi.stubGlobal("OffscreenCanvas", FakeOffscreen);
    const frame = SIZES[0]!;
    const plan = planTitleCard(card(), frame, null, measure);
    const glass = { height: 2160, width: 3840 } as unknown as TitleLogoImage;

    // At 0 nothing but the white type is drawn.
    const plain = recordingContext();
    drawTitleCard(plain.context, plan, null, true, undefined, {
      amount: 0, frame, glass, includeLogo: true,
    });
    expect(made).toEqual([]);
    expect(plain.calls.filter((call) => call[0] === "fillText")).toHaveLength(plan.lines.length);

    const lit = recordingContext();
    drawTitleCard(lit.context, plan, null, true, undefined, {
      amount: 1, frame, glass, includeLogo: true,
    });
    const scratch = made.flat();
    // The glass is sampled at its own resolution: twice the frame here.
    const sample = scratch.find((call) => call[0] === "drawImage" && call[1] === glass)!;
    // Source width over destination width: the glass-to-frame ratio.
    expect((sample[4] as number) / (sample[8] as number)).toBeCloseTo(2, 2);
    expect(sample[2] as number).toBeGreaterThanOrEqual(0);
    // The colour is cut to the letter shapes, then faded by the ramp, so
    // nothing lands outside them.
    expect(scratch).toContainEqual(["composite", "source-in"]);
    expect(scratch).toContainEqual(["composite", "destination-in"]);
    // Lit from above: white at the top, the glass colour at the bottom; one
    // ramp for phrase and signature together.
    expect(scratch).toContainEqual(["colorStop", 0, "rgba(255, 255, 255, 0)"]);
    expect(scratch).toContainEqual(["colorStop", 1, "rgba(255, 255, 255, 1)"]);
    expect(scratch.filter((call) => call[0] === "colorStop")).toHaveLength(2);
    // The glass is softened so the letters take colour, not ribs.
    expect(scratch.some((call) => call[0] === "filter" && String(call[1]).startsWith("blur("))).toBe(true);
    expect(scratch.some((call) => call[0] === "filter" && String(call[1]).startsWith("blur("))).toBe(true);
    // The white letters are still drawn on the canvas itself.
    expect(lit.calls.filter((call) => call[0] === "fillText")).toHaveLength(plan.lines.length);
  });

  it("leaves the logo plain when Light logo is off", () => {
    const scratchDraws: unknown[][] = [];
    class FakeOffscreen {
      constructor(
        readonly width: number,
        readonly height: number,
      ) {}
      getContext() {
        return {
          createLinearGradient: () => ({ addColorStop: () => undefined }),
          drawImage: (...args: unknown[]) => scratchDraws.push(args),
          fillRect: () => undefined,
          fillText: () => undefined,
          getTransform: () => ({ a: 1, b: 0 }),
          restore: () => undefined,
          save: () => undefined,
          set fillStyle(_value: unknown) {},
          set filter(_value: string) {},
          set globalCompositeOperation(_value: string) {},
          setTransform: () => undefined,
        };
      }
    }
    vi.stubGlobal("OffscreenCanvas", FakeOffscreen);
    const frame = SIZES[0]!;
    const plan = planTitleCard(card(), frame, 3, measure);
    const glass = { height: 1080, width: 1920 } as unknown as TitleLogoImage;
    const light = (includeLogo: boolean) => ({ amount: 1, frame, glass, includeLogo });

    const off = recordingContext();
    drawTitleCard(off.context, plan, logo, false, undefined, light(false));
    // The logo is drawn once, plainly, on the canvas; never into the lit layer.
    expect(scratchDraws.some((args) => args[0] === logo)).toBe(false);
    expect(off.calls.filter((call) => call[0] === "drawImage" && call[1] === logo)).toHaveLength(1);

    drawTitleCard(recordingContext().context, plan, logo, false, undefined, light(true));
    expect(scratchDraws.some((args) => args[0] === logo)).toBe(true);
  });

  it("measures white-text contrast on the brighter end of the backdrop", () => {
    const fill = (rgb: readonly number[], n: number) =>
      Array.from({ length: n }, () => [...rgb, 255]).flat();
    // Black backdrop: the maximum, 21:1.
    expect(whiteTextContrast(new Uint8Array(fill([0, 0, 0], 100)))).toBeCloseTo(21, 1);
    // White backdrop: 1:1.
    expect(whiteTextContrast(new Uint8Array(fill([255, 255, 255], 100)))).toBeCloseTo(1, 5);
    // Mostly dark with a bright band behind a fifth of the text: the band decides.
    const mixed = new Uint8Array([...fill([10, 10, 30], 80), ...fill([255, 220, 120], 20)]);
    expect(whiteTextContrast(mixed)!).toBeLessThan(1.5);
    expect(whiteTextContrast(new Uint8Array(0))).toBeNull();
  });
});

describe("text controls", () => {
  const frame = SIZES[1]!;
  const full = (overrides: Partial<TitleCard> = {}) =>
    card({
      divider: true,
      phrase: "Finishing your daily work in *forty minutes* is not a sign to slack off.",
      signature: "@mequemthink",
      ...overrides,
    });

  it("sets words between asterisks in the highlight face, without the asterisks", () => {
    const plan = planTitleCard(full({ textWidth: 0.86 }), frame, null, measure);
    const phrase = plan.lines.filter((line) => line.role === "phrase");
    const runs = phrase.flatMap((line) => line.runs);
    const highlighted = runs.filter((run) => run.emphasis);
    expect(highlighted.map((run) => run.text).join(" ")).toBe("forty minutes");
    expect(highlighted[0]!.font).toContain("italic");
    expect(highlighted[0]!.font).toContain("Newsreader");
    expect(phrase.map((line) => line.text).join(" ")).not.toContain("*");
    // Another highlight face, upright.
    const upright = planTitleCard(full({ emphasisFace: "cinzel", textWidth: 0.86 }), frame, null, measure);
    const run = upright.lines.flatMap((line) => line.runs).find((r) => r.emphasis)!;
    expect(run.font).toContain("Cinzel");
    expect(run.font).not.toContain("italic");
    // A lone asterisk is drawn as written.
    const lone = planTitleCard(card({ phrase: "Five * stars", signature: "" }), frame, null, measure);
    expect(lone.lines[0]!.text).toBe("Five * stars");
  });

  it("uses the chosen weight, or the nearest the face has, and says so", () => {
    const font = (weight: TitleCard["weight"], typeface: TitleCard["typeface"]) =>
      planTitleCard(card({ signature: "", typeface, weight }), frame, null, measure).lines[0]!.runs[0]!.font;
    expect(font("bold", "sans")).toMatch(/^700 /);
    expect(font("light", "sans")).toMatch(/^300 /);
    expect(font("regular", "cormorant")).toMatch(/^500 /);
    // Bebas Neue has one weight.
    expect(font("bold", "bebas-neue")).toMatch(/^400 /);
    expect(titleWeightNote({ typeface: "bebas-neue", weight: "bold" })).toContain("Bebas Neue has no Bold");
    expect(titleWeightNote({ typeface: "sans", weight: "bold" })).toBeNull();
  });

  it("aligns every line left, centre or right", () => {
    const margin = 0.07 * 1080;
    const lines = (align: TitleCard["align"]) => planTitleCard(full({ align }), frame, null, measure).lines;
    for (const line of lines("left")) expect(line.x).toBeCloseTo(margin, 5);
    for (const line of lines("right")) expect(line.x + line.width).toBeCloseTo(frame.width - margin, 5);
    for (const line of lines("center")) expect(line.x + line.width / 2).toBeCloseTo(frame.width / 2, 5);
    // Auto keeps the earlier behaviour: centred in Center, left elsewhere.
    for (const line of planTitleCard(full({ layout: "center" }), frame, null, measure).lines) {
      expect(line.x + line.width / 2).toBeCloseTo(frame.width / 2, 5);
    }
  });

  it("opens the phrase lines with Line spacing", () => {
    const gap = (lineSpacing: number) => {
      const lines = planTitleCard(card({ lineSpacing, signature: "" }), frame, null, measure).lines;
      return lines[1]!.y - lines[0]!.y;
    };
    expect(gap(1.6)).toBeGreaterThan(gap(1));
    expect(gap(0.8)).toBeLessThan(gap(1));
  });

  it("opens and tightens the phrase with Letter spacing", () => {
    expect(readTitleCard({}).tracking).toBe(0);
    const first = (tracking: number) =>
      planTitleCard(card({ phrase: "Short.", signature: "", tracking }), frame, null, measure).lines[0]!;
    const plain = first(0);
    const open = first(0.15);
    const tight = first(-0.05);
    // Spacing is in ems of the phrase size, applied between letters.
    const size = 0.08 * 1080;
    expect(open.runs[0]!.tracking).toBeCloseTo(0.15 * size, 6);
    expect(open.width).toBeCloseTo(plain.width + 0.15 * size * 5, 6);
    expect(tight.width).toBeLessThan(plain.width);
    // Highlighted words take the same spacing.
    const starred = planTitleCard(full({ textWidth: 0.86, tracking: 0.1 }), frame, null, measure);
    const run = starred.lines.flatMap((line) => line.runs).find((r) => r.emphasis)!;
    expect(run.tracking).toBeCloseTo(0.1 * size, 6);
    // Wider letters rewrap the phrase into more lines.
    const lines = (tracking: number) =>
      planTitleCard(card({ signature: "", tracking }), frame, null, measure).lines.length;
    expect(lines(0.2)).toBeGreaterThan(lines(0));
    expect(readTitleCard({ "title.tracking": 50 }).tracking).toBeCloseTo(0.2, 6);
  });

  it("stacks phrase, divider and signature in order", () => {
    const plan = planTitleCard(full(), frame, null, measure);
    const phrase = plan.lines.filter((line) => line.role === "phrase");
    const signature = plan.lines.find((line) => line.role === "signature")!;
    expect(plan.rules).toHaveLength(1);
    expect(plan.rules[0]!.y).toBeGreaterThan(phrase[phrase.length - 1]!.y);
    expect(plan.rules[0]!.y).toBeLessThan(signature.y);
    // Margin to margin, whatever the text width or alignment.
    const margin = 0.07 * 1080;
    for (const align of ["left", "center", "right"] as const) {
      const rule = planTitleCard(full({ align, textWidth: 0.4 }), frame, null, measure).rules[0]!;
      expect(rule.x).toBeCloseTo(margin, 5);
      expect(rule.x + rule.width).toBeCloseTo(frame.width - margin, 5);
    }
    // The signature in its own face and size.
    const mono = planTitleCard(full({ signatureFace: "plex-mono", signatureSize: 0.4 }), frame, null, measure);
    const sig = mono.lines.find((line) => line.role === "signature")!;
    expect(sig.runs[0]!.font).toContain("IBM Plex Mono");
    expect(sig.height).toBeCloseTo(mono.lines.find((line) => line.role === "phrase")!.height * 0.4, 5);
    // No divider: no space for it.
    const plain = planTitleCard(card(), frame, null, measure);
    const off = planTitleCard(card({ divider: false }), frame, null, measure);
    expect(off.lines.map((line) => [line.text, line.y])).toEqual(plain.lines.map((line) => [line.text, line.y]));
    expect(off.rules).toEqual([]);
  });

  it("lays Editorial out like the reference and keeps it inside the margins", () => {
    for (const size of SIZES) {
      const margin = 0.07 * Math.min(size.width, size.height);
      const plan = planTitleCard(full({ layout: "editorial" }), size, 3, measure);
      const signature = plan.lines.find((line) => line.role === "signature")!;
      const phrase = plan.lines.filter((line) => line.role === "phrase");
      // Logo at the top, signature at the bottom, phrase between.
      expect(plan.logo!.y).toBeCloseTo(margin, 5);
      expect(signature.y + signature.height).toBeCloseTo(size.height - margin, 5);
      expect(phrase[0]!.y).toBeGreaterThan(plan.logo!.y + plan.logo!.height);
      expect(phrase[phrase.length - 1]!.y).toBeLessThan(signature.y);
      for (const box of boxes(plan)) {
        expect(box.y).toBeGreaterThanOrEqual(margin - 1);
        expect(box.y + box.height).toBeLessThanOrEqual(size.height - margin + 1);
      }
    }
  });

  it("shrinks all the text together, never cropping, when it does not fit", () => {
    const wide = SIZES[0]!;
    const long = "A long line of words that keeps going. ".repeat(8);
    const plan = planTitleCard(full({ layout: "editorial", phrase: long, textSize: 0.16 }), wide, 3, measure);
    expect(plan.shrunk).toBe(true);
    const margin = 0.07 * 1080;
    for (const box of boxes(plan)) {
      expect(box.y).toBeGreaterThanOrEqual(margin - 1);
      expect(box.y + box.height).toBeLessThanOrEqual(wide.height - margin + 1);
    }
  });

  it("tints the text with a palette colour lifted toward white", () => {
    expect(readTitleCard({}).textColor).toBe("#FFFFFF");
    const stops = ["#000000", "#A86A4A"];
    expect(titleTextColor(stops, "1", 1)).toBe("#A86A4A");
    expect(titleTextColor(stops, "1", 0)).toBe("#FFFFFF");
    expect(titleTextColor(stops, "1", 0.5)).toBe("#D4B5A5");
    // A missing colour falls back to white.
    expect(titleTextColor(stops, "7", 1)).toBe("#FFFFFF");
    expect(
      readTitleCard({ "palette.stops": stops, "title.tint": "1", "title.tintAmount": 100 }).textColor,
    ).toBe("#A86A4A");
  });

  it("draws in the text colour and judges contrast against it", () => {
    const plan = planTitleCard(full(), frame, null, measure);
    const fills: string[] = [];
    const { calls, context } = recordingContext();
    Object.defineProperty(context, "fillStyle", { set: (value: string) => fills.push(value) });
    drawTitleCard(context, plan, null, true, undefined, undefined, "#D4B5A5");
    expect(fills).toContain("#D4B5A5");
    // The divider is drawn too.
    expect(calls.some((call) => call[0] === "fillRect")).toBe(true);
    const grey = new Uint8Array([128, 128, 128, 255]);
    expect(textContrast(grey, "#D4B5A5")!).toBeLessThan(whiteTextContrast(grey)!);
  });

  it("asks for every face the card uses before drawing", () => {
    const specs = titleFontLoadSpecs(full({ signatureFace: "plex-mono", weight: "bold" }));
    expect(specs.some((spec) => spec.startsWith("700 ") && spec.includes("Newsreader"))).toBe(true);
    expect(specs.some((spec) => spec.startsWith("italic") && spec.includes("Newsreader"))).toBe(true);
    expect(specs.some((spec) => spec.includes("IBM Plex Mono"))).toBe(true);
  });
});
