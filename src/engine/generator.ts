import type { Cage, Puzzle } from '../types';
import { neighbors, solveLogical, countSolutions, validatePuzzle } from './solver';
export function randomSource(seed: number) { let a = seed >>> 0; return () => { a += 0x6D2B79F5; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const shuffled = <T,>(xs: T[], rand: () => number): T[] => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function solutionGrid(rand: () => number): number[] {
  const groups = () => shuffled([0,1,2], rand).flatMap(b => shuffled([0,1,2], rand).map(i => b * 3 + i));
  const rows = groups(), cols = groups(), nums = shuffled([1,2,3,4,5,6,7,8,9], rand);
  return rows.flatMap(r => cols.map(c => nums[(r * 3 + Math.floor(r / 3) + c) % 9]));
}
export function generateCandidate(seed: number): Puzzle | null {
  const rand = randomSource(seed), solution = solutionGrid(rand);
  let cages: Cage[] = Array.from({ length: 81 }, (_, i) => ({ cells: [i], sum: solution[i] }));
  const canMerge = (a: Cage, b: Cage, max: number) => a !== b && a.cells.length + b.cells.length <= max && a.cells.some(i => neighbors(i).some(j => b.cells.includes(j))) && new Set([...a.cells,...b.cells].map(i => solution[i])).size === a.cells.length + b.cells.length;
  function merge(a: Cage, b: Cage) { a.cells = [...a.cells,...b.cells].sort((x,y)=>x-y); a.sum += b.sum; cages = cages.filter(c => c !== b); }
  // Eliminate all singleton cages first, including isolated remaining cells.
  for (const cell of shuffled(Array.from({ length: 81 }, (_, i) => i), rand)) {
    const a = cages.find(c => c.cells.includes(cell))!; if (a.cells.length > 1) continue;
    const choices = shuffled(cages.filter(b => canMerge(a,b,5)), rand).sort((x,y)=>x.cells.length-y.cells.length);
    if (!choices.length) return null; merge(a, choices[0]);
  }
  // Grow cages, checking progressively harder partitions. Keep the last logically solvable expert partition.
  let best: Puzzle | null = null;
  for (let step = 0; step < 24; step++) {
    if (step > 2) {
      const logic = solveLogical(cages, 450_000);
      if (logic.solved && logic.difficulty.advanced >= 2 && logic.difficulty.score >= 100) {
        const proof = countSolutions(cages, { limit: 550_000, ms: 1200 });
        if (!proof.interrupted && proof.count === 1 && validatePuzzle(cages, solution) && proof.solution?.every((n,i)=>n===solution[i]) && logic.values.every((n,i)=>n===solution[i])) {
          best = { id: `ks-v1-${seed}-${step}`, seed, version: 1, cages: structuredClone(cages), solution, difficulty: logic.difficulty };
          if (logic.difficulty.advanced >= 12 || step > 11) return best;
        }
      }
      if (logic.interrupted) break;
    }
    const pairs: [Cage,Cage][] = [];
    for (let a = 0; a < cages.length; a++) for (let b = a+1; b < cages.length; b++) if (canMerge(cages[a], cages[b], 5)) pairs.push([cages[a],cages[b]]);
    if (!pairs.length) break;
    const pair = pairs[Math.floor(rand()*pairs.length)]; merge(...pair);
  }
  return best;
}
