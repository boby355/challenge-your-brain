import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildFaceSurface } from './faceSurface.js';
import { FaceExpressionManager } from './FaceExpressionManager.js';

// Where the face sits on the brain (model units). Adjust here if needed.
const FACE = { width: 0.6, height: 0.6 * 340 / 320, centerX: 0, centerY: 0.168 };

const stage = document.getElementById('stage');
const status = document.getElementById('status');
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
stage.append(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 20);
const hemi = new THREE.HemisphereLight(0xffffff, 0x554455, 2.4);
const sun = new THREE.DirectionalLight(0xffffff, 1.8);
sun.position.set(1, 2, 3);
scene.add(hemi, sun);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enablePan = false;
controls.enableDamping = true;
controls.minPolarAngle = Math.PI * 0.25;
controls.maxPolarAngle = Math.PI * 0.62;

function frame() {
  const { clientWidth: w, clientHeight: h } = stage;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  // Distance that keeps the whole character (about 0.9 x 1.1) on screen.
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const d = Math.max(0.55 / t, 0.46 / (t * camera.aspect)) + 0.35;
  camera.position.sub(controls.target).setLength(d).add(controls.target);
  controls.minDistance = d * 0.6;
  controls.maxDistance = d * 1.5;
}
camera.position.set(0, 0, 3);
new ResizeObserver(frame).observe(stage);

// Lighting presets, to check the face stays readable.
const LIGHTS = [
  { name: 'إضاءة: عادية', sky: 0xffffff, hemi: 2.4, sun: 1.8, face: 0xffffff },
  { name: 'إضاءة: خافتة', sky: 0x8890b0, hemi: 1.0, sun: 0.7, face: 0xbfc2d0 },
  { name: 'إضاءة: دافئة', sky: 0xffd2a0, hemi: 2.0, sun: 1.6, face: 0xffead4 },
];

try {
  const gltf = await new GLTFLoader().loadAsync('assets/models/brain_character.glb');
  const body = gltf.scene;
  body.rotation.y = -Math.PI / 2;     // the model's front is +X; turn it to the camera
  const character = new THREE.Group();
  character.add(body);
  const surface = buildFaceSurface(body, FACE);
  const face = await FaceExpressionManager.load('assets/stickers/expressions.json', surface);
  character.add(face.mesh);
  scene.add(character);

  buildButtons(face);
  let light = 0;
  document.getElementById('light').onclick = (e) => {
    const L = LIGHTS[(light = (light + 1) % LIGHTS.length)];
    hemi.color.set(L.sky); hemi.intensity = L.hemi; sun.intensity = L.sun;
    face.material.color.set(L.face);
    e.target.textContent = L.name;
  };
  document.getElementById('talk').onclick = () => face.talk(3000);
  document.getElementById('blink').onclick = (e) => {
    const on = (face.animator.blinking = !face.animator.blinking);
    e.target.textContent = on ? 'الرمش: يعمل' : 'الرمش: متوقف';
  };
  let moving = true;
  document.getElementById('motion').onclick = (e) => {
    moving = !moving;
    e.target.textContent = moving ? 'الحركة: تعمل' : 'الحركة: متوقفة';
  };

  const clock = new THREE.Timer();
  let time = 0;
  renderer.setAnimationLoop((stamp) => {
    clock.update(stamp);
    const dt = Math.min(clock.getDelta(), 0.1);
    if (moving) time += dt;
    // Idle motion moves the whole character, so the face can never detach.
    character.position.y = Math.sin(time * 1.8) * 0.008;
    character.rotation.z = Math.sin(time * 0.9) * 0.015;
    face.update(dt * 1000);
    controls.update();
    renderer.render(scene, camera);
  });
  status.hidden = true;
  window.game = { face, camera, controls };   // for testing from the console
} catch (error) {
  console.error(error);
  status.textContent = 'تعذر تحميل الشخصية. أعد تحميل الصفحة.';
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
