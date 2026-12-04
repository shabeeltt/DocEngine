import { test } from "node:test";
import assert from "node:assert/strict";
import { checkRateLimit } from "../app/utils/rateLimiter";

test("allows up to the limit, then blocks", () => {
  const id = `test-${Math.random()}`;
  assert.equal(checkRateLimit(id, 2), true);
  assert.equal(checkRateLimit(id, 2), true);
  assert.equal(checkRateLimit(id, 2), false);
});

test("callers are counted separately", () => {
  assert.equal(checkRateLimit(`a-${Math.random()}`, 1), true);
  assert.equal(checkRateLimit(`b-${Math.random()}`, 1), true);
});
