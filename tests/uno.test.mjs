import { test } from 'node:test';
import assert from 'node:assert/strict';
import { UnoGame, COLORS, HAND, fits, makeDeck, other } from '../src/games/uno/rules.js';
import { Opponent } from '../src/games/uno/opponent.js';
import { UnoMatch, UNO_WINDOW } from '../src/games/uno/match.js';

// A game with the cards we want, the rest left in the draw pile.
function setup({ player, brain, top = 'r5', turn = 'player' }) {
  const g = new UnoGame();
  const all = [...g.deck, ...g.discard, ...g.hands.player, ...g.hands.brain];
  const take = (code) => {
    const color = 'rygb'.includes(code[0]) && !code.startsWith('wild') ? code[0] : null;
    const value = color ? code.slice(1) : code;
    const i = all.findIndex((c) => c.color === color && c.value === value);
    assert.ok(i >= 0, code);
    return all.splice(i, 1)[0];
  };
  g.discard = [take(top)];
  g.hands = { player: player.map(take), brain: brain.map(take) };
  g.deck = all;
  g.color = g.top.color;
  g.turn = turn;
  return g;
}
const id = (g, who, code) => g.hands[who].find((c) => `${c.color ?? ''}${c.value}` === code).id;
const total = (g) => {
  const ids = [...g.deck, ...g.discard, ...g.hands.player, ...g.hands.brain].map((c) => c.id);
  assert.equal(ids.length, 108);
  assert.equal(new Set(ids).size, 108);
};

test('the deck is the classic 108 cards', () => {
  const deck = makeDeck();
  assert.equal(deck.length, 108);
  for (const color of COLORS) assert.equal(deck.filter((c) => c.color === color).length, 25);
  for (const value of ['wild', 'wild4']) assert.equal(deck.filter((c) => c.value === value).length, 4);
});

test('deal: seven each, a number on the pile, repeatable by seed', () => {
  for (let seed = 0; seed < 500; seed++) {
    const g = new UnoGame({ seed });
    assert.equal(g.hands.player.length, HAND);
    assert.equal(g.hands.brain.length, HAND);
    assert.match(g.top.value, /^[0-9]$/);
    total(g);
  }
  assert.deepEqual(new UnoGame({ seed: 9 }).hands, new UnoGame({ seed: 9 }).hands);
});

test('only matching cards, only on your turn', () => {
  const g = setup({ player: ['r1', 'g5', 'g1', 'wild'], brain: ['r2', 'r3'] });
  assert.equal(g.play('brain', id(g, 'brain', 'r2')), false);
  assert.equal(g.play('player', id(g, 'player', 'g1')), false);
  assert.equal(g.play('player', id(g, 'player', 'wild')), false, 'a wild needs a colour');
  assert.equal(g.hands.player.length, 4);
  assert.ok(g.play('player', id(g, 'player', 'g5')));
  assert.equal(g.color, 'g');
  assert.equal(g.turn, 'brain');
});

test('Skip, Reverse and Draw Two give the same side another turn; no stacking', () => {
  for (const value of ['skip', 'rev', 'draw2']) {
    const g = setup({ player: [`r${value}`, 'g1', 'g2'], brain: ['ydraw2', 'r3'] });
    assert.ok(g.play('player', id(g, 'player', `r${value}`)));
    assert.equal(g.turn, 'player', value);
    assert.equal(g.hands.brain.length, value === 'draw2' ? 4 : 2);
    total(g);
  }
});

test('choosing to draw: afterwards only that card may be played', () => {
  const g = setup({ player: ['r1', 'r2', 'r3'], brain: ['g1', 'g2'] });
  g.deck.push(g.deck.splice(g.deck.findIndex((c) => c.color === 'r' && c.value === '7'), 1)[0]);
  assert.ok(g.draw('player'), 'allowed although r1 fits');
  assert.equal(g.phase, 'drawn');
  assert.equal(g.play('player', id(g, 'player', 'r1')), false);
  assert.equal(g.draw('player'), false, 'one card only');
  assert.ok(g.play('player', g.drawnId));
});

test('a drawn card that does not fit ends the turn; one that does may be kept', () => {
  const g = setup({ player: ['g1', 'g2'], brain: ['g3', 'g4'] });
  g.deck.push(g.deck.splice(g.deck.findIndex((c) => c.color === 'b' && c.value === '7'), 1)[0]);
  g.draw('player');
  assert.equal(g.turn, 'brain');
  const h = setup({ player: ['g1', 'g2'], brain: ['g3', 'g4'] });
  h.deck.push(h.deck.splice(h.deck.findIndex((c) => c.color === 'r' && c.value === '7'), 1)[0]);
  h.draw('player');
  assert.ok(h.pass('player'));
  assert.equal(h.turn, 'brain');
  assert.equal(h.hands.player.length, 3);
});

test('Wild Draw Four: judged on the real hand, answered before any card is taken', () => {
  const cases = [
    { hand: ['wild4', 'g1', 'g2'], legal: true }, { hand: ['wild4', 'r1', 'g2'], legal: false },
  ];
  for (const { hand, legal } of cases) {
    for (const answer of ['challenge', 'accept']) {
      const g = setup({ player: hand, brain: ['b1', 'b2'] });
      assert.ok(g.play('player', id(g, 'player', 'wild4'), 'b'));
      assert.equal(g.phase, 'challenge');
      assert.equal(g.turn, 'brain');
      assert.equal(g.hands.brain.length, 2, 'nothing taken yet');
      assert.equal(g.draw('brain'), false);
      assert.ok(g[answer]('brain'));
      if (answer === 'accept') { assert.deepEqual([g.hands.brain.length, g.turn], [6, 'player']); }
      else if (legal) { assert.deepEqual([g.hands.brain.length, g.turn], [8, 'player']); }
      else { assert.deepEqual([g.hands.brain.length, g.hands.player.length, g.turn], [2, 6, 'brain']); }
      assert.equal(g.color, 'b');
      total(g);
    }
  }
});

test('the same rules for both sides', () => {
  const g = setup({ player: ['b1', 'b2'], brain: ['wild4', 'r1', 'g2'], turn: 'brain' });
  assert.ok(g.play('brain', id(g, 'brain', 'wild4'), 'b'), 'the engine lets him bluff too');
  assert.ok(g.challenge('player'));
  assert.equal(g.hands.brain.length, 6);
});

test('UNO: the card waits for the call; caught costs two; unnoticed costs nothing', () => {
  const start = () => {
    const g = setup({ player: ['rdraw2', 'g1'], brain: ['b1', 'b2'] });
    g.play('player', id(g, 'player', 'rdraw2'));
    assert.equal(g.phase, 'uno');
    assert.equal(g.hands.brain.length, 2, 'the next turn has not begun');
    assert.equal(g.draw('player'), false);
    assert.equal(g.catchUno('player'), false, 'you cannot catch yourself');
    return g;
  };
  let g = start();
  assert.ok(g.declare('player'));
  assert.deepEqual([g.hands.player.length, g.hands.brain.length, g.declare('player')], [1, 4, false]);
  g = start();
  assert.ok(g.catchUno('brain'));
  assert.deepEqual([g.hands.player.length, g.hands.brain.length], [3, 4]);
  g = start();
  assert.ok(g.missUno());
  assert.equal(g.hands.player.length, 1);
});

test('the last card wins at once, and a final Draw Two still lands', () => {
  const g = setup({ player: ['rdraw2'], brain: ['b1', 'b2'] });
  g.play('player', g.hands.player[0].id);
  assert.deepEqual([g.phase, g.winner, g.hands.brain.length], ['over', 'player', 4]);
  assert.equal(g.draw('brain'), false);
});

test('an empty draw pile is refilled from the discards, keeping the top card', () => {
  const g = setup({ player: ['g1', 'g2'], brain: ['b1', 'b2'] });
  g.discard = [...g.deck.splice(0), ...g.discard];
  const top = g.top.id;
  assert.ok(g.draw('player'));
  assert.equal(g.discard.at(-1).id, top);
  assert.equal(g.discard.length, 1);
  total(g);
});

test('the Brain is never given your cards, and plays the same whatever they are', () => {
  for (let seed = 0; seed < 200; seed++) {
    const g = new UnoGame({ seed, starter: 'brain' });
    const view = g.viewFor('brain');
    const seen = new Set([...view.hand, ...view.discard].map((c) => c.id));
    for (const c of g.hands.player) assert.ok(!seen.has(c.id));
    assert.ok(!JSON.stringify(view).includes('"hands"'));
    const before = new Opponent().choose(view);
    // Swap your cards for others from the draw pile.
    g.hands.player = g.deck.splice(0, HAND, ...g.hands.player);
    assert.deepEqual(new Opponent().choose(g.viewFor('brain')), before);
  }
});

// Plays a whole round through the engine with two deciders; returns the winner.
function round(seed, a, b) {
  const g = new UnoGame({ seed, starter: seed % 2 ? 'player' : 'brain' });
  const who = { player: a, brain: b };
  for (let step = 0; step < 3000; step++) {
    if (g.phase === 'over') return g.winner;
    const t = g.turn;
    if (g.phase === 'uno') assert.ok(who[g.uno.by].call(g));
    else if (g.phase === 'challenge') assert.ok(who[t].answer(g, t));
    else assert.ok(who[t].move(g, t));
    total(g);
  }
  return null;
}
const brainLike = () => {
  const o = new Opponent();
  return {
    call: (g) => (o.remembersUno() ? g.declare(g.uno.by) : g.missUno()),
    answer: (g, t) => (o.challenges(g.viewFor(t)) ? g.challenge(t) : g.accept(t)),
    move: (g, t) => {
      const c = o.choose(g.viewFor(t));
      return c ? g.play(t, c.id, c.color) : g.phase === 'drawn' ? g.pass(t) : g.draw(t);
    },
  };
};
const casual = (seed) => {
  let n = seed;
  const pick = (list) => list[(n = (n * 48271) % 2147483647) % list.length];
  return {
    call: (g) => g.declare(g.uno.by),
    answer: (g, t) => (pick([0, 1, 2, 3]) ? g.accept(t) : g.challenge(t)),
    move: (g, t) => {
      const cards = g.playable(t);
      if (!cards.length) return g.phase === 'drawn' ? g.pass(t) : g.draw(t);
      return g.play(t, pick(cards).id, pick(COLORS));
    },
  };
};

test('thousands of rounds: every move legal, no card lost, every round ends', (t) => {
  const tally = { casual: 0, strategic: 0 };
  for (let seed = 1; seed <= 3000; seed++) {
    const winner = round(seed, casual(seed), brainLike());
    assert.ok(winner, `seed ${seed} did not end`);
    tally[winner === 'brain' ? 'strategic' : 'casual']++;
  }
  t.diagnostic(`Brain wins ${(tally.strategic / 30).toFixed(1)}% against random legal play`);
  assert.ok(tally.strategic > tally.casual);
});

test('match: turns, the «أونو» window, scoring and leaving', () => {
  const events = [];
  const m = new UnoMatch({ emit: (e) => events.push(e), changed() {} }, { seed: () => 5 });
  m.newRound();
  assert.equal(m.game.turn, 'player');
  assert.equal(m.sayUno(), false);
  assert.equal(m.challenge(), false);
  m.game = setup({ player: ['r1', 'g1'], brain: ['b1', 'b2'] });
  assert.ok(m.play(id(m.game, 'player', 'r1')));
  assert.equal(m.window, UNO_WINDOW);
  m.update(UNO_WINDOW - 1);
  assert.equal(m.game.hands.player.length, 1);
  m.update(2);                                  // too late: he catches you
  assert.equal(m.game.hands.player.length, 3);
  assert.equal(events.at(-1), 'uno_caught_you');
  m.game = setup({ player: ['r1'], brain: ['b1', 'b2'] });
  assert.ok(m.play(id(m.game, 'player', 'r1')));
  assert.deepEqual([m.score.player, events.at(-1), m.over], [1, 'player_win', true]);
  assert.equal(m.draw(), false);
  m.newRound();
  assert.equal(m.game.turn, 'brain', 'the start alternates');
  m.stop();
  assert.equal(m.game, null);
  m.update(10000);
  assert.deepEqual(m.score, { player: 1, brain: 0 });
});

test('match: he forgets «أونو» every third time, and you can catch him', () => {
  const events = [];
  const m = new UnoMatch({ emit: (e) => events.push(e), changed() {} });
  m.newRound();
  for (let i = 1; i <= 3; i++) {
    m.game = setup({ player: ['g1', 'g2'], brain: ['r1', 'b2'], turn: 'brain' });
    m.wait = 0;
    m.update(1);
    assert.equal(m.game.phase, i === 3 ? 'uno' : 'play');
  }
  assert.ok(m.catchUno());
  assert.equal(m.game.hands.brain.length, 3);
  assert.equal(events.at(-1), 'uno_caught_me');
});

test('fits: colour, number or symbol, and wilds', () => {
  const top = { color: 'r', value: '5' };
  assert.ok(fits({ color: 'r', value: '9' }, top, 'r'));
  assert.ok(fits({ color: 'g', value: '5' }, top, 'r'));
  assert.ok(fits({ color: null, value: 'wild' }, top, 'r'));
  assert.ok(!fits({ color: 'g', value: '9' }, top, 'r'));
  assert.equal(other('player'), 'brain');
});
