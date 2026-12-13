/**
 * Top 3 push alerts and CLI/MCP API usage for the public `alerts-api.json`.
 *
 * Both event families are sent server-side by api.comparadolar.ar through the GA4 Measurement
 * Protocol (with a comparadolar.ar `page_location`, so the production hostname filter keeps
 * them):
 *   - `push_delivery`: one per recipient per send. Params `outcome` (sent|failed|expired),
 *     `quote_currency`, `campaign` (top3|test).
 *   - `api_request`: only CLI/MCP requests. Params `client` (cli|mcp), `client_version`,
 *     `endpoint` (route template, e.g. /usd), `status_class` (2xx…).
 *
 * Totals only need `eventName`. Breakdowns by parameter use `customEvent:<param>` and stay
 * `null` until the parameter is registered as an event-scoped custom dimension (same probe as
 * `interactions.json`). Push clicks are measured as sessions whose source is `push` (the
 * service worker adds `utm_source=push&utm_campaign=<tag>` to the opened URL).
 */
import {
  dimensionValue,
  metricNumber,
  runReportRows,
  type ReportClient,
} from "./analytics-ga";
import {
  fetchEventBreakdown,
  type BreakdownValue,
  type createDimensionProbe,
  type EventBreakdownQuery,
} from "./analytics-interactions";
import { compactDate, type DateWindow } from "./traffic-report";

export const ALERTS_API_EVENTS = {
  pushDelivery: "push_delivery",
  apiRequest: "api_request",
} as const;

export const ALERTS_API_EVENT_NAMES = Object.values(ALERTS_API_EVENTS);

/** `sessionSource` set by the service worker on notification clicks. */
export const PUSH_SESSION_SOURCE = "push";

export type AlertsBreakdownKey =
  | "push_outcome"
  | "push_currency"
  | "push_campaign"
  | "api_client"
  | "api_client_version"
  | "api_endpoint"
  | "api_status_class";

export const ALERTS_API_BREAKDOWNS: ReadonlyArray<
  EventBreakdownQuery & { key: AlertsBreakdownKey }
> = [
  { key: "push_outcome", event: "push_delivery", param: "outcome", limit: 10 },
  {
    key: "push_currency",
    event: "push_delivery",
    param: "quote_currency",
    limit: 10,
  },
  {
    key: "push_campaign",
    event: "push_delivery",
    param: "campaign",
    limit: 10,
  },
  { key: "api_client", event: "api_request", param: "client", limit: 10 },
  {
    key: "api_client_version",
    event: "api_request",
    param: "client_version",
    typeParam: "client",
    limit: 20,
  },
  { key: "api_endpoint", event: "api_request", param: "endpoint", limit: 20 },
  {
    key: "api_status_class",
    event: "api_request",
    param: "status_class",
    limit: 10,
  },
];

/** Every parameter used by the breakdowns, i.e. what to register as custom dimensions. */
export const ALERTS_API_PARAMS = [
  ...new Set(
    ALERTS_API_BREAKDOWNS.flatMap((spec) => [
      spec.param,
      ...(spec.typeParam ? [spec.typeParam] : []),
    ]),
  ),
];

export type AlertsBreakdowns = ReadonlyMap<
  AlertsBreakdownKey,
  BreakdownValue[] | null
>;

export interface PushSessions {
  sessions: number;
  users: number;
}

export interface PushCampaignSessions extends PushSessions {
  campaign: string;
}

export interface AlertsWindowInput {
  /** eventName → eventCount. */
  counts: ReadonlyMap<string, number>;
  breakdowns: AlertsBreakdowns;
  pushSessions: PushSessions;
  pushCampaigns: readonly PushCampaignSessions[];
}

export interface AlertsWindowPayload {
  push: {
    /** Delivery attempts (one per recipient per send), not people. */
    deliveries: number;
    /** Deliveries with outcome `sent`; null while `outcome` is not registered. */
    sent: number | null;
    by_outcome: BreakdownValue[] | null;
    by_currency: BreakdownValue[] | null;
    by_campaign: BreakdownValue[] | null;
    sessions: number;
    users: number;
    sessions_by_campaign: PushCampaignSessions[];
    /** Push sessions ÷ sent deliveries (÷ all deliveries while `outcome` is unregistered). */
    click_through_rate: number | null;
    click_through_basis: "sent" | "deliveries" | null;
  };
  api: {
    /** CLI/MCP requests, not people. */
    requests: number;
    by_client: BreakdownValue[] | null;
    by_client_version: BreakdownValue[] | null;
    by_endpoint: BreakdownValue[] | null;
    by_status_class: BreakdownValue[] | null;
  };
}

function sortedBreakdown(
  rows: BreakdownValue[] | null | undefined,
): BreakdownValue[] | null {
  return rows ? [...rows].sort((a, b) => b.count - a.count) : null;
}

export function ratio(numerator: number, denominator: number): number | null {
  return denominator > 0
    ? Math.round((numerator / denominator) * 10_000) / 10_000
    : null;
}

/** Click-through: push sessions over sent deliveries, or over all deliveries as fallback. */
export function clickThrough(
  sessions: number,
  deliveries: number,
  sent: number | null,
): Pick<
  AlertsWindowPayload["push"],
  "click_through_rate" | "click_through_basis"
> {
  if (sent != null)
    return {
      click_through_rate: ratio(sessions, sent),
      click_through_basis: sent > 0 ? "sent" : null,
    };
  return {
    click_through_rate: ratio(sessions, deliveries),
    click_through_basis: deliveries > 0 ? "deliveries" : null,
  };
}

export function buildAlertsWindow(
  input: AlertsWindowInput,
): AlertsWindowPayload {
  const get = (key: AlertsBreakdownKey) =>
    sortedBreakdown(input.breakdowns.get(key));
  const deliveries = input.counts.get(ALERTS_API_EVENTS.pushDelivery) ?? 0;
  const byOutcome = get("push_outcome");
  const sent = byOutcome
    ? byOutcome
        .filter((row) => row.value === "sent")
        .reduce((sum, row) => sum + row.count, 0)
    : null;
  const { sessions, users } = input.pushSessions;
  return {
    push: {
      deliveries,
      sent,
      by_outcome: byOutcome,
      by_currency: get("push_currency"),
      by_campaign: get("push_campaign"),
      sessions,
      users,
      sessions_by_campaign: [...input.pushCampaigns].sort(
        (a, b) => b.sessions - a.sessions,
      ),
      ...clickThrough(sessions, deliveries, sent),
    },
    api: {
      requests: input.counts.get(ALERTS_API_EVENTS.apiRequest) ?? 0,
      by_client: get("api_client"),
      by_client_version: get("api_client_version"),
      by_endpoint: get("api_endpoint"),
      by_status_class: get("api_status_class"),
    },
  };
}

/** Headline numbers of a window, used as the "previous period" of the dashboard deltas. */
export function alertsTotals(payload: AlertsWindowPayload) {
  return {
    push_deliveries: payload.push.deliveries,
    push_sent: payload.push.sent,
    push_sessions: payload.push.sessions,
    push_users: payload.push.users,
    click_through_rate: payload.push.click_through_rate,
    api_requests: payload.api.requests,
  };
}

export interface AlertsDailyRow {
  /** `YYYYMMDD`, like traffic-daily.json. */
  date: string;
  push_deliveries: number;
  push_sessions: number;
  api_requests: number;
}

function addDay(ymd: string): string {
  const date = new Date(
    Date.UTC(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6, 8) + 1),
  );
  return date.toISOString().slice(0, 10).replaceAll("-", "");
}

/**
 * Zero-filled daily series from the first day with any push/API data to `endDate` (ISO).
 * Empty when there is no data at all, so the dashboard shows its empty state.
 */
export function buildAlertsDaily(
  eventRows: ReadonlyArray<{ date: string; event: string; count: number }>,
  sessionRows: ReadonlyArray<{ date: string; sessions: number }>,
  endDate: string,
): AlertsDailyRow[] {
  const byDate = new Map<string, AlertsDailyRow>();
  const row = (date: string) => {
    let entry = byDate.get(date);
    if (!entry) {
      entry = { date, push_deliveries: 0, push_sessions: 0, api_requests: 0 };
      byDate.set(date, entry);
    }
    return entry;
  };
  for (const item of eventRows) {
    if (!/^\d{8}$/.test(item.date) || item.count <= 0) continue;
    if (item.event === ALERTS_API_EVENTS.pushDelivery)
      row(item.date).push_deliveries += item.count;
    else if (item.event === ALERTS_API_EVENTS.apiRequest)
      row(item.date).api_requests += item.count;
  }
  for (const item of sessionRows) {
    if (!/^\d{8}$/.test(item.date) || item.sessions <= 0) continue;
    row(item.date).push_sessions += item.sessions;
  }
  const first = [...byDate.keys()].sort()[0];
  const last = compactDate(endDate);
  if (!first) return [];
  const series: AlertsDailyRow[] = [];
  for (let date = first; date <= last; date = addDay(date)) {
    series.push(
      byDate.get(date) ?? {
        date,
        push_deliveries: 0,
        push_sessions: 0,
        api_requests: 0,
      },
    );
  }
  return series;
}

// ---------------------------------------------------------------------------
// GA queries
// ---------------------------------------------------------------------------

const EVENT_FILTER = {
  filter: {
    fieldName: "eventName",
    inListFilter: { values: [...ALERTS_API_EVENT_NAMES] },
  },
};

const PUSH_SOURCE_FILTER = {
  filter: {
    fieldName: "sessionSource",
    stringFilter: { value: PUSH_SESSION_SOURCE },
  },
};

async function fetchEventCounts(
  client: ReportClient,
  property: string,
  window: DateWindow,
): Promise<Map<string, number>> {
  const rows = await runReportRows(client, {
    property,
    dateRanges: [{ startDate: window.startDate, endDate: window.endDate }],
    dimensions: [{ name: "eventName" }],
    metrics: [{ name: "eventCount" }],
    dimensionFilter: EVENT_FILTER,
    limit: 10,
  });
  return new Map(
    rows.map((row) => [
      dimensionValue(row, 0),
      Math.round(metricNumber(row, 0)),
    ]),
  );
}

async function fetchPushSessions(
  client: ReportClient,
  property: string,
  window: DateWindow,
): Promise<PushSessions> {
  const rows = await runReportRows(client, {
    property,
    dateRanges: [{ startDate: window.startDate, endDate: window.endDate }],
    metrics: [{ name: "sessions" }, { name: "totalUsers" }],
    dimensionFilter: PUSH_SOURCE_FILTER,
    limit: 1,
  });
  return {
    sessions: Math.round(metricNumber(rows[0] ?? {}, 0)),
    users: Math.round(metricNumber(rows[0] ?? {}, 1)),
  };
}

async function fetchPushCampaigns(
  client: ReportClient,
  property: string,
  window: DateWindow,
): Promise<PushCampaignSessions[]> {
  const rows = await runReportRows(client, {
    property,
    dateRanges: [{ startDate: window.startDate, endDate: window.endDate }],
    dimensions: [{ name: "sessionCampaignName" }],
    metrics: [{ name: "sessions" }, { name: "totalUsers" }],
    dimensionFilter: PUSH_SOURCE_FILTER,
    orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
    limit: 20,
  });
  return rows.map((row) => ({
    campaign: dimensionValue(row, 0) || "(not set)",
    sessions: Math.round(metricNumber(row, 0)),
    users: Math.round(metricNumber(row, 1)),
  }));
}

export async function fetchAlertsWindow(
  client: ReportClient,
  property: string,
  window: DateWindow,
  probe: ReturnType<typeof createDimensionProbe>,
): Promise<AlertsWindowPayload> {
  const counts = await fetchEventCounts(client, property, window);
  const breakdowns = new Map<AlertsBreakdownKey, BreakdownValue[] | null>();
  for (const spec of ALERTS_API_BREAKDOWNS) {
    const params = [spec.param, ...(spec.typeParam ? [spec.typeParam] : [])];
    breakdowns.set(
      spec.key,
      await probe.attempt(params, () =>
        fetchEventBreakdown(client, property, window, spec),
      ),
    );
  }
  return buildAlertsWindow({
    counts,
    breakdowns,
    pushSessions: await fetchPushSessions(client, property, window),
    pushCampaigns: await fetchPushCampaigns(client, property, window),
  });
}

/** Totals only (no breakdowns), for the previous-period deltas. */
export async function fetchAlertsTotals(
  client: ReportClient,
  property: string,
  window: DateWindow,
) {
  const counts = await fetchEventCounts(client, property, window);
  return alertsTotals(
    buildAlertsWindow({
      counts,
      breakdowns: new Map(),
      pushSessions: await fetchPushSessions(client, property, window),
      pushCampaigns: [],
    }),
  );
}

export async function fetchAlertsDaily(
  client: ReportClient,
  property: string,
  window: DateWindow,
): Promise<AlertsDailyRow[]> {
  const range = [{ startDate: window.startDate, endDate: window.endDate }];
  const eventRows = await runReportRows(client, {
    property,
    dateRanges: range,
    dimensions: [{ name: "date" }, { name: "eventName" }],
    metrics: [{ name: "eventCount" }],
    dimensionFilter: EVENT_FILTER,
  });
  const sessionRows = await runReportRows(client, {
    property,
    dateRanges: range,
    dimensions: [{ name: "date" }],
    metrics: [{ name: "sessions" }],
    dimensionFilter: PUSH_SOURCE_FILTER,
  });
  return buildAlertsDaily(
    eventRows.map((row) => ({
      date: dimensionValue(row, 0),
      event: dimensionValue(row, 1),
      count: Math.round(metricNumber(row, 0)),
    })),
    sessionRows.map((row) => ({
      date: dimensionValue(row, 0),
      sessions: Math.round(metricNumber(row, 0)),
    })),
    window.endDate,
  );
}
