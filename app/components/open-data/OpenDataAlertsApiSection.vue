<script setup lang="ts">
import OpenDataKpiCard, {
  type OpenDataKpi,
} from "~/components/open-data/OpenDataKpiCard.vue";
import OpenDataLoading from "~/components/open-data/OpenDataLoading.vue";
import OpenDataRankedList, {
  type OpenDataRankedItem,
} from "~/components/open-data/OpenDataRankedList.vue";
import { useOpenDataAlertsApi } from "~/composables/useOpenDataAnalytics";
import {
  ALERTS_METRICS,
  alertsForPeriod,
  alertsSeries,
  alertsValueLabel,
  hasAlertsData,
  pushCampaignLabel,
  unregisteredAlertsParams,
  type AlertsBreakdownRow,
  type AlertsMetric,
} from "~/lib/open-data-alerts";
import {
  deltaLabel,
  KPI_COLORS,
  kpiTrend,
  periodDelta,
} from "~/lib/open-data-kpi-trends";
import type { OpenDataPeriod } from "~/lib/open-data-periods";

const props = defineProps<{
  /** Global dashboard period (`?periodo=`). */
  period: OpenDataPeriod;
}>();

const { data, loading } = useOpenDataAlertsApi();

/** Scroll offset for anchors: below the sticky header on mobile, inside the panel on desktop. */
const ANCHOR = "scroll-mt-32 lg:scroll-mt-4";

const numberFormat = new Intl.NumberFormat("es-AR");
const percentFormat = new Intl.NumberFormat("es-AR", {
  style: "percent",
  maximumFractionDigits: 1,
});
const formatNumber = (value: number) => numberFormat.format(value);

const hasData = computed(() => hasAlertsData(data.value));
const current = computed(() => alertsForPeriod(data.value, props.period));

function trend(metric: AlertsMetric, noun: string) {
  return kpiTrend(
    alertsSeries(props.period, current.value, data.value?.daily ?? [], metric),
    noun,
    formatNumber,
  );
}

const pushKpis = computed<OpenDataKpi[]>(() => {
  const window = current.value;
  if (!window) return [];
  const p = props.period;
  const vs = deltaLabel(p);
  const previous = window.previous;
  const { push } = window;
  return [
    {
      label: "Envíos",
      value: formatNumber(push.deliveries),
      hint: "Un envío por destinatario y alerta",
      icon: "i-lucide-send",
      color: KPI_COLORS.clicks,
      trend: trend(ALERTS_METRICS.deliveries, "Envíos"),
      delta: periodDelta(p, push.deliveries, previous?.push_deliveries),
      deltaLabel: vs,
    },
    {
      label: "Entregados",
      value: push.sent == null ? "—" : formatNumber(push.sent),
      hint:
        push.sent == null
          ? "Falta registrar el resultado en GA"
          : push.deliveries > 0
            ? `${percentFormat.format(push.sent / push.deliveries)} de los envíos`
            : "Envíos aceptados por el navegador",
      icon: "i-lucide-check-check",
      color: KPI_COLORS.providers,
      delta: periodDelta(p, push.sent, previous?.push_sent),
      deltaLabel: vs,
    },
    {
      label: "Sesiones desde push",
      value: formatNumber(push.sessions),
      hint: `${formatNumber(push.users)} ${push.users === 1 ? "usuario" : "usuarios"}`,
      icon: "i-lucide-bell-ring",
      color: KPI_COLORS.sessions,
      trend: trend(ALERTS_METRICS.pushSessions, "Sesiones desde push"),
      delta: periodDelta(p, push.sessions, previous?.push_sessions),
      deltaLabel: vs,
    },
    {
      label: "Tasa de clics",
      value:
        push.click_through_rate == null
          ? "—"
          : percentFormat.format(push.click_through_rate),
      hint:
        push.click_through_basis === "deliveries"
          ? "Sesiones / envíos (todos)"
          : "Sesiones / envíos entregados",
      icon: "i-lucide-mouse-pointer-click",
      color: KPI_COLORS.ratio,
      delta: periodDelta(
        p,
        push.click_through_rate,
        previous?.click_through_rate,
      ),
      deltaLabel: vs,
    },
  ];
});

const apiKpis = computed<OpenDataKpi[]>(() => {
  const window = current.value;
  if (!window) return [];
  const p = props.period;
  return [
    {
      label: "Requests",
      value: formatNumber(window.api.requests),
      hint: "Desde la CLI y el MCP",
      icon: "i-lucide-terminal",
      color: KPI_COLORS.users,
      trend: trend(ALERTS_METRICS.apiRequests, "Requests"),
      delta: periodDelta(p, window.api.requests, window.previous?.api_requests),
      deltaLabel: deltaLabel(p),
    },
  ];
});

function rankedItems(
  rows: AlertsBreakdownRow[] | null | undefined,
  param: string,
  limit = 8,
): OpenDataRankedItem[] {
  return (rows ?? []).slice(0, limit).map((row) => ({
    key: `${row.type ?? ""}:${row.value}`,
    label:
      param === "client_version"
        ? `${alertsValueLabel("client", row.type ?? "")} ${row.value}`
        : alertsValueLabel(param, row.value),
    value: row.count,
  }));
}

const pushBreakdowns = computed(() => {
  const push = current.value?.push;
  return [
    {
      key: "campaign-sessions",
      title: "Sesiones por campaña",
      items: (push?.sessions_by_campaign ?? []).slice(0, 8).map((row) => ({
        key: row.campaign,
        label: pushCampaignLabel(row.campaign),
        value: row.sessions,
      })),
      registered: true,
    },
    {
      key: "outcome",
      title: "Envíos por resultado",
      items: rankedItems(push?.by_outcome, "outcome"),
      registered: push?.by_outcome != null,
    },
    {
      key: "currency",
      title: "Envíos por moneda",
      items: rankedItems(push?.by_currency, "currency"),
      registered: push?.by_currency != null,
    },
  ];
});

const apiBreakdowns = computed(() => {
  const api = current.value?.api;
  return [
    {
      key: "client",
      title: "Por cliente",
      items: rankedItems(api?.by_client, "client"),
      registered: api?.by_client != null,
    },
    {
      key: "version",
      title: "Por versión",
      items: rankedItems(api?.by_client_version, "client_version"),
      registered: api?.by_client_version != null,
    },
    {
      key: "endpoint",
      title: "Por endpoint",
      items: rankedItems(api?.by_endpoint, "endpoint"),
      registered: api?.by_endpoint != null,
    },
    {
      key: "status",
      title: "Por estado",
      items: rankedItems(api?.by_status_class, "status_class"),
      registered: api?.by_status_class != null,
    },
  ];
});

const pending = computed(() => unregisteredAlertsParams(data.value));
</script>

<template>
  <section class="space-y-4" aria-labelledby="alertas-push">
    <div class="min-w-0">
      <h2
        id="alertas-push"
        class="text-xl font-semibold text-highlighted"
        :class="ANCHOR"
      >
        Alertas y API
      </h2>
      <p class="text-sm text-muted">
        Cuántas alertas push del Top 3 se enviaron, cuántas visitas abrieron una
        notificación y cuántas consultas recibe la API desde la CLI y el MCP.
        Son envíos y requests, no personas.
      </p>
    </div>

    <OpenDataLoading v-if="loading && !data" />

    <UCard v-else-if="!hasData || !current">
      <div class="flex flex-col items-center gap-2 py-6 text-center">
        <UIcon name="i-lucide-bell-ring" class="size-8 text-muted" />
        <p class="text-sm font-medium text-highlighted">Todavía no hay datos</p>
        <p class="max-w-md text-sm text-muted">
          Se empiezan a medir desde diciembre de 2026. Los envíos de alertas y
          las consultas a la API van a aparecer acá con la sincronización
          diaria.
        </p>
      </div>
    </UCard>

    <template v-else>
      <UCard>
        <template #header>
          <div>
            <h3 class="text-base font-semibold">Alertas push del Top 3</h3>
            <p class="text-sm text-muted">
              Envíos del servidor (uno por destinatario y alerta) y sesiones
              abiertas al tocar una notificación.
            </p>
          </div>
        </template>
        <div class="space-y-4">
          <div class="grid grid-cols-2 gap-2 lg:grid-cols-4">
            <OpenDataKpiCard
              v-for="kpi in pushKpis"
              :key="kpi.label"
              :kpi="kpi"
            />
          </div>
          <div class="grid gap-4 md:grid-cols-3">
            <div
              v-for="breakdown in pushBreakdowns"
              :key="breakdown.key"
              class="space-y-2"
            >
              <p class="text-sm font-medium text-highlighted">
                {{ breakdown.title }}
              </p>
              <OpenDataRankedList
                v-if="breakdown.items.length"
                :items="breakdown.items"
                :label="breakdown.title"
                plain
              />
              <p v-else class="text-xs text-muted">
                {{
                  breakdown.registered
                    ? "Sin datos en el período."
                    : "Disponible cuando se registre el parámetro en GA."
                }}
              </p>
            </div>
          </div>
        </div>
      </UCard>

      <UCard id="uso-api" :class="ANCHOR">
        <template #header>
          <div>
            <h3 class="text-base font-semibold">API desde la CLI y el MCP</h3>
            <p class="text-sm text-muted">
              Requests a api.comparadolar.ar que se identifican como
              <code>comparadolar-cli</code> o <code>comparadolar-mcp</code>. No
              incluye el sitio ni otros clientes.
            </p>
          </div>
        </template>
        <div class="space-y-4">
          <div class="grid grid-cols-2 gap-2 lg:grid-cols-4">
            <OpenDataKpiCard
              v-for="kpi in apiKpis"
              :key="kpi.label"
              :kpi="kpi"
            />
          </div>
          <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div
              v-for="breakdown in apiBreakdowns"
              :key="breakdown.key"
              class="space-y-2"
            >
              <p class="text-sm font-medium text-highlighted">
                {{ breakdown.title }}
              </p>
              <OpenDataRankedList
                v-if="breakdown.items.length"
                :items="breakdown.items"
                :label="breakdown.title"
                plain
              />
              <p v-else class="text-xs text-muted">
                {{
                  breakdown.registered
                    ? "Sin datos en el período."
                    : "Disponible cuando se registre el parámetro en GA."
                }}
              </p>
            </div>
          </div>
        </div>
      </UCard>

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
