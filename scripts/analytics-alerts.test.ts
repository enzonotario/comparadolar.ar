import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ALERTS_API_PARAMS,
  alertsTotals,
  buildAlertsDaily,
  buildAlertsWindow,
  clickThrough,
} from "./analytics-alerts";

const counts = new Map([
  ["push_delivery", 200],
  ["api_request", 50],
]);

describe("alerts & API window", () => {
  it("degrades to totals while the parameters are not registered", () => {
    const payload = buildAlertsWindow({
      counts,
      breakdowns: new Map(),
      pushSessions: { sessions: 20, users: 15 },
      pushCampaigns: [],
    });
    assert.equal(payload.push.deliveries, 200);
    assert.equal(payload.push.sent, null);
    assert.equal(payload.push.by_outcome, null);
    assert.equal(payload.push.by_currency, null);
    assert.equal(payload.api.requests, 50);
    assert.equal(payload.api.by_client, null);
    assert.equal(payload.push.click_through_rate, 0.1);
    assert.equal(payload.push.click_through_basis, "deliveries");
  });

  it("uses sent deliveries and sorts breakdowns once registered", () => {
    const payload = buildAlertsWindow({
      counts,
      breakdowns: new Map([
        [
          "push_outcome",
          [
            { value: "expired", count: 40 },
            { value: "sent", count: 160 },
          ],
        ],
        [
          "api_client",
          [
            { value: "mcp", count: 10 },
            { value: "cli", count: 40 },
          ],
        ],
      ]),
      pushSessions: { sessions: 40, users: 30 },
      pushCampaigns: [
        { campaign: "top3-usd", sessions: 10, users: 8 },
        { campaign: "top3-usdt", sessions: 30, users: 22 },
      ],
    });
    assert.equal(payload.push.sent, 160);
    assert.deepEqual(
      payload.push.by_outcome?.map((row) => row.value),
      ["sent", "expired"],
    );
    assert.deepEqual(
      payload.api.by_client?.map((row) => row.value),
      ["cli", "mcp"],
    );
    assert.deepEqual(
      payload.push.sessions_by_campaign.map((row) => row.campaign),
      ["top3-usdt", "top3-usd"],
    );
    assert.equal(payload.push.click_through_rate, 0.25);
    assert.equal(payload.push.click_through_basis, "sent");
    assert.deepEqual(alertsTotals(payload), {
      push_deliveries: 200,
      push_sent: 160,
      push_sessions: 40,
      push_users: 30,
      click_through_rate: 0.25,
      api_requests: 50,
    });
  });

  it("has no click-through without deliveries", () => {
    assert.deepEqual(clickThrough(3, 0, null), {
      click_through_rate: null,
      click_through_basis: null,
    });
    assert.deepEqual(clickThrough(3, 10, 0), {
      click_through_rate: null,
      click_through_basis: null,
    });
  });

  it("lists every parameter to register once", () => {
    assert.deepEqual(ALERTS_API_PARAMS, [
      "outcome",
      "quote_currency",
      "campaign",
      "client",
      "client_version",
      "endpoint",
      "status_class",
    ]);
  });
});

describe("alerts & API daily series", () => {
  it("zero-fills from the first day with data to the end date", () => {
    const series = buildAlertsDaily(
      [
        { date: "20261130", event: "push_delivery", count: 0 },
        { date: "20261201", event: "push_delivery", count: 5 },
        { date: "20261203", event: "api_request", count: 7 },
        { date: "(other)", event: "api_request", count: 9 },
      ],
      [{ date: "20261203", sessions: 2 }],
      "2026-12-04",
    );
    assert.deepEqual(series, [
      {
        date: "20261201",
        push_deliveries: 5,
        push_sessions: 0,
        api_requests: 0,
      },
      {
        date: "20261202",
        push_deliveries: 0,
        push_sessions: 0,
        api_requests: 0,
      },
      {
        date: "20261203",
        push_deliveries: 0,
        push_sessions: 2,
        api_requests: 7,
      },
      {
        date: "20261204",
        push_deliveries: 0,
        push_sessions: 0,
        api_requests: 0,
      },
    ]);
  });

  it("is empty without data", () => {
    assert.deepEqual(buildAlertsDaily([], [], "2026-12-04"), []);
  });
});
