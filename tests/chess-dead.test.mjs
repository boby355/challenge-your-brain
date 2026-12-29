import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../vendor/chess.js/chess.js';
import { deadPosition, lockedPawnWall, forcedDead } from '../src/games/chess/dead.js';
import { ChessGame } from '../src/games/chess/rules.js';

const verdict = (fen) => deadPosition(new Chess(fen));
const WALL = '4k3/8/8/p1p1p1p1/P1P1P1P1/8/8/4K3 w - - 0 1';

test('material: the cases that can never mate', () => {
  for (const fen of ['4k3/8/8/8/8/8/8/4K3 w - - 0 1', '4k3/8/8/8/8/8/8/2B1K3 w - - 0 1',
    '4k3/8/8/8/8/8/8/1N2K3 b - - 0 1', '2b1k3/8/8/8/8/8/8/3BK3 w - - 0 1']) {
    assert.equal(verdict(fen), 'material', fen);
  }
});

test('material that can still mate, even only with help, is not dead', () => {
  for (const fen of ['5bk1/8/8/8/8/8/8/5BK1 w - - 0 1',  // bishops on different colours
    '1n2k3/8/8/8/8/8/8/1N2K3 w - - 0 1',                 // knight against knight
    '4k3/8/8/8/8/8/8/NN2K3 w - - 0 1',                   // two knights
    '4k3/8/8/8/8/8/8/R3K3 w - - 0 1', '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1']) {
    assert.equal(verdict(fen), null, fen);
  }
});

test('a locked pawn wall that no king can pass is dead', () => {
  assert.equal(verdict(WALL), 'locked');
  assert.equal(verdict(WALL.replace(' w ', ' b ')), 'locked');
});

test('near-misses of the wall are not dead', () => {
  const no = (fen, why) => assert.equal(lockedPawnWall(new Chess(fen)), false, why);
  no('4k3/8/8/p1p1p3/P1P1P3/8/8/4K3 w - - 0 1', 'a gap on the right lets the kings through');
  no('4k3/8/8/p1p1p1p1/P1P1P1P1/7P/8/4K3 w - - 0 1', 'a pawn can still move');
  no('4k3/8/8/p1p1p1pp/P1P1P1P1/8/8/4K3 b - - 0 1', 'a pawn can still move');
  no('4k3/8/8/1p6/P7/8/8/4K3 w - - 0 1', 'a pawn can capture');
  no('4k3/8/8/p1p1p1p1/P1P1P1P1/8/8/2B1K3 w - - 0 1', 'a bishop is outside this proof');
  no('8/K7/8/p1p1p1p1/P1P1P1P1/8/4k3/8 w - - 0 1', 'kings on the far sides can reach undefended pawns');
});

test('a forced continuation that can never mate is dead', () => {
  // Black's only move takes the queen, leaving two bare kings.
  const fen = 'k7/1Q6/8/8/8/8/8/7K b - - 0 1';
  assert.equal(forcedDead(fen), true);
  assert.equal(verdict(fen), 'forced');
});

test('the forced proof never claims a position with a mate in reach', () => {
  for (const fen of ['7k/8/6K1/8/8/8/8/R7 w - - 0 1', 'k7/8/1K6/8/8/8/8/7R w - - 0 1',
    'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2']) {
    assert.equal(forcedDead(fen), false, fen);
  }
});

test('the game ends itself on reaching a dead position', () => {
  const g = new ChessGame({ fen: 'k7/1Q6/8/8/8/8/8/6K1 b - - 0 1' });
  assert.equal(g.result.proof, 'forced');
  const h = new ChessGame({ fen: '4k3/8/8/p1p1p1p1/P1P1P1P1/8/3r4/4K3 w - - 0 1' });
  assert.equal(h.over, false);
  const events = h.play({ from: 'e1', to: 'd2' });
  assert.deepEqual(events.at(-1), { type: 'end', result: { type: 'draw', reason: 'dead', winner: null, proof: 'locked' } });
});
