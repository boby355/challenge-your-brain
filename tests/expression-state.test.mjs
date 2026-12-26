import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { ExpressionState, FaceAnimator } from '../src/ExpressionState.js';

const config = JSON.parse(readFileSync(new URL('../assets/stickers/expressions.json', import.meta.url)));

function setup() {
  let pending = null;
  const timers = { setTimeout: (fn) => (pending = fn, 1), clearTimeout: () => { pending = null; } };
  const state = new ExpressionState(config, () => {}, timers);
  return { state, expire: () => { const fn = pending; pending = null; fn?.(); } };
}

test('every state has its image', () => {
  for (const e of Object.values(config.expressions)) {
    assert.ok(existsSync(new URL(`../assets/stickers/faces/${e.file}`, import.meta.url)), e.file);
  }
});

test('reaction is temporary, then the mood returns', () => {
  const { state, expire } = setup();
  state.setMood('THINKING');
  state.react('SHOCKED');
  assert.equal(state.current, 'SHOCKED');
  expire();
  assert.equal(state.current, 'THINKING');
});

test('a weaker reaction cannot interrupt a stronger one', () => {
  const { state } = setup();
  state.react('SHOCKED');
  assert.equal(state.react('HAPPY'), false);
  assert.equal(state.current, 'SHOCKED');
});

test('unknown states are ignored', () => {
  const { state } = setup();
  assert.equal(state.setMood('SLEEPY'), false);
  assert.equal(state.current, 'NEUTRAL');
});

test('every face has its talk and blink frames', () => {
  for (const e of Object.values(config.expressions)) {
    for (const f of e.blink === false ? ['talk'] : ['blink', 'talk', 'blink_talk']) {
      assert.ok(existsSync(new URL(`../assets/stickers/${f}/${e.file}`, import.meta.url)), `${f}/${e.file}`);
    }
  }
});

test('blinks briefly, then opens the eyes again', () => {
  const a = new FaceAnimator(() => 0);
  assert.equal(a.update(2400), null);
  assert.equal(a.update(120), 'blink');
  assert.equal(a.update(200), null);
});

test('the mouth moves only while talking', () => {
  const a = new FaceAnimator(() => 1);
  a.talk(500);
  assert.equal(a.update(10), 'talk');
  assert.equal(a.update(140), null);
  assert.equal(a.update(500), null);
  assert.equal(a.talking, false);
});
