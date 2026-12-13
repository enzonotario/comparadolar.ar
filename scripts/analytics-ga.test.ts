import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  isTransientGaError,
  withTransientRetry,
  assertGaEnv,
  dimensionValue,
  gaLegacyProperties,
  gaProperty,
  gaSources,
  mergeReportRows,
  metricNumber,
  missingGaEnv,
  PAGE_SIZE,
  PRODUCTION_HOST_FILTER,
  runReportRows,
  withProductionHosts,
  type ReportClient,
  type ReportRequest,
  type ReportRow,
} from "./analytics-ga";

describe("GA env", () => {
  it("lists missing or blank variables with a clear message", () => {
    assert.deepEqual(missingGaEnv({ GA_PROPERTY_ID: " " }), [
      "GA_PROPERTY_ID",
      "GOOGLE_APPLICATION_CREDENTIALS_JSON",
    ]);
    assert.throws(
      () => assertGaEnv({}),
      /Missing environment variables: GA_PROPERTY_ID/,
    );
    assert.equal(
      gaProperty({
        GA_PROPERTY_ID: "123 ",
        GOOGLE_APPLICATION_CREDENTIALS_JSON: "{}",
      }),
      "properties/123",
    );
  });
});

describe("runReportRows", () => {
  it("follows offset pages until rowCount", async () => {
    const offsets: number[] = [];
    const client: ReportClient = {
      async runReport(request) {
        const offset = Number(request?.offset ?? 0);
        offsets.push(offset);
        const size = offset === 0 ? PAGE_SIZE : 2;
        return [
          {
            rows: Array.from({ length: size }, () => ({})),
            rowCount: PAGE_SIZE + 2,
          },
        ];
      },
    };
    const rows = await runReportRows(client, { property: "properties/1" });
    assert.equal(rows.length, PAGE_SIZE + 2);
    assert.deepEqual(offsets, [0, PAGE_SIZE]);
  });

  it("sends top-N requests once", async () => {
    let calls = 0;
    const client: ReportClient = {
      async runReport() {
        calls += 1;
        return [{ rows: [{ dimensionValues: [{ value: "(not set)" }] }] }];
      },
    };
    const rows = await runReportRows(client, { property: "p", limit: 10 });
    assert.equal(calls, 1);
    assert.equal(dimensionValue(rows[0]!, 0), "");
  });
});

describe("withProductionHosts", () => {
  it("adds the hostname filter to requests without one", () => {
    assert.deepEqual(withProductionHosts({ property: "p" }), {
      property: "p",
      dimensionFilter: PRODUCTION_HOST_FILTER,
    });
  });

  it("AND-s the hostname filter with an existing filter", () => {
    const own = {
      filter: { fieldName: "eventName", stringFilter: { value: "click" } },
    };
    assert.deepEqual(
      withProductionHosts({ property: "p", dimensionFilter: own })
        ?.dimensionFilter,
      { andGroup: { expressions: [own, PRODUCTION_HOST_FILTER] } },
    );
  });

  it("is applied to every request sent by runReportRows", async () => {
    const sent: unknown[] = [];
    const client: ReportClient = {
      async runReport(request) {
        sent.push(request?.dimensionFilter);
        return [{ rows: [] }];
      },
    };
    await runReportRows(client, { property: "p", limit: 5 });
    await runReportRows(client, { property: "p" });
    assert.deepEqual(sent, [PRODUCTION_HOST_FILTER, PRODUCTION_HOST_FILTER]);
  });

  it("filters comparadolar.ar and www.comparadolar.ar", () => {
    assert.deepEqual(PRODUCTION_HOST_FILTER.filter?.inListFilter?.values, [
      "comparadolar.ar",
      "www.comparadolar.ar",
    ]);
  });
});

const row = (dims: string[], metrics: number[]): ReportRow => ({
  dimensionValues: dims.map((value) => ({ value })),
  metricValues: metrics.map((value) => ({ value: String(value) })),
});

describe("gaLegacyProperties", () => {
  it("parses the comma list, skipping blanks, duplicates and the main property", () => {
    assert.deepEqual(
      gaLegacyProperties({
        GA_PROPERTY_ID: "2",
        GA_LEGACY_PROPERTY_IDS: " 485651882, ,2,485651882 ",
      }),
      ["properties/485651882"],
    );
    assert.deepEqual(gaLegacyProperties({}), []);
    assert.throws(
      () => gaLegacyProperties({ GA_LEGACY_PROPERTY_IDS: "abc" }),
      /numeric/,
    );
  });

  it("documents the merged properties and the cutover", () => {
    assert.equal(gaSources("properties/2").cutover_date, null);
    const sources = gaSources("properties/2", ["properties/1"]);
    assert.equal(sources.cutover_date, "2026-08-14");
    assert.deepEqual(
      sources.properties.map((item) => [item.id, item.role]),
      [
        ["2", "current"],
        ["1", "legacy"],
      ],
    );
  });
});

describe("mergeReportRows", () => {
  it("sums additive metrics per dimension values", () => {
    const merged = mergeReportRows(
      ["sessions", "activeUsers"],
      [
        [
          row(["20260814", "click"], [10, 4]),
          row(["20260815", "click"], [1, 1]),
        ],
        [row(["20260814", "click"], [5, 3])],
      ],
    );
    assert.deepEqual(
      merged.map((item) => [
        dimensionValue(item, 0),
        metricNumber(item, 0),
        metricNumber(item, 1),
      ]),
      [
        ["20260814", 15, 7],
        ["20260815", 1, 1],
      ],
    );
  });

  it("recomputes ratios from summed components instead of averaging", () => {
    // Property A: 100 sessions, 60 engaged, 30s avg. Property B: 300 sessions, 30 engaged, 10s avg.
    const merged = mergeReportRows(
      [
        "sessions",
        "engagedSessions",
        "engagementRate",
        "averageSessionDuration",
      ],
      [[row([], [100, 60, 0.6, 30])], [row([], [300, 30, 0.1, 10])]],
    );
    assert.equal(merged.length, 1);
    assert.equal(metricNumber(merged[0]!, 0), 400);
    assert.equal(metricNumber(merged[0]!, 2), 90 / 400); // not (0.6 + 0.1) / 2
    assert.equal(metricNumber(merged[0]!, 3), (100 * 30 + 300 * 10) / 400); // 15s, not 20s
  });

  it("gives 0 for a ratio without weight and rejects ratios without their weight metric", () => {
    const merged = mergeReportRows(
      ["sessions", "engagementRate"],
      [[row(["x"], [0, 0])]],
    );
    assert.equal(metricNumber(merged[0]!, 1), 0);
    assert.throws(
      () => mergeReportRows(["engagementRate"], [[row([], [0.5])]]),
      /without sessions/,
    );
  });
});

describe("runReportRows with legacy properties", () => {
  function fakeClient(
    data: Record<string, ReportRow[]>,
    rejectsCustom: string[] = [],
  ) {
    const sent: NonNullable<ReportRequest>[] = [];
    const client: ReportClient = {
      legacyProperties: ["properties/old"],
      async runReport(request) {
        sent.push(request!);
        const custom = (request?.dimensions ?? []).some((item) =>
          item.name?.startsWith("customEvent:"),
        );
        if (custom && rejectsCustom.includes(request!.property!))
          throw Object.assign(new Error(""), { code: 3 });
        const rows = data[request!.property!] ?? [];
        return [{ rows, rowCount: rows.length }];
      },
    };
    return { client, sent };
  }

  it("merges every property and applies top-N after the merge", async () => {
    const { client, sent } = fakeClient({
      "properties/new": [row(["a"], [5]), row(["b"], [4])],
      "properties/old": [row(["c"], [3]), row(["b"], [3])],
    });
    const rows = await runReportRows(client, {
      property: "properties/new",
      dimensions: [{ name: "deviceCategory" }],
      metrics: [{ name: "sessions" }],
      orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
      limit: 2,
    });
    assert.deepEqual(
      rows.map((item) => [dimensionValue(item, 0), metricNumber(item, 0)]),
      [
        ["b", 7],
        ["a", 5],
      ],
    );
    assert.deepEqual(
      sent.map((request) => request.property),
      ["properties/new", "properties/old"],
    );
    // Fetched whole (paged), the hostname filter on each property.
    assert.ok(sent.every((request) => request.limit === PAGE_SIZE));
    assert.ok(
      sent.every(
        (request) =>
          JSON.stringify(request.dimensionFilter) ===
          JSON.stringify(PRODUCTION_HOST_FILTER),
      ),
    );
  });

  it("keeps the totals of a property without the custom dimension under (not set)", async () => {
    const { client, sent } = fakeClient(
      {
        "properties/new": [row(["20261201", "usd"], [3])],
        "properties/old": [row(["20261201"], [2])],
      },
      ["properties/old"],
    );
    const request = {
      property: "properties/new",
      dimensions: [{ name: "date" }, { name: "customEvent:quote_currency" }],
      metrics: [{ name: "eventCount" }],
    };
    const rows = await runReportRows(client, request);
    assert.deepEqual(
      rows.map((item) => item.dimensionValues?.map((value) => value.value)),
      [
        ["20261201", "usd"],
        ["20261201", "(not set)"],
      ],
    );
    // The rejection is remembered: the second run skips straight to the fallback.
    const before = sent.length;
    await runReportRows(client, request);
    assert.equal(sent.length - before, 2);
  });

  it("rethrows when no property has the custom dimension", async () => {
    const { client } = fakeClient({}, ["properties/new", "properties/old"]);
    await assert.rejects(
      runReportRows(client, {
        property: "properties/new",
        dimensions: [{ name: "customEvent:section" }],
        metrics: [{ name: "eventCount" }],
      }),
      (error: { code?: number }) => error.code === 3,
    );
  });

  it("does not touch single-property requests", async () => {
    const { client, sent } = fakeClient({
      "properties/new": [row(["a"], [1])],
    });
    client.legacyProperties = [];
    await runReportRows(client, { property: "properties/new", limit: 3 });
    assert.equal(sent.length, 1);
    assert.equal(sent[0]!.limit, 3);
  });
});

describe("withTransientRetry", () => {
  it("retries transient gRPC errors and returns the first success", async () => {
    let calls = 0;
    const result = await withTransientRetry(
      async () => {
        calls++;
        if (calls < 3) throw Object.assign(new Error("deadline"), { code: 4 });
        return "ok";
      },
      { delayMs: 0 },
    );
    assert.equal(result, "ok");
    assert.equal(calls, 3);
  });

  it("does not retry other errors", async () => {
    let calls = 0;
    await assert.rejects(
      withTransientRetry(
        async () => {
          calls++;
          throw Object.assign(new Error("bad"), { code: 3 });
        },
        { delayMs: 0 },
      ),
      /bad/,
    );
    assert.equal(calls, 1);
  });

  it("classifies gRPC codes", () => {
    assert.equal(isTransientGaError({ code: 14 }), true);
    assert.equal(isTransientGaError({ code: 3 }), false);
    assert.equal(isTransientGaError(null), false);
  });
});
