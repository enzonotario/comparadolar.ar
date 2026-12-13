import { describe, it } from "node:test";
import { expect } from "./testing/expect";
import { buildOpenDataOgProps } from "./open-data-og";
import type { ClicksByWindow, ClickWindow } from "./open-data-periods";
import type { TrafficSummary, TrafficWindow } from "./open-data-traffic";

const trafficWindow = (overrides: Partial<TrafficWindow> = {}): TrafficWindow =>
  ({
    key: "30d",
    label: "Últimos 30 días",
    start_date: "20261113",
    end_date: "20261212",
    active_users: 24490,
    new_users: 19236,
    sessions: 152743,
    page_views: 315071,
    engaged_sessions: 74248,
    avg_session_duration: 345.9,
    engagement_rate: 0.486,
    pages_per_session: 2.06,
    previous: {
      key: "30d",
      label: "Últimos 30 días",
      start_date: "20261014",
      end_date: "20261112",
      active_users: 24490,
      sessions: 100000,
    },
    ...overrides,
  }) as TrafficWindow;

const clickWindow = (overrides: Partial<ClickWindow> = {}): ClickWindow =>
  ({
    key: "30d",
    label: "Últimos 30 días",
    start_date: "20261113",
    end_date: "20261212",
    total_clicks: 4000,
    previous: {
      start_date: "20261014",
      end_date: "20261112",
      total_clicks: 5000,
      unique_providers: 40,
    },
    top_providers: [
      { provider: "Cocos Bank", total_clicks: 448, days_active: 30 },
      { provider: "Balanz", total_clicks: 896, days_active: 25 },
      { provider: "ARQ", total_clicks: 224, days_active: 29 },
      { provider: "Global 66", total_clicks: 200, days_active: 27 },
      { provider: "Reba", total_clicks: 100, days_active: 23 },
      { provider: "Takenos", total_clicks: 50, days_active: 30 },
    ],
    ...overrides,
  }) as ClickWindow;

const traffic = (window = trafficWindow()): TrafficSummary => ({
  windows: [trafficWindow({ key: "7d", sessions: 1 }), window],
  generated_at: "2026-12-13T06:00:00Z",
});

const clicks = (window = clickWindow()): ClicksByWindow => ({
  windows: { "30d": window },
  daily: [],
  monthly: [],
  generated_at: "2026-12-13T06:00:00Z",
});

const providers = {
  providers: [
    { name: "Balanz", logo: "https://cdn.example/balanz.svg" },
    { name: "Cocos Bank", logo: "/logos/cocos.png" },
  ],
};

describe("buildOpenDataOgProps", () => {
  it("builds the 30-day KPIs with deltas vs the previous period", () => {
    const props = buildOpenDataOgProps({
      traffic: traffic(),
      clicks: clicks(),
      providers,
    });
    expect(props?.range).toBe("13/11/2026 al 12/12/2026");
    expect(props?.kpis.map((kpi) => kpi.label)).toEqual([
      "Sesiones",
      "Usuarios",
      "Clics salientes",
    ]);
    const [sessions, users, outbound] = props!.kpis;
    expect(sessions?.value).toBe("152.743");
    expect(sessions?.trend).toBe("up");
    expect(sessions?.delta).toMatch(/^\+52,7\s?%$/);
    expect(users?.trend).toBe("flat");
    expect(outbound?.trend).toBe("down");
    expect(outbound?.delta).toMatch(/^-20\s?%$/);
  });

  it("ranks the top five providers by clicks with logos and relative bars", () => {
    const props = buildOpenDataOgProps({
      traffic: null,
      clicks: clicks(),
      providers,
      siteUrl: "https://comparadolar.ar/",
    });
    expect(props?.providers.map((p) => p.name)).toEqual([
      "Balanz",
      "Cocos Bank",
      "ARQ",
      "Global 66",
      "Reba",
    ]);
    expect(props?.providers[0]?.logo).toBe("https://cdn.example/balanz.svg");
    expect(props?.providers[1]?.logo).toBe(
      "https://comparadolar.ar/logos/cocos.png",
    );
    expect(props?.providers[2]?.logo).toBeNull();
    expect(props?.providers[0]?.share).toBe(1);
    expect(props?.providers[1]?.share).toBe(0.5);
    expect(props?.providers[0]?.clicks).toBe("896");
  });

  it("keeps site-relative logos when no site URL is given", () => {
    const props = buildOpenDataOgProps({
      traffic: null,
      clicks: clicks(),
      providers,
    });
    expect(props?.providers[1]?.logo).toBe("/logos/cocos.png");
  });

  it("omits deltas without a previous period", () => {
    const props = buildOpenDataOgProps({
      traffic: traffic(trafficWindow({ previous: null })),
      clicks: clicks(clickWindow({ previous: null })),
      providers: null,
    });
    expect(props?.kpis.every((kpi) => kpi.delta === null)).toBe(true);
    expect(props?.kpis.every((kpi) => kpi.trend === null)).toBe(true);
  });

  it("uses the click window range when traffic is missing", () => {
    const props = buildOpenDataOgProps({
      traffic: null,
      clicks: clicks(
        clickWindow({ start_date: "20261101", end_date: "20261130" }),
      ),
      providers: null,
    });
    expect(props?.range).toBe("01/11/2026 al 30/11/2026");
    expect(props?.kpis).toHaveLength(1);
  });

  it("returns null when no file carries data, so the page can fall back", () => {
    expect(
      buildOpenDataOgProps({ traffic: null, clicks: null, providers: null }),
    ).toBeNull();
    expect(
      buildOpenDataOgProps({
        traffic: { windows: [], generated_at: "" },
        clicks: { windows: {}, daily: [], monthly: [], generated_at: "" },
        providers: { providers: [] },
      }),
    ).toBeNull();
  });

  it("ignores malformed rows and non-numeric totals", () => {
    const props = buildOpenDataOgProps({
      traffic: { windows: "nope" } as unknown as TrafficSummary,
      clicks: clicks(
        clickWindow({
          total_clicks: Number.NaN,
          top_providers: [
            { provider: "", total_clicks: 10, days_active: 1 },
            { provider: "Zero", total_clicks: 0, days_active: 1 },
            { provider: "Ok", total_clicks: 3, days_active: 1 },
          ],
        }),
      ),
      providers: null,
    });
    expect(props?.kpis).toHaveLength(0);
    expect(props?.providers.map((p) => p.name)).toEqual(["Ok"]);
  });
});
