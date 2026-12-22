/**
 * Pure geometry of the KPI sparklines of "Datos Abiertos" (plain SVG, no chart library), plus
 * the pointer math of their hover tooltip.
 */

export interface SparkCoord {
  x: number;
  y: number;
}

/**
 * Point coordinates in a `width` × `height` box: evenly spaced on x, scaled between `pad` and
 * `height - pad` on y (higher value = smaller y). A flat series sits at the bottom padding.
 */
export function sparklineCoords(
  values: readonly number[],
  width: number,
  height: number,
  pad: number,
): SparkCoord[] {
  if (!values.length) return [];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const step = values.length > 1 ? width / (values.length - 1) : 0;
  return values.map((value, index) => ({
    x: index * step,
    y: pad + (height - 2 * pad) * (1 - (value - min) / span),
  }));
}

/**
 * Index of the point closest to a horizontal position, given as a ratio of the sparkline width
 * (`0` = first point, `1` = last). Out-of-range ratios clamp to the ends; -1 without points.
 */
export function nearestPointIndex(ratio: number, count: number): number {
  if (count <= 0) return -1;
  if (!Number.isFinite(ratio)) return 0;
  const clamped = Math.min(1, Math.max(0, ratio));
  return Math.round(clamped * (count - 1));
}

/**
 * Horizontal shift of the tooltip, as a percentage of its own width, for an anchor at `ratio`
 * of the sparkline: left-aligned at the first point, centered in the middle, right-aligned at
 * the last, so it never overflows the card.
 */
export function tooltipShiftPercent(ratio: number): number {
  const clamped = Math.min(1, Math.max(0, Number.isFinite(ratio) ? ratio : 0));
  return clamped ? -clamped * 100 : 0;
}
