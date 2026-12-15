import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildHours,
  buildLandingPages,
  buildSections,
  buildTopPages,
  fetchTrafficWindows,
  previousTrafficWindows,
  trafficWindows,
  windowedPayload,
  mergeBreakdownRows,
} from "./traffic-report";

describe("traffic windows", () => {
  const windows = trafficWindows(
    new Date("2026-12-12T10:00:00Z"),
    "2026-04-12",
  );

  it("end yesterday and start the all-time window on the first day", () => {
    assert.deepEqual(
      windows.map((w) => [w.key, w.startDate, w.endDate]),
      [
        ["7d", "2026-12-05", "2026-12-11"],
        ["30d", "2026-11-12", "2026-12-11"],
        ["90d", "2026-09-13", "2026-12-11"],
        ["all", "2026-04-12", "2026-12-11"],
      ],
    );
  });

  it("only publish previous periods covered by the data", () => {
    const previous = previousTrafficWindows(windows, "2026-09-01");
    assert.deepEqual(
      previous.map((w) => [w.key, w.startDate, w.endDate]),
      [
        ["7d", "2026-11-28", "2026-12-04"],
        ["30d", "2026-10-13", "2026-11-11"],
      ],
    );
  });

  it("query unique users per window with one named date range each", async () => {
    let request: any;
    const client = {
      async runReport(req: unknown) {
        request = req;
        return [
          {
            rows: [
              {
                dimensionValues: [{ value: "7d" }],
                metricValues: [
                  "10",
                  "4",
                  "20",
                  "50",
                  "15",
                  "61.234",
                  "0.75",
                ].map((value) => ({ value })),
              },
            ],
          },
        ];
      },
    };
    const result = await fetchTrafficWindows(client, "properties/1", windows);
    assert.equal(request.dateRanges.length, 4);
    assert.equal(result[0]!.active_users, 10);
    assert.equal(result[0]!.pages_per_session, 2.5);
    assert.equal(result[0]!.avg_session_duration, 61.2);
    assert.equal(result[1]!.sessions, 0);
  });
});

describe("pages and sections", () => {
  const pages = [
    { path: "/", pageViews: 50, activeUsers: 30 },
    { path: "/usd/belo", pageViews: 10, activeUsers: 8 },
    { path: "/remesas", pageViews: 20, activeUsers: 9 },
    { path: "/wp-admin", pageViews: 20, activeUsers: 1 },
  ];

  it("aggregate views per section", () => {
    const sections = buildSections(pages);
    assert.deepEqual(
      sections.map((s) => [s.section, s.page_views, s.share]),
      [
        ["usd", 60, 0.6],
        ["remesas", 20, 0.2],
        ["otras", 20, 0.2],
      ],
    );
  });

  it("leave unknown paths out of the top pages", () => {
    assert.deepEqual(
      buildTopPages(pages).map((p) => p.path),
      ["/", "/remesas", "/usd/belo"],
    );
  });

  it("keep the 30-day payload at the top level", () => {
    const [w7, w30] = trafficWindows(new Date("2026-12-12T00:00:00Z"));
    const payload = windowedPayload([
      { window: w7!, payload: { rows: [1] } },
      { window: w30!, payload: { rows: [2] } },
    ]);
    assert.deepEqual((payload as any).rows, [2]);
    assert.deepEqual(Object.keys(payload.windows), ["7d", "30d"]);
  });
});

describe("traffic breakdowns", () => {
  const row = (key: string, sessions: number) => ({
    key,
    active_users: sessions,
    sessions,
    page_views: sessions * 2,
  });

  it("zero-fill the 24 hours in order and ignore invalid keys", () => {
    const hours = buildHours([row("09", 5), row("23", 2), row("(not set)", 9)]);
    assert.equal(hours.length, 24);
    assert.deepEqual(
      hours.map((h) => h.hour),
      Array.from({ length: 24 }, (_, i) => i),
    );
    assert.equal(hours[9]!.sessions, 5);
    assert.equal(hours[23]!.page_views, 4);
    assert.equal(hours[0]!.sessions, 0);
  });

  it("keep known landing pages only, top N by sessions", () => {
    const pages = buildLandingPages(
      [
        row("/usd", 3),
        row("/", 10),
        row("spam.example", 50),
        row("/remesas", 7),
      ],
      2,
    );
    assert.deepEqual(
      pages.map((p) => [p.path, p.section, p.sessions]),
      [
        ["/", "usd", 10],
        ["/remesas", "remesas", 7],
      ],
    );
  });
});

describe("mergeBreakdownRows", () => {
  it("sums duplicate keys and keeps the order by sessions", () => {
    const rows = mergeBreakdownRows([
      { key: "returning", active_users: 10, sessions: 100, page_views: 200 },
      { key: "(not set)", active_users: 0, sessions: 25, page_views: 23 },
      { key: "new", active_users: 18, sessions: 18, page_views: 41 },
      { key: "(not set)", active_users: 0, sessions: 8, page_views: 7 },
    ]);
    assert.deepEqual(
      rows.map((row) => [row.key, row.sessions, row.page_views]),
      [
        ["returning", 100, 200],
        ["(not set)", 33, 30],
        ["new", 18, 41],
      ],
    );
  });
});
