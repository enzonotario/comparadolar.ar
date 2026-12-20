import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { nextTableSortDesc } from "./table-sort";

describe("nextTableSortDesc", () => {
  it("starts descending when the useful default is highest first", () => {
    assert.equal(nextTableSortDesc(false, true), true);
  });

  it("starts ascending when the useful default is lowest first", () => {
    assert.equal(nextTableSortDesc(false, false), false);
    assert.equal(nextTableSortDesc(false), false);
  });

  it("toggles from ascending to descending", () => {
    assert.equal(nextTableSortDesc("asc", true), true);
    assert.equal(nextTableSortDesc("asc", false), true);
  });

  it("toggles from descending to ascending", () => {
    assert.equal(nextTableSortDesc("desc", true), false);
    assert.equal(nextTableSortDesc("desc", false), false);
  });
});
