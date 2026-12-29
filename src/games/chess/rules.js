// The chess game: the only holder of the position. Moves are requests; chess.js
// decides what is legal, and this file decides draws, claims and the result.
// Everything handed out is a copy.
import { Chess, DEFAULT_POSITION } from '../../../vendor/chess.js/chess.js';
import { deadPosition, positionKey } from './dead.js';

export const CLAIM_HALF_MOVES = 100;   // 50 moves by each side
export const AUTO_HALF_MOVES = 150;    // 75 moves by each side
const ROOK = { k: ['h', 'f'], q: ['a', 'd'] };

const describe = (m) => ({ from: m.from, to: m.to, color: m.color, piece: m.piece, san: m.san,
  ...(m.captured && { captured: m.captured, capturedOn: m.isEnPassant() ? m.to[0] + m.from[1] : m.to }),
  ...(m.promotion && { promotion: m.promotion }),
  ...((m.isKingsideCastle() || m.isQueensideCastle()) && {
    rook: ROOK[m.isKingsideCastle() ? 'k' : 'q'].map((file) => file + m.from[1]) }) });

export class ChessGame {
  #chess; #start; #moves = []; #counts = new Map(); #result = null;

  constructor({ fen = DEFAULT_POSITION } = {}) {
    this.#chess = new Chess(fen);
    this.#start = this.#chess.fen();
    this.#count(1);
    this.#result = this.#judge();
  }

  get turn() { return this.#chess.turn(); }
  get fen() { return this.#chess.fen(); }
  get inCheck() { return this.#chess.isCheck(); }
  get halfMoves() { return Number(this.#chess.fen().split(' ')[4]); }
  get repetitions() { return this.#counts.get(positionKey(this.#chess)) ?? 0; }
  get result() { return this.#result && { ...this.#result }; }
  get over() { return this.#result !== null; }
  get history() { return this.#moves.map((m) => ({ ...m })); }

  piece(square) { const p = this.#chess.get(square); return p ? { type: p.type, color: p.color } : null; }

  // The position after `ply` half-moves, for looking back. Changes nothing.
  fenAt(ply) { return ply <= 0 ? this.#start : this.#moves[Math.min(ply, this.#moves.length) - 1].fen; }

  // One entry per destination and promotion piece.
  legalMoves(square) {
    if (this.over) return [];
    return this.#chess.moves(square ? { square, verbose: true } : { verbose: true }).map(describe);
  }

  #find(move) {
    if (this.over || !move || typeof move !== 'object') return null;
    return this.#chess.moves({ verbose: true }).find((m) =>
      m.from === move.from && m.to === move.to && (m.promotion ?? null) === (move.promotion ?? null)) ?? null;
  }

  // Returns what happened, or null if the move is not legal (nothing changes).
  // A promotion must name its piece: 'q', 'r', 'b' or 'n'.
  play(move) {
    const found = this.#find(move);
    if (!found) return null;
    const record = describe(found);
    this.#chess.move({ from: found.from, to: found.to, promotion: found.promotion });
    this.#count(1);
    this.#moves.push({ ...record, fen: this.#chess.fen() });
    this.#result = this.#judge();
    const events = [{ type: 'move', ...record }];
    if (this.#chess.isCheck()) events.push({ type: 'check', color: this.#chess.turn() });
    if (this.#result) events.push({ type: 'end', result: this.result });
    return events;
  }

  // Draws the player to move may claim: now, or by declaring the move in `intended`.
  claimable(intended) {
    if (this.over) return [];
    let repeats = this.repetitions, quiet = this.halfMoves;
    const claims = () => [...(repeats >= 3 ? ['threefold'] : []), ...(quiet >= CLAIM_HALF_MOVES ? ['fifty'] : [])];
    const now = claims();
    if (!intended) return now;
    const found = this.#find(intended);
    if (!found) return [];
    this.#chess.move({ from: found.from, to: found.to, promotion: found.promotion });
    repeats = Math.max(repeats, (this.#counts.get(positionKey(this.#chess)) ?? 0) + 1);
    quiet = Math.max(quiet, this.halfMoves);
    this.#chess.undo();
    return claims();
  }

  claimDraw(intended) {
    const [reason] = this.claimable(intended);
    if (!reason) return false;
    this.#result = { type: 'draw', reason, winner: null, claimedBy: this.turn };
    return true;
  }

  // Resigning loses, unless the other side has a bare king and so can never mate.
  resign(color) {
    if (this.over || (color !== 'w' && color !== 'b')) return false;
    const other = color === 'w' ? 'b' : 'w';
    this.#result = this.#bare(other) ? { type: 'draw', reason: 'resign-bare-king', winner: null }
      : { type: 'resignation', reason: 'resignation', winner: other };
    return true;
  }

  // Enough to rebuild the game exactly, counters and repetitions included.
  save() {
    return { version: 1, start: this.#start, result: this.result,
      moves: this.#moves.map(({ from, to, promotion }) => ({ from, to, ...(promotion && { promotion }) })) };
  }

  // Null if the data is damaged: every move is checked again.
  static load(data) {
    try {
      if (data?.version !== 1) return null;
      const game = new ChessGame({ fen: data.start });
      for (const move of data.moves) if (!game.play(move)) return null;
      // A claim or resignation is not visible in the moves.
      if (data.result && !game.over) {
        const { reason, claimedBy, winner } = data.result;
        if (reason === 'threefold' || reason === 'fifty') {
          if (claimedBy !== game.turn) return null;
          const moves = game.legalMoves();
          if (game.claimable().includes(reason) || moves.some((m) => game.claimable(m).includes(reason))) {
            game.#result = { ...data.result };
          } else return null;
        } else if (reason === 'resignation') { if (!game.resign(winner === 'w' ? 'b' : 'w')) return null; }
        else if (reason === 'resign-bare-king') {
          const loser = ['w', 'b'].find((c) => game.#bare(c === 'w' ? 'b' : 'w'));
          if (!loser || !game.resign(loser)) return null;
        } else return null;
      }
      return game;
    } catch { return null; }
  }

  #bare(color) {
    return this.#chess.board().flat().every((p) => !p || p.color !== color || p.type === 'k');
  }

  #count(by) {
    const key = positionKey(this.#chess);
    this.#counts.set(key, (this.#counts.get(key) ?? 0) + by);
  }

  // Automatic endings, in order of precedence: checkmate outranks every draw.
  #judge() {
    const chess = this.#chess;
    const draw = (reason, proof) => ({ type: 'draw', reason, winner: null, ...(proof && { proof }) });
    if (chess.isCheckmate()) return { type: 'checkmate', reason: 'checkmate', winner: chess.turn() === 'w' ? 'b' : 'w' };
    if (chess.isStalemate()) return draw('stalemate');
    const dead = deadPosition(chess);
    if (dead) return draw('dead', dead);
    if (this.repetitions >= 5) return draw('fivefold');
    if (this.halfMoves >= AUTO_HALF_MOVES) return draw('seventyfive');
    return null;
  }
}
