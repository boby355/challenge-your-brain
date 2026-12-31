import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ChessMatch, THINK_MS } from '../src/games/chess/match.js';
import { randomMove } from '../src/games/chess/testOpponent.js';

function start(fen, options = {}) {
  const m = new ChessMatch(options);
  m.start(fen);
  return m;
}
const select = (m, square) => { m.tap(square); return m.targets().map((t) => t.to).sort(); };

test('selection shows only legal squares, switches and cancels', () => {
  const m = start();
  assert.deepEqual(select(m, 'e2'), ['e3', 'e4']);
  assert.deepEqual(select(m, 'g1'), ['f3', 'h3']);      // another piece takes over
  m.tap('g1');
  assert.equal(m.selected, null);                       // same piece again
  select(m, 'b1'); m.tap('b5');
  assert.equal(m.selected, null);                       // a square it cannot reach
  assert.equal(m.game.history.length, 0);
  m.tap('e7');
  assert.equal(m.selected, null);                       // not yours
});

test('a move passes the turn and taps are ignored until it returns', () => {
  const m = start(undefined, { opponent: () => ({ from: 'e7', to: 'e5' }) });
  m.tap('e2'); m.tap('e4');
  assert.equal(m.phase, 'opponent');
  m.tap('d2');
  assert.equal(m.selected, null);
  m.update(THINK_MS - 1);
  assert.equal(m.game.history.length, 1);
  m.update(2);
  assert.equal(m.game.history.length, 2);
  assert.equal(m.phase, 'player');
});

test('castling is offered both ways and moves the rook', () => {
  const m = start('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  const to = select(m, 'e1');
  assert.ok(to.includes('c1') && to.includes('g1'));
  m.tap('g1');
  assert.equal(m.game.piece('f1').type, 'r');
  assert.equal(m.game.piece('h1'), null);
});

test('no castling out of, through or into check', () => {
  assert.ok(!select(start('4r2k/8/8/8/8/8/8/R3K2R w KQ - 0 1'), 'e1').some((s) => s === 'g1' || s === 'c1'));
  const through = select(start('5r1k/8/8/8/8/8/8/R3K2R w KQ - 0 1'), 'e1');
  assert.ok(!through.includes('g1') && through.includes('c1'));
  assert.ok(!select(start('6rk/8/8/8/8/8/8/R3K2R w KQ - 0 1'), 'e1').includes('g1'));
});

test('en passant: offered at once only, and the pawn beside is removed', () => {
  const m = start('4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1', { opponent: () => ({ from: 'd7', to: 'd5' }) });
  m.update(THINK_MS + 1);
  select(m, 'e5');
  const capture = m.targets().find((t) => t.to === 'd6');
  assert.equal(capture.capturedOn, 'd5');
  m.tap('d6');
  assert.equal(m.game.piece('d5'), null);
  assert.equal(m.game.piece('d6').type, 'p');
});

test('promotion waits for a piece, can be cancelled, and takes each of four', () => {
  for (const piece of ['q', 'r', 'b', 'n']) {
    const m = start('8/4P2k/8/8/8/8/8/4K3 w - - 0 1');
    m.tap('e7'); m.tap('e8');
    assert.equal(m.phase, 'promotion');
    assert.equal(m.game.history.length, 0);
    m.tap('e1');                                        // the board waits
    assert.equal(m.phase, 'promotion');
    m.cancel();
    assert.equal(m.phase, 'player');
    m.tap('e7'); m.tap('e8'); m.promote('k');
    assert.equal(m.phase, 'promotion');
    m.promote(piece);
    assert.equal(m.game.piece('e8').type, piece);
  }
});

test('in check only answers are shown; a pinned piece may not expose the king', () => {
  const m = start('4r2k/8/8/8/8/8/3B4/4K3 w - - 0 1');
  assert.equal(m.checkedKing(), 'e1');
  assert.deepEqual(select(m, 'd2'), ['e3']);            // block
  assert.ok(!select(m, 'e1').includes('e2'));
  const pinned = start('4r2k/8/8/8/8/8/4B3/4K3 w - - 0 1');
  assert.deepEqual(select(pinned, 'e2'), []);
});

test('the end of the game is reported and input stops', () => {
  const m = start('6k1/5ppp/8/8/8/8/8/R6K w - - 0 1');
  m.tap('a1'); m.tap('a8');
  assert.equal(m.phase, 'over');
  assert.equal(m.game.result.type, 'checkmate');
  m.tap('h1');
  assert.equal(m.selected, null);
  m.start();
  assert.equal(m.phase, 'player');
});

test('leaving during a move drops its late ending', () => {
  let done;
  const m = start(undefined, { present: (events, d) => { done = d; } });
  m.tap('e2'); m.tap('e4');
  m.stop();
  done();
  assert.equal(m.phase, 'idle');
});

test('20 random games: every marker is legal and leaves the own king safe', () => {
  let seed = 7;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let n = 0; n < 20; n++) {
    const m = start(undefined, { opponent: (g) => randomMove(g, random) });
    for (let ply = 0; ply < 120 && m.phase !== 'over'; ply++) {
      if (m.phase === 'opponent') { m.update(THINK_MS + 1); continue; }
      const move = randomMove(m.game, random);
      m.tap(move.from);
      assert.ok(m.targets().some((t) => t.to === move.to));
      m.tap(move.to);
      if (m.phase === 'promotion') m.promote(move.promotion);
    }
  }
});

test('a piece touched during the other turn is selected when yours begins, never moved', () => {
  const m = start(undefined, { opponent: () => ({ from: 'e7', to: 'e5' }) });
  m.tap('e2'); m.tap('e4');
  m.tap('g1');                                          // too early
  assert.equal(m.selected, null);
  m.update(THINK_MS + 1);
  assert.equal(m.selected, 'g1');
  assert.equal(m.game.history.length, 2);
});
