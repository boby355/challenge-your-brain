// How the Brain plays. It is handed only its own view (viewFor('brain')): its
// cards, the pile, and how many cards you hold. Never your cards.
import { COLORS } from './rules.js';

const ATTACK = ['wild4', 'draw2', 'skip', 'rev'];

// The colour he holds most of; a fixed order breaks ties.
export function bestColor(hand) {
  const count = (color) => hand.filter((c) => c.color === color).length;
  return COLORS.reduce((best, color) => (count(color) > count(best) ? color : best), COLORS[0]);
}

export class Opponent {
  constructor() {
    this.calls = 0;          // every third time he forgets to say «أونو»
  }

  // The card to play, or null to draw (or to keep the card just drawn).
  choose(view) {
    let cards = view.hand.filter((c) => view.playable.includes(c.id));
    // He never bluffs: a Wild Draw Four only without the colour in force.
    if (view.hand.some((c) => c.color === view.color)) cards = cards.filter((c) => c.value !== 'wild4');
    if (!cards.length) return null;
    const press = view.opponentCount <= 2;
    const weight = (card) => {
      const same = view.hand.filter((c) => c.color && c.color === card.color).length;
      if (!card.color) return press && card.value === 'wild4' ? 100 : card.value === 'wild' ? 2 : 1;
      return 10 + same * 3 + (ATTACK.includes(card.value) ? (press ? 60 : 1) : 4);
    };
    const card = cards.reduce((best, c) => (weight(c) > weight(best) ? c : best));
    return { id: card.id, color: card.color ? null : bestColor(view.hand.filter((c) => c.id !== card.id)) };
  }

  // He judges by what anyone can see: the more cards you hold, the likelier a bluff.
  challenges(view) { return view.opponentCount >= 5; }

  remembersUno() { return ++this.calls % 3 !== 0; }
}
