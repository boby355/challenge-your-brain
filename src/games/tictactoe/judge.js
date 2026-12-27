// What is true about the player's move, so the Brain never claims otherwise.
import { empties, play, result, winningMoves } from './rules.js';

const safe = (board, cell) => {
  const next = play(board, cell, 'X');
  return result(next) !== null || winningMoves(next, 'O').length === 0;
};

// Returns 'missed_chance', 'player_mistake', 'player_good_move' or null.
export function judge(before, cell) {
  const wins = winningMoves(before, 'X');
  if (wins.length && !wins.includes(cell)) return 'missed_chance';
  const after = play(before, cell, 'X');
  if (result(after)) return null;                        // the result speaks for itself
  if (winningMoves(after, 'O').length) {
    // Only a mistake if another square would have prevented it.
    return empties(before).some((i) => safe(before, i)) ? 'player_mistake' : null;
  }
  if (winningMoves(before, 'O').includes(cell) || winningMoves(after, 'X').length >= 2) return 'player_good_move';
  return null;
}
