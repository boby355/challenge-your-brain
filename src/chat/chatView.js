// The chat window. It only shows messages and collects typing; it knows nothing
// about who answers or how the Brain moves.
export const MAX_LINES = 40;      // messages kept on screen

export function createChatView({ onSend, onTyping }) {
  const $ = (id) => document.getElementById(id);
  const panel = $('card-chat'), log = $('chat-log'), form = $('chat-form'), input = $('chat-input'), send = $('chat-send');
  const keyboard = navigator.virtualKeyboard;
  const visual = window.visualViewport;

  const latest = () => { log.scrollTop = log.scrollHeight; };

  // Fit the panel into what the keyboard leaves free. Only the panel changes.
  const fit = () => {
    if (panel.hidden) return;
    const top = visual ? Math.max(0, visual.offsetTop) : 0;
    const seen = visual ? visual.height : innerHeight;
    const covered = keyboard?.overlaysContent ? keyboard.boundingRect.height : 0;
    const height = Math.min(seen, innerHeight - top - covered);
    panel.style.top = `${top + 6}px`;
    panel.style.height = `${Math.max(96, height - 12)}px`;
    panel.classList.toggle('compact', height < 240);
    latest();
  };
  visual?.addEventListener('resize', fit);
  visual?.addEventListener('scroll', fit);
  keyboard?.addEventListener('geometrychange', fit);
  addEventListener('resize', fit);

  function add(role, text) {
    const line = document.createElement('p');
    line.className = `msg ${role}`;
    line.dir = 'auto';
    line.textContent = text;          // never read as HTML
    line.setAttribute('aria-label', `${role === 'player' ? 'أنت' : 'العقل'}: ${text}`);
    log.append(line);
    while (log.children.length > MAX_LINES) log.firstChild.remove();
    latest();
  }

  // Pressing «إرسال» must not take the focus, or the keyboard would close.
  for (const type of ['pointerdown', 'mousedown']) send.addEventListener(type, (e) => e.preventDefault());
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const sent = onSend(input.value);
    if (sent !== null) input.value = '';
  });
  input.addEventListener('focus', () => onTyping(true));
  input.addEventListener('blur', () => onTyping(false));

  return {
    add,
    open() {
      // Where supported (Chrome on Android) the keyboard lies over the page, so
      // nothing behind the chat is resized or pushed up.
      if (keyboard) keyboard.overlaysContent = true;
      requestAnimationFrame(fit);
    },
    close() {
      input.blur();
      if (keyboard) keyboard.overlaysContent = false;
    },
  };
}
