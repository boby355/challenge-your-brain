import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildFaceSurface } from './faceSurface.js';
import { FaceExpressionManager } from './FaceExpressionManager.js';
import { loadRoom, skyTexture, softShadow, TABLE, FLOOR_Y } from './room.js';
import { SeatedView } from './seatedView.js';

// Where the face sits on the brain (model units). Adjust here if needed.
const FACE = { width: 0.6, height: 0.6 * 340 / 320, centerX: 0, centerY: 0.168 };
// The Brain stands near the far end of the table.
const BRAIN = { scale: 0.74, z: -0.62, halfHeight: 0.4853 };

const stage = document.getElementById('stage');
const status = document.getElementById('status');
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

// Lighting presets, to check the face stays readable.
const LIGHTS = [
  { name: 'إضاءة: نهار', sky: 0xe8f8ff, hemi: 2.1, sun: 1.4, face: 0xffffff },
  { name: 'إضاءة: مساء', sky: 0xa6b8e8, hemi: 1.3, sun: 0.8, face: 0xd2d8ea },
  { name: 'إضاءة: دافئة', sky: 0xffe2bd, hemi: 1.9, sun: 1.5, face: 0xfff0dc },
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
  character.position.set(0, feet, BRAIN.z);
  scene.add(character);

  const brainShadow = softShadow(0.75, 0.45, 0.5);
  brainShadow.position.set(0, 0.002, BRAIN.z + 0.02);
  const tableShadow = softShadow(TABLE.halfWidth * 4, TABLE.halfLength * 3, 0.4);
  tableShadow.position.y = FLOOR_Y + 0.008;
  scene.add(brainShadow, tableShadow);

  const view = new SeatedView(renderer.domElement, character);
  const resize = () => {
    renderer.setSize(stage.clientWidth, stage.clientHeight);
    view.resize(stage.clientWidth, stage.clientHeight);
  };
  new ResizeObserver(resize).observe(stage);
  resize();

  buildButtons(face);
  const panel = document.getElementById('panel');
  const toggle = document.getElementById('toggle');
  toggle.onclick = () => {
    panel.hidden = !panel.hidden;
    toggle.setAttribute('aria-expanded', !panel.hidden);
  };
  document.getElementById('recenter').onclick = () => view.recenter();
  document.getElementById('talk').onclick = () => face.talk(3000);
  document.getElementById('blink').onclick = (e) => {
    const on = (face.animator.blinking = !face.animator.blinking);
    e.target.textContent = on ? 'الرمش: يعمل' : 'الرمش: متوقف';
  };
  let light = 0;
  document.getElementById('light').onclick = (e) => {
    const L = LIGHTS[(light = (light + 1) % LIGHTS.length)];
    hemi.color.set(L.sky); hemi.intensity = L.hemi; sun.intensity = L.sun;
    face.material.color.set(L.face);
    e.target.textContent = L.name;
  };
  let moving = true;
  document.getElementById('motion').onclick = (e) => {
    moving = !moving;
    e.target.textContent = moving ? 'الحركة: تعمل' : 'الحركة: متوقفة';
  };

  const clock = new THREE.Timer();
  clock.connect(document);            // no time jump after switching apps
  let time = 0;
  renderer.setAnimationLoop(() => {
    clock.update();
    const dt = Math.min(clock.getDelta(), 0.1);
    if (moving) time += dt;
    // Idle motion moves the whole character, so the face can never detach.
    character.position.y = feet + Math.abs(Math.sin(time * 1.8)) * 0.008;
    character.rotation.set(0, view.turn, Math.sin(time * 0.9) * 0.015);
    face.update(dt * 1000);
    view.update(dt);
    renderer.render(scene, view.camera);
  });
  status.hidden = true;
  window.game = { face, view, character, camera: view.camera };   // for testing from the console
} catch (error) {
  console.error(error);
  status.textContent = 'تعذر تحميل الغرفة. أعد تحميل الصفحة.';
}

function buildButtons(face) {
  const panel = document.getElementById('faces');
  const buttons = new Map();
  for (const [name, e] of Object.entries(face.config.expressions)) {
    const b = document.createElement('button');
    b.textContent = e.label;
    b.title = name;
    b.onclick = () => (e.duration ? face.react(name) : (face.reset(), face.setMood(name)));
    panel.append(b);
    buttons.set(name, b);
  }
  const mark = (current) => buttons.forEach((b, name) => b.setAttribute('aria-pressed', name === current));
  face.onChange(mark);
  mark(face.state.current);
}
