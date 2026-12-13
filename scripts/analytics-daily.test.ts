import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  clickEventRows,
  eventBreakdownInWindow,
  eventCountsInWindow,
  eventDailyTotals,
  fetchClickDaily,
  fetchEventDaily,
  uniqueBreakdownSpecs,
} from "./analytics-daily";
import { mergeDailyRows } from "./analytics-daily-store";
import { createDimensionProbe } from "./analytics-interactions";
import type { ReportClient, ReportRequest, ReportRow } from "./analytics-ga";

const row = (dims: string[], count: number): ReportRow => ({
  dimensionValues: dims.map((value) => ({ value })),
  metricValues: [{ value: String(count) }],
});

/** Fake GA: totals by date×event, breakdowns by date×value (only for recent days). */
function fakeGa(registered: boolean): ReportClient {
  const events: Array<[string, string, string, number]> = [
    // date, event, quote_currency, count
    ["20260901", "currency_select", "usd", 3],
    ["20260901", "currency_select", "eth", 1],
    ["20261210", "currency_select", "usd", 5],
    ["20261210", "currency_select", "(not set)", 1],
    ["20261211", "currency_select", "btc", 2],
    ["20261211", "pwa_install", "", 1],
  ];
  return {
    async runReport(request: ReportRequest) {
      const dims = (request?.dimensions ?? []).map((item) => item.name);
      const custom = dims.find((name) => name?.startsWith("customEvent:"));
      if (custom && !registered)
        throw Object.assign(new Error(""), { code: 3 });
      const start = request!.dateRanges![0]!.startDate!.replaceAll("-", "");
      const inRange = events.filter(([date]) => date >= start);
      if (!custom) {
        const totals = new Map<string, number>();
        for (const [date, event, , count] of inRange)
          totals.set(
            `${date}|${event}`,
            (totals.get(`${date}|${event}`) ?? 0) + count,
          );
        const rows = [...totals].map(([key, count]) =>
          row(key.split("|"), count),
        );
        return [{ rows, rowCount: rows.length }];
      }
      // Retention: GA no longer breaks down September.
      const rows = inRange
        .filter(
          ([date, event]) => date >= "20261001" && event === "currency_select",
        )
        .map(([date, , value, count]) => row([date, value], count));
      return [{ rows, rowCount: rows.length }];
    },
  };
}

const SPEC = {
  event: "currency_select",
  param: "quote_currency",
  limit: 10,
};

describe("fetchEventDaily", () => {
  it("stores totals and breakdowns, keeping totals for days GA no longer breaks down", async () => {
    const probe = createDimensionProbe();
    const rows = await fetchEventDaily(
      fakeGa(true),
      "properties/1",
      { startDate: "2015-08-14", endDate: "2026-12-11" },
      ["currency_select", "pwa_install"],
      [SPEC, SPEC],
      probe,
    );
    assert.deepEqual(probe.status(), { quote_currency: true });
    const breakdown = rows.filter((item) => item.param === "quote_currency");
    assert.deepEqual(
      breakdown.map((item) => [item.date, item.value, item.count]),
      [
        ["20260901", "", 4], // total kept, value unknown
        ["20261210", "usd", 5],
        ["20261210", "", 1],
        ["20261211", "btc", 2],
      ],
    );
  });

  it("keeps totals with empty values when the parameter is not registered", async () => {
    const probe = createDimensionProbe();
    const rows = await fetchEventDaily(
      fakeGa(false),
      "properties/1",
      { startDate: "2026-12-01", endDate: "2026-12-11" },
      ["currency_select"],
      [SPEC],
      probe,
    );
    assert.deepEqual(probe.status(), { quote_currency: false });
    assert.deepEqual(
      rows
        .filter((item) => item.param)
        .map((item) => [item.date, item.value, item.count]),
      [
        ["20261210", "", 6],
        ["20261211", "", 2],
      ],
    );
  });

  it("derives the same windows as a direct GA query, and keeps them on the next run", async () => {
    const range = { startDate: "2015-08-14", endDate: "2026-12-11" };
    const window = { startDate: "2026-12-01", endDate: "2026-12-11" };
    const first = await fetchEventDaily(
      fakeGa(true),
      "p",
      range,
      ["currency_select", "pwa_install"],
      [SPEC],
      createDimensionProbe(),
    );
    const store = mergeDailyRows([], first, [
      "event",
      "param",
      "type_param",
      "value",
      "type",
    ] as const);
    // Direct GA answer for the window: usd 5, btc 2, (not set) 1; currency_select 8, pwa 1.
    assert.deepEqual(eventBreakdownInWindow(store, window, SPEC), [
      { value: "usd", count: 5 },
      { value: "btc", count: 2 },
      { value: "(not set)", count: 1 },
    ]);
    assert.deepEqual(
      [...eventCountsInWindow(store, window)],
      [
        ["currency_select", 8],
        ["pwa_install", 1],
      ],
    );
    assert.deepEqual(eventDailyTotals(store, window, ["pwa_install"]), [
      { date: "20261211", event: "pwa_install", count: 1 },
    ]);

    // Second run: only the overlap is re-fetched; September keeps its stored total.
    const overlap = await fetchEventDaily(
      fakeGa(true),
      "p",
      { startDate: "2026-12-02", endDate: "2026-12-11" },
      ["currency_select", "pwa_install"],
      [SPEC],
      createDimensionProbe(),
    );
    const next = mergeDailyRows(store, overlap, [
      "event",
      "param",
      "type_param",
      "value",
      "type",
    ] as const);
    assert.deepEqual(next, store);
  });

  it("dedupes breakdown specs shared by several files", () => {
    assert.equal(
      uniqueBreakdownSpecs([SPEC, { ...SPEC, limit: 20 }]).length,
      1,
    );
  });
});

describe("fetchClickDaily", () => {
  it("keeps every click with empty section/content_type while unregistered", async () => {
    const client: ReportClient = {
      async runReport(request) {
        if (
          (request?.dimensions ?? []).some((item) =>
            item.name?.startsWith("customEvent:"),
          )
        )
          throw Object.assign(new Error(""), { code: 3 });
        return [
          {
            rows: [
              {
                dimensionValues: [
                  { value: "20261201" },
                  { value: "provider_click" },
                  { value: "https://x.com" },
                  { value: "/usd" },
                ],
                metricValues: [{ value: "4" }],
              },
            ],
            rowCount: 1,
          },
        ];
      },
    };
    const rows = await fetchClickDaily(
      client,
      "p",
      { startDate: "2026-12-01", endDate: "2026-12-01" },
      createDimensionProbe(),
    );
    assert.deepEqual(clickEventRows(rows), [
      {
        date: "20261201",
        eventName: "provider_click",
        providerUrl: "https://x.com",
        pagePath: "/usd",
        section: "",
        contentType: "",
        clicks: 4,
      },
    ]);
  });
});
