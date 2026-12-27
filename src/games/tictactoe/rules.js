// The rules of Tic-Tac-Toe. The only authority for legal moves and results.
// A board is an array of 9 cells: null, 'X' (player) or 'O' (Brain).
export const LINES3 = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

export const newBoard = () => Array(9).fill(null);
export const empties = (board) => board.flatMap((v, i) => (v ? [] : [i]));

// null while the round continues.
export function result(board) {
  for (const line of LINES3) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) return { winner: board[a], line };
  }
  return board.every(Boolean) ? { winner: null, line: null } : null;
}

export function play(board, cell, mark) {
  if (!Number.isInteger(cell) || cell < 0 || cell > 8 || board[cell] || result(board)) {
    throw new Error(`illegal move ${mark} -> ${cell}`);
  }
  const next = [...board];
  next[cell] = mark;
  return next;
}

export const winningMoves = (board, mark) =>
  (result(board) ? [] : empties(board).filter((i) => result(play(board, i, mark))?.winner === mark));
