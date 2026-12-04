import { test } from "node:test";
import assert from "node:assert/strict";
import { pushHistory, undoHistory, redoHistory, History } from "../app/utils/undoHistory";

const start: History<string> = { past: [], present: "a", future: [] };

test("undo and redo walk back and forward", () => {
  let h = pushHistory(start, "b", false);
  h = pushHistory(h, "c", false);
  h = undoHistory(h);
  assert.equal(h.present, "b");
  h = undoHistory(h);
  assert.equal(h.present, "a");
  h = redoHistory(h);
  assert.equal(h.present, "b");
});

test("merged changes become one undo step", () => {
  let h = pushHistory(start, "ab", false);
  h = pushHistory(h, "abc", true);
  h = pushHistory(h, "abcd", true);
  h = undoHistory(h);
  assert.equal(h.present, "a");
});

test("a new change clears redo", () => {
  let h = pushHistory(start, "b", false);
  h = undoHistory(h);
  h = pushHistory(h, "x", false);
  assert.deepEqual(h.future, []);
  assert.equal(redoHistory(h).present, "x");
});

test("undo with nothing to undo changes nothing", () => {
  assert.equal(undoHistory(start), start);
});
