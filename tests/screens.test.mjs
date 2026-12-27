import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Screens } from '../src/screens.js';

// A small stand-in for the browser history. back() is delivered later, as in a browser.
function setup() {
  const stack = ['home'];
  let pending = 0;
  const history = {
    pushState: (s) => stack.push(s.card),
    replaceState: (s) => { stack[stack.length - 1] = s.card; },
    back: () => pending++,
  };
  const shown = [];
  const screens = new Screens(history, (n) => shown.push(n));
  const deliver = () => { while (pending) { pending--; stack.pop(); screens.popped(); } };
  return { screens, stack, shown, deliver };
}

test('one history entry while a card is open, none at home', () => {
  const { screens, stack, deliver } = setup();
  screens.open('brain');
  screens.open('games');
  assert.deepEqual(stack, ['home', 'games']);
  screens.close();
  deliver();
  assert.deepEqual(stack, ['home']);
  assert.equal(screens.current, null);
});

test("the phone's back button closes the card", () => {
  const { screens, stack, shown } = setup();
  screens.open('games');
  stack.pop();
  screens.popped();
  assert.equal(screens.current, null);
  assert.deepEqual(shown, ['games', null]);
});

test('reopening before the browser has gone back keeps history right', () => {
  const { screens, stack, deliver } = setup();
  screens.open('brain');
  screens.close();
  screens.open('games');
  deliver();
  assert.equal(screens.current, 'games');
  assert.deepEqual(stack, ['home', 'games']);
});

test('closing at home does nothing, so back never leaves by accident', () => {
  const { screens, stack, deliver } = setup();
  screens.close();
  deliver();
  assert.deepEqual(stack, ['home']);
});
