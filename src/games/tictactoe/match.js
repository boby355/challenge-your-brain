// The flow of a match: whose turn, the Brain's thinking pause, the score.
// Time only passes through update(), so a paused game really waits.
import { newBoard, play, result } from './rules.js';
import { judge, judgeBrain } from './judge.js';
import { Opponent } from './opponent.js';

export const THINK = 1100;          // ms
export const AFTER_REMARK = 2300;   // longer, so the remark can be read first

export class Match {
  // hooks: emit(event), changed(match, placedCell)
  constructor(hooks) {
    this.hooks = hooks;
    this.opponent = new Opponent();
    this.score = { player: 0, brain: 0, draw: 0 };
    this.starter = 'O';             // so that the first round starts with the player
    this.phase = 'idle';            // idle | player | brain | over
    this.board = newBoard();
    this.line = null;
    this.winner = null;
  }

  newRound() {
    this.opponent.newRound();
    this.starter = this.starter === 'X' ? 'O' : 'X';
    this.board = newBoard();
    this.line = this.winner = null;
    this.phase = this.starter === 'X' ? 'player' : 'brain';
    this.wait = AFTER_REMARK;
    this.hooks.emit('match_start');
    this.hooks.changed(this, null);
  }

  // Leaving: an unfinished round counts for nobody. The starter does not move on.
  stop() {
    if (this.phase !== 'over') this.starter = this.starter === 'X' ? 'O' : 'X';
    this.phase = 'idle';
    this.board = newBoard();
    this.line = this.winner = null;
    this.hooks.changed(this, null);
  }

  tap(cell) {
    if (this.phase !== 'player' || !(cell >= 0 && cell <= 8) || this.board[cell]) return false;
    const judged = judge(this.board, cell);
    this.board = play(this.board, cell, 'X');
    if (!this.#finish()) {
      this.phase = 'brain';
      this.wait = judged ? AFTER_REMARK : THINK;
      this.hooks.emit(judged ?? 'brain_turn');
    }
    this.hooks.changed(this, cell);
    return true;
  }

  update(dt) {
    if (this.phase !== 'brain' || (this.wait -= dt) > 0) return;
    const cell = this.opponent.choose(this.board);
    const judged = judgeBrain(this.board, cell);
    this.board = play(this.board, cell, 'O');
    const over = this.#finish();
    if (!over) this.phase = 'player';
    this.hooks.changed(this, cell);       // first, so the Brain knows whose turn it is
    if (!over && judged) this.hooks.emit(judged);
  }

  #finish() {
    const done = result(this.board);
    if (!done) return false;
    this.phase = 'over';
    this.line = done.line;
    this.winner = done.winner;
    const [key, event] = done.winner === 'X' ? ['player', 'player_win']
      : done.winner === 'O' ? ['brain', 'brain_win'] : ['draw', 'draw'];
    this.score[key]++;
    this.hooks.emit(event);
    return true;
  }
}
