// Fixed first-person view from the chair. The player cannot move or turn it.
// The only adjustment is automatic: the field of view follows the screen shape.
import * as THREE from 'three';

const EYE = new THREE.Vector3(0, 0.66, 1.5);
const FOCUS = new THREE.Vector3(0, 0.3, -0.6);      // the Brain
const { clamp, degToRad, radToDeg } = THREE.MathUtils;

export function createSeatedCamera() {
  const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 60);
  camera.position.copy(EYE);
  camera.lookAt(FOCUS);
  camera.userData.resize = (width, height) => {
    camera.aspect = width / height;
    const tall = radToDeg(2 * Math.atan(Math.tan(degToRad(15.5)) / camera.aspect));
    camera.fov = clamp(tall, 40, 66);
    camera.updateProjectionMatrix();
  };
  return camera;
}
