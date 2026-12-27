// The view from the chair. The player cannot move or turn it. It moves only by
// itself: one glide to a raised view for a match, and back to exactly the same
// home view afterwards.
import * as THREE from 'three';

const HOME = { eye: new THREE.Vector3(0, 0.66, 1.5), focus: new THREE.Vector3(0, 0.3, -0.6) };   // the Brain
const GAME = { eye: new THREE.Vector3(0, 2.36, 1.45), focus: new THREE.Vector3(0, 0.01, -0.31), fov: 36 };
export const GLIDE = 900;   // ms
const { clamp, degToRad, radToDeg, lerp, smoothstep } = THREE.MathUtils;

export function createSeatedCamera() {
  const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 60);
  let homeFov = 40, progress = 0, goal = 0;
  const focus = new THREE.Vector3();
  const place = () => {
    const t = smoothstep(progress, 0, 1);
    camera.position.lerpVectors(HOME.eye, GAME.eye, t);
    camera.lookAt(focus.lerpVectors(HOME.focus, GAME.focus, t));
    camera.fov = lerp(homeFov, GAME.fov, t);
    camera.updateProjectionMatrix();
  };
  camera.userData.resize = (width, height) => {
    camera.aspect = width / height;
    const tall = radToDeg(2 * Math.atan(Math.tan(degToRad(15.5)) / camera.aspect));
    homeFov = clamp(tall, 40, 66);
    place();
  };
  camera.userData.view = (name, instant = false) => {
    goal = name === 'game' ? 1 : 0;
    if (instant) { progress = goal; place(); }
  };
  // Depends on elapsed time only, so it takes as long on any phone.
  camera.userData.update = (ms) => {
    if (progress === goal) return;
    progress = goal > progress ? Math.min(goal, progress + ms / GLIDE) : Math.max(goal, progress - ms / GLIDE);
    place();
  };
  camera.userData.amount = () => smoothstep(progress, 0, 1);    // 0 home, 1 game view
  camera.userData.moving = () => progress !== goal;
  return camera;
}
