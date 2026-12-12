import { describe, it } from "node:test";
import { expect } from "./testing/expect";
import {
  interactionMeta,
  interactionsForPeriod,
  interactionValueLabel,
  unregisteredParams,
  type InteractionsFile,
} from "./open-data-interactions";

const event = (name: string, count: number) => ({
  event: name,
  count,
  users: count,
  param: null,
  breakdown: null,
});

const file: InteractionsFile = {
  start_date: "20261112",
  end_date: "20261211",
  events: [event("pwa_install", 3)],
  windows: {
    "7d": {
      start_date: "20261205",
      end_date: "20261211",
      events: [event("pwa_install", 1)],
    },
    "30d": {
      start_date: "20261112",
      end_date: "20261211",
      events: [event("pwa_install", 3)],
    },
  },
  dimensions: { currency: false, outcome: true },
};

describe("interactions", () => {
  it("picks the events of the selected period", () => {
    expect(interactionsForPeriod(file, "7d")[0]?.count).toBe(1);
    expect(interactionsForPeriod(file, "90d")).toEqual([]);
    expect(interactionsForPeriod(null, "30d")).toEqual([]);
  });

  it("lists parameters still to register in GA4", () => {
    expect(unregisteredParams(file)).toEqual(["currency"]);
    expect(unregisteredParams(null)).toEqual([]);
  });

  it("labels events and parameter values", () => {
    expect(interactionMeta("search_select").label).toBe(
      "Resultados del buscador",
    );
    expect(interactionMeta("unknown_event").label).toBe("unknown_event");
    expect(interactionValueLabel("currency", "usd-ccl")).toBe("Dólar CCL");
    expect(interactionValueLabel("section", "charts")).toBe("Gráficos");
    expect(interactionValueLabel("outcome", "accepted")).toBe("Aceptada");
    expect(interactionValueLabel("result_id", "other")).toBe("Otro");
    expect(interactionValueLabel("result_id", "usd-belo")).toBe("usd-belo");
  });
});
