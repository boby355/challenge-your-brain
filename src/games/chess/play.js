// Chess as one game on the table, at the hidden address ?chess-play (stage 3).
// The opponent is a temporary random mover for testing, not the Brain's thinking.
import { ChessMatch, PLAYER } from './match.js';
import { createChessView } from './view3d.js';

const NAMES = { q: 'وزير', r: 'رخ', b: 'فيل', n: 'حصان' };
const DRAWS = { stalemate: 'لا نقلة قانونية ولا كش', dead: 'لا يمكن لأحد أن يكسب', fivefold: 'تكررت الوضعية خمس مرات',
  seventyfive: '75 نقلة دون أسر أو حركة بيدق' };

const CSS = `
  body[data-playing="chess"] #card-chess { position: fixed; top: calc(6px + var(--safe-t)); left: calc(6px + var(--safe-l)); transform: none;
          max-height: calc(100dvh - 62px - var(--safe-b)); gap: 4px; padding: 6px; animation: none; text-align: center; }
  #chess-turn { line-height: 1.35; }
  #chess-note { margin: 0; padding: 3px 5px; border-radius: 8px; background: #ffe2a8; font-size: .72rem; line-height: 1.4; }
  #chess-say { margin: 0; font-size: .75rem; line-height: 1.4; min-height: 1.4em; }
  #chess-promotion { position: fixed; z-index: 2; top: 50%; left: 50%; transform: translate(-50%, -50%); display: grid; grid-template-columns: repeat(2, 108px);
          gap: 8px; padding: 12px; background: #eefbfffa; border: 3px solid #35b7cc; border-radius: 18px; }
  #chess-promotion h2 { grid-column: 1 / -1; margin: 0; font-size: 1rem; text-align: center; }
  #chess-promotion button { min-height: 56px; font-size: 1.05rem; }
  #chess-promotion [data-cancel] { grid-column: 1 / -1; min-height: 44px; font-size: .9rem; }
  body[data-playing="chess"] :is(#hint, #chat-open) { display: none; }
`;

export function createChessPlay({ behavior, motion, quiet, active, ...table }) {
  const view = createChessView(table);
  document.head.append(Object.assign(document.createElement('style'), { textContent: CSS }));
  const panel = document.createElement('section');
  panel.id = 'card-chess';
  panel.className = 'card';
  panel.hidden = true;
  panel.setAttribute('aria-label', 'جولة شطرنج تجريبية');
  panel.innerHTML = `
    <p id="chess-note">تجربة داخلية: الخصم يختار نقلاته عشوائياً، وليس هذا تفكير العقل.</p>
    <h2 id="chess-turn" role="status"></h2>
    <p id="chess-say" role="status"></p>
    <button type="button" id="chess-again" class="primary" hidden>العب مجدداً</button>
    <button type="button" id="chess-exit" data-exit>خروج</button>`;
  // Outside the panel: the panel scrolls, and the question belongs in the middle.
  const chooser = document.createElement('div');
  chooser.id = 'chess-promotion';
  chooser.hidden = true;
  chooser.setAttribute('role', 'dialog');
  chooser.innerHTML = `<h2>رقِّ البيدق إلى</h2>${Object.entries(NAMES).map(([k, n]) => `<button type="button" data-piece="${k}">${n}</button>`).join('')}
    <button type="button" data-cancel>إلغاء</button>`;
  const holder = document.createElement('div');
  holder.dataset.game = '';               // made inert behind the rotate screen
  holder.append(panel, chooser);
  document.body.append(holder);
  const $ = (id) => panel.querySelector(`#chess-${id}`);

  const match = new ChessMatch({
    present: (events, done) => {
      if (events[0].color !== PLAYER) motion.play('lean');
      view.play(events, match.game.fen.split(' ')[0], done);
    },
    changed: () => render(),
  });

  function status() {
    const g = match.game;
    if (!g) return '';
    if (match.phase === 'over') {
      const r = g.result;
      if (r.type === 'checkmate') return r.winner === PLAYER ? 'كش مات. فزتَ!' : 'كش مات. خسرتَ.';
      return `تعادل: ${DRAWS[r.reason] ?? r.reason}`;
    }
    const check = g.inCheck && match.phase !== 'moving' ? 'كش! ' : '';
    return check + (g.turn === PLAYER ? 'دورك (العاجي)' : 'دور الخصم التجريبي');
  }

  function render() {
    const g = match.game;
    $('turn').textContent = status();
    $('again').hidden = match.phase !== 'over';
    $('say').textContent = '';
    if (!g) return view.mark();
    // While a move is sliding the old pieces are still on the board.
    const moving = match.phase === 'moving';
    const targets = moving ? [] : match.targets();
    if (match.phase === 'player' && match.selected && !targets.length) $('say').textContent = 'لا نقلة قانونية لهذه القطعة.';
    view.mark({
      selected: match.selected,
      check: moving ? null : match.checkedKing(),
      last: match.last ? [match.last.from, match.last.to] : [],
      dots: targets.filter((m) => !m.captured).map((m) => m.to),
      // En passant takes a pawn that is not on the landing square: ring both.
      rings: targets.filter((m) => m.captured).flatMap((m) => (m.capturedOn === m.to ? [m.to] : [m.to, m.capturedOn])),
    });
  }

  // The chooser shows only while the board itself is in front.
  const showChooser = () => { chooser.hidden = !(match.phase === 'promotion' && active()); };

  chooser.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || !active()) return;
    if (b.dataset.piece) match.promote(b.dataset.piece);
    else match.cancel();
    showChooser();
  });
  $('again').addEventListener('click', () => {
    if (!active() || match.phase !== 'over') return;
    match.start();
    view.show(match.game.fen.split(' ')[0]);
  });

  function fitPanel() {
    const edge = view.there && view.edges();
    if (!edge) return;
    const width = `${Math.round(Math.max(112, Math.min(180, edge.left - 14)))}px`;
    if (panel.style.width !== width) panel.style.width = width;
  }

  const begin = (fen) => {
    match.start(fen);
    view.show(match.game.fen.split(' ')[0]);
    render();
  };

  return {
    match, view,
    game: {
      panel,
      start: () => { quiet(); behavior.context = 'match'; view.enter(); begin(); },
      stop: () => { match.stop(); view.leave(); chooser.hidden = true; behavior.context = 'home'; },
      get over() { return match.phase === 'over'; },
    },
    // For testing only: start from a chosen position.
    set: begin,
    tap(ray) {
      const touch = view.pick(ray);
      if (touch.brain) return void behavior.emit('tap');
      if (!view.there || view.moving) return;
      if (touch.unclear) {
        $('say').textContent = touch.unclear === 'line' ? 'قريبة من الخط. المس وسط المربع.' : 'قطعة طويلة تغطي هنا. المس أسفل القطعة.';
        return;
      }
      if (touch.square) match.tap(touch.square);
      else match.cancel();
      showChooser();
    },
    update(ms, running, pose) {
      if (match.phase !== 'idle') behavior.context = 'match';   // no idle speeches over a game
      if (running) match.update(ms);
      view.update(ms, pose, running);
      showChooser();
      fitPanel();
    },
  };
}
