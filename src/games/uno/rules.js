// UNO rules for two players, and the only place a card ever moves. No timing, no
// drawing, no opinions: match.js decides when, this decides whether it may.
//
// Approved house rules (docs/UNO.md): no stacking, draw one card, the first
// discard is a number, Wild Draw Four may be bluffed and challenged.
export const COLORS = ['r', 'y', 'g', 'b'];
export const SIDES = ['player', 'brain'];
export const HAND = 7;
export const other = (who) => (who === 'player' ? 'brain' : 'player');

export function makeDeck() {
  const deck = [];
  const add = (color, value) => deck.push({ id: deck.length, color, value });
  for (const color of COLORS) {
    add(color, '0');
    for (const value of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'rev', 'draw2']) { add(color, value); add(color, value); }
  }
  for (let i = 0; i < 4; i++) { add(null, 'wild'); add(null, 'wild4'); }
  return deck;
}

// Small seeded generator, so any round can be replayed exactly.
export function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(cards, rng) {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

// May this card be put on the pile now? A Wild Draw Four always may: whether it
// was honest only matters if it is challenged.
export const fits = (card, top, color) => !card.color || card.color === color || card.value === top.value;

// phase: 'play' | 'drawn' (decide about the card just taken) | 'uno' (someone has
// one card and has not said so) | 'challenge' (answer a Wild Draw Four) | 'over'.
export class UnoGame {
  constructor({ seed = 1, starter = 'player' } = {}) {
    this.rng = random(seed);
    this.deck = shuffle(makeDeck(), this.rng);       // the draw pile, top at the end
    this.hands = { player: [], brain: [] };
    for (let i = 0; i < HAND; i++) for (const who of [starter, other(starter)]) this.hands[who].push(this.deck.pop());
    let at = this.deck.length - 1;
    while (!/^[0-9]$/.test(this.deck[at].value)) at--;
    this.discard = this.deck.splice(at, 1);
    this.color = this.discard[0].color;
    this.turn = starter;
    this.phase = 'play';
    this.drawnId = null;
    this.uno = null;           // { by, then } while the catch window is open
    this.pending = null;       // { by, legal } while a Wild Draw Four waits
    this.winner = null;
    this.events = [];          // what happened in the last action, for the screen and the Brain
  }

  get top() { return this.discard[this.discard.length - 1]; }

  // The cards this side may legally put down right now.
  playable(who) {
    if (who !== this.turn || (this.phase !== 'play' && this.phase !== 'drawn')) return [];
    return this.hands[who].filter((c) => (this.phase !== 'drawn' || c.id === this.drawnId) && fits(c, this.top, this.color));
  }

  // Everything one side is allowed to know. The other hand is only a number.
  viewFor(who) {
    return {
      hand: this.hands[who].map((c) => ({ ...c })),
      top: { ...this.top }, color: this.color, phase: this.phase, turn: this.turn,
      opponentCount: this.hands[other(who)].length,
      drawCount: this.deck.length,
      discard: this.discard.map((c) => ({ ...c })),
      drawnId: who === this.turn ? this.drawnId : null,
      playable: this.playable(who).map((c) => c.id),
    };
  }

  // Every action returns false and changes nothing when it is not allowed.
  play(who, id, chosen = null) {
    const card = this.playable(who).find((c) => c.id === id);
    if (!card || (!card.color && !COLORS.includes(chosen))) return false;
    this.events = [];
    const hand = this.hands[who];
    // Honest means: no card of the colour in force, judged before it changes.
    const legal = card.value !== 'wild4' || !hand.some((c) => c.color === this.color);
    hand.splice(hand.indexOf(card), 1);
    this.discard.push(card);
    this.color = card.color ?? chosen;
    this.drawnId = null;
    this.#note('play', { who, card, color: this.color });

    const then = { by: who, value: card.value, legal };
    if (!hand.length) {
      // A last Draw Two or Four still lands. It can't be challenged: with no other card it was honest.
      if (card.value === 'draw2' || card.value === 'wild4') this.#give(other(who), card.value === 'draw2' ? 2 : 4);
      this.phase = 'over';
      this.winner = who;
      this.#note('win', { who });
    } else if (hand.length === 1) {
      this.phase = 'uno';
      this.uno = { by: who, then };
    } else this.#effect(then);
    return true;
  }

  draw(who) {
    if (who !== this.turn || this.phase !== 'play') return false;
    this.events = [];
    const [card] = this.#give(who, 1, true);
    if (card && fits(card, this.top, this.color)) {
      this.phase = 'drawn';
      this.drawnId = card.id;
    } else this.#turn(other(who));
    return true;
  }

  // Keep the card just drawn.
  pass(who) {
    if (who !== this.turn || this.phase !== 'drawn') return false;
    this.events = [];
    this.#note('pass', { who });
    this.#turn(other(who));
    return true;
  }

  // «أونو!» in time.
  declare(who) {
    if (this.phase !== 'uno' || this.uno.by !== who) return false;
    this.events = [];
    this.#note('uno', { who });
    this.#closeUno();
    return true;
  }

  // The other side noticed the silence first: two cards.
  catchUno(who) {
    if (this.phase !== 'uno' || this.uno.by !== other(who)) return false;
    this.events = [];
    this.#note('caught', { who: this.uno.by });
    this.#give(this.uno.by, 2);
    this.#closeUno();
    return true;
  }

  // Nobody noticed before the next turn: no penalty.
  missUno() {
    if (this.phase !== 'uno') return false;
    this.events = [];
    this.#closeUno();
    return true;
  }

  // Answer to a Wild Draw Four, before any card is taken.
  challenge(who) {
    if (this.phase !== 'challenge' || who !== this.turn) return false;
    this.events = [];
    const { by, legal } = this.pending;
    this.pending = null;
    this.#note('challenge', { who, legal });
    if (legal) {
      this.#give(who, 6);
      this.#turn(by);
    } else {
      this.#give(by, 4);
      this.#turn(who);       // the colour chosen stays
    }
    return true;
  }

  accept(who) {
    if (this.phase !== 'challenge' || who !== this.turn) return false;
    this.events = [];
    const { by } = this.pending;
    this.pending = null;
    this.#give(who, 4);
    this.#turn(by);
    return true;
  }

  #closeUno() {
    const { then } = this.uno;
    this.uno = null;
    this.#effect(then);
  }

  // What the card does, then whose turn it is.
  #effect({ by, value, legal }) {
    const next = other(by);
    if (value === 'skip' || value === 'rev') {
      this.#note('skip', { who: next });
      this.#turn(by);
    } else if (value === 'draw2') {
      this.#give(next, 2);
      this.#turn(by);
    } else if (value === 'wild4') {
      this.pending = { by, legal };
      this.turn = next;
      this.phase = 'challenge';
    } else this.#turn(next);
  }

  #turn(who) {
    this.turn = who;
    this.phase = 'play';
    this.drawnId = null;
  }

  #give(who, count, chosen = false) {
    const got = [];
    while (got.length < count) {
      if (!this.deck.length) {
        if (this.discard.length < 2) break;            // every other card is in a hand
        this.deck = shuffle(this.discard.splice(0, this.discard.length - 1), this.rng);
        this.#note('reshuffle');
      }
      got.push(this.deck.pop());
    }
    this.hands[who].push(...got);
    this.#note('draw', { who, count: got.length, chosen });
    return got;
  }

  #note(type, data = {}) { this.events.push({ type, ...data }); }
}
