/**
 * Types and helpers for the public `alerts-api.json` (`scripts/analytics-alerts.ts`): Top 3
 * push deliveries, sessions opened from a notification and CLI/MCP API requests per period.
 * Breakdowns are null until their parameter is registered as a custom dimension in GA4.
 */
import {
  completeMonths,
  ymdDays,
  type KpiSeries,
  type SparkPoint,
} from "./open-data-kpi-trends";
import { pickWindow, type OpenDataPeriod } from "./open-data-periods";
import { trafficSectionLabel } from "./traffic-sections";

export interface AlertsBreakdownRow {
  value: string;
  type?: string;
  count: number;
}

export interface PushCampaignSessions {
  campaign: string;
  sessions: number;
  users: number;
}

export interface AlertsPush {
  deliveries: number;
  sent: number | null;
  by_outcome: AlertsBreakdownRow[] | null;
  by_currency: AlertsBreakdownRow[] | null;
  by_campaign: AlertsBreakdownRow[] | null;
  sessions: number;
  users: number;
  sessions_by_campaign: PushCampaignSessions[];
  click_through_rate: number | null;
  click_through_basis: "sent" | "deliveries" | null;
}

export interface AlertsApi {
  requests: number;
  by_client: AlertsBreakdownRow[] | null;
  by_client_version: AlertsBreakdownRow[] | null;
  by_endpoint: AlertsBreakdownRow[] | null;
  by_status_class: AlertsBreakdownRow[] | null;
}

export interface AlertsPreviousTotals {
  start_date: string;
  end_date: string;
  push_deliveries: number;
  push_sent: number | null;
  push_sessions: number;
  push_users: number;
  click_through_rate: number | null;
  api_requests: number;
}

export interface AlertsWindow {
  key?: OpenDataPeriod;
  label?: string;
  start_date: string;
  end_date: string;
  push: AlertsPush;
  api: AlertsApi;
  previous?: AlertsPreviousTotals | null;
}

export interface AlertsDailyRow {
  date: string;
  push_deliveries: number;
  push_sessions: number;
  api_requests: number;
}

export interface AlertsApiFile extends AlertsWindow {
  windows?: Partial<Record<OpenDataPeriod, AlertsWindow>>;
  daily?: AlertsDailyRow[];
  dimensions?: Record<string, boolean>;
  generated_at?: string;
}

export function alertsForPeriod(
  file: AlertsApiFile | null | undefined,
  period: OpenDataPeriod,
): AlertsWindow | null {
  return pickWindow<AlertsWindow>(file, period);
}

/** True once any period has a delivery, a push session or an API request. */
export function hasAlertsData(file: AlertsApiFile | null | undefined): boolean {
  if (!file) return false;
  const windows = [file, ...Object.values(file.windows ?? {})];
  return (
    windows.some(
      (window) =>
        (window?.push?.deliveries ?? 0) > 0 ||
        (window?.push?.sessions ?? 0) > 0 ||
        (window?.api?.requests ?? 0) > 0,
    ) ||
    (file.daily ?? []).some(
      (row) => row.push_deliveries + row.push_sessions + row.api_requests > 0,
    )
  );
}

export type AlertsMetric = (row: AlertsDailyRow) => number;

/**
 * Sparkline series of a period: one point per day of the window (zero-filled). "all" uses
 * complete months once there are at least two, and days before that (measured since
 * December 2026).
 */
export function alertsSeries(
  period: OpenDataPeriod,
  window: { start_date: string; end_date: string } | null | undefined,
  daily: readonly AlertsDailyRow[],
  metric: AlertsMetric,
): KpiSeries | null {
  if (!window || !daily.length) return null;
  const byDay = new Map(daily.map((row) => [row.date, row]));
  const range =
    period === "all"
      ? { start_date: daily[0]!.date, end_date: window.end_date }
      : window;
  if (period === "all") {
    const months = completeMonths(range);
    if (months.length >= 2) {
      const totals = new Map<string, number>();
      for (const row of daily) {
        const month = row.date.slice(0, 6);
        totals.set(month, (totals.get(month) ?? 0) + metric(row));
      }
      return {
        granularity: "month",
        points: months.map(
          (key): SparkPoint => ({ key, value: totals.get(key) ?? 0 }),
        ),
      };
    }
  }
  return {
    granularity: "day",
    points: ymdDays(range).map((key) => {
      const row = byDay.get(key);
      return { key, value: row ? metric(row) : 0 };
    }),
  };
}

export const ALERTS_METRICS = {
  deliveries: (row) => row.push_deliveries,
  pushSessions: (row) => row.push_sessions,
  apiRequests: (row) => row.api_requests,
} satisfies Record<string, AlertsMetric>;

const VALUE_LABELS: Record<string, Record<string, string>> = {
  outcome: { sent: "Enviada", failed: "Falló", expired: "Suscripción vencida" },
  campaign: { top3: "Top 3", test: "Prueba" },
  client: { cli: "CLI", mcp: "MCP" },
  status_class: {
    "2xx": "2xx · OK",
    "3xx": "3xx · Redirección",
    "4xx": "4xx · Error del cliente",
    "5xx": "5xx · Error del servidor",
  },
};

/** Human label of a parameter value; `currency` values reuse the section labels. */
export function alertsValueLabel(param: string, value: string): string {
  if (value === "(not set)" || !value) return "Sin dato";
  if (param === "currency" || param === "quote_currency")
    return trafficSectionLabel(value);
  return VALUE_LABELS[param]?.[value] ?? value;
}

/** `top3-usd` → `Top 3 · Dólar`; other campaign names are shown as they are. */
export function pushCampaignLabel(campaign: string): string {
  if (!campaign || campaign === "(not set)") return "Sin dato";
  const match = /^top3-(.+)$/.exec(campaign);
  return match ? `Top 3 · ${trafficSectionLabel(match[1]!)}` : campaign;
}

export function unregisteredAlertsParams(
  file: AlertsApiFile | null | undefined,
): string[] {
  return Object.entries(file?.dimensions ?? {})
    .filter(([, registered]) => !registered)
    .map(([param]) => param);
}
