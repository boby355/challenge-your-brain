import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newBoard, empties, result, play, winningMoves, LINES3 } from '../src/games/tictactoe/rules.js';
import { Opponent, value } from '../src/games/tictactoe/opponent.js';
import { judge, judgeBrain } from '../src/games/tictactoe/judge.js';
import { Match, AFTER_REMARK } from '../src/games/tictactoe/match.js';

const board = (s) => [...s].map((c) => (c === '-' ? null : c));

test('all eight lines win, a full board is a draw', () => {
  for (const line of LINES3) {
    const b = newBoard();
    for (const i of line) b[i] = 'O';
    assert.deepEqual(result(b), { winner: 'O', line });
  }
  assert.deepEqual(result(board('XOXXOOOXX')), { winner: null, line: null });
  assert.equal(result(newBoard()), null);
});

test('illegal moves are refused', () => {
  const b = board('X--------');
  for (const cell of [0, -1, 9, 1.5, undefined]) assert.throws(() => play(b, cell, 'O'), /illegal/);
  assert.throws(() => play(board('XXXOO----'), 8, 'O'), /illegal/);   // round already won
});

test('the Brain takes a win before blocking', () => {
  assert.equal(new Opponent().choose(board('XX-OO----')), 5);
});

test('he blocks four times in five, on a fixed schedule', () => {
  const o = new Opponent();
  const got = Array.from({ length: 10 }, () => o.choose(board('XX--O----')) === 2);
  assert.equal(got.filter(Boolean).length, 8);
  assert.deepEqual(got.slice(0, 3), [true, true, false]);
});

test('same history, same move: nothing is random', () => {
  const run = () => { const o = new Opponent(); o.newRound(); return [o.choose(newBoard()), o.choose(board('----X----'))]; };
  assert.deepEqual(run(), run());
});

test('judging only states what is true', () => {
  assert.equal(judge(board('XX-OO----'), 8), 'missed_chance');
  assert.equal(judge(board('XX-OO----'), 5), 'player_block');      // blocked, though you could have won
  assert.equal(judge(board('XX-OO----'), 2), null);               // that move wins
  assert.equal(judge(board('OO--X----'), 8), 'player_mistake');    // should have blocked at 2
  assert.equal(judge(board('OO--X----'), 2), 'player_block');
  assert.equal(judge(newBoard(), 4), null);
  assert.equal(judge(board('OO-OXX---'), 7), null);                // two threats: nothing could prevent it
});

test("the Brain's remarks about his own move are true", () => {
  assert.equal(judgeBrain(board('XX-O-----'), 2), 'brain_block');
  assert.equal(judgeBrain(board('XX--O----'), 2), 'brain_block');    // a block that also threatens
  assert.equal(judgeBrain(board('O-X-X---O'), 6), 'brain_fork');   // two lines, and X cannot win first
  assert.equal(judgeBrain(newBoard(), 4), null);
  assert.equal(judgeBrain(board('O---X----'), 1), 'brain_threat');   // one line, you must answer
  assert.equal(judgeBrain(board('XX--O----'), 8), null);             // you can win first: no boasting
});

// Simulated players. Their dice are seeded, so the numbers can be repeated.
function dice(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
const pick = (list, r) => list[Math.floor(r() * list.length)];
const PLAYERS = {
  random: (b, r) => pick(empties(b), r),
  casual: (b, r) => winningMoves(b, 'X')[0] ?? winningMoves(b, 'O')[0] ?? pick(empties(b), r),
  perfect: (b, r) => {
    const v = (i) => -value(play(b, i, 'X'), 'O');
    const best = Math.max(...empties(b).map(v));
    return pick(empties(b).filter((i) => v(i) === best), r);
  },
};

test('10,000 rounds each: legal moves only, wins always taken, rates reported', () => {
  for (const [name, player] of Object.entries(PLAYERS)) {
    const r = dice(7), o = new Opponent(), score = { brain: 0, player: 0, draw: 0 };
    for (let n = 0; n < 10000; n++) {
      o.newRound();
      let b = newBoard(), turn = n % 2 ? 'O' : 'X';
      while (!result(b)) {
        let cell;
        if (turn === 'O') {
          cell = o.choose(b);
          if (winningMoves(b, 'O').length) assert.ok(winningMoves(b, 'O').includes(cell));
        } else cell = player(b, r);
        b = play(b, cell, turn);      // throws if illegal
        turn = turn === 'X' ? 'O' : 'X';
      }
      const w = result(b).winner;
      score[w === 'O' ? 'brain' : w === 'X' ? 'player' : 'draw']++;
    }
    console.log(`RATES ${name}: Brain wins ${score.brain / 100}%, loses ${score.player / 100}%, draws ${score.draw / 100}%`);
    assert.ok(score.draw > 0);
    if (name !== 'perfect') assert.ok(score.brain > 0);    // a perfect player is never beaten
    if (name === 'casual') assert.ok(score.player > 1500, 'a careful player has a real chance');
  }
});

test("'brain_win' is sent only once his winning piece is on the board", () => {
  const events = [];
  const match = new Match({ emit: (e) => events.push([e, result(match.board)?.winner]), changed() {} });
  match.newRound();
  match.board = board('OO--X-X--'); match.phase = 'player';
  match.tap(8);
  assert.ok(!events.some(([e]) => e === 'brain_win'));
  match.update(AFTER_REMARK * 2);
  assert.deepEqual(events.at(-1), ['brain_win', 'O']);
});

function setup() {
  const events = [];
  const match = new Match({ emit: (e) => events.push(e), changed() {} });
  return { match, events };
}

test('turns, rapid taps and the thinking pause', () => {
  const { match } = setup();
  match.newRound();
  assert.equal(match.phase, 'player');
  assert.equal(match.tap(4), true);
  assert.equal(match.tap(0), false);        // his turn
  assert.equal(match.tap(4), false);        // taken
  match.update(100);
  assert.equal(match.board.filter(Boolean).length, 1);
  match.update(AFTER_REMARK);
  assert.equal(match.board.filter((v) => v === 'O').length, 1);
  assert.equal(match.tap(match.board.indexOf('X')), false);
});

test('win, loss and draw are scored and announced once; the start alternates', () => {
  const { match, events } = setup();
  const finish = (b, cell) => { match.newRound(); match.board = board(b); match.phase = 'player'; match.tap(cell); match.update(AFTER_REMARK * 2); };
  finish('XX-OO----', 2);                 // player wins
  finish('OO--X-X--', 8);                 // player ignores the threat, Brain wins
  finish('XOXXOOOX-', 8);                 // draw
  assert.deepEqual(match.score, { player: 1, brain: 1, draw: 1 });
  for (const e of ['player_win', 'brain_win', 'draw']) assert.equal(events.filter((x) => x === e).length, 1, e);
  assert.equal(match.starter, 'X');
  match.newRound();
  assert.equal(match.phase, 'brain');
});

test('leaving during his turn: no late move, nothing scored', () => {
  const { match } = setup();
  match.newRound();
  match.tap(4);
  match.stop();
  match.update(10000);
  assert.deepEqual(match.board, newBoard());
  assert.deepEqual(match.score, { player: 0, brain: 0, draw: 0 });
  match.newRound();
  assert.equal(match.phase, 'player');    // the unfinished round did not use up the turn to start
});
