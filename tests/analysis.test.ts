import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stats, densityGroups, filterAttempts, DEFAULT_FILTERS, metricValue, axisTicks } from '../src/analysis';
import { markSolutionUsed, newAttempt, enter, undo, archiveCurrent, cycleHistoryStrategy } from '../src/game';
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

test('mistake charts and summaries use counts rather than elapsed time',()=>{
  const counts=[0,1,1,2,3,5];
  const attempts=counts.map((mistakes,i)=>({...newAttempt(p,DEFAULT_SETTINGS),mistakes,elapsedMs:(i+1)*600000}));
  assert.deepEqual(densityGroups(attempts,'mistakes')[0].values,counts);
  assert.deepEqual(densityGroups(attempts,'time')[0].values,[10,20,30,40,50,60]);
  const summary=stats(attempts.map(a=>metricValue(a,'mistakes')));
  assert.equal(summary.mean,2);assert.equal(summary.median,1.5);
  assert.ok(Math.abs(summary.sd!-Math.sqrt(3.2))<1e-9);
  assert.equal(stats(attempts.map(a=>metricValue(a,'time'))).mean,2100000);
});

test('mistake density remains normalized with zero and repeated counts',()=>{
  const attempts=[0,1,1,2,3,5].map(mistakes=>({...newAttempt(p,DEFAULT_SETTINGS),mistakes}));
  const curve=densityGroups(attempts,'mistakes')[0].curve;
  let area=0;
  for(let i=1;i<curve.length;i++)area+=(curve[i][0]-curve[i-1][0])*(curve[i][1]+curve[i-1][1])/2;
  assert.ok(Math.abs(area-1)<.001);
  assert.ok(curve.every(([x,y])=>x>=0&&y>=0&&Number.isFinite(y)));
});

test('mistake axes use unique whole-number ticks, even for small counts',()=>{
  assert.deepEqual(axisTicks(1,'mistakes'),[0,1]);
  for(const maximum of [0,2.4,5,12,100]){
    const ticks=axisTicks(maximum,'mistakes');
    assert.ok(ticks.every(Number.isInteger));
    assert.equal(new Set(ticks).size,ticks.length);
    assert.ok(ticks[ticks.length-1]>=maximum);
    assert.ok(ticks.length<=6);
  }
});

test('retroactive strategy changes cycle and preserve snapshots and game measurements',()=>{
  let a=newAttempt(p,DEFAULT_SETTINGS);
  a.values=[...p.solution];a.status='completed';a.endedAt=new Date().toISOString();a.mistakes=3;a.elapsedMs=123456;
  let s=freshStore();s.current=a;s=archiveCurrent(s);
  s.snapshots=[{id:'snapshot-strategy',savedAt:new Date().toISOString(),attempt:structuredClone(a)}];
  const original=structuredClone(s);
  s=cycleHistoryStrategy(s,a.id);
  assert.equal(s.history[0].strategy,'marking');assert.equal(s.current!.strategy,'marking');
  assert.equal(s.snapshots[0].attempt.strategy,'default');
  assert.equal(s.history[0].mistakes,3);assert.equal(s.history[0].elapsedMs,123456);
  assert.equal(a.strategy,'default');assert.equal(original.history[0].strategy,'default');
  assert.deepEqual(filterAttempts(s.history,{...DEFAULT_FILTERS,strategy:'default'}),[]);
  assert.equal(filterAttempts(s.history,{...DEFAULT_FILTERS,strategy:'marking'}).length,1);
  s=cycleHistoryStrategy(s,a.id);assert.equal(s.history[0].strategy,'mixed');
  s=cycleHistoryStrategy(s,a.id);assert.equal(s.history[0].strategy,'default');
  assert.equal(cycleHistoryStrategy(s,'missing-attempt'),s);
});

test('editing an old strategy leaves a different active game unchanged',()=>{
  const old={...newAttempt(p,DEFAULT_SETTINGS),status:'abandoned' as const,endedAt:new Date().toISOString()};
  const s=freshStore();s.history=[old];s.current=newAttempt(p,DEFAULT_SETTINGS);
  const changed=cycleHistoryStrategy(s,old.id);
  assert.equal(changed.current,s.current);
  assert.equal(changed.history[0].strategy,'marking');
  assert.equal(s.history[0].strategy,'default');
});
