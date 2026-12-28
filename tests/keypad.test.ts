import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NotesSwipe, type NumberKey } from '../src/keypad';
import { enter, newAttempt } from '../src/game';
import { DEFAULT_SETTINGS, type Puzzle } from '../src/types';
import puzzles from '../src/data/puzzles.json';

const keys: NumberKey[] = Array.from({ length: 9 }, (_, i) => ({ digit: i + 1, left: i * 40, right: i * 40 + 36, top: 10, bottom: 70 }));
const left = { x: 18, y: 40 }, right = { x: 338, y: 40 };

test('a fast swipe includes every crossed number in travel order', () => {
  assert.deepEqual(new NotesSwipe(left,keys).move(right), [1,2,3,4,5,6,7,8,9]);
  assert.deepEqual(new NotesSwipe(right,keys).move(left), [9,8,7,6,5,4,3,2,1]);
});

test('one continuous swipe can toggle all notes on, off, and on again', () => {
  const swipe = new NotesSwipe(left,keys);
  const p = puzzles[0] as Puzzle;
  let a = newAttempt(p,DEFAULT_SETTINGS);
  const apply = (digits: number[]) => { for (const digit of digits) a = enter(a,p,0,digit,true); };
  apply(swipe.move(right)); assert.equal(a.notes[0],511);
  const returning = swipe.move(left);
  assert.deepEqual(returning,[9,8,7,6,5,4,3,2,1]);
  apply(returning); assert.equal(a.notes[0],0);
  apply(swipe.move(right)); assert.equal(a.notes[0],511);
  assert.equal(a.values[0],0); assert.equal(a.mistakes,0);
});

test('moving or holding within the same key does not toggle it repeatedly', () => {
  const swipe = new NotesSwipe(left,keys);
  assert.deepEqual(swipe.move({x:26,y:40}),[1]);
  assert.deepEqual(swipe.move({x:29,y:42}),[]);
  assert.deepEqual(swipe.move({x:27,y:40}),[]);
  assert.deepEqual(swipe.move({x:29,y:40}),[]);
  assert.deepEqual(swipe.move({x:29,y:40}),[]);
});

test('gradual direction changes toggle the turnaround key only once', () => {
  const swipe = new NotesSwipe(left,keys);
  assert.deepEqual(swipe.move({x:138,y:40}),[1,2,3,4]);
  assert.deepEqual(swipe.move({x:140,y:40}),[]);
  assert.deepEqual(swipe.move({x:137,y:40}),[]);
  assert.deepEqual(swipe.move({x:130,y:40}),[4]);
  assert.deepEqual(swipe.move({x:126,y:40}),[]);
  assert.deepEqual(swipe.move(left),[3,2,1]);
});

test('leaving the row and re-entering can toggle the same key again', () => {
  const swipe = new NotesSwipe(left,keys);
  assert.deepEqual(swipe.move({x:26,y:40}),[1]);
  assert.deepEqual(swipe.move({x:26,y:0}),[]);
  assert.deepEqual(swipe.move({x:26,y:40}),[1]);
});

test('movement outside the number row does not select keys', () => {
  assert.deepEqual(new NotesSwipe({x:18,y:-20},keys).move({x:338,y:-20}),[]);
});

test('a Notes swipe adds absent candidates and removes existing candidates', () => {
  const p = puzzles[0] as Puzzle;
  let a = newAttempt(p,DEFAULT_SETTINGS);
  a = enter(a,p,0,2,true);
  for (const digit of new NotesSwipe(left,keys).move({x:98,y:40})) a = enter(a,p,0,digit,true);
  assert.equal(a.notes[0],1|4);
  assert.equal(a.values[0],0); assert.equal(a.mistakes,0);
});

test('reversing while outside the row does not toggle a number', () => {
  const swipe = new NotesSwipe(left,keys);
  swipe.move(right);
  assert.deepEqual(swipe.move({x:338,y:0}),[]);
  assert.deepEqual(swipe.move({x:18,y:0}),[]);
});

test('returning through adjacent phone keys restores the original notes', () => {
  const adjacent = keys.map(key => ({...key,right:key.left+40}));
  const swipe = new NotesSwipe(left,adjacent);
  const p = puzzles[0] as Puzzle;
  let a = newAttempt(p,DEFAULT_SETTINGS);
  a.notes[0] = 1|4|64;
  for (const point of [right,left]) for (const digit of swipe.move(point)) a = enter(a,p,0,digit,true);
  assert.equal(a.notes[0],1|4|64);
});
