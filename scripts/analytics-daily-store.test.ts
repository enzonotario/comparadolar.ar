import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  compactDailyRows,
  dailyRefreshRange,
  mergeDailyRows,
  normalizeDimension,
  parseDailyStore,
  reconcileCustomRows,
  rowsInWindow,
  serializeDailyStore,
  type DailyRow,
} from "./analytics-daily-store";

const COLUMNS = ["event", "value"] as const;
type Row = DailyRow<(typeof COLUMNS)[number]>;
const r = (date: string, event: string, value: string, count: number): Row => ({
  date,
  event,
  value,
  count,
});

describe("normalizeDimension", () => {
  it("treats GA's (not set) and missing values as empty", () => {
    assert.equal(normalizeDimension("(not set)"), "");
    assert.equal(normalizeDimension(null), "");
    assert.equal(normalizeDimension("usd"), "usd");
  });

  it("merges fresh '' and processed '(not set)' rows into one bucket", () => {
    assert.deepEqual(
      compactDailyRows(
        [r("20261201", "a", "", 2), r("20261201", "a", "(not set)", 3)],
        COLUMNS,
      ),
      [r("20261201", "a", "", 5)],
    );
  });
});

describe("mergeDailyRows", () => {
  const stored = [
    r("20261001", "a", "usd", 4), // older than GA's retention: kept as is
    r("20261205", "a", "usd", 1),
    r("20261206", "a", "usd", 7),
  ];

  it("replaces the re-fetched dates entirely and keeps older ones", () => {
    const merged = mergeDailyRows(
      stored,
      [r("20261205", "a", "usd", 2), r("20261205", "a", "eth", 1)],
      COLUMNS,
    );
    assert.deepEqual(merged, [
      r("20261001", "a", "usd", 4),
      r("20261205", "a", "eth", 1),
      r("20261205", "a", "usd", 2),
      r("20261206", "a", "usd", 7),
    ]);
  });

  it("keeps stored history when GA returns nothing", () => {
    assert.deepEqual(mergeDailyRows(stored, [], COLUMNS), stored);
  });

  it("is stable when the same data is merged twice", () => {
    const fetched = [r("20261206", "a", "(not set)", 7)];
    const once = mergeDailyRows(stored, fetched, COLUMNS);
    assert.deepEqual(mergeDailyRows(once, fetched, COLUMNS), once);
  });
});

describe("dailyRefreshRange", () => {
  it("bootstraps the whole history when the store is empty", () => {
    assert.deepEqual(dailyRefreshRange([], "2026-12-12", "2015-08-14"), {
      startDate: "2015-08-14",
      endDate: "2026-12-12",
      bootstrap: true,
    });
  });

  it("re-fetches the overlap window, or from the last stored day after missed runs", () => {
    assert.equal(
      dailyRefreshRange([{ date: "20261211" }], "2026-12-12", "x").startDate,
      "2026-12-03",
    );
    assert.equal(
      dailyRefreshRange([{ date: "20261101" }], "2026-12-12", "x").startDate,
      "2026-11-01",
    );
  });
});

describe("reconcileCustomRows", () => {
  const standard = [
    { date: "20261201", event: "e", count: 5 },
    { date: "20260901", event: "e", count: 3 },
  ];

  it("uses the custom breakdown where it adds up and keeps totals elsewhere", () => {
    const custom = [
      { date: "20261201", event: "e", value: "usd", count: 4 },
      { date: "20261201", event: "e", value: "(not set)", count: 1 },
      // Partial day (outside retention): does not add up to 3.
      { date: "20260901", event: "e", value: "usd", count: 1 },
    ];
    assert.deepEqual(
      reconcileCustomRows(standard, custom, ["event"], ["value"]),
      [
        custom[0],
        custom[1],
        { date: "20260901", event: "e", value: "", count: 3 },
      ],
    );
  });

  it("keeps totals with empty values while the parameter is unregistered", () => {
    assert.deepEqual(
      reconcileCustomRows(standard, null, ["event"], ["value"]),
      standard.map((row) => ({ ...row, value: "" })),
    );
  });
});

describe("published store", () => {
  it("round-trips through the published JSON, one row per line", () => {
    const rows = compactDailyRows(
      [r("20261201", "a", "usd", 2), r("20261202", "b", "", 1)],
      COLUMNS,
    );
    const text = serializeDailyStore(
      { dataset: "t", description: "d", metric: "eventCount" },
      COLUMNS,
      rows,
      "2026-12-13T00:00:00.000Z",
    );
    const json = JSON.parse(text);
    assert.deepEqual(json.columns, ["date", "event", "value", "count"]);
    assert.equal(json.first_date, "20261201");
    assert.equal(json.row_count, 2);
    assert.match(text, /\n {4}\["20261202","b","",1\]\n/);
    assert.deepEqual(parseDailyStore(json, COLUMNS), rows);
  });

  it("reads missing columns as empty and unreadable files as an empty store", () => {
    assert.deepEqual(
      parseDailyStore(
        { columns: ["date", "event", "count"], rows: [["20261201", "a", 3]] },
        COLUMNS,
      ),
      [r("20261201", "a", "", 3)],
    );
    assert.deepEqual(parseDailyStore(null, COLUMNS), []);
    assert.deepEqual(parseDailyStore({ rows: "x" }, COLUMNS), []);
  });

  it("filters rows by window", () => {
    assert.deepEqual(
      rowsInWindow([r("20261130", "a", "", 1), r("20261201", "a", "", 1)], {
        startDate: "2026-12-01",
        endDate: "2026-12-31",
      }).map((row) => row.date),
      ["20261201"],
    );
  });
});
