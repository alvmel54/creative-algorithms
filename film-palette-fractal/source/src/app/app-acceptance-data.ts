import type {
  ToolcraftComponentAcceptance,
  ToolcraftControlSectionInventoryEntry,
  ToolcraftProductReadiness,
  ToolcraftTransferMode,
} from "./acceptance/types";
import { appSchema } from "./app-schema";

const persistenceSlices =
  appSchema.persistence.storage === "localStorage"
    ? appSchema.persistence.include
    : [];

const PRODUCT_SPEC = "e2e/product-glass.spec.ts" as const;
const FILM_SPEC = "e2e/product-film.spec.ts" as const;
const TITLE_SPEC = "e2e/product-title.spec.ts" as const;
const LIGHT_SPEC = "e2e/product-light.spec.ts" as const;
const MOTION_SPEC = "e2e/product-motion.spec.ts" as const;

/** Mel's answer that asked for the light-motion video (2026-12-07). */
const VIDEO_REQUEST = {
  messageRef: "5d4fd4c4-748c-4c4f-b841-e19c33219101.jsonl line 9885 (uuid 463909fe-a544-49e2-ab8b-0571c4b2048b), Mel's answers to the 2026-12-07 clarifying questions",
  messageText: "\"Extracción automática: ¿cuándo actúa?\"=\"Al cargar frames (Recommended)\", \"Jerarquía tipográfica: ¿cómo la quieres?\"=\"Presets tipo Looks (Recommended)\", \"Animación: ¿qué se mueve?\"=\"Luz / gradiente\", \"Animación: ¿para qué uso es el video?\"=\"Loop corto 6–10 s (Recommended)\"",
  quote: "Loop corto 6–10 s (Recommended)",
  source: "user-message",
} as const;

export const appTransferMode: ToolcraftTransferMode = {
  animationIntent: {
    loopDuration: {
      evidence:
        "Mel chose a short 6 to 10 second loop for posts and reels; 8 s is the middle of that range and opens the timeline. She can change it in the timeline.",
      seconds: 8,
      source: "user-request",
    },
    mode: "timeline-playback",
  },
  mode: "new-toolcraft-app",
  referenceInputs: [],
};

export const appProductReadiness: ToolcraftProductReadiness = {
  exportIntent: {
    image: { mode: "toolcraft-default" },
    svg: { mode: "not-requested" },
    video: { evidence: VIDEO_REQUEST, mode: "user-requested" },
  },
  interactionOwnership: [
    {
      alternative: {
        reason:
          "Canvas handles over the artwork would sit on top of the exported output and would be hidden wherever the palette is dark.",
        surface: "canvas",
      },
      capability: "direct-spatial-edit",
      evidence: {
        detail:
          "The inspected reference keeps the whole palette editor inside the controls panel and leaves the artwork free of chrome.",
        source: "reference",
      },
      id: "palette-stop-position-drag",
      reason:
        "One shared pad in the panel shows every stop relative to the others without covering the artwork.",
      surface: "panel",
      target: "palette.positions",
    },
    {
      alternative: {
        reason:
          "Handles on the artwork would sit over the exported light and the title, and would be lost wherever the light is bright.",
        surface: "canvas",
      },
      capability: "direct-spatial-edit",
      evidence: {
        detail:
          "Mel asked for light position and angle in one control, and the palette grid already sets the panel-pad pattern for spatial edits in this app.",
        source: "user-request",
      },
      id: "light-aim-drag",
      reason:
        "One pad in the artboard's proportion shows where the light passes and which way it faces, without covering the artwork.",
      surface: "panel",
      target: "light.aim",
    },
    {
      alternative: {
        reason:
          "Handles on the artwork would sit over the exported icon and would be lost wherever the icon is dark.",
        surface: "canvas",
      },
      capability: "direct-spatial-edit",
      evidence: {
        detail:
          "Mel asked to unify the icon sliders with the position map, as a pad like Composition with a knob on the icon's edge for its size.",
        source: "user-request",
      },
      id: "icon-pad-drag",
      reason:
        "One pad in the artboard's proportion shows the icon where the export puts it, so moving and sizing it read against the frame without covering the artwork.",
      surface: "panel",
      target: "icon.position",
    },
  ],
  mode: "product",
  productName: "Film Fractal Glass",
  productSummary:
    "Generates a square fractal-glass background whose palette comes from film frames: each colour keeps how much of the frame it covers and where it sits, seen through glass slats that refract, disperse, and catch light.",
  requestedBehavior:
    "Load film frames, extract up to ten weighted colour stops placed on one shared position grid, then shape the glass with amount, slat count, iridescence, sharpness, glare, and glare blend, add the series logo, an iconic phrase, and a signature in white over the glass, and export the artwork as a PNG.",
  viewInteraction: {
    mode: "non-spatial",
    reason:
      "The artwork is a flat square raster; there is no three-dimensional scene or model to orbit.",
  },
};

export const appAcceptance: readonly ToolcraftComponentAcceptance[] = [
  {
    automated: true,
    automatedTestName: "passes the rim of light through the chosen position",
    browser: {
      budget: "standard",
      file: LIGHT_SPEC,
      testName: "browser: the light pad moves and turns the light",
    },
    builtInFitCheck: {
      capabilities: ["custom-interaction"],
      checkedBuiltIns: ["vector", "slider"],
      closestBuiltIn: "vector",
      productObservable:
        "One pad in the artboard's proportion: dragging the dot moves where the edge of light passes, the knob at the arrow's tip turns it, the bar's end sets how far the light reaches, and each colour's dot on the bar sets how much of the gradient that colour takes.",
      whyInsufficient:
        "Vector edits a point but cannot show or turn a direction from that point, nor show the light's own colours along it; Mel asked for position, angle, reach and each colour's stretch in one place, which separate sliders cannot show relative to where the light is.",
    },
    componentType: "lightAim",
    customControlCoverage: "all-custom-control-behavior",
    evidence: "rendered-pixels",
    expectedObservable:
      "Dragging the dot moves the edge of light across the frame in x and y; dragging the knob turns the light; dragging the bar's end makes the light reach further; dragging a colour's dot along the bar gives that colour more of the light, and past another colour swaps them.",
    fixture: "Light style",
    id: "light.aim",
    interactionId: "light-aim-drag",
    kind: "control",
    target: "light.aim",
    userAction: "Drag the dot to the lower left, turn the knob a quarter turn, lengthen the bar, then drag the first colour's dot toward the rim.",
  },
  {
    automated: true,
    automatedTestName: "widens the hand-over between neighbouring colours with Color blend",
    browser: {
      budget: "standard",
      file: LIGHT_SPEC,
      testName: "browser: Color blend softens the colour hand-overs",
    },
    componentType: "slider",
    evidence: "rendered-pixels",
    expectedObservable:
      "Raising Color blend makes each colour fade into the next over a longer stretch; 0 shows each colour at its own place in the gradient.",
    fixture: "Light style with three colours",
    id: "light.blend",
    kind: "control",
    target: "light.blend",
    userAction: "Drag Color blend from 60 to 100, then to 0.",
  },
  {
    automated: true,
    automatedTestName: "renders the light gradient when Style is Light",
    browser: {
      budget: "standard",
      file: LIGHT_SPEC,
      testName: "browser: Style switches between the glass and the light backdrop",
    },
    componentType: "segmented",
    evidence: "rendered-pixels",
    expectedObservable:
      "Glass shows the fractal glass exactly as before; Light replaces it with a deep palette gradient lit by one curved rim of light, and the glass controls give way to the light controls.",
    fixture: "default palette",
    id: "style.mode",
    kind: "control",
    optionCoverage: ["glass", "light"],
    target: "style.mode",
    userAction: "Switch Style to Light and back to Glass.",
  },
  {
    automated: true,
    automatedTestName: "softens the fade past the rim as Edge falls",
    browser: {
      budget: "standard",
      file: LIGHT_SPEC,
      testName: "browser: Edge sharpens the outer side of the light",
    },
    componentType: "slider",
    evidence: "rendered-pixels",
    expectedObservable:
      "Raising Edge makes the light end more sharply on its outer side.",
    fixture: "Light style",
    id: "light.edge",
    kind: "control",
    target: "light.edge",
    userAction: "Drag Light edge from 85 to 20 and back.",
  },
  {
    automated: true,
    automatedTestName: "adds the thin line only when Line is up, toward a tinted white",
    browser: {
      budget: "standard",
      file: LIGHT_SPEC,
      testName: "browser: Line brightens the thin line on the edge",
    },
    componentType: "slider",
    evidence: "rendered-pixels",
    expectedObservable:
      "Raising Line brightens the thin line on the edge of light; 0 removes it.",
    fixture: "Light style",
    id: "light.line",
    kind: "control",
    target: "light.line",
    userAction: "Drag Light line from 70 to 0.",
  },
  {
    automated: true,
    automatedTestName: "runs 1 to 3 main colours through the light, 2 by default",
    browser: {
      budget: "standard",
      file: LIGHT_SPEC,
      testName: "browser: Light colors sets how many main colours the light carries",
    },
    componentType: "slider",
    evidence: "rendered-pixels",
    expectedObservable:
      "At 1 the light is its own colour from shadow to near white; at 3 and 4 the frame's next heaviest colours join the same smooth gradient, ordered dark to light.",
    fixture: "Light style with the Jinx palette",
    id: "light.colors",
    kind: "control",
    target: "light.colors",
    userAction: "Set Light colors to 1, then 4.",
  },
  {
    automated: true,
    automatedTestName: "draws a new light without touching the reach or the colours",
    browser: {
      budget: "standard",
      file: LIGHT_SPEC,
      testName: "browser: New light draws a new shape, angle, and position",
    },
    componentType: "actions",
    evidence: "product-output",
    expectedObservable:
      "Clicking New light changes the light's position and angle in one undo step; the palette stays the same.",
    fixture: "Light style",
    id: "light.variation",
    kind: "control",
    target: "light.variation",
    userAction: "Click New light, then undo.",
  },
  {
    automated: true,
    automatedTestName: "reads the newest ready logo upload",
    browser: {
      budget: "extended-io",
      file: TITLE_SPEC,
      testName: "browser: an uploaded logo is drawn over the glass and exported",
    },
    componentType: "fileDrop",
    evidence: "media-lifecycle",
    expectedObservable:
      "Loading a PNG or SVG logo draws it over the glass in the chosen layout and in the PNG export. Rotating or flipping its thumbnail turns or mirrors the drawn logo. Loading another replaces it; removing it or Reset leaves only the glass and the text.",
    fixture: "no logo",
    id: "title.logo",
    kind: "control",
    mediaLifecycleCoverage: ["upload", "remove", "reset", "rotate", "flip", "transform-output"],
    target: "title.logo",
    userAction:
      "Load a logo SVG, rotate and flip it, replace it with a PNG, then remove it and Reset.",
  },
  {
    automated: true,
    automatedTestName: "sizes the logo from the canvas short side",
    browser: {
      budget: "standard",
      file: TITLE_SPEC,
      testName: "browser: Logo size scales the logo",
    },
    componentType: "slider",
    evidence: "rendered-pixels",
    expectedObservable: "Raising Logo size makes the logo taller, keeping its proportions.",
    fixture: "one loaded logo",
    id: "title.logoSize",
    kind: "control",
    target: "title.logoSize",
    userAction: "Drag Logo size from 6% to 12%.",
  },
  {
    automated: true,
    automatedTestName: "flattens the logo to white only when asked",
    browser: {
      budget: "standard",
      file: TITLE_SPEC,
      testName: "browser: Logo color switches between white and the logo's own colours",
    },
    componentType: "segmented",
    evidence: "rendered-pixels",
    expectedObservable:
      "White draws the logo shape in white; Original draws it in its own colours.",
    fixture: "one loaded colour logo",
    id: "title.logoColor",
    kind: "control",
    optionCoverage: ["white", "original"],
    target: "title.logoColor",
    userAction: "Switch Logo color to Original and back.",
  },
  {
    automated: true,
    automatedTestName: "keeps typed line breaks and wraps long lines",
    browser: {
      budget: "standard",
      file: TITLE_SPEC,
      testName: "browser: the phrase is drawn in white over the glass and exported",
    },
    componentType: "code",
    evidence: "rendered-pixels",
    expectedObservable:
      "Typing a phrase draws it in white in the chosen layout while typing, wrapping long lines and keeping typed line breaks; clearing it removes the text.",
    fixture: "empty phrase",
    id: "title.phrase",
    kind: "control",
    target: "title.phrase",
    userAction: "Type a two-line phrase, then clear it.",
  },
  {
    automated: true,
    automatedTestName: "places the signature under the phrase",
    browser: {
      budget: "standard",
      file: TITLE_SPEC,
      testName: "browser: the signature line appears under the phrase",
    },
    componentType: "text",
    evidence: "rendered-pixels",
    expectedObservable:
      "Typing a signature draws a small line under the phrase; clearing it removes the line.",
    fixture: "phrase with no signature",
    id: "title.signature",
    kind: "control",
    target: "title.signature",
    userAction: "Type a signature, then clear it.",
  },
  {
    automated: true,
    automatedTestName: "sets the phrase in the selected typeface",
    browser: {
      budget: "standard",
      file: TITLE_SPEC,
      testName: "browser: Typeface sets the phrase in each bundled face",
    },
    builtInFitCheck: {
      capabilities: ["custom-visualization"],
      checkedBuiltIns: ["select", "fontPicker"],
      closestBuiltIn: "select",
      productObservable:
        "The Typeface dropdown shows each face's name set in that face, and choosing one sets the phrase in it.",
      whyInsufficient:
        "Select options are plain labels and cannot be set in their own font. FontPicker previews faces but loads its Google Fonts catalog from the network, and this app stays offline; its fourteen faces are bundled.",
    },
    componentType: "typefacePicker",
    customControlCoverage: "all-custom-control-behavior",
    evidence: "rendered-pixels",
    expectedObservable:
      "The dropdown lists every face in its own font; each choice sets the phrase in that face, in the preview and in the PNG, without any network request.",
    fixture: "one phrase",
    id: "title.typeface",
    kind: "control",
    optionCoverage: [
      "serif",
      "sans",
      "cinzel",
      "marcellus",
      "bebas-neue",
      "oswald",
      "playfair-display",
      "cormorant",
      "italiana",
      "syne",
      "unbounded",
      "space-grotesk",
      "josefin-sans",
      "montserrat",
      "plex-mono",
    ],
    target: "title.typeface",
    userAction: "Pick each typeface in turn.",
  },
  {
    automated: true,
    automatedTestName: "sets the phrase smaller when it does not fit",
    browser: {
      budget: "standard",
      file: TITLE_SPEC,
      testName: "browser: Text size scales the phrase",
    },
    componentType: "slider",
    evidence: "rendered-pixels",
    expectedObservable:
      "Raising Text size makes the phrase larger until it would not fit, after which it holds and the legibility note says it was set smaller.",
    fixture: "one phrase",
    id: "title.textSize",
    kind: "control",
    target: "title.textSize",
    userAction: "Drag Text size from 8% to 16%.",
  },
  {
    automated: true,
    automatedTestName: "widens the text block with Text width",
    browser: {
      budget: "standard",
      file: TITLE_SPEC,
      testName: "browser: Text width rewraps the phrase",
    },
    componentType: "slider",
    evidence: "rendered-pixels",
    expectedObservable:
      "Raising Text width lets the phrase run in fewer, longer lines, never past the right margin.",
    fixture: "one long phrase",
    id: "title.textWidth",
    kind: "control",
    target: "title.textWidth",
    userAction: "Drag Text width from 50% to 80%.",
  },
  {
    automated: true,
    automatedTestName: "keeps every layout inside the margins at every canvas size",
    browser: {
      budget: "standard",
      file: TITLE_SPEC,
      testName: "browser: Layout moves logo and phrase",
    },
    componentType: "select",
    evidence: "rendered-pixels",
    expectedObservable:
      "Each layout moves the logo and the text block to its place, 7% of the short side from the edges; Editorial puts the logo at the top, the phrase in the middle, and the divider and signature at the bottom.",
    fixture: "one logo and one phrase",
    id: "title.layout",
    kind: "control",
    optionCoverage: ["bottom-left", "corners", "top-left", "center", "editorial"],
    target: "title.layout",
    userAction: "Pick each layout in turn.",
  },
  {
    automated: true,
    automatedTestName: "uses the chosen weight, or the nearest the face has, and says so",
    browser: {
      budget: "standard",
      file: TITLE_SPEC,
      testName: "browser: Weight sets the phrase lighter or bolder",
    },
    optionCoverage: ["light", "regular", "medium", "bold"],
    componentType: "select",
    evidence: "rendered-pixels",
    expectedObservable:
      "Each weight sets the phrase lighter or bolder; a face without that weight uses its nearest and the Legibility note says so.",
    fixture: "one phrase in Manrope",
    id: "title.weight",
    kind: "control",
    target: "title.weight",
    userAction: "Pick Light, Regular, Medium and Bold in turn.",
  },
  {
    automated: true,
    automatedTestName: "sets words between asterisks in the highlight face, without the asterisks",
    browser: {
      budget: "standard",
      file: TITLE_SPEC,
      testName: "browser: Highlight sets the starred words in another face",
    },
    builtInFitCheck: {
      capabilities: ["custom-visualization"],
      checkedBuiltIns: ["select", "fontPicker"],
      closestBuiltIn: "select",
      productObservable:
        "The Highlight dropdown shows each face in itself, italics first, and choosing one sets the starred words in it.",
      whyInsufficient:
        "Select options are plain labels and cannot be set in their own font. FontPicker previews faces but loads its Google Fonts catalog from the network, and this app stays offline; its faces are bundled.",
    },
    customControlCoverage: "all-custom-control-behavior",
    optionCoverage: ["serif-italic", "cormorant-italic", "playfair-display-italic", "josefin-sans-italic", "montserrat-italic", "serif", "sans", "cinzel", "marcellus", "bebas-neue", "oswald", "playfair-display", "cormorant", "italiana", "syne", "unbounded", "space-grotesk", "josefin-sans", "montserrat", "plex-mono"],
    componentType: "typefacePicker",
    evidence: "rendered-pixels",
    expectedObservable:
      "Words written between asterisks are drawn in the chosen face, italic or upright, without the asterisks.",
    fixture: "a phrase with *forty minutes* starred",
    id: "title.emphasisFace",
    kind: "control",
    target: "title.emphasisFace",
    userAction: "Pick each Highlight face in turn.",
  },
  {
    automated: true,
    automatedTestName: "aligns every line left, centre or right",
    browser: {
      budget: "standard",
      file: TITLE_SPEC,
      testName: "browser: Alignment moves the lines left, centre and right",
    },
    optionCoverage: ["auto", "left", "center", "right"],
    componentType: "segmented",
    evidence: "rendered-pixels",
    expectedObservable:
      "Left, Center and Right line up every line and the logo on that side; Auto centres in the Center layout and is left otherwise.",
    fixture: "phrase, body and signature",
    id: "title.align",
    kind: "control",
    target: "title.align",
    userAction: "Pick Auto, Left, Center and Right in turn.",
  },
  {
    automated: true,
    automatedTestName: "opens the phrase lines with Line spacing",
    browser: {
      budget: "standard",
      file: TITLE_SPEC,
      testName: "browser: Line spacing opens and closes the phrase lines",
    },
    componentType: "slider",
    evidence: "rendered-pixels",
    expectedObservable:
      "Raising Line spacing opens the space between the phrase lines; lowering it tightens them.",
    fixture: "a three-line phrase",
    id: "title.lineSpacing",
    kind: "control",
    target: "title.lineSpacing",
    userAction: "Drag Line spacing from 100% to 160%, then to 80%.",
  },
  {
    automated: true,
    automatedTestName: "opens and tightens the phrase with Letter spacing",
    browser: {
      budget: "standard",
      file: TITLE_SPEC,
      testName: "browser: Letter spacing opens the phrase letters",
    },
    componentType: "slider",
    evidence: "rendered-pixels",
    expectedObservable:
      "Raising Letter spacing opens the space between the phrase letters and the lines rewrap; below 0 it tightens them; 0 is the face's own.",
    fixture: "one phrase",
    id: "title.tracking",
    kind: "control",
    target: "title.tracking",
    userAction: "Drag Letter spacing from 0 to 15%, then to -5%.",
  },
  {
    automated: true,
    automatedTestName: "stacks phrase, divider and signature in order",
    browser: {
      budget: "standard",
      file: TITLE_SPEC,
      testName: "browser: Divider draws a line above the signature",
    },
    componentType: "switch",
    evidence: "rendered-pixels",
    expectedObservable:
      "Turning Divider on draws a thin line above the signature, from margin to margin; off removes it.",
    fixture: "phrase, body and signature",
    id: "title.divider",
    kind: "control",
    target: "title.divider",
    userAction: "Turn Divider on, then off.",
  },
  {
    automated: true,
    automatedTestName: "stacks phrase, divider and signature in order",
    browser: {
      budget: "standard",
      file: TITLE_SPEC,
      testName: "browser: Signature typeface sets the signature",
    },
    builtInFitCheck: {
      capabilities: ["custom-visualization"],
      checkedBuiltIns: ["select", "fontPicker"],
      closestBuiltIn: "select",
      productObservable:
        "The Signature typeface dropdown shows each face in itself, and choosing one sets the signature in it.",
      whyInsufficient:
        "Select options are plain labels and cannot be set in their own font. FontPicker previews faces but loads its Google Fonts catalog from the network, and this app stays offline; its faces are bundled.",
    },
    customControlCoverage: "all-custom-control-behavior",
    optionCoverage: ["serif", "sans", "cinzel", "marcellus", "bebas-neue", "oswald", "playfair-display", "cormorant", "italiana", "syne", "unbounded", "space-grotesk", "josefin-sans", "montserrat", "plex-mono"],
    componentType: "typefacePicker",
    evidence: "rendered-pixels",
    expectedObservable:
      "Each face sets the signature in it, whatever the phrase face.",
    fixture: "phrase and signature",
    id: "title.signatureFace",
    kind: "control",
    target: "title.signatureFace",
    userAction: "Pick each signature face in turn.",
  },
  {
    automated: true,
    automatedTestName: "stacks phrase, divider and signature in order",
    browser: {
      budget: "standard",
      file: TITLE_SPEC,
      testName: "browser: Signature size scales the signature",
    },
    componentType: "slider",
    evidence: "rendered-pixels",
    expectedObservable:
      "Raising Signature size sets the signature larger in proportion to the phrase.",
    fixture: "phrase and signature",
    id: "title.signatureSize",
    kind: "control",
    target: "title.signatureSize",
    userAction: "Drag Signature size from 55% to 100%.",
  },
  {
    automated: true,
    automatedTestName: "tints the text with a palette colour lifted toward white",
    browser: {
      budget: "standard",
      file: TITLE_SPEC,
      testName: "browser: Text color tints the text with a palette colour",
    },
    builtInFitCheck: {
      capabilities: ["custom-visualization", "custom-value-model"],
      checkedBuiltIns: ["select", "color"],
      closestBuiltIn: "select",
      productObservable:
        "A row of swatches, White and each palette colour, and picking one tints the text with it.",
      whyInsufficient:
        "Select options are fixed in the schema and cannot list the palette, which changes with every extraction, nor show the colours; Color picks any colour, while Mel asked for the palette's own colours.",
    },
    customControlCoverage: "all-custom-control-behavior",
    componentType: "textTint",
    evidence: "rendered-pixels",
    expectedObservable:
      "Picking a palette swatch tints all the text with that colour lifted toward white; White returns plain white text.",
    fixture: "Jinx palette and one phrase",
    id: "title.tint",
    kind: "control",
    target: "title.tint",
    userAction: "Pick the second palette swatch, then White.",
  },
  {
    automated: true,
    automatedTestName: "tints the text with a palette colour lifted toward white",
    browser: {
      budget: "standard",
      file: TITLE_SPEC,
      testName: "browser: Tint strength moves the text from white to the palette colour",
    },
    componentType: "slider",
    evidence: "rendered-pixels",
    expectedObservable:
      "With a palette colour chosen, raising Tint strength moves the text from nearly white to the colour itself.",
    fixture: "Jinx palette, second swatch chosen",
    id: "title.tintAmount",
    kind: "control",
    target: "title.tintAmount",
    userAction: "Drag Tint strength from 40% to 100%.",
  },
  {
    automated: true,
    automatedTestName: "lights the title from the glass behind it",
    browser: {
      budget: "standard",
      file: TITLE_SPEC,
      testName: "browser: Glass light tints the title edges and halo with the glass colour",
    },
    componentType: "slider",
    evidence: "rendered-pixels",
    expectedObservable:
      "At 0 the title is plain white. Raising Glass light runs each line from near white at the top to the glass colour behind it at the bottom, and leaves every pixel outside the letters untouched.",
    fixture: "one phrase over a coloured area",
    id: "title.glassLight",
    kind: "control",
    target: "title.glassLight",
    userAction: "Drag Glass light from 0 to 100.",
  },
  {
    automated: true,
    automatedTestName: "leaves the logo plain when Light logo is off",
    browser: {
      budget: "standard",
      file: TITLE_SPEC,
      testName: "browser: Glass light switches the glass light on the logo",
    },
    componentType: "switch",
    evidence: "rendered-pixels",
    expectedObservable:
      "With Glass light on, the logo takes the same glass coloring as the text; off, it stays plain white or in its own colors while the text stays lit.",
    fixture: "one logo and one phrase, Glass light 50%",
    id: "title.lightLogo",
    kind: "control",
    target: "title.lightLogo",
    userAction: "Toggle the logo's Glass light off and on.",
  },
  {
    automated: true,
    automatedTestName: "measures white-text contrast on the brighter end of the backdrop",
    browser: {
      budget: "standard",
      file: TITLE_SPEC,
      testName: "browser: the legibility note reads the contrast behind the text",
    },
    builtInFitCheck: {
      capabilities: ["custom-visualization"],
      checkedBuiltIns: ["text", "actions"],
      closestBuiltIn: "text",
      productObservable:
        "The note shows the contrast of the white text against the glass behind it and warns when it is hard to read.",
      whyInsufficient:
        "The reading is measured from rendered pixels on every redraw; a built-in text field would make it an editable value and an undo step.",
    },
    componentType: "titleLegibility",
    customControlCoverage: "all-custom-control-behavior",
    evidence: "product-output",
    expectedObservable:
      "With a phrase over a dark area the note reads above 4.5:1 and readable; over a bright area it reads below and warns.",
    fixture: "one phrase",
    id: "title.legibility",
    kind: "control",
    target: "title.legibility",
    userAction: "Type a phrase, then move a bright stop behind it.",
  },
  {
    automated: true,
    automatedTestName: "reads ready frames in thumbnail order",
    browser: {
      budget: "extended-io",
      file: FILM_SPEC,
      testName: "browser: loaded frames feed Extract and never reach the canvas",
    },
    componentType: "fileDrop",
    evidence: "media-lifecycle",
    expectedObservable:
      "Loading frames fills the thumbnail grid while the artwork stays the glass field, and new frames are extracted at once with Colors to extract, Area weight and Min weight chosen from them (one undo step); reopening the app does not extract again. Removing a frame or Reset empties the list. Dragging a thumbnail first makes it the frame Single frame reads, and flipping a frame mirrors its colours' grid positions on the next Extract.",
    fixture: "empty frame list",
    id: "film.frames",
    kind: "control",
    mediaLifecycleCoverage: [
      "upload",
      "remove",
      "reset",
      "rotate",
      "flip",
      "transform-output",
      "reorder",
      "order-output",
    ],
    target: "film.frames",
    userAction:
      "Load arcane-01.png and knightmare-01.png, reorder them, flip the first, Extract, then remove one and Reset.",
  },
  {
    automated: true,
    automatedTestName: "picks distinct hues for a polychrome frame",
    browser: {
      budget: "standard",
      file: FILM_SPEC,
      testName: "browser: Stops sets how many colours Extract writes",
    },
    componentType: "slider",
    evidence: "product-output",
    expectedObservable:
      "Extract writes exactly as many stop swatches as the slider shows, from 2 to 10.",
    fixture: "one loaded frame",
    id: "film.stops",
    kind: "control",
    target: "film.stops",
    userAction: "Set Stops to 10 and Extract.",
  },
  {
    automated: true,
    automatedTestName: "weights stops by area share to the chosen exponent with a floor",
    browser: {
      budget: "standard",
      file: FILM_SPEC,
      testName: "browser: Area weight changes how far the dominant colour spreads",
    },
    componentType: "slider",
    evidence: "rendered-pixels",
    expectedObservable:
      "At 1.0 the largest colour of the frame claims visibly more of the artwork than at 0.3 after Extract.",
    fixture: "one loaded frame",
    id: "film.areaWeight",
    kind: "control",
    target: "film.areaWeight",
    userAction: "Extract at Area weight 0.3, then at 1.0.",
  },
  {
    automated: true,
    automatedTestName: "weights stops by area share to the chosen exponent with a floor",
    browser: {
      budget: "standard",
      file: FILM_SPEC,
      testName: "browser: Min weight keeps a small accent visible",
    },
    componentType: "slider",
    evidence: "rendered-pixels",
    expectedObservable:
      "Raising Min weight grows the smallest stop's region, so the magenta accent stays visible in the artwork.",
    fixture: "Arcane frame loaded",
    id: "film.minWeight",
    kind: "control",
    target: "film.minWeight",
    userAction: "Extract at Min weight 0, then at 0.3.",
  },
  {
    automated: true,
    automatedTestName: "lays the ribs out with the selected shape",
    browser: {
      budget: "standard",
      file: PRODUCT_SPEC,
      testName: "browser: each rib shape lays the glass out differently",
    },
    componentType: "select",
    evidence: "rendered-pixels",
    expectedObservable:
      "Vertical gives straight upright ribs, Diagonal tilts them, Radial fans Slats rays across the frame from the top-right corner, Concentric rings them around that corner as wide as Vertical's ribs, and Wavy flows them.",
    fixture: "default glass settings",
    id: "glass.shape",
    kind: "control",
    optionCoverage: ["vertical", "diagonal", "radial", "concentric", "wavy"],
    target: "glass.shape",
    userAction: "Choose each option in the Shape select.",
  },
  {
    automated: true,
    automatedTestName: "tilts the diagonal ribs by the chosen angle",
    browser: {
      budget: "standard",
      file: PRODUCT_SPEC,
      testName: "browser: the rib angle tilts the diagonal layout while dragging",
    },
    componentType: "slider",
    evidence: "rendered-pixels",
    expectedObservable:
      "With Diagonal selected the ribs rotate as the slider moves, and the slider is absent for every other shape.",
    fixture: "diagonal rib shape",
    id: "glass.shapeAngle",
    kind: "control",
    target: "glass.shapeAngle",
    userAction: "Select Diagonal, then drag the Angle slider from 35 to 90.",
  },
  {
    automated: true,
    automatedTestName: "swings the wavy ribs by the chosen flow",
    browser: {
      budget: "standard",
      file: PRODUCT_SPEC,
      testName: "browser: the rib flow swings the wavy layout while dragging",
    },
    componentType: "slider",
    evidence: "rendered-pixels",
    expectedObservable:
      "With Wavy selected the ribs swing further as the slider rises, and the slider is absent for every other shape.",
    fixture: "wavy rib shape",
    id: "glass.shapeFlow",
    kind: "control",
    target: "glass.shapeFlow",
    userAction: "Select Wavy, then drag the Flow slider from 40% to 100%.",
  },
  {
    automated: true,
    automatedTestName: "shuffles which colour sits where and keeps the colour set",
    browser: {
      budget: "standard",
      file: PRODUCT_SPEC,
      testName: "browser: Randomize reshuffles colours and their area on every click",
    },
    componentType: "actions",
    evidence: "rendered-pixels",
    expectedObservable:
      "Each click moves the colours to different places on the grid while each keeps its handle size, so the artwork rearranges without any colour growing or shrinking.",
    fixture: "extracted Arcane palette",
    id: "palette.randomize",
    kind: "control",
    target: "palette.randomize",
    userAction: "Click Randomize three times.",
  },
  {
    automated: true,
    automatedTestName: "keeps one shared position per palette stop",
    browser: {
      budget: "standard",
      file: PRODUCT_SPEC,
      testName: "browser: dragging a stop on the shared grid moves its colour region",
    },
    builtInFitCheck: {
      capabilities: ["custom-interaction", "custom-value-model", "custom-visualization"],
      checkedBuiltIns: [
        "vector",
        "anchorGrid",
        "collectionActions",
        "sourceCollection",
      ],
      closestBuiltIn: "vector",
      productObservable:
        "Dragging one stop on the shared pad moves that colour region in the artwork while the other stops stay where they are.",
      whyInsufficient:
        "Vector renders one pad per control, so four stops would mean four separate pads and the stops could not be positioned relative to each other. AnchorGrid stores a nine-position string, not continuous coordinates, and the collection controls own item cardinality rather than a shared spatial layout.",
    },
    componentType: "paletteStopGrid",
    customControlCoverage: "all-custom-control-behavior",
    evidence: "product-output",
    expectedObservable:
      "Dragging the light blue stop toward the top right moves the light blue region of the artwork with it.",
    fixture: "default palette with four stops",
    id: "palette.positions",
    interactionId: "palette-stop-position-drag",
    kind: "control",
    target: "palette.positions",
    userAction: "Drag one handle across the shared palette grid.",
  },
  {
    automated: true,
    automatedTestName: "grows and shrinks the palette stop collection",
    browser: {
      budget: "standard",
      file: PRODUCT_SPEC,
      testName: "browser: adding, editing, and removing a stop changes the artwork",
    },
    builtInFitCheck: {
      capabilities: ["custom-value-model"],
      checkedBuiltIns: ["collectionActions"],
      closestBuiltIn: "collectionActions",
      productObservable:
        "Selecting a dot on the pad shows its colour under it to edit; minus removes that colour, with its place and weight, and plus adds a white one in the centre of the pad.",
      whyInsufficient:
        "CollectionActions minus always removes the last item, and a plain colour list has no selection, so Mel could not choose which colour to remove; it also leaves the matching palette.positions entry behind.",
    },
    componentType: "paletteStopList",
    customControlCoverage: "all-custom-control-behavior",
    evidence: "product-output",
    expectedObservable:
      "Removing the selected color drops it from the artwork, editing it in the picker recolors its region, typing a share in the % field resizes its region to that share while the other colors keep their size, and adding one puts a white color in the centre of the pad; the palette holds 2 to 10 colors, and the largest color is selected until another is picked.",
    fixture: "default palette with four stops",
    id: "palette.stops",
    kind: "control",
    target: "palette.stops",
    userAction:
      "Select a dot on the pad and remove it, select another, edit its color and type 30 in its % field, then add a color.",
  },
  {
    automated: true,
    automatedTestName: "scales resolved stop colours by brightness",
    browser: {
      budget: "standard",
      file: PRODUCT_SPEC,
      testName: "browser: brightness lifts the whole artwork while dragging",
    },
    componentType: "slider",
    evidence: "rendered-pixels",
    expectedObservable:
      "The artwork brightens during the drag, before pointer release.",
    fixture: "default palette",
    id: "palette.brightness",
    kind: "control",
    target: "palette.brightness",
    userAction: "Drag the Brightness slider toward its maximum.",
  },
  {
    automated: true,
    automatedTestName: "scales resolved stop colours by saturation",
    browser: {
      budget: "standard",
      file: PRODUCT_SPEC,
      testName: "browser: saturation drains colour from the artwork while dragging",
    },
    componentType: "slider",
    evidence: "rendered-pixels",
    expectedObservable:
      "The artwork moves toward grey during the drag, before pointer release.",
    fixture: "default palette",
    id: "palette.saturation",
    kind: "control",
    target: "palette.saturation",
    userAction: "Drag the Saturation slider toward zero.",
  },
  {
    automated: true,
    automatedTestName: "sets the whole typography in one step and touches nothing else",
    browser: {
      budget: "standard",
      file: LIGHT_SPEC,
      testName: "browser: each Type look restyles the title in one step",
    },
    builtInFitCheck: {
      capabilities: ["custom-visualization"],
      checkedBuiltIns: ["select", "actions"],
      closestBuiltIn: "select",
      productObservable:
        "The Type looks dropdown shows the look the title matches, or Custom after a hand edit, and picking a look restyles the title in one undo step.",
      whyInsufficient:
        "A Select stores its own value, so it would keep showing a look after its typography was edited by hand, and choosing an option cannot write the look's twelve typography values in one apply. Actions apply in one step but are a row of buttons, not a dropdown.",
    },
    componentType: "typeLookPicker",
    customControlCoverage: "all-custom-control-behavior",
    evidence: "product-output",
    expectedObservable:
      "Each Type look in the dropdown sets face, weight, spacing, sizes, divider and layout to its reference's hierarchy in one undo step; the phrase, signature, logo, tint and surface stay as they were, and nothing leaves the safe area in any format. The dropdown shows the look the title matches, or Custom after a hand edit.",
    fixture: "a two-line phrase with a signature",
    id: "title.look",
    kind: "control",
    target: "title.look",
    userAction: "Pick Editorial, Display, Gradient, Vitrium and Classic in the Type looks dropdown in turn, then undo once; change Text size and read Custom.",
  },
  {
    automated: true,
    automatedTestName: "draws a fine bright line on the rib edge at Rib edge 100%, a mix in between",
    browser: {
      budget: "standard",
      file: LIGHT_SPEC,
      testName: "browser: Rib edge 100% draws bright lines on the rib edges",
    },
    componentType: "slider",
    evidence: "rendered-pixels",
    expectedObservable:
      "100% draws a fine bright line on every rib edge, tinted by the colour behind; 0% shades the edges as before; in between mixes the two.",
    fixture: "default glass",
    id: "glass.ribEdge",
    kind: "control",
    target: "glass.ribEdge",
    userAction: "Drag Rib edge from 0% to 100%, then to 50%.",
  },
  {
    automated: true,
    automatedTestName: "darkens or clears the joint between ribs with Seam darkness",
    browser: {
      budget: "standard",
      file: LIGHT_SPEC,
      testName: "browser: Seam darkness deepens and clears the rib joints",
    },
    componentType: "slider",
    evidence: "rendered-pixels",
    expectedObservable:
      "Raising Seam darkness deepens the dark line where two ribs meet; 0 removes it and 100% is the original shade.",
    fixture: "default glass",
    id: "glass.seam",
    kind: "control",
    target: "glass.seam",
    userAction: "Drag Seam darkness from 100% to 200%, then to 0.",
  },
  {
    automated: true,
    automatedTestName: "softens the scene behind the glass with Softness",
    browser: {
      budget: "standard",
      file: LIGHT_SPEC,
      testName: "browser: Backdrop blur blurs the scene behind the glass",
    },
    componentType: "slider",
    evidence: "rendered-pixels",
    expectedObservable:
      "Raising Backdrop blur blurs the colors behind the glass before the ribs refract them; 0 is sharp, as before.",
    fixture: "default glass",
    id: "glass.softness",
    kind: "control",
    target: "glass.softness",
    userAction: "Drag Backdrop blur from 0 to 70%.",
  },
  {
    automated: true,
    automatedTestName: "sinks the darks and gathers a light core with Depth",
    browser: {
      budget: "standard",
      file: LIGHT_SPEC,
      testName: "browser: Depth deepens the shadows and brightens the core",
    },
    componentType: "slider",
    evidence: "rendered-pixels",
    expectedObservable:
      "Raising Depth darkens the shadows toward black and gathers the brightest light into a near-white core, keeping each colour's hue.",
    fixture: "Jinx palette, Light style",
    id: "surface.depth",
    kind: "control",
    target: "surface.depth",
    userAction: "Drag Depth from 0 to 75%.",
  },
  {
    automated: true,
    automatedTestName: "drives both styles' grain from the one Grain control",
    browser: {
      budget: "standard",
      file: LIGHT_SPEC,
      testName: "browser: Grain adds grain in both styles",
    },
    componentType: "slider",
    evidence: "rendered-pixels",
    expectedObservable:
      "Raising Grain adds fine film grain over the Field style and grain on the light in the Light style, the same size in the preview and in the PNG.",
    fixture: "default artwork in Field, then in Light",
    id: "surface.grain",
    kind: "control",
    target: "surface.grain",
    userAction: "Drag Grain from 0 to 40% in Field, then switch Style to Light.",
  },
  {
    automated: true,
    automatedTestName: "reads the newest ready icon upload",
    browser: {
      budget: "extended-io",
      file: LIGHT_SPEC,
      testName: "browser: an uploaded icon appears behind the glass and in the export",
    },
    mediaLifecycleCoverage: ["upload", "remove", "reset", "rotate", "flip", "transform-output"],
    componentType: "fileDrop",
    evidence: "media-lifecycle",
    expectedObservable:
      "Loading an icon puts its silhouette behind the glass, broken across the ribs, in the preview and the PNG export. Rotating or flipping its thumbnail turns or mirrors the silhouette. Loading another replaces it; removing it or Reset leaves the surface as before.",
    fixture: "no icon",
    id: "icon.image",
    kind: "control",
    target: "icon.image",
    userAction: "Load the Arcane icon, rotate and flip it, replace it, then remove it and Reset.",
  },
  {
    automated: true,
    automatedTestName: "blocks the light in Shadow mode and glows in Light mode",
    browser: {
      budget: "standard",
      file: LIGHT_SPEC,
      testName: "browser: Mode switches the icon between shadow and light",
    },
    optionCoverage: ["shadow", "light"],
    componentType: "segmented",
    evidence: "rendered-pixels",
    expectedObservable:
      "Shadow darkens the light where the icon is, like the Vitrium reference; Light makes the icon glow in the palette's most vivid colour.",
    fixture: "Arcane icon, Light style with glass",
    id: "icon.mode",
    kind: "control",
    target: "icon.mode",
    userAction: "Switch Mode to Light, then back to Shadow.",
  },
  {
    automated: true,
    automatedTestName: "sets opacity and edge softness from the panel",
    browser: {
      budget: "standard",
      file: LIGHT_SPEC,
      testName: "browser: Opacity takes the icon from subtle to clear",
    },
    componentType: "slider",
    evidence: "rendered-pixels",
    expectedObservable:
      "Raising Opacity makes the icon read more clearly through the ribs; 0 hides it.",
    fixture: "Arcane icon",
    id: "icon.presence",
    kind: "control",
    target: "icon.presence",
    userAction: "Drag Opacity from 70% to 100%, then to 20%.",
  },
  {
    automated: true,
    automatedTestName: "sets opacity and edge softness from the panel",
    browser: {
      budget: "standard",
      file: LIGHT_SPEC,
      testName: "browser: Edge softness blurs the icon's edge",
    },
    componentType: "slider",
    evidence: "rendered-pixels",
    expectedObservable:
      "Raising Edge softness turns the icon's crisp edge into a diffuse shadow.",
    fixture: "Arcane icon",
    id: "icon.softness",
    kind: "control",
    target: "icon.softness",
    userAction: "Drag Edge softness from 30% to 90%.",
  },
  {
    automated: true,
    automatedTestName: "moves and sizes the icon from the pad",
    browser: {
      budget: "standard",
      file: LIGHT_SPEC,
      testName: "browser: the icon pad moves and sizes the icon",
    },
    builtInFitCheck: {
      capabilities: ["custom-interaction"],
      checkedBuiltIns: ["vector", "slider"],
      closestBuiltIn: "vector",
      productObservable:
        "One pad in the artboard's proportion shows the icon as a circle as tall as the icon: dragging the circle moves the icon, dragging the knob on its edge resizes it, and a double-click re-centres it.",
      whyInsufficient:
        "Vector moves a dot but cannot show the icon's size against the frame, nor resize it from its edge; Mel asked for position and size in one place, as a circle.",
    },
    componentType: "iconPad",
    customControlCoverage: "all-custom-control-behavior",
    evidence: "rendered-pixels",
    expectedObservable:
      "Dragging the circle on the pad moves the icon behind the glass in x and y; dragging the knob on its edge outward makes the icon larger (Icon size, 10 to 300%), keeping its proportions; a double-click brings it back to the centre. The PNG shows it where the circle is.",
    fixture: "Arcane icon",
    id: "icon.position",
    interactionId: "icon-pad-drag",
    kind: "control",
    target: "icon.position",
    userAction: "Drag the circle to the upper right, drag the knob outward, then double-click the pad.",
  },
  {
    automated: true,
    automatedTestName: "selects the flat field when glass is off",
    browser: {
      budget: "standard",
      file: PRODUCT_SPEC,
      testName: "browser: turning Glass off shows the flat palette field",
    },
    componentType: "switch",
    evidence: "product-output",
    expectedObservable:
      "With Glass off the artwork is the smooth colour field (or, in the Light style, the plain light) and the glass parameters are absent; with Glass on the slats and their parameters return, refracting the field or the light.",
    fixture: "default glass settings",
    id: "glass.enabled",
    kind: "control",
    target: "glass.enabled",
    userAction: "Toggle the Fractal glass switch off and on again.",
  },
  {
    automated: true,
    automatedTestName: "increases refraction and rib bend with glass amount",
    browser: {
      budget: "standard",
      file: PRODUCT_SPEC,
      testName: "browser: glass amount visibly bends the slats while dragging",
    },
    componentType: "slider",
    evidence: "rendered-pixels",
    expectedObservable:
      "Raising Amount bends the slats away from vertical and squeezes more of the palette into each slat, visibly during the drag.",
    fixture: "default glass settings",
    id: "glass.amount",
    kind: "control",
    target: "glass.amount",
    userAction: "Drag the Amount slider from 60% to 100%.",
  },
  {
    automated: true,
    automatedTestName: "divides the artwork into the requested slat count",
    browser: {
      budget: "standard",
      file: PRODUCT_SPEC,
      testName: "browser: the slat count changes the rib density while dragging",
    },
    componentType: "slider",
    evidence: "rendered-pixels",
    expectedObservable:
      "Lowering Slats produces fewer, wider ribs and raising it produces more, narrower ribs.",
    fixture: "default glass settings",
    id: "glass.slats",
    kind: "control",
    target: "glass.slats",
    userAction: "Drag the Slats slider from 53 to 12.",
  },
  {
    automated: true,
    automatedTestName: "separates channels when iridescence rises",
    browser: {
      budget: "standard",
      file: PRODUCT_SPEC,
      testName: "browser: iridescence adds visible colour separation at rib edges",
    },
    componentType: "slider",
    evidence: "rendered-pixels",
    expectedObservable:
      "At high Iridescence the rib edges carry spectral fringes that are absent at zero.",
    fixture: "default glass settings",
    id: "glass.iridescence",
    kind: "control",
    target: "glass.iridescence",
    userAction: "Drag the Iridescence slider from 0% to 100%.",
  },
  {
    automated: true,
    automatedTestName: "steepens the lens profile with sharpness",
    browser: {
      budget: "standard",
      file: PRODUCT_SPEC,
      testName: "browser: sharpness changes the crispness of the rib edges",
    },
    componentType: "slider",
    evidence: "rendered-pixels",
    expectedObservable:
      "Low Sharpness gives soft bulging ribs and high Sharpness gives crisp prismatic edges.",
    fixture: "default glass settings",
    id: "glass.sharpness",
    kind: "control",
    target: "glass.sharpness",
    userAction: "Drag the Sharpness slider from 100% to 0%.",
  },
  {
    automated: true,
    automatedTestName: "scales the specular highlight with glare",
    browser: {
      budget: "standard",
      file: PRODUCT_SPEC,
      testName: "browser: glare strengthens the highlight while dragging",
    },
    componentType: "slider",
    evidence: "rendered-pixels",
    expectedObservable:
      "Raising Glare brightens the highlight band across the upper ribs.",
    fixture: "default glass settings",
    id: "glass.glare",
    kind: "control",
    target: "glass.glare",
    userAction: "Drag the Glare slider from 63% to 100%.",
  },
  {
    automated: true,
    automatedTestName: "composites the glare with the selected blend mode",
    browser: {
      budget: "standard",
      file: PRODUCT_SPEC,
      testName: "browser: each glare blend mode composites the highlight differently",
    },
    componentType: "select",
    evidence: "rendered-pixels",
    expectedObservable:
      "Screen and Add lift the highlight more than Overlay, and Soft Light keeps it closest to the base colour.",
    fixture: "default glass settings with glare above zero",
    id: "glass.glareBlend",
    kind: "control",
    optionCoverage: ["overlay", "screen", "soft-light", "add"],
    target: "glass.glareBlend",
    userAction: "Choose each option in the Glare blend select.",
  },
  {
    automated: true,
    automatedTestName: "selects the requested still export format",
    browser: {
      budget: "extended-io",
      file: PRODUCT_SPEC,
      testName: "browser: the export format selects the downloaded file type",
    },
    componentType: "select",
    evidence: "exported-bytes",
    expectedObservable:
      "Choosing JPG downloads an opaque JPG and choosing PNG downloads a PNG that honours the Background switch.",
    fixture: "default artwork exported in each format",
    id: "export.image.format",
    kind: "control",
    optionCoverage: ["png", "jpg"],
    target: "export.image.format",
    userAction: "Choose each option in the export Format select.",
  },
  {
    automated: true,
    automatedTestName: "selects the requested still export resolution",
    browser: {
      budget: "extended-io",
      file: PRODUCT_SPEC,
      testName: "browser: the export resolution sets the downloaded pixel size",
    },
    componentType: "select",
    evidence: "exported-bytes",
    expectedObservable:
      "Each resolution downloads a square image at that pixel size.",
    fixture: "default artwork exported at each resolution",
    id: "export.image.resolution",
    kind: "control",
    optionCoverage: ["2k", "4k", "8k"],
    target: "export.image.resolution",
    userAction: "Choose each option in the export Resolution select.",
  },
  {
    automated: true,
    automatedTestName: "frames the artboard as one 16:9 product rect",
    browser: {
      budget: "extended-io",
      file: PRODUCT_SPEC,
      testName: "browser: infinite export crops to the square product frame",
    },
    componentType: "canvas",
    evidence: "exported-bytes",
    expectedObservable:
      "With Infinity canvas on, the exported PNG is still the 16:9 artwork rect returned by the scene bounds provider, not the whole viewport.",
    fixture: "default artwork exported from Infinity canvas",
    id: "canvas.infinity-export",
    infinityCanvasCoverage: "scene-bounds-image-export",
    kind: "runtime",
    target: "canvas.infinity",
    userAction: "Turn Infinity canvas on and export a PNG.",
  },
  {
    automated: true,
    automatedTestName: "frames the artboard as one 16:9 product rect",
    browser: {
      budget: "standard",
      file: PRODUCT_SPEC,
      testName: "browser: switching Infinity canvas preserves the square product frame",
    },
    componentType: "canvas",
    evidence: "viewport-side-effect",
    expectedObservable:
      "Turning Infinity canvas on removes the artboard boundary while the artwork keeps the same frame and backing, and turning it off restores the boundary at the same size.",
    fixture: "default 1920 x 1080 canvas",
    id: "canvas.infinity",
    infinityCanvasCoverage: "mode-continuity-and-restoration",
    kind: "runtime",
    target: "canvas.infinity",
    userAction: "Toggle Infinity canvas on and off.",
  },
  {
    automated: true,
    automatedTestName: "keeps the selected render scale backing",
    browser: {
      budget: "standard",
      file: PRODUCT_SPEC,
      testName: "browser: the glass canvas keeps the selected render scale backing",
    },
    componentType: "slider",
    evidence: "rendered-pixels",
    expectedObservable:
      "The WebGL backing stays at CSS size times device pixel ratio times the selected scale during interaction, while the light moves, and at rest.",
    fixture: "default artwork at resolution scale 2",
    id: "canvas.renderScale",
    kind: "runtime",
    renderScaleCoverage: {
      kind: "selected-backing-pixels",
      states: ["interaction", "playback", "steady"],
    },
    target: "canvas.renderScale",
    userAction:
      "Drag a glass slider at resolution scale 2, then let the canvas settle.",
  },
  {
    actionCoverage: ["export.png", "export.video"],
    automated: true,
    automatedTestName: "exports the artwork as a square PNG",
    browser: {
      budget: "extended-io",
      file: PRODUCT_SPEC,
      testName: "browser: Export PNG downloads a decoded square artwork",
    },
    componentType: "panelActions",
    evidence: "exported-bytes",
    expectedObservable:
      "The downloaded PNG decodes to an image whose pixels match the previewed slats. With Speed above 0, Export MP4 downloads a video that lasts the timeline duration at 30 FPS, follows the light along its path, and whose first and last frames show the light where it was set, so the loop has no seam.",
    exportArtifactCoverage: ["all-required-image-export-behavior", "all-required-video-export-behavior"],
    fixture: "default artwork at the selected export resolution; Light style with Speed 40 (Orbit) and an 8 s timeline for the MP4",
    id: "export.image",
    kind: "control",
    target: "actions.output",
    userAction: "Choose a format and resolution, then click Export PNG; raise Speed and click Export MP4.",
  },
  {
    automated: true,
    automatedTestName: "selects the requested video export format",
    browser: {
      budget: "extended-io",
      file: MOTION_SPEC,
      testName: "browser: the video format selects the downloaded container",
    },
    componentType: "select",
    evidence: "exported-bytes",
    expectedObservable: "Choosing MP4 downloads an MP4 and choosing WebM downloads a WebM of the same loop.",
    fixture: "Speed above 0, exported in each format",
    id: "export.video.format",
    kind: "control",
    optionCoverage: ["mp4", "webm"],
    target: "export.video.format",
    userAction: "Choose each option in the Video Export Format select.",
  },
  {
    automated: true,
    automatedTestName: "selects the requested video export resolution",
    browser: {
      budget: "extended-io",
      file: MOTION_SPEC,
      testName: "browser: the video resolution sets the downloaded frame size",
    },
    componentType: "select",
    evidence: "exported-bytes",
    expectedObservable: "Current downloads the loop at the artboard size; 4K downloads it at 4K along the long edge.",
    fixture: "Speed above 0, exported at each resolution",
    id: "export.video.resolution",
    kind: "control",
    optionCoverage: ["current", "4k"],
    target: "export.video.resolution",
    userAction: "Choose each option in the Video Export Resolution select.",
  },
  {
    automated: true,
    automatedTestName: "frames the artboard as one 16:9 product rect",
    browser: {
      budget: "extended-io",
      file: MOTION_SPEC,
      testName: "browser: infinite video export keeps the artwork frame on every frame",
    },
    componentType: "canvas",
    evidence: "exported-bytes",
    expectedObservable:
      "With Infinity canvas on, every frame of the exported video is the same artwork rect returned by the scene bounds provider, not the whole viewport.",
    fixture: "Speed above 0, exported from Infinity canvas",
    id: "canvas.infinity-video-export",
    infinityCanvasCoverage: "scene-bounds-video-export",
    kind: "runtime",
    target: "canvas.infinity",
    userAction: "Turn Infinity canvas on and raise Speed, then export an MP4.",
  },
  {
    automated: true,
    automatedTestName: "repeats with the timeline: a playhead one loop later is the same frame",
    browser: {
      budget: "standard",
      file: MOTION_SPEC,
      testName: "browser: the timeline plays, pauses, scrubs and loops the light",
    },
    componentType: "timeline",
    evidence: "rendered-pixels",
    expectedObservable:
      "Play moves the light along its path and pause holds it; scrubbing sets the light to that moment; progress maps 0 to the timeline duration, so a longer duration slows the loop; the loop runs forward only and its last frame meets its first.",
    fixture: "Light style with Speed 40 and an 8 s timeline",
    id: "timeline.playback",
    kind: "runtime",
    target: "timeline",
    timelineCoverage: "playback",
    timelineLoopProof: {
      direction: "forward-only",
      durationChange: "reproved-after-edit",
      reversePlayback: "forbidden",
      seam: "first-last-match",
    },
    timelinePlaybackCoverage: ["pause-resume", "scrub", "duration", "loop", "rendered-frame"],
    userAction: "Play the timeline, pause it, drag the playhead, then change the duration and play again.",
  },
  {
    automated: true,
    automatedTestName: "moves the light along each path in the Light style",
    browser: {
      budget: "standard",
      file: MOTION_SPEC,
      testName: "browser: each Path moves the light its own way",
    },
    componentType: "select",
    evidence: "rendered-pixels",
    expectedObservable:
      "At a quarter of the loop, Orbit has moved the light along an ellipse, Sway has slid it sideways and Rise upward only, Turn has swung its angle, Drift has wandered on its own figure, and Breathe has left it in place with a wider reach.",
    fixture: "Light style with Speed 40, playhead at a quarter of the loop",
    id: "motion.path",
    kind: "control",
    optionCoverage: ["orbit", "sway", "rise", "turn", "drift", "breathe"],
    target: "motion.path",
    userAction: "Choose each path in the Path dropdown with the playhead at 2 s.",
  },
  {
    automated: true,
    automatedTestName: "runs the same path a whole number of times per loop with Laps",
    browser: {
      budget: "standard",
      file: MOTION_SPEC,
      testName: "browser: Laps runs the path more times per loop",
    },
    componentType: "segmented",
    evidence: "rendered-pixels",
    expectedObservable:
      "1x matches the motion without Laps; at 2x the light at 2 s of an 8 s loop sits where 1x puts it at 4 s, and with every Laps value the last frame matches the first. With Speed 0 Laps is absent.",
    fixture: "Light style (Orbit), Speed 40, 8 s loop",
    id: "motion.laps",
    kind: "control",
    optionCoverage: ["1", "2", "3", "4"],
    target: "motion.laps",
    userAction: "Choose 1x, 2x, 3x and 4x in Laps with the playhead at 2 s, then play the loop through its seam.",
  },
  {
    automated: true,
    automatedTestName: "moves the palette's places together in the Glass style, and Breathe spreads them",
    browser: {
      budget: "standard",
      file: MOTION_SPEC,
      testName: "browser: Speed sets how fast the light moves",
    },
    componentType: "slider",
    evidence: "rendered-pixels",
    expectedObservable:
      "At 0% the artwork stays still while the timeline plays and Path is absent; above 0 the light moves with the playhead while the glass, icon and text stay put, and at the same playhead a higher Speed has moved it further from where it was set.",
    fixture: "Light style (Sway), timeline playing, playhead at a quarter of the loop",
    id: "motion.speed",
    kind: "control",
    target: "motion.speed",
    userAction: "Drag Speed from 0 to 40 while the timeline plays, then to 100, then back to 0.",
  },
  {
    automated: true,
    automatedTestName:
      "declares production reload coverage for the glass schema",
    browser: {
      budget: "extended-io",
      file: "e2e/app-persistence.spec.ts",
      testName:
        "browser: app restores exact canvas, values, and panel workspace slices after reload",
    },
    componentType: "persistence",
    evidence: "persistence-state",
    expectedObservable:
      "Canvas size and zoom, the edited palette and glass values, and the moved and collapsed Controls panel remain visibly restored after a real browser reload.",
    fixture: "edited palette and glass workspace",
    id: "persistence.reload",
    kind: "runtime",
    persistenceCoverage: "reload",
    persistenceSlices,
    target: "canvas.size.width",
    userAction:
      "Edit Canvas width and zoom, change a glass slider, move and collapse Controls, wait for persistence, and reload the page.",
  },
];

export const appControlSectionInventory: readonly ToolcraftControlSectionInventoryEntry[] =
  [
    {
      entity: "Film frames",
      entityId: "film",
      finiteSelectors: [],
      groupingReason:
        "The frames are the source material every extraction reads.",
      id: "film",
      splitReason:
        "The runtime renders the frame uploader as its own block, and loading frames is a separate task from tuning and running the extraction.",
      targets: ["film.frames"],
      title: "Film frames",
      workflowStage: "frames",
    },
    {
      entity: "Film frames",
      entityId: "film",
      finiteSelectors: [
        {
          reason:
            "The stop count sets how many colours an extraction writes without changing which controls are relevant.",
          role: "parameter",
          target: "film.stops",
        },
      ],
      groupingReason:
        "The stop count and the two weight settings are read by the one extraction, which runs again whenever one of them is released; one loaded frame is extracted as a Single frame, several as a Frame set.",
      id: "film-extract",
      splitReason:
        "Extraction settings and their result reset together and are tuned after the frames are loaded.",
      targets: [
        "film.stops",
        "film.areaWeight",
        "film.minWeight",
      ],
      title: "Extraction",
      workflowStage: "extraction",
    },
    {
      entity: "Palette",
      entityId: "palette",
      finiteSelectors: [],
      groupingReason:
        "The pad places every colour, the editor under it changes, adds and removes them, Randomize rearranges them and Brightness and Saturation tone them: one palette, edited in one place.",
      id: "palette-stops",
      targets: [
        "palette.stops",
        "palette.positions",
        "palette.randomize",
        "palette.brightness",
        "palette.saturation",
      ],
      title: "Palette",
    },
    {
      entity: "Image Export",
      entityId: "image-export",
      finiteSelectors: [
        {
          reason:
            "Format changes the encoded file type of its own artifact without changing peer relevance.",
          role: "parameter",
          target: "export.image.format",
        },
        {
          reason:
            "Resolution changes the pixel size of its own artifact without changing peer relevance.",
          role: "parameter",
          target: "export.image.resolution",
        },
      ],
      groupingReason:
        "Both controls describe the same still artifact the runtime export action writes.",
      id: "runtime.image-export",
      targets: ["export.image.format", "export.image.resolution"],
      title: "Image Export",
    },
    {
      entity: "Video Export",
      entityId: "video-export",
      finiteSelectors: [
        {
          reason: "Format changes the container of its own video artifact without changing peer relevance.",
          role: "parameter",
          target: "export.video.format",
        },
        {
          reason: "Resolution changes the frame size of its own video artifact without changing peer relevance.",
          role: "parameter",
          target: "export.video.resolution",
        },
      ],
      groupingReason: "Both controls describe the same video artifact the runtime Export MP4 action writes.",
      id: "runtime.video-export",
      targets: ["export.video.format", "export.video.resolution"],
      title: "Video Export",
    },
    {
      entity: "Surface",
      entityId: "glass",
      finiteSelectors: [
        {
          affectedTargets: [],
          reason:
            "Style decides whether the light parameters are relevant; the glass follows its own switch in both styles.",
          role: "branch",
          target: "style.mode",
        },
        {
          reason:
            "Light colors sets how many main colours the light carries without changing which other controls matter.",
          role: "parameter",
          target: "light.colors",
        },
      ],
      groupingReason:
        "Style and the light controls decide what sits behind the glass, the palette field or the light gradient made from the same palette, and Depth and Grain finish that surface in both styles.",
      id: "backdrop",
      splitReason:
        "Choosing and finishing what sits behind the glass is a separate stage from shaping the glass over it.",
      targets: [
        "style.mode",
        "light.aim",
        "light.colors",
        "light.blend",
        "light.edge",
        "light.line",
        "light.variation",
        "surface.depth",
        "surface.grain",
      ],
      title: "Backdrop",
      workflowStage: "backdrop",
    },
    {
      entity: "Surface",
      entityId: "glass",
      finiteSelectors: [
        {
          affectedTargets: [],
          reason:
            "The Fractal glass switch decides whether any glass parameter is relevant at all.",
          role: "branch",
          target: "glass.enabled",
        },
        {
          affectedTargets: [],
          reason:
            "Shape decides the rib layout and which of the two shape parameters is relevant.",
          role: "branch",
          target: "glass.shape",
        },
        {
          reason:
            "Glare blend changes how the highlight composites without changing which other controls matter.",
          role: "parameter",
          target: "glass.glareBlend",
        },
      ],
      groupingReason:
        "Every control here shapes the one fractal glass laid over the backdrop, in either style.",
      id: "glass",
      splitReason:
        "The glass is its own stage: it is switched and tuned apart from the backdrop under it.",
      targets: [
        "glass.enabled",
        "glass.shape",
        "glass.glareBlend",
        "glass.glare",
        "glass.shapeAngle",
        "glass.shapeFlow",
        "glass.amount",
        "glass.slats",
        "glass.iridescence",
        "glass.sharpness",
        "glass.ribEdge",
        "glass.seam",
        "glass.softness",
      ],
      title: "Glass",
      workflowStage: "glass",
    },
    {
      entity: "Light motion",
      entityId: "motion",
      finiteSelectors: [
        {
          affectedTargets: [],
          reason: "Speed 0 keeps the artwork still, so Path only matters once Speed is above 0.",
          role: "branch",
          target: "motion.speed",
        },
        {
          reason: "Path changes the shape the light moves along without changing which other controls matter.",
          role: "parameter",
          target: "motion.path",
        },
        {
          reason: "Laps sets how many times the light runs its path per loop without changing which other controls matter.",
          role: "parameter",
          target: "motion.laps",
        },
      ],
      groupingReason:
        "Speed, path and laps together describe the one loop the light runs on the timeline; Speed 0 keeps it still.",
      id: "motion",
      targets: ["motion.speed", "motion.path", "motion.laps"],
      title: "Motion",
    },
    {
      entity: "Icon",
      entityId: "icon",
      finiteSelectors: [
        {
          reason: "Mode switches the icon between shadow and light without changing which other controls matter.",
          role: "parameter",
          target: "icon.mode",
        },
      ],
      groupingReason:
        "The icon file, the pad (where the icon sits and how big it is), mode, opacity and edge softness all set the one icon behind the glass.",
      id: "icon",
      splitReason: "The icon is its own image behind the glass, loaded and placed apart from the title card's logo and text.",
      targets: ["icon.image", "icon.position", "icon.mode", "icon.presence", "icon.softness"],
      title: "Icon",
      workflowStage: "icon",
    },
    {
      entity: "Title card",
      entityId: "title",
      finiteSelectors: [
        {
          reason:
            "Logo color changes how the logo is painted without changing which other controls matter.",
          role: "parameter",
          target: "title.logoColor",
        },
        {
          reason:
            "The logo's Glass light changes whether the logo is tinted without changing which other controls matter.",
          role: "parameter",
          target: "title.lightLogo",
        },
        {
          reason:
            "Layout moves the logo and the text block without changing which other controls matter.",
          role: "parameter",
          target: "title.layout",
        },
      ],
      groupingReason:
        "The logo file, its size, colour, light logo and the layout that places the logo with the text all set the one logo on the title card.",
      id: "title-logo",
      splitReason:
        "Loading and placing the logo is a separate task from writing and typesetting the text, and it resets on its own.",
      targets: ["title.logo", "title.logoSize", "title.logoColor", "title.lightLogo", "title.layout"],
      title: "Logo",
      workflowStage: "logo",
    },
    {
      entity: "Title card",
      entityId: "title",
      finiteSelectors: [],
      groupingReason: "The phrase is the one long text the title card sets.",
      id: "title-phrase",
      splitReason:
        "The runtime renders the multiline phrase editor as its own block, and writing the phrase is a separate task from styling and placing it.",
      targets: ["title.phrase"],
      title: "Phrase",
      workflowStage: "phrase",
    },
    {
      entity: "Title card",
      entityId: "title",
      finiteSelectors: [
        {
          reason: "Weight sets the phrase lighter or bolder without changing which other controls matter.",
          role: "parameter",
          target: "title.weight",
        },
        {
          reason: "Alignment moves the lines to one side without changing which other controls matter.",
          role: "parameter",
          target: "title.align",
        },
      ],
      groupingReason:
        "Type looks, typeface, weight, highlight face, alignment, line spacing, letter spacing, size and width all set how the phrase itself is typeset.",
      id: "title-type",
      splitReason:
        "Typesetting the phrase is a separate task from writing the details around it or finishing the card, and it resets on its own.",
      targets: [
        "title.look",
        "title.typeface",
        "title.weight",
        "title.emphasisFace",
        "title.align",
        "title.lineSpacing",
        "title.tracking",
        "title.textSize",
        "title.textWidth",
      ],
      title: "Type",
      workflowStage: "type",
    },
    {
      entity: "Title card",
      entityId: "title",
      finiteSelectors: [
        {
          reason: "Divider draws a line above the signature without changing which other controls matter.",
          role: "parameter",
          target: "title.divider",
        },
      ],
      groupingReason:
        "The divider and the signature, with its own face and size, are the details under the phrase.",
      id: "title-details",
      splitReason:
        "The details are optional extras set after the phrase, and they reset on their own.",
      targets: [
        "title.divider",
        "title.signature",
        "title.signatureFace",
        "title.signatureSize",
      ],
      title: "Details",
      workflowStage: "details",
    },
    {
      entity: "Title card",
      entityId: "title",
      finiteSelectors: [],
      groupingReason:
        "Colour, tint strength and glass light set how the text reads over the artwork, and the legibility note reads the result.",
      id: "text-color",
      splitReason:
        "Colouring the text is finishing work done after the colours, the glass and the type are set, and it resets on its own.",
      targets: ["title.tint", "title.tintAmount", "title.glassLight", "title.legibility"],
      title: "Text color",
      workflowStage: "text-color",
    },
  ];
