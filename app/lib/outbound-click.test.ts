import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isMiddleClick, outboundClickHandlers } from "./outbound-click";

describe("outboundClickHandlers", () => {
  it("fires on click and on middle-button auxclick only", () => {
    const fired: number[] = [];
    const handlers = outboundClickHandlers<{ button: number }>((event) =>
      fired.push(event.button),
    );
    handlers.onClick({ button: 0 });
    handlers.onAuxclick({ button: 1 });
    handlers.onAuxclick({ button: 2 });
    handlers.onAuxclick({ button: 3 });
    assert.deepEqual(fired, [0, 1]);
  });

  it("detects the middle button", () => {
    assert.equal(isMiddleClick({ button: 1 }), true);
    assert.equal(isMiddleClick({ button: 0 }), false);
    assert.equal(isMiddleClick({}), false);
    assert.equal(isMiddleClick(null), false);
  });
});
