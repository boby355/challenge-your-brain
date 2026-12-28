// The flow of a round in time: the Brain's thinking pause, the «أونو» window, the
// score, and which real events he reacts to. All card movement is in rules.js.
import { UnoGame, other } from './rules.js';
import { Opponent } from './opponent.js';

export const THINK = 1200;           // ms
export const AFTER_REMARK = 2200;    // longer, so a remark can be read first
export const UNO_WINDOW = 4000;      // time to say «أونو», or to catch him

export class UnoMatch {
  // hooks: emit(event), changed(match)
  constructor(hooks, { seed = () => Math.floor(Math.random() * 2 ** 32) } = {}) {
    this.hooks = hooks;
    this.seed = seed;
    this.opponent = new Opponent();
    this.score = { player: 0, brain: 0 };
    this.starter = 'brain';          // so that the first round starts with the player
    this.game = null;
    this.wait = 0;
    this.log = '';                   // the last thing that happened, in words
  }

  get over() { return this.game?.phase === 'over'; }

  newRound() {
    this.starter = other(this.starter);
    this.game = new UnoGame({ seed: this.seed(), starter: this.starter });
    this.wait = AFTER_REMARK;
    this.log = '';
    this.hooks.emit('match_start');
    this.hooks.changed(this);
  }

  // Leaving: an unfinished round counts for nobody and the starter does not move on.
  stop() {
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
  get window() { return this.game?.phase === 'uno' ? Math.max(0, this.wait) : 0; }

  update(dt) {
    const g = this.game;
    if (!g || this.over) return;
    const waiting = g.phase === 'uno' || g.turn === 'brain';
    if (!waiting || (this.wait -= dt) > 0) return;
    if (g.phase === 'uno') {
      this.#act((x) => (x.uno.by === 'player' ? x.catchUno('brain') : x.missUno()));
    } else if (g.phase === 'challenge') {
      this.#act((x) => (this.opponent.challenges(x.viewFor('brain')) ? x.challenge('brain') : x.accept('brain')));
    } else {
      const choice = this.opponent.choose(g.viewFor('brain'));
      this.#act((x) => (choice ? x.play('brain', choice.id, choice.color) : x.phase === 'drawn' ? x.pass('brain') : x.draw('brain')));
    }
  }

  #act(action) {
    const g = this.game;
    if (!g || this.over || !action(g)) return false;
    let events = g.events;
    // He says «أونو» as he puts the card down, unless this is a time he forgets.
    if (g.phase === 'uno' && g.uno.by === 'brain' && this.opponent.remembersUno()) {
      g.declare('brain');
      events = [...events, ...g.events];
    }
    if (g.phase === 'over') this.score[g.winner]++;
    const reaction = this.#reaction(events);
    this.wait = g.phase === 'uno' ? UNO_WINDOW : reaction.spoken ? AFTER_REMARK : THINK;
    this.log = describe(events) || this.log;
    this.hooks.changed(this);          // first, so the Brain knows whose turn it is
    if (reaction.event) this.hooks.emit(reaction.event);
    return true;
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

// A short factual line for the panel.
export function describe(events) {
  return events.map((e) => {
    const me = e.who === 'player';
    if (e.type === 'draw') return e.count ? `${me ? 'سحبتَ' : 'سحب العقل'} ${cards(e.count)}` : 'لا بطاقات للسحب';
    if (e.type === 'uno') return `${me ? 'قلتَ' : 'قال العقل'}: أونو!`;
    if (e.type === 'caught') return me ? 'نسيتَ «أونو»' : 'أمسكتَ العقل';
    if (e.type === 'challenge') return e.legal ? 'التحدي فشل: اللعبة قانونية' : 'التحدي نجح: كانت خدعة';
    if (e.type === 'skip') return me ? 'ضاع دورك' : 'ضاع دور العقل';
    if (e.type === 'play' && !e.card.color) return `اللون الآن ${NAMES[e.color]}`;
    return '';
  }).filter(Boolean).join(' · ');
}
