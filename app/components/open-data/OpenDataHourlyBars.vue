<script setup lang="ts">
import { formatHour } from "~/lib/open-data-traffic";

const props = defineProps<{
  /** 24 rows (0–23), as published in `traffic-hours.json`. */
  hours: Array<{ hour: number; sessions: number }>;
  label: string;
  /** Highlighted hour (the busiest one). */
  peak?: number;
}>();

const numberFormat = new Intl.NumberFormat("es-AR");

const max = computed(() =>
  props.hours.reduce((acc, row) => Math.max(acc, row.sessions), 0),
);

function height(sessions: number) {
  return max.value > 0 ? `${Math.max((sessions / max.value) * 100, 1)}%` : "1%";
}
</script>

<template>
  <div class="space-y-1">
    <ol class="flex h-32 items-end gap-0.5 sm:gap-1" :aria-label="label">
      <li
        v-for="row in hours"
        :key="row.hour"
        class="flex h-full min-w-0 flex-1 items-end"
        :aria-label="`${formatHour(row.hour)}: ${numberFormat.format(row.sessions)} sesiones`"
        :title="`${formatHour(row.hour)}: ${numberFormat.format(row.sessions)} sesiones`"
      >
        <span
          class="block w-full rounded-t-sm transition-colors"
          :class="row.hour === peak ? 'bg-primary' : 'bg-primary/40'"
          :style="{ height: height(row.sessions) }"
        />
      </li>
    </ol>
    <div
      class="flex gap-0.5 text-[10px] tabular-nums text-muted sm:gap-1"
      aria-hidden="true"
    >
      <span
        v-for="row in hours"
        :key="row.hour"
        class="min-w-0 flex-1 text-center"
      >
        {{ row.hour % 3 === 0 ? row.hour : "" }}
      </span>
    </div>
  </div>
</template>
