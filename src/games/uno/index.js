// UNO as one game on the table: match, cards in 3D and the player's controls.
import { UnoMatch } from './match.js';
import { createTableView } from './view.js';
import { createPanel } from './panel.js';

export function createUno({ scene, behavior, emit, active, reducedMotion }) {
  const view = createTableView({ reducedMotion });
  scene.add(view.group);
  let panel = null;
  const match = new UnoMatch({
    emit,
    changed: (m) => {
      const g = m.game;
      behavior.context = !g ? 'home' : g.phase !== 'over' && g.turn === 'player' && g.phase !== 'uno' ? 'turn' : 'match';
      view.sync(g);
      panel?.render();
    },
  });
  panel = createPanel(match, { active });
  return {
    match, view,
    get over() { return match.over; },
    start: () => match.newRound(),
    stop: () => match.stop(),
    update(ms, running) {
      if (running) { match.update(ms); if (match.window) panel.tick(); }
      view.update(ms);
    },
  };
}
