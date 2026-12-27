import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BrainBehavior, REACTIONS, TIMING } from '../src/behavior/BrainBehavior.js';
import { LINES } from '../src/behavior/lines.js';
import { BrainMotion, GESTURES } from '../src/brainMotion.js';

const faces = Object.keys(JSON.parse(readFileSync(new URL('../assets/stickers/expressions.json', import.meta.url))).expressions);

function setup() {
  const log = { faces: [], lines: [], moves: [] };
  const b = new BrainBehavior({
    face: (f) => log.faces.push(f), say: (t) => log.lines.push(t), move: (m) => log.moves.push(m),
  });
  const run = (ms) => { for (let t = 0; t < ms; t += 50) b.update(50); };
  return { b, log, run };
}

test('every reaction uses real faces and movements, and can speak', () => {
  for (const [event, r] of Object.entries(REACTIONS)) {
    for (const [face, move] of r.steps) {
      assert.ok(faces.includes(face), `${event}: ${face}`);
      assert.ok(GESTURES[move], `${event}: ${move}`);
    }
    if (!r.quiet) assert.ok(LINES[event]?.length, `${event} has no line`);
  }
});

test('all 15 faces have a cause', () => {
  const used = new Set(['NEUTRAL', ...Object.values(REACTIONS).flatMap((r) => r.steps.map((s) => s[0]))]);
  assert.deepEqual(faces.filter((f) => !used.has(f)), []);
});

test('arrival: arrogant face and a greeting, then back to neutral', () => {
  const { b, log, run } = setup();
  b.emit('arrive');
  run(1000);
  assert.deepEqual(log.faces, ['ARROGANT']);
  assert.equal(log.lines.length, 1);
  run(6000);
  assert.equal(log.faces.at(-1), 'NEUTRAL');
});

test('waiting: two idle remarks with the real waiting time, then silence', () => {
  const { log, run } = setup();
  run(TIMING.idle - 1000);
  assert.equal(log.lines.length, 0);
  run(3000);
  assert.equal(log.lines.length, 1);
  assert.equal(log.lines[0], LINES.player_idle[0]);
  run(200000);
  assert.equal(log.lines.length, 2);
  assert.equal(log.faces.at(-1), 'BORED');
});

test('player activity ends boredom', () => {
  const { b, log, run } = setup();
  run(40000);
  assert.equal(log.faces.at(-1), 'BORED');
  b.activity();
  assert.equal(log.faces.at(-1), 'NEUTRAL');
});

test('repeated taps escalate and the count is in the remark', () => {
  const { b, log, run } = setup();
  for (let i = 0; i < 6; i++) { b.emit('tap'); run(700); }
  assert.ok(log.faces.includes('SURPRISED'));
  assert.ok(log.faces.includes('ANNOYED'));
  assert.equal(log.faces.at(-1), 'ANGRY');
  assert.ok(log.lines.some((l) => l.includes('6')));
});

test('a short absence is ignored, a long one is noticed', () => {
  const { b, log, run } = setup();
  b.playerAway(2000);
  run(1000);
  assert.equal(log.lines.length, 0);
  b.playerAway(9000);
  run(1000);
  assert.equal(log.lines[0], LINES.player_return[0]);
});

test('a newer stronger event cancels the older one, a weaker one is ignored', () => {
  const { b, log, run } = setup();
  b.emit('missed_chance');
  run(600);
  b.emit('player_win');
  run(1000);
  assert.equal(log.faces.at(-1), 'SHOCKED');
  assert.equal(b.emit('player_idle'), false);
  run(8000);
  assert.ok(!log.faces.includes('ARROGANT'), 'cancelled step must not play');
});

test('winning streaks change the reaction', () => {
  const { b, log, run } = setup();
  b.emit('player_win'); run(8000);
  b.emit('player_win'); run(8000);
  assert.ok(log.faces.includes('HOPEFUL') && log.faces.includes('SURRENDER'));
});

test('lines do not repeat until all were used', () => {
  const { b, log, run } = setup();
  for (let i = 0; i < 2; i++) { b.emit('player_mistake'); run(8000); }
  assert.notEqual(log.lines[0], log.lines[1]);
});

test('the face never changes more than twice a second', () => {
  const { b, run } = setup();
  const times = [];
  let now = 0;
  b.hooks.face = () => times.push(now);
  for (let i = 0; i < 100; i++) { b.emit('tap'); now += 100; run(100); }
  times.slice(1).forEach((t, i) => assert.ok(t - times[i] >= TIMING.minGap - 100, `${t - times[i]}`));
});

test('every movement returns to rest and stays small', () => {
  for (const [name, g] of Object.entries(GESTURES)) {
    for (let t = 0; t <= 1; t += 0.01) {
      const p = g.pose(t);
      assert.ok(Math.abs(p.ry ?? 0) <= 0.25, `${name} turns too far`);
      assert.ok(Math.abs(p.z ?? 0) <= 0.1 && Math.abs(p.y ?? 0) <= 0.1, `${name} moves too far`);
    }
    for (const [k, v] of Object.entries(g.pose(0.99999))) assert.ok(Math.abs(v - (k === 'sy' ? 1 : 0)) < 0.01, `${name}.${k}`);
    const m = new BrainMotion();
    m.play(name);
    m.update(g.ms + 1);
    assert.equal(m.gesture, null);
  }
});

test('leaving during an angry reaction still gets a welcome back', () => {
  const { b, log, run } = setup();
  for (let i = 0; i < 6; i++) { b.emit('tap'); run(200); }
  run(600);
  log.faces.length = 0;
  b.playerAway(9000);          // nothing was updated while the app was hidden
  run(1500);
  assert.equal(log.faces[0], 'SURPRISED');
});

const HOME = ['arrive', 'games_open', 'game_unavailable', 'player_idle', 'player_idle_long',
  'player_return', 'tap', 'tap_repeated', 'tap_spam'];
const MATCH = ['match_start', 'turn_idle', 'player_block', 'player_good_move', 'player_mistake', 'missed_chance',
  'brain_block', 'brain_threat', 'brain_fork', 'brain_win', 'brain_win_streak', 'player_win', 'player_win_streak', 'draw'];

test('variety at home; short remarks and silent moments in a match', () => {
  for (const e of HOME) assert.ok(LINES[e].length >= 6 && new Set(LINES[e]).size === LINES[e].length, e);
  for (const e of MATCH) {
    assert.ok(LINES[e].includes(null), `${e} is sometimes silent`);
    for (const line of LINES[e].filter(Boolean)) assert.ok(line.length <= 32, `${e}: ${line}`);
  }
});

test('in a match: silent turns clear the old remark, taps and waiting get no speech', () => {
  const said = [];
  let hushed = 0;
  const b = new BrainBehavior({ face() {}, move() {}, say: (t) => said.push(t), hush: () => hushed++ });
  const run = (ms) => { for (let t = 0; t < ms; t += 50) b.update(50); };
  b.context = 'turn';
  b.emit('tap'); run(5000);
  assert.deepEqual(said, []);
  assert.equal(hushed, 1);
  run(60000);
  assert.deepEqual(said, []);
  b.context = 'match';
  b.activity(); said.length = 0; run(60000);
  assert.deepEqual(said, []);
});

test('a new visit continues with lines not yet said', () => {
  const said = [];
  let saved = {};
  const visit = () => {
    const b = new BrainBehavior({ face() {}, move() {}, say: (t) => said.push(t), remember: (u) => { saved = JSON.parse(JSON.stringify(u)); } }, saved);
    b.emit('arrive');
    for (let t = 0; t < 1000; t += 50) b.update(50);
  };
  for (let i = 0; i < LINES.arrive.length + 1; i++) visit();
  assert.deepEqual(said.slice(0, -1), LINES.arrive);
  assert.equal(said.at(-1), LINES.arrive[0]);
});

test('every number or game name in a remark is filled in', () => {
  for (const [event, bank] of Object.entries(LINES)) {
    const said = [];
    const b = new BrainBehavior({ face() {}, move() {}, say: (t) => said.push(t) });
    for (let i = 0; i < bank.length; i++) {
      // Speak directly as this event, with the facts it is given in the game.
      b.used[event] = i;
      if (event.startsWith('tap')) { b.hooks.say(bank[i].replace('{count}', '6')); continue; }
      b.current = b.pending = null;
      b.emit(event, { seconds: 22, game: 'لودو' });
      for (let t = 0; t < 1000; t += 50) b.update(50);
    }
    for (const line of said) assert.doesNotMatch(line, /[{}]|undefined|:\s*[.!؟]/, `${event}: ${line}`);
  }
});

test('the two challenge lines are tied to their moments', () => {
  const where = (text) => Object.keys(LINES).filter((e) => LINES[e].includes(text));
  assert.deepEqual(where('لن تلعب؟ ليس لديك خيار!'), ['brain_threat']);
  assert.deepEqual(where('ألم أقل لك؟ ليس لديك خيار!'), ['brain_win', 'brain_win_streak']);
  assert.deepEqual(where('ليس لديك خيار!'), []);
});
