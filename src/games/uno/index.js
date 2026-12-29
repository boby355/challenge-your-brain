// UNO as one game on the table: the match, the table, the movements and the
// player's controls.
import { UnoMatch } from './match.js';
import { createTableView } from './view.js';
import { createStage } from './stage.js';
import { createPanel } from './panel.js';

export function createUno({ scene, camera, canvas, behavior, emit, active, screens, reducedMotion }) {
  const view = createTableView({ camera, canvas });
  scene.add(view.group);
  let panel = null, stage = null;

  const context = (match) => {
    const g = match.game;
    behavior.context = !g ? 'home' : !match.busy && !match.over && g.turn === 'player' && g.phase !== 'uno' ? 'turn' : 'match';
  };
  const match = new UnoMatch({
    emit,
    changed: (m) => {
      context(m);
      if (!m.game) stage.cancel();
      else if (!m.busy) stage.sync(m.game);
      view.draw(stage.shown);
      panel.render();
    },
    present: (events, done) => stage.play(match.game, events, done),
  });
  stage = createStage({
    layer: document.getElementById('flights'),
    reducedMotion,
    places: { pile: view.pile, discard: view.discard, brain: view.brain, hand: (id) => panel.handRect(id) },
    draw: () => { view.draw(stage.shown); panel.render(); },
    say: (text) => panel.say(text),
  });
  panel = createPanel(match, stage, { active, screens });

  return {
    match, view, stage,
    get over() { return match.over; },
    start: () => match.newRound(),
    stop: () => match.stop(),
    pickPile: (raycaster) => view.pickPile(raycaster),
    draw: () => panel.draw(),
    // running is false under a question or the settings: everything holds still.
    update(ms, running) {
      if (!running) return;
      match.update(ms);
      stage.update(ms);
      if (match.window) panel.tick();
    },
  };
}
