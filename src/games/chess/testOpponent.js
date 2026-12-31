// TEMPORARY, for internal testing of stage 3 only. It picks any legal move at
// random. It is NOT the Brain's thinking; stage 4 replaces this file.
export function randomMove(game, random = Math.random) {
  const moves = game.legalMoves();
  if (!moves.length) return null;
  const { from, to, promotion } = moves[Math.floor(random() * moves.length)];
  return { from, to, ...(promotion && { promotion }) };
}
