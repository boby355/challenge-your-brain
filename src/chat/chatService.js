// The line between the chat window and whoever answers. It keeps a short history,
// and makes sure only the answer to the newest message is ever shown.
import { normalizeResponse } from './response.js';

export const MAX_MESSAGE = 400;
export const HISTORY = 6;       // messages handed to the provider; not saved anywhere

export class ChatService {
  // play(response) shows an answer on the Brain; stop() cancels the one before.
  constructor({ provider, expressions, play, stop }) {
    Object.assign(this, { provider, expressions, play, stop });
    this.history = [];
    this.sequence = 0;
    this.abort = null;
  }

  // Returns the text that was sent, or null if there was nothing to send.
  send(text) {
    const message = String(text).trim().slice(0, MAX_MESSAGE);
    if (!message) return null;
    this.cancel();
    const id = this.sequence;
    const abort = this.abort = new AbortController();
    const context = { history: this.history.slice(-HISTORY), signal: abort.signal };
    this.#remember('player', message);
    const show = (raw) => {
      if (id !== this.sequence) return;       // a newer message or a closed window
      const response = normalizeResponse(raw, this.expressions);
      if (response) this.play({ ...response, move: raw.move }, () => this.#remember('brain', response.reply));
    };
    const answer = this.provider.reply(message, context);
    // The local provider answers at once; an AI provider will return a promise.
    if (answer?.then) answer.then(show, () => {});
    else show(answer);
    return message;
  }

  cancel() {
    this.sequence++;
    this.abort?.abort();
    this.stop();
  }

  #remember(role, text) {
    this.history.push({ role, text });
    if (this.history.length > HISTORY) this.history.shift();
  }
}
