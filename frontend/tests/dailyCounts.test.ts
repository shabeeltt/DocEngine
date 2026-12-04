import { test } from "node:test";
import assert from "node:assert/strict";
import { countPerDay, niceTop } from "../app/utils/dailyCounts";

test("logs are counted on their own day, oldest first", () => {
  const now = new Date(2026, 11, 5, 15, 0);
  const at = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString();
  const days = countPerDay(
    [
      { created_at: at(5, 9), status: "success" },
      { created_at: at(5, 23), status: "failed" },
      { created_at: at(3, 1), status: "success" },
      { created_at: at(1, 1), status: "success" }, // outside the 3 day window
    ],
    3,
    now
  );
  assert.equal(days.length, 3);
  assert.deepEqual(days.map((d) => [d.success, d.failed]), [[1, 0], [0, 0], [1, 1]]);
  assert.equal(new Date(days[2].start).getDate(), 5);
});

test("axis top is a round number", () => {
  assert.equal(niceTop(0), 4);
  assert.equal(niceTop(3), 4);
  assert.equal(niceTop(9), 12);
  assert.equal(niceTop(37), 40);
  assert.equal(niceTop(130), 200);
});
