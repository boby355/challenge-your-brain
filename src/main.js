import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildFaceSurface } from './faceSurface.js';
import { FaceExpressionManager } from './FaceExpressionManager.js';
import { loadRoom, skyTexture, softShadow, TABLE, FLOOR_Y } from './room.js';
import { createSeatedCamera } from './seatedCamera.js';
import { BrainBehavior } from './behavior/BrainBehavior.js';
import { BrainMotion } from './brainMotion.js';
import { SpeechBubble } from './speechBubble.js';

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
  const bubbleElement = document.getElementById('bubble');
  const resize = () => {
    renderer.setSize(stage.clientWidth, stage.clientHeight);
    camera.userData.resize(stage.clientWidth, stage.clientHeight);
    // The bubble ends just above the Brain's head, so it never covers the face.
    camera.updateMatrixWorld();
    const head = new THREE.Vector3(0, feet * 2 + 0.06, BRAIN.z).project(camera);
    document.documentElement.style.setProperty('--head', `${((1 - head.y) / 2) * stage.clientHeight}px`);
  };
  new ResizeObserver(resize).observe(stage);
  resize();

  const motion = new BrainMotion();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) motion.scale = 0.25;
  const bubble = new SpeechBubble(bubbleElement, {
    onStart: (ms) => face.talk(ms),
    onFull: () => face.stopTalking(),
  });
  const behavior = new BrainBehavior({
    face: (name) => { face.reset(); face.setMood(name); document.body.dataset.face = name; },
    say: (text, ms) => bubble.say(text, ms),
    move: (name) => motion.play(name),
  });

  // Tapping the Brain gets a reaction. It cannot be dragged, turned or moved.
  const ray = new THREE.Raycaster();
  let press = null;
  addEventListener('pointerdown', () => behavior.activity());
  addEventListener('keydown', () => behavior.activity());
  renderer.domElement.addEventListener('pointerdown', (e) => { press = { x: e.clientX, y: e.clientY }; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!press || Math.hypot(e.clientX - press.x, e.clientY - press.y) > 12) return;
    const r = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1,
      1 - ((e.clientY - r.top) / r.height) * 2), camera);
    if (ray.intersectObject(brain, true).length) behavior.emit('tap');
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
    openDebug({ face, behavior, bubble, motion, lights, game: { face, behavior, camera, brain, character, motion } });
  }

  const clock = new THREE.Timer();
  clock.connect(document);            // no time jump after switching apps
  behavior.emit('arrive');
  renderer.setAnimationLoop(() => {
    clock.update();
    const ms = Math.min(clock.getDelta(), 0.5) * 1000;   // waiting time stays honest on slow phones
    behavior.update(ms);
    bubble.update(ms);
    face.update(Math.min(ms, 100));
    const pose = motion.update(Math.min(ms, 100));
    character.position.set(0, feet, 0);
    brain.position.set(0, pose.y, BRAIN.z + pose.z);
    brain.rotation.set(pose.rx, pose.ry, pose.rz);
    brain.scale.set(2 - pose.sy, pose.sy, 2 - pose.sy);
    renderer.render(scene, camera);
  });
  status.hidden = true;
} catch (error) {
  console.error(error);
  status.textContent = 'تعذر تحميل الغرفة. أعد تحميل الصفحة.';
}
