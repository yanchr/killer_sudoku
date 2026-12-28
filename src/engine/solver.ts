import type { Cage, Difficulty } from '../types';
export const ALL = 0x1ff;
export const bit = (n: number) => 1 << (n - 1);
export const digits = (m: number) => Array.from({ length: 9 }, (_, i) => i + 1).filter(n => m & bit(n));
export const countBits = (n: number): number => { let c = 0; for (; n; n &= n - 1) c++; return c; };
export const UNITS = [
  ...Array.from({ length: 9 }, (_, r) => Array.from({ length: 9 }, (_, c) => r * 9 + c)),
  ...Array.from({ length: 9 }, (_, c) => Array.from({ length: 9 }, (_, r) => r * 9 + c)),
  ...Array.from({ length: 9 }, (_, b) => Array.from({ length: 9 }, (_, k) => Math.floor(b / 3) * 27 + (b % 3) * 3 + Math.floor(k / 3) * 9 + k % 3)),
];
export const PEERS = Array.from({ length: 81 }, (_, i) => [...new Set(UNITS.filter(u => u.includes(i)).flat())].filter(j => i !== j));
export const neighbors = (i: number) => [i % 9 > 0 ? i - 1 : -1, i % 9 < 8 ? i + 1 : -1, i >= 9 ? i - 9 : -1, i < 72 ? i + 9 : -1].filter(j => j >= 0);
export interface Constraint { cells: number[]; sum: number; distinct: boolean }
class Interrupted extends Error {}
interface Budget { ticks: number; limit: number; deadline: number }
const tick = (b: Budget) => { if (++b.ticks > b.limit || (b.ticks % 2048 === 0 && Date.now() > b.deadline)) throw new Interrupted(); };

// Enumerate only assignments consistent with each cell's candidates. No answer grid is used.
function support(c: Constraint, masks: number[], b: Budget): number[] | null {
  const order = c.cells.map((cell, pos) => ({ cell, pos })).sort((a, d) => countBits(masks[a.cell]) - countBits(masks[d.cell]));
  const allowed = c.cells.map(() => 0), assignment: number[] = []; let found = false;
  function visit(k: number, remaining: number, used: number) {
    tick(b);
    if (k === order.length) {
      if (remaining === 0) { found = true; for (let j = 0; j < k; j++) allowed[order[j].pos] |= bit(assignment[j]); }
      return;
    }
    let min = 0, max = 0;
    for (let j = k; j < order.length; j++) {
      const opts = digits(masks[order[j].cell] & (c.distinct ? ~used : ALL));
      if (!opts.length) return;
      min += opts[0]; max += opts[opts.length - 1];
    }
    if (remaining < min || remaining > max) return;
    for (const n of digits(masks[order[k].cell] & (c.distinct ? ~used : ALL))) {
      assignment[k] = n; visit(k + 1, remaining - n, used | bit(n));
    }
  }
  visit(0, c.sum, 0);
  return found ? allowed : null;
}
function derivedConstraints(cages: Cage[]): Constraint[] {
  const result: Constraint[] = [], seen = new Set<string>();
  for (const unit of UNITS) {
    const inside = cages.filter(c => c.cells.every(i => unit.includes(i)));
    const remainder = unit.filter(i => !inside.some(c => c.cells.includes(i)));
    const sum = 45 - inside.reduce((s, c) => s + c.sum, 0);
    if (remainder.length > 0 && remainder.length <= 4) result.push({ cells: remainder, sum, distinct: true });
    const touching = cages.filter(c => c.cells.some(i => unit.includes(i)));
    const outside = touching.flatMap(c => c.cells).filter(i => !unit.includes(i));
    if (outside.length > 0 && outside.length <= 3) result.push({ cells: outside, sum: touching.reduce((s, c) => s + c.sum, 0) - 45, distinct: false });
  }
  return result.filter(c => { const key = [...c.cells].sort((a,b)=>a-b).join(',') + ':' + c.sum; if (seen.has(key)) return false; seen.add(key); return true; });
}
interface Propagation { ok: boolean; trace: Difficulty['trace'] }
function propagate(masks: number[], cages: Cage[], b: Budget, advanced: boolean): Propagation {
  const trace: Difficulty['trace'] = [];
  const extra = advanced ? derivedConstraints(cages) : [];
  function record(technique: string, changes: number) { if (changes) trace.push({ technique, changes }); }
  function constrain(c: Constraint): number {
    const supported = support(c, masks, b); if (!supported) return -1;
    let changed = 0;
    c.cells.forEach((cell, pos) => { const next = masks[cell] & supported[pos]; if (next !== masks[cell]) { changed += countBits(masks[cell]) - countBits(next); masks[cell] = next; } });
    return changed;
  }
  for (let iteration = 0; iteration < 250; iteration++) {
    tick(b); let changed = 0;
    for (const unit of UNITS) {
      let fixed = 0;
      for (const cell of unit) if (countBits(masks[cell]) === 1) { if (fixed & masks[cell]) return { ok: false, trace }; fixed |= masks[cell]; }
      for (const cell of unit) if (countBits(masks[cell]) !== 1) {
        const next = masks[cell] & ~fixed; if (!next) return { ok: false, trace };
        if (next !== masks[cell]) { changed++; record('Singles', 1); masks[cell] = next; }
      }
      for (let n = 1; n <= 9; n++) {
        const cells = unit.filter(i => masks[i] & bit(n)); if (!cells.length) return { ok: false, trace };
        if (cells.length === 1 && masks[cells[0]] !== bit(n)) { masks[cells[0]] = bit(n); changed++; record('Hidden singles', 1); }
      }
    }
    for (const cage of cages) { const c = constrain({ ...cage, distinct: true }); if (c < 0) return { ok: false, trace }; changed += c; record('Cage combinations', c); }
    if (changed) continue;
    if (!advanced) return { ok: true, trace };
    for (const c of extra) { const d = constrain(c); if (d < 0) return { ok: false, trace }; changed += d; record('45 rule', d); }
    if (changed) continue;
    // Naked pairs/triples in houses and cages; locked candidates between houses.
    for (const unit of [...UNITS, ...cages.map(c => c.cells)]) {
      const cells = unit.filter(i => countBits(masks[i]) > 1 && countBits(masks[i]) <= 3);
      for (let a = 0; a < cells.length; a++) for (let z = a + 1; z < cells.length; z++) {
        const sets = [[cells[a], cells[z]], ...cells.slice(z + 1).map(k => [cells[a], cells[z], k])];
        for (const subset of sets) {
          const union = subset.reduce((m, cell) => m | masks[cell], 0);
          if (countBits(union) !== subset.length) continue;
          for (const cell of unit) if (!subset.includes(cell)) {
            const next = masks[cell] & ~union; if (!next) return { ok: false, trace };
            if (next !== masks[cell]) { masks[cell] = next; changed++; record('Pairs and triples', 1); }
          }
        }
      }
    }
    for (const unit of UNITS) for (let n = 1; n <= 9; n++) {
      const places = unit.filter(i => masks[i] & bit(n));
      if (places.length < 2 || places.length > 3) continue;
      for (const other of UNITS) if (other !== unit && places.every(i => other.includes(i))) {
        for (const cell of other) if (!unit.includes(cell) && (masks[cell] & bit(n))) { masks[cell] &= ~bit(n); changed++; record('Locked candidates', 1); if (!masks[cell]) return { ok: false, trace }; }
      }
    }
    if (!changed) return { ok: true, trace };
  }
  throw new Interrupted();
}
export function solveLogical(cages: Cage[], limit = 1_500_000): { solved: boolean; values: number[]; difficulty: Difficulty; interrupted: boolean } {
  const masks = Array(81).fill(ALL) as number[];
  try {
    const result = propagate(masks, cages, { ticks: 0, limit, deadline: Date.now() + 2500 }, true);
    const techniques: Record<string, number> = {};
    for (const t of result.trace) techniques[t.technique] = (techniques[t.technique] || 0) + t.changes;
    const advanced = result.trace.filter(t => !['Singles', 'Hidden singles', 'Cage combinations'].includes(t.technique)).reduce((s, t) => s + t.changes, 0);
    return { solved: result.ok && masks.every(m => countBits(m) === 1), values: masks.map(m => countBits(m) === 1 ? digits(m)[0] : 0), difficulty: { score: advanced * 5 + result.trace.length, advanced, techniques, trace: result.trace }, interrupted: false };
  } catch (e) { if (!(e instanceof Interrupted)) throw e; return { solved: false, values: [], difficulty: { score: 0, advanced: 0, techniques: {}, trace: [] }, interrupted: true }; }
}
export function countSolutions(cages: Cage[], options: { limit?: number; ms?: number } = {}): { count: number; solution: number[] | null; interrupted: boolean } {
  const b = { ticks: 0, limit: options.limit ?? 2_000_000, deadline: Date.now() + (options.ms ?? 3000) };
  let count = 0, solution: number[] | null = null;
  function search(masks: number[]) {
    if (count >= 2) return;
    if (!propagate(masks, cages, b, false).ok) return;
    let chosen = -1, size = 10;
    for (let i = 0; i < 81; i++) { const c = countBits(masks[i]); if (c > 1 && c < size) { size = c; chosen = i; } }
    if (chosen < 0) { count++; solution = masks.map(m => digits(m)[0]); return; }
    for (const n of digits(masks[chosen])) { const copy = [...masks]; copy[chosen] = bit(n); search(copy); if (count >= 2) return; }
  }
  try { search(Array(81).fill(ALL)); return { count, solution, interrupted: false }; }
  catch (e) { if (!(e instanceof Interrupted)) throw e; return { count, solution, interrupted: true }; }
}
export function validatePuzzle(cages: Cage[], solution: number[]): boolean {
  if (solution.length !== 81 || solution.some(n => !Number.isInteger(n) || n < 1 || n > 9)) return false;
  if (UNITS.some(u => new Set(u.map(i => solution[i])).size !== 9)) return false;
  const all = cages.flatMap(c => c.cells);
  if (all.length !== 81 || new Set(all).size !== 81 || all.some(i => !Number.isInteger(i) || i < 0 || i > 80)) return false;
  return cages.every(c => {
    if (c.cells.length < 2 || c.cells.length > 9 || new Set(c.cells.map(i => solution[i])).size !== c.cells.length || c.cells.reduce((s, i) => s + solution[i], 0) !== c.sum) return false;
    const seen = new Set([c.cells[0]]), todo = [c.cells[0]];
    while (todo.length) for (const n of neighbors(todo.pop()!)) if (c.cells.includes(n) && !seen.has(n)) { seen.add(n); todo.push(n); }
    return seen.size === c.cells.length;
  });
}
