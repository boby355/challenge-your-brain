import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildFaceSurface } from './faceSurface.js';
import { FaceExpressionManager } from './FaceExpressionManager.js';
import { loadRoom, skyTexture, softShadow, TABLE, FLOOR_Y } from './room.js';
import { createSeatedCamera } from './seatedCamera.js';
import { BrainBehavior } from './behavior/BrainBehavior.js';
import { BrainMotion } from './brainMotion.js';
import { SpeechBubble } from './speechBubble.js';
import { setupCards } from './cards.js';
import { setupDisplay } from './display.js';
import { Match } from './games/tictactoe/match.js';
import { createBoardView } from './games/tictactoe/view.js';
import { createPanel } from './games/tictactoe/panel.js';
import { createUno } from './games/uno/index.js';
import { ChatService } from './chat/chatService.js';
import { LocalProvider } from './chat/localProvider.js';
import { createChatView } from './chat/chatView.js';

// Where the face sits on the brain (model units). Adjust here if needed.
const FACE = { width: 0.6, height: 0.6 * 340 / 320, centerX: 0, centerY: 0.168 };
// The Brain stands near the far end of the table.
const BRAIN = { scale: 0.74, z: -0.62, halfHeight: 0.4853 };
// In the raised game view he leans back to look up at the player, or the folds
// on top would hide his mouth.
const LOOK_UP = -0.62;
// He also steps back and draws in a little, so no movement of his reaches the board.
const GAME_BACK = 0.2, GAME_SHRINK = 0.12;

const stage = document.getElementById('stage');
const status = document.getElementById('status');
// Rotate screen and full screen button work from the start, even while loading.
const display = setupDisplay();
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
stage.append(renderer.domElement);

const scene = new THREE.Scene();
scene.background = skyTexture();
scene.fog = new THREE.Fog(0xbfeaf5, 6, 20);
const hemi = new THREE.HemisphereLight(0xe8f8ff, 0x5a93a8, 2.1);
const sun = new THREE.DirectionalLight(0xfff6ea, 1.4);
sun.position.set(1.5, 3, 2);
scene.add(hemi, sun);

// Lighting presets (developer mode), to check the face stays readable.
const LIGHTS = [
  { sky: 0xe8f8ff, hemi: 2.1, sun: 1.4, face: 0xffffff },
  { sky: 0xa6b8e8, hemi: 1.3, sun: 0.8, face: 0xd2d8ea },
  { sky: 0xffe2bd, hemi: 1.9, sun: 1.5, face: 0xfff0dc },
];

try {
  const [room, gltf] = await Promise.all([
    loadRoom('assets/models/room.glb'),
    new GLTFLoader().loadAsync('assets/models/brain_character.glb'),
  ]);
  scene.add(room);

  const body = gltf.scene;
  body.rotation.y = -Math.PI / 2;     // the model's front is +X; turn it to the player
  const character = new THREE.Group();
  character.add(body);
  const surface = buildFaceSurface(body, FACE);   // built before scaling
  const face = await FaceExpressionManager.load('assets/stickers/expressions.json', surface);
  character.add(face.mesh);
  character.scale.setScalar(BRAIN.scale);
  const feet = BRAIN.halfHeight * BRAIN.scale;
  character.position.y = feet;
  // Movements pivot at the feet, on the Brain's fixed place at the far end.
  const brain = new THREE.Group();
  brain.position.set(0, 0, BRAIN.z);
  brain.add(character);
  scene.add(brain);

  const brainShadow = softShadow(0.75, 0.45, 0.5);
  brainShadow.position.set(0, 0.002, BRAIN.z + 0.02);
  const tableShadow = softShadow(TABLE.halfWidth * 4, TABLE.halfLength * 3, 0.4);
  tableShadow.position.y = FLOOR_Y + 0.008;
  scene.add(brainShadow, tableShadow);

  const camera = createSeatedCamera();
  // While typing, a keyboard may shrink the page. The picture must not follow it,
  // or the seated view would change, so it keeps its size until typing ends.
  let typing = false;
  const drawn = { width: 0, height: 0 };
  const resize = () => {
    if (typing && stage.clientWidth === drawn.width && stage.clientHeight < drawn.height) return;
    drawn.width = stage.clientWidth;
    drawn.height = stage.clientHeight;
    renderer.setSize(stage.clientWidth, stage.clientHeight);
    camera.userData.resize(stage.clientWidth, stage.clientHeight);
  };
  new ResizeObserver(resize).observe(stage);
  resize();

  const motion = new BrainMotion();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) motion.scale = 0.25;
  const bubble = new SpeechBubble(document.getElementById('bubble'), {
    onStart: (ms) => face.talk(ms),
    onFull: () => face.stopTalking(),
  });
  // Which remarks were already said, so the next visit starts with new ones.
  let said = {};
  try { said = JSON.parse(localStorage.getItem('said')) ?? {}; } catch { /* private mode */ }
  const behavior = new BrainBehavior({
    remember: (used) => { try { localStorage.setItem('said', JSON.stringify(used)); } catch { /* not saved */ } },
    face: (name) => { face.reset(); face.setMood(name); document.body.dataset.face = name; },
    say: (text, ms) => bubble.say(text, ms),
    move: (name) => motion.play(name),
  }, said);

  // Tic-Tac-Toe. The match decides; the view, the panel and the Brain follow.
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const board = createBoardView({ reducedMotion });
  scene.add(board.group);
  let cards = null, ticPanel = null;
  const emit = (event) => {
    if (event === 'match_start') { behavior.reset(); bubble.hide(); behavior.context = 'match'; }
    behavior.emit(event);
  };
  const match = new Match({
    emit,
    changed: (m, cell) => {
      behavior.context = m.phase === 'idle' ? 'home' : m.phase === 'player' ? 'turn' : 'match';
      board.sync(m);
      ticPanel?.render();
      if (cell !== null && m.board[cell] === 'O') motion.play('lean');
    },
  });
  ticPanel = createPanel(match);
  const uno = createUno({ scene, camera, canvas: renderer.domElement, behavior, emit, reducedMotion,
    active: () => cards?.screens.current === 'match', screens: { open: (name) => cards.screens.open(name) } });
  const games = {
    tictactoe: { panel: document.getElementById('card-match'), start: () => match.newRound(), stop: () => match.stop(),
      get over() { return match.phase === 'over'; } },
    uno: { panel: document.getElementById('card-uno'), start: uno.start, stop: uno.stop, get over() { return uno.over; } },
  };

  // Chat. playBrainResponse is the one way an answer reaches the Brain, wherever
  // it was written.
  let view = null;
  const playBrainResponse = (response, shown) => behavior.respond(response, () => {
    view.add('brain', response.reply);
    face.talk(response.speak_duration_ms);
    shown?.();
  });
  const chat = new ChatService({
    provider: new LocalProvider(),
    expressions: Object.keys(face.config.expressions),
    play: playBrainResponse,
    stop: () => face.stopTalking(),
  });
  view = createChatView({
    onSend: (text) => {
      const sent = chat.send(text);
      if (sent !== null) view.add('player', sent);
      return sent;
    },
    onTyping: (on) => { typing = on; if (!on) resize(); },
  });
  const onChat = (on) => {
    if (!on) chat.cancel();
    behavior.reset();
    bubble.hide();
    face.stopTalking();
    behavior.context = on ? 'chat' : 'home';
    if (on) view.open();
    else view.close();
  };

  // Chess under development (stage 3): loaded only at this address.
  let chessPlay = null;
  if (new URLSearchParams(location.search).has('chess-play')) {
    const { createChessPlay } = await import('./games/chess/play.js');
    chessPlay = createChessPlay({ scene, camera, renderer, brain, character, face, shadow: brainShadow, feet,
      brainScale: BRAIN.scale, brainZ: BRAIN.z, reducedMotion, behavior, motion,
      quiet: () => { behavior.reset(); bubble.hide(); },
      active: () => cards?.screens.current === 'match' });
    games.chess = chessPlay.game;
    window.chessPlay = chessPlay;
  }

  cards = setupCards({ behavior, games, onChat, onMatch: (on, id) => {
    // Chess brings its own view; the other games share the raised one.
    camera.userData.view(on && id !== 'chess' ? 'game' : 'home', reducedMotion);
    document.body.toggleAttribute('data-match', on);
    if (on) document.body.dataset.playing = id;
    else delete document.body.dataset.playing;
    if (!on) { behavior.reset(); bubble.hide(); }
  } });

  // The table top, as a target only: it is part of the room mesh.
  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(TABLE.halfWidth * 2, 0.08, TABLE.halfLength * 2));
  tableTop.position.y = -0.04;
  tableTop.updateMatrixWorld();

  // Tapping the Brain or the table. Neither can be dragged, turned or moved.
  const ray = new THREE.Raycaster();
  let press = null;
  addEventListener('pointerdown', () => behavior.activity());
  addEventListener('keydown', () => behavior.activity());
  renderer.domElement.addEventListener('pointerdown', (e) => {
    press = e.isPrimary ? { x: e.clientX, y: e.clientY, moved: false } : null;
  });
  renderer.domElement.addEventListener('pointermove', (e) => {
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 12) press.moved = true;
  });
  // 'click' rather than 'pointerup', so the same tap cannot also press a card that just appeared.
  renderer.domElement.addEventListener('click', (e) => {
    if (!press || press.moved) return;
    const r = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1,
      1 - ((e.clientY - r.top) / r.height) * 2), camera);
    if (chess) return chess.tap(ray);
    if (cards.playing === 'chess') {
      if (cards.screens.current === 'match') chessPlay.tap(ray);
      else if (cards.screens.current === 'settings') cards.close();
    } else if (cards.playing) {
      const cell = cards.playing === 'tictactoe' ? board.pick(ray) : null;
      // The board only listens once the camera has arrived and no question is open.
      if (cell !== null && cards.screens.current === 'match' && !camera.userData.moving()) match.tap(cell);
      else if (cell === null && ray.intersectObject(brain, true).length) behavior.emit('tap');
      else if (cards.playing === 'uno' && cards.screens.current === 'match' && uno.pickPile(ray)) uno.draw();
      if (['settings', 'colors', 'help'].includes(cards.screens.current)) cards.close();
    } else if (cards.screens.current === 'chat') {
      // Only the chat's own button leaves it; a touch on him gets a look.
      if (ray.intersectObject(brain, true).length) behavior.emit('tap');
    } else if (ray.intersectObject(brain, true).length) {
      behavior.emit('tap');
      cards.openBrain();
    } else if (ray.intersectObject(tableTop).length) cards.openGames();
    else cards.close();
  });

  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (hiddenAt) { behavior.playerAway(Date.now() - hiddenAt); hiddenAt = 0; }
  });

  if (new URLSearchParams(location.search).has('debug')) {
    let light = 0;
    const lights = { next: () => {
      const L = LIGHTS[(light = (light + 1) % LIGHTS.length)];
      hemi.color.set(L.sky); hemi.intensity = L.hemi; sun.intensity = L.sun;
      face.material.color.set(L.face);
    } };
    const { openDebug } = await import('./debug.js');
    openDebug({ face, behavior, bubble, motion, lights, renderer, game: { face, behavior, camera, brain, character, motion, cards, match, board, uno } });
  }

  // Hidden chess layout preview (stage 2): loaded only at this address.
  let chess = null;
  if (new URLSearchParams(location.search).has('chess-preview')) {
    const { createChessPreview } = await import('./games/chess/preview.js');
    chess = createChessPreview({ scene, camera, renderer, brain, character, face, behavior, shadow: brainShadow, feet,
      brainScale: BRAIN.scale, brainZ: BRAIN.z, reducedMotion });
    window.chessPreview = chess;
  }

  const clock = new THREE.Timer();
  clock.connect(document);            // no time jump after switching apps
  let arrived = false;
  renderer.setAnimationLoop(() => {
    clock.update();
    if (display.paused) return;          // behind the rotate screen nothing happens
    if (!arrived && !chess) {
      arrived = true;
      behavior.emit('arrive');           // greet only once the player can see it
    }
    const ms = Math.min(clock.getDelta(), 0.5) * 1000;   // waiting time stays honest on slow phones
    behavior.update(ms);
    if (!chess) bubble.update(ms);
    face.update(Math.min(ms, 100));
    camera.userData.update(Math.min(ms, 100));
    if (cards.screens.current === 'match') match.update(ms);
    board.update(Math.min(ms, 100));
    uno.update(Math.min(ms, 100), cards.screens.current === 'match');
    const pose = motion.update(Math.min(ms, 100));
    const up = camera.userData.amount();
    character.rotation.x = LOOK_UP * up;
    const size = 1 - GAME_SHRINK * up;
    character.scale.setScalar(BRAIN.scale * size);
    character.position.set(0, feet * size * Math.cos(LOOK_UP * up), -GAME_BACK * up);   // feet stay on the table
    brainShadow.position.z = BRAIN.z + 0.02 - 0.04 * up;
    brain.position.set(0, pose.y, BRAIN.z + pose.z);
    brain.rotation.set(pose.rx, pose.ry, pose.rz);
    brain.scale.set(2 - pose.sy, pose.sy, 2 - pose.sy);
    chess?.update(Math.min(ms, 100), pose);
    chessPlay?.update(Math.min(ms, 100), cards.screens.current === 'match', pose);
    renderer.render(scene, camera);
  });
  document.getElementById('hint').hidden = false;
  document.getElementById('chat-open').hidden = false;
  status.hidden = true;
} catch (error) {
  console.error(error);
  status.textContent = 'تعذر تحميل الغرفة. أعد تحميل الصفحة.';
}
