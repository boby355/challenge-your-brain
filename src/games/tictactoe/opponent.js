// How the Brain chooses a square. No dice: the same situation in the same match
// history gives the same move. His mistakes are deliberate and scheduled:
//  - he overlooks one in every five chances to block;
//  - every second round he does not look ahead, so a double threat can catch him.
// His personality (faces, remarks) has no say here.
import { empties, play, result, winningMoves } from './rules.js';

const memo = new Map();
// Best outcome for `mark`, to move, with perfect play: 1 win, 0 draw, -1 loss.
export function value(board, mark) {
  const done = result(board);
  if (done) return done.winner ? (done.winner === mark ? 1 : -1) : 0;
  const key = board.map((v) => v ?? '-').join('') + mark;
  if (!memo.has(key)) {
    const other = mark === 'X' ? 'O' : 'X';
    memo.set(key, Math.max(...empties(board).map((i) => -value(play(board, i, mark), other))));
  }
  return memo.get(key);
}

const forks = (board, mark) =>
  empties(board).filter((i) => winningMoves(play(board, i, mark), mark).length >= 2);

export class Opponent {
  constructor() {
    this.blockChances = 2;     // so the first overlooked block comes at the third chance
    this.round = 0;
    this.turn = 0;             // only used to vary between equally good squares
  }

  newRound() { this.round++; }

  choose(board) {
    if (result(board)) throw new Error('the round is over');
    this.turn++;
    const wins = winningMoves(board, 'O');
    if (wins.length) return wins[0];

    let free = empties(board);
    const threats = winningMoves(board, 'X');
    if (threats.length) {
      const overlook = ++this.blockChances % 5 === 0 && free.some((i) => !threats.includes(i));
      if (!overlook) return threats[0];
      free = free.filter((i) => !threats.includes(i));
    } else if (this.round % 2 === 0) {
      const best = Math.max(...free.map((i) => -value(play(board, i, 'O'), 'X')));
      free = free.filter((i) => -value(play(board, i, 'O'), 'X') === best);
    }

    const own = forks(board, 'O').filter((i) => free.includes(i));
    if (own.length) return own[0];

    // Centre, then corners, then edges. Opening moves alternate so rounds differ.
    const groups = [[4], [0, 2, 6, 8], [1, 3, 5, 7]];
    if (free.length === 9 && this.round % 4 >= 2) groups.unshift([0, 2, 6, 8]);
    for (const group of groups) {
      const open = group.filter((i) => free.includes(i));
      if (open.length) return open[(this.turn + this.round) % open.length];
    }
    return free[0];
  }
}
