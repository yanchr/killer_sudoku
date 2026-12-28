export interface Point { x: number; y: number }
export interface NumberKey { digit: number; left: number; right: number; top: number; bottom: number }

function keyAt(point: Point, keys: NumberKey[]): number | null {
  return keys.find(key => point.x >= key.left && point.x < key.right && point.y >= key.top && point.y < key.bottom)?.digit ?? null;
}

// Include keys crossed between events, even when a fast swipe skips their centers.
function crossedDigits(from: Point, to: Point, keys: NumberKey[]): number[] {
  const hits: { digit: number; at: number }[] = [];
  for (const key of keys) {
    let enter = 0, leave = 1;
    for (const [start, end, low, high] of [
      [from.x, to.x, key.left, key.right],
      [from.y, to.y, key.top, key.bottom],
    ]) {
      const delta = end - start;
      if (delta === 0) {
        if (start < low || start >= high) { enter = 2; break; }
      } else {
        const a = (low - start) / delta, b = (high - start) / delta;
        enter = Math.max(enter, Math.min(a, b));
        leave = Math.min(leave, Math.max(a, b));
      }
    }
    // A boundary touched at a single instant is not an entry into the adjacent key.
    if (enter < leave || (enter === leave && keyAt(to, [key]) === key.digit)) hits.push({ digit: key.digit, at: enter });
  }
  hits.sort((a, b) => a.at - b.at);
  return hits.map(hit => hit.digit);
}

export class NotesSwipe {
  private previous: Point;
  private activeDigit: number | null = null;
  private direction: -1 | 0 | 1 = 0;
  private extreme: Point;

  constructor(start: Point, private keys: NumberKey[]) {
    this.previous = start;
    this.extreme = start;
  }

  move(point: Point): number[] {
    const toggles: number[] = [];
    const delta = point.x - this.extreme.x;
    const nextDirection = Math.sign(delta) as -1 | 0 | 1;

    if (this.direction === 0) {
      if (Math.abs(delta) >= 8) {
        this.direction = nextDirection;
        this.extreme = point;
      }
    } else if (nextDirection === this.direction) {
      this.extreme = point;
    } else if (Math.abs(delta) >= 8) {
      // Count the turnaround key again, so 1→9→1 clears all nine notes.
      // Requiring deliberate movement avoids toggling repeatedly from finger jitter.
      const turnaround = keyAt(this.extreme, this.keys);
      const key = this.keys.find(key => key.digit === turnaround);
      if (key && point.y >= key.top && point.y < key.bottom) toggles.push(key.digit);
      this.direction = nextDirection;
      this.extreme = point;
    }

    let last = this.activeDigit;
    for (const digit of crossedDigits(this.previous, point, this.keys)) {
      if (digit !== last) toggles.push(digit);
      last = digit;
    }
    this.activeDigit = keyAt(point, this.keys);
    this.previous = point;
    return toggles;
  }
}
