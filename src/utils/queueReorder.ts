export interface QueueReorderResult<T> {
  items: T[];
  currentIndex: number;
}

/**
 * Pure helper to move an item within a playback queue while keeping
 * `currentIndex` pointing at the actively playing track.
 */
export function reorderQueueList<T>(
  items: readonly T[],
  currentIndex: number,
  fromIndex: number,
  toIndex: number,
): QueueReorderResult<T> {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return { items: [...items], currentIndex };
  }

  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);

  let nextCurrent = currentIndex;
  if (currentIndex === fromIndex) {
    nextCurrent = toIndex;
  } else if (fromIndex < currentIndex && toIndex >= currentIndex) {
    nextCurrent = currentIndex - 1;
  } else if (fromIndex > currentIndex && toIndex <= currentIndex) {
    nextCurrent = currentIndex + 1;
  }

  return { items: next, currentIndex: nextCurrent };
}

/**
 * Resolves the target array index when dropping an item before/after `hoverIndex`.
 */
export function resolveDropTargetIndex(
  dragIndex: number,
  hoverIndex: number,
  position: "above" | "below",
  length: number,
): number {
  if (length <= 1) return 0;
  const rawInsertSlot = position === "below" ? hoverIndex + 1 : hoverIndex;
  const adjusted = dragIndex < rawInsertSlot ? rawInsertSlot - 1 : rawInsertSlot;
  return Math.max(0, Math.min(length - 1, adjusted));
}
