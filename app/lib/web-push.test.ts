import test from "node:test";
import assert from "node:assert/strict";

import { hasDifferentServerKey, urlBase64ToUint8Array } from "./web-push";

test("urlBase64ToUint8Array decodifica base64url sin padding", () => {
  const bytes = Uint8Array.from([0, 1, 250, 251, 252, 253, 254, 255]);
  const encoded = Buffer.from(bytes).toString("base64url");
  assert.deepEqual([...urlBase64ToUint8Array(encoded)], [...bytes]);
});

test("hasDifferentServerKey detecta claves VAPID distintas", () => {
  const key = Uint8Array.from([1, 2, 3]);
  assert.equal(hasDifferentServerKey(null, key), false);
  assert.equal(
    hasDifferentServerKey(Uint8Array.from([1, 2, 3]).buffer, key),
    false,
  );
  assert.equal(
    hasDifferentServerKey(Uint8Array.from([1, 2, 4]).buffer, key),
    true,
  );
  assert.equal(
    hasDifferentServerKey(Uint8Array.from([1, 2]).buffer, key),
    true,
  );
});
