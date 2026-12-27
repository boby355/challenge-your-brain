// Landscape is required. Portrait shows a rotate message and pauses the game.
// The full screen switch (in Settings, and a button on the rotate screen) also locks landscape where the browser allows it.
export function setupDisplay() {
  const portrait = matchMedia('(orientation: portrait)');
  const rotate = document.getElementById('rotate');
  const notice = document.getElementById('notice');
  const setting = document.getElementById('full-setting');
  const rotateButton = rotate.querySelector('button');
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

  // The switch shows the real state, also after leaving with the phone's back button.
  const sync = () => {
    setting.setAttribute('aria-checked', String(active()));
    rotateButton.textContent = active() ? 'إنهاء ملء الشاشة' : 'ملء الشاشة';
  };
  document.addEventListener('fullscreenchange', sync);
  document.addEventListener('webkitfullscreenchange', sync);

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
  // Browsers without full screen (such as Safari on iPhone): the switch says so.
  setting.disabled = !supported;
  document.getElementById('full-unsupported').hidden = supported;
  rotateButton.hidden = !supported;
  for (const b of [setting, rotateButton]) b.addEventListener('click', toggle);
  sync();
  return state;
}
