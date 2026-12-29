// Read-only analysis of UNO dealing and drawing. Plays rounds through the real
// UnoMatch / UnoGame code and prints the figures used in the report.
//   node docs/reports/uno-analysis.mjs [rounds]
import { UnoMatch, UNO_WINDOW } from '../../src/games/uno/match.js';
import { Opponent, bestColor } from '../../src/games/uno/opponent.js';
import { UnoGame, DECK, random, shuffle, audit } from '../../src/games/uno/rules.js';

const N = Number(process.argv[2] ?? 20000);
const pct = (a, b) => `${((100 * a) / b).toFixed(1)}%`;
const avg = (list) => (list.reduce((s, x) => s + x, 0) / list.length).toFixed(2);
const q = (list, p) => [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(p * list.length))];
const max = (list) => list.reduce((m, x) => Math.max(m, x), 0);

// ---- 1. shuffle and deal ----
{
  const n = 200000, rng = random(12345);
  const inHand = new Array(108).fill(0);
  for (let k = 0; k < n; k++) {
    const g = new UnoGame({ seed: Math.floor(rng() * 2 ** 32) });
    for (const c of g.hands.player) inHand[c.id]++;
  }
  const want = (n * 7) / 108;
  const chi = inHand.reduce((s, x) => s + (x - want) ** 2 / want, 0);
  console.log(`DEAL n=${n}: chance per card min ${pct(Math.min(...inHand), n)} max ${pct(Math.max(...inHand), n)} (ideal ${pct(7, 108)}), chi-square ${chi.toFixed(1)} (df 107; 5% limit 132.1)`);

  let none = 0, one = 0, noWild = 0, noNumber = 0, oneColour = 0, sixOfColour = 0, twoFour = 0, firstDraw = 0, secondDraw = 0;
  const wilds = [];
  for (let k = 0; k < n; k++) {
    const g = new UnoGame({ seed: Math.floor(rng() * 2 ** 32) });
    const hand = g.hands.player, can = g.playable('player').length;
    if (can === 0) none++;
    if (can <= 1) one++;
    const w = hand.filter((c) => !c.color).length;
    wilds.push(w);
    if (!w) noWild++;
    if (!hand.some((c) => /^\d$/.test(c.value))) noNumber++;
    const by = ['r', 'y', 'g', 'b'].map((x) => hand.filter((c) => c.color === x).length);
    if (by.filter(Boolean).length <= 1) oneColour++;
    if (Math.max(...by) >= 6) sixOfColour++;
    if (hand.filter((c) => c.value === 'wild4').length >= 2) twoFour++;
    if (!/^\d$/.test(g.deck.at(-1).value)) firstDraw++;
    if (!/^\d$/.test(g.deck.at(-2).value)) secondDraw++;
  }
  console.log(`START HAND: no playable ${pct(none, n)}, at most one ${pct(one, n)}, no wild ${pct(noWild, n)}, no number card ${pct(noNumber, n)}, max wilds seen ${max(wilds)}, 6+ of one colour ${pct(sixOfColour, n)}, one colour only ${pct(oneColour, n)}, two+ Wild Draw Four ${pct(twoFour, n)}`);
  console.log(`TOP OF DRAW PILE is action/wild: 1st card ${pct(firstDraw, n)}, 2nd card ${pct(secondDraw, n)} (expected for a fair pile with one number turned up ${pct(32, 107)})`);
}

// ---- 2. complete rounds ----
const careful = () => {
  const brain = new Opponent();
  return {
    choose: (v) => brain.choose(v), challenge: () => false, say: () => true, catches: () => true,
  };
};
const PLAYERS = {
  'A careful (Brain-like play, never challenges)': () => careful(),
  'B casual (random legal card, challenges 50%, forgets UNO 25%)': (rng) => ({
    choose(v) {
      const cards = v.hand.filter((c) => v.playable.includes(c.id));
      if (!cards.length) return null;
      const c = cards[Math.floor(rng() * cards.length)];
      return { id: c.id, color: c.color ? null : bestColor(v.hand.filter((x) => x.id !== c.id)) };
    },
    challenge: () => rng() < 0.5, say: () => rng() < 0.75, catches: () => rng() < 0.5,
  }),
  'C careful but always challenges': () => ({ ...careful(), challenge: () => true }),
  'D careful but draws by choice on 20% of turns': (rng) => {
    const base = careful();
    return { ...base, choose: (v) => (v.phase === 'play' && rng() < 0.2 ? null : base.choose(v)) };
  },
};
const randomBrain = (rng) => ({
  calls: 0, challenges: (v) => v.opponentCount >= 5, remembersUno() { return ++this.calls % 3 !== 0; },
  choose(v) {
    let cards = v.hand.filter((c) => v.playable.includes(c.id));
    if (v.hand.some((c) => c.color === v.color)) cards = cards.filter((c) => c.value !== 'wild4');
    if (!cards.length) return null;
    const c = cards[Math.floor(rng() * cards.length)];
    return { id: c.id, color: c.color ? null : bestColor(v.hand.filter((x) => x.id !== c.id)) };
  },
});

const TYPES = ['forced', 'voluntary', 'plus2', 'plus4', 'challengeWrong', 'bluffCaught', 'uno'];

function simulate(label, makePlayer, { brain = null, rounds = N } = {}) {
  const sides = () => Object.fromEntries(TYPES.map((t) => [t, []]).concat([['total', []], ['maxHand', []], ['streak', []], ['penalised', []]]));
  const out = { player: sides(), brain: sides() };
  const turns = [], worst = [], events = { player: [], brain: [] };
  const startWins = { player: [0, 0], brain: [0, 0] };
  let roundSeed = 0;
  let wins = 0, reshuffled = 0, faults = 0, stuck = 0, empty = 0;
  const rng = random(777);
  const seeds = random(2024);
  const nextSeed = () => (roundSeed = Math.floor(seeds() * 2 ** 32));
  const match = new UnoMatch({ emit() {}, changed() {} }, { seed: nextSeed, jitter: () => 0.5 });
  if (brain) match.opponent = brain(rng);
  const player = makePlayer(rng);
  for (let r = 0; r < rounds; r++) {
    match.newRound();
    const g = match.game;
    const starter = g.turn, count = { player: 0, brain: 0 };
    const now = { player: Object.fromEntries(TYPES.map((t) => [t, 0])), brain: Object.fromEntries(TYPES.map((t) => [t, 0])) };
    const hand = { player: 7, brain: 7 }, run = { player: 0, brain: 0 }, longest = { player: 0, brain: 0 };
    let last = null, steps = 0, seen = null, shuffledHere = false;
    // Read every event the engine produced, once.
    const read = () => {
      if (g.events === seen) return;
      seen = g.events;
      let challenge = null, caught = null;
      for (const e of g.events) {
        if (e.type === 'play') { last = e.card.value; run[e.who] = 0; }
        if (e.type === 'challenge') challenge = e;
        if (e.type === 'caught') caught = e.who;
        if (e.type === 'reshuffle') shuffledHere = true;
        if (e.type !== 'draw') continue;
        if (e.count === 0) empty++;
        let type;
        if (e.chosen) { type = 'voluntary'; run[e.who]++; longest[e.who] = Math.max(longest[e.who], run[e.who]); }
        else if (challenge) type = challenge.legal ? 'challengeWrong' : 'bluffCaught';
        else if (caught === e.who && e.count <= 2) { type = 'uno'; caught = null; }
        else type = last === 'draw2' ? 'plus2' : 'plus4';
        now[e.who][type] += e.count;
        if (type !== 'voluntary' && type !== 'forced') count[e.who]++;
      }
    };
    while (!match.over && steps++ < 3000) {
      if (g.phase === 'uno') {
        if (g.uno.by === 'player') { if (player.say()) match.sayUno(); else match.update(UNO_WINDOW + 1); }
        else if (player.catches()) match.catchUno(); else match.update(UNO_WINDOW + 1);
      } else if (g.turn === 'brain') {
        const free = g.phase === 'play', could = g.playable('brain').length > 0, before = now.brain.voluntary;
        match.update(60000); read();
        if (free && !could) { now.brain.forced += now.brain.voluntary - before; now.brain.voluntary = before; }
      }
      else if (g.phase === 'challenge') { if (player.challenge()) match.challenge(); else match.accept(); }
      else {
        const could = g.playable('player').length > 0;
        const choice = player.choose(g.viewFor('player'));
        if (choice) match.play(choice.id, choice.color);
        else if (g.phase === 'drawn') match.pass();
        else {
          // a draw with no playable card is one the rules forced
          const before = now.player.voluntary;
          match.draw(); read();
          if (!could) { now.player.forced += now.player.voluntary - before; now.player.voluntary = before; }
          continue;
        }
      }
      read();
      for (const who of ['player', 'brain']) hand[who] = Math.max(hand[who], g.hands[who].length);
    }
    if (g.fault || audit(g)) faults++;
    if (!match.over) { stuck++; match.stop(); continue; }
    if (g.winner === 'player') wins++;
    startWins[starter][0] += g.winner === starter ? 1 : 0;
    startWins[starter][1]++;
    for (const who of ['player', 'brain']) events[who].push(count[who]);
    worst.push({ seed: roundSeed, starter, winner: g.winner, player: TYPES.reduce((t, k) => t + now.player[k], 0), brain: TYPES.reduce((t, k) => t + now.brain[k], 0), actions: steps });
    if (shuffledHere) reshuffled++;
    turns.push(steps);
    for (const who of ['player', 'brain']) {
      for (const t of TYPES) out[who][t].push(now[who][t]);
      out[who].total.push(TYPES.reduce((s, t) => s + now[who][t], 0));
      out[who].penalised.push(['plus2', 'plus4', 'challengeWrong', 'bluffCaught', 'uno'].some((t) => now[who][t]) ? 1 : 0);
      out[who].maxHand.push(Math.max(hand[who], g.hands[who].length));
      out[who].streak.push(longest[who]);
    }
  }
  const done = turns.length;
  console.log(`\nSCENARIO ${label}: ${done} rounds, player wins ${pct(wins, done)}, reshuffle in ${pct(reshuffled, done)}, empty draws ${empty}, unfinished ${stuck}, faults ${faults}, starter wins ${pct(startWins.player[0] + startWins.brain[0], done)}, actions per round avg ${avg(turns)} p99 ${q(turns, 0.99)} max ${max(turns)}`);
  for (const who of ['player', 'brain']) {
    const s = out[who];
    console.log(`  ${who.padEnd(6)} drawn/round ${avg(s.total)} (median ${q(s.total, 0.5)}, p95 ${q(s.total, 0.95)}, p99 ${q(s.total, 0.99)}, max ${max(s.total)}) | ${TYPES.map((t) => `${t} ${avg(s[t])}`).join(', ')}`);
    console.log(`         rounds with a penalty ${pct(s.penalised.reduce((a, b) => a + b, 0), done)}, penalties/round ${avg(events[who])} | largest hand avg ${avg(s.maxHand)} p95 ${q(s.maxHand, 0.95)} p99 ${q(s.maxHand, 0.99)} max ${max(s.maxHand)} | 15+ cards in ${pct(s.maxHand.filter((x) => x >= 15).length, done)} | longest run of own draws without playing p95 ${q(s.streak, 0.95)} max ${max(s.streak)}`);
  }
  for (const w of worst.sort((a, b) => b.player - a.player).slice(0, 3)) console.log(`  extreme: seed ${w.seed}, ${w.starter} started, player drew ${w.player}, Brain drew ${w.brain}, ${w.actions} actions, ${w.winner} won`);
}
for (const [label, make] of Object.entries(PLAYERS)) simulate(label, make);
simulate('E careful player against a Brain that picks legal cards at random', PLAYERS['A careful (Brain-like play, never challenges)'], { brain: randomBrain });
