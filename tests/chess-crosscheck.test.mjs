// Every "dead" verdict on random endings is checked by brute force: visit every
// position reachable from it and make sure none is checkmate.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../vendor/chess.js/chess.js';
import { deadPosition } from '../src/games/chess/dead.js';

const WANTED = Number(process.env.CHESS_CROSSCHECK ?? 8);
let seed = 12345;
const chance = (of) => (seed = (seed * 48271) % 2147483647) % of;
const square = (f, r) => 'abcdefgh'[f] + (r + 1);

function position(pieces) {
  const chess = new Chess();
  chess.clear();
  for (const [at, type, color] of pieces) if (chess.get(at) || !chess.put({ type, color }, at)) return null;
  const fen = chess.fen().replace(/ [wb] /, chance(2) ? ' w ' : ' b ');
  const side = fen.split(' ')[1];
  const flipped = new Chess(fen.replace(/ [wb] /, side === 'w' ? ' b ' : ' w '), { skipValidation: true });
  return flipped.isCheck() ? null : fen;   // the side that just moved may not be in check
}

function mateReachable(fen) {
  const key = (f) => f.split(' ').slice(0, 4).join(' ');
  const seen = new Set([key(fen)]), queue = [fen];
  while (queue.length) {
    const chess = new Chess(queue.pop(), { skipValidation: true });
    if (chess.isCheckmate()) return true;
    if (chess.isInsufficientMaterial()) continue;   // established: no mate can follow
    for (const move of chess.moves()) {
      chess.move(move);
      const next = chess.fen(), id = key(next);
      if (!seen.has(id)) { seen.add(id); queue.push(next); assert.ok(seen.size < 50000, 'closure too large'); }
      chess.undo();
    }
  }
  return false;
}

function check(kind, make) {
  let found = 0, tries = 0;
  while (found < WANTED && tries++ < 400000) {
    const fen = make();
    if (!fen || deadPosition(new Chess(fen)) !== kind) continue;
    found++;
    assert.equal(mateReachable(fen), false, fen);
  }
  assert.equal(found, WANTED, `only ${found} ${kind} positions were generated`);
}

test('locked verdicts hold up against brute force', () => {
  check('locked', () => {
    const pieces = [];
    for (let file = 0; file < 8; file++) {
      if (!chance(3)) continue;
      const rank = 2 + chance(3);
      pieces.push([square(file, rank), 'p', 'w'], [square(file, rank + 1), 'p', 'b']);
    }
    pieces.push([square(chance(8), chance(8)), 'k', 'w'], [square(chance(8), chance(8)), 'k', 'b']);
    return position(pieces);
  });
});

test('forced verdicts hold up against brute force', () => {
  check('forced', () => {
    // A king shut in a corner with an enemy piece next to it.
    const pieces = [['a8', 'k', 'b'], [square(chance(2), 6 + chance(2)), 'qrbn'[chance(4)], 'w'],
      [square(chance(8), chance(6)), 'k', 'w']];
    if (chance(2)) pieces.push([square(chance(8), 1 + chance(6)), 'bnpr'[chance(4)], chance(2) ? 'w' : 'b']);
    return position(pieces);
  });
});
