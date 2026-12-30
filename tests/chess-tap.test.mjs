import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readTap, squareName } from '../src/games/chess/tap.js';

const size = () => ({ width: 30, height: 30 });

test('board corners are named from the chair', () => {
  assert.deepEqual([squareName(0, 0), squareName(7, 7), squareName(0, 7)], ['a8', 'h1', 'a1']);
});

test('a clear touch chooses its square', () => {
  assert.deepEqual(readTap({ x: 4.5, y: 6.5 }, size, null), { square: 'e2', unclear: null });
});

test('near a line nothing is chosen', () => {
  assert.equal(readTap({ x: 4.05, y: 6.5 }, size, null).unclear, 'line');
  assert.equal(readTap({ x: 4.5, y: 6.95 }, size, null).unclear, 'line');
});

test('a tall piece over another square is doubtful; on its own square it is clear', () => {
  assert.equal(readTap({ x: 4.5, y: 5.5 }, size, 'e2').unclear, 'piece');
  assert.deepEqual(readTap({ x: 4.02, y: 6.5 }, size, 'e2'), { square: 'e2', unclear: null });
});

test('outside the board chooses nothing and is not counted as doubtful', () => {
  assert.deepEqual(readTap({ x: -0.2, y: 3 }, size, null), { square: null, unclear: null });
  assert.deepEqual(readTap(null, size, null), { square: null, unclear: null });
});
