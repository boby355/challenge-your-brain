// Decides WHICH face to show. No rendering here, so it can be tested on its own.
//  setMood(name)  lasting state (thinking, angry...). Stays until changed.
//  react(name)    short reaction, then the face returns to the mood.
// Nothing changes by itself or at random: every change comes from a call.
export class ExpressionState {
  constructor(config, onChange, timers = globalThis) {
    this.config = config;
    this.onChange = onChange;
    this.timers = timers;
    this.mood = config.default;
    this.reaction = null;
    this.current = config.default;
  }

  has(name) { return Object.hasOwn(this.config.expressions, name); }

  setMood(name) {
    if (!this.has(name)) return false;          // unsupported states are ignored
    this.mood = name;
    this.#emit();
    return true;
  }

  react(name, duration) {
    if (!this.has(name)) return false;
    const { priority, duration: own } = this.config.expressions[name];
    if (this.reaction && priority < this.reaction.priority) return false;
    this.#stopReaction();
    const id = this.timers.setTimeout(() => { this.reaction = null; this.#emit(); }, duration ?? own ?? 2000);
    this.reaction = { name, priority, id };
    this.#emit();
    return true;
  }

  reset() {
    this.#stopReaction();
    this.mood = this.config.default;
    this.#emit();
  }

  #stopReaction() {
    if (this.reaction) this.timers.clearTimeout(this.reaction.id);
    this.reaction = null;
  }

  #emit() {
    const next = this.reaction?.name ?? this.mood;
    if (next === this.current) return;
    this.current = next;
    this.onChange(next);
  }
}
