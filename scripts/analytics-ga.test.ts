import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  assertGaEnv,
  dimensionValue,
  gaProperty,
  missingGaEnv,
  PAGE_SIZE,
  PRODUCTION_HOST_FILTER,
  runReportRows,
  withProductionHosts,
  type ReportClient,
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
