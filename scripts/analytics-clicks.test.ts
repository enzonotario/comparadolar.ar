import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  allocateRemainder,
  buildClicksBySection,
  buildProviderComparison,
  buildProviderTrend,
  buildTopProviders,
  buildClickWindows,
  buildEventTypeStats,
  buildEventTypeTotals,
  clickWindowRanges,
  dedupeOutboundClicks,
  totalClicks,
  type EventRow,
  type ProviderLookup,
} from "./analytics-clicks";

const providers: ProviderLookup = {
  resolve: (url) => new URL(url).hostname.replace(/^www\./, "").split(".")[0]!,
  categoriesOf: () => [],
};

function row(partial: Partial<EventRow>): EventRow {
  return {
    date: "20261201",
    eventName: "click",
    providerUrl: "https://belo.app/",
    pagePath: "/usdc/belo",
    contentType: "",
    section: "",
    clicks: 1,
    ...partial,
  };
}

describe("dedupeOutboundClicks", () => {
  it("takes max(click, provider_click + sponsor_click) per day and provider", () => {
    const clicks = dedupeOutboundClicks(
      [
        row({ eventName: "click", clicks: 10 }),
        row({ eventName: "provider_click", clicks: 7, contentType: "USDC" }),
      ],
      providers,
    );
    assert.equal(totalClicks(clicks), 10);
    assert.deepEqual(
      clicks.map((c) => [c.source, c.category, c.clicks]),
      [
        ["provider_click", "USDC", 7],
        ["click", "USDC", 3],
      ],
    );
  });

  it("never lets automatic clicks double count explicit ones", () => {
    const clicks = dedupeOutboundClicks(
      [
        row({ eventName: "click", clicks: 4 }),
        row({ eventName: "provider_click", clicks: 6 }),
      ],
      providers,
    );
    assert.equal(totalClicks(clicks), 6);
    assert.ok(clicks.every((c) => c.source === "provider_click"));
  });

  it("keeps different days and providers apart", () => {
    const clicks = dedupeOutboundClicks(
      [
        row({ clicks: 2 }),
        row({ date: "20261202", clicks: 3 }),
        row({ providerUrl: "https://lemon.me/", clicks: 5 }),
      ],
      providers,
    );
    assert.equal(totalClicks(clicks), 10);
    assert.equal(new Set(clicks.map((c) => `${c.date}${c.provider}`)).size, 3);
  });

  it("puts a sponsor banner in sponsors and the excess in the page category", () => {
    const clicks = dedupeOutboundClicks(
      [
        row({
          providerUrl: "https://www.arqfinance.com/referrals/arr",
          pagePath: "/",
          clicks: 10,
        }),
        row({
          providerUrl: "https://arqfinance.com/",
          pagePath: "/usdc/arq",
          clicks: 15,
        }),
        row({
          eventName: "sponsor_click",
          providerUrl: "https://www.arqfinance.com/referrals/arr",
          pagePath: "/",
          clicks: 10,
        }),
      ],
      providers,
    );
    assert.equal(totalClicks(clicks), 25);
    const byCategory = Object.fromEntries(
      clicks.map((c) => [c.category, c.clicks]),
    );
    assert.deepEqual(byCategory, {
      "Sponsors y recursos externos": 10,
      USDC: 15,
    });
  });

  it("keeps events without a link URL with a null provider and skips zero rows", () => {
    const clicks = dedupeOutboundClicks(
      [row({ providerUrl: "", clicks: 2 }), row({ clicks: 0 })],
      providers,
    );
    assert.deepEqual(
      clicks.map((c) => [c.provider, c.clicks]),
      [[null, 2]],
    );
  });
});

describe("allocateRemainder", () => {
  it("splits proportionally with integers that add up", () => {
    const result = allocateRemainder(
      10,
      new Map([
        ["a", 1],
        ["b", 1],
        ["c", 1],
      ]),
    );
    assert.equal(
      [...result.values()].reduce((a, b) => a + b, 0),
      10,
    );
    assert.deepEqual(
      result,
      new Map([
        ["a", 4],
        ["b", 3],
        ["c", 3],
      ]),
    );
    assert.equal(allocateRemainder(5, new Map([["a", 0]])).size, 0);
  });
});

describe("windows", () => {
  const rows = [
    row({ date: "20260101", clicks: 1 }),
    row({ date: "20261205", clicks: 2 }),
    row({ date: "20261211", clicks: 4 }),
    row({
      date: "20261211",
      providerUrl: "https://lemon.me/",
      pagePath: "/btc/lemon",
      clicks: 3,
    }),
  ];
  const clicks = dedupeOutboundClicks(rows, providers);
  const ranges = clickWindowRanges(rows, new Date("2026-12-12T12:00:00Z"));

  it("ends on yesterday and sets previous periods only with full history", () => {
    const byKey = Object.fromEntries(ranges.map((r) => [r.key, r]));
    assert.equal(byKey["7d"]!.startDate, "20261205");
    assert.equal(byKey["7d"]!.endDate, "20261211");
    assert.deepEqual(byKey["7d"]!.previous, {
      startDate: "20261128",
      endDate: "20261204",
    });
    assert.equal(byKey.all!.startDate, "20260101");
    assert.equal(byKey.all!.previous, undefined);
    const late = clickWindowRanges(
      [row({ date: "20261201" })],
      new Date("2026-12-12T00:00:00Z"),
    );
    assert.equal(late.find((r) => r.key === "7d")!.previous, undefined);
  });

  it("aggregates totals, providers and previous totals per window", () => {
    const result = buildClickWindows(rows, clicks, ranges);
    const week = result.windows["7d"]!;
    assert.equal(week.total_clicks, 9);
    assert.equal(week.unique_providers, 2);
    assert.equal(week.previous?.total_clicks, 0);
    assert.equal(result.windows.all!.total_clicks, 10);
    assert.equal(result.daily.at(-1)!.providers, 2);
    assert.deepEqual(
      result.monthly.map((m) => m.month),
      ["202601", "202612"],
    );
  });

  it("groups clicks by section and reports event stats", () => {
    const sections = buildClicksBySection(clicks);
    assert.deepEqual(
      sections.map((s) => [s.section, s.total_clicks]),
      [["cripto", 10]],
    );
    const stats = buildEventTypeStats(rows, clicks, providers);
    assert.equal(stats.summary.deduplicated_total, 10);
    assert.equal(stats.summary.without_category, 10);
  });
});

describe("sponsor clicks count as provider clicks", () => {
  const rows = [
    row({ clicks: 10 }),
    row({ eventName: "provider_click", clicks: 4, contentType: "USDC" }),
    row({ eventName: "sponsor_click", clicks: 3 }),
  ];
  const clicks = dedupeOutboundClicks(rows, providers);

  it("reports sponsor_click as provider_click in every output", () => {
    assert.deepEqual([...new Set(clicks.map((c) => c.source))].sort(), [
      "click",
      "provider_click",
    ]);
    assert.equal(totalClicks(clicks), 10);
    assert.deepEqual(
      buildProviderComparison(clicks).map((r) => [
        r.event_type,
        r.total_clicks,
      ]),
      [
        ["provider_click", 7],
        ["click", 3],
      ],
    );
    assert.deepEqual(buildEventTypeTotals(rows), [
      { event_type: "click", total_clicks: 10 },
      { event_type: "provider_click", total_clicks: 7 },
    ]);
    const stats = buildEventTypeStats(rows, clicks, providers);
    assert.deepEqual(
      stats.new_events.map((r) => [r.event_name, r.total_clicks]).sort(),
      [
        ["provider_click", 3],
        ["provider_click", 4],
      ],
    );
    assert.equal(
      [...stats.legacy, ...stats.new_events].some(
        (r) => r.event_name === "sponsor_click",
      ),
      false,
    );
  });
});

describe("sponsor banner of a known provider", () => {
  it("counts the click in the provider's category, not the page's", () => {
    const lookup: ProviderLookup = {
      resolve: () => "Cocos",
      categoriesOf: () => ["Dólar"],
    };
    const clicks = dedupeOutboundClicks(
      [
        row({
          eventName: "sponsor_click",
          providerUrl: "https://cocos.capital/",
          pagePath: "/btc",
          clicks: 4,
        }),
      ],
      lookup,
    );
    assert.deepEqual(
      clicks.map((c) => [c.provider, c.category, c.source, c.clicks]),
      [["Cocos", "Dólar", "provider_click", 4]],
    );
  });
});

describe("overall provider rankings", () => {
  const lookup: ProviderLookup = {
    resolve: (url) => new URL(url).hostname.replace(/^www\./, ""),
    categoriesOf: () => [],
  };
  const clicks = dedupeOutboundClicks(
    [
      row({ providerUrl: "https://belo.app/", clicks: 2 }),
      row({ providerUrl: "https://betece.app/", pagePath: "/", clicks: 5 }),
    ],
    lookup,
  );

  it("leaves friendly pages out of the top, trend and comparison", () => {
    const names = (rows: { provider: string }[]) => rows.map((r) => r.provider);
    assert.deepEqual(names(buildTopProviders(clicks)), ["belo.app"]);
    assert.deepEqual(names(buildProviderTrend(clicks)), ["belo.app"]);
    assert.deepEqual(names(buildProviderComparison(clicks)), ["belo.app"]);
  });
});
