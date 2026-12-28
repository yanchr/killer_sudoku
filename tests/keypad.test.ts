import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crossedDigits, type NumberKey } from '../src/keypad';
import { enter, newAttempt } from '../src/game';
import { DEFAULT_SETTINGS, type Puzzle } from '../src/types';
import puzzles from '../src/data/puzzles.json';

const keys: NumberKey[] = Array.from({ length: 9 }, (_, i) => ({ digit: i + 1, left: i * 40, right: i * 40 + 36, top: 10, bottom: 70 }));
test('a fast swipe includes every crossed number in travel order', () => {
  assert.deepEqual(crossedDigits({ x: 18, y: 40 }, { x: 338, y: 40 }, keys, new Set()), [1,2,3,4,5,6,7,8,9]);
  assert.deepEqual(crossedDigits({ x: 338, y: 40 }, { x: 18, y: 40 }, keys, new Set()), [9,8,7,6,5,4,3,2,1]);
});
test('doubling back toggles each key only once per gesture', () => {
  const seen = new Set<number>();
  const first = crossedDigits({ x: 18, y: 40 }, { x: 138, y: 40 }, keys, seen);
  const back = crossedDigits({ x: 138, y: 40 }, { x: 18, y: 40 }, keys, seen);
  assert.deepEqual(first, [1,2,3,4]); assert.deepEqual(back, []);
  assert.deepEqual(crossedDigits({ x: 18, y: 40 }, { x: 58, y: 40 }, keys, new Set()), [1,2]);
});
test('movement outside the number row does not select keys', () => {
  assert.deepEqual(crossedDigits({ x: 18, y: -20 }, { x: 338, y: -20 }, keys, new Set()), []);
});
test('a Notes swipe adds absent candidates and removes existing candidates', () => {
  const p = puzzles[0] as Puzzle;
  let a = newAttempt(p, DEFAULT_SETTINGS);
  a = enter(a,p,0,2,true);
  for (const digit of crossedDigits({ x: 18, y: 40 }, { x: 98, y: 40 }, keys, new Set())) a = enter(a,p,0,digit,true);
  assert.equal(a.notes[0], 1 | 4);
  assert.equal(a.values[0], 0);
  assert.equal(a.mistakes, 0);
});
