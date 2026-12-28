// Decides how the Brain reacts: face, remark and movement. No rendering here.
// Nothing is random: every change is caused by an event or by elapsed waiting time.
//
//   behavior.emit('player_mistake')   // games will call this later
//   behavior.update(ms)               // call every frame
import { LINES } from './lines.js';

// A reaction is a short list of steps: [face, movement, how long in ms].
// Higher priority interrupts lower; lower cannot interrupt higher.
export const REACTIONS = {
  arrive:             { priority: 3, steps: [['ARROGANT', 'proud', 4500]] },
  player_return:      { priority: 3, steps: [['SURPRISED', 'hop', 1100], ['SMUG', 'lean', 3500]] },
  tap:                { priority: 2, steps: [['SURPRISED', 'recoil', 900], ['SMUG', 'lean', 2600]] },
  tap_repeated:       { priority: 3, steps: [['ANNOYED', 'shake', 3200]] },
  tap_spam:           { priority: 4, steps: [['ANGRY', 'shake', 3600], ['ANNOYED', 'sag', 1500]] },
  player_idle:        { priority: 1, steps: [['BORED', 'sag', 4500]], rest: 'BORED' },
  player_idle_long:   { priority: 1, steps: [['CONFUSED', 'lean', 1800], ['BORED', 'sag', 4000]], rest: 'BORED' },

  // The player asks for a game.
  games_open:         { priority: 2, steps: [['SMUG', 'lean', 3000]] },
  game_unavailable:   { priority: 2, steps: [['ARROGANT', 'proud', 3200]] },

  // Game events, sent by the match.
  match_start:        { priority: 3, steps: [['ARROGANT', 'proud', 2600]] },
  brain_turn:         { priority: 2, steps: [['THINKING', 'ponder', 2200]], quiet: true },
  player_mistake:     { priority: 3, steps: [['SMUG', 'lean', 3200]] },
  missed_chance:      { priority: 3, steps: [['LAUGHING', 'laugh', 2600], ['ARROGANT', 'proud', 1500]] },
  piece_or_card_lost: { priority: 2, steps: [['SMUG', 'lean', 3200]] },
  player_good_move:   { priority: 3, steps: [['SHOCKED', 'recoil', 1200], ['ANNOYED', 'shake', 2600]] },
  player_block:       { priority: 3, steps: [['SURPRISED', 'recoil', 900], ['ANNOYED', 'lean', 1600]] },
  brain_threat:       { priority: 3, steps: [['SMUG', 'lean', 2600]] },
  brain_block:        { priority: 3, steps: [['SMUG', 'lean', 2200]] },
  brain_fork:         { priority: 3, steps: [['ARROGANT', 'proud', 2600]] },
  turn_idle:          { priority: 1, steps: [['BORED', 'sag', 3500]], rest: 'BORED' },
  // UNO. Each is sent only after the cards have really moved.
  uno_player_draws:   { priority: 2, steps: [['SMUG', 'lean', 2200]] },
  uno_player_hit:     { priority: 3, steps: [['LAUGHING', 'laugh', 2200], ['ARROGANT', 'proud', 1400]] },
  uno_brain_draws:    { priority: 2, steps: [['CONFUSED', 'ponder', 1800]], quiet: true },
  uno_brain_hit:      { priority: 3, steps: [['SHOCKED', 'recoil', 1100], ['ANNOYED', 'shake', 1800]] },
  uno_brain_skip:     { priority: 2, steps: [['SMUG', 'lean', 2000]], quiet: true },
  uno_player_skip:    { priority: 2, steps: [['ANNOYED', 'shake', 1800]], quiet: true },
  uno_brain_wild4:    { priority: 3, steps: [['ARROGANT', 'proud', 2800]] },
  uno_player_wild4:   { priority: 3, steps: [['SURPRISED', 'recoil', 900], ['THINKING', 'ponder', 1800]] },
  uno_challenge_failed: { priority: 4, steps: [['ARROGANT', 'proud', 2600]] },    // you challenged him, he was honest
  uno_challenge_beaten: { priority: 4, steps: [['SHOCKED', 'recoil', 1200], ['ANNOYED', 'sag', 1800]] },
  uno_challenge_wrong:  { priority: 4, steps: [['CONFUSED', 'shake', 1800], ['ANNOYED', 'sag', 1400]] },  // he challenged you, wrongly
  uno_bluff_caught:     { priority: 4, steps: [['LAUGHING', 'laugh', 2400], ['SMUG', 'lean', 1500]] },
  uno_brain_call:     { priority: 4, steps: [['ARROGANT', 'proud', 2600]] },
  uno_player_call:    { priority: 3, steps: [['THINKING', 'ponder', 2000]], quiet: true },
  uno_caught_you:     { priority: 4, steps: [['LAUGHING', 'laugh', 2400], ['SMUG', 'lean', 1500]] },
  uno_caught_me:      { priority: 4, steps: [['SHOCKED', 'recoil', 1200], ['SURRENDER', 'sag', 1800]] },

  brain_win:          { priority: 5, steps: [['HAPPY', 'hop', 1600], ['ARROGANT', 'proud', 3600]] },
  brain_win_streak:   { priority: 5, steps: [['LAUGHING', 'laugh', 2200], ['ARROGANT', 'proud', 3200]] },
  player_win:         { priority: 5, steps: [['SHOCKED', 'recoil', 1500], ['SAD', 'sag', 2800]] },
  player_win_streak:  { priority: 5, steps: [['HOPEFUL', 'lean', 2200], ['SURRENDER', 'sag', 3000]] },
  draw:               { priority: 4, steps: [['CONFUSED', 'shake', 1800], ['SMUG', 'lean', 2000]] },
};

export const TIMING = {
  reactionDelay: 250,   // a short beat before reacting, so it reads as a reaction
  idle: 22000,
  idleLong: 50000,
  turnIdle: 14000,      // a turn of Tic-Tac-Toe needs less patience
  away: 5000,           // shorter absences are ignored
  tapWindow: 2500,      // taps closer than this count together
  minGap: 500,          // at most two face changes a second
  replyHold: 2000,      // the face of a chat reply stays a little after the words
};

export class BrainBehavior {
  // hooks: face(name), say(text, ms), move(name), and optionally remember(used).
  // `used` counts the lines already said per event, kept from earlier visits.
  constructor(hooks, used = {}) {
    this.hooks = hooks;
    this.used = { ...used };
    this.current = null;     // { event, priority, steps, index, left, rest }
    this.pending = null;
    this.mood = 'NEUTRAL';
    this.quiet = 0;          // ms since the player last did something
    this.idleStage = 0;
    this.taps = 0;
    this.sinceTap = Infinity;
    this.wins = { brain: 0, player: 0 };   // consecutive wins
    this.sinceFace = Infinity;
    this.context = 'home';   // 'home', 'chat', 'turn' (your move in a match) or 'match'
  }

  emit(event, data = {}) {
    if (event === 'tap') return this.#tap();
    event = this.#streak(event);
    return this.#start(event, data);
  }

  // A chat reply: the same face, movement and timing machinery as any reaction,
  // above all of them in priority. Calling again replaces the older reply.
  // onStart runs when the pause is over and he begins to speak.
  respond({ expression, move, delay_ms, speak_duration_ms }, onStart) {
    this.activity();
    this.current = null;
    this.pending = {
      event: 'chat_reply', priority: 6, index: 0, rest: 'NEUTRAL', quiet: true, data: {},
      steps: [[expression, move, speak_duration_ms + TIMING.replyHold]], wait: delay_ms, onStart,
    };
  }

  // A new round or leaving a match: drop whatever was playing.
  reset() {
    this.current = this.pending = null;
    this.quiet = this.idleStage = 0;
    this.mood = 'NEUTRAL';
    this.#face(this.mood);
  }

  // Any input from the player: they are not idle any more.
  activity() {
    this.quiet = 0;
    if (this.idleStage) {
      this.idleStage = 0;
      this.mood = 'NEUTRAL';
      if (!this.current) this.#face(this.mood);
    }
  }

  playerAway(ms) {
    this.activity();
    if (this.context === 'chat') return;   // never talk over a conversation
    // Whatever was playing when they left is stale by now.
    if (ms < TIMING.away) return;
    this.current = this.pending = null;
    this.emit('player_return', { seconds: Math.round(ms / 1000) });
  }

  update(dt) {
    this.sinceTap += dt;
    this.sinceFace += dt;
    this.quiet += dt;

    if (this.pending && (this.pending.wait -= dt) <= 0 && this.sinceFace >= TIMING.minGap) {
      this.current = this.pending;
      this.pending = null;
      this.#step(true);
    } else if (this.current && (this.current.left -= dt) <= 0) {
      this.current.index++;
      if (this.current.index < this.current.steps.length) this.#step(false);
      else {
        this.mood = this.current.rest;
        this.current = null;
        this.#face(this.mood);
      }
    }

    // In a match: one nudge on your turn, nothing otherwise.
    if (this.context !== 'home') {
      if (this.context === 'turn' && this.idleStage === 0 && this.quiet >= TIMING.turnIdle) this.#idle('turn_idle', 2);
    }
    // Two idle remarks at most, then the Brain waits silently.
    else if (this.idleStage === 0 && this.quiet >= TIMING.idle) this.#idle('player_idle', 1);
    else if (this.idleStage === 1 && this.quiet >= TIMING.idleLong) this.#idle('player_idle_long', 2);
  }

  #idle(event, stage) {
    if (this.current || this.pending) return;
    this.idleStage = stage;
    this.#start(event, { seconds: Math.round(this.quiet / 1000) });
  }

  #tap() {
    this.taps = this.sinceTap < TIMING.tapWindow ? this.taps + 1 : 1;
    this.sinceTap = 0;
    this.activity();
    const event = this.taps >= 6 ? 'tap_spam' : this.taps >= 3 ? 'tap_repeated' : 'tap';
    // Speak when the level changes, not on every single tap.
    const busy = this.current?.event ?? this.pending?.event;
    if (busy === event) return false;
    return this.#start(event, { count: this.taps });
  }

  #streak(event) {
    if (event === 'brain_win' || event === 'brain_win_streak') {
      this.wins = { brain: this.wins.brain + 1, player: 0 };
      return this.wins.brain >= 2 ? 'brain_win_streak' : 'brain_win';
    }
    if (event === 'player_win' || event === 'player_win_streak') {
      this.wins = { player: this.wins.player + 1, brain: 0 };
      return this.wins.player >= 2 ? 'player_win_streak' : 'player_win';
    }
    if (event === 'draw') this.wins = { brain: 0, player: 0 };
    return event;
  }

  #start(event, data) {
    const reaction = REACTIONS[event];
    if (!reaction) return false;
    // In a match the board comes first: tapping him never holds back a remark about it.
    const tapped = this.context !== 'home' && event.startsWith('tap');
    const priority = tapped ? 1 : reaction.priority;
    const busy = this.pending ?? this.current;
    if (busy && priority < busy.priority) return false;
    this.current = null;     // cancels the older reaction, including its later steps
    this.pending = {
      event, priority, steps: reaction.steps, index: 0,
      rest: reaction.rest ?? 'NEUTRAL', wait: TIMING.reactionDelay,
      data: { streak: Math.max(this.wins.brain, this.wins.player), ...data },
      // Tapping him during a match gets a face, not a speech.
      quiet: reaction.quiet || tapped,
    };
    return true;
  }

  #step(first) {
    const [face, move, duration] = this.current.steps[this.current.index];
    this.current.left = duration;
    this.#face(face);
    this.hooks.move(move);
    if (first) this.current.onStart?.();
    // A remark stays up long enough to be read, even if you move meanwhile.
    if (first && !this.current.quiet) this.#say(this.current.event, this.current.data);
  }

  #say(event, data) {
    const bank = LINES[event];
    if (!bank) return;
    const n = this.used[event] ?? 0;
    this.used[event] = n + 1;
    this.hooks.remember?.(this.used);
    const line = bank[n % bank.length];
    if (!line) return;
    const text = line.replace(/\{(\w+)\}/g, (_, key) => data[key] ?? '');
    // Match remarks appear faster, so they are readable before your next move replaces them.
    const speakMs = Math.min(8000, Math.max(500, text.length * (this.context === 'home' ? 45 : 20)));
    this.hooks.say(text, speakMs);
  }

  #face(name) {
    this.sinceFace = 0;
    this.hooks.face(name);
  }
}
