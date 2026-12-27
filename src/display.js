// Landscape is required. Portrait shows a rotate message and pauses the game.
// The full screen button also locks landscape where the browser allows it.
export function setupDisplay() {
  const portrait = matchMedia('(orientation: portrait)');
  const rotate = document.getElementById('rotate');
  const notice = document.getElementById('notice');
  const buttons = [...document.querySelectorAll('[data-fullscreen]')];
  const root = document.documentElement;
  const request = root.requestFullscreen ?? root.webkitRequestFullscreen;
  const exit = document.exitFullscreen ?? document.webkitExitFullscreen;
  const supported = Boolean(request && (document.fullscreenEnabled ?? document.webkitFullscreenEnabled));
  const active = () => Boolean(document.fullscreenElement ?? document.webkitFullscreenElement);

  const state = { paused: false };
  const orient = () => {
    state.paused = portrait.matches;
    rotate.hidden = !state.paused;
    for (const el of document.querySelectorAll('[data-game]')) el.inert = state.paused;
  };
  portrait.addEventListener('change', orient);
  orient();

  let timer;
  const tell = (text) => {
    notice.textContent = text;
    notice.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => { notice.hidden = true; }, 4000);
  };

  const label = () => {
    for (const b of buttons) b.textContent = active() ? 'إنهاء ملء الشاشة' : 'ملء الشاشة';
  };
  document.addEventListener('fullscreenchange', label);
  document.addEventListener('webkitfullscreenchange', label);

  const toggle = async () => {
    try {
      if (active()) return void await exit.call(document);
      await request.call(root, { navigationUI: 'hide' });
    } catch {
      tell('تعذّر ملء الشاشة في هذا المتصفح. يمكنك اللعب كالمعتاد.');
      return;
    }
    try { await screen.orientation.lock('landscape'); } catch { /* not every device can */ }
  };
  // Browsers without full screen (such as Safari on iPhone) get no button.
  for (const b of buttons) {
    b.hidden = !supported;
    b.addEventListener('click', toggle);
  }
  label();
  return state;
}
