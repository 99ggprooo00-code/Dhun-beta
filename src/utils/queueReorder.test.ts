import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { reorderQueueList, resolveDropTargetIndex } from "./queueReorder";

describe("queueReorder", () => {
  it("moves items forward and shifts currentIndex accurately", () => {
    const items = ["a", "b", "c", "d"];
    // Moving active track (index 1: "b") to index 3
    const res1 = reorderQueueList(items, 1, 1, 3);
    assert.deepEqual(res1.items, ["a", "c", "d", "b"]);
    assert.equal(res1.currentIndex, 3);

    // Moving track before active (0 -> 2) while active is 1
    const res2 = reorderQueueList(items, 1, 0, 2);
    assert.deepEqual(res2.items, ["b", "c", "a", "d"]);
    assert.equal(res2.currentIndex, 0);

    // Moving track after active (3 -> 0) while active is 1
    const res3 = reorderQueueList(items, 1, 3, 0);
    assert.deepEqual(res3.items, ["d", "a", "b", "c"]);
    assert.equal(res3.currentIndex, 2);
  });

  it("ignores out-of-range or no-op moves", () => {
    const items = ["a", "b"];
    const res = reorderQueueList(items, 0, -1, 1);
    assert.deepEqual(res.items, ["a", "b"]);
    assert.equal(res.currentIndex, 0);
  });

  it("computes accurate drop target indices for above/below insertion", () => {
    // Dragging item 0 below item 2 -> ends up at index 2
    assert.equal(resolveDropTargetIndex(0, 2, "below", 5), 2);
    // Dragging item 0 above item 2 -> ends up at index 1
    assert.equal(resolveDropTargetIndex(0, 2, "above", 5), 1);
    // Dragging item 3 above item 1 -> ends up at index 1
    assert.equal(resolveDropTargetIndex(3, 1, "above", 5), 1);
    // Dragging item 3 below item 1 -> ends up at index 2
    assert.equal(resolveDropTargetIndex(3, 1, "below", 5), 2);
  });
});
