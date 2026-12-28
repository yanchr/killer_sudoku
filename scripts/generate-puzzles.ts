import { writeFileSync } from 'node:fs';
import { generateCandidate } from '../src/engine/generator';
import type { Puzzle } from '../src/types';
const puzzles: Puzzle[] = [];
const target = Number(process.argv[2] || 16);
for (let seed = 17001; puzzles.length < target && seed < 18001; seed++) {
  const p = generateCandidate(seed);
  if (p) { puzzles.push(p); console.log(`${puzzles.length}/${target}: ${p.id}, ${p.cages.length} cages, advanced ${p.difficulty.advanced}`); }
  if (seed % 10 === 0) console.log(`Checked seed ${seed}`);
}
if (puzzles.length < target) throw new Error(`Only generated ${puzzles.length} puzzles`);
writeFileSync('src/data/puzzles.json', JSON.stringify(puzzles));
console.log(`Saved ${puzzles.length} verified puzzles`);
