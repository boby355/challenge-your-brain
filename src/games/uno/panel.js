// The player's hand along the bottom and the controls beside the Brain. It only
// shows the game and passes taps to the match, which the engine checks.
import { cardURL, cardName, HEX } from './art.js';
import { COLORS } from './rules.js';
import { COLOR_NAMES } from './match.js';

const ORDER = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'rev', 'draw2', 'wild', 'wild4'];
const sorted = (hand) => [...hand].sort((a, b) =>
  (a.color ? COLORS.indexOf(a.color) : 9) - (b.color ? COLORS.indexOf(b.color) : 9) || ORDER.indexOf(a.value) - ORDER.indexOf(b.value) || a.id - b.id);

// active() is false while a question, the settings or anything else is on top.
export function createPanel(match, { active }) {
  const $ = (id) => document.getElementById(id);
  const strip = $('hand'), colors = $('uno-colors');
  let selected = null, choosing = null, drawn = null;

  const act = (run) => { if (active()) { selected = choosing = null; run(); render(); } };
  const button = (id, run) => $(id).addEventListener('click', () => act(run));
  button('uno-draw', () => match.draw());
  button('uno-pass', () => match.pass());
  button('uno-say', () => match.sayUno());
  button('uno-catch', () => match.catchUno());
  button('uno-challenge', () => match.challenge());
  button('uno-accept', () => match.accept());
  button('uno-again', () => { if (match.over) match.newRound(); });
  button('uno-cancel', () => {});
  for (const b of colors.querySelectorAll('[data-color]')) {
    b.style.setProperty('--c', HEX[b.dataset.color]);
    b.addEventListener('click', () => { const id = choosing; act(() => match.play(id, b.dataset.color)); });
  }

  // First tap lifts a card, the second plays it, so a stray touch costs nothing.
  function tap(card) {
    const game = match.game;
    if (!active() || !game || !game.playable('player').some((c) => c.id === card.id)) return;
    if (selected !== card.id) { selected = card.id; choosing = null; }
    else if (!card.color) choosing = card.id;
    else return act(() => match.play(card.id));
    render();
  }

  function renderHand(game) {
    const playable = new Set(game.playable('player').map((c) => c.id));
    const mine = game.turn === 'player' && (game.phase === 'play' || game.phase === 'drawn');
    const scroll = strip.scrollLeft;
    strip.replaceChildren(...sorted(game.hands.player).map((card) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'playing-card';
      b.dataset.id = card.id;
      b.dataset.face = `${card.color ?? ''}${card.value}`;
      b.classList.toggle('off', mine && !playable.has(card.id));
      b.classList.toggle('up', selected === card.id);
      b.setAttribute('aria-label', cardName(card));
      b.setAttribute('aria-pressed', String(selected === card.id));
      const img = document.createElement('img');
      img.src = cardURL(card);
      img.alt = '';
      img.draggable = false;
      b.append(img);
      b.addEventListener('click', () => tap(card));
      return b;
    }));
    strip.classList.toggle('waiting', !mine);
    strip.scrollLeft = scroll;
    // A card just drawn is brought into view.
    if (game.drawnId !== drawn) {
      drawn = game.drawnId;
      strip.querySelector(`[data-id="${drawn}"]`)?.scrollIntoView({ block: 'nearest', inline: 'center' });
    }
  }

  function status(game) {
    if (game.phase === 'over') return game.winner === 'player' ? 'فزتَ!' : 'فاز العقل';
    if (game.phase === 'uno') return game.uno.by === 'player' ? 'بقيت بطاقة واحدة!' : 'العقل نسي «أونو»!';
    if (game.phase === 'challenge') return game.turn === 'player' ? 'العقل لعب +4' : 'العقل يفكر في التحدي';
    return game.turn === 'player' ? 'دورك' : 'دور العقل';
  }

  function hint(game) {
    const lifted = game.hands.player.find((c) => c.id === selected);
    if (choosing !== null) return 'اختر اللون';
    if (lifted?.value === 'wild4' && game.hands.player.some((c) => c.color === game.color)) return 'معك هذا اللون: قد يتحداك';
    if (lifted) return 'المسها مرة أخرى للعبها';
    return match.log;
  }

  // The seconds left change while nothing else does.
  function tick() {
    const left = Math.ceil(match.window / 1000);
    const say = $('uno-say'), grab = $('uno-catch');
    say.hidden = !(match.game?.phase === 'uno' && match.game.uno.by === 'player');
    grab.hidden = !(match.game?.phase === 'uno' && match.game.uno.by === 'brain');
    say.textContent = `أونو! (${left})`;
    grab.textContent = `امسكه! (${left})`;
  }

  function render() {
    const game = match.game;
    if (!game) { strip.replaceChildren(); selected = choosing = drawn = null; return; }
    if (!game.playable('player').some((c) => c.id === selected)) selected = choosing = null;
    renderHand(game);
    $('uno-turn').textContent = status(game);
    $('uno-color').textContent = COLOR_NAMES[game.color];
    $('uno-color').style.setProperty('--c', HEX[game.color]);
    $('uno-brain-count').textContent = game.hands.brain.length;
    $('uno-score').textContent = `أنت ${match.score.player} · العقل ${match.score.brain}`;
    $('uno-hint').textContent = hint(game);
    const mine = game.turn === 'player';
    colors.hidden = choosing === null;
    $('uno-actions').hidden = choosing !== null;
    $('uno-draw').hidden = !(mine && game.phase === 'play');
    $('uno-pass').hidden = !(mine && game.phase === 'drawn');
    $('uno-challenge').hidden = $('uno-accept').hidden = !(mine && game.phase === 'challenge');
    $('uno-again').hidden = game.phase !== 'over';
    tick();
  }

  return { render, tick };
}
