/**
 * Minimal `expect` over `node:assert` for unit tests ported from comparatasas.ar (vitest).
 * The repo runs unit tests with `node:test` (`pnpm test`), so only the matchers those tests use
 * are implemented.
 */
import assert from "node:assert/strict";

export function expect<T>(actual: T) {
  return {
    toBe(expected: unknown) {
      assert.strictEqual(actual, expected);
    },
    toEqual(expected: unknown) {
      assert.deepStrictEqual(actual, expected);
    },
    toBeNull() {
      assert.strictEqual(actual, null);
    },
    toBeUndefined() {
      assert.strictEqual(actual, undefined);
    },
    toBeTruthy() {
      assert.ok(actual);
    },
    toBeCloseTo(expected: number, digits = 2) {
      assert.ok(
        Math.abs((actual as number) - expected) < 10 ** -digits / 2,
        `expected ${String(actual)} to be close to ${expected}`,
      );
    },
    toContain(item: unknown) {
      assert.ok(
        (actual as unknown as { includes(value: unknown): boolean }).includes(
          item,
        ),
        `expected ${JSON.stringify(actual)} to contain ${JSON.stringify(item)}`,
      );
    },
    toHaveLength(length: number) {
      assert.strictEqual(
        (actual as unknown as { length: number }).length,
        length,
      );
    },
    toMatch(pattern: RegExp) {
      assert.match(String(actual), pattern);
    },
  };
}
