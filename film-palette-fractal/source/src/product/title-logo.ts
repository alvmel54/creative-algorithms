import type { ToolcraftImageAsset, ToolcraftMediaAsset } from "@/toolcraft/runtime";

import { TITLE_LOGO_TARGET, type TitleLogoImage } from "./title-card";

/** The uploaded logo, if one is ready. A new upload replaces the old one. */
export function readTitleLogoAsset(
  state: Readonly<{ mediaAssets: readonly ToolcraftMediaAsset[] }>,
): ToolcraftImageAsset | null {
  const logos = (state.mediaAssets as readonly ToolcraftMediaAsset[]).filter(
    (asset): asset is ToolcraftImageAsset =>
      asset.assetKind === "image" &&
      asset.sourceTarget === TITLE_LOGO_TARGET &&
      asset.lifecycle === "ready",
  );
  return logos[logos.length - 1] ?? null;
}

/**
 * Decoded logos by resource ref. The preview decodes the logo from the
 * runtime's local object URL; the export has only state, so it reads the same
 * decoded image from here. Keeping the element (not a bitmap) means an SVG
 * stays vector and draws sharp at any export size.
 */
const decoded = new Map<string, Promise<TitleLogoImage | null>>();

function decode(url: string): Promise<TitleLogoImage | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => {
      // An SVG without width and height reports no size: give it a square.
      if (!image.naturalWidth || !image.naturalHeight) {
        image.width = 512;
        image.height = 512;
      } else {
        image.width = image.naturalWidth;
        image.height = image.naturalHeight;
      }
      resolve(image);
    };
    image.onerror = () => resolve(null);
    image.src = url;
  });
}

export function loadTitleLogo(
  resourceRef: string,
  url: string,
): Promise<TitleLogoImage | null> {
  let pending = decoded.get(resourceRef);
  if (!pending) {
    pending = decode(url);
    decoded.set(resourceRef, pending);
    // A failed decode should not stick: let the next attempt try again.
    void pending.then((image) => {
      if (!image) decoded.delete(resourceRef);
    });
  }
  return pending;
}

/** The decoded logo for export, or null when the preview never loaded it. */
export function decodedTitleLogo(
  resourceRef: string,
): Promise<TitleLogoImage | null> {
  return decoded.get(resourceRef) ?? Promise.resolve(null);
}

type ContrastState = Readonly<{ contrast: number | null; shrunk: boolean }>;

/**
 * The last measured legibility of the title card. It is a reading of the
 * canvas, not a setting, so it lives here rather than in control values,
 * where every redraw would become an undo step.
 */
let legibility: ContrastState = { contrast: null, shrunk: false };
const listeners = new Set<() => void>();

export function setTitleLegibility(next: ContrastState): void {
  if (next.contrast === legibility.contrast && next.shrunk === legibility.shrunk) return;
  legibility = next;
  for (const listener of listeners) listener();
}

export function getTitleLegibility(): ContrastState {
  return legibility;
}

export function subscribeTitleLegibility(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
