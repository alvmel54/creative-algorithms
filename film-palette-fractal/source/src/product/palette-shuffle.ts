import {
  readGlassStopColors,
  readGlassStopPositions,
  readGlassStopWeights,
} from "./glass-params";

/**
 * Randomize is the variation step; Extract is the measurement. A variation
 * keeps everything Extract measured about each colour (its hex and its share
 * of area, carried as the weight) and changes only where it sits: the colours
 * trade the grid positions among themselves. The set of positions is the
 * frame's own, so the composition still has the frame's anchors.
 * Returns the value for one `controls.apply`.
 */
export function shufflePaletteValues(
  values: Record<string, unknown>,
  random: () => number = Math.random,
): Record<string, unknown> {
  const count = readGlassStopColors(values).length;
  const positions = readGlassStopPositions(values);
  const weights = readGlassStopWeights(values);

  // Fisher–Yates, redrawn until the placement changes so a click always shows.
  const order = positions.map((_, index) => index);
  for (let attempt = 0; attempt < 8; attempt += 1) {
    for (let i = order.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [order[i], order[j]] = [order[j]!, order[i]!];
    }
    if (count < 2 || order.some((value, index) => value !== index)) break;
  }

  return {
    "palette.positions": order.map((from, index) => ({
      weight: weights[index]!,
      x: positions[from]!.x,
      y: positions[from]!.y,
    })),
  };
}
