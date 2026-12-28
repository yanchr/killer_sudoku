export interface Point { x: number; y: number }
export interface NumberKey { digit: number; left: number; right: number; top: number; bottom: number }

// Include keys crossed between events, even when a fast swipe skips over their centers.
export function crossedDigits(from: Point, to: Point, keys: NumberKey[], seen: Set<number>): number[] {
  const hits: { digit: number; at: number }[] = [];
  for (const key of keys) {
    let enter = 0, leave = 1;
    for (const [start, end, low, high] of [
      [from.x, to.x, key.left, key.right],
      [from.y, to.y, key.top, key.bottom],
    ]) {
      const delta = end - start;
      if (delta === 0) {
        if (start < low || start > high) { enter = 2; break; }
      } else {
        const a = (low - start) / delta, b = (high - start) / delta;
        enter = Math.max(enter, Math.min(a, b));
        leave = Math.min(leave, Math.max(a, b));
      }
    }
    if (enter <= leave && !seen.has(key.digit)) hits.push({ digit: key.digit, at: enter });
  }
  hits.sort((a, b) => a.at - b.at);
  for (const hit of hits) seen.add(hit.digit);
  return hits.map(hit => hit.digit);
}
