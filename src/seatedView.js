// First-person view from the chair. The player never moves from the seat:
// drag to look around a little, pinch to lean in, drag on the Brain to turn it.
import * as THREE from 'three';

const EYE = new THREE.Vector3(0, 0.66, 1.5);
const FOCUS = new THREE.Vector3(0, 0.3, -0.6);      // the Brain
const YAW = THREE.MathUtils.degToRad(40);
const PITCH_UP = THREE.MathUtils.degToRad(18);
const PITCH_DOWN = THREE.MathUtils.degToRad(14);
const { clamp, degToRad, radToDeg } = THREE.MathUtils;

export class SeatedView {
  constructor(element, brain) {
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.05, 60);
    this.camera.position.copy(EYE);
    this.camera.rotation.order = 'YXZ';
    const d = FOCUS.clone().sub(EYE);
    this.basePitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
    this.yaw = 0; this.pitch = 0; this.zoom = 1; this.turn = 0;
    this.brain = brain;
    this.pointers = new Map();
    this.ray = new THREE.Raycaster();
    element.addEventListener('pointerdown', (e) => this.#down(e, element));
    element.addEventListener('pointermove', (e) => this.#move(e, element));
    for (const type of ['pointerup', 'pointercancel']) element.addEventListener(type, (e) => this.pointers.delete(e.pointerId));
    element.addEventListener('wheel', (e) => { this.#setZoom(this.zoom * (e.deltaY < 0 ? 1.08 : 0.93)); }, { passive: true });
  }

  resize(width, height) {
    this.aspect = width / height;
    this.camera.aspect = this.aspect;
    this.#setZoom(this.zoom);
  }

  // Field of view chosen so the Brain stays large on tall and wide screens.
  #setZoom(zoom) {
    this.zoom = clamp(zoom, 1, 1.6);
    const tall = radToDeg(2 * Math.atan(Math.tan(degToRad(15.5)) / this.aspect));
    const fov = clamp(tall, 40, 66);
    this.camera.fov = radToDeg(2 * Math.atan(Math.tan(degToRad(fov / 2)) / this.zoom));
    this.camera.updateProjectionMatrix();
    // The Brain never leaves the screen: it can reach the edge, not pass it.
    const halfWidth = Math.atan(Math.tan(degToRad(this.camera.fov / 2)) * this.aspect);
    this.maxYaw = Math.min(YAW, halfWidth);
    this.yaw = clamp(this.yaw, -this.maxYaw, this.maxYaw);
  }

  #down(e, element) {
    element.setPointerCapture(e.pointerId);
    const r = element.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1,
      1 - ((e.clientY - r.top) / r.height) * 2), this.camera);
    this.turningBrain = this.ray.intersectObject(this.brain, true).length > 0;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }

  #move(e, element) {
    const last = this.pointers.get(e.pointerId);
    if (!last) return;
    const now = { x: e.clientX, y: e.clientY };
    if (this.pointers.size === 2) {
      const other = [...this.pointers].find(([id]) => id !== e.pointerId)[1];
      const before = Math.hypot(last.x - other.x, last.y - other.y);
      const after = Math.hypot(now.x - other.x, now.y - other.y);
      if (before > 0) this.#setZoom(this.zoom * (after / before));
    } else {
      const dx = (now.x - last.x) / element.clientWidth, dy = (now.y - last.y) / element.clientHeight;
      if (this.turningBrain) this.turn = clamp(this.turn + dx * 4, -1.1, 1.1);
      else {
        this.yaw = clamp(this.yaw + dx * 1.4, -this.maxYaw, this.maxYaw);
        this.pitch = clamp(this.pitch + dy * 1.0, -PITCH_DOWN, PITCH_UP);
      }
    }
    this.pointers.set(e.pointerId, now);
  }

  recenter() { this.yaw = 0; this.pitch = 0; this.turn = 0; this.#setZoom(1); }

  update(dt) {
    // When the finger lifts, the Brain turns back to face the player.
    if (this.pointers.size === 0) this.turn *= Math.exp(-2.5 * dt);
    this.camera.rotation.set(this.basePitch + this.pitch, this.yaw, 0);
  }
}
