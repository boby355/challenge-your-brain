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

// Blinking and talking. They only swap the eyes or mouth of the current face.
export class FaceAnimator {
  constructor(random = Math.random) {
    this.random = random;
    this.blinking = true;       // can be switched off
    this.time = 0;
    this.talkLeft = 0;
    this.nextBlink = this.#pause();
  }

  talk(ms) { this.talkLeft = ms; this.talkTime = 0; }
  stopTalking() { this.talkLeft = 0; }
  get talking() { return this.talkLeft > 0; }

  // Returns which frame to show: null, 'blink', 'talk' or 'blink_talk'.
  update(dt, canBlink = true) {
    this.time += dt;
    let closed = false;
    if (this.time >= this.nextBlink) {
      closed = this.blinking && canBlink;
      if (this.time >= this.nextBlink + BLINK) { this.time = 0; this.nextBlink = this.#pause(); closed = false; }
    }
    let open = false;
    if (this.talkLeft > 0) {
      this.talkLeft -= dt;
      this.talkTime += dt;
      open = this.talkLeft > 0 && Math.floor(this.talkTime / SYLLABLE) % 2 === 0;
    }
    if (closed && open) return 'blink_talk';
    return closed ? 'blink' : open ? 'talk' : null;
  }

  #pause() { return 2500 + this.random() * 3000; }
}
const BLINK = 140;      // ms the eyes stay closed
const SYLLABLE = 140;   // ms per mouth open / closed
