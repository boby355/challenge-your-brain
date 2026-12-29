// The player's hand along the bottom and the controls beside the Brain. It shows
// what the stage says is on screen and passes taps to the match; the engine
// checks every one of them.
import { cardURL, cardName, HEX } from './art.js';
import { COLORS } from './rules.js';
import { COLOR_NAMES } from './match.js';

export const DOUBLE_TAP = 320;       // ms: a second tap sooner than this is ignored
const SHAPES = { r: '▲', y: '●', g: '■', b: '◆' };
const ORDER = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'rev', 'draw2', 'wild', 'wild4'];
const sorted = (hand) => [...hand].sort((a, b) =>
  (a.color ? COLORS.indexOf(a.color) : 9) - (b.color ? COLORS.indexOf(b.color) : 9) || ORDER.indexOf(a.value) - ORDER.indexOf(b.value) || a.id - b.id);

// active() is false while a question, the settings or anything else is on top.
// screens: open('colors' | 'help' | 'match').
export function createPanel(match, stage, { active, screens }) {
  const $ = (id) => document.getElementById(id);
  const strip = $('hand'), panel = $('card-uno'), news = $('uno-news'), more = [$('hand-left'), $('hand-right')];
  const buttons = new Map();         // card id -> its button, kept so it can move smoothly
  let selected = null, selectedAt = 0, choosing = null, turn = null, scrolledTo = null;

  const act = (run) => {
    if (!active() || match.busy) return false;
    selected = choosing = null;
    const done = run();
    render();
    return done;
  };
  const button = (id, run) => $(id).addEventListener('click', () => act(run));
  button('uno-draw', () => match.draw());
  button('uno-pass', () => match.pass());
  button('uno-say', () => match.sayUno());
  button('uno-catch', () => match.catchUno());
  button('uno-challenge', () => match.challenge());
  button('uno-accept', () => match.accept());
  $('uno-again').addEventListener('click', () => { if (active() && match.over && !match.busy) match.newRound(); });
  $('uno-help').addEventListener('click', () => screens.open('help'));
  for (const b of $('card-colors').querySelectorAll('[data-color]')) {
    b.style.setProperty('--c', HEX[b.dataset.color]);
    b.addEventListener('click', () => {
      const id = choosing;
      choosing = null;
      screens.open('match');
      if (id !== null) act(() => match.play(id, b.dataset.color));
    });
  }

  // First tap lifts a card, the second plays it, so a stray touch costs nothing.
  function tap(id, time) {
    const game = match.game;
    const card = game?.hands.player.find((c) => c.id === id);
    if (!card || !active() || match.busy) return;
    if (!game.playable('player').some((c) => c.id === id)) return void say(why(game));
    if (selected !== id) {
      selected = id;
      selectedAt = time;
    } else if (time - selectedAt < DOUBLE_TAP) return;
    else if (card.color) return void act(() => match.play(id));
    else {
      choosing = id;
      screens.open('colors');
    }
    render();
    if (selected === id) {
      say(card.value === 'wild4' && game.hands.player.some((c) => c.color === game.color)
        ? 'معك هذا اللون: قد يتحداك. المس ثانية للعبها' : `${cardName(card)}: المسها ثانية للعبها`);
    }
  }

  function why(game) {
    if (game.phase === 'drawn') return 'بعد السحب لا تُلعب إلا البطاقة المسحوبة';
    if (game.turn !== 'player' || game.phase !== 'play') return 'انتظر دورك';
    return 'لا تطابق اللون ولا الرقم';
  }

  function say(text) {
    news.querySelector('span').textContent = text;
  }

  function renderHand() {
    const shown = stage.shown, game = shown.game;
    const playable = new Set(game.playable('player').map((c) => c.id));
    const mine = game.turn === 'player' && (game.phase === 'play' || game.phase === 'drawn');
    const cards = sorted(shown.hand);
    for (const [id, b] of buttons) {
      if (!cards.some((c) => c.id === id)) { b.remove(); buttons.delete(id); }
    }
    cards.forEach((card, i) => {
      let b = buttons.get(card.id);
      if (!b) {
        b = document.createElement('button');
        b.type = 'button';
        b.className = 'playing-card';
        b.dataset.id = card.id;
        b.dataset.face = `${card.color ?? ''}${card.value}`;
        b.setAttribute('aria-label', cardName(card));
        const img = document.createElement('img');
        img.src = cardURL(card);
        img.alt = '';
        img.draggable = false;
        b.append(img);
        b.addEventListener('click', (e) => tap(card.id, e.timeStamp));
        buttons.set(card.id, b);
      }
      if (strip.children[i] !== b) strip.insertBefore(b, strip.children[i] ?? null);
      if (!match.busy) b.classList.toggle('off', mine && !playable.has(card.id));
      b.classList.toggle('up', selected === card.id);
      b.classList.toggle('fresh', stage.fresh.has(card.id));
      b.classList.toggle('incoming', shown.incoming === card.id);
      b.setAttribute('aria-pressed', String(selected === card.id));
    });
    strip.classList.toggle('waiting', !mine && !match.busy);
    // A card on its way in is brought into view first, so it has somewhere to land.
    if (shown.incoming != null && shown.incoming !== scrolledTo) {
      scrolledTo = shown.incoming;
      const b = buttons.get(scrolledTo);
      strip.scrollLeft = b.offsetLeft - strip.offsetLeft - (strip.clientWidth - b.offsetWidth) / 2;
    }
    arrows();
  }

  // How many cards are out of sight on each side.
  function arrows() {
    const box = strip.getBoundingClientRect();
    const hidden = [0, 0];
    for (const b of strip.children) {
      const r = b.getBoundingClientRect(), middle = r.left + r.width / 2;
      if (middle < box.left) hidden[0]++;
      else if (middle > box.right) hidden[1]++;
    }
    more.forEach((b, i) => {
      b.hidden = !hidden[i];
      b.textContent = i ? `${hidden[i]} ›` : `‹ ${hidden[i]}`;
    });
  }
  strip.addEventListener('scroll', arrows, { passive: true });
  addEventListener('resize', () => { if (match.game) arrows(); });
  more.forEach((b, i) => b.addEventListener('click', () => strip.scrollBy({ left: (i ? 1 : -1) * strip.clientWidth * 0.7, behavior: 'smooth' })));

  function status(game) {
    if (game.phase === 'void') return 'أُلغيت الجولة';
    if (game.phase === 'over') return game.winner === 'player' ? 'فزتَ!' : 'فاز العقل';
    if (game.phase === 'uno') return game.uno.by === 'player' ? 'بقيت بطاقة واحدة!' : 'العقل نسي «أونو»!';
    if (game.phase === 'challenge') return game.turn === 'player' ? 'العقل لعب +4' : 'العقل يفكر في التحدي';
    return game.turn === 'player' ? 'دورك' : 'دور العقل';
  }

  // The seconds left change while nothing else does.
  function tick() {
    const left = Math.ceil(match.window / 1000);
    const say_ = $('uno-say'), grab = $('uno-catch');
    say_.hidden = !(left && match.game.uno.by === 'player');
    grab.hidden = !(left && match.game.uno.by === 'brain');
    say_.textContent = `أونو! (${left})`;
    grab.textContent = `امسكه! (${left})`;
  }

  function render() {
    const shown = stage.shown, game = match.game;
    if (!game || !shown) {
      strip.replaceChildren();
      buttons.clear();
      selected = choosing = turn = scrolledTo = null;
      say('');
      for (const b of more) b.hidden = true;
      return;
    }
    if (selected !== null && !game.playable('player').some((c) => c.id === selected)) selected = choosing = null;
    renderHand();
    $('uno-color').textContent = `${SHAPES[shown.color]} ${COLOR_NAMES[shown.color]}`;
    $('uno-color').style.setProperty('--c', HEX[shown.color]);
    $('uno-brain-count').textContent = shown.brain;
    $('uno-my-count').textContent = shown.hand.length;
    for (const b of panel.querySelectorAll('#uno-actions button:not([data-exit])')) b.disabled = match.busy;
    if (match.busy) return;            // the turn and the buttons change when the cards have arrived

    $('uno-turn').textContent = status(game);
    $('uno-score').textContent = `الجولات: أنت ${match.score.player} · العقل ${match.score.brain}`;
    const now = match.over ? null : game.turn;
    document.body.dataset.turn = now ?? '';
    if (now && now !== turn) {         // a short flash when the turn changes hands
      const title = $('uno-turn');
      title.classList.remove('pop');
      void title.offsetWidth;
      title.classList.add('pop');
    }
    turn = now;
    const mine = game.turn === 'player';
    const challenged = mine && game.phase === 'challenge';
    panel.classList.toggle('challenge', challenged);
    $('uno-previous').hidden = !challenged;
    if (challenged) {
      const c = game.previousColor;
      $('uno-previous-color').textContent = `${SHAPES[c]} ${COLOR_NAMES[c]}`;
      $('uno-previous-color').style.setProperty('--c', HEX[c]);
    }
    $('uno-draw').hidden = !(mine && game.phase === 'play');
    $('uno-pass').hidden = !(mine && game.phase === 'drawn');
    $('uno-challenge').hidden = $('uno-accept').hidden = !challenged;
    $('uno-again').hidden = !match.over;
    say(challenged ? 'هل كان مع العقل اللون السابق؟ إن كان معه فقد خدعك' : match.log);
    tick();
  }

  return { render, tick, say, draw: () => act(() => (match.game?.turn === 'player' ? match.draw() : false)),
    handRect: (id) => {
      const r = (buttons.get(id) ?? strip).getBoundingClientRect();
      return { x: r.left, y: r.top, w: buttons.has(id) ? r.width : 50, h: r.height };
    },
    repaint: () => { if (stage.shown) renderHand(); },
  };
}
