/**
 * The daily datasets of `public/api/analytics/daily/` (see `analytics-daily-store.ts`): what
 * each one fetches from GA4 and how the window endpoints are rebuilt from them.
 *
 * - `daily/clicks.json`: outbound-click events per date, event, destination URL, page and the
 *   `section` / `content_type` parameters. Input of every `clicks-*` / `top-providers*` file.
 * - `daily/events.json`: interaction, push and API events per date, with one breakdown per
 *   registered parameter. Input of `interactions.json` and `alerts-api.json`.
 */
import {
  dimensionValue,
  metricNumber,
  runReportRows,
  type ReportClient,
} from "./analytics-ga";
import type { EventRow } from "./analytics-clicks";
import {
  normalizeDimension,
  reconcileCustomRows,
  rowsInWindow,
  type DailyRow,
  type DailyStoreMeta,
} from "./analytics-daily-store";
import type {
  BreakdownValue,
  createDimensionProbe,
  EventBreakdownQuery,
} from "./analytics-interactions";

export interface DateRange {
  /** ISO */
  startDate: string;
  /** ISO */
  endDate: string;
}

type Probe = ReturnType<typeof createDimensionProbe>;

// ---------------------------------------------------------------------------
// Clicks
// ---------------------------------------------------------------------------

export const OUTBOUND_EVENTS = ["click", "provider_click", "sponsor_click"];

const CLICK_KEY_COLUMNS = ["event", "link_url", "page_path"] as const;
const CLICK_CUSTOM_COLUMNS = ["section", "content_type"] as const;
export const CLICK_COLUMNS = [
  ...CLICK_KEY_COLUMNS,
  ...CLICK_CUSTOM_COLUMNS,
] as const;
export type ClickColumn = (typeof CLICK_COLUMNS)[number];

export const CLICKS_DATASET: DailyStoreMeta = {
  dataset: "clicks",
  description:
    "Eventos de clic saliente (click, provider_click, sponsor_click) por día, evento, URL de destino, página y parámetros section/content_type (vacíos cuando GA no los informa). count es la cantidad de eventos, sin deduplicar.",
  metric: "eventCount",
};

/**
 * Outbound-click events in the range. `customEvent:section` / `customEvent:content_type` are only
 * reportable once registered (and only for GA's retention period); without them the totals are
 * kept with empty values and categories come from `pagePath`.
 */
export async function fetchClickDaily(
  client: ReportClient,
  property: string,
  range: DateRange,
  probe: Probe,
): Promise<DailyRow<ClickColumn>[]> {
  const base = {
    property,
    dateRanges: [range],
    metrics: [{ name: "eventCount" }],
    dimensionFilter: {
      filter: {
        fieldName: "eventName",
        inListFilter: { values: OUTBOUND_EVENTS },
      },
    },
  };
  const standardDimensions = [
    { name: "date" },
    { name: "eventName" },
    { name: "linkUrl" },
    { name: "pagePath" },
  ];
  const toRow = (row: Parameters<typeof dimensionValue>[0]) => ({
    date: dimensionValue(row, 0),
    event: dimensionValue(row, 1),
    link_url: dimensionValue(row, 2),
    page_path: dimensionValue(row, 3),
    count: Math.round(metricNumber(row, 0)),
  });
  const standard = (
    await runReportRows(client, { ...base, dimensions: standardDimensions })
  ).map(toRow);
  const custom = await probe.attempt([...CLICK_CUSTOM_COLUMNS], async () =>
    (
      await runReportRows(client, {
        ...base,
        dimensions: [
          ...standardDimensions,
          { name: "customEvent:section" },
          { name: "customEvent:content_type" },
        ],
      })
    ).map((row) => ({
      ...toRow(row),
      section: dimensionValue(row, 4),
      content_type: dimensionValue(row, 5),
    })),
  );
  return reconcileCustomRows(
    standard,
    custom,
    CLICK_KEY_COLUMNS,
    CLICK_CUSTOM_COLUMNS,
  );
}

/** Stored click rows → the `EventRow`s the click builders take. */
export function clickEventRows(
  rows: ReadonlyArray<DailyRow<ClickColumn>>,
): EventRow[] {
  return rows.map((row) => ({
    date: row.date,
    eventName: row.event,
    providerUrl: row.link_url,
    pagePath: row.page_path,
    section: row.section,
    contentType: row.content_type,
    clicks: row.count,
  }));
}

// ---------------------------------------------------------------------------
// Interaction / push / API events
// ---------------------------------------------------------------------------

export const EVENT_COLUMNS = [
  "event",
  "param",
  "type_param",
  "value",
  "type",
] as const;
export type EventColumn = (typeof EVENT_COLUMNS)[number];

export const EVENTS_DATASET: DailyStoreMeta = {
  dataset: "events",
  description:
    "Eventos de interacción, alertas push y API por día. Las filas con param vacío son el total del evento; las demás desglosan ese total por el valor (value) del parámetro param y, si corresponde, por type_param (type). Un valor vacío es un evento sin el parámetro o de un día en que GA ya no lo desglosa.",
  metric: "eventCount",
};

export type EventBreakdownSpec = Pick<
  EventBreakdownQuery,
  "event" | "param" | "typeParam"
>;

/** Specs with the same event and parameters fetched once. */
export function uniqueBreakdownSpecs(
  specs: readonly EventBreakdownSpec[],
): EventBreakdownSpec[] {
  const seen = new Map<string, EventBreakdownSpec>();
  for (const spec of specs) {
    const key = `${spec.event}\u0000${spec.param}\u0000${spec.typeParam ?? ""}`;
    if (!seen.has(key))
      seen.set(key, {
        event: spec.event,
        param: spec.param,
        typeParam: spec.typeParam,
      });
  }
  return [...seen.values()];
}

/**
 * Totals per date and event, plus one breakdown per spec. Breakdowns of unregistered parameters
 * (or of days GA no longer breaks down) keep the event total under an empty value, so every
 * breakdown adds up to its event total.
 */
export async function fetchEventDaily(
  client: ReportClient,
  property: string,
  range: DateRange,
  events: readonly string[],
  specs: readonly EventBreakdownSpec[],
  probe: Probe,
): Promise<DailyRow<EventColumn>[]> {
  const totals = (
    await runReportRows(client, {
      property,
      dateRanges: [range],
      dimensions: [{ name: "date" }, { name: "eventName" }],
      metrics: [{ name: "eventCount" }],
      dimensionFilter: {
        filter: {
          fieldName: "eventName",
          inListFilter: { values: [...events] },
        },
      },
    })
  ).map((row) => ({
    date: dimensionValue(row, 0),
    event: dimensionValue(row, 1),
    param: "",
    type_param: "",
    value: "",
    type: "",
    count: Math.round(metricNumber(row, 0)),
  }));

  const rows: DailyRow<EventColumn>[] = [...totals];
  for (const spec of uniqueBreakdownSpecs(specs)) {
    const params = [spec.param, ...(spec.typeParam ? [spec.typeParam] : [])];
    const fixed = {
      event: spec.event,
      param: spec.param,
      type_param: spec.typeParam ?? "",
    };
    // Probed even without events, so `dimensions` always says what is registered.
    const custom = await probe.attempt(params, async () =>
      (
        await runReportRows(client, {
          property,
          dateRanges: [range],
          dimensions: [
            { name: "date" },
            ...params.map((param) => ({ name: `customEvent:${param}` })),
          ],
          metrics: [{ name: "eventCount" }],
          dimensionFilter: {
            filter: {
              fieldName: "eventName",
              stringFilter: { value: spec.event },
            },
          },
        })
      ).map((row) => ({
        date: dimensionValue(row, 0),
        ...fixed,
        value: dimensionValue(row, 1),
        type: spec.typeParam ? dimensionValue(row, 2) : "",
        count: Math.round(metricNumber(row, 0)),
      })),
    );
    const standard = totals
      .filter((row) => row.event === spec.event)
      .map((row) => ({ ...row, ...fixed }));
    rows.push(
      ...reconcileCustomRows(
        standard,
        custom,
        ["event", "param", "type_param"] as const,
        ["value", "type"] as const,
      ),
    );
  }
  return rows;
}

/** Event totals (eventName → count) in a window. */
export function eventCountsInWindow(
  rows: ReadonlyArray<DailyRow<EventColumn>>,
  window: DateRange,
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of rowsInWindow(rows, window)) {
    if (row.param) continue;
    counts.set(row.event, (counts.get(row.event) ?? 0) + row.count);
  }
  return counts;
}

/**
 * One breakdown in a window, top `limit` by count (same shape as a direct GA breakdown query):
 * empty values read `(not set)`.
 */
export function eventBreakdownInWindow(
  rows: ReadonlyArray<DailyRow<EventColumn>>,
  window: DateRange,
  spec: EventBreakdownSpec & { limit: number },
): BreakdownValue[] {
  const totals = new Map<string, BreakdownValue>();
  for (const row of rowsInWindow(rows, window)) {
    if (
      row.event !== spec.event ||
      row.param !== spec.param ||
      row.type_param !== (spec.typeParam ?? "")
    )
      continue;
    const value = normalizeDimension(row.value) || "(not set)";
    const type = spec.typeParam
      ? normalizeDimension(row.type) || "(not set)"
      : undefined;
    const key = `${value}\u0000${type ?? ""}`;
    const entry = totals.get(key) ?? {
      value,
      ...(type != null ? { type } : {}),
      count: 0,
    };
    entry.count += row.count;
    totals.set(key, entry);
  }
  return [...totals.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, spec.limit);
}

/** Daily event totals of some events in a window, for sparklines. */
export function eventDailyTotals(
  rows: ReadonlyArray<DailyRow<EventColumn>>,
  window: DateRange,
  events: readonly string[],
): Array<{ date: string; event: string; count: number }> {
  return rowsInWindow(rows, window)
    .filter((row) => !row.param && events.includes(row.event))
    .map((row) => ({ date: row.date, event: row.event, count: row.count }));
}
