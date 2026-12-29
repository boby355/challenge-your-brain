import { test } from 'node:test';
import assert from 'node:assert/strict';
import { UnoGame, DECK, COLORS, audit } from '../src/games/uno/rules.js';
import { UnoMatch, UNO_WINDOW, STUCK, describe } from '../src/games/uno/match.js';
import { Opponent } from '../src/games/uno/opponent.js';

console.warn = () => {};     // the engine reports each voided round; expected here

// Independent of audit(): every identity exactly once, unaltered.
const accounted = (g) => {
  const all = [...g.hands.player, ...g.hands.brain, ...g.deck, ...g.discard];
  assert.equal(all.length, 108);
  assert.deepEqual(all.map((c) => c.id).sort((a, b) => a - b), DECK.map((c) => c.id));
  for (const c of all) assert.equal(c, DECK[c.id], 'the very same card object');
};
const cardsOf = (g) => JSON.stringify([g.hands, g.deck, g.discard, g.turn, g.color]);

test('the deck is frozen and every card has its own identity', () => {
  assert.ok(Object.isFrozen(DECK));
  assert.equal(new Set(DECK.map((c) => c.id)).size, 108);
  assert.throws(() => { DECK[0].value = 'wild4'; });
});

test('audit finds duplicated, missing, invented and altered cards', () => {
  const broken = [
    [(g) => g.hands.brain.push(g.hands.player[0]), 'duplicated card'],
    [(g) => g.deck.pop(), 'missing card'],
    [(g) => g.hands.brain.push({ id: 200, color: 'r', value: '1' }), 'unknown card'],
    [(g) => { g.hands.brain[0] = { id: g.hands.brain[0].id, color: null, value: 'wild4' }; }, 'altered card'],
    [(g) => { g.color = 'x'; }, 'invalid colour'],
  ];
  for (const [damage, reason] of broken) {
    const g = new UnoGame({ seed: 4 });
    assert.equal(audit(g), null);
    damage(g);
    assert.equal(audit(g), reason);
  }
});

test('a damaged state is refused: the action does nothing and the round is voided', () => {
  const g = new UnoGame({ seed: 4 });
  g.hands.player.push(g.hands.brain[0]);
  const before = cardsOf(g);
  assert.equal(g.draw('player'), false);
  assert.equal(g.fault, 'duplicated card');
  assert.equal(g.phase, 'void');
  assert.equal(cardsOf(g), before);
  for (const action of [() => g.draw('player'), () => g.play('player', g.hands.player[0].id), () => g.pass('player')]) {
    assert.equal(action(), false);
  }
});

test('an action that would corrupt the cards is undone', () => {
  const g = new UnoGame({ seed: 4 });
  g.deck.pop = function pop() { return this[this.length - 1]; };   // a draw that copies instead of moving
  const before = cardsOf(g);
  assert.equal(g.draw('player'), false);
  assert.equal(g.fault, 'duplicated card');
  assert.equal(cardsOf(g), before);
  accounted(g);
});

test('a voided round is not scored, and the next round is clean', () => {
  const events = [];
  const m = new UnoMatch({ emit: (e) => events.push(e), changed() {} }, { seed: () => 4 });
  m.newRound();
  m.game.hands.brain.push(m.game.hands.player[0]);
  assert.equal(m.draw(), false);
  assert.ok(m.over);
  assert.match(m.log, /أُلغيت/);
  assert.deepEqual(m.score, { player: 0, brain: 0 });
  m.newRound();
  assert.equal(m.game.fault, null);
  accounted(m.game);
});

test('Brain cannot play a card he does not hold, whatever he asks for', () => {
  const m = new UnoMatch({ emit() {}, changed() {} }, { seed: () => 4 });
  for (const request of [(v) => ({ id: 9999 }), (v) => ({ id: m.game.hands.player[0].id }),
    (v) => ({ id: m.game.deck[0].id }), (v) => ({ id: v.hand[0].id, color: 'purple', })]) {
    m.newRound();
    m.newRound();                       // the second round is his to start
    m.opponent = Object.assign(new Opponent(), { choose: request });
    const mine = m.game.hands.player.map((c) => c.id);
    const top = m.game.top.id;
    m.wait = 0; m.update(1);
    accounted(m.game);
    assert.deepEqual(m.game.hands.player.map((c) => c.id), mine);
    if (m.game.top.id !== top) assert.ok(!m.game.hands.brain.some((c) => c.id === m.game.top.id));
    assert.equal(m.game.fault, null);
  }
});

test('what Brain is given, and what the dialogue is given, cannot change the game', () => {
  const g = new UnoGame({ seed: 4, starter: 'brain' });
  const view = g.viewFor('brain');
  const before = cardsOf(g);
  view.hand.push({ id: 0 }); view.hand[0].value = 'wild4'; view.top.color = 'x'; view.discard.length = 0; view.playable.push(1);
  assert.equal(cardsOf(g), before);
  const sent = [];
  const m = new UnoMatch({ emit: (...args) => sent.push(args), changed() {} }, { seed: () => 4 });
  m.newRound();
  m.draw();
  for (const args of sent) { assert.equal(args.length, 1); assert.equal(typeof args[0], 'string'); }
});

test('thousands of rounds: identities accounted for after every action, reshuffles included', () => {
  let reshuffles = 0, succeeded = 0, failed = 0, penalties2 = 0, penalties4 = 0;
  for (let seed = 1; seed <= 2000; seed++) {
    const g = new UnoGame({ seed, starter: seed % 2 ? 'player' : 'brain' });
    let n = seed;
    const chance = (of) => (n = (n * 48271) % 2147483647) % of;
    // A patient pair on long rounds, so the draw pile runs out too.
    const patient = seed % 10 === 0;
    for (let step = 0; step < 600 && g.phase !== 'over'; step++) {
      const t = g.turn;
      if (g.phase === 'uno') assert.ok([() => g.declare(g.uno.by), () => g.catchUno(g.uno.by === 'brain' ? 'player' : 'brain'), () => g.missUno()][chance(3)]());
      else if (g.phase === 'challenge') assert.ok(chance(2) ? g.challenge(t) : g.accept(t));
      else {
        const cards = g.playable(t);
        if (patient && step < 150 && g.phase === 'play') assert.ok(g.draw(t));
        else if (cards.length && chance(8)) assert.ok(g.play(t, cards[chance(cards.length)].id, COLORS[chance(4)]));
        else assert.ok(g.phase === 'drawn' ? g.pass(t) : g.draw(t));
      }
      for (const e of g.events) {
        if (e.type === 'reshuffle') reshuffles++;
        if (e.type === 'challenge') e.legal ? failed++ : succeeded++;
        if (e.type === 'draw' && !e.chosen) { if (e.count === 2) penalties2++; if (e.count === 4) penalties4++; }
      }
      assert.equal(g.fault, null, `seed ${seed}: ${g.fault}`);
      accounted(g);
    }
  }
  for (const n of [reshuffles, succeeded, failed, penalties2, penalties4]) assert.ok(n > 20, `${n}`);
});

test('many rounds in a row, leaving and restarting', () => {
  const m = new UnoMatch({ emit() {}, changed() {} });
  for (let round = 0; round < 60; round++) {
    m.newRound();
    for (let i = 0; i < (round % 3 ? 500 : 4) && !m.over; i++) {
      const g = m.game;
      if (g.phase === 'uno' && g.uno.by === 'player') m.sayUno();
      else if (g.turn === 'player' && g.phase === 'challenge') m.accept();
      else if (g.turn === 'player' && g.phase !== 'uno') {
        const [card] = g.playable('player');
        if (card) m.play(card.id, 'r'); else if (g.phase === 'drawn') m.pass(); else m.draw();
      } else m.update(UNO_WINDOW + 1);
      assert.equal(g.fault, null);
      accounted(g);
    }
    if (!m.over) m.stop();
  }
});

test('while cards are moving nothing can be tapped and no timer runs', () => {
  let finish = null;
  const sent = [];
  const m = new UnoMatch({ emit: (e) => sent.push(e), changed() {}, present: (events, done) => { finish = done; } }, { seed: () => 4 });
  m.newRound();
  assert.ok(m.busy);
  assert.equal(m.draw(), false, 'tapped during the movement');
  finish();
  assert.ok(m.draw());
  const hand = m.game.hands.player.length, wait = m.wait;
  for (let i = 0; i < 20; i++) m.draw();
  m.update(5000);
  assert.deepEqual([m.game.hands.player.length, m.wait], [hand, wait]);
  assert.ok(!sent.includes('uno_player_draws'), 'he reacts only after the card arrives');
  finish();
  assert.equal(sent.at(-1), 'uno_player_draws');
});

test('an animation interrupted by leaving or a new round calls nothing back', () => {
  let finish = null;
  const sent = [];
  const m = new UnoMatch({ emit: (e) => sent.push(e), changed() {}, present: (events, done) => { finish = done; } }, { seed: () => 4 });
  m.newRound(); finish(); m.draw();
  const old = finish;
  m.stop();
  old();
  assert.equal(m.game, null);
  m.newRound();
  old();
  assert.ok(m.busy, 'an old callback does not unlock the new round');
  assert.ok(!sent.includes('uno_player_draws'));
});

test('an animation that never finishes cannot lock the game', () => {
  const m = new UnoMatch({ emit() {}, changed() {}, present() {} }, { seed: () => 4 });
  m.newRound();
  m.update(STUCK + 1);
  assert.equal(m.busy, false);
});

test('the message always describes the newest action', () => {
  const m = new UnoMatch({ emit() {}, changed() {} }, { seed: () => 4 });
  m.newRound();
  m.log = 'قديمة';
  const [card] = m.game.playable('player');
  if (card) m.play(card.id, 'r'); else m.draw();
  assert.notEqual(m.log, 'قديمة');
  assert.ok(m.log.length);
  assert.equal(describe([]), '');
});

test('the draw pile starts unbiased: skipped special cards do not stay on top', () => {
  const rounds = 20000, depths = [0, 1, 2, 5, 40], special = depths.map(() => 0);
  for (let seed = 1; seed <= rounds; seed++) {
    const g = new UnoGame({ seed });
    assert.match(g.top.value, /^\d$/);
    depths.forEach((d, i) => { if (!/^\d$/.test(g.deck.at(-1 - d).value)) special[i]++; });
  }
  // 108 - 14 dealt - 1 turned up: each place in the pile is special 29.9% of the time.
  special.forEach((n, i) => assert.ok(Math.abs(n / rounds - 0.299) < 0.012, `card ${depths[i] + 1}: ${n / rounds}`));
});
