// Every possible player move sequence, through the real Match and BrainBehavior.
// Expected lines are worked out here from the boards alone, not from judge.js.
const R = '../src/';
const { Match } = await import(R + 'games/tictactoe/match.js');
const { BrainBehavior } = await import(R + 'behavior/BrainBehavior.js');
const { winningMoves, empties, result } = await import(R + 'games/tictactoe/rules.js');
const L = { block: 'كنت أظن أنك لن تلاحظ ذلك!', forced: 'لم يكن لي خيار.', threat: 'أعتقد أنك ترى ما سيحدث الآن!',
  unavoidable: 'لن تلعب؟ ليس لديك خيار!', won: 'ألم أقل لك؟ ليس لديك خيار!' };

// What SHOULD be said, read from the boards alone.
const expectPlayer = (before, cell, after) =>
  !result(after) && winningMoves(before, 'O').includes(cell) && !winningMoves(after, 'O').length ? L.block : null;
const expectBrain = (before, cell, after) => {
  if (result(after)) return result(after).winner === 'O' ? L.won : null;
  const threats = winningMoves(after, 'X').length ? 0 : winningMoves(after, 'O').length;
  if (threats >= 2) return L.unavoidable;
  if (winningMoves(before, 'X').includes(cell)) return L.forced;
  return threats === 1 ? L.threat : null;
};

export function run(delay, round) {
  const tally = {}, games = [];
  const play = (moves) => {
    let t = 0, shown = null;
    const said = [];
    const end = (at) => { if (shown) { shown.ms = Math.min(at - shown.t, shown.life); shown = null; } };
    const behavior = new BrainBehavior({ face() {}, move() {},
      say: (text, speak) => { end(t); shown = { text, t, life: speak + 2500 + text.length * 25, typed: speak }; said.push(shown); },
      hush: () => end(t) });
    const moments = [];
    let prev;
    const match = new Match({
      emit: (e) => { if (e === 'match_start') behavior.reset(); behavior.emit(e); },
      changed: (m, cell) => {
        behavior.context = m.phase === 'idle' ? 'home' : m.phase === 'player' ? 'turn' : 'match';
        if (cell !== null) {
          const want = (m.board[cell] === 'X' ? expectPlayer : expectBrain)(prev, cell, m.board);
          if (want) moments.push({ want, t, typedNeeded: Math.max(600, [...want].length * 45) });
        }
        prev = m.board;
      },
    });
    for (let i = 1; i < round; i++) { match.opponent.newRound(); match.starter = match.starter === 'X' ? 'O' : 'X'; }
    prev = match.board;
    match.newRound(); prev = match.board;
    const tick = (ms) => { for (let k = 0; k < ms; k += 50) { t += 50; match.update(50); behavior.update(50); } };
    let used = 0;
    for (;;) {
      while (match.phase === 'brain') tick(50);
      if (match.phase === 'over') break;
      tick(delay);
      if (used === moves.length) return empties(match.board).forEach((c) => play([...moves, c]));
      behavior.activity(); match.tap(moves[used++]);
    }
    tick(9000); end(t);
    for (const m of moments) {
      const hit = said.find((s) => s.text === m.want && s.t >= m.t && s.t - m.t < 1500);
      const k = m.want, r = (tally[k] ??= { moments: 0, never: 0, cut: 0 });
      r.moments++;
      if (!hit) r.never++; else if (hit.ms < hit.typed + 700) r.cut++;
    }
    games.push(said.length);
  };
  play([]);
  return { tally, games: games.length, perGame: games.reduce((a, b) => a + b, 0) / games.length };
}
if (process.argv.includes('--report')) for (const delay of [400, 1500, 4000]) {
  const total = {}; let games = 0, lines = 0;
  for (const round of [1, 2, 3, 4]) {
    const r = run(delay, round); games += r.games; lines += r.perGame * r.games;
    for (const [k, v] of Object.entries(r.tally)) { const s = (total[k] ??= { moments: 0, never: 0, cut: 0 }); for (const f in v) s[f] += v[f]; }
  }
  console.log(`player moves after ${delay} ms: ${games} games, ${(lines / games).toFixed(1)} remarks per game`);
  for (const [k, v] of Object.entries(total)) console.log(`   never said ${(100 * v.never / v.moments).toFixed(0).padStart(3)}%   cut off ${(100 * v.cut / v.moments).toFixed(0).padStart(3)}%   ${k}`);
}
