<script setup lang="ts">
import { h, resolveComponent } from "vue";
import type { TableColumn } from "@nuxt/ui";
import { useMediaQuery } from "@vueuse/core";
import { useRouteQuery } from "@vueuse/router";
import { RATE_DISPLAY } from "~/lib/rate-labels";
import { ANALYTICS_CATEGORY } from "~/lib/analytics-categories";
import { outboundClickHandlers } from "~/lib/outbound-click";
import {
  formatArsAmount,
  hasPositiveNumericValue,
  isZeroLike,
  METODOS_RECEPCION_OPCIONES,
  simulateRemesaPayout,
  type RemesaMetodoRecepcion,
} from "~/lib/remesas";
import { nextTableSortDesc } from "~/lib/table-sort";
import { withHeaderTooltip } from "~/lib/table-header-tooltip";
import { getDetail, type RemesaRow } from "~/composables/useRemesasRows";

interface SimulatedRemesaRow extends RemesaRow {
  arsFinal: number | null;
  arsFinalSort: number;
}

const props = defineProps<{
  rows: RemesaRow[];
}>();

const { usdAmount, isSimulating } = useRemesasSimulator();
const UBadge = resolveComponent("UBadge");
const UButton = resolveComponent("UButton");
const UIcon = resolveComponent("UIcon");
const UPopover = resolveComponent("UPopover");

const { trackProviderClick } = useAnalytics();
const hasHover = useMediaQuery("(hover: hover)");

function handleProviderClick(row: RemesaRow) {
  if (!row.providerUrl) return;
  trackProviderClick({
    providerName: row.displayName,
    providerUrl: row.providerUrl,
    section: "remesas",
    contentType: ANALYTICS_CATEGORY.remesas,
  });
}

function renderDetailPopover(
  detail: string | null | undefined,
  title = "Detalle",
) {
  if (!detail) return null;

  return h(
    UPopover,
    {
      mode: hasHover.value ? "hover" : "click",
      openDelay: 80,
      closeDelay: 300,
      content: { side: "top", sideOffset: 8 },
      ui: { content: "max-w-sm whitespace-normal text-left p-3" },
    },
    {
      default: () =>
        h(
          "span",
          {
            role: "img",
            "aria-label": title,
            class:
              "inline-flex cursor-help items-center gap-1 rounded-full border border-neutral-200 p-0.5 text-[11px] font-medium text-neutral-600 dark:border-neutral-800 dark:text-neutral-300",
          },
          [
            h(UIcon, {
              name: "i-lucide-info",
              class: "size-3",
              "aria-hidden": true,
            }),
          ],
        ),
      content: () =>
        h("div", { class: "space-y-1" }, [
          h("p", { class: "text-xs font-semibold" }, title),
          h("p", { class: "text-xs leading-5 text-muted" }, detail),
        ]),
    },
  );
}

function renderBooleanCell(value: boolean, detail?: string) {
  return h("div", { class: "flex items-center gap-1" }, [
    h(
      UBadge,
      {
        color: value ? "success" : "error",
        variant: "soft",
        size: "sm",
        class: "px-1.5",
      },
      {
        default: () => [
          h(UIcon, {
            name: value ? "i-lucide-check" : "i-lucide-x",
            class: "size-3.5",
            "aria-hidden": true,
          }),
          h("span", { class: "sr-only" }, value ? "Sí" : "No"),
        ],
      },
    ),
    detail ? renderDetailPopover(detail) : null,
  ]);
}

function renderCostCell(value: string | null, detail?: string) {
  const raw = value ?? "N/A";
  const badgeColor = !value
    ? "neutral"
    : isZeroLike(value)
      ? "success"
      : hasPositiveNumericValue(value)
        ? "error"
        : "neutral";

  // Textos largos (ej. “No tiene tarjeta…”) van truncados; el detalle queda en el popover.
  const displayValue =
    raw.length > 14 && !hasPositiveNumericValue(raw) && !isZeroLike(raw)
      ? `${raw.slice(0, 12)}…`
      : raw;

  return h("div", { class: "flex items-center gap-1" }, [
    h(
      UBadge,
      {
        color: badgeColor,
        variant: badgeColor === "neutral" ? "outline" : "soft",
        size: "sm",
        class: "max-w-24 truncate font-semibold",
        title: raw,
      },
      { default: () => displayValue },
    ),
    detail || raw !== displayValue ? renderDetailPopover(detail || raw) : null,
  ]);
}

function renderVendesACell(row: RemesaRow) {
  const priceNode =
    row.vendesA != null && row.vendesAPath
      ? h(
          resolveComponent("NuxtLink"),
          {
            to: row.vendesAPath,
            class: [
              "font-mono text-xs font-semibold hover:underline",
              RATE_DISPLAY.bid.textClass,
              RATE_DISPLAY.bid.darkTextClass,
            ].join(" "),
          },
          () => row.vendesALabel,
        )
      : h(
          "span",
          {
            class:
              row.vendesA == null
                ? "text-xs text-muted"
                : [
                    "font-mono text-xs font-semibold",
                    RATE_DISPLAY.bid.textClass,
                    RATE_DISPLAY.bid.darkTextClass,
                  ].join(" "),
          },
          row.vendesALabel,
        );

  return h("div", { class: "flex items-center gap-1" }, [
    priceNode,
    row.vendesADetail
      ? renderDetailPopover(row.vendesADetail, RATE_DISPLAY.bid.label)
      : null,
  ]);
}

function renderArsFinalCell(row: SimulatedRemesaRow) {
  if (row.arsFinal == null) {
    return h("span", { class: "text-xs text-muted" }, "—");
  }

  return h(
    "span",
    {
      class:
        "font-mono text-xs font-semibold tabular-nums text-green-800 dark:text-green-300",
    },
    formatArsAmount(row.arsFinal),
  );
}

const simulatedRows = computed<SimulatedRemesaRow[]>(() => {
  return props.rows.map((row) => {
    if (!isSimulating.value || row.vendesA == null) {
      return {
        ...row,
        arsFinal: null,
        arsFinalSort: Number.NEGATIVE_INFINITY,
      };
    }

    const payout = simulateRemesaPayout({
      usdAmount: usdAmount.value ?? 0,
      bid: row.vendesA,
      costoRecibirPagos: row.costoRecibirPagos,
      retiroArs: row.retiroArs,
    });

    return {
      ...row,
      arsFinal: payout?.arsFinal ?? null,
      arsFinalSort: payout?.arsFinal ?? Number.NEGATIVE_INFINITY,
    };
  });
});

function renderProviderCell(row: RemesaRow) {
  const avatar = row.logo
    ? h("img", {
        src: row.logo,
        alt: `${row.displayName} logo`,
        class: "size-7 shrink-0 rounded-full object-contain",
        loading: "lazy",
      })
    : h(
        "div",
        {
          class:
            "flex size-7 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-[10px] font-bold text-neutral-700 dark:bg-neutral-800 dark:text-neutral-200",
        },
        row.initials,
      );

  const content = h("div", { class: "min-w-0" }, [
    h(
      "p",
      {
        class: [
          "truncate text-sm",
          row.providerUrl
            ? "font-medium text-neutral-600 group-hover:underline dark:text-neutral-400"
            : "font-medium",
        ].join(" "),
      },
      row.displayName,
    ),
  ]);

  if (row.providerUrl) {
    return h(
      "a",
      {
        href: row.providerUrl,
        target: "_blank",
        rel: "noopener noreferrer",
        class:
          "group -m-1 flex max-w-40 items-center gap-2 rounded-lg p-1 transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-800/50 xl:max-w-52",
        ...outboundClickHandlers(() => handleProviderClick(row)),
      },
      [avatar, content],
    );
  }

  return h("div", { class: "flex max-w-40 items-center gap-2 xl:max-w-52" }, [
    avatar,
    content,
  ]);
}

function createSortableHeader(
  label: string,
  fullLabel?: string,
  firstDesc = false,
) {
  return ({ column }: { column: any }) => {
    const isSorted = column.getIsSorted();
    const button = h(UButton, {
      color: "neutral",
      variant: "ghost",
      size: "sm",
      label,
      icon: isSorted
        ? isSorted === "asc"
          ? "i-lucide-arrow-up-narrow-wide"
          : "i-lucide-arrow-down-wide-narrow"
        : "i-lucide-arrow-up-down",
      class: "-mx-1 px-1 text-xs font-semibold",
      onClick: () =>
        column.toggleSorting(
          nextTableSortDesc(column.getIsSorted(), firstDesc),
        ),
    });
    return withHeaderTooltip(button, fullLabel);
  };
}

const searchQuery = useRouteQuery("q", "");
const cuentaPropiaFilter = useRouteQuery("propia", "all");
const inversionesFilter = useRouteQuery("inv", "all");
const tarjetaFilter = useRouteQuery("tarjeta", "all");
const metodosFilterQuery = useRouteQuery("metodos", "");
const sortQuery = useRouteQuery("sort", '[{"id":"arsFinalSort","desc":true}]');

const metodosFilter = computed({
  get(): RemesaMetodoRecepcion[] {
    const selected = new Set(
      metodosFilterQuery.value
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean),
    );
    return METODOS_RECEPCION_OPCIONES.filter((metodo) => selected.has(metodo));
  },
  set(values: RemesaMetodoRecepcion[]) {
    metodosFilterQuery.value = METODOS_RECEPCION_OPCIONES.filter((metodo) =>
      values.includes(metodo),
    ).join(",");
  },
});

function toggleMetodoFilter(metodo: RemesaMetodoRecepcion) {
  const next = new Set(metodosFilter.value);
  if (next.has(metodo)) next.delete(metodo);
  else next.add(metodo);
  metodosFilter.value = METODOS_RECEPCION_OPCIONES.filter((item) =>
    next.has(item),
  );
}

type SortingState = Array<{ id: string; desc: boolean }>;

const DEFAULT_SORT: SortingState = [{ id: "vendesASort", desc: true }];
const DEFAULT_SIM_SORT: SortingState = [{ id: "arsFinalSort", desc: true }];

function parseSorting(value: string): SortingState {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : DEFAULT_SORT;
  } catch {
    return DEFAULT_SORT;
  }
}

function sanitizeSorting(
  value: SortingState,
  simulating: boolean,
): SortingState {
  const next = value.filter((item) => {
    if (!item?.id) return false;
    if (item.id === "arsFinalSort") return simulating;
    return true;
  });
  return next.length ? next : simulating ? DEFAULT_SIM_SORT : DEFAULT_SORT;
}

const sorting = ref<SortingState>(
  sanitizeSorting(parseSorting(sortQuery.value), isSimulating.value),
);

const isXl = useMediaQuery("(min-width: 1280px)");

const columnVisibility = computed(() => ({
  arsFinalSort: isSimulating.value,
  // En lg las columnas secundarias se ocultan para que la tabla entre sin aplastarse.
  costoMantenimientoTarjetaSort: isXl.value,
  costoTarjetaSort: isXl.value,
  averageRating: isXl.value,
}));

watch(sortQuery, (value) => {
  const next = sanitizeSorting(parseSorting(value), isSimulating.value);
  if (JSON.stringify(next) !== JSON.stringify(sorting.value)) {
    sorting.value = next;
  }
});

watch(
  sorting,
  (value) => {
    const serialized = JSON.stringify(value ?? []);
    if (sortQuery.value !== serialized) {
      sortQuery.value = serialized;
    }
  },
  { deep: true },
);

function matchBooleanFilter(filter: string, value: boolean): boolean {
  return (
    filter === "all" ||
    (filter === "si" && value) ||
    (filter === "no" && !value)
  );
}

function normalizeText(value: string | null): string {
  if (!value) return "";
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

const filteredRows = computed(() => {
  const query = normalizeText(searchQuery.value);

  return simulatedRows.value.filter((row) => {
    if (!matchBooleanFilter(cuentaPropiaFilter.value, row.cuentaPropia)) {
      return false;
    }
    if (!matchBooleanFilter(inversionesFilter.value, row.inversiones)) {
      return false;
    }
    if (!matchBooleanFilter(tarjetaFilter.value, row.tarjetaUsa)) {
      return false;
    }
    if (metodosFilter.value.length > 0) {
      const rowMetodos = row.metodosRecepcion ?? [];
      if (!metodosFilter.value.every((metodo) => rowMetodos.includes(metodo))) {
        return false;
      }
    }
    if (!query) return true;

    return [
      row.displayName,
      row.monedaLabel,
      row.costoRecibirPagos,
      row.costoMantenimientoTarjeta,
      row.costoTarjeta,
      row.retiroArs,
      row.vendesALabel,
      ...(row.metodosRecepcion ?? []),
      ...Object.values(row.detalles ?? {}),
    ]
      .map((value) => normalizeText(value))
      .some((value) => value.includes(query));
  });
});

const sortedFilteredRows = computed(() => {
  const items = [...filteredRows.value];
  const sortDef = sorting.value[0];
  if (!sortDef) return items;

  const id = sortDef.id;
  const desc = sortDef.desc;

  return items.sort((a, b) => {
    let aVal: any = a[id as keyof RemesaRow];
    let bVal: any = b[id as keyof RemesaRow];

    if (typeof aVal === "string" && typeof bVal === "string") {
      return desc ? bVal.localeCompare(aVal) : aVal.localeCompare(bVal);
    }

    if (aVal == null)
      aVal = desc ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY;
    if (bVal == null)
      bVal = desc ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY;

    return desc ? bVal - aVal : aVal - bVal;
  });
});

const sortableColumns = computed(() => [
  ...(isSimulating.value
    ? [{ id: "arsFinalSort", label: "Te quedan", firstDesc: true }]
    : []),
  { id: "vendesASort", label: RATE_DISPLAY.bid.label, firstDesc: true },
  { id: "retiroArsSort", label: "Retiro ARS", firstDesc: false },
  { id: "costoRecibirPagosSort", label: "Recibir pagos", firstDesc: false },
  {
    id: "costoMantenimientoTarjetaSort",
    label: "Mant. tarjeta",
    firstDesc: false,
  },
  { id: "costoTarjetaSort", label: "Uso tarjeta", firstDesc: false },
  { id: "averageRating", label: "Rating", firstDesc: true },
  { id: "displayName", label: "Nombre", firstDesc: false },
]);

const activeSortColumn = ref(
  sortableColumns.value.find(
    (c) => c.id === (sorting.value[0]?.id ?? "vendesASort"),
  ) ?? sortableColumns.value[0]!,
);
const activeSortDesc = ref(sorting.value[0]?.desc ?? true);

watch(activeSortColumn, (col) => {
  if (sorting.value[0]?.id === col.id) return;
  const desc = col.firstDesc ?? false;
  activeSortDesc.value = desc;
  sorting.value = [{ id: col.id, desc }];
});

watch(activeSortDesc, (desc) => {
  if (sorting.value[0]) {
    sorting.value = [{ id: sorting.value[0].id, desc }];
  }
});

watch(sorting, (value) => {
  const col = value[0];
  if (col) {
    const found = sortableColumns.value.find((c) => c.id === col.id);
    if (found) activeSortColumn.value = found;
    activeSortDesc.value = col.desc;
  }
});

watch(isSimulating, (simulating) => {
  if (simulating) {
    sorting.value = [{ id: "arsFinalSort", desc: true }];
    return;
  }
  if (sorting.value[0]?.id === "arsFinalSort") {
    sorting.value = [{ id: "vendesASort", desc: true }];
  }
});

const columns = computed<TableColumn<SimulatedRemesaRow>[]>(() => [
  {
    accessorKey: "displayName",
    header: createSortableHeader("Plataforma"),
    cell: ({ row }) => renderProviderCell(row.original),
  },
  {
    accessorKey: "cuentaPropia",
    header: createSortableHeader("Propia", "Cuenta propia", true),
    cell: ({ row }) =>
      renderBooleanCell(
        row.original.cuentaPropia,
        getDetail(row.original.detalles, "cuentaPropia"),
      ),
  },
  {
    accessorKey: "inversiones",
    header: createSortableHeader("Invers.", "Inversiones", true),
    cell: ({ row }) =>
      renderBooleanCell(
        row.original.inversiones,
        getDetail(row.original.detalles, "inversiones"),
      ),
  },
  {
    accessorKey: "tarjetaUsa",
    header: createSortableHeader(
      "Tarjeta USA",
      "Tarjeta de Estados Unidos",
      true,
    ),
    cell: ({ row }) =>
      renderBooleanCell(
        row.original.tarjetaUsa,
        getDetail(row.original.detalles, "tarjetaUsa"),
      ),
  },
  {
    accessorKey: "metodosRecepcion",
    header: () =>
      withHeaderTooltip(
        h("span", { class: "text-xs font-semibold" }, "Recibe por"),
        "Métodos de recepción: ACH, Wire, SWIFT",
      ),
    cell: ({ row }) => {
      const metodos = row.original.metodosRecepcion;
      const detail = getDetail(row.original.detalles, "metodosRecepcion");
      if (!metodos?.length) {
        return h("div", { class: "flex items-center gap-1" }, [
          h("span", { class: "text-muted" }, "—"),
          detail ? renderDetailPopover(detail) : null,
        ]);
      }
      return h("div", { class: "flex flex-wrap items-center gap-1" }, [
        ...metodos.map((metodo) =>
          h(
            UBadge,
            { color: "neutral", variant: "soft", size: "sm", class: "font-medium" },
            { default: () => metodo },
          ),
        ),
        detail ? renderDetailPopover(detail) : null,
      ]);
    },
  },
  {
    accessorKey: "costoRecibirPagosSort",
    header: createSortableHeader("Recibir", "Costo por recibir pagos"),
    cell: ({ row }) =>
      renderCostCell(
        row.original.costoRecibirPagos,
        getDetail(row.original.detalles, "costoRecibirPagos"),
      ),
  },
  {
    accessorKey: "retiroArsSort",
    header: createSortableHeader("Retiro", "Costo de retiro en pesos"),
    cell: ({ row }) =>
      renderCostCell(
        row.original.retiroArs,
        getDetail(row.original.detalles, "retiroArs"),
      ),
  },
  {
    accessorKey: "vendesASort",
    header: createSortableHeader(RATE_DISPLAY.bid.label, undefined, true),
    cell: ({ row }) => renderVendesACell(row.original),
  },
  {
    accessorKey: "arsFinalSort",
    header: createSortableHeader("Te quedan", undefined, true),
    cell: ({ row }) => renderArsFinalCell(row.original),
  },
  {
    accessorKey: "costoMantenimientoTarjetaSort",
    header: createSortableHeader("Mant.", "Mantenimiento de tarjeta"),
    cell: ({ row }) =>
      renderCostCell(
        row.original.costoMantenimientoTarjeta,
        getDetail(row.original.detalles, "costoMantenimientoTarjeta"),
      ),
  },
  {
    accessorKey: "costoTarjetaSort",
    header: createSortableHeader("Uso", "Costo por uso de tarjeta"),
    cell: ({ row }) =>
      renderCostCell(
        row.original.costoTarjeta,
        getDetail(row.original.detalles, "costoTarjeta"),
      ),
  },
  {
    accessorKey: "averageRating",
    header: createSortableHeader("Rating", "Rating promedio", true),
    cell: ({ row }) =>
      h(
        "span",
        { class: "text-xs tabular-nums text-muted" },
        row.original.averageRatingLabel,
      ),
  },
]);
</script>

<template>
  <div class="space-y-4">
    <UCard
      :ui="{
        body: 'p-0!',
      }"
    >
      <template #header>
        <div class="space-y-3">
          <div
            class="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
          >
            <h2 class="text-lg font-semibold">Tabla comparativa</h2>
            <p class="text-xs text-muted sm:text-right">
              Fuente:
              <a
                href="https://argentinadatos.com"
                target="_blank"
                rel="noopener noreferrer"
                class="font-medium text-primary-600 hover:underline dark:text-primary-400"
              >
                ArgentinaDatos
              </a>
            </p>
          </div>
          <div class="grid gap-4 xl:grid-cols-[minmax(0,320px)_1fr]">
            <UFormField label="Buscar plataforma">
              <UInput
                v-model="searchQuery"
                icon="i-lucide-search"
                placeholder="ARQ, Wallbit, AstroPay..."
              />
            </UFormField>

            <div class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              <div class="space-y-2">
                <p
                  class="text-xs font-medium uppercase tracking-wide text-muted"
                >
                  Cuenta propia
                </p>
                <div class="flex flex-wrap gap-2">
                  <UButton
                    v-for="option in ['all', 'si', 'no']"
                    :key="`propia-${option}`"
                    size="sm"
                    :color="
                      cuentaPropiaFilter === option ? 'neutral' : 'neutral'
                    "
                    :variant="
                      cuentaPropiaFilter === option ? 'soft' : 'outline'
                    "
                    @click="cuentaPropiaFilter = option"
                  >
                    {{
                      option === "all" ? "Todas" : option === "si" ? "Sí" : "No"
                    }}
                  </UButton>
                </div>
              </div>

              <div class="space-y-2">
                <p
                  class="text-xs font-medium uppercase tracking-wide text-muted"
                >
                  Inversiones
                </p>
                <div class="flex flex-wrap gap-2">
                  <UButton
                    v-for="option in ['all', 'si', 'no']"
                    :key="`inv-${option}`"
                    size="sm"
                    color="neutral"
                    :variant="inversionesFilter === option ? 'soft' : 'outline'"
                    @click="inversionesFilter = option"
                  >
                    {{
                      option === "all" ? "Todas" : option === "si" ? "Sí" : "No"
                    }}
                  </UButton>
                </div>
              </div>

              <div class="space-y-2">
                <p
                  class="text-xs font-medium uppercase tracking-wide text-muted"
                >
                  Tarjeta EEUU
                </p>
                <div class="flex flex-wrap gap-2">
                  <UButton
                    v-for="option in ['all', 'si', 'no']"
                    :key="`tarjeta-${option}`"
                    size="sm"
                    :color="tarjetaFilter === option ? 'neutral' : 'neutral'"
                    :variant="tarjetaFilter === option ? 'soft' : 'outline'"
                    @click="tarjetaFilter = option"
                  >
                    {{
                      option === "all" ? "Todas" : option === "si" ? "Sí" : "No"
                    }}
                  </UButton>
                </div>
              </div>
            </div>
          </div>
          <div class="space-y-2">
            <p class="text-xs font-medium uppercase tracking-wide text-muted">
              Recibe por
              <span class="ml-1 font-normal normal-case tracking-normal opacity-70">
                (todas las seleccionadas)
              </span>
            </p>
            <div class="flex flex-wrap gap-2">
              <UButton
                v-for="metodo in METODOS_RECEPCION_OPCIONES"
                :key="`metodo-${metodo}`"
                size="sm"
                color="neutral"
                :variant="metodosFilter.includes(metodo) ? 'soft' : 'outline'"
                @click="toggleMetodoFilter(metodo)"
              >
                {{ metodo }}
              </UButton>
            </div>
          </div>
          <p class="text-xs text-muted">
            <strong>{{ RATE_DISPLAY.bid.label }}</strong> es el precio de venta
            del dólar en vivo. Si hay aclaraciones, aparecen como
            <strong>Detalle</strong> en la celda.
          </p>
          <RemesasSimulator />
        </div>
      </template>

      <UAlert
        v-if="filteredRows.length === 0"
        color="warning"
        variant="soft"
        title="Sin resultados"
        description="Probá aflojar algún filtro o limpiar la búsqueda."
        class="m-4"
      />

      <div class="space-y-4 p-2 lg:hidden">
        <div class="flex items-center gap-3">
          <USelect
            v-model="activeSortColumn"
            :items="sortableColumns"
            value-key="id"
            label-key="label"
            placeholder="Ordenar por"
            aria-label="Ordenar por"
            size="sm"
            class="min-w-0 flex-1"
          />
          <UButton
            size="sm"
            color="neutral"
            variant="outline"
            :icon="
              activeSortDesc
                ? 'i-lucide-arrow-down-narrow-wide'
                : 'i-lucide-arrow-up-narrow-wide'
            "
            :aria-label="
              activeSortDesc
                ? 'Orden descendente, cambiar a ascendente'
                : 'Orden ascendente, cambiar a descendente'
            "
            @click="activeSortDesc = !activeSortDesc"
          />
        </div>

        <div class="space-y-3">
          <div
            v-for="row in sortedFilteredRows"
            :key="row.compania"
            class="rounded-xl border border-default bg-default p-4"
          >
            <div class="mb-3 flex items-center gap-3">
              <a
                v-if="row.providerUrl"
                :href="row.providerUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="group -m-1 flex min-w-0 flex-1 items-center gap-3 rounded-lg p-1 transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-800/50"
                v-bind="outboundClickHandlers(() => handleProviderClick(row))"
              >
                <img
                  v-if="row.logo"
                  :src="row.logo"
                  :alt="`${row.displayName} logo`"
                  class="size-10 rounded-full object-contain"
                  loading="lazy"
                />
                <div
                  v-else
                  class="flex size-10 items-center justify-center rounded-full bg-neutral-100 text-xs font-bold text-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
                >
                  {{ row.initials }}
                </div>
                <div class="min-w-0">
                  <p
                    class="font-medium text-neutral-600 group-hover:underline dark:text-neutral-400"
                  >
                    {{ row.displayName }}
                  </p>
                </div>
              </a>
              <template v-else>
                <img
                  v-if="row.logo"
                  :src="row.logo"
                  :alt="`${row.displayName} logo`"
                  class="size-10 rounded-full object-contain"
                  loading="lazy"
                />
                <div
                  v-else
                  class="flex size-10 items-center justify-center rounded-full bg-neutral-100 text-xs font-bold text-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
                >
                  {{ row.initials }}
                </div>
                <div>
                  <p class="font-medium">{{ row.displayName }}</p>
                </div>
              </template>
              <div class="ml-auto shrink-0">
                <UBadge color="neutral" variant="outline" size="sm">
                  {{ row.averageRatingLabel }}
                </UBadge>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-2 text-sm">
              <div
                class="flex items-center rounded-lg bg-elevated px-2.5 py-1.5"
              >
                <span class="text-muted">Cuenta propia</span>
                <span class="ml-auto" />
                <UBadge
                  :color="row.cuentaPropia ? 'success' : 'error'"
                  variant="soft"
                  size="sm"
                >
                  {{ row.cuentaPropiaLabel }}
                </UBadge>
              </div>
              <div
                class="flex items-center rounded-lg bg-elevated px-2.5 py-1.5"
              >
                <span class="text-muted">Inversiones</span>
                <span class="ml-auto" />
                <UBadge
                  :color="row.inversiones ? 'success' : 'error'"
                  variant="soft"
                  size="sm"
                >
                  {{ row.inversionesLabel }}
                </UBadge>
              </div>
              <div
                class="flex items-center rounded-lg bg-elevated px-2.5 py-1.5"
              >
                <span class="text-muted">Tarjeta EEUU</span>
                <span class="ml-auto" />
                <UBadge
                  :color="row.tarjetaUsa ? 'success' : 'error'"
                  variant="soft"
                  size="sm"
                >
                  {{ row.tarjetaUsaLabel }}
                </UBadge>
              </div>
              <div
                class="col-span-2 flex items-center rounded-lg bg-elevated px-2.5 py-1.5"
              >
                <span class="text-muted">Recibe por</span>
                <span class="ml-auto" />
                <div class="flex flex-wrap justify-end gap-1">
                  <template v-if="row.metodosRecepcion?.length">
                    <UBadge
                      v-for="metodo in row.metodosRecepcion"
                      :key="metodo"
                      color="neutral"
                      variant="soft"
                      size="sm"
                    >
                      {{ metodo }}
                    </UBadge>
                  </template>
                  <span v-else class="text-muted">—</span>
                </div>
              </div>
              <div
                class="flex items-center rounded-lg bg-elevated px-2.5 py-1.5"
              >
                <span class="text-muted">Recibir pagos</span>
                <span class="ml-auto" />
                <UBadge
                  :color="row.zeroReceiveCost ? 'success' : 'error'"
                  variant="soft"
                  size="sm"
                >
                  {{ row.costoRecibirPagos ?? "N/A" }}
                </UBadge>
              </div>
              <div
                class="flex items-center rounded-lg bg-elevated px-2.5 py-1.5"
              >
                <span class="text-muted">Retiro ARS</span>
                <span class="ml-auto" />
                <UBadge
                  :color="row.zeroArsWithdrawal ? 'success' : 'error'"
                  variant="soft"
                  size="sm"
                >
                  {{ row.retiroArs ?? "N/A" }}
                </UBadge>
              </div>
              <div
                class="flex items-center rounded-lg bg-elevated px-2.5 py-1.5"
              >
                <span class="text-muted">{{ RATE_DISPLAY.bid.label }}</span>
                <span class="ml-auto" />
                <NuxtLink
                  v-if="row.vendesA != null && row.vendesAPath"
                  :to="row.vendesAPath"
                  class="font-mono text-xs font-semibold hover:underline"
                  :class="[
                    RATE_DISPLAY.bid.textClass,
                    RATE_DISPLAY.bid.darkTextClass,
                  ]"
                >
                  {{ row.vendesALabel }}
                </NuxtLink>
                <span
                  v-else
                  class="text-xs"
                  :class="
                    row.vendesA == null
                      ? 'text-muted'
                      : [
                          RATE_DISPLAY.bid.textClass,
                          RATE_DISPLAY.bid.darkTextClass,
                        ]
                  "
                >
                  {{ row.vendesALabel }}
                </span>
              </div>
              <div
                v-if="isSimulating"
                class="flex items-center rounded-lg bg-elevated px-2.5 py-1.5"
              >
                <span class="text-muted">Te quedan</span>
                <span class="ml-auto" />
                <span
                  class="font-mono text-xs font-semibold tabular-nums text-green-800 dark:text-green-300"
                >
                  {{
                    row.arsFinal != null ? formatArsAmount(row.arsFinal) : "—"
                  }}
                </span>
              </div>
              <div
                class="flex items-center rounded-lg bg-elevated px-2.5 py-1.5"
              >
                <span class="text-muted">Mant. tarjeta</span>
                <span class="ml-auto" />
                <UBadge color="neutral" variant="soft" size="sm">
                  {{ row.costoMantenimientoTarjeta ?? "N/A" }}
                </UBadge>
              </div>
              <div
                class="flex items-center rounded-lg bg-elevated px-2.5 py-1.5"
              >
                <span class="text-muted">Uso tarjeta</span>
                <span class="ml-auto" />
                <UBadge color="neutral" variant="soft" size="sm">
                  {{ row.costoTarjeta ?? "N/A" }}
                </UBadge>
              </div>
            </div>
          </div>
        </div>

        <div
          v-if="sortedFilteredRows.length === 0"
          class="py-10 text-center text-sm text-muted"
        >
          No hay plataformas que coincidan con los filtros actuales.
        </div>
      </div>
    </UCard>

    <div
      class="hidden max-w-full overflow-clip rounded-lg bg-default ring ring-default lg:block"
    >
      <UTable
        v-model:sorting="sorting"
        sticky="header"
        :data="filteredRows"
        :columns="columns"
        :column-visibility="columnVisibility"
        :ui="{
          root: 'overflow-visible',
          base: 'w-full min-w-0',
          thead:
            'sticky top-(--ui-header-height) z-20 border-b border-default bg-default/75 backdrop-blur',
          th: 'px-1.5 py-1 text-xs',
          td: 'px-1.5 py-2 text-xs whitespace-nowrap',
        }"
      >
        <template #empty>
          <div class="py-10 text-center text-sm text-muted">
            No hay plataformas que coincidan con los filtros actuales.
          </div>
        </template>
      </UTable>
    </div>
  </div>
</template>
