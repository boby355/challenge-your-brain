import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../vendor/chess.js/chess.js';
import { ChessGame } from '../src/games/chess/rules.js';

const at = (fen) => new ChessGame({ fen });
const mv = (text) => ({ from: text.slice(0, 2), to: text.slice(2, 4), ...(text[4] && { promotion: text[4] }) });
const play = (g, ...list) => { for (const m of list) assert.ok(g.play(mv(m)), `${m} refused at ${g.fen}`); return g; };
const moves = (g, square) => g.legalMoves(square).map((m) => m.to).sort();
const SHUFFLE = ['g1f3', 'g8f6', 'f3g1', 'f6g8'];

test('start position: White to move, queens on d1 and d8, twenty moves', () => {
  const g = new ChessGame();
  assert.equal(g.turn, 'w');
  assert.deepEqual([g.piece('d1'), g.piece('d8')], [{ type: 'q', color: 'w' }, { type: 'q', color: 'b' }]);
  assert.equal(g.legalMoves().length, 20);
});

// https://www.chessprogramming.org/Perft_Results
const PERFT = [
  ['initial', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', [20, 400, 8902, 197281, 4865609]],
  ['position 2', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862, 4085603]],
  ['position 3', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238, 674624]],
  ['position 4', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467, 422333]],
  ['position 5', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379, 2103487]],
  ['position 6', 'r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10', [46, 2079, 89890, 3894594]],
];
const DEEP = process.env.CHESS_DEEP === '1';
test(`move generation matches the published counts (${DEEP ? 'full depth' : 'depth 3'})`, () => {
  for (const [name, fen, counts] of PERFT) {
    const depth = DEEP ? counts.length : 3;
    assert.equal(new Chess(fen).perft(depth), counts[depth - 1], `${name} depth ${depth}`);
  }
});

test('pieces move by their rules, are blocked, and capture', () => {
  const g = new ChessGame();
  assert.deepEqual(moves(g, 'e2'), ['e3', 'e4']);
  assert.deepEqual(moves(g, 'b1'), ['a3', 'c3']);
  for (const square of ['a1', 'c1', 'd1', 'e1']) assert.deepEqual(moves(g, square), []);
  assert.equal(g.play(mv('e2e5')), null);
  assert.equal(g.play(mv('e7e5')), null, 'not Black\'s turn');
  assert.equal(g.turn, 'w');
  play(g, 'e2e4', 'd7d5');
  const events = g.play(mv('e4d5'));
  assert.equal(events[0].captured, 'p');
  assert.equal(events[0].capturedOn, 'd5');
});

test('malformed requests change nothing', () => {
  const g = new ChessGame();
  for (const bad of [null, 'e2e4', {}, { from: 'e2' }, { from: 'e2', to: 'e4', promotion: 'q' }, mv('z9z8')]) {
    assert.equal(g.play(bad), null);
  }
  assert.equal(g.history.length, 0);
});

test('king safety: pins, moving into check, and no king is ever captured', () => {
  assert.deepEqual(moves(at('4r1k1/8/8/8/8/8/4N3/4K3 w - - 0 1'), 'e2'), []);
  assert.deepEqual(moves(at('3r2k1/8/8/8/8/8/8/4K3 w - - 0 1'), 'e1'), ['e2', 'f1', 'f2']);
  // Black is in check with White to move is impossible; a king is never a target.
  assert.throws(() => at('4k3/4R3/8/8/8/8/8/8 w - - 0 1'), 'a position without both kings is refused');
  const g = at('4k3/8/8/8/8/8/4R3/4K3 b - - 0 1');
  assert.ok(g.inCheck);
  assert.ok(!g.legalMoves().some((m) => m.captured === 'k'));
});

test('check must be answered', () => {
  const g = play(new ChessGame(), 'e2e4', 'f7f6');
  const events = g.play(mv('d1h5'));
  assert.deepEqual(events.map((e) => e.type), ['move', 'check']);
  assert.ok(g.inCheck);
  assert.deepEqual(g.legalMoves().map((m) => m.san), ['g6']);
});

test('checkmate ends the game and nothing more can be played', () => {
  const g = play(new ChessGame(), 'f2f3', 'e7e5', 'g2g4', 'd8h4');
  assert.deepEqual(g.result, { type: 'checkmate', reason: 'checkmate', winner: 'b' });
  assert.deepEqual(g.legalMoves(), []);
  assert.equal(g.fen.split(' ')[1], 'w');
  assert.equal(g.play(mv('e2e4')), null);
  assert.equal(g.resign('w'), false);
});

test('the move that ends the game reports it as an end event', () => {
  const g = play(new ChessGame(), 'f2f3', 'e7e5', 'g2g4');
  const events = g.play(mv('d8h4'));
  assert.deepEqual(events.map((e) => e.type), ['move', 'check', 'end']);
  assert.equal(events[2].result.winner, 'b');
});

test('stalemate is a draw', () => {
  const g = at('7k/8/8/6Q1/8/8/8/K7 w - - 0 1');
  play(g, 'g5g6');
  assert.equal(g.result.reason, 'stalemate');
});

test('castling both sides moves king and rook', () => {
  const g = at('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  assert.deepEqual(moves(g, 'e1'), ['c1', 'd1', 'd2', 'e2', 'f1', 'f2', 'g1']);
  assert.deepEqual(g.play(mv('e1g1'))[0].rook, ['h1', 'f1']);
  assert.deepEqual(g.play(mv('e8c8'))[0].rook, ['a8', 'd8']);
  assert.deepEqual([g.piece('g1').type, g.piece('f1').type, g.piece('c8').type, g.piece('d8').type], ['k', 'r', 'k', 'r']);
});

test('castling is refused when the rules forbid it', () => {
  const no = (fen, to) => assert.ok(!moves(at(fen), 'e1').includes(to), fen);
  no('4r1k1/8/8/8/8/8/8/R3K2R w KQ - 0 1', 'g1');            // in check
  no('5rk1/8/8/8/8/8/8/R3K2R w KQ - 0 1', 'g1');             // through check
  no('6rk/8/8/8/8/8/8/R3K2R w KQ - 0 1', 'g1');              // into check
  no('6k1/8/8/8/8/8/8/R3K1NR w KQ - 0 1', 'g1');             // blocked
  no('6k1/8/8/8/8/8/8/RN2K2R w KQ - 0 1', 'c1');             // blocked beside the rook
  no('6k1/8/8/8/8/8/8/R3K2R w - - 0 1', 'g1');               // right already lost
  assert.ok(moves(at('1r4k1/8/8/8/8/8/8/R3K2R w KQ - 0 1'), 'e1').includes('c1'), 'an attacked b1 does not matter');
  const g = play(at('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'), 'h1h2', 'a8a7', 'h2h1', 'a7a8');
  assert.ok(!moves(g, 'e1').includes('g1'), 'a rook that moved and came back');
});

test('en passant: only immediately, and the pawn leaves its own square', () => {
  const fen = '4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1';
  const g = play(at(fen), 'd7d5');
  const [move] = g.play(mv('e5d6'));
  assert.equal(move.capturedOn, 'd5');
  assert.equal(g.piece('d5'), null);
  const late = play(at(fen), 'd7d5', 'e1e2', 'e8e7');
  assert.equal(late.play(mv('e5d6')), null);
});

test('promotion needs a choice and offers all four', () => {
  for (const piece of ['q', 'r', 'b', 'n']) {
    const g = at('7k/P7/8/8/8/8/8/K7 w - - 0 1');
    assert.equal(g.play(mv('a7a8')), null);
    assert.equal(g.play(mv(`a7a8${piece}`))[0].promotion, piece);
    assert.equal(g.piece('a8').type, piece);
  }
});

test('threefold repetition may be claimed, not forced', () => {
  const g = play(new ChessGame(), ...SHUFFLE, ...SHUFFLE.slice(0, 3));
  assert.deepEqual(g.claimable(), []);
  assert.deepEqual(g.claimable(mv('f6g8')), ['threefold'], 'by declaring the move');
  play(g, 'f6g8');
  assert.equal(g.repetitions, 3);
  assert.equal(g.over, false);
  assert.deepEqual(g.claimable(), ['threefold']);
  assert.ok(g.claimDraw());
  assert.deepEqual(g.result, { type: 'draw', reason: 'threefold', winner: null, claimedBy: 'w' });
});

test('a claim that is not due is refused', () => {
  const g = new ChessGame();
  assert.equal(g.claimDraw(), false);
  assert.equal(g.claimDraw(mv('e2e4')), false);
  assert.equal(g.claimDraw(mv('e2e5')), false);
  assert.equal(g.over, false);
});

test('fivefold repetition ends the game by itself', () => {
  const g = new ChessGame();
  for (let i = 0; i < 3; i++) play(g, ...SHUFFLE);
  play(g, ...SHUFFLE.slice(0, 3));
  assert.equal(g.over, false);
  play(g, 'f6g8');
  assert.equal(g.result.reason, 'fivefold');
});

test('castling rights make positions different', () => {
  const g = at('r3k3/8/8/8/8/8/8/4K2R w Kq - 0 1');
  play(g, 'e1e2', 'e8e7', 'e2e1', 'e7e8');
  assert.equal(g.repetitions, 1);
});

test('an en passant capture that is pinned does not make the position different', () => {
  // After ...d7d5, exd6 would expose the White king on e-file rank 5: illegal.
  const g = play(at('7k/3p4/8/K3P2r/8/8/8/8 b - - 0 1'), 'd7d5');
  assert.equal(g.legalMoves('e5').some((m) => m.to === 'd6'), false);
  play(g, 'a5b4', 'h8g8', 'b4a5', 'g8h8');
  assert.equal(g.repetitions, 2);
});

// White and Black rooks and kings only: nothing resets the count.
const quiet = (half, turn = 'w') => at(`r6k/8/8/8/8/8/8/R5K1 ${turn} - - ${half} 80`);
const QUIET = { w: 'a1b1', b: 'a8b8' };

test('fifty moves means 50 by each side: 100 half-moves, whoever starts', () => {
  for (const turn of ['w', 'b']) {
    const g = quiet(98, turn);
    assert.deepEqual(g.claimable(), []);
    assert.deepEqual(g.claimable(mv(QUIET[turn])), [], '99 is not enough');
    play(g, QUIET[turn]);
    const other = turn === 'w' ? 'b' : 'w';
    assert.equal(g.halfMoves, 99);
    assert.deepEqual(g.claimable(), []);
    assert.deepEqual(g.claimable(mv(QUIET[other])), ['fifty'], 'declaring the 100th');
    play(g, QUIET[other]);
    assert.deepEqual(g.claimable(), ['fifty']);
    assert.equal(g.over, false, 'only a claim');
  }
});

test('seventy-five moves ends the game at 150 half-moves, whoever starts', () => {
  for (const turn of ['w', 'b']) {
    const g = quiet(148, turn);
    play(g, QUIET[turn]);
    assert.equal(g.over, false);
    play(g, QUIET[turn === 'w' ? 'b' : 'w']);
    assert.equal(g.result.reason, 'seventyfive');
  }
});

test('checkmate on the 150th half-move wins', () => {
  const g = at('7k/8/6K1/8/8/8/8/R7 w - - 149 120');
  play(g, 'a1a8');
  assert.equal(g.result.type, 'checkmate');
  const black = at('r7/8/8/8/8/6k1/8/7K b - - 149 120');
  play(black, 'a8a1');
  assert.deepEqual([black.result.type, black.result.winner], ['checkmate', 'b']);
});

test('captures and pawn moves reset the count; castling does not', () => {
  const after = (fen, move) => play(at(fen), move).halfMoves;
  assert.equal(after('r6k/8/8/8/8/8/8/R5K1 w - - 60 80', 'a1a8'), 0);
  assert.equal(after('r6k/8/8/8/8/8/4P3/R5K1 w - - 60 80', 'e2e3'), 0);
  assert.equal(after('7k/P7/8/8/8/8/8/K7 w - - 60 80', 'a7a8q'), 0);
  assert.equal(after('r3k3/8/8/8/8/8/8/4K2R w Kq - 60 80', 'e1g1'), 61);
  const g = play(at('4k3/3p4/8/4P3/8/8/8/R3K3 b - - 60 80'), 'd7d5');
  assert.equal(play(g, 'e5d6').halfMoves, 0);
});

test('resigning loses, unless the opponent has only a king', () => {
  const g = new ChessGame();
  assert.ok(g.resign('w'));
  assert.deepEqual([g.result.type, g.result.winner], ['resignation', 'b']);
  const bare = at('7k/8/8/8/8/8/8/QK6 w - - 0 1');
  assert.ok(bare.resign('w'));
  assert.equal(bare.result.type, 'draw');
  assert.equal(ChessGame.load(bare.save()).result.reason, 'resign-bare-king');
  assert.equal(ChessGame.load({ ...new ChessGame().save(), result: { reason: 'resign-bare-king' } }), null);
});

test('history can be reviewed without touching the game', () => {
  const g = play(new ChessGame(), 'e2e4', 'e7e5');
  const fen = g.fen;
  assert.match(g.fenAt(0), /^rnbqkbnr\/pppppppp/);
  assert.match(g.fenAt(1), / b /);
  assert.equal(g.fenAt(2), fen);
  g.history[0].from = 'a1';
  g.history.length = 0;
  assert.equal(g.history[0].from, 'e2');
  assert.equal(g.fen, fen);
});

test('a saved game keeps its counts and result; damaged data is refused', () => {
  const g = play(new ChessGame(), ...SHUFFLE, ...SHUFFLE.slice(0, 3));
  const back = ChessGame.load(JSON.parse(JSON.stringify(g.save())));
  assert.deepEqual([back.fen, back.halfMoves, back.repetitions], [g.fen, g.halfMoves, g.repetitions]);
  assert.deepEqual(back.claimable(mv('f6g8')), ['threefold']);
  for (const [make, reason] of [[() => { g.claimDraw(mv('f6g8')); return g; }, 'threefold'],
    [() => { const r = new ChessGame(); r.resign('w'); return r; }, 'resignation']]) {
    assert.equal(ChessGame.load(make().save()).result.reason, reason);
  }
  const data = new ChessGame().save();
  assert.equal(ChessGame.load({ ...data, moves: [mv('e2e5')] }), null);
  assert.equal(ChessGame.load({ ...data, start: 'nonsense' }), null);
  assert.equal(ChessGame.load({ ...data, result: { reason: 'fifty', claimedBy: 'w' } }), null);
  assert.equal(ChessGame.load(null), null);
});

test('random games: always legal, both kings present, always ends', () => {
  let n = 7;
  const chance = (of) => (n = (n * 48271) % 2147483647) % of;
  const reasons = new Set();
  for (let game = 0; game < 60; game++) {
    const g = new ChessGame();
    let plies = 0;
    while (!g.over) {
      const list = g.legalMoves();
      assert.ok(list.length);
      const m = list[chance(list.length)];
      assert.ok(g.play({ from: m.from, to: m.to, promotion: m.promotion }));
      assert.equal(g.fen.split(' ')[0].replace(/[^kK]/g, '').length, 2);
      assert.ok(g.halfMoves <= 150 && g.repetitions <= 5);
      assert.ok(++plies < 9000, 'a game must end');
    }
    reasons.add(g.result.reason);
  }
  assert.ok(reasons.size >= 4, [...reasons].join());
});
