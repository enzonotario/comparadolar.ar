import { describe, it } from "node:test";
import { expect } from "./testing/expect";
import {
  assignSeriesColors,
  buildProviderTrendComparison,
  defaultComparisonProviders,
  PROVIDER_COMPARISON_COLORS,
  buildDailyCategorySeries,
  buildDailyTotalSeries,
  DAILY_TOTAL_LABEL,
  buildProviderTrend,
  buildSectionTotals,
  mergeSectionProviders,
  toDailySectionRows,
  formatIsoDayMonth,
  formatYmd,
  OPEN_DATA_DAILY_ENDPOINTS,
  OPEN_DATA_ENDPOINTS,
  openDataDownloadName,
  openDataEndpointPath,
  OTHER_CATEGORIES_LABEL,
  ymdToIso,
} from "./open-data-analytics";

describe("date helpers", () => {
  it("converts YYYYMMDD to ISO and display formats", () => {
    expect(ymdToIso("20261212")).toBe("2026-12-12");
    expect(ymdToIso("bad")).toBe("bad");
    expect(formatYmd("20260129")).toBe("29/01/2026");
    expect(formatYmd(undefined)).toBe("—");
    expect(formatIsoDayMonth("2026-01-29")).toBe("29/01");
  });
});

describe("endpoint catalog", () => {
  it("lists every file written by scripts/generate-analytics-api.ts once", () => {
    const catalog = OPEN_DATA_ENDPOINTS.map((endpoint) => endpoint.file);
    expect(new Set(catalog).size).toBe(catalog.length);
    for (const file of [
      "summary.json",
      "clicks-by-window.json",
      "clicks-by-section.json",
      "daily-trend-by-section.json",
      "top-providers-by-section.json",
      "provider-trend.json",
      "providers.json",
      "traffic-summary.json",
      "traffic-daily.json",
      "traffic-monthly.json",
      "traffic-sections.json",
      "traffic-pages.json",
      "traffic-devices.json",
      "traffic-channels.json",
      "traffic-geo.json",
      "traffic-new-returning.json",
      "traffic-landing-pages.json",
      "traffic-hours.json",
      "traffic-os.json",
      "interactions.json",
      "alerts-api.json",
    ]) {
      expect(catalog).toContain(file);
    }
    expect(openDataEndpointPath("summary.json")).toBe(
      "/api/analytics/summary.json",
    );
  });

  it("lists the daily breakdown stores with flat download names", () => {
    expect(OPEN_DATA_DAILY_ENDPOINTS.map((endpoint) => endpoint.file)).toEqual([
      "daily/clicks.json",
      "daily/events.json",
    ]);
    expect(openDataDownloadName("daily/clicks.json")).toBe("daily-clicks.json");
  });
});

describe("buildDailyTotalSeries", () => {
  it("sums every source of a day into one deduplicated series, sorted by date", () => {
    const { points, series } = buildDailyTotalSeries([
      { date: "20261211", event_type: "sponsor_click", clicks: 2 },
      { date: "20261211", event_type: "click", clicks: 5 },
      { date: "20261210", event_type: "provider_click", clicks: 3 },
    ]);
    expect(series).toEqual([DAILY_TOTAL_LABEL]);
    expect(points).toEqual([
      { date: "2026-12-10", series: DAILY_TOTAL_LABEL, value: 3 },
      { date: "2026-12-11", series: DAILY_TOTAL_LABEL, value: 7 },
    ]);
  });

  it("has no series without rows", () => {
    expect(buildDailyTotalSeries([])).toEqual({ points: [], series: [] });
  });
});

describe("buildDailyCategorySeries", () => {
  it("keeps top categories and folds the rest", () => {
    const { points, series } = buildDailyCategorySeries(
      [
        { date: "20261211", categories: { A: 10, B: 5, C: 1 }, total: 16 },
        { date: "20261210", categories: { A: 4, D: 2 }, total: 6 },
      ],
      2,
    );
    expect(series).toEqual(["A", "B", OTHER_CATEGORIES_LABEL]);
    expect(points).toEqual([
      { date: "2026-12-10", series: "A", value: 4 },
      { date: "2026-12-10", series: OTHER_CATEGORIES_LABEL, value: 2 },
      { date: "2026-12-11", series: "A", value: 10 },
      { date: "2026-12-11", series: "B", value: 5 },
      { date: "2026-12-11", series: OTHER_CATEGORIES_LABEL, value: 1 },
    ]);
  });
});

describe("buildProviderTrend", () => {
  it("merges duplicates and zero-fills the window ending at the dataset last date", () => {
    const points = buildProviderTrend(
      [
        { date: "20261212", provider: "Other", clicks: 1 },
        { date: "20261210", provider: "X", clicks: 2 },
        { date: "20261210", provider: "X", clicks: 3 },
      ],
      "X",
      4,
    );
    expect(points.map((p) => [p.date, p.value])).toEqual([
      ["2026-12-09", 0],
      ["2026-12-10", 5],
      ["2026-12-11", 0],
      ["2026-12-12", 0],
    ]);
  });

  it("returns no points without data", () => {
    expect(buildProviderTrend([], "X")).toEqual([]);
  });
});

describe("buildProviderTrendComparison", () => {
  const rows = [
    { date: "20261212", provider: "A", clicks: 2 },
    { date: "20261211", provider: "B", clicks: 4 },
    { date: "20261211", provider: "A", clicks: 1 },
    { date: "20261211", provider: "A", clicks: 1 },
  ];

  it("builds aligned zero-filled series with totals per provider", () => {
    const series = buildProviderTrendComparison(rows, ["A", "B", "C"], 3);
    expect(series.map((s) => [s.provider, s.total])).toEqual([
      ["A", 4],
      ["B", 4],
      ["C", 0],
    ]);
    for (const item of series) {
      expect(item.points.map((p) => p.date)).toEqual([
        "2026-12-10",
        "2026-12-11",
        "2026-12-12",
      ]);
      expect(item.points.every((p) => p.series === item.provider)).toBe(true);
    }
    expect(series[0]!.points.map((p) => p.value)).toEqual([0, 2, 2]);
  });

  it("ignores duplicated providers", () => {
    expect(buildProviderTrendComparison(rows, ["A", "A"], 3)).toHaveLength(1);
  });
});

describe("defaultComparisonProviders", () => {
  it("picks the top providers inside the chart window", () => {
    expect(
      defaultComparisonProviders(
        [
          { date: "20261212", provider: "A", clicks: 1 },
          { date: "20261211", provider: "B", clicks: 9 },
          { date: "20261211", provider: "C", clicks: 5 },
          { date: "20261210", provider: "C", clicks: 3 },
          { date: "20261210", provider: "D", clicks: 7 },
          { date: "20260101", provider: "Old", clicks: 1000 },
        ],
        3,
        3,
      ),
    ).toEqual(["B", "C", "D"]);
  });

  it("returns no providers without data", () => {
    expect(defaultComparisonProviders([])).toEqual([]);
  });
});

describe("assignSeriesColors", () => {
  it("assigns palette colors in order", () => {
    expect(assignSeriesColors(["A", "B"])).toEqual({
      A: PROVIDER_COMPARISON_COLORS[0],
      B: PROVIDER_COMPARISON_COLORS[1],
    });
  });

  it("keeps colors stable when the selection changes", () => {
    const first = assignSeriesColors(["A", "B", "C"]);
    const next = assignSeriesColors(["A", "C", "D"], first);
    expect(next.A).toBe(first.A);
    expect(next.C).toBe(first.C);
    expect(next.D).toBe(first.B);
  });

  it("never repeats a color within the palette size", () => {
    const colors = Object.values(
      assignSeriesColors(["A", "B", "C", "D", "E", "F"]),
    );
    expect(new Set(colors).size).toBe(6);
  });
});

describe("sections", () => {
  const categories = [
    {
      category: "Dólar",
      total_clicks: 100,
      provider_count: 2,
      top_providers: [
        { provider: "Ualá", clicks: 60 },
        { provider: "Naranja X", clicks: 40 },
      ],
    },
    {
      category: "Dólar CCL",
      total_clicks: 50,
      provider_count: 2,
      top_providers: [
        { provider: "Ualá", clicks: 30 },
        { provider: "Mercado Pago", clicks: 20 },
      ],
    },
    {
      category: "Bitcoin",
      total_clicks: 120,
      provider_count: 1,
      top_providers: [{ provider: "BBVA", clicks: 120 }],
    },
  ];
  const byCategory = {
    Dólar: [
      { provider: "Ualá", total_clicks: 60, days_active: 10 },
      { provider: "Naranja X", total_clicks: 40, days_active: 4 },
    ],
    "Dólar CCL": [
      { provider: "Ualá", total_clicks: 30, days_active: 12 },
      { provider: "Mercado Pago", total_clicks: 20, days_active: 3 },
    ],
    Bitcoin: [{ provider: "BBVA", total_clicks: 120, days_active: 9 }],
  };

  it("section totals equal the sum of their categories", () => {
    const sections = buildSectionTotals(categories, byCategory);
    expect(sections.map((s) => [s.label, s.total, s.providerCount])).toEqual([
      ["Dólar", 150, 3],
      ["Cripto y stablecoins", 120, 1],
    ]);
    for (const section of sections) {
      expect(section.total).toBe(
        section.categories.reduce((sum, c) => sum + c.total, 0),
      );
    }
    expect(sections.reduce((sum, s) => sum + s.total, 0)).toBe(270);
  });

  it("lists a provider once per section with summed clicks", () => {
    expect(mergeSectionProviders(byCategory, "dolar")).toEqual([
      { provider: "Ualá", total_clicks: 90, days_active: 12 },
      { provider: "Naranja X", total_clicks: 40, days_active: 4 },
      { provider: "Mercado Pago", total_clicks: 20, days_active: 3 },
    ]);
  });

  it("regroups daily category rows by section label", () => {
    expect(
      toDailySectionRows([
        {
          date: "20261201",
          categories: { Dólar: 3, "Dólar CCL": 2, Bitcoin: 4 },
          total: 9,
        },
      ]),
    ).toEqual([
      {
        date: "20261201",
        categories: { Dólar: 5, "Cripto y stablecoins": 4 },
        total: 9,
      },
    ]);
  });
});
