import { test } from "node:test";
import assert from "node:assert/strict";
import {
  collectSnapLines,
  fitZoom,
  MIN_ELEMENT_SIZE,
  PIXELS_PER_MM,
  resizeRect,
  rotatedBounds,
  roundMm,
  roundRect,
  snapMove,
  snapResize,
  type Rect,
} from "../app/utils/canvasGeometry";

const page = { width: 297, height: 210 };
const box: Rect = { x: 50, y: 40, width: 60, height: 20 };

function close(actual: Rect, expected: Rect) {
  assert.deepEqual(roundRect(actual), roundRect(expected));
}

test("snap lines include page edges, centre and other elements", () => {
  const lines = collectSnapLines(page, [{ x: 10, y: 20, width: 30, height: 40 }]);
  assert.deepEqual(lines.vertical, [0, 148.5, 297, 10, 25, 40]);
  assert.deepEqual(lines.horizontal, [0, 105, 210, 20, 40, 60]);
});

test("moving near the page centre snaps the element's centre onto it", () => {
  const lines = collectSnapLines(page, []);
  // centre at 148.5 + 0.8, inside a 1mm threshold
  const result = snapMove({ x: 119.3, y: 70, width: 60, height: 20 }, lines, 1);
  assert.equal(roundMm(result.x), 118.5);
  assert.deepEqual(result.guides.filter((g) => g.orientation === "vertical"), [{ orientation: "vertical", position: 148.5 }]);
});

test("moving far from every line does not snap", () => {
  const lines = collectSnapLines(page, []);
  const result = snapMove({ x: 30, y: 30, width: 10, height: 10 }, lines, 1);
  assert.equal(result.x, 30);
  assert.equal(result.y, 30);
  assert.deepEqual(result.guides, []);
});

test("snaps to the nearest of several lines", () => {
  const lines = { vertical: [100, 100.6], horizontal: [] };
  assert.equal(snapMove({ x: 100.5, y: 0, width: 10, height: 10 }, lines, 1).x, 100.6);
});

test("dragging the right edge changes only the width", () => {
  close(resizeRect(box, 0, "e", 15, 99), { x: 50, y: 40, width: 75, height: 20 });
});

test("dragging the top left corner keeps the bottom right corner in place", () => {
  close(resizeRect(box, 0, "nw", 10, 5), { x: 60, y: 45, width: 50, height: 15 });
});

test("an element never gets smaller than the minimum or flips over", () => {
  const result = resizeRect(box, 0, "e", -500, 0);
  assert.equal(result.width, MIN_ELEMENT_SIZE);
  assert.equal(result.x, 50);
  const fromLeft = resizeRect(box, 0, "w", 500, 0);
  assert.equal(fromLeft.width, MIN_ELEMENT_SIZE);
  assert.equal(fromLeft.x + fromLeft.width, 110);
});

test("shift on a corner keeps the ratio", () => {
  const result = resizeRect(box, 0, "se", 60, 0, { keepRatio: true });
  assert.equal(result.width / result.height, 3);
  close(result, { x: 50, y: 40, width: 120, height: 40 });
});

test("shift on a side handle grows the other side evenly", () => {
  close(resizeRect(box, 0, "e", 60, 0, { keepRatio: true }), { x: 50, y: 30, width: 120, height: 40 });
});

test("alt grows from the centre", () => {
  close(resizeRect(box, 0, "e", 10, 0, { fromCenter: true }), { x: 40, y: 40, width: 80, height: 20 });
});

test("resizing a rotated element keeps the opposite side fixed on the page", () => {
  // rotated 90 degrees: the element's right edge points down the page
  const start: Rect = { x: 0, y: 0, width: 40, height: 10 };
  const result = resizeRect(start, 90, "e", 0, 20);
  assert.equal(Math.round(result.width), 60);
  // the left edge (now on top) stays where it was: top of the rotated box was at y = 20 - 20 = 0 before and after
  const before = rotatedBounds(start, 90);
  const after = rotatedBounds(result, 90);
  assert.equal(Math.round(after.y * 100) / 100, Math.round(before.y * 100) / 100);
  assert.equal(Math.round(after.height), 60);
});

test("upright bounds of a rotated box", () => {
  close(rotatedBounds({ x: 0, y: 0, width: 40, height: 10 }, 90), { x: 15, y: -15, width: 10, height: 40 });
});

test("resize snapping pulls only the dragged edge", () => {
  const lines = collectSnapLines(page, []);
  const { rect, guides } = snapResize({ x: 200, y: 40, width: 96.4, height: 20 }, "e", lines, 1);
  assert.equal(rect.x, 200);
  assert.equal(roundMm(rect.width), 97);
  assert.deepEqual(guides, [{ orientation: "vertical", position: 297 }]);
});

test("resize snapping on the left edge keeps the right edge", () => {
  const lines = { vertical: [10], horizontal: [] };
  const { rect } = snapResize({ x: 10.6, y: 0, width: 50, height: 10 }, "w", lines, 1);
  assert.equal(rect.x, 10);
  assert.equal(rect.x + rect.width, 60.6);
});

test("fit zoom shows the whole page and never goes above 100%", () => {
  const zoom = fitZoom(page, 900, 700, 0);
  // 900px wide is the tighter side for a landscape page
  assert.ok(Math.abs(zoom - 900 / (297 * PIXELS_PER_MM)) < 1e-9);
  assert.equal(fitZoom(page, 10000, 10000), 1);
});

test("boxes are kept inside the limits the server enforces", async () => {
  const { clampRect } = await import("../app/utils/canvasGeometry");
  const { CANVAS_LIMITS } = await import("../app/utils/canvasTypes");
  assert.deepEqual(clampRect({ x: 1e9, y: -1e9, width: 5000, height: 0.2 }), {
    x: CANVAS_LIMITS.maxPosition,
    y: CANVAS_LIMITS.minPosition,
    width: CANVAS_LIMITS.maxSize,
    height: CANVAS_LIMITS.minSize,
  });
});

test("an element is on the page, partly off it, or off it", async () => {
  const { placementOnPage } = await import("../app/utils/canvasGeometry");
  const a4 = { width: 210, height: 297 };
  assert.equal(placementOnPage({ x: 10, y: 10, width: 50, height: 20 }, a4), "inside");
  assert.equal(placementOnPage({ x: 0, y: 0, width: 210, height: 297 }, a4), "inside");
  assert.equal(placementOnPage({ x: 190, y: 10, width: 50, height: 20 }, a4), "partly");
  assert.equal(placementOnPage({ x: 300, y: 10, width: 50, height: 20 }, a4), "outside");
  assert.equal(placementOnPage({ x: -60, y: 10, width: 50, height: 20 }, a4), "outside");
});

test("box around several boxes", async () => {
  const { unionRect } = await import("../app/utils/canvasGeometry");
  assert.deepEqual(unionRect([{ x: 10, y: 20, width: 10, height: 5 }, { x: 0, y: 30, width: 5, height: 10 }]), { x: 0, y: 20, width: 20, height: 20 });
  assert.equal(unionRect([]), null);
});

test("drag box picks boxes it touches", async () => {
  const { rectsTouch, rectFromPoints } = await import("../app/utils/canvasGeometry");
  const box = rectFromPoints(50, 50, 10, 10);
  assert.deepEqual(box, { x: 10, y: 10, width: 40, height: 40 });
  assert.equal(rectsTouch(box, { x: 45, y: 45, width: 20, height: 20 }), true);
  assert.equal(rectsTouch(box, { x: 51, y: 10, width: 5, height: 5 }), false);
});

test("align moves each box to the shared edge or centre", async () => {
  const { alignmentOffsets } = await import("../app/utils/canvasGeometry");
  const rects = [{ x: 10, y: 0, width: 20, height: 10 }, { x: 40, y: 30, width: 10, height: 10 }];
  assert.deepEqual(alignmentOffsets(rects, "left"), [{ dx: 0, dy: 0 }, { dx: -30, dy: 0 }]);
  assert.deepEqual(alignmentOffsets(rects, "right"), [{ dx: 20, dy: 0 }, { dx: 0, dy: 0 }]);
  assert.deepEqual(alignmentOffsets(rects, "center"), [{ dx: 10, dy: 0 }, { dx: -15, dy: 0 }]);
  assert.deepEqual(alignmentOffsets(rects, "bottom"), [{ dx: 0, dy: 30 }, { dx: 0, dy: 0 }]);
  assert.deepEqual(alignmentOffsets(rects, "middle"), [{ dx: 0, dy: 15 }, { dx: 0, dy: -15 }]);
});

test("shapes with other elements on them count as backgrounds", async () => {
  const { backgroundIds } = await import("../app/utils/canvasGeometry");
  const { createCanvasElement } = await import("../app/utils/canvasTypes");
  const el = (type: "rectangle" | "text" | "line", id: string, x: number, y: number, width: number, height: number) => ({
    ...createCanvasElement(type, id),
    x,
    y,
    width,
    height,
    rotation: 0,
  });
  const frame = el("rectangle", "frame", 0, 0, 100, 100);
  const title = el("text", "title", 10, 10, 50, 10);
  const lonely = el("rectangle", "lonely", 150, 0, 20, 20);
  const textBox = el("text", "big_text", 0, 120, 100, 50);
  const inside = el("line", "rule", 10, 130, 20, 1);
  const ids = backgroundIds([frame, title, lonely, textBox, inside]);
  assert.deepEqual([...ids], ["frame"]);
  // a shape drawn above the text does not hold it
  assert.equal(backgroundIds([title, frame]).size, 0);
});

test("layer moves jump past the next overlapping element and skip moves that change nothing", async () => {
  const { layerMoveTarget } = await import("../app/utils/canvasGeometry");
  const { createCanvasElement } = await import("../app/utils/canvasTypes");
  const el = (id: string, x: number) => ({ ...createCanvasElement("rectangle", id), x, y: 0, width: 10, height: 10, rotation: 0 });
  // a and c overlap, b is far away, d only shares an edge with c
  const list = [el("a", 0), el("b", 50), el("c", 5), el("d", 15)];
  assert.equal(layerMoveTarget(list, 0, "forward"), 2);
  assert.equal(layerMoveTarget(list, 0, "front"), 3);
  assert.equal(layerMoveTarget(list, 2, "backward"), 0);
  assert.equal(layerMoveTarget(list, 2, "back"), 0);
  assert.equal(layerMoveTarget(list, 1, "forward"), null);
  assert.equal(layerMoveTarget(list, 1, "back"), null);
  assert.equal(layerMoveTarget(list, 2, "forward"), null);
});
