"use client";

import * as React from "react";

import { defineToolcraftCustomControlType } from "@/toolcraft/runtime";
import type { ToolcraftCustomControlRendererProps } from "@/toolcraft/runtime/react";

import { readTitleCard, TITLE_MIN_CONTRAST, titleWeightNote } from "./title-card";
import {
  getTitleLegibility,
  subscribeTitleLegibility,
} from "./title-logo";
import styles from "./title-legibility.module.css";

export const titleLegibilityControlType =
  defineToolcraftCustomControlType("titleLegibility");

export function formatContrast(contrast: number): string {
  return `${contrast.toFixed(1)}:1`;
}

/**
 * Read-only legibility of the title card, measured on the rendered glass in
 * the text's own colour. It only warns: nothing is moved or darkened for Mel.
 * It also says when the chosen weight is not in the face.
 */
export function TitleLegibility({
  state,
}: ToolcraftCustomControlRendererProps): React.JSX.Element {
  const weightNote = titleWeightNote(readTitleCard(state.values));
  const { contrast, shrunk } = React.useSyncExternalStore(
    subscribeTitleLegibility,
    getTitleLegibility,
    getTitleLegibility,
  );
  const low = contrast !== null && contrast < TITLE_MIN_CONTRAST;

  return (
    <div className={styles.root} data-testid="title-legibility">
      <span className={styles.summary}>
        {contrast === null
          ? "Write some text to check its contrast"
          : `Contrast ${formatContrast(contrast)} · ${low ? "hard to read here" : "readable"}`}
      </span>
      {low ? (
        <span className={styles.summary}>
          Try another layout, or move a darker colour behind the text.
        </span>
      ) : null}
      {shrunk ? (
        <span className={styles.summary}>The text was set smaller to fit.</span>
      ) : null}
      {weightNote ? <span className={styles.summary}>{weightNote}</span> : null}
    </div>
  );
}
