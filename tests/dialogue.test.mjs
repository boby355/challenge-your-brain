// The real event chain, over every possible game.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run } from './replay.mjs';

for (const delay of [400, 1500, 4000]) {
  test(`every important moment gets its line when you move after ${delay} ms`, () => {
    for (const round of [1, 2, 3, 4]) {
      const { tally } = run(delay, round);
      for (const [line, { never, cut }] of Object.entries(tally)) {
        assert.equal(never, 0, `never said: ${line}`);
        if (delay >= 1500) assert.equal(cut, 0, `cut off: ${line}`);
      }
    }
  });
}
