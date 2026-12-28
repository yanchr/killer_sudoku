import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stats, densityGroups, filterAttempts, DEFAULT_FILTERS } from '../src/analysis';
import { markSolutionUsed, newAttempt, enter, undo, archiveCurrent } from '../src/game';
import { DEFAULT_SETTINGS, freshStore, type Puzzle } from '../src/types';
import puzzles from '../src/data/puzzles.json';
const p=puzzles[0] as Puzzle;
test('known data has correct mean, median and sample SD',()=>{const s=stats([60,120,180,240]);assert.equal(s.mean,150);assert.equal(s.median,150);assert.ok(Math.abs(s.sd!-Math.sqrt(6000))<1e-9);});
test('empty and single observations never invent zero SD',()=>{assert.deepEqual(stats([]),{count:0,mean:null,median:null,sd:null});assert.equal(stats([120]).sd,null);assert.equal(stats([60,120,600]).median,120);});
test('default filters exclude unfinished and revealed games',()=>{
 const a=newAttempt(p,DEFAULT_SETTINGS);a.status='completed';const b=structuredClone(a);b.revealed=true;const c=structuredClone(a);c.status='abandoned';assert.deepEqual(filterAttempts([a,b,c],DEFAULT_FILTERS),[a]);
});
test('assistance and replay filters use recorded values',()=>{const a=newAttempt(p,DEFAULT_SETTINGS);a.status='completed';a.replay=true;assert.equal(filterAttempts([a],{...DEFAULT_FILTERS,replay:'no'}).length,0);assert.equal(filterAttempts([a],{...DEFAULT_FILTERS,autoRemove:'no'}).length,0);});
test('density curves normalize to one over nonnegative time',()=>{
 const a=[10,20,30,40,50,60].map(minutes=>({...newAttempt(p,DEFAULT_SETTINGS),elapsedMs:minutes*60000}));
 const curve=densityGroups(a)[0].curve;assert.ok(curve.length>100);let area=0;
 for(let i=1;i<curve.length;i++)area+=(curve[i][0]-curve[i-1][0])*(curve[i][1]+curve[i-1][1])/2;
 assert.ok(Math.abs(area-1)<.001);assert.ok(curve.every(([x,y])=>x>=0&&y>=0&&Number.isFinite(y)));
});
test('small samples and identical times show observations',()=>{const a=newAttempt(p,DEFAULT_SETTINGS);a.elapsedMs=1000;assert.equal(densityGroups([a])[0].curve.length,0);assert.equal(densityGroups(Array(8).fill(a))[0].curve.length,0);});

test('opening the solution control permanently excludes the attempt from default analysis',()=>{
  const original=newAttempt(p,DEFAULT_SETTINGS);
  let a=markSolutionUsed(original);
  assert.equal(original.revealed,false);
  assert.equal(a.revealed,true);
  assert.equal(markSolutionUsed(a),a);
  a=undo(enter(a,p,0,1,true));
  assert.equal(a.revealed,true);
  a.values=[...p.solution];a.values[80]=0;
  a=enter(a,p,80,p.solution[80],false);
  const s=freshStore();s.current=a;
  const history=archiveCurrent(s).history;
  assert.equal(history[0].revealed,true);
  assert.equal(filterAttempts(history,DEFAULT_FILTERS).length,0);
  assert.equal(filterAttempts(history,{...DEFAULT_FILTERS,revealed:'all'}).length,1);
});
