import { describe, it } from "node:test";
import { expect } from "./testing/expect";
import {
  ALERTS_METRICS,
  alertsForPeriod,
  alertsSeries,
  alertsValueLabel,
  hasAlertsData,
  pushCampaignLabel,
  unregisteredAlertsParams,
  type AlertsApiFile,
  type AlertsWindow,
} from "./open-data-alerts";

const emptyWindow = (start: string, end: string): AlertsWindow => ({
  start_date: start,
  end_date: end,
  push: {
    deliveries: 0,
    sent: null,
    by_outcome: null,
    by_currency: null,
    by_campaign: null,
    sessions: 0,
    users: 0,
    sessions_by_campaign: [],
    click_through_rate: null,
    click_through_basis: null,
  },
  api: {
    requests: 0,
    by_client: null,
    by_client_version: null,
    by_endpoint: null,
    by_status_class: null,
  },
});

const file: AlertsApiFile = {
  ...emptyWindow("20261113", "20261212"),
  windows: {
    "7d": emptyWindow("20261206", "20261212"),
    "30d": emptyWindow("20261113", "20261212"),
  },
  daily: [],
  dimensions: { outcome: false, client: true },
};

describe("alerts-api.json", () => {
  it("picks the window of a period", () => {
    expect(alertsForPeriod(file, "7d")?.start_date).toBe("20261206");
    expect(alertsForPeriod(file, "90d")).toBe(null);
    expect(alertsForPeriod(null, "30d")).toBe(null);
  });

  it("has no data while everything is zero", () => {
    expect(hasAlertsData(null)).toBe(false);
    expect(hasAlertsData(file)).toBe(false);
    const withRequests: AlertsApiFile = {
      ...file,
      windows: {
        "7d": {
          ...emptyWindow("20261206", "20261212"),
          api: { ...file.api, requests: 3 },
        },
      },
    };
    expect(hasAlertsData(withRequests)).toBe(true);
  });

  it("lists unregistered parameters", () => {
    expect(unregisteredAlertsParams(file)).toEqual(["outcome"]);
  });

  it("labels values and campaigns", () => {
    expect(alertsValueLabel("outcome", "expired")).toBe("Suscripción vencida");
    expect(alertsValueLabel("client", "mcp")).toBe("MCP");
    expect(alertsValueLabel("endpoint", "/usd")).toBe("/usd");
    expect(alertsValueLabel("client", "(not set)")).toBe("Sin dato");
    expect(pushCampaignLabel("custom")).toBe("custom");
    expect(pushCampaignLabel("top3-usd").startsWith("Top 3 · ")).toBe(true);
  });
});

describe("alertsSeries", () => {
  const daily = [
    { date: "20261210", push_deliveries: 4, push_sessions: 1, api_requests: 0 },
    { date: "20261212", push_deliveries: 6, push_sessions: 2, api_requests: 9 },
  ];

  it("zero-fills the days of a window", () => {
    const series = alertsSeries(
      "7d",
      { start_date: "20261206", end_date: "20261212" },
      daily,
      ALERTS_METRICS.deliveries,
    );
    expect(series?.granularity).toBe("day");
    expect(series?.points.map((point) => point.value)).toEqual([
      0, 0, 0, 0, 4, 0, 6,
    ]);
  });

  it("starts 'all' at the first published day while there are few months", () => {
    const series = alertsSeries(
      "all",
      { start_date: "20250101", end_date: "20261212" },
      daily,
      ALERTS_METRICS.apiRequests,
    );
    expect(series?.points.map((point) => point.key)).toEqual([
      "20261210",
      "20261211",
      "20261212",
    ]);
  });

  it("uses complete months for 'all' once there are two", () => {
    const series = alertsSeries(
      "all",
      { start_date: "20250101", end_date: "20270315" },
      [
        {
          date: "20261215",
          push_deliveries: 1,
          push_sessions: 0,
          api_requests: 0,
        },
        {
          date: "20270120",
          push_deliveries: 2,
          push_sessions: 0,
          api_requests: 0,
        },
        {
          date: "20270121",
          push_deliveries: 3,
          push_sessions: 0,
          api_requests: 0,
        },
      ],
      ALERTS_METRICS.deliveries,
    );
    expect(series?.granularity).toBe("month");
    expect(series?.points).toEqual([
      { key: "202612", value: 1 },
      { key: "202701", value: 5 },
      { key: "202702", value: 0 },
    ]);
  });

  it("is null without daily rows", () => {
    expect(
      alertsSeries("7d", file.windows!["7d"], [], ALERTS_METRICS.deliveries),
    ).toBe(null);
  });
});
