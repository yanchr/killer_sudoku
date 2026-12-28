import { test } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { id, DEFAULT_SETTINGS, type Puzzle } from '../src/types';
import { newAttempt } from '../src/game';
import puzzles from '../src/data/puzzles.json';

function withCrypto(source: unknown, run: () => void) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
  Object.defineProperty(globalThis, 'crypto', { value: source, configurable: true });
  try { run(); }
  finally {
    if (original) Object.defineProperty(globalThis, 'crypto', original);
    else Reflect.deleteProperty(globalThis, 'crypto');
  }
}

test('game IDs use native randomUUID when it is available', () => {
  const expected = 'ab8ba600-ddcc-4c56-b309-ce603da430b9';
  withCrypto({ randomUUID: () => expected }, () => assert.equal(id(), expected));
});

test('LAN HTTP can start games and create snapshot IDs without randomUUID', () => {
  withCrypto({ getRandomValues: webcrypto.getRandomValues.bind(webcrypto) }, () => {
    const attempt = newAttempt(puzzles[0] as Puzzle, DEFAULT_SETTINGS);
    const snapshotId = id();
    const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
    assert.match(attempt.id, uuidV4);
    assert.match(snapshotId, uuidV4);
    assert.notEqual(attempt.id, snapshotId);
    assert.equal(attempt.status, 'playing');
  });
});

test('missing browser randomness reports an ID-specific error', () => {
  withCrypto(undefined, () => assert.throws(id, /cannot create game IDs/));
});
