// Dead positions (FIDE 5.2.2): neither side can ever checkmate, whatever is
// played. A position is called dead ONLY when this file can prove it. Some dead
// positions are not recognised; see docs/CHESS.md.
import { Chess, SQUARES } from '../../../vendor/chess.js/chess.js';

// Bounds of the forced-ending proof. Tighter bounds only mean fewer positions
// are recognised; they can never produce a wrong draw.
export const SEARCH_LIMIT = 200;      // positions examined
export const MAX_PIECES = 6;
export const MAX_CHOICES = 6;         // legal moves in any one position

// FEN without the move counters. An en passant square counts only if the capture
// is really legal (not, for example, by a pinned pawn).
export function positionKey(chess) {
  const fields = chess.fen().split(' ').slice(0, 4);
  if (fields[3] !== '-' && !chess.moves({ verbose: true }).some((m) => m.isEnPassant())) fields[3] = '-';
  return fields.join(' ');
}

// Only kings and pawns, no pawn can ever move or capture, and neither king can
// ever reach a pawn it could take. Then no check can ever arise.
export function lockedPawnWall(chess) {
  const pawns = new Map(), kings = {};
  for (const square of SQUARES) {
    const piece = chess.get(square);
    if (!piece) continue;
    const at = [square.charCodeAt(0) - 97, Number(square[1]) - 1];
    if (piece.type === 'k') kings[piece.color] = at;
    else if (piece.type === 'p') pawns.set(at.join(), { at, color: piece.color });
    else return false;
  }
  if (!pawns.size || chess.isCheck() || positionKey(chess).split(' ')[3] !== '-') return false;

  const attacked = { w: new Set(), b: new Set() };
  for (const { at: [f, r], color } of pawns.values()) {
    const ahead = r + (color === 'w' ? 1 : -1);
    if (!pawns.has([f, ahead].join())) return false;                        // it can advance
    for (const df of [-1, 1]) {
      const target = pawns.get([f + df, ahead].join());
      if (target && target.color !== color) return false;                   // it can capture
      attacked[color].add([f + df, ahead].join());
    }
  }
  // Every square a king might ever stand on. The other king is ignored, which
  // can only make this list too large: the safe direction.
  for (const color of ['w', 'b']) {
    const enemy = color === 'w' ? 'b' : 'w';
    const seen = new Set([kings[color].join()]), queue = [kings[color]];
    while (queue.length) {
      const [f, r] = queue.pop();
      for (let df = -1; df <= 1; df++) {
        for (let dr = -1; dr <= 1; dr++) {
          const x = f + df, y = r + dr, id = [x, y].join();
          if (x < 0 || x > 7 || y < 0 || y > 7 || seen.has(id) || attacked[enemy].has(id)) continue;
          const pawn = pawns.get(id);
          if (pawn) {
            if (pawn.color === enemy) return false;                         // an undefended pawn
            continue;
          }
          seen.add(id);
          queue.push([x, y]);
        }
      }
    }
  }
  return true;
}

const proven = (chess) => chess.isInsufficientMaterial() || lockedPawnWall(chess);

// Follows every legal continuation. True only if all of them were examined and
// none reaches checkmate. It gives up (false) as soon as a mate is possible, the
// position opens up, or the limit is reached, so it only succeeds in small,
// nearly forced endings.
export function forcedDead(fen, limit = SEARCH_LIMIT) {
  const chess = new Chess(fen);
  if (chess.board().flat().filter(Boolean).length > MAX_PIECES) return false;
  const seen = new Set();
  const walk = () => {
    if (chess.isCheckmate()) return false;
    if (chess.isStalemate() || proven(chess)) return true;
    const key = positionKey(chess);
    if (seen.has(key)) return true;
    if (seen.size >= limit) return false;
    seen.add(key);
    const moves = chess.moves();
    if (moves.length > MAX_CHOICES || moves.some((m) => m.endsWith('#'))) return false;
    for (const move of moves) {
      chess.move(move);
      const safe = walk();
      chess.undo();
      if (!safe) return false;
    }
    return true;
  };
  return walk();
}

// Which proof applies, or null.
export function deadPosition(chess) {
  if (chess.isInsufficientMaterial()) return 'material';
  if (lockedPawnWall(chess)) return 'locked';
  if (chess.moves().length <= 3 && forcedDead(chess.fen())) return 'forced';
  return null;
}
