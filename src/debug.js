// Developer tools, loaded only when the address ends with ?debug. Not secured.
const EVENTS = ['arrive', 'tap', 'player_idle', 'player_idle_long', 'player_return', 'brain_turn',
  'player_mistake', 'missed_chance', 'piece_or_card_lost', 'player_good_move', 'brain_win', 'player_win', 'draw'];

export function openDebug({ face, behavior, bubble, motion, lights, game }) {
  window.game = game;                         // for testing from the console
  document.head.insertAdjacentHTML('beforeend', `<style>
    #debug { position: fixed; inset: auto 0 0; max-height: 38dvh; overflow-y: auto; padding: 8px; background: #ffffffe8; direction: ltr; }
    #debug div { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 8px; }
    #debug button { font-size: .7rem; min-height: 44px; }
  </style>`);
  const panel = document.createElement('section');
  panel.id = 'debug';
  document.body.append(panel);

  const group = (title, items) => {
    panel.insertAdjacentHTML('beforeend', `<small>${title}</small>`);
    const row = panel.appendChild(document.createElement('div'));
    for (const [label, run] of items) {
      const b = row.appendChild(document.createElement('button'));
      b.textContent = label;
      b.onclick = () => run(b);
    }
  };
  group('Simulated events (no game exists yet)', EVENTS.map((e) => [e, () => behavior.emit(e, { seconds: 12, count: 3 })]));
  group('Faces (manual)', Object.keys(face.config.expressions).map((n) => [n, () => { face.reset(); face.setMood(n); }]));
  group('Tools', [
    ['talk', () => face.talk(3000)],
    ['blink on/off', () => { face.animator.blinking = !face.animator.blinking; }],
    ['motion on/off', () => { motion.scale = motion.scale ? 0 : 1; }],
    ['light', () => lights.next()],
    ['hide bubble', () => { bubble.el.hidden = true; }],
  ]);
}
