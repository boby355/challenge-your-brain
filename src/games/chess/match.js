// One game at the table: whose turn it is, what is selected and what may be done
// with it. No drawing here. The rules (rules.js) alone decide what is legal.
import { ChessGame } from './rules.js';
import { randomMove } from './testOpponent.js';

export const PLAYER = 'w';
export const THINK_MS = 450;           // a short wait before the other side moves

export class ChessMatch {
  // present(events, done): show a move, then call done. changed(match): redraw.
  constructor({ present = (events, done) => done(), changed = () => {}, opponent = randomMove, fen } = {}) {
    Object.assign(this, { present, changed, opponent, fen });
    this.game = null;
    this.phase = 'idle';               // idle, player, promotion, moving, opponent, over
    this.selected = null;
    this.pending = null;               // a promotion waiting for its piece
    this.last = null;                  // { from, to }
    this.wait = 0;
    this.round = 0;
  }

  start(fen = this.fen) {
    this.round++;
    this.game = new ChessGame(fen ? { fen } : {});
    this.selected = this.pending = this.last = this.early = null;
    this.#turn();
  }

  stop() {
    this.round++;
    this.game = null;
    this.selected = this.pending = this.last = null;
    this.phase = 'idle';
    this.changed(this);
  }

  // Where the selected piece may go, one entry per square.
  targets() {
    if (!this.selected) return [];
    const bySquare = new Map(this.game.legalMoves(this.selected).map((m) => [m.to, m]));
    return [...bySquare.values()];
  }

  tap(square) {
    if (!square) return;
    if ((this.phase === 'moving' && this.game.turn !== PLAYER) || this.phase === 'opponent') this.early = square;
    if (this.phase !== 'player') return;
    const target = this.targets().find((m) => m.to === square);
    if (target) {
      if (target.promotion) {
        this.pending = { from: target.from, to: target.to };
        this.phase = 'promotion';
      } else return void this.#play({ from: target.from, to: target.to });
    } else {
      // Another of your pieces takes the selection; anything else cancels it.
      this.selected = this.game.piece(square)?.color === PLAYER && square !== this.selected ? square : null;
    }
    this.changed(this);
  }

  promote(piece) {
    if (this.phase !== 'promotion' || !['q', 'r', 'b', 'n'].includes(piece)) return;
    this.#play({ ...this.pending, promotion: piece });
  }

  cancel() {
    if (this.phase === 'promotion') this.phase = 'player';
    else if (this.phase !== 'player') return;
    this.selected = this.pending = null;
    this.changed(this);
  }

  update(ms) {
    if (this.phase !== 'opponent' || (this.wait -= ms) > 0) return;
    const move = this.opponent(this.game);
    if (move) this.#play(move);
  }

  #play(move) {
    const events = this.game.play(move);
    if (!events) return false;         // refused by the rules: nothing changed
    this.selected = this.pending = null;
    this.last = { from: move.from, to: move.to };
    this.phase = 'moving';
    this.changed(this);
    const round = this.round;
    this.present(events, () => { if (round === this.round) this.#turn(); });
    return true;
  }

  #turn() {
    this.phase = this.game.over ? 'over' : this.game.turn === PLAYER ? 'player' : 'opponent';
    this.wait = THINK_MS;
    // Only ever a selection of your own piece, never a move.
    if (this.phase === 'player' && this.early && this.game.piece(this.early)?.color === PLAYER) this.selected = this.early;
    if (this.phase !== 'opponent') this.early = null;
    this.changed(this);
  }

  // The square of the king that is in check, or null.
  checkedKing() {
    if (!this.game?.inCheck) return null;
    for (const file of 'abcdefgh') {
      for (let rank = 1; rank <= 8; rank++) {
        const p = this.game.piece(file + rank);
        if (p?.type === 'k' && p.color === this.game.turn) return file + rank;
      }
    }
    return null;
  }
}
