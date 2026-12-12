<script setup lang="ts">
import OpenDataLoading from "~/components/open-data/OpenDataLoading.vue";
import { useOpenDataInteractions } from "~/composables/useOpenDataAnalytics";
import {
  interactionMeta,
  interactionsForPeriod,
  interactionValueLabel,
  unregisteredParams,
} from "~/lib/open-data-interactions";
import type { OpenDataPeriod } from "~/lib/open-data-periods";

const props = defineProps<{
  /** Global dashboard period (`?periodo=`). */
  period: OpenDataPeriod;
}>();

const { data, loading } = useOpenDataInteractions();

/** Scroll offset for anchors: below the sticky header on mobile, inside the panel on desktop. */
const ANCHOR = "scroll-mt-32 lg:scroll-mt-4";

const numberFormat = new Intl.NumberFormat("es-AR");

const events = computed(() =>
  interactionsForPeriod(data.value, props.period).map((event) => ({
    ...event,
    meta: interactionMeta(event.event),
    rows: (event.breakdown ?? []).slice(0, 5).map((row) => ({
      key: `${row.type ?? ""}:${row.value}`,
      label: interactionValueLabel(event.param, row.value),
      count: row.count,
    })),
  })),
);

const pending = computed(() => unregisteredParams(data.value));
</script>

<template>
  <section class="space-y-4" aria-labelledby="interacciones">
    <div class="min-w-0">
      <h2
        id="interacciones"
        class="text-xl font-semibold text-highlighted"
        :class="ANCHOR"
      >
        Interacciones
      </h2>
      <p class="text-sm text-muted">
        Cuántas veces se instaló la app, se activaron las alertas del Top 3, se
        cambió de sección o de moneda y se eligió un resultado del buscador.
        Solo se cuentan eventos; nunca se registra lo que se escribe en la
        búsqueda.
      </p>
    </div>

    <OpenDataLoading v-if="loading && !data" />

    <UCard v-else-if="!events.length">
      <div class="flex flex-col items-center gap-2 py-6 text-center">
        <UIcon name="i-lucide-mouse-pointer-click" class="size-8 text-muted" />
        <p class="text-sm font-medium text-highlighted">
          Datos aún no disponibles
        </p>
        <p class="max-w-md text-sm text-muted">
          Las interacciones se publican con la sincronización diaria y van a
          aparecer acá después de la próxima ejecución.
        </p>
      </div>
    </UCard>

    <template v-else>
      <div class="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <UCard
          v-for="event in events"
          :key="event.event"
          :ui="{ body: 'p-3 sm:p-4 space-y-2' }"
        >
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <p class="text-sm font-medium text-highlighted">
                {{ event.meta.label }}
              </p>
              <p class="text-xs text-muted">{{ event.meta.description }}</p>
            </div>
            <UIcon :name="event.meta.icon" class="size-5 shrink-0 text-muted" />
          </div>
          <p class="text-2xl font-semibold tabular-nums text-highlighted">
            {{ numberFormat.format(event.count) }}
          </p>
          <p class="text-xs text-muted tabular-nums">
            {{ numberFormat.format(event.users) }}
            {{ event.users === 1 ? "usuario" : "usuarios" }} ·
            <code>{{ event.event }}</code>
          </p>
          <ul
            v-if="event.rows.length"
            class="space-y-1 border-t border-default pt-2 text-xs"
          >
            <li
              v-for="row in event.rows"
              :key="row.key"
              class="flex justify-between gap-2"
            >
              <span class="truncate">{{ row.label }}</span>
              <span class="tabular-nums text-muted">{{
                numberFormat.format(row.count)
              }}</span>
            </li>
          </ul>
        </UCard>
      </div>

      <p v-if="pending.length" class="text-xs text-muted">
        Los desgloses por
        <template v-for="(param, index) in pending" :key="param">
          <code>{{ param }}</code
          ><template v-if="index < pending.length - 1">, </template>
        </template>
        aparecen cuando esos parámetros se registran como dimensiones
        personalizadas en Google Analytics; hasta entonces solo se publican los
        totales.
      </p>
    </template>
  </section>
</template>
