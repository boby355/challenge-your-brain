// The flow of a round in time: the Brain's thinking pause, the «أونو» window, the
// score, and which real events he reacts to. All card movement is in rules.js.
import { UnoGame, other } from './rules.js';
import { Opponent } from './opponent.js';
import { cardName } from './art.js';

export const THINK = [700, 1550];    // ms: longer when he has more to weigh
export const AFTER_REMARK = 1800;    // at least this long, so a remark can be read
export const STUCK = 15000;          // an animation that never ends is cut short
export const UNO_WINDOW = 4000;      // time to say «أونو», or to catch him

export class UnoMatch {
  // hooks: emit(event), changed(match), and optionally present(events, done) to
  // show what just happened. Nothing moves on, and nothing may be tapped, until
  // done() is called.
  constructor(hooks, { seed = () => Math.floor(Math.random() * 2 ** 32), jitter = Math.random } = {}) {
    this.hooks = hooks;
    this.seed = seed;
    this.jitter = jitter;
    this.opponent = new Opponent();
    this.score = { player: 0, brain: 0 };
    this.starter = 'brain';          // so that the first round starts with the player
    this.game = null;
    this.wait = 0;
    this.log = '';                   // the last thing that happened, in words
    this.token = 0;                  // goes up whenever an earlier showing is void
    this.busy = false;
  }

  get over() { return this.game?.phase === 'over' || this.game?.phase === 'void'; }

  newRound() {
    this.#interrupt();
    this.starter = other(this.starter);
    this.game = new UnoGame({ seed: this.seed(), starter: this.starter });
    this.wait = AFTER_REMARK;
    this.log = this.game.fault ? describe(this.game.events) : '';
    this.hooks.emit('match_start');
    this.#present([], null);
  }

  // Leaving: an unfinished round counts for nobody and the starter does not move on.
  stop() {
    this.#interrupt();
    if (this.game && !this.over) this.starter = other(this.starter);
    this.game = null;
    this.hooks.changed(this);
  }

  // The player's actions. The engine refuses whatever is not allowed.
  play(id, color) { return this.#act((g) => g.play('player', id, color)); }
  draw() { return this.#act((g) => g.draw('player')); }
  pass() { return this.#act((g) => g.pass('player')); }
  sayUno() { return this.#act((g) => g.declare('player')); }
  catchUno() { return this.#act((g) => g.catchUno('player')); }
  challenge() { return this.#act((g) => g.challenge('player')); }
  accept() { return this.#act((g) => g.accept('player')); }

  // Time left to say «أونو» or to catch him, 0 when no window is open.
  get window() { return !this.busy && this.game?.phase === 'uno' ? Math.max(0, this.wait) : 0; }

  update(dt) {
    const g = this.game;
    if (!g) return;
    if (this.busy) {
      if ((this.busyFor += dt) > STUCK) this.done();
      return;                            // no timer runs while cards are moving
    }
    if (this.over) return;
    const waiting = g.phase === 'uno' || g.turn === 'brain';
    if (!waiting || (this.wait -= dt) > 0) return;
    if (g.phase === 'uno') {
      this.#act((x) => (x.uno.by === 'player' ? x.catchUno('brain') : x.missUno()));
    } else if (g.phase === 'challenge') {
      this.#act((x) => (this.opponent.challenges(x.viewFor('brain')) ? x.challenge('brain') : x.accept('brain')));
    } else {
      this.#act((x) => {
        const choice = this.opponent.choose(x.viewFor('brain'));
        // His choice is only a request. If the engine refuses it, he draws instead.
        if (choice && x.play('brain', choice.id, choice.color)) return true;
        if (x.phase === 'void') return false;
        return x.phase === 'drawn' ? x.pass('brain') : x.draw('brain');
      });
    }
  }

  #act(action) {
    const g = this.game;
    if (!g || this.busy || this.over) return false;
    const done = action(g);
    if (g.fault) {                        // the engine undid it and voided the round
      this.log = describe(g.events);
      this.#present(g.events, null);
      return false;
    }
    if (!done) return false;
    let events = g.events;
    // He says «أونو» as he puts the card down, unless this is a time he forgets.
    if (g.phase === 'uno' && g.uno.by === 'brain' && this.opponent.remembersUno() && g.declare('brain')) {
      events = [...events, ...g.events];
    }
    if (g.phase === 'over') this.score[g.winner]++;
    const reaction = this.#reaction(events);
    this.wait = g.phase === 'uno' ? UNO_WINDOW : Math.max(this.#think(g), reaction.spoken ? AFTER_REMARK : 0);
    this.log = describe(events);
    this.#present(events, reaction.event);
    return true;
  }

  #think(g) {
    const [low, high] = THINK;
    const options = g.turn === 'brain' ? Math.min(4, g.playable('brain').length) : 0;
    return low + (high - low) * (options * 0.18 + this.jitter() * 0.28);
  }

  // The state has already changed; now it is shown, and only then does he react.
  #present(events, reaction) {
    const token = ++this.token;
    this.busy = true;
    this.busyFor = 0;
    this.done = () => {
      if (token !== this.token || !this.busy) return;
      this.busy = false;
      this.hooks.changed(this);
      if (reaction) this.hooks.emit(reaction);
    };
    this.hooks.changed(this);          // first, so the Brain knows whose turn it is
    if (this.hooks.present) this.hooks.present(events, this.done);
    else this.done();
  }

  #interrupt() {
    this.token++;
    this.busy = false;
  }

  // One action, at most one reaction: the most important thing that really happened.
  #reaction(events) {
    const find = (type, who) => events.find((e) => e.type === type && (!who || e.who === who));
    const win = find('win');
    const caught = find('caught'), challenge = find('challenge'), played = find('play');
    let event = null;
    if (win) event = win.who === 'brain' ? 'brain_win' : 'player_win';
    else if (challenge) {
      if (challenge.who === 'player') event = challenge.legal ? 'uno_challenge_failed' : 'uno_challenge_beaten';
      else event = challenge.legal ? 'uno_challenge_wrong' : 'uno_bluff_caught';
    } else if (caught) event = caught.who === 'player' ? 'uno_caught_you' : 'uno_caught_me';
    else if (find('uno', 'brain')) event = 'uno_brain_call';
    else if (find('uno', 'player')) event = 'uno_player_call';
    else if (find('draw', 'brain') && !find('draw', 'brain').chosen) event = 'uno_brain_hit';
    else if (find('draw', 'brain')) event = 'uno_brain_draws';
    else if (find('draw', 'player') && !find('draw', 'player').chosen) event = 'uno_player_hit';
    else if (find('draw', 'player')) event = 'uno_player_draws';
    else if (played?.card.value === 'wild4') event = played.who === 'brain' ? 'uno_brain_wild4' : 'uno_player_wild4';
    else if (played && (played.card.value === 'skip' || played.card.value === 'rev')) {
      event = played.who === 'brain' ? 'uno_brain_skip' : 'uno_player_skip';
    } else if (this.game.turn === 'brain' && this.game.phase !== 'uno') event = 'brain_turn';
    const quiet = ['brain_turn', 'uno_brain_draws', 'uno_brain_skip', 'uno_player_skip', 'uno_player_call'];
    return { event, spoken: event !== null && !quiet.includes(event) };
  }
}

const NAMES = { r: 'الأحمر', y: 'الأصفر', g: 'الأخضر', b: 'الأزرق' };
export const COLOR_NAMES = NAMES;
const cards = (n) => (n === 1 ? 'بطاقة' : n === 2 ? 'بطاقتين' : `${n} بطاقات`);

// What happened, in words: always replaces the line before.
export function describe(events) {
  const lines = events.map((e, i) => {
    const me = e.who === 'player';
    if (e.type === 'play') return `${me ? 'لعبتَ' : 'لعب العقل'} ${cardName(e.card)}${e.card.color ? '' : ` · اللون الآن ${NAMES[e.color]}`}`;
    if (e.type === 'draw') return e.count ? `${me ? 'سحبتَ' : 'سحب العقل'} ${cards(e.count)}` : 'لا بطاقات للسحب';
    if (e.type === 'uno') return `${me ? 'قلتَ' : 'قال العقل'}: أونو!`;
    if (e.type === 'caught') return me ? 'نسيتَ «أونو»' : 'أمسكتَ العقل';
    if (e.type === 'challenge') {
      const who = me ? 'تحدّيتَ' : 'تحدّاك العقل';
      return e.legal ? `${who}: اللعبة كانت قانونية` : `${who}: كانت خدعة`;
    }
    if (e.type === 'skip') return me ? 'ضاع دورك' : 'ضاع دور العقل';
    if (e.type === 'pass') return me ? 'احتفظتَ بالبطاقة' : 'احتفظ العقل بالبطاقة';
    if (e.type === 'win') return me ? 'فزتَ بالجولة!' : 'فاز العقل بالجولة';
    if (e.type === 'void') return 'حدث خلل في البطاقات، فأُلغيت الجولة ولم تُحسب';
    return '';
  });
  return lines.filter(Boolean).join(' · ');
}
