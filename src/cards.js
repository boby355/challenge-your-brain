// The cards beside the Brain: Brain, games, settings and the match panel. Only
// games that can really be played start; the rest say "coming soon".
import { Screens } from './screens.js';

export const GAMES = [{ name: 'إكس أو', id: 'tictactoe', ready: true }, { name: 'أونو' }, { name: 'لودو' },
  { name: 'الشطرنج' }, { name: 'الجكلة' }];

export function setupCards({ behavior, match, onMatch, onChat }) {
  const $ = (id) => document.getElementById(id);
  const cards = Object.fromEntries(['brain', 'games', 'settings', 'match', 'confirm', 'chat'].map((n) => [n, $(`card-${n}`)]));
  const hint = $('hint');
  let playing = false;          // a match is on the table
  let shown = null;

  const screens = new Screens(history, (name) => {
    const previous = shown;
    shown = name;
    // During a match there is no way home except through the leave question.
    if (playing && name === null) {
      if (previous === 'match' && match.phase === 'over') leave();
      else return void screens.open(previous === 'match' ? 'confirm' : 'match');
    }
    for (const [key, el] of Object.entries(cards)) el.hidden = key !== name;
    hint.hidden = name !== null;
    // The chat button belongs to the open room only, so it never covers a card.
    $('chat-open').hidden = name !== null || playing;
    if (name === 'chat' && previous !== 'chat') onChat(true);
    else if (previous === 'chat' && name !== 'chat') onChat(false);
    document.body.dataset.card = name ?? '';
  });
  addEventListener('popstate', () => screens.popped());
  addEventListener('keydown', (e) => { if (e.key === 'Escape') screens.close(); });

  function start() {
    if (playing) return;
    playing = true;
    onMatch(true);
    screens.open('match');
    match.newRound();
  }
  function leave() {
    playing = false;
    match.stop();
    onMatch(false);
  }

  const openGames = () => { if (screens.open('games')) behavior.emit('games_open'); };
  $('chat-open').addEventListener('click', () => screens.open('chat'));
  $('gear').addEventListener('click', () => screens.open('settings'));
  $('challenge').addEventListener('click', openGames);
  $('again').addEventListener('click', () => { if (match.phase === 'over') match.newRound(); });
  $('exit').addEventListener('click', () => screens.close());
  $('leave').addEventListener('click', () => { leave(); screens.close(); });
  for (const b of document.querySelectorAll('[data-close]')) b.addEventListener('click', () => screens.close());

  const list = $('game-list');
  for (const game of GAMES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'game';
    b.innerHTML = '<span></span><small></small>';
    b.firstChild.textContent = game.name;
    b.lastChild.textContent = game.ready ? 'العب الآن' : 'قريباً';
    if (game.ready) { b.classList.add('ready'); b.dataset.game_id = game.id; }
    b.addEventListener('click', () => (game.ready ? start() : behavior.emit('game_unavailable', { game: game.name })));
    list.insertBefore(b, list.querySelector('[data-close]'));
  }

  // Keep the match panel in step with the match.
  const show = () => {
    $('turn').textContent = match.phase === 'player' ? 'دورك (X)' : match.phase === 'brain' ? 'دور العقل (O)'
      : match.winner === 'X' ? 'فزتَ!' : match.winner === 'O' ? 'فاز العقل' : 'تعادل';
    $('score-player').textContent = match.score.player;
    $('score-brain').textContent = match.score.brain;
    $('score-draw').textContent = match.score.draw;
    $('again').hidden = match.phase !== 'over';
  };

  return { screens, show, start, get playing() { return playing; },
    openBrain: () => screens.open('brain'), openGames, close: () => screens.close() };
}
