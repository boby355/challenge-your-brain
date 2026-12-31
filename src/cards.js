// The cards beside the Brain: Brain, games, settings and the match panel. Only
// games that can really be played start; the rest say "coming soon".
import { Screens } from './screens.js';

export const GAMES = [{ name: 'إكس أو', id: 'tictactoe', ready: true }, { name: 'أونو', id: 'uno', ready: true }, { name: 'لودو' },
  { name: 'الشطرنج', id: 'chess' }, { name: 'الجكلة' }];

// `games` holds what can be played: { id: { panel, start(), stop(), over } }.
export function setupCards({ behavior, games, onMatch, onChat }) {
  const $ = (id) => document.getElementById(id);
  const cards = Object.fromEntries(['brain', 'games', 'settings', 'confirm', 'chat', 'colors', 'help'].map((n) => [n, $(`card-${n}`)]));
  const hint = $('hint');
  let playing = null;           // the id of the game on the table
  let shown = null;

  const screens = new Screens(history, (name) => {
    const previous = shown;
    shown = name;
    // During a match there is no way home except through the leave question.
    if (playing && name === null) {
      if (previous === 'match' && games[playing].over) leave();
      else return void screens.open(previous === 'match' ? 'confirm' : 'match');
    }
    for (const [key, el] of Object.entries(cards)) el.hidden = key !== name;
    for (const [id, game] of Object.entries(games)) game.panel.hidden = !(name === 'match' && id === playing);
    hint.hidden = name !== null;
    // The chat button belongs to the open room only, so it never covers a card.
    $('chat-open').hidden = name !== null || playing;
    if (name === 'chat' && previous !== 'chat') onChat(true);
    else if (previous === 'chat' && name !== 'chat') onChat(false);
    document.body.dataset.card = name ?? '';
  });
  addEventListener('popstate', () => screens.popped());
  addEventListener('keydown', (e) => { if (e.key === 'Escape') screens.close(); });

  function start(id) {
    if (playing) return;
    playing = id;
    onMatch(true, id);
    screens.open('match');
    games[id].start();
  }
  function leave() {
    const id = playing;
    playing = null;
    games[id].stop();
    onMatch(false, id);
  }

  const openGames = () => { if (screens.open('games')) behavior.emit('games_open'); };
  $('chat-open').addEventListener('click', () => screens.open('chat'));
  $('gear').addEventListener('click', () => screens.open('settings'));
  $('challenge').addEventListener('click', openGames);
  for (const b of document.querySelectorAll('[data-exit]')) b.addEventListener('click', () => screens.close());
  $('leave').addEventListener('click', () => { leave(); screens.close(); });
  for (const b of document.querySelectorAll('[data-close]')) b.addEventListener('click', () => screens.close());

  const list = $('game-list');
  for (const game of GAMES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'game';
    b.innerHTML = '<span></span><small></small>';
    b.firstChild.textContent = game.name;
    // A game under test is not `ready`, but can be started where it has been loaded (a hidden address).
    const trial = !game.ready && Boolean(games[game.id]);
    b.lastChild.textContent = game.ready ? 'العب الآن' : trial ? 'تجربة داخلية' : 'قريباً';
    if (game.ready || trial) { b.classList.add('ready'); b.dataset.game_id = game.id; }
    b.addEventListener('click', () => (game.ready || trial ? start(game.id) : behavior.emit('game_unavailable', { game: game.name })));
    list.insertBefore(b, list.querySelector('[data-close]'));
  }

  return { screens, start, get playing() { return playing; },
    openBrain: () => screens.open('brain'), openGames, close: () => screens.close() };
}
