// The turn, the score and «العب مجدداً» beside the Brain.
export function createPanel(match) {
  const $ = (id) => document.getElementById(id);
  $('again').addEventListener('click', () => { if (match.phase === 'over') match.newRound(); });
  return {
    render() {
      $('turn').textContent = match.phase === 'player' ? 'دورك (X)' : match.phase === 'brain' ? 'دور العقل (O)'
        : match.winner === 'X' ? 'فزتَ!' : match.winner === 'O' ? 'فاز العقل' : 'تعادل';
      $('score-player').textContent = match.score.player;
      $('score-brain').textContent = match.score.brain;
      $('score-draw').textContent = match.score.draw;
      $('again').hidden = match.phase !== 'over';
    },
  };
}
