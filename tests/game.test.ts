import { test } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { newAttempt, enter, undo, erase, archiveCurrent, elapsedLabel } from '../src/game';
import { DEFAULT_SETTINGS, freshStore, type Puzzle } from '../src/types';
import puzzles from '../src/data/puzzles.json';
import { bit, PEERS } from '../src/engine/solver';
if(!globalThis.crypto)Object.defineProperty(globalThis,'crypto',{value:webcrypto});
const p=puzzles[0] as Puzzle;
test('wrong entry counts immediately; Undo cannot erase mistakes or reveal flags',()=>{
 let a=newAttempt(p,DEFAULT_SETTINGS);a.revealed=true;
 const wrong=p.solution[0]%9+1;a=enter(a,p,0,wrong,false);assert.equal(a.mistakes,1);
 assert.equal(enter(a,p,0,wrong,false),a);a=undo(a);assert.equal(a.values[0],0);assert.equal(a.mistakes,1);assert.equal(a.revealed,true);
 a=enter(a,p,0,wrong,false);assert.equal(a.mistakes,2);
});
test('notes never count as mistakes; correct placement removes candidates and Undo restores all',()=>{
 let a=newAttempt(p,DEFAULT_SETTINGS);const digit=p.solution[0],peer=PEERS[0][0];
 a=enter(a,p,peer,digit,true);assert.equal(a.notes[peer],bit(digit));assert.equal(a.mistakes,0);
 a=enter(a,p,0,digit,false);assert.equal(a.notes[peer],0);a=undo(a);assert.equal(a.values[0],0);assert.equal(a.notes[peer],bit(digit));
});
test('wrong placement does not remove candidates; setting off preserves peer notes',()=>{
 let a=newAttempt(p,{autoRemove:false,highlight:true});const digit=p.solution[0],peer=PEERS[0][0];a=enter(a,p,peer,digit,true);a=enter(a,p,0,digit,false);assert.equal(a.notes[peer],bit(digit));
 let b=newAttempt(p,DEFAULT_SETTINGS);b.notes[peer]=511;b=enter(b,p,0,digit%9+1,false);assert.equal(b.notes[peer],511);
});
test('erase and notes are reversible',()=>{let a=newAttempt(p,DEFAULT_SETTINGS);a=enter(a,p,0,1,true);a=erase(a,0);assert.equal(a.notes[0],0);a=undo(a);assert.equal(a.notes[0],1);});
test('completion archives once and cannot be altered with Undo',()=>{
 let a=newAttempt(p,DEFAULT_SETTINGS);a.values=[...p.solution];a.values[80]=0;a=enter(a,p,80,p.solution[80],false);assert.equal(a.status,'completed');assert.equal(undo(a),a);
 const s=freshStore();s.current=a;assert.equal(archiveCurrent(archiveCurrent(s)).history.length,1);
});
test('new game archives unfinished attempt without changing its source',()=>{const s=freshStore();s.current=newAttempt(p,DEFAULT_SETTINGS);const archived=archiveCurrent(s);assert.equal(archived.history[0].status,'abandoned');assert.equal(s.current.status,'playing');});
test('saved snapshot freezes the board and replay starts clean',()=>{const a=newAttempt(p,DEFAULT_SETTINGS);a.values[0]=p.solution[0];const snapshot=structuredClone(a);a.values[1]=p.solution[1];assert.equal(snapshot.values[1],0);const replay=newAttempt(p,DEFAULT_SETTINGS,a.id);assert.notEqual(replay.id,a.id);assert.equal(replay.replay,true);assert.ok(replay.values.every(n=>!n));});
test('timer formatting supports hours',()=>{assert.equal(elapsedLabel(65000),'01:05');assert.equal(elapsedLabel(3_665_000),'1:01:05');});
