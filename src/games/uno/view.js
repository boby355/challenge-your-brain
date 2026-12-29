// The cards on the table: the draw pile, the discard pile with the colour in
// force, and the Brain's hand face down in front of him. It draws what the stage
// tells it to, and decides nothing.
import * as THREE from 'three';
import { cardCanvas, faceKey, HEX } from './art.js';

export const SIZE = { width: 0.2, height: 0.3 };       // metres
export const PLACE = { draw: [-0.17, -0.02], discard: [0.13, -0.02], brain: [0, -0.42] };   // x, z
const TOP = 1.15;                                       // the card to match is the one to read

export function createTableView({ camera, canvas }) {
  const group = new THREE.Group();
  group.visible = false;
  const textures = new Map();
  const material = (card) => {
    const key = faceKey(card);
    if (!textures.has(key)) {
      const texture = new THREE.CanvasTexture(cardCanvas(card));
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      textures.set(key, new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false }));
    }
    return textures.get(key);
  };
  const shape = new THREE.PlaneGeometry(SIZE.width, SIZE.height).rotateX(-Math.PI / 2);
  const flat = (card, [x, z], y) => {
    const mesh = new THREE.Mesh(shape, material(card));
    mesh.position.set(x, y, z);
    return mesh;
  };

  const marker = new THREE.Mesh(new THREE.BoxGeometry(SIZE.width + 0.07, 0.01, SIZE.height + 0.07),
    new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }));
  marker.position.set(PLACE.discard[0], 0.008, PLACE.discard[1]);
  marker.scale.set(1.12, 1, 1.12);
  const pile = new THREE.Mesh(new THREE.BoxGeometry(SIZE.width, 1, SIZE.height), new THREE.MeshLambertMaterial({ color: '#e8fbff' }));
  const back = flat(null, PLACE.draw, 0);
  const under = flat(null, PLACE.discard, 0.016);
  under.rotation.y = 0.18;
  under.scale.setScalar(TOP);
  const top = flat(null, PLACE.discard, 0.02);
  top.scale.setScalar(TOP);
  const hand = new THREE.Group();
  group.add(marker, pile, back, under, top, hand);

  const slot = (i, count) => {
    const step = Math.min(0.11, 0.7 / Math.max(1, count - 1));
    return { x: (i - (count - 1) / 2) * step, y: 0.012 + i * 0.0006, z: PLACE.brain[1] };
  };

  // Where a card lying at (x, y, z) appears on the screen.
  const point = new THREE.Vector3();
  function rect(x, y, z, scale = 1) {
    camera.updateMatrixWorld();
    const box = canvas.getBoundingClientRect();
    const xs = [], ys = [];
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      point.set(x + (dx * SIZE.width * scale) / 2, y, z + (dz * SIZE.height * scale) / 2).project(camera);
      xs.push(box.left + ((point.x + 1) / 2) * box.width);
      ys.push(box.top + ((1 - point.y) / 2) * box.height);
    }
    const left = Math.min(...xs), up = Math.min(...ys);
    return { x: left, y: up, w: Math.max(...xs) - left, h: Math.max(...ys) - up };
  }

  return {
    group,
    pile: () => rect(PLACE.draw[0], pile.scale.y, PLACE.draw[1]),
    discard: () => rect(PLACE.discard[0], 0.02, PLACE.discard[1], TOP),
    brain: (i, count) => { const s = slot(i, count); return rect(s.x, s.y, s.z); },
    pickPile: (raycaster) => group.visible && raycaster.intersectObjects([pile, back]).length > 0,
    draw(shown) {
      group.visible = Boolean(shown);
      if (!shown) return;
      const height = 0.008 + shown.deck * 0.0005;
      pile.scale.y = height;
      pile.position.set(PLACE.draw[0], height / 2, PLACE.draw[1]);
      back.position.y = height + 0.002;
      marker.material.color.set(HEX[shown.color]);
      under.visible = Boolean(shown.under);
      if (shown.under) under.material = material(shown.under);
      top.material = material(shown.top);

      while (hand.children.length > shown.brain) hand.remove(hand.children[hand.children.length - 1]);
      while (hand.children.length < shown.brain) hand.add(flat(null, PLACE.brain, 0));
      hand.children.forEach((mesh, i) => {
        const s = slot(i, shown.brain);
        mesh.position.set(s.x, s.y, s.z);
        mesh.rotation.y = (i - (shown.brain - 1) / 2) * -0.03;
        mesh.renderOrder = i;
      });
    },
  };
}
