// Which card is open: none (home), 'brain' or 'games'.
// The browser history holds one entry while a card is open, so Android's back
// button closes the card instead of leaving the game.
export class Screens {
  constructor(history, onChange) {
    this.history = history;
    this.onChange = onChange;
    this.current = null;
    this.leaving = false;     // we asked the browser to go back and it has not yet
  }

  open(name) {
    if (name === this.current) return false;
    if (!this.leaving) {
      if (this.current) this.history.replaceState({ card: name }, '');
      else this.history.pushState({ card: name }, '');
    }
    this.#show(name);
    return true;
  }

  close() {
    if (!this.current) return;
    this.#show(null);
    this.leaving = true;
    this.history.back();
  }

  // Call on 'popstate'.
  popped() {
    if (this.leaving) {
      this.leaving = false;
      if (this.current) this.history.pushState({ card: this.current }, '');   // reopened meanwhile
    } else if (this.current) this.#show(null);
  }

  #show(name) {
    this.current = name;
    this.onChange(name);
  }
}
