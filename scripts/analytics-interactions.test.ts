import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { INTERACTION_EVENT_NAMES } from "../app/lib/analytics-events";
import {
  buildInteractionEvents,
  createDimensionProbe,
  INTERACTION_BREAKDOWNS,
} from "./analytics-interactions";

describe("interaction events", () => {
  it("lists every event in order with zeros for missing data", () => {
    const events = buildInteractionEvents(
      [{ event: "section_select", count: 12, users: 4 }],
      new Map([
        [
          "section_select",
          [
            { value: "terminal", count: 2 },
            { value: "charts", count: 10 },
          ],
        ],
      ]),
    );
    assert.deepEqual(
      events.map((e) => e.event),
      [...INTERACTION_EVENT_NAMES],
    );
    const section = events.find((e) => e.event === "section_select")!;
    assert.equal(section.count, 12);
    assert.equal(section.param, "section");
    assert.deepEqual(
      section.breakdown?.map((row) => row.value),
      ["charts", "terminal"],
    );
    const pwa = events.find((e) => e.event === "pwa_install")!;
    assert.deepEqual([pwa.count, pwa.users, pwa.breakdown], [0, 0, null]);
  });

  it("has a breakdown spec for every event", () => {
    assert.deepEqual(
      INTERACTION_BREAKDOWNS.map((spec) => spec.event).sort(),
      [...INTERACTION_EVENT_NAMES].sort(),
    );
  });
});

describe("createDimensionProbe", () => {
  it("probes an unregistered dimension once and reports it", async () => {
    const probe = createDimensionProbe();
    let calls = 0;
    const rejected = async () => {
      calls += 1;
      throw Object.assign(new Error(""), { code: 3 });
    };
    assert.equal(await probe.attempt(["currency"], rejected), null);
    assert.equal(await probe.attempt(["currency"], rejected), null);
    assert.equal(calls, 1);
    assert.deepEqual(await probe.attempt(["outcome"], async () => [1]), [1]);
    assert.deepEqual(probe.status(), { currency: false, outcome: true });
  });

  it("rethrows errors that are not about dimensions", async () => {
    const probe = createDimensionProbe();
    await assert.rejects(
      probe.attempt(["currency"], async () => {
        throw new Error("quota exceeded");
      }),
      /quota/,
    );
  });
});
