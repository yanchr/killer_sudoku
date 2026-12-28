import { test } from 'node:test';
import assert from 'node:assert/strict';
import puzzles from '../src/data/puzzles.json';
import { countSolutions, solveLogical, validatePuzzle } from '../src/engine/solver';
import { generateCandidate } from '../src/engine/generator';
import type { Puzzle } from '../src/types';
for (const p of puzzles as Puzzle[]) test(`verified unique and logical: ${p.id}`,()=>{
  assert.equal(validatePuzzle(p.cages,p.solution),true);
  const result=countSolutions(p.cages);
  assert.equal(result.interrupted,false);assert.equal(result.count,1);assert.deepEqual(result.solution,p.solution);
  const logic=solveLogical(p.cages);assert.equal(logic.solved,true);assert.deepEqual(logic.values,p.solution);assert.ok(logic.difficulty.advanced>=2);
});
test('ambiguous clues are rejected',()=>{const result=countSolutions([]);assert.equal(result.interrupted,false);assert.equal(result.count,2);});
test('impossible clues return no solution',()=>{const p=structuredClone(puzzles[0]);p.cages[0].sum=0;assert.equal(countSolutions(p.cages).count,0);assert.equal(validatePuzzle(p.cages,p.solution),false);});
test('work limits are inconclusive rather than proof',()=>{const result=countSolutions(puzzles[0].cages,{limit:1});assert.equal(result.interrupted,true);});
test('cage connectivity and coverage are checked',()=>{
 const p=structuredClone(puzzles[0]);p.cages[0].cells.push(p.cages[1].cells[0]);assert.equal(validatePuzzle(p.cages,p.solution),false);
});
test('generator is deterministic and produces separately verified expert puzzles',()=>{
 const a=generateCandidate(17006),b=generateCandidate(17006);assert.ok(a);assert.deepEqual(a,b);assert.equal(countSolutions(a.cages).count,1);assert.ok(a.cages.every(c=>c.cells.length>=2));
});

test('independent reference solver confirms every bundled puzzle',async()=>{
 const { referenceCount }=await import('./reference-solver');
 for(const p of puzzles){const result=referenceCount(p.cages);assert.equal(result.count,1,p.id);assert.deepEqual(result.solution,p.solution,p.id);}
});
