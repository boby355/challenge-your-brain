// The Brain's text bubble. Text appears gradually; tap it to see it all at once.
export class SpeechBubble {
  constructor(element, { onStart, onFull }) {
    this.el = element;
    this.onStart = onStart;
    this.onFull = onFull;
    this.left = 0;
    element.addEventListener('pointerup', () => this.showAll());
  }

  say(text, speakMs) {
    this.text = [...text];
    this.speakMs = speakMs;
    this.time = 0;
    this.shown = -1;
    this.left = speakMs + 2500 + text.length * 25;   // time to read it
    this.el.setAttribute('aria-label', text);
    this.el.hidden = false;
    // Reserve the final size now, so the bubble does not jump while typing.
    this.el.innerHTML = '<span></span><span class="ghost"></span>';
    this.update(0);
    this.onStart(speakMs);
  }

  hide() {
    this.el.hidden = true;
  }

  showAll() {
    if (!this.text || this.time >= this.speakMs) return;
    this.time = this.speakMs;
    this.onFull();
    this.update(0);
  }

  update(dt) {
    if (this.el.hidden) return;
    this.time += dt;
    this.left -= dt;
    if (this.left <= 0) { this.el.hidden = true; return; }
    const count = Math.min(this.text.length, Math.ceil((this.time / this.speakMs) * this.text.length));
    if (count === this.shown) return;
    this.shown = count;
    const [done, ghost] = this.el.children;
    done.textContent = this.text.slice(0, count).join('');
    ghost.textContent = this.text.slice(count).join('');
  }
}
