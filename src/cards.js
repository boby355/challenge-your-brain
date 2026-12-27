// The cards beside the Brain: Brain, games and settings. They only offer what really works:
// games are listed as "coming soon" and start nothing.
import { Screens } from './screens.js';

export const GAMES = ['إكس أو', 'أونو', 'لودو', 'الشطرنج', 'الجكلة'];

export function setupCards({ behavior }) {
  const cards = { brain: document.getElementById('card-brain'), games: document.getElementById('card-games'),
    settings: document.getElementById('card-settings') };
  const hint = document.getElementById('hint');
  const screens = new Screens(history, (name) => {
    for (const [key, el] of Object.entries(cards)) el.hidden = key !== name;
    hint.hidden = name !== null;
    document.body.dataset.card = name ?? '';
  });
  addEventListener('popstate', () => screens.popped());
  addEventListener('keydown', (e) => { if (e.key === 'Escape') screens.close(); });

  const openGames = () => { if (screens.open('games')) behavior.emit('games_open'); };
  document.getElementById('gear').addEventListener('click', () => screens.open('settings'));
  document.getElementById('challenge').addEventListener('click', openGames);
  for (const b of document.querySelectorAll('[data-close]')) b.addEventListener('click', () => screens.close());

  const list = document.getElementById('game-list');
  for (const game of GAMES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'game';
    b.innerHTML = '<span></span><small>قريباً</small>';
    b.firstChild.textContent = game;
    b.addEventListener('click', () => behavior.emit('game_unavailable', { game }));
    list.insertBefore(b, list.querySelector('[data-close]'));
  }

  return { screens, openBrain: () => screens.open('brain'), openGames, close: () => screens.close() };
}
