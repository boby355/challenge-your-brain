// What is true about the player's move, so the Brain never claims otherwise.
import { empties, play, result, winningMoves } from './rules.js';

const safe = (board, cell) => {
  const next = play(board, cell, 'X');
  return result(next) !== null || winningMoves(next, 'O').length === 0;
};

// Returns 'missed_chance', 'player_mistake', 'player_block', 'player_good_move' or null.
export function judge(before, cell) {
  const after = play(before, cell, 'X');
  if (result(after)) return null;                        // the result speaks for itself
  const threats = winningMoves(after, 'O').length;
  // Stopping his line counts even if you overlooked a win of your own.
  if (!threats && winningMoves(before, 'O').includes(cell)) return 'player_block';
  const wins = winningMoves(before, 'X');
  if (wins.length && !wins.includes(cell)) return 'missed_chance';
  if (threats) {
    // Only a mistake if another square would have prevented it.
    return empties(before).some((i) => safe(before, i)) ? 'player_mistake' : null;
  }
  if (winningMoves(after, 'X').length >= 2) return 'player_good_move';
  return null;
}

// The same for the Brain's move, while the round goes on:
// 'brain_fork', 'brain_block', 'brain_threat' or null, in that order of importance.
export function judgeBrain(before, cell) {
  const after = play(before, cell, 'O');
  // A threat only counts if you cannot simply win first.
  const threats = winningMoves(after, 'X').length ? 0 : winningMoves(after, 'O').length;
  if (threats >= 2) return 'brain_fork';
  if (winningMoves(before, 'X').includes(cell)) return 'brain_block';
  return threats === 1 ? 'brain_threat' : null;
}
