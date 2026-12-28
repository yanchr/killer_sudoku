import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseBackup, mergeBackup, exportBackup } from '../src/storage';
import { freshStore, DEFAULT_SETTINGS, type Puzzle } from '../src/types';
import { archiveCurrent, cycleHistoryStrategy, newAttempt } from '../src/game';
import puzzles from '../src/data/puzzles.json';
const p=puzzles[0] as Puzzle;
function fixture(){const s=freshStore();s.puzzles=[p];s.current=newAttempt(p,DEFAULT_SETTINGS);s.used=[p.id];s.snapshots=[{id:'snap-test',savedAt:new Date().toISOString(),attempt:structuredClone(s.current)}];return s;}
test('backup round-trips complete puzzles, current state, and immutable snapshots',async()=>{const s=fixture(),parsed=await parseBackup(exportBackup(s));assert.deepEqual(parsed,s);});
test('repeated imports are idempotent',()=>{const imported=fixture(),once=mergeBackup(freshStore(),imported,false),twice=mergeBackup(once.store,imported,false);assert.equal(twice.added,0);assert.equal(twice.conflicts,0);assert.deepEqual(once.store,twice.store);});
test('conflicting same-ID puzzles cannot overwrite local data or bring dependent snapshots',()=>{const local=fixture(),imported=fixture();imported.puzzles=structuredClone(imported.puzzles);imported.puzzles[0].solution[0]=0;const merged=mergeBackup(local,imported,false);assert.ok(merged.conflicts>=1);assert.deepEqual(merged.store.puzzles,local.puzzles);assert.deepEqual(merged.store.snapshots,local.snapshots);});
test('malformed imports are rejected without mutating local state',async()=>{const s=fixture(),before=structuredClone(s),text=JSON.parse(exportBackup(s));text.data.current.notes[0]=999;await assert.rejects(()=>parseBackup(JSON.stringify(text)),/pencil notes/);assert.deepEqual(s,before);});
test('incomplete or unsupported JSON reports a useful error',async()=>{await assert.rejects(()=>parseBackup('{'),/valid JSON/);await assert.rejects(()=>parseBackup('{"schemaVersion":2}'),/unsupported/);});
test('local preferences and active attempt are preserved unless explicitly eligible',()=>{const local=fixture(),imported=fixture();imported.settings.autoRemove=false;const result=mergeBackup(local,imported,false);assert.equal(result.store.settings.autoRemove,true);assert.equal(result.store.current?.id,local.current?.id);assert.ok(result.conflicts>0);});

test('corrected history strategies survive JSON export and import',async()=>{
  let s=fixture();const attemptId=s.current!.id;
  s=archiveCurrent(s);s.current=null;
  s=cycleHistoryStrategy(s,attemptId);
  const parsed=await parseBackup(exportBackup(s));
  assert.equal(parsed.history[0].strategy,'marking');
  assert.equal(parsed.snapshots[0].attempt.strategy,'default');
});
