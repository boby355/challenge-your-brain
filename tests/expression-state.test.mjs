import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { ExpressionState } from '../src/ExpressionState.js';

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
