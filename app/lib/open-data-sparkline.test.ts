import { describe, it } from "node:test";
import { expect } from "./testing/expect";
import {
  nearestPointIndex,
  sparklineCoords,
  tooltipShiftPercent,
} from "./open-data-sparkline";

describe("sparklineCoords", () => {
  it("spaces points evenly and scales values inside the padding", () => {
    expect(sparklineCoords([0, 5, 10], 100, 28, 2)).toEqual([
      { x: 0, y: 26 },
      { x: 50, y: 14 },
      { x: 100, y: 2 },
    ]);
  });

  it("puts a flat series on the bottom padding", () => {
    expect(sparklineCoords([3, 3], 100, 28, 2)).toEqual([
      { x: 0, y: 26 },
      { x: 100, y: 26 },
    ]);
  });

  it("handles empty and single-point series", () => {
    expect(sparklineCoords([], 100, 28, 2)).toEqual([]);
    expect(sparklineCoords([7], 100, 28, 2)).toEqual([{ x: 0, y: 26 }]);
  });
});

describe("nearestPointIndex", () => {
  it("rounds to the closest point", () => {
    expect(nearestPointIndex(0, 5)).toBe(0);
    expect(nearestPointIndex(0.12, 5)).toBe(0);
    expect(nearestPointIndex(0.13, 5)).toBe(1);
    expect(nearestPointIndex(0.5, 5)).toBe(2);
    expect(nearestPointIndex(1, 5)).toBe(4);
  });

  it("clamps out-of-range ratios to the ends", () => {
    expect(nearestPointIndex(-0.3, 5)).toBe(0);
    expect(nearestPointIndex(1.4, 5)).toBe(4);
    expect(nearestPointIndex(Number.NaN, 5)).toBe(0);
  });

  it("returns -1 without points and 0 with one", () => {
    expect(nearestPointIndex(0.5, 0)).toBe(-1);
    expect(nearestPointIndex(0.9, 1)).toBe(0);
  });
});

describe("tooltipShiftPercent", () => {
  it("slides from left-aligned to right-aligned across the width", () => {
    expect(tooltipShiftPercent(0)).toBe(0);
    expect(tooltipShiftPercent(0.5)).toBe(-50);
    expect(tooltipShiftPercent(1)).toBe(-100);
  });

  it("clamps out-of-range ratios", () => {
    expect(tooltipShiftPercent(-1)).toBe(0);
    expect(tooltipShiftPercent(2)).toBe(-100);
  });
});
