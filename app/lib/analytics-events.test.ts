import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  bucket,
  currencySelectParams,
  INTERACTION_EVENT_NAMES,
  notificationParams,
  notificationTestParams,
  pwaInstallParams,
  searchSelectParams,
  sectionSelectParams,
} from "./analytics-events";

describe("interaction event params", () => {
  it("lists every GA event name once, in snake_case", () => {
    assert.equal(
      new Set(INTERACTION_EVENT_NAMES).size,
      INTERACTION_EVENT_NAMES.length,
    );
    for (const name of INTERACTION_EVENT_NAMES)
      assert.match(name, /^[a-z]+(_[a-z]+)*$/);
  });

  it("buckets values outside the closed lists as other", () => {
    assert.equal(bucket("usd", ["usd"]), "usd");
    assert.equal(bucket("free text", ["usd"]), "other");
    assert.equal(bucket(undefined, ["usd"]), "other");
  });

  it("builds pwa_install params", () => {
    assert.deepEqual(pwaInstallParams("accepted", "footer"), {
      outcome: "accepted",
      placement: "footer",
    });
  });

  it("sends one notification event per distinct currency", () => {
    assert.deepEqual(notificationParams(["usd", "btc", "usd", "xyz"]), [
      { quote_currency: "usd" },
      { quote_currency: "btc" },
      { quote_currency: "other" },
    ]);
    assert.deepEqual(notificationParams([]), []);
    assert.deepEqual(notificationTestParams("sent"), { outcome: "sent" });
  });

  it("buckets sections and currencies", () => {
    assert.deepEqual(sectionSelectParams("terminal"), { section: "terminal" });
    assert.deepEqual(sectionSelectParams("/admin"), { section: "other" });
    assert.deepEqual(currencySelectParams("usd-ccl"), { quote_currency: "usd-ccl" });
  });

  it("sends catalog ids for search results, never arbitrary text", () => {
    assert.deepEqual(searchSelectParams("provider", "usd-belo"), {
      result_type: "provider",
      result_id: "usd-belo",
    });
    assert.deepEqual(searchSelectParams("page", "dólar blue hoy"), {
      result_type: "page",
      result_id: "other",
    });
    assert.equal(searchSelectParams("page", "a".repeat(81)).result_id, "other");
  });
});
