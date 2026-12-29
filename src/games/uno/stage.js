// Shows what the engine has already decided, one movement at a time. It keeps its
// own picture of what is on screen ("shown") and ends by copying the real state,
// so nothing here can change a card. Time comes from update(), so it pauses with
// the game and can be dropped at any moment.
import { cardURL, cardName } from './art.js';

const TIME = { draw: 440, lift: 200, fly: 500, gap: 70, say: 650, short: 380 };
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const mix = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, w: a.w + (b.w - a.w) * t, h: a.h + (b.h - a.h) * t });

const snapshot = (game) => ({
  game, hand: [...game.hands.player], brain: game.hands.brain.length, deck: game.deck.length,
  top: game.top, under: game.discard[game.discard.length - 2] ?? null, color: game.color,
});

// places: { pile(), discard(), brain(index, count), hand(id) } -> screen rects.
// draw() repaints the table and the hand from `shown`.
export function createStage({ layer, places, draw, say, reducedMotion = false }) {
  let shown = null, steps = [], step = null, finish = null, ghost = null;
  const fresh = new Set();          // cards you have just received
  const speed = reducedMotion ? 0.3 : 1;

  function flight({ from, to, face, faceAfter = face, time, lift = 0, start, land }) {
    let origin = null;
    return {
      time: time * speed,
      start() {
        start?.();
        draw();
        origin = from();
        ghost = document.createElement('img');
        ghost.alt = '';
        ghost.className = 'flying';
        ghost.src = cardURL(face);
        layer.append(ghost);
      },
      frame(t) {
        const k = lift / (lift + time);           // first rise, then travel
        const rise = k ? Math.min(1, t / k) : 1;
        const travel = k ? Math.max(0, (t - k) / (1 - k)) : t;
        const up = { ...origin, y: origin.y - (lift ? origin.h * 0.28 * ease(rise) : 0) };
        const r = mix(up, to(), ease(travel));
        const arc = reducedMotion ? 0 : Math.sin(Math.PI * travel) * Math.min(60, r.h * 0.5);
        const turning = face !== faceAfter;
        const flip = turning ? Math.abs(Math.cos(Math.PI * travel)) : 1;
        if (turning && travel > 0.5) ghost.src = cardURL(faceAfter);
        ghost.style.width = `${r.w}px`;
        ghost.style.height = `${r.h}px`;
        ghost.style.transform = `translate(${r.x}px, ${r.y - arc}px) scaleX(${Math.max(0.04, flip)}) rotate(${reducedMotion ? 0 : Math.sin(Math.PI * travel) * 5}deg)`;
      },
      end() {
        ghost?.remove();
        ghost = null;
        land();
        draw();
      },
    };
  }

  const pause = (time, text) => ({ time, start() { if (text) say(text); }, frame() {}, end() {} });

  function plan(events) {
    const list = [];
    let drawing = events.filter((e) => e.type === 'draw').reduce((n, e) => n + e.count, 0);
    for (const e of events) {
      const me = e.who === 'player';
      if (e.type === 'play') {
        let source = null, seat = 0;
        list.push(flight({
          time: TIME.fly, lift: me ? 0 : TIME.lift, face: me ? e.card : null, faceAfter: e.card,
          start() {
            if (me) {
              source = places.hand(e.card.id);              // where it really is, before it leaves
              fresh.clear();
              shown.hand = shown.hand.filter((c) => c.id !== e.card.id);
            } else {
              seat = Math.floor(shown.brain / 2);           // a card from his fan
              source = places.brain(seat, shown.brain);
              shown.brain--;
            }
            say(`${me ? 'تلعب' : 'العقل يلعب'} ${cardName(e.card)}`);
          },
          from: () => source, to: places.discard,
          land() { shown.under = shown.top; shown.top = e.card; shown.color = e.color; },
        }), pause(TIME.gap));
      } else if (e.type === 'draw') {
        e.cards.forEach((card, i) => {
          list.push(flight({
            time: TIME.draw, face: null, faceAfter: me ? card : null,
            start() {
              drawing--;
              shown.deck = shown.game.deck.length + drawing;
              if (me) {
                if (i === 0) fresh.clear();
                fresh.add(card.id);
                shown.hand.push(card);
                shown.incoming = card.id;                   // a space opens for it
              }
              if (e.count > 1) say(`${me ? 'تسحب' : 'العقل يسحب'} ${i + 1} من ${e.count}`);
            },
            from: places.pile,
            to: () => (me ? places.hand(card.id) : places.brain(shown.brain, shown.brain + 1)),
            land() { if (me) shown.incoming = null; else shown.brain++; },
          }), pause(TIME.gap));
        });
      } else if (e.type === 'reshuffle') list.push(pause(TIME.say, 'نخلط البطاقات الملعوبة من جديد'));
      else if (e.type === 'uno') list.push(pause(TIME.say, me ? 'قلتَ: أونو!' : 'العقل: أونو!'));
      else if (e.type === 'caught') list.push(pause(TIME.say, me ? 'نسيتَ «أونو»! بطاقتان' : 'أمسكتَه! بطاقتان'));
      else if (e.type === 'challenge') list.push(pause(TIME.say, e.legal ? 'التحدي فشل' : 'التحدي نجح'));
      else if (e.type === 'skip') list.push(pause(TIME.short, me ? 'ضاع دورك' : 'ضاع دور العقل'));
      else if (e.type === 'win') list.push(pause(TIME.short));
    }
    return list;
  }

  function end() {
    const done = finish;
    finish = step = null;
    steps = [];
    ghost?.remove();
    ghost = null;
    if (shown) shown = snapshot(shown.game);
    draw();
    done?.();
  }

  return {
    get shown() { return shown; },
    fresh,
    get busy() { return finish !== null; },
    // Copy the real state at once (a new round, or nothing to animate).
    sync(game) {
      if (!game) { shown = null; fresh.clear(); return; }
      if (shown?.game !== game) fresh.clear();
      shown = snapshot(game);
    },
    play(game, events, done) {
      if (!shown || shown.game !== game) { fresh.clear(); shown = snapshot(game); finish = done; return end(); }
      finish = done;
      steps = plan(events);
      if (!steps.length) end();
    },
    update(ms) {
      if (!finish) return;
      try {
        if (!step) {
          step = steps.shift();
          if (!step) return end();
          step.elapsed = 0;
          step.start();
        }
        step.elapsed += ms;
        const t = Math.min(1, step.elapsed / step.time);
        step.frame(t);
        if (t === 1) { step.end(); step = null; }
      } catch (error) {             // a drawing problem must never lock the game
        console.warn('UNO animation failed:', error);
        end();
      }
    },
    // Leaving: drop everything, call nobody.
    cancel() {
      finish = step = null;
      steps = [];
      ghost?.remove();
      ghost = null;
      shown = null;
      fresh.clear();
    },
  };
}
