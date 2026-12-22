<script setup lang="ts">
import type { SparkPoint, SparkTooltip } from "~/lib/open-data-kpi-trends";
import {
  nearestPointIndex,
  sparklineCoords,
  tooltipShiftPercent,
} from "~/lib/open-data-sparkline";

/**
 * Tiny trend line with a subtle area fill: no axes, scales to its container. Hovering (or
 * touching and dragging) shows a crosshair, a marker on the nearest point and a tooltip with
 * the same look as the `@tanstack/charts` tooltips of the page.
 */
const props = defineProps<{
  points: readonly SparkPoint[];
  /** Stroke and fill color (works on light and dark backgrounds). */
  color: string;
  /** Accessible name, e.g. "Sesiones por día". */
  label: string;
  /** Plain-text summary of a point, e.g. "11/12/2026: 1.234". */
  describe: (point: SparkPoint) => string;
  /** Tooltip content of a point: date and the value formatted like the KPI. */
  tooltip: (point: SparkPoint) => SparkTooltip;
}>();

const WIDTH = 100;
const HEIGHT = 28;
const PAD = 2;

const geometry = computed(() => {
  if (props.points.length < 2) return null;
  const coords = sparklineCoords(
    props.points.map((point) => point.value),
    WIDTH,
    HEIGHT,
    PAD,
  );
  const line = coords
    .map(({ x, y }, index) => `${index ? "L" : "M"}${x},${y}`)
    .join(" ");
  return {
    coords,
    line,
    area: `${line} L${WIDTH},${HEIGHT} L0,${HEIGHT} Z`,
  };
});

const root = ref<HTMLElement | null>(null);
const activeIndex = ref<number | null>(null);
let touchActive = false;

const active = computed(() => {
  const index = activeIndex.value;
  const point = index == null ? undefined : props.points[index];
  const coord = index == null ? undefined : geometry.value?.coords[index];
  if (!point || !coord) return null;
  const ratio = coord.x / WIDTH;
  return {
    left: `${ratio * 100}%`,
    top: `${(coord.y / HEIGHT) * 100}%`,
    x: coord.x,
    shift: tooltipShiftPercent(ratio),
    content: props.tooltip(point),
    description: props.describe(point),
  };
});

function track(event: PointerEvent) {
  const element = root.value;
  if (!element || !geometry.value) return;
  const box = element.getBoundingClientRect();
  if (!box.width) return;
  touchActive = event.pointerType === "touch";
  activeIndex.value = nearestPointIndex(
    (event.clientX - box.left) / box.width,
    props.points.length,
  );
}

function clear() {
  activeIndex.value = null;
  touchActive = false;
}

function onLeave(event: PointerEvent) {
  // A tap ends with pointerleave: keep the tooltip until the next touch outside.
  if (event.pointerType !== "touch") clear();
}

onClickOutside(root, () => {
  if (touchActive) clear();
});
</script>

<template>
  <div
    v-if="geometry"
    ref="root"
    class="relative touch-pan-y select-none"
    @pointerdown="track"
    @pointermove="track"
    @pointerleave="onLeave"
    @pointercancel="clear"
  >
    <svg
      :viewBox="`0 0 ${WIDTH} ${HEIGHT}`"
      preserveAspectRatio="none"
      class="block h-7 w-full overflow-visible"
      role="img"
      :aria-label="label"
    >
      <path :d="geometry.area" :fill="color" fill-opacity="0.12" />
      <path
        :d="geometry.line"
        fill="none"
        :stroke="color"
        stroke-width="1.5"
        stroke-linejoin="round"
        stroke-linecap="round"
        vector-effect="non-scaling-stroke"
      />
      <line
        v-if="active"
        :x1="active.x"
        :x2="active.x"
        y1="0"
        :y2="HEIGHT"
        stroke="currentColor"
        stroke-opacity="0.35"
        stroke-width="1"
        stroke-dasharray="2 2"
        vector-effect="non-scaling-stroke"
        class="text-muted"
      />
    </svg>
    <template v-if="active">
      <!-- HTML marker: a circle inside the stretched SVG would turn into an ellipse. -->
      <span
        class="pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-(--ui-bg)"
        :style="{ left: active.left, top: active.top, background: color }"
        aria-hidden="true"
      />
      <div
        class="ts-chart-tooltip sparkline-tooltip"
        role="status"
        aria-live="polite"
        :aria-label="active.description"
        :style="{
          left: active.left,
          transform: `translateX(${active.shift}%)`,
        }"
      >
        <div class="ts-chart-tooltip__title">{{ active.content.title }}</div>
        <div class="ts-chart-tooltip__rows">
          <div class="ts-chart-tooltip__row">
            <span
              class="ts-chart-tooltip__swatch"
              :style="{ background: color }"
            />
            <span>{{ active.content.label }}</span>
            <span class="ts-chart-tooltip__value">{{
              active.content.value
            }}</span>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
/* Same defaults (and CSS variables) as the DOM tooltip of `@tanstack/charts`. */
.sparkline-tooltip {
  position: absolute;
  bottom: calc(100% + 6px);
  z-index: 10;
  pointer-events: none;
  white-space: nowrap;
  width: max-content;
  padding: var(--ts-chart-tooltip-padding, 0.4rem 0.55rem);
  border: var(
    --ts-chart-tooltip-border,
    1px solid color-mix(in srgb, CanvasText 18%, transparent)
  );
  border-radius: var(--ts-chart-tooltip-border-radius, 0.45rem);
  background: var(--ts-chart-tooltip-background, Canvas);
  color: var(--ts-chart-tooltip-color, CanvasText);
  box-shadow: var(--ts-chart-tooltip-shadow, 0 6px 24px rgb(0 0 0 / 0.14));
  font: var(--ts-chart-tooltip-font, 500 0.75rem/1.3 system-ui, sans-serif);
}

.sparkline-tooltip .ts-chart-tooltip__title {
  font-weight: 650;
  margin-bottom: 0.3rem;
}

.sparkline-tooltip .ts-chart-tooltip__row {
  display: grid;
  grid-template-columns: 0.55rem auto auto;
  align-items: center;
  column-gap: 0.4rem;
}

.sparkline-tooltip .ts-chart-tooltip__swatch {
  display: block;
  width: 0.55rem;
  height: 0.55rem;
  border-radius: 0.15rem;
  box-shadow: inset 0 0 0 1px rgb(0 0 0 / 0.12);
}

.sparkline-tooltip .ts-chart-tooltip__value {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
</style>
