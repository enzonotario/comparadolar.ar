/**
 * Interaction events (PWA install, Top 3 alerts, tab switches, search picks) for the public
 * `interactions.json`. See `app/lib/analytics-events.ts` for the events and their parameters.
 *
 * Event counts only need standard dimensions (`eventName`). Breakdowns by parameter
 * (`customEvent:quote_currency`, …) only work once the parameter is registered as an event-scoped
 * custom dimension in GA4; until then each breakdown is published as `null` and the
 * parameter is listed as unregistered in `dimensions`.
 *
 * Counts and breakdowns come from the daily store (`daily/events.json`, see
 * `analytics-daily.ts`), because GA only breaks custom dimensions down for its retention period.
 * Users are not additive and are still queried per window.
 */
import {
  EVENT_PARAMS,
  INTERACTION_EVENT_NAMES,
  INTERACTION_EVENTS,
  type InteractionEvent,
} from "../app/lib/analytics-events";
import {
  dimensionValue,
  isInvalidDimensionError,
  metricNumber,
  runReportRows,
  type ReportClient,
} from "./analytics-ga";
import type { DateWindow } from "./traffic-report";
import type { DailyRow } from "./analytics-daily-store";
import {
  eventBreakdownInWindow,
  eventCountsInWindow,
  type EventColumn,
} from "./analytics-daily";

/** Daily event rows plus which parameters GA accepted (`createDimensionProbe().status()`). */
export interface EventStore {
  rows: ReadonlyArray<DailyRow<EventColumn>>;
  status: Readonly<Record<string, boolean>>;
}

/** True when every parameter was accepted by GA in this run. */
export function paramsRegistered(
  status: Readonly<Record<string, boolean>>,
  params: readonly string[],
): boolean {
  return params.every((param) => status[param] === true);
}

type EventParam = (typeof EVENT_PARAMS)[keyof typeof EVENT_PARAMS];

export interface InteractionBreakdownSpec {
  event: InteractionEvent;
  /** Parameter whose values are counted. */
  param: EventParam;
  /** Secondary parameter published next to each value (e.g. the result type). */
  typeParam?: EventParam;
  limit: number;
}

export const INTERACTION_BREAKDOWNS: readonly InteractionBreakdownSpec[] = [
  {
    event: INTERACTION_EVENTS.pwaInstall,
    param: EVENT_PARAMS.outcome,
    limit: 10,
  },
  {
    event: INTERACTION_EVENTS.notificationSubscribe,
    param: EVENT_PARAMS.currency,
    limit: 10,
  },
  {
    event: INTERACTION_EVENTS.notificationUnsubscribe,
    param: EVENT_PARAMS.currency,
    limit: 10,
  },
  {
    event: INTERACTION_EVENTS.notificationTest,
    param: EVENT_PARAMS.outcome,
    limit: 10,
  },
  {
    event: INTERACTION_EVENTS.sectionSelect,
    param: EVENT_PARAMS.section,
    limit: 10,
  },
  {
    event: INTERACTION_EVENTS.currencySelect,
    param: EVENT_PARAMS.currency,
    limit: 10,
  },
  {
    event: INTERACTION_EVENTS.searchSelect,
    param: EVENT_PARAMS.resultId,
    typeParam: EVENT_PARAMS.resultType,
    limit: 20,
  },
];

export interface EventCount {
  event: string;
  count: number;
  users: number;
}

export interface BreakdownValue {
  value: string;
  type?: string;
  count: number;
}

export interface InteractionEventSummary extends EventCount {
  /** Parameter of the breakdown, or null when the event has none. */
  param: string | null;
  /** null while the parameter is not registered as a custom dimension in GA4. */
  breakdown: BreakdownValue[] | null;
}

/** Event counts and users per interaction event in one window. */
export async function fetchInteractionCounts(
  client: ReportClient,
  property: string,
  window: DateWindow,
): Promise<EventCount[]> {
  const rows = await runReportRows(client, {
    property,
    dateRanges: [{ startDate: window.startDate, endDate: window.endDate }],
    dimensions: [{ name: "eventName" }],
    metrics: [{ name: "eventCount" }, { name: "totalUsers" }],
    dimensionFilter: {
      filter: {
        fieldName: "eventName",
        inListFilter: { values: [...INTERACTION_EVENT_NAMES] },
      },
    },
    limit: 50,
  });
  return rows.map((row) => ({
    event: dimensionValue(row, 0),
    count: Math.round(metricNumber(row, 0)),
    users: Math.round(metricNumber(row, 1)),
  }));
}

/** Any event × parameter breakdown (interaction events, server-sent events, …). */
export interface EventBreakdownQuery {
  event: string;
  param: string;
  typeParam?: string;
  limit: number;
}

/**
 * Every interaction event in a fixed order (zeros for events without data), with its
 * breakdown when available.
 */
export function buildInteractionEvents(
  counts: readonly EventCount[],
  breakdowns: ReadonlyMap<string, BreakdownValue[] | null>,
): InteractionEventSummary[] {
  const byEvent = new Map(counts.map((row) => [row.event, row]));
  return INTERACTION_EVENT_NAMES.map((event) => {
    const spec = INTERACTION_BREAKDOWNS.find((item) => item.event === event);
    const breakdown = breakdowns.get(event) ?? null;
    return {
      event,
      count: byEvent.get(event)?.count ?? 0,
      users: byEvent.get(event)?.users ?? 0,
      param: spec?.param ?? null,
      breakdown: breakdown
        ? [...breakdown].sort((a, b) => b.count - a.count)
        : null,
    };
  });
}

/**
 * Remembers which custom dimensions GA accepted, so an unregistered one is only probed once
 * per run instead of once per window and event.
 */
export function createDimensionProbe() {
  const status = new Map<string, boolean>();
  return {
    /** Runs `fetch`; returns null (and remembers it) when GA rejects the dimensions. */
    async attempt<T>(
      params: readonly string[],
      fetch: () => Promise<T>,
    ): Promise<T | null> {
      if (params.some((param) => status.get(param) === false)) return null;
      try {
        const result = await fetch();
        for (const param of params) status.set(param, true);
        return result;
      } catch (error) {
        if (!isInvalidDimensionError(error)) throw error;
        for (const param of params)
          if (!status.has(param)) status.set(param, false);
        return null;
      }
    },
    /** Parameter → registered (true), rejected (false). Parameters never tried are omitted. */
    status(): Record<string, boolean> {
      return Object.fromEntries(status);
    },
  };
}

export async function fetchInteractionWindow(
  client: ReportClient,
  property: string,
  window: DateWindow,
  store: EventStore,
) {
  // Users per event straight from GA (not additive); counts from the daily store.
  const users = await fetchInteractionCounts(client, property, window);
  const usersByEvent = new Map(users.map((row) => [row.event, row.users]));
  const counts = [...eventCountsInWindow(store.rows, window)]
    .filter(([event]) =>
      (INTERACTION_EVENT_NAMES as readonly string[]).includes(event),
    )
    .map(([event, count]) => ({
      event,
      count,
      users: usersByEvent.get(event) ?? 0,
    }));
  const breakdowns = new Map<string, BreakdownValue[] | null>();
  for (const spec of INTERACTION_BREAKDOWNS) {
    const params = [spec.param, ...(spec.typeParam ? [spec.typeParam] : [])];
    breakdowns.set(
      spec.event,
      paramsRegistered(store.status, params)
        ? eventBreakdownInWindow(store.rows, window, spec)
        : null,
    );
  }
  return { events: buildInteractionEvents(counts, breakdowns) };
}

/** `dimensions` of interactions.json: each breakdown parameter → registered. */
export function interactionDimensions(
  status: Readonly<Record<string, boolean>>,
): Record<string, boolean> {
  const params = INTERACTION_BREAKDOWNS.flatMap((spec) => [
    spec.param,
    ...(spec.typeParam ? [spec.typeParam] : []),
  ]);
  return Object.fromEntries(
    [...new Set(params)].map((param) => [param, status[param] ?? false]),
  );
}
