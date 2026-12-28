// The cards on the table: the draw pile, the discard pile with the colour in
// force, and the Brain's hand face down in front of him. It shows the game, it
// decides nothing.
import * as THREE from 'three';
import { cardCanvas, faceKey, HEX } from './art.js';

export const SIZE = { width: 0.2, height: 0.3 };       // metres
export const PLACE = { draw: [-0.17, -0.02], discard: [0.13, -0.02], brain: [0, -0.42] };   // x, z

export function createTableView({ reducedMotion = false } = {}) {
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
  const pile = new THREE.Mesh(new THREE.BoxGeometry(SIZE.width, 1, SIZE.height), new THREE.MeshLambertMaterial({ color: '#e8fbff' }));
  const back = flat(null, PLACE.draw, 0);
  const under = flat(null, PLACE.discard, 0.016);
  const top = flat(null, PLACE.discard, 0.02);
  under.scale.setScalar(1.15);       // the card to match is the one to read
  top.scale.setScalar(1.15);
  marker.scale.set(1.12, 1, 1.12);
  const hand = new THREE.Group();
  group.add(marker, pile, back, under, top, hand);

  let shownTop = null, slide = 0;
  const from = new THREE.Vector3();
  const home = top.position.clone();

  return {
    group,
    sync(game) {
      group.visible = Boolean(game);
      if (!game) { shownTop = null; return; }
      const height = 0.008 + game.deck.length * 0.0005;
      pile.scale.y = height;
      pile.position.set(PLACE.draw[0], height / 2, PLACE.draw[1]);
      back.position.y = height + 0.002;
      marker.material.color.set(HEX[game.color]);

      const card = game.top;
      under.visible = game.discard.length > 1;
      if (under.visible) under.material = material(game.discard[game.discard.length - 2]);
      under.rotation.y = 0.18;
      top.material = material(card);
      if (card.id !== shownTop) {
        const played = game.events.find((e) => e.type === 'play');
        if (shownTop !== null && played && !reducedMotion) {
          from.set(0, 0.25, played.who === 'brain' ? PLACE.brain[1] : 0.6);
          slide = 1;
          top.position.copy(from);
        } else { slide = 0; top.position.copy(home); }
        shownTop = card.id;
      }

      const count = game.hands.brain.length;
      while (hand.children.length > count) hand.remove(hand.children[hand.children.length - 1]);
      while (hand.children.length < count) hand.add(flat(null, PLACE.brain, 0));
      const step = Math.min(0.11, 0.7 / Math.max(1, count - 1));
      hand.children.forEach((mesh, i) => {
        mesh.position.set((i - (count - 1) / 2) * step, 0.012 + i * 0.0006, PLACE.brain[1]);
        mesh.rotation.y = (i - (count - 1) / 2) * -0.03;
        mesh.renderOrder = i;
      });
    },
    update(ms) {
      if (!slide) return;
      slide = Math.max(0, slide - ms / 260);
      top.position.lerpVectors(home, from, slide * slide);
    },
  };
}
