// The permanent room: the supplied GLB, coloured sky-blue / cyan in memory.
// Geometry and the file on disk are not changed.
//
// World layout used by the game (metres):
//   (0, 0, 0) is the middle of the table top, the player looks towards -Z.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const TABLE = { halfWidth: 0.51, halfLength: 0.975 };
export const FLOOR_Y = -0.98 + 0.12;

export async function loadRoom(url) {
  const gltf = await new GLTFLoader().loadAsync(url);
  let mesh;
  gltf.scene.traverse((o) => { if (o.isMesh) mesh = o; });
  paint(mesh);

  const model = gltf.scene;
  model.rotation.x = -Math.PI / 2;          // the file is Z-up
  model.position.set(-7, -0.98, 4.3);       // table top centre to the origin
  const room = new THREE.Group();
  room.rotation.y = Math.PI / 2;            // long side of the table points at the player
  room.add(model);
  return room;
}

// One colour per part of the room, multiplied with the original checker texture.
function paint(mesh) {
  const pos = mesh.geometry.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const CHECKER = 0.30;                      // average brightness of the grey texture
  const tint = (hex) => new THREE.Color(hex).multiplyScalar(1 / CHECKER);
  const floor = tint('#5fb8d6'), table = tint('#c4e9f3'), edge = tint('#35b7cc'),
    chair = tint('#2f7fc4'), low = tint('#48b4d4'), high = tint('#cdefff');
  const c = new THREE.Color();

  for (let t = 0; t < pos.count; t += 3) {
    let x = 0, y = 0, z = 0;
    for (let k = t; k < t + 3; k++) { x += pos.getX(k) / 3; y += pos.getY(k) / 3; z += pos.getZ(k) / 3; }
    const nearMiddle = y > 3.6 && y < 5.0;
    if (z <= 0.15) c.copy(floor);
    else if (nearMiddle && x > 5.9 && x < 8.1 && z < 1.0) c.copy(z > 0.9 ? table : edge);
    else if (nearMiddle && x > 4.9 && x < 9.1 && z < 1.35) c.copy(chair);
    else c.copy(low).lerp(high, THREE.MathUtils.clamp((z - 0.2) / 3.2, 0, 1));
    for (let k = t; k < t + 3; k++) colors.set([c.r, c.g, c.b], k * 3);
  }
  mesh.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  mesh.material.vertexColors = true;
  mesh.material.flatShading = true;
  mesh.material.needsUpdate = true;
}

// Open sky seen above the walls.
export function skyTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 512;
  const g = canvas.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, 512);
  sky.addColorStop(0, '#3f9be0');
  sky.addColorStop(0.42, '#9edcf7');
  sky.addColorStop(0.55, '#e4f9ff');
  sky.addColorStop(1, '#a8e4ee');
  g.fillStyle = sky;
  g.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 70; i++) {             // soft clouds, same every time
    const x = (i * 197) % 1024, y = 130 + ((i * 53) % 110), r = 18 + ((i * 29) % 34);
    const puff = g.createRadialGradient(x, y, 0, x, y, r);
    puff.addColorStop(0, 'rgba(255,255,255,0.35)');
    puff.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = puff;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.mapping = THREE.EquirectangularReflectionMapping;
  return texture;
}

// Cheap soft shadow (no shadow maps, kind to phones).
export function softShadow(width, depth, strength) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d');
  const fade = g.createRadialGradient(64, 64, 8, 64, 64, 64);
  fade.addColorStop(0, `rgba(0,35,70,${strength})`);
  fade.addColorStop(1, 'rgba(0,35,70,0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, 128, 128);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false }));
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}
